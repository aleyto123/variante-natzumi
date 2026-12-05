from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, model_validator

Name = Annotated[str, StringConstraints(min_length=2, max_length=150)]
Address = Annotated[str, StringConstraints(min_length=5, max_length=300)]
Phone = Annotated[
    str, StringConstraints(min_length=7, max_length=25, pattern=r"^\+?[0-9 ().-]+$")
]


class ComplaintInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Contact(ComplaintInput):
    name: Name
    address: Address | None = None
    email: Annotated[EmailStr, Field(max_length=254)] | None = None
    phone: Phone | None = None

    @model_validator(mode="after")
    def check_phone(self) -> "Contact":
        if self.phone is not None and not 7 <= sum(c.isdigit() for c in self.phone) <= 15:
            raise ValueError("El teléfono debe tener entre 7 y 15 dígitos.")
        return self


class Consumer(Contact):
    document_type: Literal["DNI", "CE"]
    document_number: Annotated[str, StringConstraints(min_length=1, max_length=20)]
    is_minor: bool = False
    representative: Contact | None = None

    @model_validator(mode="after")
    def check_identity(self) -> "Consumer":
        number = self.document_number
        if self.document_type == "DNI":
            if not (len(number) == 8 and number.isascii() and number.isdecimal()):
                raise ValueError("El DNI debe tener ocho dígitos.")
        elif not (number.isascii() and number.isalnum()):
            raise ValueError("El CE debe ser alfanumérico.")
        if not (self.address or self.email):
            raise ValueError("Indica un domicilio o un correo electrónico.")
        if self.is_minor:
            if not self.representative or not (
                self.representative.address or self.representative.email
                or self.representative.phone
            ):
                raise ValueError("Indica el nombre y contacto del representante.")
        elif self.representative is not None:
            raise ValueError("Los datos del representante aplican a menores de edad.")
        return self


class ComplaintSubject(ComplaintInput):
    type: Literal["PRODUCTO", "SERVICIO"]
    description: Annotated[str, StringConstraints(min_length=1, max_length=500)]
    amount: Annotated[
        Decimal, Field(ge=0, max_digits=12, decimal_places=2, allow_inf_nan=False)
    ] | None = None


class ComplaintCreate(ComplaintInput):
    consumer: Consumer
    subject: ComplaintSubject | None = None
    kind: Literal["RECLAMO", "QUEJA"] | None = None
    detail: Annotated[str, StringConstraints(min_length=1, max_length=4000)]
    requested_action: Annotated[str, StringConstraints(min_length=1, max_length=2000)] | None = None
    response_channel: Literal["EMAIL", "LETTER"]
    order_reference: Annotated[str, StringConstraints(min_length=1, max_length=80)] | None = None

    @model_validator(mode="after")
    def check_channel(self) -> "ComplaintCreate":
        if self.response_channel == "EMAIL" and not self.consumer.email:
            raise ValueError("Indica un correo para recibir la respuesta.")
        if self.response_channel == "LETTER" and not self.consumer.address:
            raise ValueError("Indica un domicilio para recibir la respuesta.")
        return self
