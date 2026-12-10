"""
ResolveAI Business Analytics Service
Uses actual database records - no hardcoded/fake statistics.
All queries are scoped to a workspace when workspace_id is provided.
"""
from sqlalchemy.orm import Session
from sqlalchemy import func, cast, Date, and_
from typing import Optional, List, Dict, Any
from datetime import datetime, timedelta, timezone

from app.models import Ticket, AIClassification, AIPriority, AIResponse


def _ticket_query(db: Session, workspace_id: Optional[int]):
    q = db.query(Ticket)
    if workspace_id is not None:
        q = q.filter(Ticket.workspace_id == workspace_id)
    return q


def _avg_hours(rows) -> Optional[float]:
    """Average (updated-created) hours from (created, updated) pairs. Portable across SQLite/Postgres."""
    deltas = []
    for created, updated in rows:
        if created and updated:
            try:
                deltas.append((updated - created).total_seconds() / 3600.0)
            except TypeError:
                # Mixed tz-aware/naive (SQLite returns naive); strip tz for comparison
                c = created.replace(tzinfo=None)
                u = updated.replace(tzinfo=None)
                deltas.append((u - c).total_seconds() / 3600.0)
    if not deltas:
        return None
    return round(sum(deltas) / len(deltas), 2)


def get_totals(db: Session, workspace_id: Optional[int] = None) -> Dict[str, int]:
    """Get total ticket counts."""
    base = _ticket_query(db, workspace_id)
    total = base.with_entities(func.count(Ticket.id)).scalar() or 0
    open_tickets = base.with_entities(func.count(Ticket.id)).filter(Ticket.status == "Open").scalar() or 0
    resolved = base.with_entities(func.count(Ticket.id)).filter(Ticket.status == "Resolved").scalar() or 0
    critical = base.with_entities(func.count(Ticket.id)).filter(Ticket.priority == "Critical").scalar() or 0

    return {"total": total, "open": open_tickets, "resolved": resolved, "critical": critical}


