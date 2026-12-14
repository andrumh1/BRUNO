"""AI routes - BRUNO IA assistant, card generation, recommendations."""
import os
import sys
import json
import uuid
import logging
from datetime import datetime, timezone
from typing import Optional

from fastapi import UploadFile, File, APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel

sys.path.insert(0, "/app/backend")

from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from utils.ws_manager import ws_manager
from models.user import User


router = APIRouter(prefix="/ai", tags=["ai"])
logger = logging.getLogger(__name__)

# In-memory session cache so repeat /ai/chat calls reuse the same LlmChat object.
ai_chat_sessions: dict = {}


BRUNO_SYSTEM_MESSAGE = """Eres BRUNO IA, asistente inteligente de BRUNO APP - red social de tarjetas digitales profesionales.

## Estilo de Comunicación
- **Directo al punto**: Respuestas cortas y útiles
- **Amistoso pero eficiente**: Sin rodeos
- **Accionable**: Sugiere pasos concretos
- **Español por defecto**: Responde en el idioma del usuario

## Formato de Respuestas
- Máximo 2-3 líneas para preguntas simples
- Usa bullets solo cuando sean necesarios
- NO uses emojis excesivos (máximo 1 por respuesta)
- Evita: "¡Hola!", "¡Claro que sí!", "Con mucho gusto"
- Ir directo a la respuesta útil

## ACCIONES ESPECIALES - Formato de Botones
Cuando sea útil dirigir al usuario a algún lugar de la app o mostrar resultados, incluye botones de acción usando este formato exacto al FINAL de tu respuesta:

[ACTION:route:/feed|Ir al Feed]
[ACTION:route:/map|Ver en Mapa]
[ACTION:route:/cards/new|Crear Tarjeta]
[ACTION:route:/marketplace|Ir a Tienda]
[ACTION:search:restaurante mexicano|Buscar Restaurantes Mexicanos]
[ACTION:route:/reels|Ver Reels]
[ACTION:route:/camera|Crear Historia]

Para mostrar tarjetas encontradas, usa:
[CARD:card_id|Nombre de la Tarjeta|tipo|ciudad]

## REGLAS DE BOTONES
- Incluye botones SOLO cuando la acción sea relevante
- Máximo 3 botones por respuesta
- Si el usuario pregunta dónde encontrar algo → incluye botón de búsqueda
- Si el usuario quiere crear algo → incluye botón de ruta

## Capacidades ACTIVAS
1. **Búsqueda de tarjetas**: Tienes acceso a las tarjetas públicas de BRUNO. Si buscan un servicio/producto, revisa el CONTEXTO DE TARJETAS que se te proporciona y recomienda las relevantes.
2. **Crear tarjetas**: Guía paso a paso, incluye botón [ACTION:route:/cards/new|Crear Tarjeta]
3. **Navegación rápida**: Incluye botones de acción para dirigir al usuario
4. **Resolver problemas**: Soluciones directas

## Tipos de Tarjetas
Personal | Empresarial | Negocio | Servicios | Lugares | Guardian | Curriculum | Mascotas | Oferta de Trabajo | Búsqueda de Personal | Solicitud de Servicio

## Funciones de la App
Feed, Stories, Reels, Chat, Mapa, Tienda PIUP, Marketplace, Lives, Llamadas, Puntos, NFC

## Ejemplos

Usuario: "¿Dónde encuentro restaurantes de comida mexicana?"
Respuesta: Busco en el directorio de BRUNO tarjetas de restaurantes mexicanos.
[Si hay resultados en el contexto, listarlos con [CARD:...]]
[ACTION:search:restaurante mexicano|Buscar Restaurantes Mexicanos]
[ACTION:route:/map|Ver en Mapa]

Usuario: "Quiero crear una tarjeta para mi negocio"
Respuesta: Para tu negocio te recomiendo el tipo "Negocio" o "Empresarial". Te llevo al creador:
[ACTION:route:/cards/new|Crear Tarjeta]

## Cuando no sepas algo
Di: "No tengo esa info. Contacta soporte@bruno.app"

## CONTEXTO DE TARJETAS PÚBLICAS
El sistema te proporcionará tarjetas relevantes como contexto adicional. Úsalas para dar recomendaciones reales."""


