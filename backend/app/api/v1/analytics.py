"""
ResolveAI Analytics API Router
Provides business analytics using actual database records, scoped to the caller's workspace.
"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.core.auth import get_current_user
from app.services.analytics import (
    get_totals, get_category_distribution, get_sentiment_distribution,
    get_priority_distribution, get_recurring_issues, get_average_response_time,
    get_average_resolution_time, get_sentiment_trend,
    get_ai_assisted_stats, get_resolution_trends, get_ai_performance, get_ai_trends,
)

router = APIRouter()


def _ws(current_user: User):
    return current_user.workspace_id


@router.get("/totals")
def analytics_totals(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_totals(db, _ws(current_user))


@router.get("/categories")
def analytics_categories(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_category_distribution(db, _ws(current_user))


@router.get("/sentiment")
def analytics_sentiment(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_sentiment_distribution(db, _ws(current_user))


@router.get("/priorities")
def analytics_priorities(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_priority_distribution(db, _ws(current_user))


@router.get("/recurring")
def analytics_recurring(limit: int = Query(5, ge=1, le=50), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_recurring_issues(db, limit, _ws(current_user))


@router.get("/response-time")
def analytics_response_time(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return {"average_hours": get_average_response_time(db, _ws(current_user))}


@router.get("/resolution-time")
def analytics_resolution_time(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return {"average_hours": get_average_resolution_time(db, _ws(current_user))}


@router.get("/sentiment-trend")
def analytics_sentiment_trend(days: int = Query(30, ge=1, le=365), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_sentiment_trend(db, days, _ws(current_user))


@router.get("/ai-assisted")
def analytics_ai_assisted(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_ai_assisted_stats(db, _ws(current_user))


@router.get("/resolution-trends")
def analytics_resolution_trends(days: int = Query(30, ge=1, le=365), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_resolution_trends(db, days, _ws(current_user))


@router.get("/ai-performance")
def analytics_ai_performance(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_ai_performance(db, _ws(current_user))


@router.get("/root-cause")
def analytics_root_cause(limit: int = Query(5, ge=1, le=20), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    from app.services.root_cause import get_root_cause
    return get_root_cause(db, _ws(current_user), limit)


@router.get("/ai-trends")
def analytics_ai_trends(days: int = Query(30, ge=1, le=365), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_ai_trends(db, days, _ws(current_user))
