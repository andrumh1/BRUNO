"""@bruno solo con el correo oficial · insignia de ranking semanal · aviso SMS de nuevo dispositivo. Ejecutar: python3 tests/test_official_badge_sms.py"""
import asyncio
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone

import httpx

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from dotenv import load_dotenv  # noqa: E402

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))
API = (os.environ.get("REACT_APP_BACKEND_URL") or open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0]).rstrip("/") + "/api"

from utils.database import db  # noqa: E402
from utils.handles import OFFICIAL_EMAIL, validate_username  # noqa: E402
from services import ranking_badge  # noqa: E402
from services.official_account import ensure_official  # noqa: E402

RESULTS = []


def check(name, cond, extra=""):
    RESULTS.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra and not cond else ""))


async def main():
    async with httpx.AsyncClient(timeout=30) as c:
        # ---------- 1. @bruno reservado salvo para el correo oficial
        check("validate: bruno + correo oficial (case-insensitive) → válido", validate_username("bruno", "Bruno@BrunoCard.com") is None)
        check("validate: bruno + otro correo → reserved", validate_username("bruno", "x@y.com") == "reserved")
        check("validate: bruno sin correo → reserved", validate_username("bruno") == "reserved")
        check("validate: otros reservados siguen bloqueados aun con correo oficial", validate_username("admin", OFFICIAL_EMAIL) == "reserved")
        r = await c.get(f"{API}/auth/username/check", params={"u": "bruno"})
        check("check API: bruno sin email → reserved", r.json().get("reason") == "reserved", r.text)
        r = await c.get(f"{API}/auth/username/check", params={"u": "bruno", "email": OFFICIAL_EMAIL})
        check("check API: bruno + correo oficial → ya no es reserved (en Preview está tomado)", r.json().get("reason") in ("taken", None) and r.json().get("reason") != "reserved", r.text)
        r = await c.post(f"{API}/auth/register", json={"email": f"imp{uuid.uuid4().hex[:6]}@brunoqa.com", "password": "Prueba1234!", "name": "Impostor", "username": "bruno"})
        check("registro: otro correo pidiendo @bruno → 409 reserved", r.status_code == 409 and "reserved" in r.text, f"{r.status_code} {r.text[:120]}")
        r = await c.post(f"{API}/auth/register", json={"email": OFFICIAL_EMAIL, "password": "Prueba1234!", "name": "BRUNO", "username": "bruno"})
        check("registro: correo oficial ya registrado → 400 email_taken (no 'reserved')", r.status_code == 400 and "email_taken" in r.text, f"{r.status_code} {r.text[:120]}")

        # ---------- 2. ensure_official: solo con correo verificado
        bruno = await db.users.find_one({"username": "bruno"}, {"_id": 0, "id": 1, "email_verified": 1, "role": 1, "is_official": 1})
        await db.users.update_one({"id": bruno["id"]}, {"$set": {"email_verified": False, "is_official": False, "role": "personal"}})
        check("ensure_official: correo NO verificado → no activa", (await ensure_official(bruno["id"])) is False)
        u = await db.users.find_one({"id": bruno["id"]}, {"_id": 0, "is_official": 1, "role": 1})
        check("ensure_official: sin cambios si no verificado", not u.get("is_official") and u.get("role") == "personal")
        await db.users.update_one({"id": bruno["id"]}, {"$set": {"email_verified": True}})
        check("ensure_official: correo verificado → activa", (await ensure_official(bruno["id"])) is True)
        u = await db.users.find_one({"id": bruno["id"]}, {"_id": 0, "is_official": 1, "role": 1, "is_verified": 1})
        check("ensure_official: insignia Oficial + admin aplicados", u.get("is_official") is True and u.get("role") == "admin" and u.get("is_verified") is True)
        await db.users.update_one({"id": bruno["id"]}, {"$set": {"email_verified": bruno.get("email_verified", False)}})  # restaurar estado real
        other = await db.users.find_one({"username": "testa.qa"}, {"_id": 0, "id": 1})
        check("ensure_official: otra cuenta → False", (await ensure_official(other["id"])) is False)

        # ---------- 3. Insignia de ranking semanal
        uid = other["id"]
        end = datetime.now(timezone.utc) - timedelta(days=1)
        n = await ranking_badge.award("2026-W40", end, [{"id": uid, "rank": 2, "credited": True}, {"id": "nobody", "rank": 5}])
        check("award: solo top 3 recibe insignia", n == 1)
        b = await ranking_badge.badge_for(uid)
        check("badge_for: insignia viva con rank 2 y label", b and b["rank"] == 2 and b["label"] == "#2 semanal" and b["week"] == "2026-W40", str(b))
        r = await c.get(f"{API}/api/users/{uid}/profile".replace("/api/api", "/api"))
        check("GET profile público: ranking_badge presente", r.status_code == 200 and (r.json().get("ranking_badge") or {}).get("rank") == 2, r.text[:200])
        bm = await ranking_badge.badges_for([uid, "nobody"])
        check("badges_for: mapa por usuario", uid in bm and "nobody" not in bm)
        await db.user_profiles.update_one({"user_id": uid}, {"$set": {"ranking_badge.until": (datetime.now(timezone.utc) - timedelta(seconds=5)).isoformat()}})
        check("insignia caducada → no se muestra", (await ranking_badge.badge_for(uid)) is None)
        r = await c.get(f"{API}/users/{uid}/profile")
        check("GET profile: caducada → null", r.json().get("ranking_badge") is None)
        await db.user_profiles.update_one({"user_id": uid}, {"$unset": {"ranking_badge": ""}})

        # ---------- 4. Aviso SMS de nuevo dispositivo (send_sms parcheado: no gasta SMS)
        import utils.sms as sms_mod
        from routers import email_verify as ev
        sent = []

        async def fake_send(to, body):
            sent.append((to, body)); return True, "SMfake"
        real_send, real_cfg = sms_mod.send_sms, sms_mod.twilio_configured
        sms_mod.send_sms, sms_mod.twilio_configured = fake_send, (lambda: True)
        try:
            user = await db.users.find_one({"id": uid}, {"_id": 0, "id": 1, "email": 1, "name": 1, "phone": 1, "phone_verified": 1})
            await db.users.update_one({"id": uid}, {"$set": {"phone": "+15550001111", "phone_verified": False}})
            await ev._alert_new_login(user, "Chrome · Windows", "1.2.3.4")
            check("sin teléfono verificado → no se envía SMS", len(sent) == 0)
            await db.users.update_one({"id": uid}, {"$set": {"phone_verified": True}})
            await ev._alert_new_login(user, "Chrome · Windows", "1.2.3.4")
            check("teléfono verificado → 1 SMS", len(sent) == 1, str(sent))
            check("SMS menciona nuevo inicio de sesión, dispositivo y enlace a ajustes", sent and "nuevo inicio de sesión" in sent[0][1] and "Chrome · Windows" in sent[0][1] and "/settings" in sent[0][1], str(sent))
            check("SMS va al teléfono verificado", sent and sent[0][0] == "+15550001111")
            a = await db.audit_logs.find_one({"user_id": uid, "action": "login_alert_sms"}, sort=[("created_at", -1)])
            check("auditoría login_alert_sms con teléfono enmascarado", a and a.get("sent") is True and "•••" in (a.get("phone") or ""), str(a))
        finally:
            sms_mod.send_sms, sms_mod.twilio_configured = real_send, real_cfg
            await db.users.update_one({"id": uid}, {"$set": {"phone": user.get("phone"), "phone_verified": user.get("phone_verified")}})
            await db.audit_logs.delete_many({"user_id": uid, "action": "login_alert_sms", "phone": "+15•••11"})

    ok = sum(1 for _, p in RESULTS if p)
    print(f"\n{ok}/{len(RESULTS)} passed")
    sys.exit(0 if ok == len(RESULTS) else 1)


asyncio.run(main())
