"""API del motor único de comentarios (/api/comments) + compatibilidad legacy para /api/posts/{id}/comments."""
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from utils.security import get_current_user, get_current_user_optional
from models.user import User
from services import comments as S

router = APIRouter(prefix="/comments", tags=["comments"])


class CommentIn(BaseModel):
    target_type: str
    target_id: str
    content: str = Field(..., min_length=1, max_length=2000)
    parent_id: Optional[str] = None
    mentions: Optional[list] = None
    mentions_map: Optional[dict] = None


class EditIn(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


def _u(user: User) -> dict:
    return {"id": user.id, "name": user.name, "username": getattr(user, "username", None), "created_at": getattr(user, "created_at", None)}


@router.get("")
async def list_comments(target_type: str, target_id: str, skip: int = 0, limit: int = 50, user: Optional[User] = Depends(get_current_user_optional)):
    return await S.list_comments(target_type, target_id, user.id if user else None, skip=max(0, skip), limit=max(1, min(limit, 100)))


@router.get("/{comment_id}/replies")
async def list_replies(comment_id: str, user: Optional[User] = Depends(get_current_user_optional)):
    return await S.list_replies(comment_id, user.id if user else None)


@router.post("")
async def create_comment(body: CommentIn, user: User = Depends(get_current_user)):
    return await S.create_comment(_u(user), body.target_type, body.target_id, body.content, body.parent_id, body.mentions, body.mentions_map)


@router.patch("/{comment_id}")
async def edit_comment(comment_id: str, body: EditIn, user: User = Depends(get_current_user)):
    return await S.edit_comment(user.id, comment_id, body.content)


@router.delete("/{comment_id}")
async def delete_comment(comment_id: str, user: User = Depends(get_current_user)):
    return await S.delete_comment(user.id, comment_id)


class ReactIn(BaseModel):
    reaction: str = "love"


@router.post("/{comment_id}/react")
async def react(comment_id: str, body: ReactIn, user: User = Depends(get_current_user)):
    """Reacciona con la misma paleta de emojis que los posts (like/love/laugh/wow/sad/angry). Repetir la misma la quita."""
    return await S.react(_u(user), comment_id, body.reaction)


@router.post("/{comment_id}/like")
async def like_comment(comment_id: str, user: User = Depends(get_current_user)):
    return await S.toggle_like(_u(user), comment_id)


@router.post("/{comment_id}/{action}")
async def owner_action(comment_id: str, action: str, user: User = Depends(get_current_user)):
    """pin · unpin · heart · feature · hide · unhide — solo el autor del contenido."""
    return await S.owner_action(_u(user), comment_id, action)
