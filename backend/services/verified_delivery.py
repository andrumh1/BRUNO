"""B-MALL · Entrega verificada (productos y pedidos de restaurante). BRUNO retiene el neto del vendedor en el libro hasta que el comprador confirma.
Vendedor: foto del producto/empaque (≤ 3 días) → guía/transportista con tracking. Comprador: «recibido, todo bien» libera al instante; «con diferencia» abre disputa (dinero retenido).
Sin confirmación en 7 días (2 recordatorios) se libera solo; sin foto/guía en 3 días el comprador puede cancelar con reembolso completo."""
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from utils.database import db
from services import ledger as L

logger = logging.getLogger(__name__)

EVIDENCE_DAYS = 3
CONFIRM_DAYS = 7
REMINDER_DAYS = (3, 6)
HOLD_SAFETY_DAYS = 60  # tope del libro mientras el pedido está retenido (la liberación real la decide el flujo)
TERMINAL = ("delivered", "cancelled", "refunded", "partially_refunded", "failed", "expired")
STATES = {"awaiting_evidence": "Esperando foto del vendedor", "evidence_sent": "Foto enviada · pendiente de envío", "shipped": "Enviado · esperando confirmación", "released": "Dinero liberado",
          "disputed": "En disputa · dinero retenido", "cancelled": "Cancelado · reembolsado", "refunded": "Reembolsado tras disputa"}
RULES = {"es": ["BRUNO retiene el dinero hasta que confirmes la entrega.", "El vendedor sube una foto del producto o empaque y luego la guía del transportista con número de seguimiento.",
                "Al recibir, marcas «Recibido, todo bien» y el dinero se libera al instante; «Recibido con diferencia» abre una disputa con el dinero retenido.",
                "Si no confirmas en 7 días (te recordamos 2 veces), el dinero se libera solo.", "Si el vendedor no sube foto ni guía en 3 días, puedes cancelar con reembolso completo."],
         "en": ["BRUNO holds the money until you confirm delivery.", "The seller uploads a photo of the product or package and then the carrier's shipping label with tracking number.",
                "On arrival you tap “Received, all good” and the money is released instantly; “Received with a difference” opens a dispute with the money on hold.",
                "If you don't confirm within 7 days (we remind you twice), the money is released automatically.", "If the seller doesn't upload a photo or shipping label within 3 days, you can cancel for a full refund."]}


def _now():
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.isoformat()


def applies(order: dict) -> bool:
    return bool(order) and bool(order.get("paid_in_bruno", True)) and (order.get("order_type") or "shop") in ("shop", "restaurant") and order.get("sale_type") != "subscription"


def _entry_query(order: dict) -> dict:
    """Entrada del vendedor en el libro para este pedido (compra directa: ref.order_id = ledger; carrito: ref.ledger_entry_id = pedido hijo)."""
    return {"user_id": order["seller_id"], "source": "marketplace", "net_minor": {"$gt": 0}, "meta.split_from_withdrawal": {"$exists": False},
            "$or": [{"ref.ledger_entry_id": order["id"]}, {"ref.order_id": order.get("ledger_id"), "ref.ledger_entry_id": {"$exists": False}}]}


async def hold(order: dict) -> bool:
    """Retiene el neto del vendedor (pending en el libro) y arranca el reloj de evidencia. Idempotente."""
    if not applies(order) or (order.get("vd") or {}).get("state"):
        return False
    due = _now() + timedelta(days=EVIDENCE_DAYS)
    await db.ledger.update_many({**_entry_query(order), "status": {"$in": ["available", "pending"]}, "withdrawal_id": None},
                                {"$set": {"status": "pending", "available_at": _iso(_now() + timedelta(days=HOLD_SAFETY_DAYS)), "meta.escrow_order": order["id"]}})
    await db.marketplace_orders.update_one({"id": order["id"]}, {"$set": {"vd": {"state": "awaiting_evidence", "held": True, "evidence_due_at": _iso(due), "reminders_sent": [], "started_at": _iso(_now())}}})
    return True


async def release(order: dict, reason: str, by: str = "system") -> None:
    ts = _iso(_now())
    await db.ledger.update_many({"user_id": order["seller_id"], "meta.escrow_order": order["id"], "status": "pending"}, {"$set": {"status": "available", "available_at": ts, "meta.escrow_released": reason}})
    await db.marketplace_orders.update_one({"id": order["id"]}, {"$set": {"vd.state": "released", "vd.held": False, "vd.released_at": ts, "vd.release_reason": reason}, "$push": {"history": {"status": "released", "at": ts, "by": by, "note": reason}}})
    try:
        await L.check_withdraw_ready(order["seller_id"])
    except Exception as e:  # noqa: BLE001
        logger.warning("withdraw-ready check failed %s", e)


