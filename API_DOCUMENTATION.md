# ResolveAI API Documentation

## Base URL
`https://your-backend-url.com/api/v1/`

## Authentication
All API endpoints (except auth) require Bearer JWT token authentication.

### Obtain Token
```http
POST /api/v1/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123"
}
```

### Response
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer"
}
```

### Authorization Header
```
Authorization: Bearer <access_token>
```

## Endpoints

### Authentication

#### POST /api/v1/auth/register
Register a new user account.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "password123",
  "name": "User Name"
}
```

**Response (201):**
```json
{
  "id": 1,
  "email": "user@example.com",
  "name": "User Name",
  "workspace_id": null
}
```

#### POST /api/v1/auth/login
Authenticate and get JWT token.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response (200):**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer"
}
```

#### POST /api/v1/auth/workspaces
Create a new workspace.

**Request:**
```json
{
  "name": "My Company",
  "subdomain": "my-company"
}
```

**Response (201):**
```json
{
  "id": 1,
  "name": "My Company",
  "subdomain": "my-company",
  "description": null
}
```

### Tickets

#### GET /api/v1/tickets
List tickets with optional filters.

**Query Parameters:**
- `status`: Filter by status (Open, In Progress, Resolved, Closed)
- `priority`: Filter by priority (Low, Medium, High, Critical)
- `category`: Filter by category
- `search`: Search in title and description

**Response (200):**
```json
[
  {
    "id": 1,
    "title": "Payment failure",
    "description": "Payment not going through",
    "status": "Open",
    "priority": "High",
    "category": "billing",
    "customer_name": "John Doe",
    "customer_email": "john@example.com",
    "agent_id": null,
    "workspace_id": 1,
    "created_at": "2024-01-15T10:30:00Z",
    "updated_at": "2024-01-15T10:30:00Z"
  }
]
```

#### POST /api/v1/tickets
Create a new ticket.

**Request:**
```json
{
  "title": "Payment failure",
  "description": "Payment not going through",
  "category": "billing",
  "customer_name": "John Doe",
  "customer_email": "john@example.com"
}
```

**Response (201):**
```json
{
  "id": 1,
  "title": "Payment failure",
  "description": "Payment not going through",
  "status": "Open",
  "priority": "Medium",
  "category": "billing",
  "customer_name": "John Doe",
  "customer_email": "john@example.com",
  "agent_id": null,
  "workspace_id": 1
}
```

#### GET /api/v1/tickets/{ticket_id}
Get a specific ticket.

**Response (200):** Same structure as POST response.

#### PATCH /api/v1/tickets/{ticket_id}
Update a ticket.

**Request:**
```json
{
  "title": "Updated title",
  "status": "Resolved"
}
```

**Response (200):** Updated ticket object.

#### DELETE /api/v1/tickets/{ticket_id}
Delete a ticket.

**Response (204):** No content.

### AI

#### POST /api/v1/ai/classify
Classify a ticket using AI.

**Request:**
```json
{
  "ticket_id": 1
}
```

**Response (200):**
```json
{
  "category": "billing",
  "urgency": "critical",
  "sentiment": "negative",
  "department": "billing",
  "suggested_action": "Escalate to payment gateway technical team immediately",
  "confidence": 0.95
}
```

#### POST /api/v1/ai/priority/{ticket_id}
Calculate priority for a ticket.

**Response (200):**
```json
{
  "priority_level": "Critical",
  "score": 95.0,
  "rationale": "Critical business impact with urgent customer sentiment and escalation indicators. Automated detection of payment/technical failures takes precedence."
}
```

#### POST /api/v1/ai/respond/{ticket_id}
Get AI-suggested response for a ticket.

**Response (200):**
```json
{
  "response": "Hi there,\n\nThank you for reaching out regarding this critical billing issue...\n\nBest regards,\nCustomer Support Team",
  "confidence": 0.95,
  "citations": [
    {
      "doc_id": 1,
      "doc_title": "Payment Troubleshooting Guide",
      "chunk_id": 5,
      "chunk_index": 0,
      "content": "If payment fails, check Stripe logs for declined transactions.",
      "similarity": 0.85
    }
  ],
  "requires_approval": true,
  "has_sufficient_context": true,
  "response_id": 12
}
```

#### POST /api/v1/ai/response/{response_id}/edit
Save an agent edit to a generated draft.

**Request:** `{"edited_response": "..."}`
**Response (200):** `{"status": "edited", "response_id": 12}`

#### POST /api/v1/ai/response/{response_id}/action
Approve, reject, or send an AI-suggested response (state machine:
`generated → edited → approved → sent`, `generated/edited → rejected`).

**Request:**
```json
{
  "action": "approve",
  "agent_comments": "Looks good, sending to customer"
}
```
`action` is one of `approve`, `reject`, `send` (send requires approved/edited status).

**Response (200):**
```json
{
  "status": "approved",
  "message": "Response approved and ready for customer delivery",
  "response_id": 12
}
```

#### GET /api/v1/ai/response/{ticket_id}/history
List all AI responses generated for a ticket (newest first).

#### POST /api/v1/tickets/{ticket_id}/updates
Append a message to a ticket timeline. **Request:** `{"message": "..."}`

#### GET /api/v1/tickets/pending-approvals
Tickets whose latest AI response awaits approval (`generated`/`edited`).
Response items: `id`, `ticket_id`, `response_id`, `ticket_title`, `ticket_status`, `ticket_priority`, `ai_confidence`, `created_at`.

> Ticket list `GET /api/v1/tickets/` also returns an `X-Total-Count` header for pagination (honors `limit`/`offset`, `sort_by` allowlist, escaped `search`).

### Knowledge Base

#### POST /api/v1/knowledge/upload
Upload a knowledge base document.

**Request:** `multipart/form-data`
- `file`: PDF, TXT, or DOCX file

**Response (201):**
```json
{
  "id": 1,
  "title": "payment_guide.txt",
  "source_type": "unknown",
  "created_at": "2024-01-15T10:30:00Z",
  "chunk_count": 1
}
```

#### POST /api/v1/knowledge/search
Search the knowledge base.

**Request:**
```json
{
  "query": "payment failed"
}
```

**Response (200):**
```json
{
  "results": [
    {
      "similarity": 0.85,
      "title": "payment_guide.txt",
      "snippet": "If payment fails, check Stripe logs for declined transactions.",
      "source_type": "unknown",
      "chunk_index": 0
    }
  ],
  "query": "payment failed",
  "total": 1
}
```

### Analytics (all authenticated, workspace-scoped)

- `GET /api/v1/analytics/totals` — `{total, open, resolved, critical}`
- `GET /api/v1/analytics/categories` — `[{category, count}]`
- `GET /api/v1/analytics/priorities` — `[{priority, avg_score, count}]`
- `GET /api/v1/analytics/sentiment` — `[{sentiment, count}]`
- `GET /api/v1/analytics/recurring?limit=5` — observed patterns `[{issue, frequency, type: "observed_pattern"}]`
- `GET /api/v1/analytics/response-time` / `resolution-time` — `{average_hours}`
- `GET /api/v1/analytics/sentiment-trend?days=30` — `[{date, positive, negative, neutral}]`
- `GET /api/v1/analytics/resolution-trends?days=30` — `[{date, created, resolved}]`
- `GET /api/v1/analytics/ai-assisted` — `{ai_assisted_count, total_tickets, percentage}`
- `GET /api/v1/analytics/ai-performance` — classified/assisted counts, approval & acceptance rates, avg confidence
- `GET /api/v1/analytics/ai-trends?days=30` — `[{date, classified, assisted, approved, sent, rejected}]`
- `GET /api/v1/analytics/root-cause?limit=5` — `{patterns: [{issue, frequency, type, hypothesis: {label: "ai_hypothesis", text, source}, recommended_actions: []}], total_patterns}`

### Team, Users, Activity

- `GET /api/v1/team/` / `GET /api/v1/team/{user_id}` — workspace members (`id, email, name, role, is_active, workspace_id`)
- `PATCH /api/v1/team/{user_id}?is_active=false` — activate/deactivate (admin/owner only; cannot deactivate self)
- `DELETE /api/v1/team/{user_id}` — remove member (admin/owner only; cannot remove self)
- `GET /api/v1/users/me`, `PATCH /api/v1/users/me` (`{name, email}`), `PATCH /api/v1/users/me/password` (`{old_password, new_password}`)
- `GET /api/v1/auth/workspaces` — workspaces you own or belong to
- `GET /api/v1/activity/recent?limit=10`, `GET /api/v1/activity/ticket/{ticket_id}` — workspace-scoped timeline events

Rate limiting: AI endpoints 10/minute/IP and KB upload 5/minute/IP (`RATE_LIMIT_ENABLED=false` disables; tests do this).

## Error Responses

### 400 Bad Request
```json
{
  "detail": ["Field required", "Invalid value"]
}
```

### 401 Unauthorized
```json
{
  "detail": "Not authenticated"
}
```

### 404 Not Found
```json
{
  "detail": "Ticket not found"
}
```

### 422 Validation Error
```json
{
  "detail": [
    {
      "loc": ["body", "field_name"],
      "msg": "Field required",
      "path": "field_name",
      "input": ""
    }
]
```

## Versioning
API version is v1. backward-incompatible changes will be versioned separately (v2, v3, etc.).

## Version History
- **v1.0.0**: Initial release with core features (auth, tickets, AI classification, knowledge base, response assistant)

# Testing

## Running Tests

### Backend Tests (Pytest)

```bash
cd backend
python -m pytest tests/ -v
```

### Test Structure

Tests are located in the `tests/` directory:
- `test_auth.py` - Authentication (register, login)
- `test_tickets.py` - Ticket CRUD, AI classification, priority
- `test_knowledge_retrieval.py` - KB upload/search/isolation
- `test_citations.py` - citation validity and no-context fallback
- `test_approval_tracking.py` - approval lifecycle and analytics from real records
- `test_ai_quality.py` - end-to-end AI pipeline
- `test_ai_evals.py` - labeled classification fixtures, citation ground truth, root-cause contract, analytics auth

### Running Specific Tests

```bash
# Run all tests
python -m pytest tests/ -v

# Run specific test file
python -m pytest tests/test_auth.py -v

# Run specific test
python -m pytest tests/test_tickets.py::test_create_ticket -v
```

### Test Environment

`tests/conftest.py` points `DATABASE_URL` at a throwaway temp SQLite file and forces mock-AI/no-rate-limit **before** the app is imported, so tests never touch a developer database. Each test still calls its own cleanup helper.

### Test Dependencies

```bash
pip install pytest fastapi pytest-testclient
```

### Test Coverage

Current test coverage (50 tests) includes:
- Authentication: register, login, validation
- Tickets: CRUD operations, workspace isolation, AI classification/priority
- Knowledge base: upload (txt/pdf), search, keyword fallback, workspace isolation, citations, no-context degradation
- Approval lifecycle: edit/approve/reject/send transitions, history, cross-workspace guards, analytics from real AIResponse records
- AI evals: labeled classification fixtures (accuracy gate), citation ground-truth, root-cause contract, unauthenticated-analytics rejection
- Frontend gates in CI: `eslint`, `tsc --noEmit`, `next build` (no Playwright suite yet)

## Development

### Local Development

```bash
# Backend
cd backend
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Frontend
cd frontend
npm run dev
```

### Environment Variables

Create a `.env` file in the backend directory:
```
OPENAI_API_KEY=sk-your-key-here
SECRET_KEY=your-secret-key
DATABASE_URL=sqlite:///./resolveai.db
```

### Deployment

```bash
# Frontend (Vercel)
vercel deploy

# Backend (Render)
# Set environment variables in Render dashboard
# Deploy via GitHub integration

# Database
# Use managed PostgreSQL with pgvector extension
```

## API Change Log

### v1.0.0 - Initial Release
- Auth registration and login
- Ticket CRUD operations
- AI classification and priority
- Knowledge base upload and search
- AI response assistant with human approval
- Business analytics dashboard
- PostgreSQL + SQLite support
- Rule-based AI fallback