"""BRUNO IA como agente dentro de la app.

- context(): resumen privado del usuario (saldo Octo, rango, tarjetas, tiendas, avisos) que se añade a cada mensaje para que la IA sepa de qué habla.
- AGENT_GUIDE: mapa de la app + sintaxis de acciones. La IA PROPONE acciones con [DO:accion|{json}|Etiqueta]; la app muestra un botón
  «Confirmar» y solo entonces llama a POST /api/ai/agent/execute. Nada se ejecuta sin el toque del usuario.
- execute(): lista blanca de acciones, validadas y ejecutadas con los permisos del propio usuario (las mismas reglas que la app).
- Dinero: la IA NUNCA mueve Octo ni paga. octo_transfer_prepare solo abre la billetera con los datos listos; el usuario confirma ahí.
"""
import re
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException

from utils.database import db

AGENT_GUIDE = """
## Modo agente (acciones dentro de BRUNO)
Puedes llevar al usuario a cualquier sección con [ACTION:route:/ruta|Etiqueta] y PROPONER acciones reales con:
[DO:accion|{"arg":"valor"}|Etiqueta corta]
La app le muestra un botón «Confirmar»; nada pasa hasta que el usuario toca. Propón UNA acción por paso y explica en una frase qué hará.
Acciones disponibles (usa exactamente estos nombres y argumentos):
- follow_user {"username":"@usuario"} · unfollow_user {"username":"@usuario"}
- like_post {"post_id":"id"}
- create_post {"text":"texto", "visibility":"public|followers"}
- send_message {"username":"@usuario", "text":"mensaje"}
- update_profile {"bio":"...", "display_name":"..."} (solo los campos que el usuario pidió)
- save_store {"store_id":"id"}
- set_language {"lang":"es|en|pt|gn"} · set_theme {"theme":"light|dark"}
- create_card {"type":"personal|empresarial|negocio|servicios|lugares", "title":"nombre"} → abre el editor con el borrador
- octo_transfer_prepare {"username":"@usuario", "currency":"oro|plata|bronce", "amount":10} → SOLO abre la billetera con los datos; el usuario confirma allí
- schedule_post {"text":"texto", "when":"2026-12-20T18:00:00-05:00", "visibility":"public|followers"} → programa una publicación (hora con zona del usuario)
- create_card_draft {"type":"personal|empresarial|negocio|servicios|lugares", "title":"...", "subtitle":"...", "description":"..."} → crea un BORRADOR real de B-Card y abre el editor
- create_product {"store_id":"id", "title":"...", "price":25, "description":"...", "category":"...", "stock":10, "listing_type":"product|service|rental"} → crea el producto en su tienda (luego sube fotos en el editor)
- store_promo {"store_id":"id", "segment":"saved|followers|buyers|repeat|saved_no_purchase|cart|unfinished|all", "title":"...", "message":"...", "code":"OPCIONAL", "days":7} → envía una promoción a sus clientes
- mark_notifications_read {} → marca todas sus notificaciones como leídas
Consultas (se muestran solas, sin confirmar; úsalas cuando el usuario pida ver datos, historiales o reportes):
- search {"q":"texto", "type":"all|users|stores|products|cards|posts"} → busca en BRUNO
- sales_report {"store_id":"id opcional", "days":30} → ventas, ingresos, productos top, pedidos por enviar y clientes
- octo_report {"days":30} → movimientos Octo, entradas/salidas por moneda y racha
- history {"kind":"purchases|orders|posts|notifications|octo"} → su historial reciente
Capacidades de asesor: con el CONTEXTO PRIVADO puedes analizar ventas, clientes y publicaciones; dar recomendaciones de gestión (precios,
promociones a clientes que guardaron la tienda o dejaron el carrito, horarios de publicación), armar informes en texto claro con cifras,
y explicar Octo (Oro = dinero real, Plata = canjeable, Bronce = puntos de actividad; metas diarias, racha, límites, cómo ganar y retirar).
Cuando des un informe, termina con 1–3 acciones concretas (botones [DO:…] o [ACTION:route:…]).
Reglas: nunca inventes ids; si no tienes el id, ofrece la sección con [ACTION:route:...]. Nunca pidas contraseñas, códigos ni datos de tarjeta.
No ejecutes pagos ni transferencias: solo octo_transfer_prepare. Si el usuario pide algo que no está en la lista, llévalo a la sección correcta.
Mapa de BRUNO: /feed (inicio) · /reels · /map (B-Map) · /mall (B-Mall 3D) · /mall/my-stores (mis tiendas) · /mall/store/new (montar tienda) ·
/mall/cart (carrito) · /mall/mine (Mi B-Mall) · /marketplace · /cards/new (crear B-Card) · /cards/examples (plantillas) · /my-profile (perfil) ·
/my-profile?tab=cards (mis B-Cards) · /chat · /notifications · /search · /octo (billetera Octo) · /ranking (ranking semanal) · /points (puntos y rangos) ·
/lives · /lives/start (empezar B-Live) · /gamer (B-Gamer) · /gamer/arcade · /book (B-ook) · /camera · /grupos · /events · /my-purchases · /earnings (ingresos) ·
/saved (guardados) · /my-gifts · /nfc/manage (NFC PIUP) · /settings (ajustes) · /discover (personas sugeridas) ·
/mall/store/{id}/clientes (clientes de una tienda) · /mall/store/{id}/sales (ventas) · /octo?tab=analitica · /octo?tab=reportes · /octocoins (dudas Octo).
"""

