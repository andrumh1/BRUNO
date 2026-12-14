"""Billetera Octo: saldos Oro/Plata/Bronce (claves internas A/B/C), historial único, transferencias, referidos, compartir producto, plantillas premium con Octo y configuración (admin)."""
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from utils.security import get_current_user
from routers.sso import user_native_or_sso
from utils.database import db
from models.user import User
from services.financial import CREDIT_PACKS, is_admin, now_iso
from services import octo as O
from services import octo_guard as G

router = APIRouter(prefix="/api/octo", tags=["octo"])
logger = logging.getLogger(__name__)


def _public_config(cfg: dict) -> dict:
    return {"brand": cfg["brand"], "names": cfg["names"], "short": cfg["short"], "unit": cfg["unit"], "rates": cfg["rates"], "earn": cfg["earn"], "transfer": cfg["transfer"], "marketplace_b_discount_pct": cfg["marketplace_b_discount_pct"],
            "fee_rounding": cfg["fee_rounding"], "referral_claim_days": cfg["referral_claim_days"], "day_reset": cfg["day_reset"], "streak": cfg["streak"], "custom_gifts": cfg["custom_gifts"],
            "weekly_ranking": cfg["weekly_ranking"], "streak_reminders": cfg["streak_reminders"],
            "activation": cfg.get("activation"), "daily_goals": cfg.get("daily_goals")}


def _localize_config(cfg: dict, lang: str) -> dict:
    """Nombres de monedas y reglas de ganancia en el idioma del usuario (diccionario estático del servidor)."""
    from utils.locale import tr
    if lang == "es":
        return cfg
    out = dict(cfg)
    out["names"] = {k: tr(v, lang) for k, v in cfg["names"].items()}
    out["short"] = {k: tr(v, lang) for k, v in cfg["short"].items()}
    out["earn"] = {k: {**v, "label": tr(v.get("label"), lang)} for k, v in cfg["earn"].items()}
    return out


@router.get("/config")
async def public_config():
    from utils.locale import current_lang
    return _localize_config(_public_config(await O.get_config()), current_lang())


@router.get("/public-rules")
async def public_rules():
    """Reglas económicas vigentes para la página pública /octocoins y los Términos de Octo (solo lectura, sin sesión)."""
    from services.financial import get_fees, get_money_config  # noqa: PLC0415
    from services.entitlements import PRODUCTS  # noqa: PLC0415
    cfg, fees, money = await O.get_config(), await get_fees(), await get_money_config()
    gift_fee = float(fees.get("gift_pct") or 30)
    return {"a_per_usd": int(cfg["rates"]["a_per_usd"]), "creator_pct": round(100 - gift_fee, 2), "fee_pct": round(gift_fee, 2),
            "min_withdrawal_minor": int(money.get("min_withdrawal_minor") or 1000), "withdrawal_fee_minor": int(money.get("withdrawal_fee_minor") or 300),
            "premium_template_minor": int(PRODUCTS["premium_template"]["price_usd_minor"]), "activation_minor": int(PRODUCTS["card_activation"]["price_usd_minor"]),
            "transfer_fee_pct": 0, "transfer_min": cfg["transfer"]["min"], "transfer_daily_caps": cfg["transfer"]["daily_caps"],
            "names": cfg["names"], "views_to_money": bool(cfg.get("views_to_money_enabled"))}


@router.get("/wallet")
async def wallet(request: Request, response: Response, limit: int = 40, current_user: User = Depends(user_native_or_sso)):
    from utils.locale import recipient_lang, translate_cached, tr
    lang = await recipient_lang(current_user.id)
    cfg = await O.get_config()
    bal = await O.balances(current_user.id)
    if lang != "es":
        for k in O.CURRENCIES:
            if k in bal:
                bal[k] = {**bal[k], "name": tr(bal[k].get("name"), lang), "short": tr(bal[k].get("short"), lang), "unit": tr(bal[k].get("unit"), lang)}
    hist = await O.history(current_user.id, limit=limit)
    if lang != "es" and hist:
        m = await translate_cached([h.get("concept") for h in hist], lang)
        for h in hist:
            h["concept"] = m.get(h.get("concept"), h.get("concept"))
    today = {ev: await O.events_today(current_user.id, ev) for ev in cfg["earn"]}
    activation = await _activation_sync(current_user.id, cfg)
    return {"activation": activation, "balances": bal, "history": hist, "config": _localize_config(_public_config(cfg), lang), "earned_today": today, "streak": await O.streak_info(current_user.id, cfg),
            "custom_gifts_count": await db.creator_gifts.count_documents({"creator_id": current_user.id}),
            "packs": [{"id": k, "usd": v["usd"], "octo_a": v["usd"], "name": tr(v["name"], lang)} for k, v in CREDIT_PACKS.items()],
            "transfer_used_today": {c: await O.transferred_today(current_user.id, c) for c in O.CURRENCIES}, "username": getattr(current_user, "username", None),
            **({"warnings": [{"code": "wallet_scope_missing", "message": "Tu sesión de esta app no incluye el permiso «wallet»; vuelve a entrar con BRUNO para concederlo."}]} if _wallet_warn(request, response) else {})}


