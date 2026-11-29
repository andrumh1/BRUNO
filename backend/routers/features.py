from fastapi import APIRouter, Depends
from pydantic import BaseModel

from models.user import User
from utils.security import get_current_user
from utils.features import FEATURES, get_features, set_feature
from routers.bruno_packages import is_admin
from fastapi import HTTPException

router = APIRouter(prefix="/features", tags=["features"])


class FeatureBody(BaseModel):
    key: str
    on: bool


@router.get("")
async def public_features():
    return await get_features()


@router.get("/admin")
async def admin_features(user: User = Depends(get_current_user)):
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    flags = await get_features(fresh=True)
    return {"items": [{"key": k, "label": v, "on": flags[k]} for k, v in FEATURES.items()]}


@router.put("/admin")
async def admin_set_feature(body: FeatureBody, user: User = Depends(get_current_user)):
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    return await set_feature(body.key, body.on, user.id)
