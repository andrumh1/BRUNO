"""Etapa 1 — Identidad única OVC: @usuario, login por @/teléfono, correo desactivado tras migrar, bloqueo progresivo,
recuperación, sesiones y claim `username` en OIDC (in-process con SSO_ENABLED=true solo para este proceso)."""
import base64
import hashlib
import os
import re
import secrets
import sys
import uuid

os.environ["SSO_ENABLED"] = "true"
sys.path.insert(0, "/app/backend")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from pymongo import MongoClient  # noqa: E402

TAG = uuid.uuid4().hex[:6]
NEW_EMAIL, NEW_USER, PW = f"qa.id.{TAG}@brunoqa.com", f"qa_{TAG}", "ClaveSegura123!"
LEGACY_EMAIL, LEGACY_PW = f"legacy.{TAG}@brunoqa.com", "Legacy12345!"
PROD_CB = "https://hivemsn.com/auth/callback"


def _sdb():
    return MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


@pytest.fixture(scope="module")
def client():
    from server import app
    with TestClient(app) as c:
        yield c
    db = _sdb()
    ids = [u["id"] for u in db.users.find({"email": {"$in": [NEW_EMAIL, LEGACY_EMAIL]}}, {"id": 1})]
    db.users.delete_many({"id": {"$in": ids}})
    db.user_profiles.delete_many({"user_id": {"$in": ids}})
    db.login_attempts.delete_many({"key": {"$regex": TAG}})


def _hdr(tok):
    return {"Authorization": f"Bearer {tok}"}


# ---------------------------------------------------------------- A1/A2: reglas y reservados
def test_username_rules_and_reserved(client):
    for bad in ("ab", "1abc", "juan..perez", "juan.", "a" * 21, "juan-perez", "juan perez"):
        r = client.get("/api/auth/username/check", params={"u": bad}).json()
        assert r["available"] is False and r["reason"] == "invalid", (bad, r)
    for res in ("bruno", "HIVE", "soporte", "Admin", "ovc", "meow", "deal", "octopus", "official", "root", "system", "seguridad", "security", "ayuda", "help", "team", "equipo", "support", "oficial"):
        r = client.get("/api/auth/username/check", params={"u": res}).json()
        assert r["available"] is False and r["reason"] == "reserved", (res, r)
    assert client.get("/api/auth/username/check", params={"u": f"@{NEW_USER}"}).json()["available"] is True


def test_username_suggestions(client):
    s = client.get("/api/auth/username/suggest", params={"name": "María José Rodríguez"}).json()["suggestions"]
    assert 2 <= len(s) <= 3 and all(client.get("/api/auth/username/check", params={"u": x}).json()["available"] for x in s)


# ---------------------------------------------------------------- Aceptación 1: nuevo usuario elige @ y entra con @ + contraseña
def test_register_with_username_and_login_by_username(client):
    r = client.post("/api/auth/register", json={"name": "QA Identidad", "email": NEW_EMAIL, "password": PW, "username": NEW_USER.upper()})
    assert r.status_code == 201, r.text
    u = r.json()["user"]
    assert u["username"] == NEW_USER and u["email_login_disabled"] is True
    ok = client.post("/api/auth/login", json={"identifier": f"@{NEW_USER}", "password": PW})
    assert ok.status_code == 200 and ok.json()["user"]["username"] == NEW_USER
    # B4: el correo ya no sirve como identificador — mismo mensaje genérico
    bad = client.post("/api/auth/login", json={"identifier": NEW_EMAIL, "password": PW})
    assert bad.status_code == 403 and bad.json()["detail"]["code"] == "use_username" and "access_token" not in bad.json()  # se le lleva a su @, sin sesión
    bad2 = client.post("/api/auth/login", json={"email": NEW_EMAIL, "password": "incorrecta"})
    assert bad2.status_code == 401 and bad2.json()["detail"] == "Usuario o contraseña incorrectos"  # contraseña mal: genérico


# ---------------------------------------------------------------- Aceptación 2: duplicado y reservado rechazados con mensaje claro
def test_duplicate_and_reserved_rejected(client):
    dup = client.post("/api/auth/register", json={"name": "Otro", "email": f"otro.{TAG}@brunoqa.com", "password": PW, "username": NEW_USER})
    assert dup.status_code == 409 and dup.json()["detail"]["error"] == "username_taken", dup.text
    res = client.post("/api/auth/register", json={"name": "Otro", "email": f"otro2.{TAG}@brunoqa.com", "password": PW, "username": "bruno"})
    assert res.status_code == 409 and res.json()["detail"]["error"] == "username_reserved"
    assert client.get("/api/auth/username/check", params={"u": NEW_USER}).json()["available"] is False