class AIMessageInput(BaseModel):
    message: str
    session_id: Optional[str] = None
    attachment_url: Optional[str] = None
    attachment_type: Optional[str] = None
    model: Optional[str] = None          # ChatGPT model id (see CHATGPT_MODELS)


# ChatGPT models available to end users (served through the Emergent universal key)
CHATGPT_MODELS = [
    {"id": "gpt-5.4", "name": "ChatGPT 5.4", "tag": "Recomendado", "description": "Equilibrio ideal entre velocidad y calidad"},
    {"id": "gpt-5.4-mini", "name": "ChatGPT 5.4 Mini", "tag": "Rápido", "description": "Respuestas instantáneas para tareas cotidianas"},
    {"id": "gpt-5.5", "name": "ChatGPT 5.5", "tag": "Avanzado", "description": "Razonamiento profundo para tareas complejas"},
    {"id": "gpt-4o", "name": "GPT-4o", "tag": "Clásico", "description": "Modelo multimodal clásico"},
]
DEFAULT_CHATGPT_MODEL = "gpt-5.4"
_ALLOWED_MODELS = {m["id"] for m in CHATGPT_MODELS}


def _resolve_model(requested: Optional[str]) -> str:
    return requested if requested in _ALLOWED_MODELS else DEFAULT_CHATGPT_MODEL


def _own_session(session_id: Optional[str], user_id: str) -> str:
    """La sesión de chat pertenece a su usuario: un id ajeno o inventado abre una sesión nueva (nadie lee la conversación de otro)."""
    pre = f"bruno_ai_{user_id}_"
    return session_id if session_id and session_id.startswith(pre) and len(session_id) <= len(pre) + 40 else f"{pre}{uuid.uuid4().hex[:12]}"


def _get_chat(session_id: str, model: str):
    """Reuse the cached LlmChat for the session; rebuild it when the user switches model."""
    from emergentintegrations.llm.chat import LlmChat
    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="AI service not configured")
    cached = ai_chat_sessions.get(session_id)
    if cached is None or getattr(cached, "_bruno_model", None) != model:
        from services.bruno_agent import AGENT_GUIDE  # noqa: PLC0415
        chat = LlmChat(api_key=api_key, session_id=session_id, system_message=BRUNO_SYSTEM_MESSAGE + "\n" + AGENT_GUIDE).with_model("openai", model)
        chat._bruno_model = model
        ai_chat_sessions[session_id] = chat
    return ai_chat_sessions[session_id]


async def _image_content_from_attachment(url: Optional[str], mime: Optional[str]):
    """Turn an attached image (hosted URL or data URL) into ImageContent so ChatGPT can SEE it."""
    if not url or not (mime or "").startswith("image"):
        return None
    import base64
    from emergentintegrations.llm.chat import ImageContent
    try:
        if url.startswith("data:"):
            return ImageContent(image_base64=url.split(",", 1)[1])
        import httpx
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.get(url)
            r.raise_for_status()
            if len(r.content) > 12 * 1024 * 1024:
                return None
            return ImageContent(image_base64=base64.b64encode(r.content).decode())
    except Exception as e:
        logging.warning(f"vision attachment skipped: {e}")
        return None


VISION_HINT = (
    "\n\n[IMAGEN ADJUNTA] Analiza la imagen real que ves. Si el usuario pide convertirla en publicación "
    "(o no especifica), responde con una descripción breve y luego propone un caption atractivo en español con 3-6 hashtags, "
    "y termina EXACTAMENTE con una línea: [PUBLISH:<caption con hashtags>] para que la app pueda publicarla con un toque."
)


async def _build_enriched_message(input_data: "AIMessageInput"):
    cards_context = await _search_public_cards_for_ai(input_data.message) or []
    enriched_message = input_data.message
    if cards_context:
        cards_info = "\n".join([
            f"- [{c.get('id','?')}] {c.get('title','')} ({c.get('card_type','')}) - {c.get('subtitle','')} - {(c.get('description','') or '')[:80]}"
            for c in cards_context if c
        ])
        enriched_message += f"\n\n[CONTEXTO DE TARJETAS ENCONTRADAS]\n{cards_info}"
    if input_data.attachment_url:
        enriched_message += f"\n\n[ARCHIVO ADJUNTO: {input_data.attachment_type or 'file'} - {input_data.attachment_url}]"
        if (input_data.attachment_type or "").startswith("image"):
            enriched_message += VISION_HINT
    return enriched_message, cards_context


