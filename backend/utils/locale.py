"""Idioma de interfaz por país y por destinatario + traducción de textos del servidor (ES → EN).

- lang_for_country(): EE. UU. → en · Latinoamérica y España → es · resto → en · desconocido → idioma del dispositivo → idioma global.
- recipient_lang(): idioma del destinatario (preferencia explícita > idioma resuelto en su último arranque > global).
- tr(): diccionario estático backend/i18n/en.json (mensajes de error, títulos de notificación, correos).
- translate_cached(): textos dinámicos (cuerpos de notificación) con caché en db.translations; nunca lanza.
"""
import hashlib
import json
import logging
import os
import re
from contextvars import ContextVar
from typing import Iterable, Optional

from fastapi import Request

from utils.database import db

logger = logging.getLogger(__name__)

SUPPORTED = ("es", "en", "pt", "gn")
DEFAULT_LANG = "es"
LATAM = {"MX", "GT", "BZ", "HN", "SV", "NI", "CR", "PA", "CO", "VE", "EC", "PE", "BO", "CL", "AR", "UY", "PY", "BR", "CU", "DO", "PR", "HT", "GY", "SR", "GF"}
# Países lusófonos → portugués · Paraguay → guaraní (con español a un toque) · resto de Latinoamérica y España → español
PORTUGUESE_COUNTRIES = {"BR", "PT", "AO", "MZ", "CV", "GW", "ST", "TL", "MO"}
GUARANI_COUNTRIES = {"PY"}
SPANISH_COUNTRIES = (LATAM | {"ES", "GQ"}) - PORTUGUESE_COUNTRIES - GUARANI_COUNTRIES - {"HT", "GY", "SR", "GF", "BZ"}

_I18N_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "i18n")