async def unhold_for_refund(order: dict, reason: str) -> None:
    """El reembolso ya dejó su asiento negativo: la retención positiva pasa a disponible para que ambos se anulen."""
    ts = _iso(_now())
    await db.ledger.update_many({"user_id": order["seller_id"], "meta.escrow_order": order["id"], "status": "pending"}, {"$set": {"status": "available", "available_at": ts, "meta.escrow_released": reason}})
    await db.marketplace_orders.update_one({"id": order["id"]}, {"$set": {"vd.state": "cancelled", "vd.held": False, "vd.closed_at": ts, "vd.close_reason": reason}})


async def submit_evidence(order: dict, photo_url: str, note: Optional[str], by: str) -> None:
    ts = _iso(_now())
    upd = {"vd.state": "evidence_sent", "vd.evidence_photo": photo_url, "vd.evidence_note": (note or "")[:300], "vd.evidence_at": ts, "updated_at": ts}
    if order["status"] == "paid":
        upd["status"] = "processing"
    await db.marketplace_orders.update_one({"id": order["id"]}, {"$set": upd, "$push": {"history": {"status": "evidence", "at": ts, "by": by, "note": note}}})


async def submit_shipment(order: dict, carrier: Optional[str], tracking: Optional[str], guide_photo: Optional[str], by: str) -> None:
    ts = _now()
    upd = {"vd.state": "shipped", "vd.shipped_at": _iso(ts), "vd.confirm_due_at": _iso(ts + timedelta(days=CONFIRM_DAYS)), "vd.guide_photo": guide_photo, "vd.reminders_sent": [],
           "status": "shipped", "carrier": carrier, "tracking_number": tracking, "updated_at": _iso(ts)}
    await db.marketplace_orders.update_one({"id": order["id"]}, {"$set": upd, "$push": {"history": {"status": "shipped", "at": _iso(ts), "by": by, "note": f"{carrier or ''} {tracking or ''}".strip() or None}}})


async def mark_shipped_legacy(order: dict) -> None:
    """El vendedor marcó «Enviado/Listo» por el flujo clásico: arranca igual el plazo de confirmación del comprador."""
    if not applies(order) or (order.get("vd") or {}).get("confirm_due_at"):
        return
    ts = _now()
    await db.marketplace_orders.update_one({"id": order["id"]}, {"$set": {"vd.state": "shipped", "vd.shipped_at": _iso(ts), "vd.confirm_due_at": _iso(ts + timedelta(days=CONFIRM_DAYS)), "vd.reminders_sent": []}})


async def buyer_confirm(order: dict, ok: bool, reason: Optional[str], photos: list, by: str) -> str:
    ts = _iso(_now())
    if ok:
        await db.marketplace_orders.update_one({"id": order["id"]}, {"$set": {"status": "delivered", "delivered_at": ts, "updated_at": ts}, "$push": {"history": {"status": "delivered", "at": ts, "by": by, "note": "Recibido, todo bien"}}})
        await release({**order, "status": "delivered"}, "buyer_confirmed", by)
        return "delivered"
    await db.marketplace_orders.update_one({"id": order["id"]}, {"$set": {"status": "disputed", "updated_at": ts, "vd.state": "disputed", "vd.dispute": {"reason": (reason or "")[:600], "photos": (photos or [])[:3], "opened_at": ts, "status": "open"}},
                                                                  "$push": {"history": {"status": "disputed", "at": ts, "by": by, "note": reason}}})
    return "disputed"


def buyer_can_cancel(order: dict) -> bool:
    vd = order.get("vd") or {}
    return order.get("status") == "paid" and vd.get("state") == "awaiting_evidence" and bool(vd.get("evidence_due_at")) and _iso(_now()) > vd["evidence_due_at"]


def view(order: dict) -> dict:
    """Resumen para la UI: estado, plazos y qué puede hacer cada parte."""
    vd = order.get("vd") or {}
    st = vd.get("state")
    status = order.get("status")
    return {**vd, "applies": applies(order), "state_label": STATES.get(st, ""), "rules": RULES,
            "seller_can_upload_photo": status in ("paid", "processing") and st in ("awaiting_evidence", None) and applies(order),
            "seller_can_ship": status in ("paid", "processing") and applies(order),
            "buyer_can_confirm": status in ("shipped", "ready", "processing") and st in ("shipped", "evidence_sent") and not vd.get("released_at"),
            "buyer_can_cancel": buyer_can_cancel(order), "auto_release_at": vd.get("confirm_due_at") if st == "shipped" else None}


