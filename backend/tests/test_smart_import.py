import base64
import io
import json
from datetime import datetime
from types import SimpleNamespace

from fastapi.testclient import TestClient
from openpyxl import Workbook
from sqlalchemy.orm import Session

from app.database import get_session
from app.investigation import provider
from app.main import app
from app.smartimport.mapping import rule_mapping
from app.smartimport.reader import read_table, tidy

HEADERS = {'X-Visitor-Token': 'visitor-token-smart-import'}


def b64(data: bytes) -> str:
    return base64.b64encode(data).decode()


def client_for(db_engine):
    def test_session():
        with Session(db_engine) as session:
            yield session
    app.dependency_overrides[get_session] = test_session
    return TestClient(app)


def test_rules_understand_english_arabic_and_uci_names():
    assert rule_mapping(['Order No', 'Customer', 'Qty', 'Unit Price', 'Date']) == {
        'order_id': 'Order No', 'customer_id': 'Customer', 'quantity': 'Qty', 'unit_price': 'Unit Price', 'order_date': 'Date'}
    assert rule_mapping(['رقم الطلب', 'العميل', 'الكمية', 'السعر', 'التاريخ'])['unit_price'] == 'السعر'
    assert rule_mapping(['InvoiceNo', 'StockCode', 'Quantity', 'InvoiceDate', 'UnitPrice', 'CustomerID'])['customer_id'] == 'CustomerID'


def test_reader_handles_semicolons_excel_and_safe_tidying():
    assert read_table('a.csv', 'a;b\n1;2\n'.encode()) == (['a', 'b'], [['1', '2']])
    book = Workbook()
    sheet = book.active
    sheet.append(['Order', 'When', 'Price'])
    sheet.append(['ORD-1', datetime(2026, 1, 5), 12.5])
    data = io.BytesIO()
    book.save(data)
    assert read_table('orders.xlsx', data.getvalue()) == (['Order', 'When', 'Price'], [['ORD-1', '2026-01-05', '12.5']])
    assert tidy('order_date', '2026/1/5 08:30') == '2026-01-05'
    assert tidy('order_date', '05/01/2026') == '05/01/2026'  # Ambiguous: kept, so the check flags it.
    assert tidy('unit_price', '2,5') == '2.5'


def test_preview_and_check_any_file_end_to_end(db_engine):
    csv = 'رقم الطلب,العميل,الكمية,السعر,التاريخ\nA-1,C-1,2,12,2026-01-01\nA-1,C-1,2,12,2026-01-01\nA-2,,1,5,2026-01-02\n'
    body = {'file_name': 'shop.csv', 'content_base64': b64(csv.encode())}
    try:
        with client_for(db_engine) as client:
            preview = client.post('/smart-import/preview', json=body).json()
            assert preview['method'] == 'rules' and preview['row_count'] == 3
            assert preview['mapping']['order_id'] == 'رقم الطلب'
            result = client.post('/smart-import/check', json={**body, 'mapping': preview['mapping']}, headers=HEADERS)
            assert result.status_code == 201 or result.status_code == 200
            counts = result.json()['counts']
            assert counts == {'source_count': 3, 'accepted_count': 1, 'rejected_count': 2, 'duplicate_count': 1}
            bad = client.post('/smart-import/check', json={**body, 'mapping': {**preview['mapping'], 'quantity': 'nope'}}, headers=HEADERS)
            assert bad.json()['detail']['error'] == 'BAD_MAPPING'
            empty = client.post('/smart-import/preview', json={'file_name': 'x.csv', 'content_base64': b64(b'only,header\n')})
            assert empty.json()['detail']['error'] == 'NO_ROWS'
    finally:
        app.dependency_overrides.pop(get_session, None)


def test_ai_fills_unknown_columns_without_seeing_values(db_engine, monkeypatch):
    monkeypatch.setenv('AI_PROVIDER', 'gemini')
    monkeypatch.setenv('GEMINI_API_KEY', 'dummy-gemini-key')
    seen = {}
    class FakeClient:
        def __init__(self, **kwargs):
            self.chat = SimpleNamespace(completions=self)
        def __enter__(self):
            return self
        def __exit__(self, *args):
            pass
        def create(self, **kwargs):
            seen['payload'] = kwargs['messages'][1]['content']
            answer = {'order_id': 'Ref', 'customer_id': 'Who', 'quantity': 'N', 'unit_price': 'Each', 'order_date': 'Made up'}
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(answer)))])
    monkeypatch.setattr(provider, 'OpenAI', FakeClient)
    csv = 'Ref,Who,N,Each,On\nR-7,SECRET-CUSTOMER,2,3.5,2026-01-01\n'
    with client_for(db_engine) as client:
        preview = client.post('/smart-import/preview', json={'file_name': 'odd.csv', 'content_base64': b64(csv.encode())}).json()
    app.dependency_overrides.pop(get_session, None)
    assert preview['method'] == 'ai'
    assert preview['mapping'] == {'order_id': 'Ref', 'customer_id': 'Who', 'quantity': 'N', 'unit_price': 'Each', 'order_date': None}
    assert 'SECRET-CUSTOMER' not in seen['payload'] and 'R-7' not in seen['payload']
