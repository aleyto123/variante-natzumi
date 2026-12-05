import asyncio
import json
import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

from sqlalchemy import create_engine, func, select, text
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.config import Settings, get_settings
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.modules.auth.models import User
from app.modules.complaints.models import (
    Complaint,
    ComplaintBook,
    ComplaintEvent,
    ComplaintNotification,
)
from app.modules.complaints.schemas import ComplaintCreate
from app.modules.complaints.service import register_complaint


def payload(email="persona@example.com"):
    return {
        "consumer": {
            "name": "Persona Ficticia",
            "document_type": "DNI",
            "document_number": "00000000",
            **({"email": email} if email else {"address": "Domicilio ficticio"}),
        },
        "kind": "QUEJA",
        "detail": "Datos ficticios para prueba.",
        "response_channel": "EMAIL" if email else "LETTER",
    }


async def request(app, path, *, method="GET", data=None, key=None):
    messages = []
    headers = [(b"content-type", b"application/json")]
    if key is not None:
        headers.append((b"idempotency-key", str(key).encode()))

    async def receive():
        return {"type": "http.request", "body": json.dumps(data).encode(), "more_body": False}

    async def send(message):
        messages.append(message)

    await app(
        {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": method,
            "scheme": "http",
            "path": path,
            "root_path": "",
            "query_string": b"",
            "headers": headers,
            "client": ("127.0.0.1", 45678),
            "server": ("test", 80),
        },
        receive,
        send,
    )
    start = messages[0]
    body = b"".join(message.get("body", b"") for message in messages[1:])
    return start["status"], dict(start["headers"]), json.loads(body)


class ComplaintApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
        )
        Base.metadata.create_all(self.engine, tables=[
            User.__table__, ComplaintBook.__table__, Complaint.__table__,
            ComplaintEvent.__table__, ComplaintNotification.__table__,
        ])
        self.addCleanup(self.engine.dispose)
        self.app = create_app()
        self.settings = Settings(
            _env_file=None,
            COMPLAINTS_ENABLED=True,
            COMPLAINTS_BOOK_CODE="TEST",
            COMPLAINTS_PROVIDER_NAME="Proveedor ficticio de pruebas",
            COMPLAINTS_PROVIDER_RUC="00000000000",
            COMPLAINTS_PROVIDER_ADDRESS="Domicilio ficticio de pruebas",
            COMPLAINTS_IDEMPOTENCY_SECRET="clave-ficticia-de-pruebas-larga-000",
        )
        self.app.dependency_overrides[get_settings] = lambda: self.settings

        def db_session():
            with Session(self.engine) as db:
                yield db

        self.app.dependency_overrides[get_db] = db_session

    def post(self, data, key):
        return asyncio.run(
            request(self.app, "/api/v1/complaints", method="POST", data=data, key=key)
        )

    def counts(self):
        with Session(self.engine) as db:
            return tuple(
                db.scalar(select(func.count()).select_from(model))
                for model in (Complaint, ComplaintEvent, ComplaintNotification)
            )

    def test_health_and_disabled_intake(self):
        self.settings.COMPLAINTS_ENABLED = False
        self.assertEqual(asyncio.run(request(self.app, "/health"))[0], 200)
        self.assertEqual(self.post(payload(), uuid4())[0], 503)
        self.assertEqual(self.counts(), (0, 0, 0))

    def test_receipt_retry_conflict_and_no_personal_data_in_response(self):
        key = uuid4()
        status, headers, body = self.post(payload(), key)
        self.assertEqual(status, 201)
        self.assertEqual(headers[b"cache-control"], b"no-store")
        self.assertEqual(body["data"]["receipt_email_status"], "PENDING")
        self.assertNotIn("persona@example.com", json.dumps(body))
        status, _, replay = self.post(payload(), key)
        self.assertEqual(status, 200)
        self.assertEqual(body, replay)
        self.assertEqual(self.post({**payload(), "detail": "Otro detalle"}, key)[0], 409)
        self.assertEqual(self.counts(), (1, 1, 1))

        status, _, second = self.post(payload(None), uuid4())
        self.assertEqual(status, 201)
        self.assertEqual(second["data"]["receipt_email_status"], "NO_EMAIL")
        self.assertIn("-000000002-", second["data"]["case_number"])
        self.assertEqual(self.counts(), (2, 2, 1))

    def test_invalid_input_uses_redacted_error(self):
        status, _, body = self.post({**payload(), "detail": " "}, uuid4())
        self.assertEqual(status, 422)
        self.assertNotIn("persona@example.com", json.dumps(body))
        self.assertEqual(self.post(payload(), None)[0], 422)
        self.assertEqual(self.counts(), (0, 0, 0))

    def test_database_error_rolls_back_case_number_and_queue(self):
        with self.engine.begin() as conn:
            conn.exec_driver_sql(
                "CREATE TRIGGER reject_events BEFORE INSERT ON complaint_events "
                "BEGIN SELECT RAISE(ABORT, 'forced failure'); END"
            )
        key = uuid4()
        self.assertEqual(self.post(payload(), key)[0], 503)
        self.assertEqual(self.counts(), (0, 0, 0))
        with self.engine.begin() as conn:
            conn.exec_driver_sql("DROP TRIGGER reject_events")
        status, _, body = self.post(payload(), key)
        self.assertEqual(status, 201)
        self.assertIn("-000000001-", body["data"]["case_number"])


@unittest.skipUnless(
    os.getenv("LKM_COMPLAINTS_TEST_DATABASE_URL"),
    "Requiere URL explícita de PostgreSQL desechable",
)
class ComplaintPostgresTests(unittest.TestCase):
    def test_concurrent_registration(self):
        engine = create_engine(os.environ["LKM_COMPLAINTS_TEST_DATABASE_URL"])
        self.addCleanup(engine.dispose)
        schema = "test_complaints_" + uuid4().hex
        with engine.connect() as conn:
            database = conn.scalar(text("SELECT current_database()"))
            self.assertTrue(database.endswith("_test"), "Usa una base desechable *_test")
            conn.execute(text(f'CREATE SCHEMA "{schema}"'))
            conn.commit()

        def remove_schema():
            with engine.begin() as conn:
                conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))

        self.addCleanup(remove_schema)
        isolated = engine.execution_options(schema_translate_map={None: schema})
        Base.metadata.create_all(isolated, tables=[
            User.__table__, ComplaintBook.__table__, Complaint.__table__,
            ComplaintEvent.__table__, ComplaintNotification.__table__,
        ])
        same_key = uuid4()
        keys = [same_key, same_key, uuid4(), uuid4()]
        barrier = Barrier(len(keys), timeout=10)

        def register(key):
            with Session(isolated) as db:
                barrier.wait()
                return register_complaint(
                    db, key=key, data=ComplaintCreate.model_validate(payload()),
                    book_code="TEST", provider={"name": "Proveedor ficticio"},
                    secret=b"secret-only-for-complaints-integration-tests",
                )

        with ThreadPoolExecutor(max_workers=len(keys)) as executor:
            results = list(executor.map(register, keys))
        self.assertEqual(results[0].case_number, results[1].case_number)
        self.assertEqual(sum(result.created for result in results), 3)
        with Session(isolated) as db:
            self.assertEqual(list(db.scalars(select(Complaint.number).order_by(Complaint.number))),
                             [1, 2, 3])
            self.assertEqual(db.scalar(select(func.count()).select_from(ComplaintEvent)), 3)
            self.assertEqual(db.scalar(select(func.count()).select_from(ComplaintNotification)), 3)