async def _activation_sync(user_id: str, cfg: dict) -> dict:
    """Estado de activación; al quedar activa cobra lo pendiente que es idempotente (premios de rango y metas de hoy)."""
    from services import octo_goals as OG  # noqa: PLC0415
    st = await OG.activation_status(user_id, cfg)
    if st["active"]:
        try:
            from routers.points import grant_level_rewards  # noqa: PLC0415
            up = await db.user_points.find_one({"user_id": user_id}, {"_id": 0, "total_points": 1}) or {}
            await grant_level_rewards(user_id, int(up.get("total_points") or 0))
            await OG.evaluate(user_id, cfg)
        except Exception:  # noqa: BLE001
            pass
    return st


@router.get("/activation")
async def activation(current_user: User = Depends(user_native_or_sso)):
    """¿Octo activados? (cuenta bancaria confirmada). Si no, a dónde ir para confirmarla."""
    return await _activation_sync(current_user.id, await O.get_config())


@router.get("/goals")
async def daily_goals(current_user: User = Depends(user_native_or_sso)):
    """Metas del día con progreso, premio y bono por cumplir todas (crece con los días seguidos)."""
    from services import octo_goals as OG  # noqa: PLC0415
    cfg = await O.get_config()
    await _activation_sync(current_user.id, cfg)
    await O.touch_streak(current_user.id)  # abrir las metas cuenta como actividad del día
    return await OG.status(current_user.id, cfg)


def _wallet_warn(request: Request, response: Response) -> bool:
    if getattr(request.state, "wallet_scope_warning", False):
        response.headers["X-Octo-Warning"] = "wallet_scope_missing"
        return True
    return False


@router.get("/history")
async def history(currency: Optional[str] = None, limit: int = 100, current_user: User = Depends(user_native_or_sso)):
    if currency and currency not in O.CURRENCIES:
        raise HTTPException(status_code=400, detail="Moneda no válida")
    rows = await O.history(current_user.id, limit=min(limit, 300), currency=currency)
    from utils.locale import recipient_lang, translate_cached  # noqa: PLC0415
    lang = await recipient_lang(current_user.id)
    if lang != "es" and rows:  # descripciones de movimientos generadas por BRUNO en el idioma del usuario
        keys = [k for k in ("concept", "description", "label", "title") if any(isinstance(r.get(k), str) for r in rows)]
        m = await translate_cached([r[k] for r in rows for k in keys if isinstance(r.get(k), str)], lang)
        for r in rows:
            for k in keys:
                if isinstance(r.get(k), str):
                    r[k] = m.get(r[k], r[k])
    return rows


class TransferBody(BaseModel):
    to_username: str
    currency: str
    amount: int  # se valida en el servicio (0, negativos y no enteros → 400 sin tocar el libro)
    note: Optional[str] = Field(None, max_length=140)
    idem: str = Field(..., min_length=8, max_length=80)  # OBLIGATORIA: reintentos y doble pulsación ejecutan UNA sola transferencia
    password: Optional[str] = Field(None, max_length=200)  # confirmación de identidad para montos altos (nunca se guarda)


