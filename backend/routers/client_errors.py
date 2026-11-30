"""Registro de errores del cliente (editor de tarjetas): tarjeta, paso y acción que lo provocó, para diagnóstico posterior."""
from datetime import datetime, timezone
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from models.user import User
from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from routers.bruno_packages import is_admin
from fastapi import HTTPException

router = APIRouter(prefix="/client-errors", tags=["client-errors"])


class ClientErrorBody(BaseModel):
    scope: str = "card_editor"
    message: str
    stack: Optional[str] = None
    card_id: Optional[str] = None
    step: Optional[str] = None
    action: Optional[str] = None
    url: Optional[str] = None
    extra: Optional[dict] = None


@router.post("", status_code=201)
async def log_client_error(body: ClientErrorBody, request: Request, user: Optional[User] = Depends(get_current_user_optional)):
    doc = {"id": str(uuid.uuid4()), "scope": body.scope[:40], "message": body.message[:500], "stack": (body.stack or "")[:4000], "card_id": body.card_id, "step": body.step,
           "action": (body.action or "")[:120], "url": (body.url or "")[:300], "extra": body.extra or {}, "user_id": user.id if user else None,
           "ua": (request.headers.get("user-agent") or "")[:300], "created_at": datetime.now(timezone.utc).isoformat()}
    await db.client_errors.insert_one(dict(doc))
    return {"id": doc["id"]}


@router.get("/admin")
async def list_client_errors(limit: int = 100, user: User = Depends(get_current_user)):
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    rows = await db.client_errors.find({}, {"_id": 0}).sort("created_at", -1).limit(min(limit, 500)).to_list(min(limit, 500))
    return {"items": rows}
