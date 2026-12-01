from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.assistant import service
from app.database import get_session
from app.investigation import provider
from app.main import app
from sqlalchemy.orm import Session


def client_for(db_engine):
    def test_session():
        with Session(db_engine) as session:
            yield session
    app.dependency_overrides[get_session] = test_session
    return TestClient(app)


def test_offline_answer_when_ai_is_not_configured(db_engine):
    service._recent.clear()
    try:
        with client_for(db_engine) as client:
            r = client.post('/assistant/chat', json={'messages': [{'role': 'user', 'content': 'what is this?'}], 'language': 'ar'})
            assert r.status_code == 200
            assert r.json()['mode'] == 'offline'
            assert 'ProofLine' in r.json()['reply']
    finally:
        app.dependency_overrides.pop(get_session, None)


def test_ai_answer_uses_page_context_and_never_sends_raw_rows(db_engine, monkeypatch):
    service._recent.clear()
    monkeypatch.setenv('AI_PROVIDER', 'gemini')
    monkeypatch.setenv('GEMINI_API_KEY', 'dummy-gemini-key')
    captured = {}
    class FakeClient:
        def __init__(self, **kwargs):
            captured['client'] = kwargs
            self.chat = SimpleNamespace(completions=self)
        def __enter__(self):
            return self
        def __exit__(self, *args):
            pass
        def create(self, **kwargs):
            captured['request'] = kwargs
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='Hello! Pick a problem.'))])
    monkeypatch.setattr(provider, 'OpenAI', FakeClient)
    try:
        with client_for(db_engine) as client:
            r = client.post('/assistant/chat', json={'messages': [{'role': 'user', 'content': 'help'}], 'page': 'Reliability Lab'})
            assert r.json() == {'reply': 'Hello! Pick a problem.', 'mode': 'ai', 'model': 'gemini-2.5-flash'}
            system = captured['request']['messages'][0]['content']
            assert 'Reliability Lab' in system
            assert captured['client']['base_url'] == provider.GEMINI_BASE_URL
            assert 'tools' not in captured['request']
            assert 'dummy-gemini-key' not in str(captured['request'])
    finally:
        app.dependency_overrides.pop(get_session, None)


def test_provider_failure_falls_back_and_rate_limit_applies(db_engine, monkeypatch):
    service._recent.clear()
    monkeypatch.setenv('AI_PROVIDER', 'gemini')
    monkeypatch.setenv('GEMINI_API_KEY', 'dummy-gemini-key')
    class Broken:
        def __init__(self, **kwargs):
            raise RuntimeError('network secret details')
    monkeypatch.setattr(provider, 'OpenAI', Broken)
    try:
        with client_for(db_engine) as client:
            body = {'messages': [{'role': 'user', 'content': 'hi'}]}
            first = client.post('/assistant/chat', json=body)
            assert first.json()['mode'] == 'offline' and 'secret' not in first.text
            for _ in range(service.LIMIT_PER_WINDOW - 1):
                client.post('/assistant/chat', json=body)
            assert client.post('/assistant/chat', json=body).status_code == 429
    finally:
        app.dependency_overrides.pop(get_session, None)


def test_incident_context_keeps_only_numbers():
    text = service.incident_context({'incident_type': 'DUPLICATE_RECORDS', 'affected_count': 2, 'stage': 'raw_to_clean',
                                     'detected_at': 'x', 'evidence': {'counts': {'raw_count': 8, 'note': 'CUST-02'},
                                                                      'affected_order_ids': ['ORD-1']}})
    assert 'CUST-02' not in text and 'ORD-1' not in text and 'raw_count' in text
