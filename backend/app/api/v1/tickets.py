"""
ResolveAI Tickets API Router (workspace-scoped)
"""
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from typing import Optional
from sqlalchemy.orm import Session
from ...database import get_db
from ...models import Ticket, TicketUpdate, AIResponse, User
from ...schemas.ticket import TicketCreate, TicketUpdate as TicketUpdateSchema, TicketResponse, TicketMessageCreate
from ...core.auth import get_current_user

router = APIRouter()

VALID_STATUSES = {"Open", "In Progress", "Resolved", "Closed"}
VALID_PRIORITIES = {"Low", "Medium", "High", "Critical"}
SORTABLE_FIELDS = {"id", "title", "status", "priority", "category", "created_at", "updated_at"}


def _get_ticket(db: Session, ticket_id: int, current_user) -> Ticket:
    if not current_user.workspace_id:
        raise HTTPException(status_code=404, detail="Ticket not found")
    ticket = db.query(Ticket).filter(
        Ticket.id == ticket_id, Ticket.workspace_id == current_user.workspace_id
    ).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return ticket


def _validate_patch(ticket_data: TicketUpdateSchema, db: Session, current_user):
    data = ticket_data.model_dump(exclude_unset=True)
    if "status" in data and data["status"] is not None and data["status"] not in VALID_STATUSES:
        raise HTTPException(status_code=422, detail=f"Invalid status. Must be one of: {sorted(VALID_STATUSES)}")
    if "priority" in data and data["priority"] is not None and data["priority"] not in VALID_PRIORITIES:
        raise HTTPException(status_code=422, detail=f"Invalid priority. Must be one of: {sorted(VALID_PRIORITIES)}")
    if "agent_id" in data and data["agent_id"] is not None:
        agent = db.query(User).filter(
            User.id == data["agent_id"], User.workspace_id == current_user.workspace_id
        ).first()
        if not agent:
            raise HTTPException(status_code=422, detail="agent_id does not belong to this workspace")
    return data


@router.post("/", response_model=TicketResponse, status_code=201)
def create_ticket(ticket_data: TicketCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    if not current_user.workspace_id:
        raise HTTPException(status_code=400, detail="User must belong to a workspace to create tickets")
    ticket_dict = ticket_data.model_dump()
    ticket_dict["workspace_id"] = current_user.workspace_id
    db_ticket = Ticket(**ticket_dict)
    db.add(db_ticket)
    db.commit()
    db.refresh(db_ticket)
    return db_ticket


@router.get("/", response_model=list[TicketResponse])
def list_tickets(
    response: Response,
    status: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    sort_by: str = Query("created_at"),
    sort_order: str = Query("desc"),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    if not current_user.workspace_id:
        response.headers["X-Total-Count"] = "0"
        return []
    if sort_by not in SORTABLE_FIELDS:
        raise HTTPException(status_code=422, detail=f"Invalid sort_by. Must be one of: {sorted(SORTABLE_FIELDS)}")

    query = db.query(Ticket).filter(Ticket.workspace_id == current_user.workspace_id)
    if status:
        query = query.filter(Ticket.status == status)
    if priority:
        query = query.filter(Ticket.priority == priority)
    if category:
        query = query.filter(Ticket.category == category)
    if search:
        safe = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.filter(
            Ticket.title.ilike(f"%{safe}%", escape="\\") | Ticket.description.ilike(f"%{safe}%", escape="\\")
        )

    total = query.count()
    response.headers["X-Total-Count"] = str(total)
    column = getattr(Ticket, sort_by)
    query = query.order_by(column.desc() if sort_order == "desc" else column.asc())
    return query.offset(offset).limit(limit).all()


@router.get("/pending-approvals", response_model=list[dict])
def get_pending_approvals(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Tickets whose latest AI response is awaiting human approval (status generated/edited)."""
    if not current_user.workspace_id:
        return []
    rows = (
        db.query(AIResponse, Ticket)
        .join(Ticket, Ticket.id == AIResponse.ticket_id)
        .filter(Ticket.workspace_id == current_user.workspace_id, AIResponse.status.in_(["generated", "edited"]))
        .order_by(AIResponse.created_at.desc())
        .limit(20).all()
    )
    seen, out = set(), []
    for ai_response, ticket in rows:
        if ticket.id in seen:
            continue
        seen.add(ticket.id)
        out.append({
            "id": ticket.id,
            "ticket_id": ticket.id,
            "response_id": ai_response.id,
            "ticket_title": ticket.title,
            "ticket_status": ticket.status,
            "ticket_priority": ticket.priority,
            "ai_confidence": round(ai_response.confidence, 2) if ai_response.confidence is not None else None,
            "created_at": str(ai_response.created_at),
        })
    return out


@router.get("/{ticket_id}", response_model=TicketResponse)
def get_ticket(ticket_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return _get_ticket(db, ticket_id, current_user)


@router.patch("/{ticket_id}", response_model=TicketResponse)
def update_ticket(ticket_id: int, ticket_data: TicketUpdateSchema, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    db_ticket = _get_ticket(db, ticket_id, current_user)
    for field, value in _validate_patch(ticket_data, db, current_user).items():
        setattr(db_ticket, field, value)
    db.commit()
    db.refresh(db_ticket)
    return db_ticket


@router.post("/{ticket_id}/updates", status_code=201)
def add_ticket_update(ticket_id: int, payload: TicketMessageCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Append a message to a ticket timeline (agent reply / internal note)."""
    _get_ticket(db, ticket_id, current_user)
    update = TicketUpdate(ticket_id=ticket_id, user_id=current_user.id, message=payload.message)
    db.add(update)
    db.commit()
    db.refresh(update)
    return {"id": update.id, "ticket_id": ticket_id, "user_id": current_user.id, "message": update.message, "created_at": str(update.created_at)}


@router.delete("/{ticket_id}", status_code=204)
def delete_ticket(ticket_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    db_ticket = _get_ticket(db, ticket_id, current_user)
    db.delete(db_ticket)
    db.commit()
    return None
