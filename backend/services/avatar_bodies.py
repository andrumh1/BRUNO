"""Cuerpos premium del avatar (B-Mall 3D). Hombre y mujer son gratis; cada uno de los demás cuesta US$3 y queda para siempre en la cuenta.
Toda concesión pasa por la capa única de derechos (services/entitlements, producto `avatar_body`): Stripe en la web, Apple/Google en la app."""
from typing import Optional

from services import entitlements as ENT
from utils.database import db

FREE_BODIES = ("hombre", "mujer")
PREMIUM_BODIES = ("alien", "robot", "felino", "oso", "conejo", "dino", "zombi")
PRICE_USD_MINOR = ENT.PRODUCTS["avatar_body"]["price_usd_minor"]
NAMES = {"alien": "Extraterrestre", "robot": "Robot", "felino": "Felino", "oso": "Oso", "conejo": "Conejo", "dino": "Dinosaurio", "zombi": "Zombi"}


def is_premium(body: Optional[str]) -> bool:
    return body in PREMIUM_BODIES


async def owned(user_id: str) -> list:
    rows = await db.entitlements.find({"product": "avatar_body", "target_kind": "user", "target_id": user_id, "status": "active"}, {"_id": 0, "option": 1}).to_list(50)
    return list(FREE_BODIES) + sorted({r["option"] for r in rows if r.get("option") in PREMIUM_BODIES})


async def owns(user_id: str, body: str) -> bool:
    if not is_premium(body):
        return True
    return bool(await ENT.active_for("avatar_body", "user", user_id, body))


async def grant(*, user_id: str, body: str, channel: str, channel_tx_id: Optional[str], ledger_id: Optional[str], amount_minor: int = PRICE_USD_MINOR) -> dict:
    out = await ENT.grant(user_id=user_id, product="avatar_body", target_kind="user", target_id=user_id, option=body, channel=channel, channel_tx_id=channel_tx_id,
                          ledger_id=ledger_id, amount_minor=amount_minor, currency="usd", meta={"body": body})
    return out