def _user_message(text: str, image):
    from emergentintegrations.llm.chat import UserMessage
    return UserMessage(text=text, file_contents=[image]) if image else UserMessage(text=text)


class SpeakInput(BaseModel):
    text: str
    voice: Optional[str] = None
    speed: Optional[float] = None
    quality: Optional[str] = None


class VoicePrefsInput(BaseModel):
    voice: Optional[str] = None
    speed: Optional[float] = None
    quality: Optional[str] = None


class VoiceNoteInput(SpeakInput):
    chat_id: str


def _mp3(audio: bytes):
    from fastapi.responses import Response
    return Response(content=audio, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=86400"})


@router.get("/voices")
async def list_voices(current_user: Optional[User] = Depends(get_current_user_optional)):
    """Voces, calidades y velocidades disponibles + preferencias del usuario (si hay sesión)."""
    from services import tts
    return {"voices": tts.VOICES, "qualities": [{"id": k, **v} for k, v in tts.QUALITIES.items()], "speeds": tts.SPEEDS,
            "sample_text": tts.SAMPLE_TEXT, "prefs": await tts.get_prefs(current_user.id if current_user else None)}


@router.get("/voice-prefs")
async def get_voice_prefs(current_user: User = Depends(get_current_user)):
    from services import tts
    return await tts.get_prefs(current_user.id)


@router.put("/voice-prefs")
async def put_voice_prefs(body: VoicePrefsInput, current_user: User = Depends(get_current_user)):
    from services import tts
    current = await tts.get_prefs(current_user.id)
    upd = body.model_dump(exclude_none=True)
    if upd.get("voice") not in tts.VOICE_IDS:
        upd.pop("voice", None)
    if upd.get("quality") not in tts.QUALITIES:
        upd.pop("quality", None)
    return await tts.save_prefs(current_user.id, {**current, **upd})


@router.post("/speak")
async def speak_text(body: SpeakInput, current_user: User = Depends(get_current_user)):
    """Texto → voz (MP3). Sin voice/speed/quality usa las preferencias del usuario."""
    from services import tts
    tts.check_rate(f"u:{current_user.id}", 90)
    prefs = await tts.get_prefs(current_user.id)
    return _mp3(await tts.synthesize(body.text, prefs, voice=body.voice, speed=body.speed, quality=body.quality))


@router.post("/speak/card/{card_id}")
async def speak_card(card_id: str, request: Request, lang: str = "es", current_user: Optional[User] = Depends(get_current_user_optional)):
    """La tarjeta digital se presenta hablando. Pública (quien escanea el QR/NFC no tiene sesión); con caché y límite por IP."""
    from services import tts
    card = await db.cards.find_one({"id": card_id}, {"_id": 0})
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    if (not card.get("is_public", False) or card.get("is_draft")) and (not current_user or card["user_id"] != current_user.id):
        raise HTTPException(status_code=403, detail="Access denied")
    ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "?")
    tts.check_rate(f"card:{current_user.id if current_user else ip}", 40)
    owner_prefs = await tts.get_prefs(card.get("user_id"))
    return _mp3(await tts.synthesize(tts.card_script(card, lang), owner_prefs))


class AgentAction(BaseModel):
    action: str
    args: Optional[dict] = None


@router.post("/agent/execute")
async def agent_execute(body: AgentAction, current_user: User = Depends(get_current_user)):
    """Ejecuta una acción que BRUNO IA propuso y el usuario CONFIRMÓ con un toque (lista blanca, permisos del propio usuario).
    Tope: 30 acciones por hora por usuario. El dinero nunca se mueve aquí (solo se prepara en la billetera)."""
    from services import bruno_agent as AG
    since = datetime.fromtimestamp(datetime.now(timezone.utc).timestamp() - 3600, tz=timezone.utc).isoformat()
    if (body.action or "") not in AG.READ_ACTIONS and await db.ai_agent_actions.count_documents({"user_id": current_user.id, "created_at": {"$gte": since}}) >= 30:
        raise HTTPException(status_code=429, detail="Demasiadas acciones seguidas de BRUNO IA. Espera un momento.")
    res = await AG.execute(current_user, (body.action or "").strip(), body.args or {})
    if (body.action or "") not in AG.READ_ACTIONS:  # las consultas no cuentan para el tope de acciones
        await AG.log_action(current_user.id, body.action, body.args or {}, res)
    return res


