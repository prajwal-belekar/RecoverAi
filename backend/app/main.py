"""
ResolveAI Main Application Entry Point
"""
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from .api.v1 import router as api_v1_router
from .database import DATABASE_URL, engine, Base
from .core.rate_limit import limiter
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
import logging
import os

logger = logging.getLogger(__name__)

# Schema is managed by Alembic in production (Docker CMD runs
# `alembic upgrade head` before gunicorn). Only auto-create tables for
# local SQLite dev/test, or when explicitly opted in.
if "sqlite" in DATABASE_URL or os.getenv("CREATE_ALL_ON_STARTUP", "").lower() == "true":
    Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="ResolveAI API",
    description="AI-Powered Customer Support & Issue Resolution Platform",
    version="1.0.0"
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# CORS origins from environment variable, comma-separated
cors_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000,http://127.0.0.1:3001")
allow_origins = [origin.strip() for origin in cors_origins.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(api_v1_router, prefix="/api/v1")

@app.get("/")
def read_root():
    return {
        "service": "ResolveAI API",
        "status": "operational",
        "documentation": "/docs"
    }

@app.get("/health")
def health_check():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "healthy", "service": "ResolveAI API", "database": "ok"}
    except Exception as e:
        logger.error("Health check database failure: %s", e)
        return JSONResponse(status_code=503, content={"status": "unhealthy", "service": "ResolveAI API", "database": "error"})
