"""Única fuente de verdad para la clave y el modo de Stripe.

Regla: STRIPE_SECRET_KEY tiene prioridad sobre STRIPE_API_KEY, salvo que SOLO STRIPE_API_KEY sea live (sk_live_): entonces gana la
live, para que una clave de sandbox residual nunca tape la de producción. El modo se deduce de la clave activa (sk_live_ → live);
STRIPE_MODE solo decide cuando la clave no es live.
"""
import logging
import os

import stripe

logger = logging.getLogger(__name__)
_selected: str | None = None


def _env(k: str) -> str:
    return (os.environ.get(k) or "").strip()


def candidates() -> list[str]:
    a, b = _env("STRIPE_SECRET_KEY"), _env("STRIPE_API_KEY")
    order = [b, a] if (b.startswith("sk_live_") and not a.startswith("sk_live_")) else [a, b]
    out: list[str] = []
    for k in order:
        if k and k not in out:
            out.append(k)
    return out


def resolve_stripe_key() -> str:
    if _selected:
        return _selected
    c = candidates()
    return c[0] if c else ""


def is_live(key: str | None = None) -> bool:
    return (key or resolve_stripe_key()).startswith("sk_live_")


def stripe_mode() -> str:
    """Modo real según la clave activa (sk_live_ → live, sk_test_ → test); STRIPE_MODE solo decide si no hay clave."""
    k = resolve_stripe_key()
    if k.startswith("sk_live_"):
        return "live"
    if k.startswith("sk_test_"):
        return "test"
    return _env("STRIPE_MODE") or "test"


def key_source() -> str:
    k = resolve_stripe_key()
    if not k:
        return "none"
    return "STRIPE_SECRET_KEY" if k == _env("STRIPE_SECRET_KEY") else "STRIPE_API_KEY"


def select_working_key() -> dict:
    """Al arrancar: prueba cada candidata contra Stripe y fija globalmente la primera que autentica (sin exponer valores)."""
    global _selected
    result = {"selected": None, "tried": []}
    for k in candidates():
        try:
            acct = stripe.Account.retrieve(api_key=k)
            _selected = k
            stripe.api_key = k
            result["selected"] = {"source": "STRIPE_SECRET_KEY" if k == _env("STRIPE_SECRET_KEY") else "STRIPE_API_KEY", "livemode": k.startswith("sk_live_"), "account": acct.get("id")}
            result["tried"].append({"prefix": k[:8], "ok": True})
            break
        except stripe.error.AuthenticationError as e:
            result["tried"].append({"prefix": k[:8], "ok": False, "error": str(e)[:120]})
        except Exception as e:  # red/transitorio: no descartar la clave
            result["tried"].append({"prefix": k[:8], "ok": None, "error": str(e)[:120]})
            if _selected is None:
                _selected = k
                stripe.api_key = k
            break
    if not result["selected"] and not _selected:
        stripe.api_key = resolve_stripe_key() or None
    logger.info(f"stripe key selection: {result}")
    return result