async def _confirm_identity_if_needed(user: User, body: "TransferBody", request: Request) -> None:
    """Montos altos piden la contraseña (o, en cuentas sin contraseña —Apple/Google—, un inicio de sesión de los últimos 10 min).
    5 contraseñas erróneas en una hora bloquean las transferencias de la cuenta durante esa hora (protege ante robo del teléfono o de la sesión)."""
    cur = (body.currency or "").upper()
    try:
        amount = int(body.amount)
    except (TypeError, ValueError):
        return  # el servicio responde el error de cantidad
    limits = (await G.guard_config()).get("confirm_over") or {}
    limit = int(limits.get(cur) or 0)
    if not limit or amount < limit:
        return
    since = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    fails = await db.octo_confirm_fails.count_documents({"user_id": user.id, "at": {"$gte": since}})
    if fails >= 5:
        raise HTTPException(status_code=423, detail={"code": "octo_confirm_locked", "message": "Demasiados intentos. Por seguridad, las transferencias quedan pausadas una hora."})
    from utils import security as _sec  # noqa: PLC0415
    u = await db.users.find_one({"id": user.id}, {"_id": 0, "hashed_password": 1})
    if (u or {}).get("hashed_password"):
        if not body.password:
            raise HTTPException(status_code=428, detail={"code": "octo_confirm_required", "message": "Por seguridad, confirma con tu contraseña las transferencias altas.", "over": limit, "currency": cur})
        if not _sec.verify_password(body.password, u["hashed_password"]):
            await db.octo_confirm_fails.insert_one({"user_id": user.id, "at": datetime.now(timezone.utc).isoformat()})
            raise HTTPException(status_code=403, detail={"code": "octo_confirm_wrong", "message": "Contraseña incorrecta"})
        return
    tok = _sec.decode_token(_sec.token_from_request(request, None) or "") or {}
    if int(tok.get("iat") or 0) < int(datetime.now(timezone.utc).timestamp()) - 600:
        raise HTTPException(status_code=428, detail={"code": "octo_reauth_required", "message": "Por seguridad, vuelve a iniciar sesión para confirmar esta transferencia.", "over": limit, "currency": cur})


@router.post("/transfer")
async def transfer(body: TransferBody, request: Request, current_user: User = Depends(user_native_or_sso)):
    """Transferencia privada, sin corte, conserva la moneda. A en centavos (100 = 1 USD). Acepta sesión nativa o token SSO (HIVE)."""
    sender = {"id": current_user.id, "username": getattr(current_user, "username", None), "name": current_user.name}
    idem = f"{current_user.id}:{body.idem}"  # la clave del cliente solo vale para su propia cuenta
    await _confirm_identity_if_needed(current_user, body, request)
    try:
        out = await O.transfer(sender, body.to_username, (body.currency or "").upper(), body.amount, body.note or "", idem=idem)
    except G.Blocked as e:
        raise HTTPException(status_code=423, detail={"code": "octo_blocked", "rule": e.rule, "message": e.message, "alert_id": e.alert_id})
    except O.InsufficientFunds as e:
        cfg = await O.get_config()
        raise HTTPException(status_code=402, detail={"code": "octo_insufficient", "message": f"Saldo insuficiente en {O.short(e.currency, cfg)}: tienes {O.fmt(e.balance, e.currency, cfg)} y necesitas {O.fmt(e.needed, e.currency, cfg)}", "currency": e.currency, "balance": e.balance, "needed": e.needed})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    via = getattr(request.state, "sso_client_id", None)
    if via:  # el remitente siempre es el dueño del token; queda rastro del origen (app SSO) en la auditoría
        from routers.sso import _audit  # noqa: PLC0415
        await _audit("octo.transfer", current_user.id, via, request, {"to": body.to_username, "currency": (body.currency or "").upper(), "amount": body.amount, "idem": body.idem, "duplicate": bool(out.get("duplicate") or out.get("idempotent"))})
    return {**out, "balances": {k: v["amount"] for k, v in (await O.balances(current_user.id)).items() if k in O.CURRENCIES}}


@router.get("/resolve/{username}")
async def resolve_user(username: str, current_user: User = Depends(user_native_or_sso)):
    """Confirma a quién se va a transferir (nombre y avatar) antes de enviar."""
    u = await O.resolve_user(username)
    if not u:
        raise HTTPException(status_code=404, detail="No existe ningún usuario con ese @")
    prof = await db.user_profiles.find_one({"user_id": u["id"]}, {"_id": 0, "avatar_url": 1, "display_name": 1})
    return {"id": u["id"], "username": u["username"], "name": (prof or {}).get("display_name") or u.get("name"), "avatar_url": (prof or {}).get("avatar_url"), "is_self": u["id"] == current_user.id}


