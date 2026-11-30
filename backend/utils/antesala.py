"""Antesala: referencias a otras tarjetas BRUNO validadas en servidor (existen, son públicas o propias, sin ciclos) y vista pública resuelta."""
import re
from typing import Optional

from fastapi import HTTPException

from utils.database import db

UUID_RE = re.compile(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
CARD_FIELDS = {"_id": 0, "id": 1, "title": 1, "subtitle": 1, "card_type": 1, "avatar_url": 1, "banner_url": 1, "background_color": 1, "user_id": 1, "is_public": 1, "is_draft": 1, "card_design": 1}


def ref_to_id(ref: str) -> Optional[str]:
    m = UUID_RE.search(str(ref or ""))
    return m.group(0).lower() if m else None


async def included_ids(card_id: str) -> list:
    """Ids incluidos en la subtarjeta «Tarjetas incluidas» publicada/borrador de una antesala."""
    s = await db.subcards.find_one({"card_id": card_id, "kind": "tarjetas_incluidas", "status": {"$nin": ["deleted", "closed"]}}, {"_id": 0, "config.cards": 1})
    return [i for i in (ref_to_id(r) for r in ((s or {}).get("config") or {}).get("cards") or []) if i]


async def validate_refs(card: dict, refs: list) -> list:
    """Normaliza a ids; exige tarjetas existentes y públicas (o propias) y rechaza la propia tarjeta y los ciclos (A incluye B que incluye A…)."""
    ids, bad = [], []
    for r in refs:
        i = ref_to_id(r)
        if not i:
            bad.append(r)
        elif i not in ids:
            ids.append(i)
    if bad:
        raise HTTPException(status_code=400, detail={"code": "bad_ref", "message": f"Referencia no válida: {bad[0]}. Usa el enlace /c/… o el id de una tarjeta BRUNO."})
    if card["id"] in ids:
        raise HTTPException(status_code=400, detail={"code": "self_ref", "message": "La antesala no puede incluirse a sí misma"})
    found = {c["id"]: c async for c in db.cards.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "user_id": 1, "is_public": 1, "is_draft": 1, "card_type": 1})}
    for i in ids:
        c = found.get(i)
        if not c:
            raise HTTPException(status_code=400, detail={"code": "missing_ref", "message": f"No existe una tarjeta con id {i[:8]}…"})
        if c["user_id"] != card["user_id"] and (not c.get("is_public") or c.get("is_draft")):
            raise HTTPException(status_code=400, detail={"code": "private_ref", "message": f"La tarjeta {i[:8]}… no es pública: solo puedes incluir tarjetas públicas o tuyas"})
    # ciclos: recorrer las antesalas incluidas (profundidad acotada)
    seen, frontier, depth = set(), [i for i in ids if found[i].get("card_type") == "antesala"], 0
    while frontier and depth < 6:
        nxt = []
        for a in frontier:
            if a in seen:
                continue
            seen.add(a)
            inc = await included_ids(a)
            if card["id"] in inc:
                raise HTTPException(status_code=400, detail={"code": "cycle", "message": f"Ciclo detectado: la antesala {a[:8]}… ya incluye esta tarjeta"})
            sub = {c["id"]: c async for c in db.cards.find({"id": {"$in": inc}, "card_type": "antesala"}, {"_id": 0, "id": 1})}
            nxt.extend(sub.keys())
        frontier, depth = nxt, depth + 1
    return ids


async def resolve_public(card_id: str, viewer_id: Optional[str], pin: Optional[str]) -> dict:
    """Vista pública de la antesala: acceso (público / PIN / invitados), tarjetas incluidas resueltas y destacada."""
    subs = {s["kind"]: s async for s in db.subcards.find({"card_id": card_id, "status": "published"}, {"_id": 0})}
    card = await db.cards.find_one({"id": card_id}, {"_id": 0, "user_id": 1})
    owner = bool(card and viewer_id == card["user_id"])
    acc = (subs.get("acceso") or {}).get("config") or {}
    mode = acc.get("mode") or "public"
    if not owner and mode == "pin" and (acc.get("pin") or "") and (pin or "") != str(acc.get("pin")):
        return {"access": "pin", "locked": True, "cards": []}
    if not owner and mode == "invited":
        u = await db.users.find_one({"id": viewer_id}, {"_id": 0, "username": 1}) if viewer_id else None
        handles = {str(h).lstrip("@").lower() for h in acc.get("invited") or []}
        if not u or (u.get("username") or "").lower() not in handles:
            return {"access": "invited", "locked": True, "cards": []}
    inc = (subs.get("tarjetas_incluidas") or {}).get("config") or {}
    ids = [i for i in (ref_to_id(r) for r in inc.get("cards") or []) if i]
    rows = {c["id"]: c async for c in db.cards.find({"id": {"$in": ids}, "is_public": True, "is_draft": {"$ne": True}}, CARD_FIELDS)}
    cards = []
    for i in ids:
        c = rows.get(i)
        if not c:
            continue
        cards.append({"id": c["id"], "title": c.get("title"), "subtitle": c.get("subtitle"), "card_type": c.get("card_type"), "avatar_url": c.get("avatar_url"), "banner_url": c.get("banner_url"),
                      "color": ((c.get("card_design") or {}).get("background") or {}).get("color") or c.get("background_color"), "url": f"/c/{c['id']}"})
    feat = ref_to_id(((subs.get("destacada") or {}).get("config") or {}).get("card") or "")
    return {"access": mode, "locked": False, "layout": inc.get("layout") or "grid", "cards": cards, "featured": feat if feat in rows else None, "featured_reason": ((subs.get("destacada") or {}).get("config") or {}).get("reason")}