def get_category_distribution(db: Session, workspace_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """Get ticket distribution by category."""
    q = db.query(Ticket.category, func.count(Ticket.id).label("count")).filter(Ticket.category.isnot(None))
    if workspace_id is not None:
        q = q.filter(Ticket.workspace_id == workspace_id)
    rows = q.group_by(Ticket.category).order_by(func.count(Ticket.id).desc()).all()
    return [{"category": row.category or "Uncategorized", "count": row.count} for row in rows]


def get_sentiment_distribution(db: Session, workspace_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """Get sentiment distribution from AI classifications."""
    q = db.query(AIClassification.sentiment, func.count(AIClassification.id).label("count"))
    if workspace_id is not None:
        q = q.join(Ticket, Ticket.id == AIClassification.ticket_id).filter(Ticket.workspace_id == workspace_id)
    rows = q.group_by(AIClassification.sentiment).all()
    return [{"sentiment": row.sentiment or "unknown", "count": row.count} for row in rows]


def get_priority_distribution(db: Session, workspace_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """Get priority distribution from AI priorities."""
    q = db.query(AIPriority.priority_level, func.avg(AIPriority.score).label("avg_score"), func.count(AIPriority.id).label("count"))
    if workspace_id is not None:
        q = q.join(Ticket, Ticket.id == AIPriority.ticket_id).filter(Ticket.workspace_id == workspace_id)
    rows = q.group_by(AIPriority.priority_level).all()
    return [
        {"priority": row.priority_level, "avg_score": round(row.avg_score, 1) if row.avg_score else 0, "count": row.count}
        for row in rows
    ]


def get_recurring_issues(db: Session, limit: int = 5, workspace_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """Identify recurring customer issues and patterns."""
    q = db.query(
        AIClassification.category, AIClassification.urgency, AIClassification.sentiment,
        func.count(AIClassification.id).label("freq"),
    )
    if workspace_id is not None:
        q = q.join(Ticket, Ticket.id == AIClassification.ticket_id).filter(Ticket.workspace_id == workspace_id)
    rows = (
        q.group_by(AIClassification.category, AIClassification.urgency, AIClassification.sentiment)
        .order_by(func.count(AIClassification.id).desc()).limit(limit).all()
    )
    return [
        {"issue": f"{row.category} ({row.urgency}, {row.sentiment})", "frequency": row.freq, "type": "observed_pattern"}
        for row in rows
    ]


def get_average_response_time(db: Session, workspace_id: Optional[int] = None) -> Optional[float]:
    """Calculate average response time in hours (resolved, assigned tickets)."""
    q = db.query(Ticket.created_at, Ticket.updated_at).filter(
        and_(Ticket.agent_id.isnot(None), Ticket.status == "Resolved")
    )
    if workspace_id is not None:
        q = q.filter(Ticket.workspace_id == workspace_id)
    return _avg_hours(q.all())


def get_average_resolution_time(db: Session, workspace_id: Optional[int] = None) -> Optional[float]:
    """Calculate average resolution time in hours."""
    q = db.query(Ticket.created_at, Ticket.updated_at).filter(Ticket.status == "Resolved")
    if workspace_id is not None:
        q = q.filter(Ticket.workspace_id == workspace_id)
    return _avg_hours(q.all())


def get_sentiment_trend(db: Session, days: int = 30, workspace_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """Get sentiment trend over time (simplified - daily data)."""
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days)
    q = db.query(
        cast(AIClassification.created_at, Date).label("date"),
        AIClassification.sentiment,
        func.count(AIClassification.id).label("cnt"),
    ).filter(AIClassification.created_at >= cutoff)
    if workspace_id is not None:
        q = q.join(Ticket, Ticket.id == AIClassification.ticket_id).filter(Ticket.workspace_id == workspace_id)
    rows = q.group_by(cast(AIClassification.created_at, Date), AIClassification.sentiment).order_by(
        cast(AIClassification.created_at, Date)
    ).all()

    trend: Dict[str, Dict[str, int]] = {}
    for row in rows:
        date = str(row.date)
        trend.setdefault(date, {"positive": 0, "negative": 0, "neutral": 0})
        if row.sentiment in trend[date]:
            trend[date][row.sentiment] = row.cnt

    return [
        {"date": date, "positive": trend[date].get("positive", 0), "negative": trend[date].get("negative", 0),
         "neutral": trend[date].get("neutral", 0)}
        for date in sorted(trend.keys())
    ]


def get_ai_assisted_stats(db: Session, workspace_id: Optional[int] = None) -> Dict[str, Any]:
    """Get AI-assisted ticket statistics."""
    total = _ticket_query(db, workspace_id).with_entities(func.count(Ticket.id)).scalar() or 0
    q = db.query(func.count(AIClassification.id))
    if workspace_id is not None:
        q = q.join(Ticket, Ticket.id == AIClassification.ticket_id).filter(Ticket.workspace_id == workspace_id)
    ai_classified = q.scalar() or 0
    return {
        "ai_assisted_count": ai_classified,
        "total_tickets": total,
        "percentage": round((ai_classified / total * 100) if total > 0 else 0, 1),
    }


def get_resolution_trends(db: Session, days: int = 30, workspace_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """Get ticket resolution trends over time."""
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days)
    q = db.query(
        func.date(Ticket.created_at).label("date"),
        func.count(Ticket.id).label("created"),
        func.count(Ticket.id).filter(Ticket.status == "Resolved").label("resolved"),
    ).filter(Ticket.created_at >= cutoff)
    if workspace_id is not None:
        q = q.filter(Ticket.workspace_id == workspace_id)
    rows = q.group_by(func.date(Ticket.created_at)).order_by(func.date(Ticket.created_at)).all()
    return [{"date": str(row.date), "created": row.created, "resolved": row.resolved or 0} for row in rows]


def get_ai_performance(db: Session, workspace_id: Optional[int] = None) -> Dict[str, Any]:
    """Get AI performance metrics from real records."""
    total_tickets = _ticket_query(db, workspace_id).with_entities(func.count(Ticket.id)).scalar() or 0

    def _cls_count():
        q = db.query(func.count(AIClassification.id))
        if workspace_id is not None:
            q = q.join(Ticket, Ticket.id == AIClassification.ticket_id).filter(Ticket.workspace_id == workspace_id)
        return q.scalar() or 0

    def _resp_count(statuses=None):
        q = db.query(func.count(AIResponse.id))
        if workspace_id is not None:
            q = q.join(Ticket, Ticket.id == AIResponse.ticket_id).filter(Ticket.workspace_id == workspace_id)
        if statuses:
            q = q.filter(AIResponse.status.in_(statuses))
        return q.scalar() or 0

    ai_classified = _cls_count()
    ai_responses_total = _resp_count()
    ai_responses_approved = _resp_count(["approved", "sent"])
    ai_responses_rejected = _resp_count(["rejected"])
    ai_responses_sent = _resp_count(["sent"])
    ai_responses_edited = _resp_count(["edited"])

    q_conf = db.query(func.avg(AIClassification.confidence))
    if workspace_id is not None:
        q_conf = q_conf.join(Ticket, Ticket.id == AIClassification.ticket_id).filter(Ticket.workspace_id == workspace_id)
    avg_confidence = q_conf.scalar() or 0

    human_approval_rate = round((ai_responses_approved / ai_responses_total) * 100, 1) if ai_responses_total > 0 else 0.0
    ai_acceptance_rate = round((ai_responses_sent / ai_responses_approved) * 100, 1) if ai_responses_approved > 0 else 0.0

    return {
        "aiClassifiedTickets": ai_classified,
        "totalTickets": total_tickets,
        "aiAssistedResponses": ai_responses_total,
        "humanApprovalRate": human_approval_rate,
        "aiResponseAcceptanceRate": ai_acceptance_rate,
        "avgConfidence": round(avg_confidence, 2),
        "responsesApproved": ai_responses_approved,
        "responsesRejected": ai_responses_rejected,
        "responsesSent": ai_responses_sent,
        "responsesEdited": ai_responses_edited,
    }


def get_ai_trends(db: Session, days: int = 30, workspace_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """Get AI activity trends over time from real records."""
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days)

    q1 = db.query(
        func.date(AIClassification.created_at).label("date"),
        func.count(AIClassification.id).label("classified"),
    ).filter(AIClassification.created_at >= cutoff)
    if workspace_id is not None:
        q1 = q1.join(Ticket, Ticket.id == AIClassification.ticket_id).filter(Ticket.workspace_id == workspace_id)
    class_rows = q1.group_by(func.date(AIClassification.created_at)).order_by(func.date(AIClassification.created_at)).all()

    q2 = db.query(
        func.date(AIResponse.created_at).label("date"),
        func.count(AIResponse.id).label("assisted"),
        func.count(AIResponse.id).filter(AIResponse.status == "approved").label("approved"),
        func.count(AIResponse.id).filter(AIResponse.status == "sent").label("sent"),
        func.count(AIResponse.id).filter(AIResponse.status == "rejected").label("rejected"),
    ).filter(AIResponse.created_at >= cutoff)
    if workspace_id is not None:
        q2 = q2.join(Ticket, Ticket.id == AIResponse.ticket_id).filter(Ticket.workspace_id == workspace_id)
    resp_rows = q2.group_by(func.date(AIResponse.created_at)).order_by(func.date(AIResponse.created_at)).all()

    trend_map: Dict[str, Dict[str, int]] = {}
    for row in class_rows:
        date = str(row.date)
        trend_map.setdefault(date, {"classified": 0, "assisted": 0, "approved": 0, "sent": 0, "rejected": 0})
        trend_map[date]["classified"] = row.classified
    for row in resp_rows:
        date = str(row.date)
        trend_map.setdefault(date, {"classified": 0, "assisted": 0, "approved": 0, "sent": 0, "rejected": 0})
        trend_map[date]["assisted"] = row.assisted
        trend_map[date]["approved"] = row.approved or 0
        trend_map[date]["sent"] = row.sent or 0
        trend_map[date]["rejected"] = row.rejected or 0

    return [
        {"date": date, "classified": trend_map[date]["classified"], "assisted": trend_map[date]["assisted"],
         "approved": trend_map[date]["approved"], "sent": trend_map[date]["sent"], "rejected": trend_map[date]["rejected"]}
        for date in sorted(trend_map.keys())
    ]