async def _notify(user_id: str, actor_id: str, order_id: str, message: str, url: str, tag: str) -> None:
    try:
        notif = {"id": str(uuid.uuid4()), "user_id": user_id, "actor_id": actor_id, "type": "order_status", "message": message, "from_user_id": actor_id, "target_id": order_id,
                 "target_type": "marketplace_order", "url": url, "is_read": False, "created_at": _iso(_now())}
        await db.notifications.insert_one(dict(notif))
        from utils.notification_realtime import emit_notification_ws
        await emit_notification_ws(notif)
        from routers.push_notifications import send_push_notification, NotificationPayload
        await send_push_notification(user_id, NotificationPayload(title="Entrega verificada", body=message, url=url, tag=tag, data={"category": "order_updates"}))
    except Exception as e:  # noqa: BLE001
        logger.warning("vd notify failed: %s", e)


async def notify_buyer(order: dict, message: str, tag: str) -> None:
    await _notify(order["buyer_id"], order["seller_id"], order["id"], message, "/purchases?tab=orders", tag)


async def notify_seller(order: dict, message: str, tag: str) -> None:
    await _notify(order["seller_id"], order["buyer_id"], order["id"], message, "/mall/my-products?tab=orders", tag)


async def sweep() -> dict:
    """Cada hora: recordatorios al comprador (día 3 y 6), liberación automática al día 7 y aviso al comprador cuando ya puede cancelar por falta de foto."""
    now = _now()
    out = {"reminders": 0, "released": 0, "cancellable": 0}
    async for o in db.marketplace_orders.find({"vd.state": "shipped", "status": {"$in": ["shipped", "ready", "processing"]}}, {"_id": 0}):
        vd = o["vd"]
        shipped = datetime.fromisoformat(vd["shipped_at"]) if vd.get("shipped_at") else None
        if vd.get("confirm_due_at") and _iso(now) >= vd["confirm_due_at"]:
            ts = _iso(now)
            await db.marketplace_orders.update_one({"id": o["id"]}, {"$set": {"status": "delivered", "delivered_at": ts, "updated_at": ts}, "$push": {"history": {"status": "delivered", "at": ts, "by": "system", "note": "Sin confirmación en 7 días: liberación automática"}}})
            await release({**o, "status": "delivered"}, "auto_release_7d")
            await notify_buyer(o, f"Pedido {o['id'][:8].upper()}: pasaron 7 días sin confirmación, el pago al vendedor se liberó automáticamente.", f"vd_auto_{o['id']}")
            out["released"] += 1
            continue
        if shipped:
            for d in REMINDER_DAYS:
                key = f"d{d}"
                if key not in (vd.get("reminders_sent") or []) and now >= shipped + timedelta(days=d):
                    left = max(0, CONFIRM_DAYS - d)
                    await notify_buyer(o, f"¿Recibiste tu pedido {o['id'][:8].upper()}? Confírmalo en Mis compras. Si no confirmas, el pago se libera solo en {left} día{'s' if left != 1 else ''}.", f"vd_rem_{o['id']}_{key}")
                    await db.marketplace_orders.update_one({"id": o["id"]}, {"$push": {"vd.reminders_sent": key}})
                    out["reminders"] += 1
    async for o in db.marketplace_orders.find({"vd.state": "awaiting_evidence", "status": "paid", "vd.cancellable_notified": {"$ne": True}}, {"_id": 0}):
        if _iso(now) > (o["vd"].get("evidence_due_at") or ""):
            await db.marketplace_orders.update_one({"id": o["id"]}, {"$set": {"vd.cancellable_notified": True}})
            await notify_buyer(o, f"El vendedor no subió foto ni guía del pedido {o['id'][:8].upper()} en 3 días: puedes cancelarlo con reembolso completo desde Mis compras.", f"vd_cancel_{o['id']}")
            await notify_seller(o, f"Pedido {o['id'][:8].upper()}: pasaron 3 días sin foto ni guía. El comprador ya puede cancelar con reembolso.", f"vd_cancel_s_{o['id']}")
            out["cancellable"] += 1
    return out
