"""Pydantic request/response models — validation and length caps live here."""
from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# ── Auth ────────────────────────────────────────────────────────────────────
class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class AuthResponse(BaseModel):
    username: str
    role: str
    csrf_token: str


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)


# ── Projects ────────────────────────────────────────────────────────────────
class ProjectIn(BaseModel):
    code: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    code: str
    title: str
    description: str


# ── Quotes ──────────────────────────────────────────────────────────────────
class QuoteIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    phone: str = Field(default="", max_length=40)
    company: str = Field(default="", max_length=120)
    client_type: str = Field(min_length=1, max_length=120)
    square_footage: int | None = Field(default=None, ge=1, le=100_000_000)
    address: str = Field(default="", max_length=300)
    dark_rooms: bool = False
    exterior_scan: bool = False
    vision_markers: bool = True
    notes: str = Field(default="", max_length=4000)
    needed_by: date | None = None
    urgency: str = Field(default="", max_length=60)


class QuoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str
    phone: str
    company: str
    client_type: str
    square_footage: int | None
    address: str
    dark_rooms: bool
    exterior_scan: bool
    vision_markers: bool
    notes: str
    needed_by: date | None
    urgency: str
    status: str
    submitted_at: datetime


class QuoteStatusUpdate(BaseModel):
    status: str = Field(pattern=r"^(new|contacted|closed)$")
