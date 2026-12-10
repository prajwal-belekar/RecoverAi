# ResolveAI - Testing Guide

## Overview

This document describes the testing strategy and provides instructions for running the test suite.

## Test Categories

### 1. Backend Tests (Pytest)

#### Location
`tests/` directory

#### How to Run
```bash
cd backend
python -m pytest tests/ -v
```

#### Test Files
- `test_auth.py` - Authentication flow (register, login)
- `test_tickets.py` - Ticket CRUD, AI classification/priority
- `test_knowledge_retrieval.py` - KB upload/search/workspace isolation
- `test_citations.py` - Citation validity, no-context fallback
- `test_approval_tracking.py` - Approval lifecycle, analytics from real records
- `test_ai_quality.py` - End-to-end AI pipeline
- `test_ai_evals.py` - Labeled-eval fixtures (classification accuracy gate ≥0.75), citation ground truth, root-cause contract, analytics-auth regression

50 tests total. `tests/conftest.py` runs before any app import: it redirects `DATABASE_URL` to a throwaway temp SQLite file, forces `USE_MOCK_AI=true`, unsets `OPENAI_API_KEY`, and disables rate limiting — so the suite is deterministic and never touches a developer database. Individual tests still clean tables via their own helpers.

### Running Tests

```bash
# Run all tests
python -m pytest tests/ -v

# Run specific test file
python -m pytest tests/test_auth.py -v

# Run specific test
python -m pytest tests/test_tickets.py::test_create_ticket -v
```

### Test Isolation
Each test function cleans the database before running to ensure isolation:
- `conftest.py` binds the app to an isolated temp-file SQLite DB (never the dev `resolveai.db`)
- Tables are emptied by each suite's `clean_db()` helper before its tests
- Mock-AI + rate-limit-off keep runs deterministic and under the per-minute limits

### Adding New Tests
1. Create a new file in `tests/` directory
2. Follow the naming convention: `test_*.py`
3. Include `clean_db()` at the start of each test function
4. Use `login()` helper to authenticate
5. Use unique ticket/IDs to avoid conflicts

### Example Test Pattern
```python
def test_something():
    clean_db()  # Clean database before test
    login_response = login()  # Authenticate
    # Test logic
    response = client.post(...)
    assert response.status_code == 200
    assert response.json()['field'] == 'expected_value'
```

## Frontend Tests

There is no Playwright/E2E suite yet. The enforced frontend gates (locally and in CI) are:

```bash
cd frontend
npm run lint        # eslint — must have 0 errors
npm run typecheck   # tsc --noEmit
npm run build       # next build (also prerenders every route)
```

Planned Playwright coverage: registration/login flow, dashboard loading, ticket
creation + AI approval, knowledge-base upload, navigation and error states.

## Quality Gates

### Code Quality
- All new features must have test coverage
- No breaking changes without deprecation period
- Type checking with TypeScript/Strict mode

### Performance
- API response time < 2 seconds (local development)
- Database query optimization
- Embedding generation caching

### Security
- Cross-workspace guards tested on AI response actions/history and KB isolation
- Unauthenticated analytics rejection tested (`test_ai_evals.py`)
- Ticket PATCH validates status/priority enums and assignee workspace membership
- Rate limiting is implemented on AI/upload endpoints but disabled under test (see conftest); a dedicated 429 test is still TODO

## Compliance

### Privacy
- No personally identifiable information in test data
- Database cleaned after test suite
- No real customer data used

### Reliability
- Tests are deterministic (no random values)
- Database state is predictable after cleanup
- Failures provide clear error messages