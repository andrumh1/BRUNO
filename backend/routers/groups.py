"""Grupos (Comunidades Fase 2) · /api/groups"""
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from models.user import User
from utils.security import get_current_user, get_current_user_optional
from services import groups as GS

router = APIRouter(prefix="/groups", tags=["groups"])


def _u(user: User) -> dict:
    return {"id": user.id, "name": user.name, "username": getattr(user, "username", None), "is_admin": bool(getattr(user, "is_admin", False))}


class GroupIn(BaseModel):
    name: str = Field(..., min_length=3, max_length=60)
    description: Optional[str] = Field("", max_length=500)
    join_mode: str = "open"
    cover_url: Optional[str] = None


class GroupPatch(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    join_mode: Optional[str] = None
    cover_url: Optional[str] = None
    status: Optional[str] = None


@router.get("/mine")
async def mine(user: User = Depends(get_current_user)):
    return await GS.my_groups(user.id)


@router.get("/by/{user_id}")
async def groups_of(user_id: str, user: Optional[User] = Depends(get_current_user_optional)):
    return {"items": await GS.groups_of(user_id, user.id if user else None)}


@router.post("")
async def create(body: GroupIn, user: User = Depends(get_current_user)):
    return await GS.create_group(_u(user), body.name, body.description or "", body.join_mode, body.cover_url)


@router.get("/{gid}")
async def detail(gid: str, user: Optional[User] = Depends(get_current_user_optional)):
    return await GS.detail(gid, user.id if user else None)


@router.patch("/{gid}")
async def patch(gid: str, body: GroupPatch, user: User = Depends(get_current_user)):
    return await GS.update_group(user.id, gid, body.model_dump(exclude_unset=True))


@router.post("/{gid}/join")
async def join(gid: str, user: User = Depends(get_current_user)):
    return await GS.join(_u(user), gid)


@router.post("/{gid}/leave")
async def leave(gid: str, user: User = Depends(get_current_user)):
    return await GS.leave(user.id, gid)


@router.get("/{gid}/members")
async def members(gid: str, status: str = "active", skip: int = 0, limit: int = 50, user: Optional[User] = Depends(get_current_user_optional)):
    return await GS.list_members(gid, user.id if user else None, status, skip, min(limit, 200))


@router.post("/{gid}/members/{uid}/{action}")
async def member_action(gid: str, uid: str, action: str, user: User = Depends(get_current_user)):
    """approve | reject | remove | ban | unban (solo el creador)."""
    return await GS.member_action(user.id, gid, uid, action)


@router.get("/{gid}/posts")
async def posts(gid: str, skip: int = 0, limit: int = 20, user: User = Depends(get_current_user)):
    return await GS.group_posts(gid, user.id, skip, min(limit, 50))
