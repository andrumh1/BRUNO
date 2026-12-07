"""Prueba punto 1 — relay BRUNO → HIVE + lectura vía API con token SSO. Ejecutar desde /app/backend."""
import asyncio, json, os, sys, time, uuid, hmac, hashlib, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
import httpx
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
sys.path.insert(0, "/app/backend")
from utils.database import db  # noqa: E402
from utils import sso_keys  # noqa: E402
from services import hive_relay  # noqa: E402

API = os.popen("grep REACT_APP_BACKEND_URL /app/frontend/.env | cut -d= -f2").read().strip()
RECEIVED = []
SECRET = "test-relay-secret"


class H(BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(n)
        sig = self.headers.get("X-OVC-Signature", "")
        expected = "sha256=" + hmac.new(SECRET.encode(), raw, hashlib.sha256).hexdigest()
        RECEIVED.append({"ok_sig": hmac.compare_digest(sig, expected), "idem": self.headers.get("X-OVC-Idempotency-Key"), "body": json.loads(raw)})
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(b'{"ok":true}')
    def log_message(self, *a):  # silencio
        pass


async def main():
    srv = HTTPServer(("127.0.0.1", 9977), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    async with httpx.AsyncClient(timeout=30) as c:
        tok = (await c.post(f"{API}/api/auth/login", json={"identifier": "viewerdos", "password": "Test1234!"})).json()["access_token"]
        hdr = {"Authorization": f"Bearer {tok}"}
        chats = (await c.get(f"{API}/api/chats", headers=hdr)).json()
        chat = next((x for x in chats if not x.get("is_group")), chats[0])
        text = f"Prueba relay HIVE {uuid.uuid4().hex[:6]}"
        msg = (await c.post(f"{API}/api/chats/{chat['id']}/messages", headers=hdr, json={"content": text, "message_type": "text"})).json()
        print("1) mensaje enviado en BRUNO:", msg["id"], "|", text)
        await asyncio.sleep(1.5)
        mine = (await c.get(f"{API}/api/ovc/outbox/mine", headers=hdr, params={"limit": 3})).json()
        row = next(x for x in mine["items"] if x["message_id"] == msg["id"])
        print("2) outbox registrado:", {k: row[k] for k in ("status", "attempts", "last_error", "sender_handle", "to_handles")})
        env = row["envelope"]; print("   contrato:", {k: env[k] for k in ("event_id", "event", "source_app")}, {k: env["payload"][k] for k in ("message_id", "chat_id", "sender_handle", "to_handles", "text", "created_at", "origin")})
        # entrega real contra receptor local firmado (simula el endpoint de HIVE) — idempotente
        r1 = await hive_relay.deliver(row["id"], url="http://127.0.0.1:9977/inbound", secret=SECRET)
        r2 = await hive_relay.deliver(row["id"], url="http://127.0.0.1:9977/inbound", secret=SECRET)
        print("3) entrega:", r1["status"], "| reintento mismo id →", r2["status"], "| llamadas recibidas por el receptor:", len(RECEIVED), "| firma válida:", RECEIVED[0]["ok_sig"], "| idem header:", RECEIVED[0]["idem"] == msg["id"])
        # dedupe: el receptor recibió el texto exacto
        print("   texto recibido:", RECEIVED[0]["body"]["payload"]["text"] == text)
        # ---- lectura vía SSO token
        await sso_keys.ensure_keys()
        user = await db.users.find_one({"username": "viewerdos"}, {"_id": 0, "id": 1, "username": 1})
        sid = f"qa-{uuid.uuid4().hex[:8]}"
        await db.sso_sessions.insert_one({"sid": sid, "user_id": user["id"], "client_id": "hive", "active": True, "created_at": time.time()})
        await db.sso_consents.update_one({"user_id": user["id"], "client_id": "hive", "revoked_at": None}, {"$set": {"scopes": ["openid", "profile", "chat:read", "chat:write"]}, "$setOnInsert": {"id": str(uuid.uuid4()), "created_at": "qa"}}, upsert=True)
        now = int(time.time())
        iss = f"{API}/api/sso"
        at = sso_keys.sign({"iss": iss, "sub": user["id"], "aud": "hive", "azp": "hive", "scope": "openid profile chat:read", "sid": sid, "jti": str(uuid.uuid4()), "iat": now, "exp": now + 600, "username": user["username"]}, typ="at+jwt")
        conv = await c.get(f"{API}/api/sso/chat/conversations", headers={"Authorization": f"Bearer {at}"})
        d = conv.json()
        ids_sso = {x["id"] for x in d["conversations"]}; ids_app = {x["id"] for x in chats}
        print("4) lectura SSO:", conv.status_code, "| hilos SSO:", len(ids_sso), "| hilos bandeja real:", len(ids_app), "| coinciden:", ids_sso == ids_app, "| owner:", d.get("owner_handle"), "| fuente:", d.get("source_of_truth"))
        th = next(x for x in d["conversations"] if x["id"] == chat["id"])
        print("   hilo:", {"thread_id": th["thread_id"], "kind": th["kind"], "participant_handles": [p["handle"] for p in th["participant_handles"]]})
        msgs = (await c.get(f"{API}/api/sso/chat/conversations/{chat['id']}/messages", headers={"Authorization": f"Bearer {at}"}, params={"limit": 5})).json()
        last = msgs["messages"][-1]
        print("5) mensajes SSO del hilo:", len(msgs["messages"]), "| último:", {k: last.get(k) for k in ("id", "sender_handle", "thread_id", "content", "timestamp", "origin")}, "| es el enviado:", last["id"] == msg["id"])
        # el token de otro usuario NO ve este hilo
        other = await db.users.find_one({"username": "testa.qa"}, {"_id": 0, "id": 1, "username": 1})
        sid2 = f"qa-{uuid.uuid4().hex[:8]}"
        await db.sso_sessions.insert_one({"sid": sid2, "user_id": other["id"], "client_id": "hive", "active": True, "created_at": time.time()})
        await db.sso_consents.update_one({"user_id": other["id"], "client_id": "hive", "revoked_at": None}, {"$set": {"scopes": ["openid", "chat:read"]}, "$setOnInsert": {"id": str(uuid.uuid4()), "created_at": "qa"}}, upsert=True)
        at2 = sso_keys.sign({"iss": iss, "sub": other["id"], "aud": "hive", "azp": "hive", "scope": "openid chat:read", "sid": sid2, "jti": str(uuid.uuid4()), "iat": now, "exp": now + 600}, typ="at+jwt")
        r = await c.get(f"{API}/api/sso/chat/conversations/{chat['id']}/messages", headers={"Authorization": f"Bearer {at2}"})
        print("6) otro usuario con token SSO intenta leer el hilo →", r.status_code)
        # la escritura sigue detrás de la compuerta
        w = await c.post(f"{API}/api/sso/chat/conversations/{chat['id']}/messages", headers={"Authorization": f"Bearer {at}"}, json={"content": "x"})
        print("7) escritura vía SSO (sincronía desactivada) →", w.status_code)
        await db.sso_sessions.update_many({"sid": {"$in": [sid, sid2]}}, {"$set": {"active": False, "ended_at": "qa"}})
    srv.shutdown()

asyncio.run(main())
