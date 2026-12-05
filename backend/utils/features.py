"""Interruptores por módulo (Sección 0.7). Viven en la base de datos (commerce_settings/_id=features): apagados por defecto,
así producción no cambia hasta que el administrador los encienda; en Preview se encienden desde /admin."""
from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException

from utils.database import db

FEATURES = {
    "paid_cards": {"es": "Tarifario US$5 y activación de tarjetas (Evento, Invitación, Empresa, Oferta, Búsqueda, Servicio, Antesala)", "en": "US$5 tariff and card activation"},
    "subcards": {"es": "Subtarjetas (motor, editor y vista pública)", "en": "Subcards (engine, editor and public view)"},
    "antesala": {"es": "Tarjeta Antesala", "en": "Antesala card"},
    "affiliations": {"es": "Afiliaciones, credenciales y permisos", "en": "Affiliations, credentials and permissions"},
    "native_store_billing": {"es": "Compras en tiendas (Apple IAP / Google Play) para plantilla premium y activación en la app nativa", "en": "Store billing (Apple IAP / Google Play) for premium templates and card activation in the native app"},
}
_cache: dict = {"at": 0.0, "value": None}


async def get_features(fresh: bool = False) -> dict:
    now = datetime.now(timezone.utc).timestamp()
    if not fresh and _cache["value"] is not None and now - _cache["at"] < 5:
        return _cache["value"]
    doc = await db.commerce_settings.find_one({"_id": "features"}, {"_id": 0}) or {}
    flags = {k: bool((doc.get("flags") or {}).get(k, False)) for k in FEATURES}
    _cache.update(at=now, value=flags)
    return flags


async def is_on(key: str) -> bool:
    return (await get_features()).get(key, False)


async def set_feature(key: str, on: bool, by: Optional[str]) -> dict:
    if key not in FEATURES:
        raise HTTPException(status_code=404, detail="Interruptor desconocido")
    ts = datetime.now(timezone.utc).isoformat()
    await db.commerce_settings.update_one({"_id": "features"}, {"$set": {f"flags.{key}": bool(on), "updated_at": ts}, "$push": {"history": {"at": ts, "by": by, "key": key, "on": bool(on)}}}, upsert=True)
    _cache["value"] = None
    return await get_features(fresh=True)


async def require(key: str):
    if not await is_on(key):
        raise HTTPException(status_code=404, detail={"code": "feature_off", "message": "Este módulo no está disponible por ahora"})