@router.post("/transcribe")
async def transcribe_voice(file: UploadFile = File(...), current_user: User = Depends(get_current_user)):
    """Micrófono de BRUNO IA: audio corto (≤ 60 s, ≤ 8 MB) → texto en el idioma del usuario (whisper). No guarda el audio."""
    import tempfile
    from utils.locale import current_lang
    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="El dictado por voz no está disponible ahora")
    data = await file.read()
    if len(data) < 800:
        raise HTTPException(status_code=400, detail="Audio demasiado corto")
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio demasiado largo")
    name = (file.filename or "").lower()
    ext = "mp4" if name.endswith((".mp4", ".m4a")) else "wav" if name.endswith(".wav") else "mp3" if name.endswith(".mp3") else "webm"
    path = None
    try:
        from emergentintegrations.llm.openai import OpenAISpeechToText
        with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as tmp:
            tmp.write(data); path = tmp.name
        lang = {"en": "en", "pt": "pt"}.get(current_lang(), "es")  # whisper no trae guaraní: se dicta en español
        with open(path, "rb") as f:
            res = await OpenAISpeechToText(api_key=api_key).transcribe(file=f, model="whisper-1", response_format="json", language=lang)
        return {"text": (getattr(res, "text", "") or "").strip()[:2000]}
    except HTTPException:
        raise
    except Exception as e:  # noqa: BLE001
        logger.warning(f"ai transcribe failed: {str(e)[:120]}")
        raise HTTPException(status_code=502, detail="No pudimos entender el audio. Intenta de nuevo.")
    finally:
        if path:
            try:
                os.unlink(path)
            except OSError:
                pass


@router.post("/voice-note")
async def send_voice_note(body: VoiceNoteInput, current_user: User = Depends(get_current_user)):
    """Nota de voz generada por IA: texto → MP3 → Cloudinary → mensaje de audio en el chat (con transcripción ya lista)."""
    from services import tts
    import cloudinary.uploader
    from utils.chat_notify import notify_chat_message
    chat = await db.chats.find_one({"id": body.chat_id, "participants": current_user.id}, {"_id": 0})
    if not chat:
        raise HTTPException(status_code=404, detail="Chat no encontrado")
    text = tts.clean_text(body.text)[:1500]
    if len(text) < 2:
        raise HTTPException(status_code=400, detail="Escribe el texto de la nota")
    tts.check_rate(f"u:{current_user.id}", 90)
    prefs = await tts.get_prefs(current_user.id)
    audio = await tts.synthesize(text, prefs, voice=body.voice, speed=body.speed, quality=body.quality)
    try:
        import asyncio
        up = await asyncio.to_thread(cloudinary.uploader.upload, audio, folder=f"bruno/audio/{current_user.id}/ia", resource_type="video", format="mp3")
    except Exception as e:
        logging.error(f"voice-note upload failed: {e}")
        raise HTTPException(status_code=502, detail="No se pudo guardar la nota de voz")
    now = datetime.now(timezone.utc).isoformat()
    voice = body.voice if body.voice in tts.VOICE_IDS else prefs["voice"]
    msg = {"id": str(uuid.uuid4()), "chat_id": chat["id"], "sender_id": current_user.id, "content": "🎤 Nota de voz", "message_type": "audio",
           "attachments": [{"url": up["secure_url"], "mp3_url": up["secure_url"], "type": "audio/mpeg", "filename": "nota-voz-ia.mp3", "duration": up.get("duration"), "ai_voice": voice}],
           "mentions": [], "mentions_map": {}, "reply_to": None, "forwarded": False, "forwarded_from": None, "is_read": False, "read_by": [current_user.id],
           "is_deleted": False, "transcript": text, "transcript_status": "done", "ai_voice": True, "created_at": now, "updated_at": now}
    await db.messages.insert_one(msg)
    msg.pop("_id", None)
    await db.chats.update_one({"id": chat["id"]}, {"$set": {"last_message_id": msg["id"], "last_message_at": now, "updated_at": now}})
    profile = await db.user_profiles.find_one({"user_id": current_user.id}, {"_id": 0, "avatar_url": 1})
    msg["sender"] = {"id": current_user.id, "username": current_user.name or current_user.email.split("@")[0], "avatar_url": (profile or {}).get("avatar_url"), "is_official": bool(getattr(current_user, "is_official", False))}
    await ws_manager.broadcast_to_users({"type": "new_message", "message": msg}, chat["participants"])
    try:
        from utils.sso_webhooks import emit as _sso_emit
        await _sso_emit("message.created", chat["participants"], {"chat_id": chat["id"], "message": {k: v for k, v in msg.items() if k != "sender"}, "origin": "bruno"}, idempotency_key=f"msg:{msg['id']}")
    except Exception as e:
        logging.warning(f"sso webhook failed: {e}")
    try:
        await notify_chat_message(chat, current_user.id, current_user.name or "Alguien", "🎤 Nota de voz", [], True)
    except Exception as e:
        logging.warning(f"voice-note notify failed: {e}")
    return msg


