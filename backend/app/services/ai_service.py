"""
Shared AI helpers: embeddings (OpenAI v1 API with hash fallback),
chunking, cosine similarity and keyword search. Single source of truth
used by both the AI router and the knowledge-base router.
"""
import hashlib
import logging
import os
from typing import List, Dict, Any, Optional

import numpy as np
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

EMBEDDING_DIM = 1536
STOP_WORDS = {
    'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from',
    'has', 'he', 'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the',
    'to', 'was', 'were', 'will', 'with', 'how', 'do', 'i', 'my', 'me',
    'you', 'your', 'we', 'our', 'us', 'what', 'when', 'where', 'who',
    'why', 'can', 'could', 'would', 'should', 'may', 'might', 'must',
    'this', 'these', 'those', 'am', 'been', 'being', 'have', 'had', 'having',
    'does', 'did', 'doing', 'but', 'if', 'or', 'because', 'until', 'while',
    'about', 'against', 'between', 'into', 'through', 'during', 'before',
    'after', 'above', 'below', 'to', 'from', 'up', 'down', 'in', 'out', 'on',
    'off', 'over', 'under', 'again', 'further', 'then', 'once', 'here', 'there',
    'all', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no', 'nor',
    'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just', 'now',
}

_client = None
_client_tried = False


def get_openai_client():
    global _client, _client_tried
    if _client_tried:
        return _client
    _client_tried = True
    api_key = os.getenv("OPENAI_API_KEY")
    if api_key and api_key != "CHANGE_ME_IN_PRODUCTION_USE_ENV_VAR" and os.getenv("USE_MOCK_AI", "").lower() != "true":
        try:
            import openai
            _client = openai.OpenAI(api_key=api_key)
        except Exception as e:  # pragma: no cover
            logger.warning("OpenAI client init failed: %s", e)
            _client = None
    return _client


def _hash_embedding(text: str) -> List[float]:
    # Expand the hash to all 1536 dims with signed values in [-1, 1]:
    # unrelated texts then have cosine ~0 (std ~1/sqrt(1536)), identical texts 1.0.
    # (All-positive vectors would make every cosine ~1; float32 reinterpretation can yield NaN/inf.)
    blocks = []
    counter = 0
    while sum(len(b) for b in blocks) < EMBEDDING_DIM:
        blocks.append(hashlib.sha256(f"{text}#{counter}".encode("utf-8")).digest())
        counter += 1
    raw = np.concatenate([np.frombuffer(b, dtype=np.uint8) for b in blocks]).astype(float)[:EMBEDDING_DIM]
    emb = (raw - 127.5) / 127.5
    if len(emb) < EMBEDDING_DIM:
        emb = np.pad(emb, (0, EMBEDDING_DIM - len(emb)))
    emb = emb[:EMBEDDING_DIM]
    norm = np.linalg.norm(emb)
    if norm > 0:
        emb = emb / norm
    return [float(x) for x in emb]


def generate_embedding(text: str) -> List[float]:
    """OpenAI text-embedding-3-small via the v1 client; SHA-256 hash fallback offline."""
    client = get_openai_client()
    if client is not None:
        try:
            resp = client.embeddings.create(
                model=os.getenv("EMBEDDING_MODEL", "text-embedding-3-small"),
                input=text,
            )
            emb = list(resp.data[0].embedding)
            if len(emb) < EMBEDDING_DIM:
                emb = emb + [0.0] * (EMBEDDING_DIM - len(emb))
            emb = emb[:EMBEDDING_DIM]
            norm = sum(x * x for x in emb) ** 0.5
            if norm > 0:
                emb = [x / norm for x in emb]
            return emb
        except Exception as e:
            logger.warning("OpenAI embedding failed, using hash fallback: %s", e)
    return _hash_embedding(text)


def cosine_similarity(a, b) -> float:
    a_arr = np.array(a, dtype=float)
    b_arr = np.array(b, dtype=float)
    denom = np.linalg.norm(a_arr) * np.linalg.norm(b_arr)
    if denom == 0:
        return 0.0
    return float(np.dot(a_arr, b_arr) / denom)


def chunk_text(text: str, chunk_size: int = 500, overlap: int = 50) -> list:
    chunks = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        chunk = text[start:end]
        if chunk.strip():
            chunks.append(chunk)
        start += chunk_size - overlap
    return chunks


def keyword_search(query: str, workspace_id: int, db: Session) -> List[dict]:
    """Keyword-based search through knowledge base chunks as fallback/supplement."""
    from app.models import KnowledgeBase, KnowledgeChunk

    query_words = {w.strip(".,!?;:\"'()[]") for w in query.lower().split() if w not in STOP_WORDS and len(w) > 2}
    query_words.discard("")
    if not query_words:
        return []
    chunks = db.query(KnowledgeChunk).join(KnowledgeBase).filter(
        KnowledgeBase.workspace_id == workspace_id
    ).all()
    results = []
    for chunk in chunks:
        chunk_lower = chunk.content.lower()
        matches = sum(1 for word in query_words if word in chunk_lower)
        if matches > 0:
            similarity = matches / len(query_words)
            if similarity >= 0.2:
                kb = chunk.knowledge_base
                results.append({
                    "similarity": similarity,
                    "title": kb.title,
                    "knowledge_base_id": kb.id,
                    "chunk_id": chunk.id,
                    "chunk_index": chunk.chunk_index,
                    "content": chunk.content,
                    "source_type": kb.source_type,
                })
    results.sort(key=lambda x: x["similarity"], reverse=True)
    return results[:5]


def search_knowledge_base(query: str, workspace_id: int, db: Session, top_k: int = 5, min_similarity: float = 0.3) -> List[dict]:
    """Vector search with keyword supplement, deduplicated by chunk."""
    from app.models import KnowledgeBase, KnowledgeChunk

    if workspace_id is None:
        return []
    chunks = db.query(KnowledgeChunk).join(KnowledgeBase).filter(
        KnowledgeBase.workspace_id == workspace_id
    ).all()
    if not chunks:
        return keyword_search(query, workspace_id, db)[:top_k]

    query_embedding = generate_embedding(query)
    # Hash-fallback embeddings are near-orthogonal unless text overlaps, so a
    # low floor keeps vector hits; keyword results carry the precision.
    effective_threshold = min(min_similarity, float(os.getenv("MIN_SIMILARITY", "0.05")))
    vector_results = []
    for chunk in chunks:
        sim = cosine_similarity(query_embedding, chunk.embedding)
        if sim >= effective_threshold:
            kb = chunk.knowledge_base
            vector_results.append({
                "knowledge_base_id": kb.id,
                "chunk_id": chunk.id,
                "chunk_index": chunk.chunk_index,
                "title": kb.title,
                "content": chunk.content,
                "similarity": sim,
                "source_type": kb.source_type,
            })

    seen = set()
    combined = []
    for r in vector_results + keyword_search(query, workspace_id, db):
        if r["chunk_id"] not in seen:
            seen.add(r["chunk_id"])
            combined.append(r)
    combined.sort(key=lambda x: x["similarity"], reverse=True)
    return combined[:top_k]
