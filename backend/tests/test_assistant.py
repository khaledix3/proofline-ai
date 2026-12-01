import json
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


def upload(client, headers, csv=None):
    csv = csv or ('order_id,customer_id,quantity,unit_price,order_date\n'
                  'A-1,SECRET-C1,2,10.00,2026-01-01\nA-1,SECRET-C1,2,10.00,2026-01-01\n'
                  'A-2,,1,5.00,2026-01-02\nA-3,SECRET-C3,3,1.50,2026-01-02\n')
    return client.post('/pipeline-runs/upload', json={'csv': csv, 'name': 'shop.csv'}, headers=headers).json()['id']


def fake_ai(monkeypatch, captured):
    monkeypatch.setenv('AI_PROVIDER', 'gemini')
    monkeypatch.setenv('GEMINI_API_KEY', 'dummy-gemini-key')
    class FakeClient:
        def __init__(self, **kwargs):
            self.chat = SimpleNamespace(completions=self)
        def __enter__(self):
            return self
        def __exit__(self, *args):
            pass
        def create(self, **kwargs):
            captured.append(kwargs['messages'][0]['content'])
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='Your file: 2 fine orders.'))])
    monkeypatch.setattr(provider, 'OpenAI', FakeClient)


def test_file_facts_summary_and_chat_use_real_numbers_only_for_the_owner(db_engine, monkeypatch):
    service._recent.clear()
    captured = []
    mine = {'X-Visitor-Token': 'visitor-token-owner-1234'}
    other = {'X-Visitor-Token': 'visitor-token-other-5678'}
    try:
        with client_for(db_engine) as client:
            run_id = upload(client, mine)
            fake_ai(monkeypatch, captured)
            summary = client.post('/assistant/file-summary', json={'run_id': run_id}, headers=mine).json()
            assert summary['mode'] == 'ai' and summary['summary'] == 'Your file: 2 fine orders.'
            facts = summary['facts']
            assert facts['orders_in_file'] == 4 and facts['ok_orders'] == 2 and facts['rejected_orders'] == 2
            assert facts['rejected_by_reason'] == {'DUPLICATE_ORDER_ID': 1, 'INVALID_CUSTOMER_ID': 1}
            assert facts['ok_value_total'] == '24.50'
            assert facts['ok_orders_per_day'] == {'2026-01-01': 1, '2026-01-02': 1}
            assert [line['line'] for line in facts['rejected_lines']] == [3, 4]
            assert 'SECRET' not in json.dumps(facts) and 'SECRET' not in captured[0]
            chat = client.post('/assistant/chat', json={'messages': [{'role': 'user', 'content': 'why was line 3 rejected?'}],
                                                        'run_id': run_id}, headers=mine).json()
            assert chat['mode'] == 'ai' and 'DUPLICATE_ORDER_ID' in captured[1]
            assert client.post('/assistant/file-summary', json={'run_id': run_id}, headers=other).status_code == 404
            assert client.post('/assistant/chat', json={'messages': [{'role': 'user', 'content': 'x'}], 'run_id': run_id},
                               headers=other).status_code == 404
    finally:
        app.dependency_overrides.pop(get_session, None)
