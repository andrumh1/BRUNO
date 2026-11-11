"""User models."""
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from datetime import datetime, timezone
from typing import Optional
import uuid


class UserRole(str):
    PERSONAL = "personal"
    ADMIN_EMPRESA = "admin_empresa"
    SUPER_ADMIN = "super_admin"


class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: EmailStr
    name: str
    role: str = UserRole.PERSONAL
    company_id: Optional[str] = None
    email_verified: Optional[bool] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    is_active: bool = True
    # Identidad única OVC (@usuario) y teléfono verificado
    username: Optional[str] = None
    username_set_at: Optional[str] = None
    email_login_disabled: Optional[bool] = None
    phone: Optional[str] = None
    phone_verified: Optional[bool] = None
    avatar_url: Optional[str] = None


class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: str = UserRole.PERSONAL
    platform: Optional[str] = None
    username: Optional[str] = None


class UserLogin(BaseModel):
    """Login por @usuario o teléfono verificado (+ contraseña). `email` se acepta solo para cuentas que aún no eligieron su @."""
    identifier: Optional[str] = None
    email: Optional[str] = None
    password: str
    platform: Optional[str] = None
    remember: Optional[bool] = True


class Token(BaseModel):
    access_token: str
    token_type: str
    user: User
    refresh_token: Optional[str] = None
    expires_in: Optional[int] = None