_LANG_NAMES = {"es": "español", "en": "English (US)", "pt": "português (Brasil)", "gn": "guaraní (avañe'ẽ) con español paraguayo cuando haga falta"}
_CUR = {"oro": "A", "gold": "A", "a": "A", "plata": "B", "silver": "B", "b": "B", "bronce": "C", "bronze": "C", "c": "C"}


async def context(user, lang: str = "es") -> str:
    """Resumen privado para la IA (no se guarda en la conversación pública ni se muestra a terceros)."""
    uid = user.id
    parts = [f"Idioma de la interfaz del usuario: {_LANG_NAMES.get(lang, 'español')} → responde SIEMPRE en ese idioma.",
             f"Fecha y hora actual (UTC): {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')} — para programar, pide o asume la hora local del usuario."]
    try:
        from services import octo as O  # noqa: PLC0415
        b = await O.balances(uid)
        parts.append(f"Saldo Octo: {b['A']['amount']} Oro · {b['B']['amount']} Plata · {b['C']['amount']} Bronce.")
    except Exception:  # noqa: BLE001
        pass
    try:
        from routers.points import get_user_level  # noqa: PLC0415
        pd = await db.user_points.find_one({"user_id": uid}, {"_id": 0, "total_points": 1, "streak_days": 1}) or {}
        lv = get_user_level(int(pd.get("total_points") or 0))
        parts.append(f"Puntos: {int(pd.get('total_points') or 0)} · rango {lv['name']} {lv['badge']} · racha {int(pd.get('streak_days') or 0)} días.")
    except Exception:  # noqa: BLE001
        pass
    cards = [c async for c in db.cards.find({"user_id": uid, "is_deleted": {"$ne": True}}, {"_id": 0, "id": 1, "title": 1, "card_type": 1, "is_draft": 1}).limit(8)]
    if cards:
        parts.append("Sus B-Cards: " + "; ".join(f"{c.get('title') or 'sin nombre'} ({c.get('card_type')}{', borrador' if c.get('is_draft') else ''}, id {c['id']})" for c in cards))
    stores = [s async for s in db.mall_stores.find({"owner_id": uid, "status": {"$ne": "deleted"}}, {"_id": 0, "id": 1, "name": 1, "status": 1}).limit(5)]
    if stores:
        parts.append("Sus tiendas: " + "; ".join(f"{s['name']} ({s.get('status')}, id {s['id']})" for s in stores))
    # ventas y clientes de sus tiendas (últimos 30 días)
    try:
        since = datetime.fromtimestamp(datetime.now(timezone.utc).timestamp() - 30 * 86400, tz=timezone.utc).isoformat()
        for st in stores[:3]:
            rows = await db.marketplace_orders.find({"$or": [{"store_id": st["id"]}, {"store_ids": st["id"]}], "created_at": {"$gte": since}},
                                                    {"_id": 0, "status": 1, "total_minor": 1, "currency": 1, "items": 1}).to_list(500)
            paid = [o for o in rows if o.get("status") in ("paid", "processing", "ready", "shipped", "delivered")]
            pend = sum(1 for o in rows if o.get("status") in ("paid", "processing"))
            top = {}
            for o in paid:
                for it in o.get("items") or []:
                    top[it.get("title") or it.get("product_id")] = top.get(it.get("title") or it.get("product_id"), 0) + int(it.get("quantity") or 1)
            topt = ", ".join(f"{k} ×{v}" for k, v in sorted(top.items(), key=lambda x: -x[1])[:3])
            saved = await db.mall_saved_stores.count_documents({"store_id": st["id"]})
            nprod = await db.marketplace_products.count_documents({"store_id": st["id"], "status": "active"})
            parts.append(f"Tienda {st['name']} (30 días): {len(paid)} ventas · {sum(int(o.get('total_minor') or 0) for o in paid) / 100:.2f} {(paid[0].get('currency') if paid else 'usd').upper()}"
                         f" · {pend} por despachar · {len(rows) - len(paid)} sin pagar/cancelados · {saved} clientes la guardaron · {nprod} productos activos" + (f" · top: {topt}" if topt else ""))
    except Exception:  # noqa: BLE001
        pass
    try:
        posts = await db.posts.find({"user_id": uid, "is_deleted": {"$ne": True}}, {"_id": 0, "likes_count": 1, "comments_count": 1, "views_count": 1, "visibility": 1, "created_at": 1}).sort("created_at", -1).to_list(20)
        if posts:
            sched = sum(1 for p in posts if p.get("visibility") == "scheduled")
            pub = [p for p in posts if p.get("visibility") != "scheduled"][:10]
            parts.append(f"Publicaciones recientes: {len(pub)} · promedio {sum(int(p.get('likes_count') or 0) for p in pub) / max(1, len(pub)):.1f} me gusta, "
                         f"{sum(int(p.get('comments_count') or 0) for p in pub) / max(1, len(pub)):.1f} comentarios, {sum(int(p.get('views_count') or 0) for p in pub) / max(1, len(pub)):.0f} vistas · {sched} programadas.")
        prof = await db.user_profiles.find_one({"user_id": uid}, {"_id": 0, "followers_count": 1, "following_count": 1}) or {}
        parts.append(f"Seguidores: {int(prof.get('followers_count') or 0)} · sigue a {int(prof.get('following_count') or 0)}.")
    except Exception:  # noqa: BLE001
        pass
    try:
        from services import octo as O  # noqa: PLC0415
        mv = (await O.history(uid, limit=6))[:6]
        if mv:
            parts.append("Últimos movimientos Octo: " + "; ".join(f"{m.get('concept')} {'+' if int(m.get('amount') or 0) > 0 else ''}{m.get('amount')} {m.get('currency')}" for m in mv))
    except Exception:  # noqa: BLE001
        pass
    buys = await db.marketplace_orders.find({"buyer_id": uid}, {"_id": 0, "status": 1, "store_name": 1, "total_minor": 1, "created_at": 1}).sort("created_at", -1).to_list(3)
    if buys:
        parts.append("Sus últimas compras: " + "; ".join(f"{b.get('store_name') or 'tienda'} {int(b.get('total_minor') or 0) / 100:.2f} ({b.get('status')})" for b in buys))
    unread = await db.notifications.count_documents({"user_id": uid, "read": False})
    parts.append(f"Notificaciones sin leer: {unread}.")
    return "[CONTEXTO PRIVADO DEL USUARIO — úsalo para responder, no lo repitas entero]\n" + "\n".join(parts) + "\n[FIN DEL CONTEXTO]\n\n"


