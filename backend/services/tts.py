"""Voz de BRUNO: texto → audio con OpenAI TTS (clave Emergent). Preferencias por usuario, caché en disco y límites por uso."""
import asyncio
import hashlib
import logging
import os
import re
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Optional

from fastapi import HTTPException

from utils.database import db

logger = logging.getLogger("bruno.tts")

VOICES = [
    {"id": "nova", "label": "Nova", "desc": "Enérgica y alegre"},
    {"id": "coral", "label": "Coral", "desc": "Cálida y cercana"},
    {"id": "alloy", "label": "Alloy", "desc": "Neutra y equilibrada"},
    {"id": "echo", "label": "Echo", "desc": "Suave y tranquila"},
    {"id": "fable", "label": "Fable", "desc": "Expresiva, de cuento"},
    {"id": "onyx", "label": "Onyx", "desc": "Grave y con autoridad"},
    {"id": "sage", "label": "Sage", "desc": "Serena y pausada"},
    {"id": "shimmer", "label": "Shimmer", "desc": "Brillante y animada"},
    {"id": "ash", "label": "Ash", "desc": "Clara y articulada"},
]
VOICE_IDS = {v["id"] for v in VOICES}
QUALITIES = {"standard": {"model": "tts-1", "label": "Estándar", "desc": "Rápida"}, "hd": {"model": "tts-1-hd", "label": "HD", "desc": "Máxima calidad"}}
SPEEDS = [0.75, 1.0, 1.25, 1.5]
DEFAULT_PREFS = {"voice": "nova", "speed": 1.0, "quality": "standard"}
SAMPLE_TEXT = "Hola, soy la voz de BRUNO. Así sonarán tus notas de voz y todo lo que escuches en la app."
MAX_CHARS = 4000
CHUNK = 3800
CACHE_DIR = Path(os.environ.get("TTS_CACHE_DIR") or "/tmp/bruno_tts_cache")
CACHE_MAX_FILES = 600
PROVIDER_TIMEOUT_S = 25  # el borde de producción corta a ~45 s: respondemos 504 limpio antes
_usage: dict = defaultdict(deque)


def sanitize_prefs(data: Optional[dict]) -> dict:
    d = data or {}
    voice = d.get("voice") if d.get("voice") in VOICE_IDS else DEFAULT_PREFS["voice"]
    try:
        speed = float(d.get("speed", DEFAULT_PREFS["speed"]))
    except (TypeError, ValueError):
        speed = DEFAULT_PREFS["speed"]
    speed = min(SPEEDS, key=lambda s: abs(s - speed))
    quality = d.get("quality") if d.get("quality") in QUALITIES else DEFAULT_PREFS["quality"]
    return {"voice": voice, "speed": speed, "quality": quality}


async def get_prefs(user_id: Optional[str]) -> dict:
    if not user_id:
        return dict(DEFAULT_PREFS)
    doc = await db.user_preferences.find_one({"user_id": user_id}, {"_id": 0, "voice": 1})
    return sanitize_prefs((doc or {}).get("voice"))


async def save_prefs(user_id: str, data: dict) -> dict:
    prefs = sanitize_prefs(data)
    await db.user_preferences.update_one({"user_id": user_id}, {"$set": {"voice": prefs}}, upsert=True)
    return prefs


def clean_text(text: str) -> str:
    t = re.sub(r"\[(ACTION|CARD|PUBLISH):[^\]]*\]", "", text or "")
    t = re.sub(r"https?://\S+", " enlace ", t)
    t = re.sub(r"(?<!\w)#(\w+)", r"\1", t)
    t = re.sub(r"(?<!\w)@(\w[\w.]*)", r"\1", t)
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r"\n{3,}", "\n\n", t).strip()
    return t[:MAX_CHARS]


def check_rate(key: str, limit: int, window_s: int = 3600) -> None:
    now = time.time()
    q = _usage[key]
    while q and q[0] < now - window_s:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(status_code=429, detail="Has usado la voz muchas veces seguidas. Inténtalo en un rato.")
    q.append(now)


def _chunks(text: str) -> list:
    if len(text) <= CHUNK:
        return [text]
    out, cur = [], ""
    for sentence in re.split(r"(?<=[.!?…\n])\s+", text):
        if len(cur) + len(sentence) + 1 > CHUNK and cur:
            out.append(cur.strip()); cur = ""
        cur += sentence + " "
    if cur.strip():
        out.append(cur.strip())
    return out


def _cache_path(text: str, voice: str, speed: float, model: str) -> Path:
    h = hashlib.sha256(f"{model}|{voice}|{speed}|{text}".encode()).hexdigest()[:40]
    return CACHE_DIR / f"{h}.mp3"


def _prune_cache() -> None:
    try:
        files = sorted(CACHE_DIR.glob("*.mp3"), key=lambda p: p.stat().st_mtime)
        for p in files[: max(0, len(files) - CACHE_MAX_FILES)]:
            p.unlink(missing_ok=True)
    except Exception:  # noqa: BLE001
        pass