def _load(lang: str) -> dict:
    try:
        with open(os.path.join(_I18N_DIR, f"{lang}.json"), encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


_EN: dict = _load("en")
_DICTS: dict = {"en": _EN, "pt": _load("pt"), "gn": _load("gn")}  # texto en español → traducción; sin entrada = español


def norm_lang(v: Optional[str]) -> Optional[str]:
    v = str(v or "").lower()[:2]
    return v if v in SUPPORTED else None


def lang_for_country(country: Optional[str], device_lang: Optional[str] = None, default: str = DEFAULT_LANG) -> str:
    cc = str(country or "").upper()
    if cc == "US":
        return "en"
    if cc in PORTUGUESE_COUNTRIES:
        return "pt"
    if cc in GUARANI_COUNTRIES:
        return "gn"
    if cc in SPANISH_COUNTRIES:
        return "es"
    if len(cc) == 2:
        return "en"
    return norm_lang(device_lang) or default


def base_lang(lang: Optional[str]) -> str:
    """Para textos que solo existen en ES/EN (plantillas antiguas): en → en; es/pt/gn → es (luego tr() lo lleva a pt/gn si hay traducción)."""
    return "en" if lang == "en" else "es"


_STRIPE_LOCALE = {"en": "en", "es": "es", "pt": "pt-BR", "gn": "es-419"}  # Stripe no tiene guaraní: español latinoamericano


def stripe_locale(lang: Optional[str] = None) -> str:
    return _STRIPE_LOCALE.get(lang or current_lang(), "auto")


def es_en(es: str, en: str, lang: Optional[str]) -> str:
    """Texto con versión ES y EN en el código: inglés si lang=en; si no, el español traducido a pt/gn cuando haya entrada."""
    return en if lang == "en" else tr(es, lang or "es")


LANG_CTX: ContextVar[str] = ContextVar("bruno_lang", default=DEFAULT_LANG)


def current_lang() -> str:
    """Idioma de la petición en curso (lo fija el middleware); sirve para pasar `locale` a Stripe y otros proveedores."""
    return LANG_CTX.get()


def request_lang(request: Optional[Request]) -> str:
    """Idioma de la interfaz que envía el cliente (X-Lang) o, si no, Accept-Language."""
    if request is None:
        return DEFAULT_LANG
    h = request.headers.get("x-lang") or (request.headers.get("accept-language") or "").split(",")[0]
    return norm_lang(h) or DEFAULT_LANG


async def recipient_lang(user_id: Optional[str]) -> str:
    if not user_id:
        return DEFAULT_LANG
    pref = await db.user_preferences.find_one({"user_id": user_id}, {"_id": 0, "language": 1, "language_resolved": 1}) or {}
    return norm_lang(pref.get("language")) or norm_lang(pref.get("language_resolved")) or DEFAULT_LANG


_BRAND_EXACT = {"Mis tarjetas": "Mis B-Cards", "My cards": "My B-Cards", "Mapa": "B-Map", "Map": "B-Map", "MALL": "B-MALL", "Mall": "B-Mall"}
_BRAND_RULES = [(re.compile(r"(^|[^\w/\-_.@#])MALL(?![\w-])"), r"\1B-MALL"), (re.compile(r"(^|[^\w/\-_.@#])([Mm]all)(?![\w-])"), r"\1B-Mall"),
                (re.compile(r"(^|[^\w/\-_.@#])Mapa(?![\w-])"), r"\1B-Map"), (re.compile(r"(^|[^\w/\-_.@#])(el|al|del|un) mapa(?![\w-])"), r"\1\2 B-Map"), (re.compile(r"(^|[^\w/\-_.@#])Map(?![\w-])"), r"\1B-Map"),
                (re.compile(r"(^|[^\w/\-_.@#])Marketplace(?![\w-])"), r"\1B-Mall")]
_CARD_BEFORE = re.compile(r"(con|por|with|by|pay|paga[rs]?|payment|pago|credit|debit|bank|NFC|SIM|stamp|gift|loyalty|business|Stripe|Wompi|Visa|Mastercard)\s*\(?\s*$", re.I)
_CARD_AFTER = re.compile(r"^\s*(de\s+(cr[ée]dito|d[ée]bito|sellos|pago|regalo|visita|compra|memoria)|bancaria|f[ií]sica|NFC|SIM|payment|number|reader|details|\(Stripe\))", re.I)
_CARD_RE = re.compile(r"\b([Tt]arjeta|[Cc]ard)(s?)\b")
_BRAND_TEST = re.compile(r"mall|mapa|\bMap\b|tarjeta|\bcards?\b|marketplace", re.I)


def brandize(text):
    """Nombres de producto visibles (Mall → B-Mall · Mapa → B-Map · Tarjeta/Card → B-Card) en textos del servidor, ambos idiomas."""
    if not isinstance(text, str) or not _BRAND_TEST.search(text):
        return text
    if text in _BRAND_EXACT:
        return _BRAND_EXACT[text]
    out = text
    for rx, rep in _BRAND_RULES:
        out = rx.sub(rep, out)

    def _card(m):
        before, after = out[max(0, m.start() - 18):m.start()], out[m.end():m.end() + 22]
        if before.endswith("B-") or _CARD_BEFORE.search(before) or _CARD_AFTER.match(after):
            return m.group(0)
        return "B-Cards" if m.group(2) else "B-Card"
    return _CARD_RE.sub(_card, out)


def tr(text: Optional[str], lang: str) -> Optional[str]:
    """Traducción estática; devuelve el texto original si no hay entrada. Aplica los nombres de producto (B-Card, B-Mall, B-Map)."""
    if not text:
        return text
    return brandize(text if lang == "es" else (_DICTS.get(lang) or {}).get(text, text))


def tr_detail(detail, lang: str):
    """Traduce el `detail` de un HTTPException (str o dict con message)."""
    if detail is None:
        return detail
    if isinstance(detail, str):
        return tr(detail, lang)
    if isinstance(detail, dict):
        out = dict(detail)
        for k in ("message", "detail", "hint"):
            if isinstance(out.get(k), str):
                out[k] = tr(out[k], lang)
        return out
    return detail


_LLM_TARGET = {"en": "US English", "pt": "Brazilian Portuguese", "gn": "Paraguayan Guarani (avañe'ẽ, standard spelling; keep everyday Spanish loanwords Paraguayans use, like 'app')"}
_HASHTAG = re.compile(r"#[\w\u00C0-\u024F]+")


async def translate_cached(texts: Iterable[Optional[str]], lang: str) -> dict:
    """Traduce en lote textos dinámicos (ES → lang) con caché por hash. Devuelve {original: traducción}; ante cualquier fallo deja el original."""
    todo = [t for t in dict.fromkeys(x for x in texts if isinstance(x, str) and x.strip()) if t]
    if lang == "es" or not todo:
        return {t: t for t in todo}
    static = _DICTS.get(lang) or {}
    out = {t: static[t] for t in todo if t in static}
    rest = [t for t in todo if t not in out]
    keys = {t: hashlib.sha1(f"{lang}:{t}".encode()).hexdigest() for t in rest}
    if keys:
        async for c in db.translations.find({"key": {"$in": list(keys.values())}}, {"_id": 0, "key": 1, "translated": 1}):
            for t, k in keys.items():
                if c["key"] == k and c.get("translated"):
                    out[t] = c["translated"]
    missing = [t for t in rest if t not in out]
    if missing:
        try:
            from emergentintegrations.llm.chat import LlmChat, UserMessage  # noqa: PLC0415

            api_key = os.environ.get("EMERGENT_LLM_KEY")
            if not api_key:
                raise RuntimeError("no llm key")
            chat = LlmChat(api_key=api_key, session_id="notif-i18n", system_message=(
                f"You translate short Spanish app notifications into natural, concise {_LLM_TARGET.get(lang, 'US English')}. Return ONLY a JSON object mapping each original "
                "string to its translation. Keep names, @mentions, #hashtags, numbers, emojis, «quoted titles» and placeholders unchanged. "
                "Any segment after a ' · ' separator or inside «» / “” quotes is a user-written name or title: copy it verbatim, never translate it.")).with_model("openai", "gpt-5.4-mini")
            raw = (await chat.send_message(UserMessage(text=json.dumps(missing[:60], ensure_ascii=False)))).strip()
            if raw.startswith("```"):
                raw = raw.split("\n", 1)[1].rsplit("```", 1)[0]
            data = json.loads(raw)
            docs = []
            for t in missing:
                v = data.get(t)
                if isinstance(v, str) and v.strip():
                    out[t] = v.strip()
                    docs.append({"key": keys[t], "target": lang, "text": t, "translated": v.strip(), "detected": "es", "source": "notif"})
            if docs:
                await db.translations.insert_many(docs, ordered=False)
        except Exception as e:  # noqa: BLE001 — la notificación sale en español antes que no salir
            logger.warning(f"translate_cached failed: {str(e)[:120]}")
    for t in todo:
        out.setdefault(t, t)
    return out


async def localize_notification(doc: dict, lang: str) -> dict:
    """Traduce los campos visibles de una notificación (title/body/message/preview) al idioma del destinatario."""
    if lang == "es":
        return doc
    fields = [k for k in ("title", "body", "message") if isinstance(doc.get(k), str)]
    if not fields:
        return doc
    m = await translate_cached([doc[k] for k in fields], lang)
    for k in fields:
        doc[k] = m.get(doc[k], doc[k])
    return doc