# ---------------------------------------------------------------- Aceptación 3: usuario existente sin @ migra; luego correo NO, @ SÍ
def test_legacy_user_migration(client):
    db = _sdb()
    from utils.security import get_password_hash
    uid = str(uuid.uuid4())
    db.users.insert_one({"id": uid, "email": LEGACY_EMAIL, "name": "Legacy QA", "role": "personal", "hashed_password": get_password_hash(LEGACY_PW), "is_active": True, "created_at": "2025-01-01T00:00:00+00:00"})
    r = client.post("/api/auth/login", json={"email": LEGACY_EMAIL, "password": LEGACY_PW})
    assert r.status_code == 200 and r.json()["user"]["username"] is None, r.text  # entra solo para llegar a la pantalla de @
    tok = r.json()["access_token"]
    dup = client.post("/api/auth/username/claim", json={"username": NEW_USER}, headers=_hdr(tok))
    assert dup.status_code == 409 and dup.json()["detail"]["error"] == "username_taken"
    ok = client.post("/api/auth/username/claim", json={"username": f"legacy_{TAG}"}, headers=_hdr(tok))
    assert ok.status_code == 200 and ok.json()["user"]["username"] == f"legacy_{TAG}" and ok.json()["user"]["email_login_disabled"] is True
    again = client.post("/api/auth/username/claim", json={"username": f"legacy2_{TAG}"}, headers=_hdr(tok))
    assert again.status_code == 409 and again.json()["detail"]["error"] == "username_already_set"  # A3: no se puede cambiar
    assert client.post("/api/auth/login", json={"email": LEGACY_EMAIL, "password": LEGACY_PW}).status_code == 403  # con @, el correo ya no abre sesión
    assert client.post("/api/auth/login", json={"identifier": f"legacy_{TAG}", "password": LEGACY_PW}).status_code == 200
    # teléfono verificado (simulado en BD: el envío real depende de Twilio) → login por teléfono
    db.users.update_one({"id": uid}, {"$set": {"phone": "+15550001234", "phone_verified": True}})
    ph = client.post("/api/auth/login", json={"identifier": "+1 (555) 000-1234", "password": LEGACY_PW})
    assert ph.status_code == 200 and ph.json()["user"]["username"] == f"legacy_{TAG}"
    db.users.update_one({"id": uid}, {"$unset": {"phone": "", "phone_verified": ""}})


# ---------------------------------------------------------------- Aceptación 7: bloqueo progresivo con errores genéricos
def test_progressive_lockout_generic_errors(client):
    ident = f"nadie_{TAG}"
    codes = [client.post("/api/auth/login", json={"identifier": ident, "password": "x"}, headers={"X-Forwarded-For": f"10.9.{TAG[:1]}.{int(TAG[1:3], 16) % 250}"}).status_code for _ in range(6)]
    assert codes[:5] == [401] * 5 and codes[5] == 429, codes
    r = client.post("/api/auth/login", json={"identifier": ident, "password": "x"}, headers={"X-Forwarded-For": f"10.9.{TAG[:1]}.{int(TAG[1:3], 16) % 250}"})
    assert r.status_code == 429 and "Retry-After" in r.headers and "1 min" in r.json()["detail"]
    row = _sdb().login_attempts.find_one({"key": f"login:id:{ident}"})
    assert row["lock_level"] == 1  # siguiente bloqueo: 5 min, luego 15, luego 60


# ---------------------------------------------------------------- Aceptación 5: recuperación por correo (respuesta genérica) y SMS solo con teléfono verificado
def test_recovery_start_generic(client):
    r = client.post("/api/auth/recovery/start", json={"identifier": NEW_USER, "channel": "email"})
    assert r.status_code == 200 and r.json()["sent"] is True and r.json().get("channel") == "email"
    r2 = client.post("/api/auth/recovery/start", json={"identifier": "no_existe_" + TAG, "channel": "sms"})
    assert r2.status_code == 200 and r2.json()["sent"] is True and "channel" not in r2.json()
    r3 = client.post("/api/auth/recovery/start", json={"identifier": NEW_USER, "channel": "sms"})
    assert r3.json().get("channel") == "email_only"  # sin teléfono verificado → solo correo


# ---------------------------------------------------------------- Sesiones/dispositivos + historial
def test_sessions_and_history(client):
    r = client.post("/api/auth/login", json={"identifier": NEW_USER, "password": PW, "platform": "native"})
    tok = r.json()["access_token"]
    s = client.get("/api/auth/sessions", headers=_hdr(tok)).json()["sessions"]
    assert len(s) >= 1 and any(x["current"] for x in s) and all("device" in x for x in s)
    other = [x for x in s if not x["current"]]
    if other:
        assert client.delete(f"/api/auth/sessions/{other[0]['family_id']}", headers=_hdr(tok)).status_code == 200
    h = client.get("/api/auth/login-history", headers=_hdr(tok)).json()["items"]
    assert h and h[0]["success"] is True and h[0]["method"] == "password" and "identifier_hash" not in h[0]