async def synthesize(text: str, prefs: Optional[dict] = None, *, voice: Optional[str] = None, speed: Optional[float] = None, quality: Optional[str] = None) -> bytes:
    """Devuelve MP3. Prioridad: parámetros explícitos > prefs del usuario > defaults. Con caché en disco."""
    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="La voz de BRUNO no está configurada")
    clean = clean_text(text)
    if not clean:
        raise HTTPException(status_code=400, detail="Texto vacío")
    p = sanitize_prefs({**(prefs or DEFAULT_PREFS), **{k: v for k, v in {"voice": voice, "speed": speed, "quality": quality}.items() if v is not None}})
    model = QUALITIES[p["quality"]]["model"]
    path = _cache_path(clean, p["voice"], p["speed"], model)
    if path.exists():
        try:
            os.utime(path, None)
            return path.read_bytes()
        except Exception:  # noqa: BLE001
            pass
    from emergentintegrations.llm.openai import OpenAITextToSpeech
    tts = OpenAITextToSpeech(api_key=api_key)
    try:
        parts = await asyncio.wait_for(asyncio.gather(*[tts.generate_speech(text=c, model=model, voice=p["voice"], speed=p["speed"], response_format="mp3") for c in _chunks(clean)]), timeout=PROVIDER_TIMEOUT_S)
    except asyncio.TimeoutError as e:
        logger.error(f"TTS timeout ({model}/{p['voice']}) after {PROVIDER_TIMEOUT_S}s")
        raise HTTPException(status_code=504, detail="La voz tardó demasiado en generarse. Inténtalo de nuevo.") from e
    except Exception as e:  # noqa: BLE001
        logger.error(f"TTS error ({model}/{p['voice']}): {e}")
        raise HTTPException(status_code=502, detail="No se pudo generar la voz") from e
    audio = b"".join(parts)
    try:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        path.write_bytes(audio)
        _prune_cache()
    except Exception as e:  # noqa: BLE001
        logger.debug(f"tts cache skipped: {e}")
    return audio


_CARD_T = {
    "es": {"hi": "Hola, soy {title}.", "hi_biz": "Hola, somos {title}.", "where": "Nos encuentras en {place}.", "where_p": "Me encuentras en {place}.",
           "email": "Puedes escribirme a {email}.", "phone": "O llamarme al {phone}.", "email_biz": "Puedes escribirnos a {email}.", "phone_biz": "O llamarnos al {phone}.",
           "social": "También estoy en {nets}.", "social_biz": "También estamos en {nets}.", "bye": "Guarda mi tarjeta BRUNO y hablamos pronto."},
    "en": {"hi": "Hi, I'm {title}.", "hi_biz": "Hi, we are {title}.", "where": "You can find us in {place}.", "where_p": "You can find me in {place}.",
           "email": "You can email me at {email}.", "phone": "Or call me at {phone}.", "email_biz": "You can email us at {email}.", "phone_biz": "Or call us at {phone}.",
           "social": "I'm also on {nets}.", "social_biz": "We're also on {nets}.", "bye": "Save my BRUNO card and let's talk soon."},
}
BIZ_TYPES = {"business", "company", "store", "restaurant", "shop", "brand", "negocio", "empresa"}


def _spell_email(email: str) -> str:
    return email.replace("@", " arroba ").replace(".", " punto ")


def card_script(card: dict, lang: str = "es") -> str:
    t = _CARD_T["en" if lang == "en" else "es"]
    biz = (card.get("card_type") or "").lower() in BIZ_TYPES
    parts = [t["hi_biz" if biz else "hi"].format(title=card.get("title") or "BRUNO")]
    if card.get("subtitle"):
        parts.append(str(card["subtitle"]).strip().rstrip(".") + ".")
    if card.get("description"):
        parts.append(str(card["description"]).strip())
    ci = card.get("contact_info") or {}
    place = ", ".join([x for x in [ci.get("city"), ci.get("country")] if x])
    if place:
        parts.append(t["where" if biz else "where_p"].format(place=place))
    if ci.get("email"):
        parts.append(t["email_biz" if biz else "email"].format(email=_spell_email(ci["email"]) if lang != "en" else ci["email"]))
    if ci.get("phone"):
        parts.append(t["phone_biz" if biz else "phone"].format(phone=" ".join(re.sub(r"\D", "", str(ci["phone"])))))
    nets = [str(s.get("type") or s.get("platform") or "").capitalize() for s in (card.get("social_links") or []) if (s.get("type") or s.get("platform")) and str(s.get("type") or s.get("platform")).lower() not in ("email", "phone", "website", "custom", "location")]
    if nets:
        parts.append(t["social_biz" if biz else "social"].format(nets=", ".join(nets[:4])))
    parts.append(t["bye"])
    return " ".join(parts)