# ───────────────────────── compartir producto (+B) ─────────────────────────
@router.post("/share/product/{product_id}")
async def share_product(product_id: str, current_user: User = Depends(get_current_user)):
    p = await db.marketplace_products.find_one({"id": product_id}, {"_id": 0, "id": 1, "seller_id": 1, "title": 1})
    if not p:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    res = await O.earn(current_user.id, "product_share", idem=f"share:{product_id}:{current_user.id}:{day}", ref={"product_id": product_id}, note=f"Compartiste «{(p.get('title') or '')[:40]}»")
    await db.marketplace_products.update_one({"id": product_id}, {"$inc": {"shares_count": 1}})
    return res


# ───────────────────────── referidos ─────────────────────────
class ReferralBody(BaseModel):
    ref: str  # @usuario que invitó


@router.post("/referral/claim")
async def claim_referral(body: ReferralBody, current_user: User = Depends(get_current_user)):
    """Vincula al referidor (una sola vez, dentro de la ventana tras crear la cuenta). El +50 Plata se acredita cuando el referido completa su registro (correo verificado)."""
    cfg = await O.get_config()
    me = await db.users.find_one({"id": current_user.id}, {"_id": 0, "created_at": 1, "referred_by": 1, "email_verified": 1})
    if me.get("referred_by"):
        raise HTTPException(status_code=400, detail="Tu cuenta ya tiene un referidor")
    try:
        created = datetime.fromisoformat(str(me.get("created_at")).replace("Z", "+00:00"))
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
    except (ValueError, TypeError):
        created = datetime.now(timezone.utc)
    if (datetime.now(timezone.utc) - created).days > int(cfg["referral_claim_days"]):
        raise HTTPException(status_code=400, detail="La ventana para vincular un referidor ya pasó")
    ref_user = await O.resolve_user(body.ref)
    if not ref_user:
        raise HTTPException(status_code=404, detail="Ese @ no existe")
    if ref_user["id"] == current_user.id:
        raise HTTPException(status_code=400, detail="No puedes referirte a ti mismo")
    await db.users.update_one({"id": current_user.id}, {"$set": {"referred_by": ref_user["id"], "referred_at": now_iso()}})
    settled = await settle_referral(current_user.id)
    return {"linked": True, "referrer": ref_user["username"], "credited_now": bool(settled and settled.get("credited"))}


async def settle_referral(user_id: str) -> Optional[dict]:
    """+50 Plata al referidor cuando el referido completó su registro (correo verificado). Idempotente por referido."""
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "referred_by": 1, "email_verified": 1, "username": 1})
    if not u or not u.get("referred_by") or not u.get("email_verified"):
        return None
    try:  # Puntos por invitar (una vez por referido)
        from routers.points import award_points  # noqa: PLC0415
        await award_points(u["referred_by"], "invite_friend", ref=f"invite:{user_id}")
    except Exception:  # noqa: BLE001
        pass
    return await O.earn(u["referred_by"], "referral", idem=f"referral:{user_id}", ref={"referred_user_id": user_id}, note=f"Referido @{u.get('username') or ''} completó su registro")


# ───────────────────────── plantillas premium con Octo ─────────────────────────
class TemplatePayBody(BaseModel):
    template_id: str
    currency: str = "A"


