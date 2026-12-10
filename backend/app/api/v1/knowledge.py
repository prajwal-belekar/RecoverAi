"""
ResolveAI Knowledge Base & RAG API
Embedding/chunking/search live in app.services.ai_service (single source of truth).
"""
import os
import hashlib
from typing import List
from fastapi import APIRouter, UploadFile, File, Depends, HTTPException, Query, Request, status
from app.core.rate_limit import rate_limit
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import KnowledgeBase, KnowledgeChunk, User
from app.schemas.knowledge import KnowledgeBaseResponse, KnowledgeSearchRequest, KnowledgeSearchResponse, KnowledgeChunkResult
from app.core.auth import get_current_user
from app.services.ai_service import generate_embedding, chunk_text, search_knowledge_base

router = APIRouter()


def extract_text_from_file(file_content: bytes, filename: str) -> str:
    """Extract text from uploaded file based on extension"""
    ext = os.path.splitext(filename)[1].lower()
    if ext == '.txt':
        return file_content.decode('utf-8', errors='replace')
    elif ext == '.pdf':
        try:
            import PyPDF2
            from io import BytesIO
            reader = PyPDF2.PdfReader(BytesIO(file_content))
            return "".join(page.extract_text() or "" for page in reader.pages)
        except Exception:
            return file_content.decode('utf-8', errors='replace')[:500]
    elif ext == '.docx':
        try:
            import docx
            from io import BytesIO
            doc = docx.Document(BytesIO(file_content))
            return "\n".join([para.text for para in doc.paragraphs])
        except Exception:
            return file_content.decode('utf-8', errors='replace')[:500]
    return file_content.decode('utf-8', errors='replace')


def _kb_dict(kb: KnowledgeBase) -> dict:
    return {
        "id": kb.id,
        "title": kb.title,
        "source_type": kb.source_type or "unknown",
        "created_at": str(kb.created_at),
        "chunk_count": kb.chunk_count or 0,
    }


@router.get("/", response_model=List[KnowledgeBaseResponse])
def list_knowledge_base(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List knowledge base documents for the user's workspace (paginated)."""
    if not current_user.workspace_id:
        return []
    entries = db.query(KnowledgeBase).filter(
        KnowledgeBase.workspace_id == current_user.workspace_id
    ).order_by(KnowledgeBase.created_at.desc()).offset(skip).limit(limit).all()
    return [_kb_dict(kb) for kb in entries]


@router.post("/upload", response_model=KnowledgeBaseResponse, status_code=201)
@rate_limit("5/minute")
def upload_knowledge_document(
    request: Request,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Upload and process a knowledge base document"""
    if not current_user.workspace_id:
        raise HTTPException(status_code=400, detail="User must belong to a workspace to upload documents")

    allowed_extensions = {'.txt', '.pdf', '.docx'}
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in allowed_extensions:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {ext}. Supported: .txt, .pdf, .docx")

    max_file_size = int(os.getenv("MAX_FILE_SIZE_MB", "10")) * 1024 * 1024
    # Read in chunks and abort as soon as the limit is exceeded (no unbounded buffering).
    buffer = bytearray()
    while True:
        chunk = file.file.read(1024 * 1024)
        if not chunk:
            break
        buffer.extend(chunk)
        if len(buffer) > max_file_size:
            raise HTTPException(
                status_code=413,
                detail=f"File size exceeds maximum allowed size of {max_file_size // (1024 * 1024)}MB",
            )
    content = bytes(buffer)
    if not content:
        raise HTTPException(status_code=400, detail="Empty file uploaded")

    text = extract_text_from_file(content, file.filename)
    if not text or not text.strip():
        raise HTTPException(status_code=400, detail="Could not extract text from file")

    chunks = chunk_text(text)
    if not chunks:
        raise HTTPException(status_code=400, detail="Document produced no valid chunks")

    content_hash = hashlib.sha256(content).hexdigest()[:12]
    kb_entry = KnowledgeBase(
        title=file.filename,
        content=text,
        embedding=generate_embedding(text),
        doc_metadata={"source_type": file.content_type or "unknown", "file_name": file.filename, "content_hash": content_hash},
        source_type=ext[1:] if ext else "unknown",
        workspace_id=current_user.workspace_id,
        chunk_count=0,
    )
    db.add(kb_entry)
    db.flush()

    embedding_failures = 0
    for i, chunk in enumerate(chunks):
        try:
            db.add(KnowledgeChunk(
                knowledge_base_id=kb_entry.id,
                chunk_index=i,
                content=chunk,
                embedding=generate_embedding(chunk),
                token_count=len(chunk.split()),
            ))
        except Exception:
            embedding_failures += 1

    if embedding_failures == len(chunks):
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to generate embeddings for all chunks")

    kb_entry.chunk_count = len(chunks) - embedding_failures
    db.commit()
    db.refresh(kb_entry)
    return _kb_dict(kb_entry)


@router.delete("/{kb_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_knowledge_base(
    kb_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a knowledge base document"""
    if not current_user.workspace_id:
        raise HTTPException(status_code=400, detail="User must belong to a workspace")
    kb_entry = db.query(KnowledgeBase).filter(
        KnowledgeBase.id == kb_id, KnowledgeBase.workspace_id == current_user.workspace_id
    ).first()
    if not kb_entry:
        raise HTTPException(status_code=404, detail="Knowledge base entry not found")
    db.delete(kb_entry)
    db.commit()
    return None


@router.post("/search", response_model=KnowledgeSearchResponse)
def search_knowledge(
    request: KnowledgeSearchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Semantic search in knowledge base using vector similarity with keyword supplement"""
    if not current_user.workspace_id:
        raise HTTPException(status_code=400, detail="User must belong to a workspace")
    if not request.query or not request.query.strip():
        return KnowledgeSearchResponse(results=[], query=request.query, total=0)

    hits = search_knowledge_base(
        request.query, current_user.workspace_id, db,
        top_k=request.top_k, min_similarity=request.min_similarity,
    )
    results = [
        KnowledgeChunkResult(
            similarity=round(float(h["similarity"]), 4),
            title=h["title"],
            knowledge_base_id=h["knowledge_base_id"],
            chunk_id=h["chunk_id"],
            chunk_index=h["chunk_index"],
            content=h["content"],
            source_type=h.get("source_type") or "unknown",
        )
        for h in hits
    ]
    return KnowledgeSearchResponse(results=results, query=request.query, total=len(results))


@router.get("/{kb_id}", response_model=KnowledgeBaseResponse)
def get_knowledge_base(
    kb_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get knowledge base document by ID"""
    if not current_user.workspace_id:
        raise HTTPException(status_code=400, detail="User must belong to a workspace")
    kb_entry = db.query(KnowledgeBase).filter(
        KnowledgeBase.id == kb_id, KnowledgeBase.workspace_id == current_user.workspace_id
    ).first()
    if not kb_entry:
        raise HTTPException(status_code=404, detail="Knowledge base entry not found")
    return _kb_dict(kb_entry)
