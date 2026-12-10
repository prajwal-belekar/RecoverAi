# ResolveAI - AI-Powered Customer Support & Issue Resolution Platform

## Project Overview

**ResolveAI** is an AI-powered customer support and issue-resolution platform designed to help small and medium-sized businesses manage customer complaints, automate repetitive support tasks, and improve customer satisfaction.

The platform transforms customer support from a manual, time-consuming process into an intelligent, data-driven workflow.

## Core Features

### A. Intelligent Ticket Management
- Create, view, update, and delete support tickets
- Track ticket status: Open, In Progress, Resolved, and Closed
- Assign tickets to support agents
- Search and filter tickets by category, priority, status, and date
- View complete customer conversation history

### B. AI-Powered Ticket Classification
- Automatically analyzes incoming customer complaints
- Determines issue category, urgency level, customer sentiment, and department
- Returns structured results using a defined schema
- Validates output before saving

### C. Intelligent Priority Detection
- Identifies high-impact customer issues based on severity, customer impact, and sentiment
- Explains why a ticket has received a particular priority

### D. AI Response Assistant
- Generates suggested responses for customer support agents
- Understands the customer's complaint and retrieves relevant knowledge base information
- Generates contextual responses with supporting sources
- Allows agents to edit, approve, or reject responses
- **Never sends customer-facing responses automatically without human approval**

### E. Knowledge Base & RAG
- Upload and manage company documents (FAQs, product documentation, policies, troubleshooting guides)
- Retrieval-Augmented Generation (RAG) for grounded AI responses
- Citations to source documents
- Indicates when sufficient information is unavailable

### F. Root Cause Analysis (`GET /api/v1/analytics/root-cause`)
- Identifies recurring customer complaints and patterns from real classification data
- Distinguishes observed patterns (`observed_pattern`) from AI-generated hypotheses (`ai_hypothesis`, labeled, with its source model/template)
- Generates recommended corrective actions (template fallback when no LLM is configured)

### G. Business Analytics Dashboard
- Total, open, and resolved tickets
- Average response and resolution times
- Ticket distribution by category
- Customer sentiment trends
- Recurring customer problems
- CSV export of the dashboard/analytics reports
- All analytics calculated from actual application data, scoped to the caller's workspace (authentication required)

## Technology Stack

### Frontend
- Next.js 16, React, TypeScript, Tailwind CSS v4, Recharts

### Backend
- Python, FastAPI, SQLAlchemy, Alembic migrations
- PostgreSQL in production / SQLite for local dev. Embeddings are stored as JSON vectors and searched with cosine similarity in Python (`app/services/ai_service.py`); a pgvector migration is on the roadmap (see `ARCHITECTURE.md`)

### AI Integration
- OpenAI API for classification and response generation
- Embeddings for semantic search
- Retrieval-Augmented Generation (RAG)

### Deployment
- Docker Compose (frontend + backend + PostgreSQL) — see `docker-compose.yml`
- Or Vercel (frontend) + Render (backend) + managed PostgreSQL

## Quick Start

### Backend
```bash
cd backend
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

When the current directory is `backend`, `uvicorn main:app --reload` is also
supported through the compatibility entry point in `backend/main.py`.

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## API Endpoints

### Authentication
- `POST /api/v1/auth/register` - Create user account
- `POST /api/v1/auth/login` - JWT authentication
- `POST /api/v1/auth/workspaces` - Create workspace

### Tickets
- `GET /api/v1/tickets` - List tickets (filterable)
- `POST /api/v1/tickets` - Create ticket
- `GET /api/v1/tickets/{id}` - Get ticket detail
- `PATCH /api/v1/tickets/{id}` - Update ticket
- `DELETE /api/v1/tickets/{id}` - Delete ticket

### AI
- `POST /api/v1/ai/classify` - Classify a ticket (JSON body `{"ticket_id": N}`; `?ticket_id=` also accepted)
- `POST /api/v1/ai/priority/{ticket_id}` - Calculate priority
- `POST /api/v1/ai/respond/{ticket_id}` - Generate AI suggested response (persisted, requires approval)
- `POST /api/v1/ai/response/{response_id}/edit` - Edit a generated draft
- `POST /api/v1/ai/response/{response_id}/action` - Approve / reject / send (`{"action": "approve"|"reject"|"send"}`)
- `GET /api/v1/ai/response/{ticket_id}/history` - Response history for a ticket
- `POST /api/v1/tickets/{ticket_id}/updates` - Post a timeline message / reply
- `GET /api/v1/tickets/pending-approvals` - AI drafts awaiting approval
- `GET /api/v1/analytics/*` - Workspace-scoped analytics (totals, categories, priorities, sentiment, trends, AI performance, root-cause)
- `GET/PATCH /api/v1/team`, `/api/v1/users/me`, `/api/v1/activity/*` - Team, profile, timeline

All endpoints except register/login require a Bearer JWT. Ticket listing returns `X-Total-Count` for pagination.

### Knowledge Base
- `POST /api/v1/knowledge/upload` - Upload document
- `POST /api/v1/knowledge/search` - Semantic search

## Architecture

```
┌────────────────────┐      ┌────────────────────┐
│   Frontend (Vercel)│      │   Backend (Render) │
│   Next.js + React  │↔ API ↔│  FastAPI + SQLAlchemy│
│   Tailwind CSS     │      │  PostgreSQL / SQLite │
└────────────────────┘      └────────────────────┘
           │                          ▲
           ▼                          │
                    ┌──────────────────┐             
                    │   OpenAI API     │             
                    └──────────────────┘
```

## AI Design Decisions

See `AI_DECISIONS.md` for detailed explanations of AI design choices, including:
- Choice of OpenAI over self-hosted models
- Rule-based fallback when AI provider is unavailable
- Keyword-based fallback for embeddings
- Human-in-the-loop for response approval
- Gradient degradation vs. sudden failure

## Tests & CI

```bash
cd backend && python -m pytest tests/ -q   # 50 tests; isolated temp DB via tests/conftest.py
cd frontend && npm run lint && npm run typecheck && npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs the same gates on every push/PR.
With Docker: `docker compose up --build` (set `NEXT_PUBLIC_API_URL` at build time).

## License

This project is intended for demonstration purposes and internal business use.