@router.post("/pay/event-template/{eid}")
async def pay_event_template(eid: str, body: TemplatePayBody, current_user: User = Depends(get_current_user)):
    """Plantilla premium de tarjeta de evento pagada con Octo Oro, Plata o Bronce (precio USD de referencia × equivalencia)."""
    from routers.smart_cards import _get_event, get_settings, _fulfill
    cur = body.currency.upper()
    if cur not in O.CURRENCIES:
        raise HTTPException(status_code=400, detail="Moneda no válida")
    e = await _get_event(eid)
    if e["owner_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Solo el organizador puede comprar")
    s = await get_settings()
    tpl = next((t for t in s["templates"]["items"] if t["id"] == body.template_id and t.get("active")), None)
    if not tpl:
        raise HTTPException(status_code=404, detail="Plantilla no disponible")
    if body.template_id in (e.get("templates_owned") or []):
        raise HTTPException(status_code=409, detail="Ya tienes esta plantilla")
    usd = float((tpl.get("prices") or s["templates"]["default_price"]).get("US") or 0)
    minor = int(round(usd * 100))
    cfg = await O.get_config()
    price = O.prices_for_minor(minor, cfg)[cur]
    purchase_id = str(uuid.uuid4())
    try:
        await O.spend(current_user.id, cur, price, idem=f"template:{purchase_id}", kind="template", ref={"event_id": eid, "template_id": body.template_id, "purchase_id": purchase_id}, note=f"Plantilla premium «{tpl['name']}»")
    except O.InsufficientFunds as ex:
        raise HTTPException(status_code=402, detail={"code": "octo_insufficient", "message": f"Saldo insuficiente en {O.short(cur, cfg)}: tienes {O.fmt(ex.balance, cur, cfg)} y necesitas {O.fmt(ex.needed, cur, cfg)}", "currency": cur, "balance": ex.balance, "needed": ex.needed})
    purchase = {"id": purchase_id, "event_id": eid, "user_id": current_user.id, "kind": "template", "pack_id": None, "template_id": body.template_id, "amount": usd, "currency": "USD", "provider": f"octo_{cur.lower()}",
                "octo_currency": cur, "octo_amount": price, "status": "processing", "created_at": now_iso()}
    await db.event_purchases.insert_one(dict(purchase))
    await _fulfill(purchase, f"octo_{cur.lower()}", f"octo:{purchase_id}", current_user.id)
    return {"paid": True, "purchase_id": purchase_id, "currency": cur, "amount": price, "template_id": body.template_id, "balances": {k: v["amount"] for k, v in (await O.balances(current_user.id)).items() if k in O.CURRENCIES}}


@router.get("/prices")
async def prices(minor: int):
    """Equivalencia de un importe en centavos (A) en las tres monedas."""
    return O.prices_for_minor(int(minor), await O.get_config())


