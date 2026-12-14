"""@usuario único del OVC Universe (BRUNO = proveedor de identidad). Reglas, reservados, disponibilidad y sugerencias."""
import re
import unicodedata
from datetime import datetime, timezone
from typing import Optional

from utils.database import db

USERNAME_RE = re.compile(r"^[a-z][a-z0-9_.]{2,19}$")
USERNAME_RULE = "3-20 caracteres: empieza con letra; letras minúsculas, números, _ o .; sin puntos seguidos ni punto al final"
RESERVED = frozenset({"bruno", "deal", "meow", "hive", "octopus", "ovc", "admin", "support", "soporte", "oficial", "official", "root", "system",
                      "seguridad", "security", "ayuda", "help", "team", "equipo"})
OFFICIAL_HANDLE = "bruno"  # cuenta oficial: solo registrable con el correo oficial
OFFICIAL_EMAIL = "bruno@brunocard.com"


def normalize_username(value: str) -> str:
    return (value or "").strip().lstrip("@").lower()


# Anti-suplantación (solo @ nuevos; los existentes no cambian): marcas oficiales disfrazadas con números o separadores
# («brun0», «b.r.u.n.o») o combinadas con palabras de personal («bruno.soporte», «hive_oficial», «brunoapp»).
_LEET = str.maketrans({"0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g"})
_BRANDS = ("bruno", "brunocard", "hive", "octopus", "ovc", "piup", "deal", "meow")
_STAFF = ("oficial", "official", "soporte", "support", "admin", "team", "equipo", "ayuda", "help", "seguridad", "security", "staff",
          "verify", "verificado", "verified", "app", "card", "pagos", "payments", "octo", "wallet", "billetera", "mod", "moderador")


def impersonates_brand(h: str) -> bool:
    flat = h.translate(_LEET).replace(".", "").replace("_", "")
    if flat in _BRANDS and h not in _BRANDS:
        return True  # brun0, b.r.u.n.o, hive_ …
    for b in _BRANDS:
        if b in flat and flat != b:
            rest = flat.replace(b, "", 1)
            if any(rest.startswith(w) or rest.endswith(w) for w in _STAFF):
                return True
    return False


def validate_username(value: str, email: Optional[str] = None) -> Optional[str]:
    """None si es válido; si no, el motivo: invalid | reserved. El @ oficial solo lo puede tomar el correo oficial."""
    h = normalize_username(value)
    if not USERNAME_RE.fullmatch(h) or ".." in h or h.endswith("."):
        return "invalid"
    if h in RESERVED and not (h == OFFICIAL_HANDLE and (email or "").strip().lower() == OFFICIAL_EMAIL):
        return "reserved"
    if impersonates_brand(h):
        return "reserved"
    return None


def _ci(h: str) -> dict:
    return {"$regex": f"^{re.escape(h)}$", "$options": "i"}


async def username_taken(h: str, exclude_user: Optional[str] = None) -> bool:
    # @ de cuentas eliminadas: bloqueado para siempre en todo el ecosistema (BRUNO + apps SSO) — evita suplantaciones.
    if await db.retired_handles.find_one({"username": _ci(h)}, {"_id": 0, "username": 1}):
        return True
    q = {"username": _ci(h)}
    if exclude_user:
        q["id"] = {"$ne": exclude_user}
    if await db.users.find_one(q, {"_id": 0, "id": 1}):
        return True
    q2 = {"username": _ci(h)}
    if exclude_user:
        q2["user_id"] = {"$ne": exclude_user}
    if await db.user_profiles.find_one(q2, {"_id": 0, "user_id": 1}):
        return True
    res = {"handle": h, "expires_at": {"$gt": datetime.now(timezone.utc)}}
    if exclude_user:
        res["user_id"] = {"$ne": exclude_user}
    return bool(await db.sso_handle_reservations.find_one(res, {"_id": 0, "id": 1}))