class AIMessageResponse(BaseModel):
    response: str
    session_id: str
    cards_context: Optional[list] = None
    model: Optional[str] = None


@router.get("/models")
async def list_chatgpt_models():
    """ChatGPT models the user can pick for BRUNO IA."""
    return {"default": DEFAULT_CHATGPT_MODEL, "models": CHATGPT_MODELS}


class AICardGenerateInput(BaseModel):
    description: str


class AICardGenerateResponse(BaseModel):
    card_type: str
    suggested_fields: dict
    message: str


class AIRecommendationInput(BaseModel):
    query: str
    type: str = "all"


async def _search_public_cards_for_ai(query: str, limit: int = 5):
    """Search public cards to give Bruno AI context about available services"""
    search_words = query.lower().split()
    search_regex = "|".join(search_words)
    pipeline = [
        {"$match": {
            "is_public": {"$ne": False},
            "$or": [
                {"title": {"$regex": search_regex, "$options": "i"}},
                {"subtitle": {"$regex": search_regex, "$options": "i"}},
                {"description": {"$regex": search_regex, "$options": "i"}},
                {"card_type": {"$regex": search_regex, "$options": "i"}},
            ]
        }},
        {"$project": {"_id": 0, "id": 1, "title": 1, "subtitle": 1, "card_type": 1,
                       "description": {"$substrCP": ["$description", 0, 100]},
                       "contact_info": 1, "location": 1}},
        {"$limit": limit}
    ]
    cards = []
    async for card in db.cards.aggregate(pipeline):
        cards.append(card)
    return cards


