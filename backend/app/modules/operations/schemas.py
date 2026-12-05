from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class SupplierCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=2, max_length=150)
    phone: str = Field(default="", max_length=40)
    notes: str = Field(default="", max_length=1000)


class QuoteCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    production_order_id: int = Field(gt=0)
    supplier_id: int = Field(gt=0)
    fabric_id: int = Field(gt=0)
    meters: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    price_per_meter: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    notes: str = Field(default="", max_length=1000)


class CutCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    production_order_id: int = Field(gt=0)
    roll_id: int = Field(gt=0)
    net_meters: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    waste_meters: Decimal = Field(default=Decimal("0"), ge=0, max_digits=10, decimal_places=2)
    remnant_meters: Decimal = Field(default=Decimal("0"), ge=0, max_digits=10, decimal_places=2)


class StageAction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    note: str = Field(default="", max_length=1000)
