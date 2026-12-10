"""
ResolveAI Activity & Timeline API Router (workspace-scoped, authenticated)
"""
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from typing import List
from ...database import get_db
from ...models import Ticket, TicketUpdate, AIClassification, User
from ...core.auth import get_current_user

router = APIRouter(tags=["activity"])


def _ticket(db: Session, ticket_id: int, current_user: User) -> Ticket:
    ticket = db.query(Ticket).filter(
        Ticket.id == ticket_id, Ticket.workspace_id == current_user.workspace_id
    ).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return ticket


@router.get("/recent", response_model=List[dict])
def get_recent_activity(
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get recent activity across the caller's workspace tickets."""
    if not current_user.workspace_id:
        return []
    activities = []

    recent_updates = (
        db.query(TicketUpdate).join(Ticket, Ticket.id == TicketUpdate.ticket_id)
        .filter(Ticket.workspace_id == current_user.workspace_id)
        .order_by(TicketUpdate.created_at.desc()).limit(limit).all()
    )
    for update in recent_updates:
        user = db.query(User).filter(User.id == update.user_id).first()
        activities.append({
            "id": f"update_{update.id}",
            "type": "message",
            "user_name": user.name if user else "Unknown",
            "message": update.message,
            "timestamp": str(update.created_at),
        })

    recent_classifications = (
        db.query(AIClassification).join(Ticket, Ticket.id == AIClassification.ticket_id)
        .filter(Ticket.workspace_id == current_user.workspace_id)
        .order_by(AIClassification.created_at.desc()).limit(limit).all()
    )
    for cls in recent_classifications:
        activities.append({
            "id": f"classification_{cls.id}",
            "type": "classification",
            "user_name": "AI System",
            "message": f"Classified ticket as {cls.category} ({cls.urgency})",
            "timestamp": str(cls.created_at),
        })

    activities.sort(key=lambda x: x["timestamp"], reverse=True)
    return activities[:limit]


@router.get("/ticket/{ticket_id}", response_model=List[dict])
def get_ticket_activity(
    ticket_id: int,
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get activity timeline for a specific ticket in the caller's workspace."""
    _ticket(db, ticket_id, current_user)
    activities = []

    updates = db.query(TicketUpdate).filter(TicketUpdate.ticket_id == ticket_id).order_by(TicketUpdate.created_at).all()
    for update in updates:
        user = db.query(User).filter(User.id == update.user_id).first()
        activities.append({
            "id": f"update_{update.id}",
            "ticketId": str(ticket_id),
            "type": "message",
            "user_name": user.name if user else "Unknown",
            "message": update.message,
            "timestamp": str(update.created_at),
        })

    classification = (
        db.query(AIClassification).filter(AIClassification.ticket_id == ticket_id)
        .order_by(AIClassification.created_at.desc()).first()
    )
    if classification:
        activities.append({
            "id": f"classification_{classification.id}",
            "ticketId": str(ticket_id),
            "type": "classification",
            "user_name": "AI System",
            "message": f"Classified as {classification.category} ({classification.urgency}, {classification.sentiment})",
            "timestamp": str(classification.created_at),
        })

    activities.sort(key=lambda x: x["timestamp"])
    return activities[:limit]