async def check_username(value: str, exclude_user: Optional[str] = None, email: Optional[str] = None) -> dict:
    h = normalize_username(value)
    reason = validate_username(h, email)
    if reason:
        return {"username": h, "available": False, "reason": reason, "rule": USERNAME_RULE}
    taken = await username_taken(h, exclude_user)
    return {"username": h, "available": not taken, **({"reason": "taken"} if taken else {})}


def _slug(name: str) -> str:
    s = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9 _.]+", "", s).strip()
    s = re.sub(r"[\s.]+", ".", s).strip(".")
    s = re.sub(r"^[^a-z]+", "", s)
    return s[:20].rstrip(".")


async def suggest_usernames(name: str, limit: int = 3) -> list:
    base = _slug(name)
    parts = [p for p in re.split(r"[._]", base) if p]
    seeds = []
    if base:
        seeds.append(base)
    if len(parts) >= 2:
        seeds += [f"{parts[0]}.{parts[-1]}", f"{parts[0]}_{parts[-1]}", f"{parts[0][0]}{parts[-1]}", parts[0]]
    elif parts:
        seeds += [f"{parts[0]}.bruno", f"{parts[0]}_ovc"]
    out = []
    for s in seeds:
        s = s[:20].rstrip(".")
        if s and not validate_username(s) and s not in out and not await username_taken(s):
            out.append(s)
        if len(out) >= limit:
            return out
    stem = (parts[0] if parts else "usuario")[:16]
    for n in (1, 7, 21, 88, 101, 2026):
        cand = f"{stem}{n}"
        if not validate_username(cand) and cand not in out and not await username_taken(cand):
            out.append(cand)
        if len(out) >= limit:
            break
    return out


USERNAME_MESSAGES = {
    "invalid": USERNAME_RULE,
    "reserved": "Ese @usuario está reservado.",
    "taken": "Ese @usuario ya está en uso.",
    "already_set": "Tu @usuario ya está definido y no se puede cambiar en esta etapa.",
    "required": "Elige tu @usuario para crear la cuenta.",
}


async def username_error(reason: str, name: str = "") -> dict:
    """Única forma de rechazar un @ (registro y migración): {status, detail} con campo, mensaje y sugerencias disponibles."""
    detail = {"error": f"username_{reason}", "field": "username", "message": USERNAME_MESSAGES.get(reason, USERNAME_MESSAGES["invalid"])}
    if reason == "invalid":
        detail["rule"] = USERNAME_RULE
    if reason in ("taken", "reserved") and name:
        detail["suggestions"] = await suggest_usernames(name)
    return {"status": 409 if reason in ("taken", "reserved", "already_set") else 400, "detail": detail}


async def claim_username(user_id: str, value: str) -> dict:
    """Fija el @ UNA sola vez; a partir de ahí el correo deja de servir para iniciar sesión en esa cuenta."""
    h = normalize_username(value)
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "username": 1, "email": 1})
    reason = validate_username(h, (u or {}).get("email"))
    if reason:
        return {"ok": False, "error": reason, "rule": USERNAME_RULE}
    if (u or {}).get("username"):
        return {"ok": False, "error": "already_set", "username": u["username"]}
    if await username_taken(h, exclude_user=user_id):
        return {"ok": False, "error": "taken"}
    now = datetime.now(timezone.utc).isoformat()
    await db.users.update_one({"id": user_id}, {"$set": {"username": h, "username_set_at": now, "email_login_disabled": True}})
    await db.user_profiles.update_one({"user_id": user_id}, {"$set": {"username": h}})
    await db.sso_handle_reservations.delete_many({"user_id": user_id})
    return {"ok": True, "username": h}


async def ensure_indexes() -> None:
    await db.retired_handles.create_index("username", name="uniq_retired_handle", unique=True)
    await db.users.create_index("username", name="uniq_username", unique=True, partialFilterExpression={"username": {"$type": "string"}})
    await db.users.create_index("phone", name="uniq_verified_phone", unique=True, partialFilterExpression={"phone": {"$type": "string"}, "phone_verified": True})
