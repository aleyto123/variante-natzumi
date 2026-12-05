import unittest

from pydantic import ValidationError

from app.core.config import Settings
from app.modules.complaints.router import enabled_book
from app.modules.complaints.schemas import ComplaintCreate
from app.modules.complaints.service import ComplaintsUnavailable


def example():
    return {
        "consumer": {
            "name": "Persona Ficticia",
            "document_type": "DNI",
            "document_number": "00000000",
            "email": "persona@example.com",
        },
        "kind": "RECLAMO",
        "subject": {"type": "PRODUCTO", "description": "Artículo ficticio", "amount": "10.50"},
        "detail": "Detalle de una prueba.",
        "requested_action": "Revisar el caso.",
        "response_channel": "EMAIL",
    }


class ComplaintSchemaTests(unittest.TestCase):
    def test_disabled_and_incomplete_configuration(self):
        for enabled in (False, True):
            with self.subTest(enabled=enabled), self.assertRaises(ComplaintsUnavailable):
                enabled_book(Settings(_env_file=None, COMPLAINTS_ENABLED=enabled))

    def test_valid_email_and_address_only(self):
        self.assertEqual(ComplaintCreate.model_validate(example()).consumer.name, "Persona Ficticia")
        data = example()
        data["consumer"].pop("email")
        data["consumer"]["address"] = "Domicilio de prueba"
        data["response_channel"] = "LETTER"
        self.assertIsNone(ComplaintCreate.model_validate(data).consumer.email)

    def test_minor_requires_contact_for_representative(self):
        data = example()
        data["consumer"]["is_minor"] = True
        with self.assertRaises(ValidationError):
            ComplaintCreate.model_validate(data)
        data["consumer"]["representative"] = {"name": "Representante ficticio"}
        with self.assertRaises(ValidationError):
            ComplaintCreate.model_validate(data)
        data["consumer"]["representative"]["phone"] = "999 000 111"
        self.assertIsNotNone(ComplaintCreate.model_validate(data).consumer.representative)

    def test_invalid_fields(self):
        invalid = (
            ("consumer", "document_number", "abc12345"),
            ("consumer", "phone", "(+)...."),
            ("consumer", "email", "incorrecto"),
            ("subject", "amount", "-5.00"),
            ("subject", "amount", "12.001"),
        )
        for block, field, value in invalid:
            with self.subTest(field=field, value=value), self.assertRaises(ValidationError):
                data = example()
                data[block][field] = value
                ComplaintCreate.model_validate(data)
        for field, value in (("detail", "  "), ("response_channel", "LETTER"), ("other", "x")):
            with self.subTest(field=field), self.assertRaises(ValidationError):
                data = example()
                data[field] = value
                ComplaintCreate.model_validate(data)

    def test_complaint_without_subject_or_classification_is_accepted(self):
        data = example()
        del data["kind"], data["subject"]
        self.assertIsNone(ComplaintCreate.model_validate(data).kind)