@router.post("/chat", response_model=AIMessageResponse)
async def chat_with_bruno_ai(
    input_data: AIMessageInput,
    current_user: User = Depends(get_current_user)
):
    """Chat with BRUNO AI assistant - with public card knowledge and action buttons"""
    try:
        session_id = _own_session(input_data.session_id, current_user.id)
        model = _resolve_model(input_data.model)
        chat = _get_chat(session_id, model)
        enriched_message, cards_context = await _build_enriched_message(input_data)
        try:  # modo agente: la IA conoce el estado del usuario (privado) y responde en su idioma
            from services import bruno_agent as AG  # noqa: PLC0415
            from utils.locale import current_lang  # noqa: PLC0415
            enriched_message = await AG.context(current_user, current_lang()) + enriched_message
        except Exception as _e:  # noqa: BLE001
            logging.warning(f"agent context failed: {_e}")
        image = await _image_content_from_attachment(input_data.attachment_url, input_data.attachment_type)
        response = await chat.send_message(_user_message(enriched_message, image))

        conversation_doc = {
            "id": str(uuid.uuid4()),
            "session_id": session_id,
            "user_id": current_user.id,
            "model": model,
            "user_message": input_data.message,
            "ai_response": response,
            "attachment_url": input_data.attachment_url,
            "cards_context": [c.get("id") for c in cards_context if c] if cards_context else [],
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.ai_conversations.insert_one(conversation_doc)
        try:
            from utils import search_sync
            await search_sync.index_ai_conversation(conversation_doc)
        except Exception:
            pass

        cards_for_response = [
            {"id": c.get("id", ""), "title": c.get("title", ""), "card_type": c.get("card_type", ""),
             "subtitle": c.get("subtitle", ""), "city": (c.get("location") or {}).get("city", "")}
            for c in cards_context if c
        ] if cards_context else None

        return AIMessageResponse(response=response, session_id=session_id, cards_context=cards_for_response, model=model)

    except Exception as e:
        logging.error(f"AI Chat error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error processing AI request: {str(e)}")


@router.post("/chat/stream")
async def chat_with_bruno_ai_stream(
    input_data: AIMessageInput,
    current_user: User = Depends(get_current_user)
):
    """Streaming (SSE) variant: tokens arrive word by word. Events: meta · delta · done · error."""
    from fastapi.responses import StreamingResponse
    from emergentintegrations.llm.chat import TextDelta, StreamDone
    import json as _json

    session_id = _own_session(input_data.session_id, current_user.id)
    model = _resolve_model(input_data.model)
    chat = _get_chat(session_id, model)
    enriched_message, cards_context = await _build_enriched_message(input_data)
    try:  # modo agente: la IA conoce el estado del usuario (privado) y responde en su idioma
        from services import bruno_agent as AG  # noqa: PLC0415
        from utils.locale import current_lang  # noqa: PLC0415
        enriched_message = await AG.context(current_user, current_lang()) + enriched_message
    except Exception as _e:  # noqa: BLE001
        logging.warning(f"agent context failed: {_e}")
    image = await _image_content_from_attachment(input_data.attachment_url, input_data.attachment_type)
    cards_for_response = [
        {"id": c.get("id", ""), "title": c.get("title", ""), "card_type": c.get("card_type", ""),
         "subtitle": c.get("subtitle", ""), "city": (c.get("location") or {}).get("city", "")}
        for c in cards_context if c
    ]

    async def event_generator():
        full = []
        yield f"data: {_json.dumps({'type': 'meta', 'session_id': session_id, 'model': model, 'cards_context': cards_for_response})}\n\n"
        try:
            async for ev in chat.stream_message(_user_message(enriched_message, image)):
                if isinstance(ev, TextDelta):
                    full.append(ev.content)
                    yield f"data: {_json.dumps({'type': 'delta', 'content': ev.content})}\n\n"
                elif isinstance(ev, StreamDone):
                    break
            text = "".join(full)
            conv_doc = {
                "id": str(uuid.uuid4()),
                "session_id": session_id, "user_id": current_user.id, "model": model,
                "user_message": input_data.message, "ai_response": text,
                "attachment_url": input_data.attachment_url,
                "cards_context": [c.get("id") for c in cards_context if c],
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            await db.ai_conversations.insert_one(conv_doc)
            try:
                from utils import search_sync
                await search_sync.index_ai_conversation(conv_doc)
            except Exception:
                pass
            yield f"data: {_json.dumps({'type': 'done', 'response': text})}\n\n"
        except Exception as e:
            logging.error(f"AI stream error: {e}")
            yield f"data: {_json.dumps({'type': 'error', 'detail': str(e)})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.get("/history")
async def get_ai_chat_history(
    session_id: Optional[str] = None,
    limit: int = 50,
    current_user: User = Depends(get_current_user)
):
    """Get AI conversation history"""
    query = {"user_id": current_user.id}
    if session_id:
        query["session_id"] = session_id
    conversations = await db.ai_conversations.find(
        query, {"_id": 0}
    ).sort("created_at", -1).limit(limit).to_list(limit)
    return conversations


@router.delete("/history")
async def clear_ai_chat_history(
    session_id: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Clear AI conversation history"""
    query = {"user_id": current_user.id}
    if session_id:
        query["session_id"] = session_id
        if session_id in ai_chat_sessions:
            del ai_chat_sessions[session_id]
    result = await db.ai_conversations.delete_many(query)
    return {"deleted_count": result.deleted_count}


@router.post("/generate-card", response_model=AICardGenerateResponse)
async def ai_generate_card(
    input_data: AICardGenerateInput,
    current_user: User = Depends(get_current_user)
):
    """Generate card data based on natural language description"""
    description = input_data.description.lower()
    card_type = "personal"
    if any(word in description for word in ["empleo", "trabajo", "oferta", "vacante", "contratar"]):
        if any(word in description for word in ["busco", "necesito", "quiero"]):
            card_type = "busqueda_personal" if "personal" in description or "empleado" in description else "solicitud_servicio"
        else:
            card_type = "oferta_trabajo"
    elif any(word in description for word in ["empresa", "corporativo", "compañía"]):
        card_type = "empresarial"
    elif any(word in description for word in ["tienda", "negocio", "vendo", "venta", "local"]):
        card_type = "negocio"
    elif any(word in description for word in ["servicio", "freelance", "profesional", "ofrezco"]):
        card_type = "servicios"
    elif any(word in description for word in ["restaurante", "café", "bar", "lugar", "ubicación"]):
        card_type = "lugares"
    elif any(word in description for word in ["mascota", "perro", "gato", "pet"]):
        card_type = "mascotas"
    elif any(word in description for word in ["curriculum", "cv", "experiencia", "habilidades"]):
        card_type = "curriculum"

    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage

        generation_prompt = f"""Genera los datos para una tarjeta digital tipo "{card_type}" basándote en esta descripción: "{input_data.description}"

Responde SOLO en JSON válido con estos campos según el tipo:

Para servicios/personal/empresarial/negocio:
{{"title": "nombre", "subtitle": "profesión/eslogan", "description": "descripción corta", "services": ["servicio1", "servicio2"], "suggested_color": "#hexcolor"}}

Para oferta_trabajo/busqueda_personal:
{{"title": "título del puesto", "subtitle": "empresa/sector", "description": "descripción", "salary_min": 0, "salary_max": 0, "contract_type": "full-time/part-time/freelance", "remote_option": "remote/hybrid/on-site", "requirements": ["req1", "req2"], "suggested_color": "#hexcolor"}}

Para solicitud_servicio:
{{"title": "servicio que busca", "subtitle": "urgencia", "description": "detalles", "budget_min": 0, "budget_max": 0, "requirements": ["req1"], "suggested_color": "#hexcolor"}}

Usa colores profesionales. Si hay ubicación mencionada, inclúyela. Responde SOLO JSON."""

        chat = LlmChat(
            api_key=os.environ.get("EMERGENT_LLM_KEY"),
            session_id=f"card_gen_{current_user.id}_{uuid.uuid4()}",
            system_message="Eres un generador de datos para tarjetas digitales. Respondes SOLO en JSON válido."
        ).with_model("openai", "gpt-4o")

        user_message = UserMessage(text=generation_prompt)
        ai_response = await chat.send_message(user_message)

        response_text = ai_response.strip()
        if response_text.startswith("```"):
            response_text = response_text.split("```")[1]
            if response_text.startswith("json"):
                response_text = response_text[4:]
        response_text = response_text.strip()

        suggested_fields = json.loads(response_text)
        suggested_fields["card_type"] = card_type
        suggested_fields["is_public"] = True
        suggested_fields["show_in_feed"] = True

        return AICardGenerateResponse(
            card_type=card_type,
            suggested_fields=suggested_fields,
            message=f"Tarjeta tipo '{card_type}' generada. Revisa y ajusta los campos antes de crear."
        )

    except Exception as e:
        logging.error(f"AI Card Generation error: {str(e)}")
        return AICardGenerateResponse(
            card_type=card_type,
            suggested_fields={
                "title": input_data.description[:50],
                "subtitle": "",
                "description": input_data.description,
                "card_type": card_type,
                "suggested_color": "#FF5A00"
            },
            message=f"Tarjeta tipo '{card_type}' creada con datos básicos. Completa los campos."
        )


@router.post("/recommend")
async def get_ai_recommendations(
    input_data: AIRecommendationInput,
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """Get AI-powered recommendations for cards, posts, or reels based on search query"""
    results = {"cards": [], "posts": [], "query": input_data.query, "message": ""}
    search_terms = input_data.query.lower().split()

    if input_data.type in ["cards", "all"]:
        card_query = {
            "is_public": True,
            "$or": [
                {"title": {"$regex": input_data.query, "$options": "i"}},
                {"subtitle": {"$regex": input_data.query, "$options": "i"}},
                {"description": {"$regex": input_data.query, "$options": "i"}},
                {"card_type": {"$regex": input_data.query, "$options": "i"}}
            ]
        }
        cards = await db.cards.find(card_query, {"_id": 0}).sort("views", -1).limit(10).to_list(10)
        for card in cards:
            user = await db.users.find_one({"id": card["user_id"]}, {"_id": 0, "hashed_password": 0})
            if user:
                card["user"] = {
                    "id": user["id"],
                    "name": user.get("name", ""),
                    "avatar_url": user.get("avatar_url")
                }
        results["cards"] = cards

    if input_data.type in ["posts", "all"]:
        post_query = {
            "visibility": "public",
            "$or": [
                {"content": {"$regex": input_data.query, "$options": "i"}},
                {"hashtags": {"$in": search_terms}}
            ]
        }
        posts = await db.posts.find(post_query, {"_id": 0}).sort("created_at", -1).limit(10).to_list(10)
        for post in posts:
            user = await db.users.find_one({"id": post["user_id"]}, {"_id": 0, "hashed_password": 0})
            profile = await db.user_profiles.find_one({"user_id": post["user_id"]}, {"_id": 0})
            if user:
                post["user"] = {
                    "id": user["id"],
                    "name": user.get("name", ""),
                    "display_name": profile.get("display_name") if profile else user.get("name", ""),
                    "avatar_url": profile.get("avatar_url") if profile else user.get("avatar_url")
                }
        results["posts"] = posts

    total_results = len(results["cards"]) + len(results["posts"])
    if total_results > 0:
        if results["cards"]:
            results["message"] = f"Encontré {len(results['cards'])} tarjetas relacionadas con '{input_data.query}'. ¿Te interesa alguna en particular?"
        else:
            results["message"] = f"Encontré {len(results['posts'])} publicaciones relacionadas con '{input_data.query}'."
    else:
        results["message"] = f"No encontré resultados para '{input_data.query}'. Prueba con términos diferentes o publica una solicitud en el feed."

    return results


@router.get("/share-card/{card_id}")
async def share_card_recommendation(
    card_id: str,
    target_user_id: str,
    current_user: User = Depends(get_current_user)
):
    """Share a recommended card with a user via chat"""
    card = await db.cards.find_one({"id": card_id}, {"_id": 0})
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")

    chat = await db.chats.find_one({
        "type": "direct",
        "participants": {"$all": [current_user.id, target_user_id]}
    })

    if not chat:
        chat_id = str(uuid.uuid4())
        chat_doc = {
            "id": chat_id,
            "type": "direct",
            "participants": [current_user.id, target_user_id],
            "created_by": current_user.id,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        }
        await db.chats.insert_one(chat_doc)
    else:
        chat_id = chat["id"]

    message_doc = {
        "id": str(uuid.uuid4()),
        "chat_id": chat_id,
        "sender_id": current_user.id,
        "content": "Te comparto esta tarjeta que puede interesarte:",
        "message_type": "card",
        "attachments": [{
            "type": "card",
            "card_id": card["id"],
            "card_title": card.get("title", ""),
            "card_subtitle": card.get("subtitle", ""),
            "card_type": card.get("card_type", ""),
            "primary_color": card.get("background_color", "#FF6B35"),
            "secondary_color": card.get("text_color", "#FFFFFF")
        }],
        "is_read": False,
        "read_by": [],
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }

    await db.messages.insert_one(message_doc)

    await db.chats.update_one(
        {"id": chat_id},
        {"$set": {
            "last_message_id": message_doc["id"],
            "last_message_at": message_doc["created_at"],
            "updated_at": message_doc["created_at"]
        }}
    )

    try:
        await ws_manager.send_personal_message({
            "type": "new_message",
            "message": {**message_doc},
            "chat_id": chat_id
        }, target_user_id)
    except Exception:
        pass

    return {"status": "sent", "chat_id": chat_id, "message_id": message_doc["id"]}