async def _user_by_handle(handle: str) -> dict:
    h = str(handle or "").strip().lstrip("@").lower()
    if not re.fullmatch(r"[a-z0-9._]{2,32}", h):
        raise HTTPException(status_code=400, detail="Indica un @usuario válido")
    u = await db.users.find_one({"username": {"$regex": f"^{re.escape(h)}$", "$options": "i"}}, {"_id": 0, "id": 1, "username": 1, "name": 1})
    if not u:
        raise HTTPException(status_code=404, detail=f"No existe @{h}")
    return u


def _text(v, n: int) -> str:
    s = str(v or "").strip()
    if not s:
        raise HTTPException(status_code=400, detail="Falta el texto")
    return s[:n]


async def execute(user, action: str, args: Optional[dict]) -> dict:
    """Ejecuta una acción confirmada por el usuario. Devuelve {ok, message, route?}."""
    a = args if isinstance(args, dict) else {}
    uid = user.id
    if action in ("follow_user", "unfollow_user"):
        t = await _user_by_handle(a.get("username"))
        if t["id"] == uid:
            raise HTTPException(status_code=400, detail="No puedes seguirte a ti mismo")
        following = await db.follows.find_one({"follower_id": uid, "following_id": t["id"]}, {"_id": 0, "id": 1})
        if (action == "follow_user") != bool(following):
            from routers.social import toggle_follow  # noqa: PLC0415
            await toggle_follow(t["id"], {"id": uid, "name": user.name, "username": getattr(user, "username", None)})
        return {"ok": True, "message": f"{'Sigues' if action == 'follow_user' else 'Dejaste de seguir'} a @{t['username']}", "route": f"/@{t['username']}"}
    if action == "like_post":
        from routers.posts_feed import toggle_like, LikeBody  # noqa: PLC0415
        await toggle_like(str(a.get("post_id") or ""), LikeBody(liked=True), user)
        return {"ok": True, "message": "Te gusta la publicación"}
    if action == "create_post":
        from routers.posts_feed import create_post, PostCreate  # noqa: PLC0415
        vis = a.get("visibility") if a.get("visibility") in ("public", "followers") else "public"
        p = await create_post(PostCreate(content=_text(a.get("text"), 2000), visibility=vis), user)
        pid = p.get("id") if isinstance(p, dict) else getattr(p, "id", None)
        return {"ok": True, "message": "Publicado", "route": f"/post/{pid}" if pid else "/feed"}
    if action == "send_message":
        t = await _user_by_handle(a.get("username"))
        from routers.posts_feed import create_or_get_chat, send_message, MessageCreate  # noqa: PLC0415
        chat = await create_or_get_chat(t["id"], user)
        cid = chat.get("id") if isinstance(chat, dict) else getattr(chat, "id", None)
        await send_message(cid, MessageCreate(content=_text(a.get("text"), 2000)), user)
        return {"ok": True, "message": f"Mensaje enviado a @{t['username']}", "route": f"/chat?c={cid}"}
    if action == "update_profile":
        from routers.posts_feed import update_user_profile, UserProfileUpdate  # noqa: PLC0415
        data = {k: str(a[k]).strip()[:n] for k, n in (("bio", 300), ("display_name", 60)) if a.get(k)}
        if not data:
            raise HTTPException(status_code=400, detail="Nada que cambiar")
        await update_user_profile(UserProfileUpdate(**data), user)
        return {"ok": True, "message": "Perfil actualizado", "route": "/my-profile"}
    if action == "save_store":
        sid = str(a.get("store_id") or "")
        if not await db.mall_stores.find_one({"id": sid, "status": {"$ne": "deleted"}}, {"_id": 0, "id": 1}):
            raise HTTPException(status_code=404, detail="Tienda no encontrada")
        await db.mall_saved_stores.update_one({"user_id": uid, "store_id": sid}, {"$setOnInsert": {"user_id": uid, "store_id": sid, "saved_at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
        return {"ok": True, "message": "Tienda guardada en Mi B-Mall", "route": "/mall/mine"}
    if action == "set_language":
        lang = a.get("lang")
        if lang not in ("es", "en", "pt", "gn"):
            raise HTTPException(status_code=400, detail="Idioma no válido")
        await db.user_preferences.update_one({"user_id": uid}, {"$set": {"language": lang, "language_set_at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
        return {"ok": True, "message": "Idioma cambiado", "client": {"language": lang}}
    if action == "set_theme":
        theme = a.get("theme")
        if theme not in ("light", "dark"):
            raise HTTPException(status_code=400, detail="Tema no válido")
        await db.user_preferences.update_one({"user_id": uid}, {"$set": {"theme": theme}}, upsert=True)
        return {"ok": True, "message": "Tema cambiado", "client": {"theme": theme}}
    if action == "create_card":
        ctype = a.get("type") if a.get("type") in ("personal", "empresarial", "negocio", "servicios", "lugares") else "personal"
        title = str(a.get("title") or "").strip()[:80]
        q = f"?type={ctype}" + (f"&title={re.sub(r'[^\\w áéíóúñÁÉÍÓÚÑ.-]', '', title)}" if title else "")
        return {"ok": True, "message": "Abriendo el editor de B-Card", "route": f"/cards/new{q}"}
    if action == "octo_transfer_prepare":
        t = await _user_by_handle(a.get("username"))
        cur = _CUR.get(str(a.get("currency") or "").lower())
        try:
            amount = int(a.get("amount"))
        except (TypeError, ValueError):
            amount = 0
        if not cur or amount <= 0:
            raise HTTPException(status_code=400, detail="Indica moneda (oro, plata o bronce) y una cantidad")
        # nunca se transfiere aquí: la billetera abre con los datos y el usuario confirma con sus propios controles
        return {"ok": True, "message": "Revisa y confirma la transferencia en tu billetera", "route": f"/octo?send=@{t['username']}&cur={cur}&amount={amount}"}
    if action == "schedule_post":
        from routers.posts_feed import create_post, PostCreate  # noqa: PLC0415
        when = str(a.get("when") or "").strip()
        try:
            dt = datetime.fromisoformat(when.replace("Z", "+00:00"))
            dt = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            raise HTTPException(status_code=400, detail="Indica fecha y hora (ej. 2026-12-20T18:00)") from None
        if dt <= datetime.now(timezone.utc):
            raise HTTPException(status_code=400, detail="Elige una hora futura")
        vis = a.get("visibility") if a.get("visibility") in ("public", "followers") else "public"
        await create_post(PostCreate(content=_text(a.get("text"), 2000), visibility=vis, scheduled_at=dt.isoformat(), source="bruno_ai"), user)
        return {"ok": True, "message": f"Publicación programada para {dt.astimezone().strftime('%d/%m %H:%M')}", "route": "/my-profile"}
    if action == "create_card_draft":
        from routers.cards import create_card, CardCreate  # noqa: PLC0415
        ctype = a.get("type") if a.get("type") in ("personal", "empresarial", "negocio", "servicios", "lugares") else "personal"
        c = await create_card(CardCreate(card_type=ctype, title=str(a.get("title") or "").strip()[:80], subtitle=(str(a.get("subtitle") or "").strip()[:120] or None),
                                         description=(str(a.get("description") or "").strip()[:600] or None), is_draft=True), user)
        cid = c.get("id") if isinstance(c, dict) else getattr(c, "id", None)
        return {"ok": True, "message": "Borrador de B-Card creado: complétalo y publícalo", "route": f"/cards/{cid}/edit" if cid else "/my-profile?tab=cards"}
    if action == "create_product":
        from routers.marketplace import create_product, ProductCreate  # noqa: PLC0415
        sid = str(a.get("store_id") or "")
        st = await db.mall_stores.find_one({"id": sid, "owner_id": uid, "status": {"$ne": "deleted"}}, {"_id": 0, "id": 1})
        if not st:
            raise HTTPException(status_code=404, detail="Elige una de tus tiendas")
        try:
            price = float(a.get("price"))
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Indica el precio") from None
        lt = a.get("listing_type") if a.get("listing_type") in ("product", "service", "rental") else "product"
        stock = a.get("stock")
        p = await create_product(ProductCreate(title=_text(a.get("title"), 120), description=str(a.get("description") or a.get("title") or "")[:2000], price=price,
                                               category=str(a.get("category") or "general")[:40], stock=int(stock) if str(stock or "").isdigit() else None,
                                               listing_type=lt, store_id=sid), user)
        pid = p.get("id") if isinstance(p, dict) else getattr(p, "id", None)
        return {"ok": True, "message": "Producto creado: agrega sus fotos para que se vea mejor", "route": f"/mall/p/{pid}/edit" if pid else f"/mall/store/{sid}"}
    if action == "store_promo":
        from routers.store_crm import crm_send_promo, PromoBody  # noqa: PLC0415
        sid = str(a.get("store_id") or "")
        r = await crm_send_promo(sid, PromoBody(segment=str(a.get("segment") or "saved"), title=_text(a.get("title"), 80), message=_text(a.get("message"), 400),
                                                code=(str(a.get("code") or "").strip()[:30] or None), days=int(a.get("days") or 7) if str(a.get("days") or "7").isdigit() else 7), user)
        return {"ok": True, "message": f"Promoción enviada a {r.get('sent', 0)} clientes", "route": f"/mall/store/{sid}/clientes"}
    if action == "mark_notifications_read":
        n = await db.notifications.update_many({"user_id": uid, "read": False}, {"$set": {"read": True, "is_read": True}})
        return {"ok": True, "message": f"{n.modified_count} notificaciones marcadas como leídas", "route": "/notifications"}
    if action in READ_ACTIONS:
        return await _read(user, action, a)
    raise HTTPException(status_code=400, detail="Acción no disponible para BRUNO IA")


READ_ACTIONS = ("search", "sales_report", "octo_report", "history")


def _rx(q: str) -> dict:
    return {"$regex": re.escape(q[:60]), "$options": "i"}


async def _read(user, action: str, a: dict) -> dict:
    """Consultas de solo lectura: devuelven un pequeño informe {title, rows:[{label, value, route}]} que la app muestra en el chat."""
    uid = user.id
    if action == "search":
        q = str(a.get("q") or "").strip()
        if len(q) < 2:
            raise HTTPException(status_code=400, detail="¿Qué busco?")
        t = a.get("type") or "all"
        rows = []
        if t in ("all", "users"):
            async for u in db.users.find({"$or": [{"username": _rx(q)}, {"name": _rx(q)}], "is_deleted": {"$ne": True}}, {"_id": 0, "id": 1, "name": 1, "username": 1}).limit(5):
                rows.append({"label": u.get("name") or u.get("username"), "value": f"@{u.get('username')}" if u.get("username") else "Persona", "route": f"/profile/{u['id']}"})
        if t in ("all", "stores"):
            async for st in db.mall_stores.find({"name": _rx(q), "status": "active"}, {"_id": 0, "id": 1, "name": 1, "category": 1}).limit(5):
                rows.append({"label": st["name"], "value": st.get("category") or "Tienda", "route": f"/mall/store/{st['id']}"})
        if t in ("all", "products"):
            async for p in db.marketplace_products.find({"title": _rx(q), "status": "active"}, {"_id": 0, "id": 1, "title": 1, "price": 1, "currency": 1}).limit(5):
                rows.append({"label": p["title"], "value": f"{p.get('price')} {p.get('currency') or 'USD'}", "route": f"/mall/p/{p['id']}"})
        if t in ("all", "cards"):
            async for c in db.cards.find({"title": _rx(q), "is_public": True, "is_draft": {"$ne": True}}, {"_id": 0, "id": 1, "title": 1, "card_type": 1}).limit(5):
                rows.append({"label": c.get("title"), "value": "B-Card", "route": f"/c/{c['id']}"})
        if t in ("all", "posts"):
            async for p in db.posts.find({"content": _rx(q), "visibility": "public", "is_deleted": {"$ne": True}}, {"_id": 0, "id": 1, "content": 1}).sort("created_at", -1).limit(5):
                rows.append({"label": (p.get("content") or "")[:60], "value": "Publicación", "route": f"/post/{p['id']}"})
        return {"ok": True, "message": f"{len(rows)} resultados para «{q}»" if rows else f"No encontré nada para «{q}»", "report": {"title": f"Búsqueda: {q}", "rows": rows[:15]}}
    if action == "sales_report":
        days = max(1, min(int(a.get("days") or 30) if str(a.get("days") or "30").isdigit() else 30, 365))
        q = {"owner_id": uid, "status": {"$ne": "deleted"}}
        if a.get("store_id"):
            q["id"] = str(a["store_id"])
        stores = await db.mall_stores.find(q, {"_id": 0, "id": 1, "name": 1}).to_list(10)
        if not stores:
            return {"ok": True, "message": "Aún no tienes tiendas", "route": "/mall/store/new"}
        since = datetime.fromtimestamp(datetime.now(timezone.utc).timestamp() - days * 86400, tz=timezone.utc).isoformat()
        rows = []
        for st in stores:
            orders = await db.marketplace_orders.find({"$or": [{"store_id": st["id"]}, {"store_ids": st["id"]}], "created_at": {"$gte": since}}, {"_id": 0}).to_list(2000)
            paid = [o for o in orders if o.get("status") in ("paid", "processing", "ready", "shipped", "delivered", "partially_refunded")]
            rev = sum(int(o.get("total_minor") or 0) for o in paid) / 100
            buyers = len({o.get("buyer_id") for o in paid})
            refunds = sum(1 for o in orders if o.get("status") in ("refunded", "partially_refunded", "disputed"))
            unpaid = sum(1 for o in orders if o.get("status") in ("pending_payment", "expired", "failed"))
            pend = sum(1 for o in orders if o.get("status") in ("paid", "processing"))
            cur = (paid[0].get("currency") if paid else "usd").upper()
            rows += [{"label": f"{st['name']} · ventas", "value": f"{len(paid)} · {rev:.2f} {cur}", "route": f"/mall/store/{st['id']}/sales"},
                     {"label": "Ticket promedio", "value": f"{(rev / max(1, len(paid))):.2f} {cur}"},
                     {"label": "Compradores distintos", "value": str(buyers), "route": f"/mall/store/{st['id']}/clientes"},
                     {"label": "Por despachar", "value": str(pend), "route": f"/mall/store/{st['id']}/sales"},
                     {"label": "Pagos a medias / devoluciones", "value": f"{unpaid} / {refunds}", "route": f"/mall/store/{st['id']}/clientes"},
                     {"label": "Guardaron la tienda", "value": str(await db.mall_saved_stores.count_documents({"store_id": st["id"]}))}]
        return {"ok": True, "message": f"Informe de ventas · últimos {days} días", "report": {"title": f"Ventas · {days} días", "rows": rows}}
    if action == "octo_report":
        from services import octo as O  # noqa: PLC0415
        days = max(1, min(int(a.get("days") or 30) if str(a.get("days") or "30").isdigit() else 30, 365))
        since = datetime.fromtimestamp(datetime.now(timezone.utc).timestamp() - days * 86400, tz=timezone.utc).isoformat()
        mv = [m for m in await O.history(uid, limit=300) if str(m.get("created_at") or "") >= since]
        names = {"A": "Oro", "B": "Plata", "C": "Bronce"}
        rows = []
        for c in ("A", "B", "C"):
            inn = sum(int(m["amount"]) for m in mv if m.get("currency") == c and int(m.get("amount") or 0) > 0)
            out = -sum(int(m["amount"]) for m in mv if m.get("currency") == c and int(m.get("amount") or 0) < 0)
            rows.append({"label": f"Octo {names[c]}", "value": f"+{inn} / −{out}", "route": "/octo?tab=analitica"})
        b = await O.balances(uid)
        rows.append({"label": "Saldo actual", "value": f"{b['A']['amount']} Oro · {b['B']['amount']} Plata · {b['C']['amount']} Bronce", "route": "/octo"})
        try:
            sk = await O.streak_info(uid)
            rows.append({"label": "Racha", "value": f"{sk.get('current', 0)} días"})
        except Exception:  # noqa: BLE001
            pass
        for m in mv[:5]:
            rows.append({"label": str(m.get("concept"))[:50], "value": f"{'+' if int(m.get('amount') or 0) > 0 else ''}{m.get('amount')} {names.get(m.get('currency'), '')}", "route": "/octo?tab=movimientos"})
        return {"ok": True, "message": f"Tu Octo · últimos {days} días", "report": {"title": f"Octo · {days} días", "rows": rows}}
    if action == "history":
        kind = a.get("kind") or "purchases"
        rows = []
        if kind == "purchases":
            async for o in db.marketplace_orders.find({"buyer_id": uid}, {"_id": 0, "id": 1, "status": 1, "store_name": 1, "total_minor": 1, "created_at": 1}).sort("created_at", -1).limit(10):
                rows.append({"label": f"{o.get('store_name') or 'Tienda'} · {str(o.get('created_at'))[:10]}", "value": f"{int(o.get('total_minor') or 0) / 100:.2f} · {o.get('status')}", "route": "/purchases"})
        elif kind == "orders":
            async for o in db.marketplace_orders.find({"seller_id": uid}, {"_id": 0, "status": 1, "store_name": 1, "total_minor": 1, "created_at": 1, "store_id": 1}).sort("created_at", -1).limit(10):
                rows.append({"label": f"{o.get('store_name') or 'Venta'} · {str(o.get('created_at'))[:10]}", "value": f"{int(o.get('total_minor') or 0) / 100:.2f} · {o.get('status')}", "route": f"/mall/store/{o.get('store_id')}/sales" if o.get("store_id") else "/earnings"})
        elif kind == "posts":
            async for p in db.posts.find({"user_id": uid, "is_deleted": {"$ne": True}}, {"_id": 0, "id": 1, "content": 1, "likes_count": 1, "comments_count": 1, "visibility": 1, "scheduled_at": 1}).sort("created_at", -1).limit(10):
                lab = (p.get("content") or "Publicación")[:50]
                val = f"programada {str(p.get('scheduled_at'))[:16]}" if p.get("visibility") == "scheduled" else f"♥ {int(p.get('likes_count') or 0)} · 💬 {int(p.get('comments_count') or 0)}"
                rows.append({"label": lab, "value": val, "route": f"/post/{p['id']}"})
        elif kind == "notifications":
            async for n in db.notifications.find({"user_id": uid}, {"_id": 0, "message": 1, "created_at": 1, "url": 1, "read": 1}).sort("created_at", -1).limit(10):
                rows.append({"label": (n.get("message") or "")[:70], "value": ("" if n.get("read") else "● ") + str(n.get("created_at"))[:10], "route": n.get("url") or "/notifications"})
        elif kind == "octo":
            return await _read(user, "octo_report", {"days": 30})
        else:
            raise HTTPException(status_code=400, detail="Historial no disponible")
        return {"ok": True, "message": f"{len(rows)} registros", "report": {"title": {"purchases": "Tus compras", "orders": "Tus ventas", "posts": "Tus publicaciones", "notifications": "Tus avisos"}.get(kind, "Historial"), "rows": rows}}
    raise HTTPException(status_code=400, detail="Consulta no disponible")


async def log_action(user_id: str, action: str, args: dict, result: dict) -> None:
    try:
        await db.ai_agent_actions.insert_one({"id": str(uuid.uuid4()), "user_id": user_id, "action": action, "args": {str(k)[:30]: str(v)[:200] for k, v in (args or {}).items()},
                                              "ok": bool(result.get("ok")), "created_at": datetime.now(timezone.utc).isoformat()})
    except Exception:  # noqa: BLE001
        pass
