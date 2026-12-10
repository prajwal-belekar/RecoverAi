"""
AI evaluation tests: labeled fixtures for classification accuracy,
KB citation correctness, root-cause contract, and no-context degradation.
These run against the rule-based fallback (no OPENAI_API_KEY needed).
"""
import os
import tempfile

from fastapi.testclient import TestClient

from app.main import app
from app.database import engine, Base, SessionLocal
from app.models import User, Workspace, KnowledgeBase, KnowledgeChunk, Ticket, AIClassification, AIResponse, AIPriority, TicketUpdate

Base.metadata.create_all(bind=engine)
client = TestClient(app)


def clean_db():
    db = SessionLocal()
    try:
        for model in (KnowledgeChunk, KnowledgeBase, Ticket, AIClassification, AIPriority, AIResponse, TicketUpdate, User, Workspace):
            db.query(model).delete()
        db.commit()
    finally:
        db.close()


def setup_user_workspace():
    clean_db()
    client.post('/api/v1/auth/register', json={'email': 'eval@example.com', 'password': 'password123', 'name': 'Eval User'})
    login_response = client.post('/api/v1/auth/login', json={'email': 'eval@example.com', 'password': 'password123'})
    token = login_response.json()['access_token']
    headers = {'Authorization': f'Bearer {token}'}
    client.post('/api/v1/auth/workspaces', json={'name': 'Eval Workspace', 'subdomain': 'eval-workspace'}, headers=headers)
    return headers


def create_ticket(headers, title, description):
    resp = client.post('/api/v1/tickets/', json={'title': title, 'description': description, 'category': 'general'}, headers=headers)
    assert resp.status_code == 201, resp.text
    return resp.json()['id']


def upload_kb(headers, title, content):
    with tempfile.NamedTemporaryFile(mode='w', suffix='.txt', delete=False) as f:
        f.write(content)
        path = f.name
    try:
        with open(path, 'rb') as fh:
            resp = client.post('/api/v1/knowledge/upload', files={'file': (title, fh, 'text/plain')}, headers=headers)
        assert resp.status_code == 201, resp.text
        return resp.json()['id']
    finally:
        os.unlink(path)


FIXTURES = [
    ("Payment failed and card was charged twice, please refund my invoice", "billing", {"high", "critical"}),
    ("The app crashes with a technical error and is not working at all", "technical", {"high", "medium", "critical"}),
    ("I cannot login to my account, password reset says access denied", "account", {"medium", "high"}),
    ("General question: can you share more info and help about your plans?", "general", {"low", "medium"}),
]


def test_classification_accuracy_on_fixtures():
    """Eval: classification category accuracy across labeled fixtures."""
    headers = setup_user_workspace()
    results = []
    for text, expected_category, expected_urgencies in FIXTURES:
        tid = create_ticket(headers, text, text)
        resp = client.post('/api/v1/ai/classify', json={'ticket_id': tid}, headers=headers)
        assert resp.status_code == 200, resp.text
        data = resp.json()
        correct = data['category'] == expected_category and data['urgency'] in expected_urgencies
        results.append(correct)
        assert 0.0 <= data['confidence'] <= 1.0
    accuracy = sum(results) / len(results)
    assert accuracy >= 0.75, f"classification accuracy {accuracy:.2f} below 0.75 gate: {results}"


def test_citation_matches_uploaded_document():
    """Eval: generated response cites the uploaded KB document that grounds it."""
    headers = setup_user_workspace()
    upload_kb(headers, 'refund_policy.txt',
              "Refund policy: broken downloads are refunded within 30 days after contacting support with the order id. "
              "Chargebacks must be responded to within 7 days.")
    tid = create_ticket(headers, "Payment refund for broken download", "My downloaded file is broken, I need a refund for my payment.")
    client.post('/api/v1/ai/classify', json={'ticket_id': tid}, headers=headers)
    resp = client.post(f'/api/v1/ai/respond/{tid}', headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data['citations'], "expected at least one citation from the uploaded document"
    assert any(c.get('doc_title') == 'refund_policy.txt' or c.get('title') == 'refund_policy.txt' for c in data['citations'])
    assert data['has_sufficient_context'] is True


def test_no_kb_context_degrades_honestly():
    """Eval: with an empty KB the responder must admit insufficient context."""
    headers = setup_user_workspace()
    tid = create_ticket(headers, "Zxqwv unusual glorfblat topic", "Please explain glorfblat handling for zonkers.")
    client.post('/api/v1/ai/classify', json={'ticket_id': tid}, headers=headers)
    resp = client.post(f'/api/v1/ai/respond/{tid}', headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data['has_sufficient_context'] is False
    assert "sufficient information" in data['response'].lower()


def test_root_cause_endpoint_contract():
    """Root-cause: observed patterns carry labeled AI hypotheses + recommended actions."""
    headers = setup_user_workspace()
    for _ in range(2):
        tid = create_ticket(headers, "Payment failed on checkout", "My payment failed, card declined, invoice unpaid")
        client.post('/api/v1/ai/classify', json={'ticket_id': tid}, headers=headers)
    resp = client.get('/api/v1/analytics/root-cause?limit=5', headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data['total_patterns'] >= 1
    pattern = data['patterns'][0]
    assert pattern['type'] == 'observed_pattern'
    assert pattern['frequency'] >= 1
    assert pattern['hypothesis']['label'] == 'ai_hypothesis'
    assert pattern['hypothesis']['text']
    assert len(pattern['recommended_actions']) >= 1


def test_analytics_requires_auth():
    """Security regression: analytics must reject unauthenticated calls."""
    resp = client.get('/api/v1/analytics/totals')
    assert resp.status_code == 401
    resp = client.get('/api/v1/analytics/ai-performance')
    assert resp.status_code == 401