# ---------------------------------------------------------------- Aceptación 8 + C1: OIDC (cliente HIVE) con claim username; regresión del flujo
def _pkce():
    v = secrets.token_urlsafe(48)
    return v, base64.urlsafe_b64encode(hashlib.sha256(v.encode()).digest()).rstrip(b"=").decode()


def test_oidc_userinfo_includes_username_claim(client):
    tok = client.post("/api/auth/login", json={"identifier": NEW_USER, "password": PW}).json()["access_token"]
    verifier, ch = _pkce()
    p = client.get("/api/sso/authorize/prepare", params={"client_id": "hive", "redirect_uri": PROD_CB, "state": "s1", "code_challenge": ch, "scope": "openid profile email"}, headers=_hdr(tok)).json()
    assert p.get("auto_approve") is True and p["user"]["handle"] == NEW_USER
    a = client.post("/api/sso/authorize/approve", json={"rid": p["rid"], "csrf": p["csrf"], "approved": True}, headers=_hdr(tok)).json()
    code = re.search(r"code=([^&]+)", a["redirect"]).group(1)
    t = client.post("/api/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code, "redirect_uri": PROD_CB, "code_verifier": verifier}).json()
    assert t.get("access_token") and t.get("id_token")
    info = client.get("/api/sso/userinfo", headers=_hdr(t["access_token"])).json()
    assert info["username"] == NEW_USER and info["handle"] == NEW_USER and info["preferred_username"] == NEW_USER and info["sub"]
    disc = client.get("/api/sso/.well-known/openid-configuration").json()
    assert "username" in disc["claims_supported"] and "phone" in disc["scopes_supported"] and disc["authorization_endpoint"].endswith("/sso/authorize")


# ---------------------------------------------------------------- C5: validación directa de credenciales (solo clientes confidenciales registrados)
def test_credentials_grant_requires_confidential_client(client):
    r = client.post("/api/sso/credentials", data={"client_id": "hive", "client_secret": "x", "identifier": NEW_USER, "password": PW})
    assert r.status_code == 401 and r.json()["detail"]["error"] == "invalid_client"  # HIVE es público (PKCE): no puede usar este endpoint
    r2 = client.post("/api/sso/credentials", data={"client_id": "deal", "client_secret": "x", "identifier": NEW_USER, "password": PW})
    assert r2.status_code == 401 and r2.json()["detail"]["error"] == "invalid_client"  # DEAL activo y confidencial: sin su secreto no hay tokens


def test_credentials_grant_with_registered_confidential_client(client, monkeypatch):
    db = _sdb()
    cid, secret = f"qaapp{TAG}", secrets.token_urlsafe(24)
    db.sso_clients.insert_one({"client_id": cid, "name": "QA App", "scopes": ["openid", "profile", "email", "phone"], "active": True, "confidential": True, "first_party": True,
                               "redirect_uris": ["https://qa.example/cb"], "allow_silent": True, "created_at": "2026-01-01T00:00:00+00:00"})
    monkeypatch.setenv(f"SSO_{cid.upper()}_CLIENT_SECRET", secret)
    try:
        bad = client.post("/api/sso/credentials", data={"client_id": cid, "client_secret": "wrong", "identifier": NEW_USER, "password": PW})
        assert bad.status_code == 401 and bad.json()["detail"]["error"] == "invalid_client"
        badpw = client.post("/api/sso/credentials", data={"client_id": cid, "client_secret": secret, "identifier": NEW_USER, "password": "nope"})
        assert badpw.status_code == 400 and badpw.json()["detail"]["error"] == "invalid_grant"
        nouser = client.post("/api/sso/credentials", data={"client_id": cid, "client_secret": secret, "identifier": "inexistente_" + TAG, "password": "nope"})
        assert nouser.status_code == 400 and nouser.json()["detail"] == badpw.json()["detail"]  # genérico: no revela existencia
        byemail = client.post("/api/sso/credentials", data={"client_id": cid, "client_secret": secret, "identifier": NEW_EMAIL, "password": PW})
        assert byemail.status_code == 400  # el correo no es identificador en apps OVC
        ok = client.post("/api/sso/credentials", data={"client_id": cid, "client_secret": secret, "identifier": NEW_USER, "password": PW, "scope": "openid profile email phone"})
        assert ok.status_code == 200, ok.text
        d = ok.json()
        assert d["access_token"] and d["id_token"] and d["refresh_token"] and d["user"]["username"] == NEW_USER and d["user"]["phone_number_verified"] is False
        info = client.get("/api/sso/userinfo", headers=_hdr(d["access_token"])).json()
        assert info["username"] == NEW_USER
    finally:
        db.sso_clients.delete_one({"client_id": cid})
        db.sso_sessions.delete_many({"client_id": cid})
        db.sso_consents.delete_many({"client_id": cid})
        db.sso_refresh.delete_many({"client_id": cid})