# ───────────────────────── admin ─────────────────────────
@router.get("/admin/config")
async def admin_config(current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    doc = await db.money_settings.find_one({"key": "octo"}, {"_id": 0})
    return {"effective": await O.get_config(), "defaults": O.OCTO_DEFAULTS, "overrides": {k: v for k, v in (doc or {}).items() if k not in ("key",)}}


@router.put("/admin/config")
async def admin_update_config(changes: dict, current_user: User = Depends(get_current_user)):
    """Ajusta cualquier valor de la configuración Octo (fusión profunda) sin tocar código."""
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    allowed = set(O.OCTO_DEFAULTS) - {"day_reset"}
    bad = [k for k in changes if k not in allowed]
    if bad:
        raise HTTPException(status_code=400, detail=f"Claves no válidas: {', '.join(bad)}")
    before = await O.get_config()
    doc = await db.money_settings.find_one({"key": "octo"}, {"_id": 0}) or {}
    merged = O._deep_merge({k: v for k, v in doc.items() if k in allowed}, changes)
    after_preview = O._deep_merge(O.OCTO_DEFAULTS, merged)
    errs = _validate_config(after_preview)
    if errs:
        raise HTTPException(status_code=400, detail="; ".join(errs))
    await db.money_settings.update_one({"key": "octo"}, {"$set": {"key": "octo", **merged, "updated_at": now_iso(), "updated_by": current_user.id}}, upsert=True)
    after = await O.get_config()
    diff = _diff(before, after)
    if diff:
        await db.octo_config_log.insert_one({"id": str(uuid.uuid4()), "admin_id": current_user.id, "admin_username": getattr(current_user, "username", None) or current_user.email, "changes": diff, "created_at": now_iso()})
    return after


def _flatten(d, prefix: str = "") -> dict:
    out = {}
    items = d.items() if isinstance(d, dict) else enumerate(d or [])
    for k, v in items:
        key = f"{prefix}.{k}" if prefix else str(k)
        if isinstance(v, (dict, list)):
            out.update(_flatten(v, key))
        else:
            out[key] = v
    return out


def _diff(before: dict, after: dict) -> list:
    fb, fa = _flatten(before), _flatten(after)
    return [{"path": k, "before": fb.get(k), "after": fa.get(k)} for k in sorted(set(fb) | set(fa)) if fb.get(k) != fa.get(k)]


WELCOME_VIDEO_MAX_S = 30


def _validate_config(c: dict) -> list:
    errs = []
    for ev, r in (c.get("earn") or {}).items():
        if r.get("currency") not in ("B", "C"):
            errs.append(f"{ev}: la moneda de ganancia debe ser Plata (B) o Bronce (C), nunca Oro")
        if not isinstance(r.get("amount"), int) or r["amount"] < 0:
            errs.append(f"{ev}: importe entero ≥ 0")
        if r.get("max_per_day") is not None and (not isinstance(r["max_per_day"], int) or r["max_per_day"] < 0):
            errs.append(f"{ev}: tope diario entero ≥ 0 o vacío")
    pct = c.get("marketplace_b_discount_pct")
    if not isinstance(pct, (int, float)) or not 0 <= pct <= 50:
        errs.append("descuento Marketplace: entre 0 y 50 %")
    if c.get("fee_rounding") not in ("half_up", "floor", "ceil"):
        errs.append("redondeo: half_up, floor o ceil")
    st = c.get("streak") or {}
    if any(not isinstance(st.get(k), int) or st.get(k) < 0 for k in ("start_day", "base", "step", "max")) or st.get("start_day", 0) < 1:
        errs.append("racha: start_day ≥ 1 y base/step/max enteros ≥ 0")
    for k in ("A", "B", "C"):
        if not isinstance((c.get("transfer") or {}).get("daily_caps", {}).get(k), int) or c["transfer"]["daily_caps"][k] < 0 or not isinstance(c["transfer"]["min"].get(k), int) or c["transfer"]["min"][k] < 1:
            errs.append(f"transferencias {k}: tope diario ≥ 0 y mínimo ≥ 1 (enteros)")
    if int((c.get("rates") or {}).get("a_per_usd") or 0) != 100:
        errs.append("100 Oro = 1 USD no se puede cambiar")
    cg = c.get("custom_gifts") or {}
    if not (1 <= int(cg.get("max_per_creator", 0)) <= 50) or int(cg.get("min_price_minor", 0)) < 1 or int(cg.get("max_price_minor", 0)) < int(cg.get("min_price_minor", 0)):
        errs.append("regalos personalizados: máximo 1–50 por creador y rango de precio válido")
    wr = c.get("weekly_ranking") or {}
    if wr.get("board") not in ("all", "gifts") or wr.get("currency") not in ("B", "C") or not isinstance(wr.get("prizes"), list) or not 1 <= len(wr["prizes"]) <= 10 or any(not isinstance(p, int) or p < 0 for p in wr["prizes"]):
        errs.append("ranking semanal: tabla all|gifts, premio en Plata o Bronce y lista de 1–10 premios enteros ≥ 0")
    pr = c.get("points_rewards") or {}
    if not isinstance(pr.get("enabled", True), bool) or not isinstance(pr.get("levels"), dict):
        errs.append("premios por rango: activado verdadero/falso y lista de rangos")
    for lv, r in (pr.get("levels") or {}).items():
        if not str(lv).isdigit() or not isinstance(r, dict) or r.get("currency") not in ("A", "B", "C") or not isinstance(r.get("amount"), int) or r["amount"] < 0:
            errs.append(f"premio del rango {lv}: moneda Oro/Plata/Bronce e importe entero ≥ 0")
    sr = c.get("streak_reminders") or {}
    if not isinstance(sr.get("hours_utc"), list) or not 1 <= len(sr["hours_utc"]) <= 4 or any(not isinstance(h, int) or not 0 <= h <= 23 for h in sr["hours_utc"]):
        errs.append("recordatorios de racha: entre 1 y 4 horas UTC (0–23)")
    oa = c.get("official_account") or {}
    wt = oa.get("welcome_text")
    if not isinstance(oa.get("welcome_enabled", True), bool):
        errs.append("mensaje de bienvenida: activado debe ser verdadero/falso")
    if not isinstance(wt, str) or not 10 <= len(wt.strip()) <= 1200:
        errs.append("mensaje de bienvenida de @bruno: entre 10 y 1200 caracteres")
    elif "{" in wt.replace("{name}", "") or "}" in wt.replace("{name}", ""):
        errs.append("mensaje de bienvenida: el único marcador permitido es {name}")
    wm = oa.get("welcome_media")
    if wm is not None:
        ok = isinstance(wm, dict) and wm.get("type") in ("image", "video") and isinstance(wm.get("url"), str) and wm["url"].startswith("https://")
        if ok and wm["type"] == "video" and (wm.get("duration") is None or float(wm["duration"]) > WELCOME_VIDEO_MAX_S + 0.5):
            errs.append(f"mensaje de bienvenida: el video debe durar máximo {WELCOME_VIDEO_MAX_S} s")
        elif not ok:
            errs.append("mensaje de bienvenida: adjunto no válido (imagen o video subido a BRUNO)")
    return errs


@router.get("/ranking")
async def ranking(board: str = "all", week: str = "current", current_user: User = Depends(get_current_user)):
    """Ranking semanal de creadores por Octo recibido (tabla all|gifts; semana current|last|YYYY-Www)."""
    from services import octo_cron as C  # noqa: PLC0415
    if board not in ("all", "gifts"):
        raise HTTPException(status_code=400, detail="Tabla no válida")
    wk = None if week == "current" else (C.previous_week_key() if week == "last" else week)
    if wk and not re.match(r"^\d{4}-W\d{2}$", wk):
        raise HTTPException(status_code=400, detail="Semana no válida")
    out = await C.leaderboard(board, wk, limit=10, viewer_id=current_user.id)
    out["history"] = await C.results_history(6)
    return out


@router.get("/ranking/history/{user_id}")
async def ranking_user_history(user_id: str, limit: int = 8, current_user: User = Depends(get_current_user)):
    """Puestos semanales anteriores de un creador (público para quien visita el perfil): semana, puesto, Octo, participantes, premio."""
    from services import octo_cron as C  # noqa: PLC0415
    return {"items": await C.user_history(user_id, limit=max(1, min(limit, 26)))}


@router.post("/admin/weekly-close")
async def admin_weekly_close(week: Optional[str] = None, force: bool = False, current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    from services import octo_cron as C  # noqa: PLC0415
    return await C.close_week(week, force=force)


@router.post("/admin/streak-reminders")
async def admin_streak_reminders(hour: Optional[int] = None, current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    from services import octo_cron as C  # noqa: PLC0415
    return await C.streak_reminders(hour, force=True)


@router.get("/admin/config/log")
async def admin_config_log(limit: int = 50, current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    return await db.octo_config_log.find({}, {"_id": 0}).sort("created_at", -1).limit(min(limit, 200)).to_list(min(limit, 200))


@router.get("/streak")
async def my_streak(current_user: User = Depends(get_current_user)):
    return await O.streak_info(current_user.id)


@router.post("/admin/migrate")
async def admin_migrate(current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    return {**(await O.migrate_coins()), **(await O.migrate_names()), "transfers": await O.repair_transfers()}


@router.get("/admin/overview")
async def admin_overview(current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    agg = await db.octo_wallets.aggregate([{"$match": {"user_id": {"$ne": O.PLATFORM}}}, {"$group": {"_id": None, "B": {"$sum": "$B"}, "C": {"$sum": "$C"}, "users": {"$sum": 1}}}]).to_list(1)
    plat = await db.octo_wallets.find_one({"user_id": O.PLATFORM}, {"_id": 0, "B": 1, "C": 1}) or {}
    burned = await db.octo_movements.aggregate([{"$match": {"kind": "marketplace_discount_burn"}}, {"$group": {"_id": None, "b": {"$sum": "$amount"}, "n": {"$sum": 1}}}]).to_list(1)
    by_event = await db.octo_movements.aggregate([{"$match": {"kind": "earn", "amount": {"$gt": 0}}}, {"$group": {"_id": {"event": "$event", "currency": "$currency"}, "total": {"$sum": "$amount"}, "n": {"$sum": 1}}}]).to_list(50)
    a_purchased = await db.credit_wallets.aggregate([{"$group": {"_id": None, "s": {"$sum": "$balance_minor"}}}]).to_list(1)
    return {"circulation": {"B": int((agg or [{}])[0].get("B", 0)), "C": int((agg or [{}])[0].get("C", 0)), "users": int((agg or [{}])[0].get("users", 0))}, "platform_cut": {"B": int(plat.get("B") or 0), "C": int(plat.get("C") or 0)},
            "burned_b": {"amount": -int(burned[0]["b"]) if burned else 0, "orders": int(burned[0]["n"]) if burned else 0}, "a_purchased_minor": int(a_purchased[0]["s"]) if a_purchased else 0,
            "earn_by_event": [{"event": r["_id"]["event"], "currency": r["_id"]["currency"], "total": int(r["total"]), "count": int(r["n"])} for r in by_event]}


# ───────────────────────── blindaje: libro mayor, alertas y ajustes auditados ─────────────────────────
class AdjustBody(BaseModel):
    username: Optional[str] = None
    user_id: Optional[str] = None
    currency: str
    amount: int  # positivo abona, negativo es contra-asiento (débito)
    reason: str = Field(..., min_length=10, max_length=500)


class ResolveBody(BaseModel):
    resolution: str = Field(..., min_length=3, max_length=500)


def _admin(current_user: User):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")


@router.get("/admin/ledger/verify")
async def admin_ledger_verify(limit: int = 5000, user_id: Optional[str] = None, current_user: User = Depends(get_current_user)):
    """Recalcula los sellos HMAC de los asientos y reconcilia saldos contra el libro (solo lectura)."""
    _admin(current_user)
    return await G.verify_ledger(limit=min(limit, 20000), user_id=user_id)


@router.get("/admin/alerts")
async def admin_alerts(status: Optional[str] = "open", limit: int = 100, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    return {"items": await G.list_alerts(None if status in (None, "", "all") else status, limit=min(limit, 500)), "rules": await G.guard_config()}


@router.post("/admin/alerts/{alert_id}/resolve")
async def admin_alert_resolve(alert_id: str, body: ResolveBody, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    r = await G.resolve_alert(alert_id, {"id": current_user.id, "username": getattr(current_user, "username", None)}, body.resolution)
    if not r:
        raise HTTPException(status_code=404, detail="Alerta no encontrada o ya resuelta")
    return r


@router.post("/admin/adjust")
async def admin_adjust(body: AdjustBody, current_user: User = Depends(get_current_user)):
    """Ajuste manual auditado: crea un asiento nuevo (nunca edita saldos ni asientos) con quién, cuándo y por qué."""
    _admin(current_user)
    cur = (body.currency or "").upper()
    if cur not in O.CURRENCIES:
        raise HTTPException(status_code=400, detail="Moneda no válida")
    target = None
    if body.user_id:
        target = await db.users.find_one({"id": body.user_id}, {"_id": 0, "id": 1, "username": 1})
    elif body.username:
        target = await O.resolve_user(body.username)
    if not target:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    try:
        return await G.admin_adjust({"id": current_user.id, "username": getattr(current_user, "username", None), "name": current_user.name}, target["id"], cur, body.amount, body.reason, O)
    except O.InsufficientFunds as e:
        raise HTTPException(status_code=402, detail={"code": "octo_insufficient", "message": f"Saldo insuficiente para el contra-asiento ({e.balance} disponibles)"})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/admin/adjustments")
async def admin_adjustments(limit: int = 100, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    return {"items": await G.list_adjustments(limit=min(limit, 500))}


@router.post("/admin/ledger/seal-legacy")
async def admin_ledger_seal_legacy(limit: int = 5000, current_user: User = Depends(get_current_user)):
    """Línea base: sella (una sola vez) los asientos históricos sin sello para que cualquier alteración futura se detecte. No cambia montos."""
    _admin(current_user)
    rows = await db.octo_movements.find({"seal": {"$exists": False}}, {"_id": 0}).limit(min(limit, 20000)).to_list(min(limit, 20000))
    n = 0
    for m in rows:
        r = await db.octo_movements.update_one({"id": m["id"], "seal": {"$exists": False}}, {"$set": {"seal": G.seal(m), "sealed_legacy_at": now_iso(), "sealed_by": current_user.id}})
        n += r.modified_count
    await db.octo_config_log.insert_one({"id": str(uuid.uuid4()), "action": "ledger_seal_legacy", "count": n, "admin_id": current_user.id, "created_at": now_iso()})
    return {"sealed": n, "remaining": await db.octo_movements.count_documents({"seal": {"$exists": False}})}
