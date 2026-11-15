"""Consolidación de autenticación — 10 pruebas de aceptación del encargo (in-process, SSO_ENABLED=true solo en este proceso).
Run: cd /app/backend && python3 -m pytest tests/test_auth_consolidation.py -q -p no:cacheprovider"""
import base64
import hashlib
import json
import os
import re
import secrets
import sys
import uuid
from datetime import datetime, timedelta, timezone

os.environ["SSO_ENABLED"] = "true"
sys.path.insert(0, "/app/backend")

import httpx  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from pymongo import MongoClient  # noqa: E402

TAG = uuid.uuid4().hex[:6]
PW = "ClaveSegura123!"
G_NEW = f"qa.google.new.{TAG}@brunoqa.com"      # Google que nunca entró a BRUNO
FORM_EMAIL, FORM_USER = f"qa.form.{TAG}@brunoqa.com", f"qa.form.{TAG}"
LEGACY_EMAIL = f"qa.legacy.{TAG}@brunoqa.com"   # usuario previo a la Etapa 1 (sin @)
PHONE = f"+1555{secrets.randbelow(10**7):07d}"
HIVE_CB = "https://hivemsn.com/auth/callback"
TEST_EMAILS = [G_NEW, FORM_EMAIL, LEGACY_EMAIL]


def _sdb():
    return MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


@pytest.fixture(scope="module")
def client():
    from server import app
    with TestClient(app) as c:
        yield c
    db = _sdb()
    ids = [u["id"] for u in db.users.find({"email": {"$in": TEST_EMAILS}}, {"id": 1})]
    db.users.delete_many({"id": {"$in": ids}})
    db.user_profiles.delete_many({"user_id": {"$in": ids}})
    db.refresh_tokens.delete_many({"user_id": {"$in": ids}})
    db.login_attempts.delete_many({"key": {"$regex": TAG}})
    db.sso_clients.delete_many({"client_id": {"$regex": f"qa{TAG}"}})


@pytest.fixture(scope="module")
def baseline():
    db = _sdb()
    return {"users": db.users.count_documents({}), "cards": db.cards.count_documents({}),
            "users_hash": hashlib.sha256(json.dumps(sorted(u["id"] for u in db.users.find({}, {"id": 1})), default=str).encode()).hexdigest(),
            "cards_hash": hashlib.sha256(json.dumps(sorted((c["id"], c.get("user_id")) for c in db.cards.find({}, {"id": 1, "user_id": 1})), default=str).encode()).hexdigest()}


def _hdr(tok):
    return {"Authorization": f"Bearer {tok}"}


class _FakeResp:
    def __init__(self, status, data):
        self.status_code, self._d = status, data

    def json(self):
        return self._d


def _fake_google(monkeypatch, status=200, **profile):
    """Simula al intermediario de Emergent (session-data) sin tocar la red: misma forma de respuesta que el servicio real."""
    class FakeClient:
        def __init__(self, *a, **k): ...
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def get(self, url, headers=None, timeout=None):
            assert url.endswith("/auth/v1/env/oauth/session-data") and headers.get("X-Session-ID")
            return _FakeResp(status, {"id": "g-" + TAG, "email": profile.get("email"), "name": profile.get("name", "Google QA"), "picture": "https://example.com/p.png", "session_token": "emergent_" + TAG})
    monkeypatch.setattr(httpx, "AsyncClient", FakeClient)


# ───────────────────────────────── 1. Registro NUEVO con Google → sin 403, elige su @ y entra
def test_01_google_new_user_registers_and_chooses_username(client, monkeypatch, baseline):
    _fake_google(monkeypatch, email=G_NEW, name="Google Nuevo QA")
    r = client.post("/api/auth/google", json={"session_id": "sess_" + TAG, "platform": "native"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["access_token"] and body["refresh_token"] and body["user"]["email"] == G_NEW
    assert not body["user"].get("username"), "un Google nuevo entra sin @ y debe elegirlo dentro del flujo"
    tok = body["access_token"]
    me = client.get("/api/auth/me", headers=_hdr(tok))
    assert me.status_code == 200 and me.json()["id"] == body["user"]["id"]
    # sugerencias + claim dentro del mismo flujo
    sug = client.get("/api/auth/username/suggest", params={"name": "Google Nuevo QA"}).json()["suggestions"]
    assert sug and all(re.fullmatch(r"[a-z][a-z0-9_.]{2,19}", s) for s in sug)
    chosen = f"google.qa.{TAG}"
    c = client.post("/api/auth/username/claim", json={"username": chosen}, headers=_hdr(tok))
    assert c.status_code == 200 and c.json()["username"] == chosen, c.text
    assert client.get("/api/auth/me", headers=_hdr(tok)).json()["username"] == chosen
    # el @ no se puede volver a cambiar y el error llega estructurado (campo + mensaje)
    again = client.post("/api/auth/username/claim", json={"username": "otro.qa"}, headers=_hdr(tok))
    assert again.status_code == 409 and again.json()["detail"]["error"] == "username_already_set" and again.json()["detail"]["field"] == "username"


def test_01b_google_errors_are_401_json_never_403(client, monkeypatch):
    _fake_google(monkeypatch, status=404, email=None)
    r = client.post("/api/auth/google", json={"session_id": "bad_" + TAG, "platform": "web"})
    assert r.status_code == 401 and "Google" in r.json()["detail"]
    r = client.post("/api/auth/native-handoff", json={"nonce": "a" * 64, "session_id": "bad_" + TAG})
    assert r.status_code == 401
    r = client.post("/api/auth/native-handoff", json={"nonce": "zz", "session_id": "x"})
    assert r.status_code == 400


# ───────────────────────────────── 2. Registro NUEVO con el formulario: entra; errores claros por campo
def test_02_form_register_and_field_errors(client):
    bad = client.post("/api/auth/register", json={"email": "sin-arroba", "password": PW, "name": "QA", "username": FORM_USER, "platform": "web"})
    assert bad.status_code == 422 and bad.json()["detail"][0]["loc"][-1] == "email"
    bad = client.post("/api/auth/register", json={"email": FORM_EMAIL, "password": PW, "name": "QA Form", "username": "9mal", "platform": "web"})
    assert bad.status_code == 400 and bad.json()["detail"]["field"] == "username" and bad.json()["detail"]["error"] == "username_invalid"
    bad = client.post("/api/auth/register", json={"email": FORM_EMAIL, "password": PW, "name": "QA Form", "username": "bruno", "platform": "web"})
    assert bad.status_code == 409 and bad.json()["detail"]["error"] == "username_reserved" and bad.json()["detail"].get("suggestions")
    r = client.post("/api/auth/register", json={"email": FORM_EMAIL, "password": PW, "name": "QA Form", "username": FORM_USER, "platform": "web"})
    assert r.status_code == 201, r.text
    assert r.json()["user"]["username"] == FORM_USER and r.json()["access_token"]
    assert "bruno_session" in r.cookies and "bruno_refresh" in r.cookies, "web: la sesión queda en cookies httpOnly"
    me = client.get("/api/auth/me", headers=_hdr(r.json()["access_token"]))
    assert me.status_code == 200 and me.json()["username"] == FORM_USER
    # duplicados → estructurados, con campo exacto y sugerencias
    dup = client.post("/api/auth/register", json={"email": FORM_EMAIL.upper(), "password": PW, "name": "QA Form", "username": f"otro.{TAG}", "platform": "web"})
    assert dup.status_code == 400 and dup.json()["detail"]["field"] == "email" and dup.json()["detail"]["error"] == "email_taken"
    dup = client.post("/api/auth/register", json={"email": f"otro.{TAG}@brunoqa.com", "password": PW, "name": "QA Form", "username": FORM_USER.upper(), "platform": "web"})
    assert dup.status_code == 409 and dup.json()["detail"]["error"] == "username_taken" and dup.json()["detail"]["field"] == "username" and dup.json()["detail"]["suggestions"]


# ───────────────────────────────── 3. Login de usuario existente con @ + contraseña
def test_03_login_with_username(client):
    r = client.post("/api/auth/login", json={"identifier": f"@{FORM_USER}", "password": PW, "platform": "native"})
    assert r.status_code == 200 and r.json()["user"]["username"] == FORM_USER and r.json()["refresh_token"]
    # el correo ya NO sirve para iniciar sesión en una cuenta con @ (queda para recuperación)
    r = client.post("/api/auth/login", json={"identifier": FORM_EMAIL, "password": PW, "platform": "native"})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "use_username" and "access_token" not in r.json(), "se le explica y se le lleva a su @, sin sesión"
    assert client.post("/api/auth/login", json={"identifier": FORM_EMAIL, "password": "mala", "platform": "native"}).status_code == 401, "contraseña mal → genérico"


# ───────────────────────────────── 4. Login de usuario existente con teléfono + contraseña
def test_04_login_with_verified_phone(client):
    db = _sdb()
    uid = db.users.find_one({"email": FORM_EMAIL}, {"id": 1})["id"]
    db.users.update_one({"id": uid}, {"$set": {"phone": PHONE, "phone_verified": False}})
    r = client.post("/api/auth/login", json={"identifier": PHONE, "password": PW, "platform": "native"})
    assert r.status_code == 401, "un teléfono SIN verificar no sirve para entrar"
    db.users.update_one({"id": uid}, {"$set": {"phone_verified": True}})
    r = client.post("/api/auth/login", json={"identifier": PHONE, "password": PW, "platform": "native"})
    assert r.status_code == 200 and r.json()["user"]["id"] == uid
    r = client.post("/api/auth/login", json={"identifier": PHONE.replace("+", "").replace("1", "1 ", 1), "password": PW, "platform": "native"})
    assert r.status_code == 200, "el teléfono se normaliza (espacios/+)"


# ───────────────────────────────── 5. Google de usuario EXISTENTE: entra sin duplicar la cuenta
def test_05_google_existing_user_no_duplicate(client, monkeypatch):
    db = _sdb()
    before = db.users.count_documents({"email": {"$regex": f"^{re.escape(FORM_EMAIL)}$", "$options": "i"}})
    assert before == 1
    _fake_google(monkeypatch, email=FORM_EMAIL.upper(), name="QA Form (Google)")
    r = client.post("/api/auth/google", json={"session_id": "sess2_" + TAG, "platform": "web"})
    assert r.status_code == 200 and r.json()["user"]["username"] == FORM_USER
    assert db.users.count_documents({"email": {"$regex": f"^{re.escape(FORM_EMAIL)}$", "$options": "i"}}) == 1
    assert db.users.count_documents({"email": FORM_EMAIL.upper()}) == 0, "nunca se crea una variante por mayúsculas"


# ───────────────────────────────── 6. Migración: usuario previo a la Etapa 1 elige su @ y entra
def test_06_legacy_user_migration(client):
    from utils.security import get_password_hash
    db = _sdb()
    uid = str(uuid.uuid4())
    db.users.insert_one({"id": uid, "email": LEGACY_EMAIL, "name": "Legacy QA", "hashed_password": get_password_hash(PW), "role": "personal",
                         "is_active": True, "created_at": "2025-01-01T00:00:00+00:00", "plan": "free"})
    r = client.post("/api/auth/login", json={"identifier": LEGACY_EMAIL, "password": PW, "platform": "native"})
    assert r.status_code == 200 and not r.json()["user"].get("username"), "antes de migrar entra con correo y debe elegir su @"
    tok = r.json()["access_token"]
    taken = client.post("/api/auth/username/claim", json={"username": FORM_USER}, headers=_hdr(tok))
    assert taken.status_code == 409 and taken.json()["detail"]["error"] == "username_taken" and taken.json()["detail"]["suggestions"]
    chosen = f"legacy.qa.{TAG}"
    ok = client.post("/api/auth/username/claim", json={"username": chosen}, headers=_hdr(tok))
    assert ok.status_code == 200 and ok.json()["user"]["username"] == chosen
    assert client.post("/api/auth/login", json={"identifier": chosen, "password": PW, "platform": "native"}).status_code == 200
    r_email = client.post("/api/auth/login", json={"identifier": LEGACY_EMAIL, "password": PW, "platform": "native"})
    assert r_email.status_code == 403 and r_email.json()["detail"]["code"] == "use_username", "con @ el correo ya no entra: se le indica su @"
    # el usuario y sus datos siguen intactos (misma id, mismo correo)
    u = db.users.find_one({"id": uid}, {"_id": 0, "email": 1, "username": 1, "email_login_disabled": 1})
    assert u == {"email": LEGACY_EMAIL, "username": chosen, "email_login_disabled": True}


# ───────────────────────────────── 7. Bloqueo progresivo 1 → 5 → 15 → 60
def test_07_progressive_lockout(client):
    from utils.security import LOCK_SCHEDULE_MINUTES
    assert LOCK_SCHEDULE_MINUTES == (1, 5, 15, 60)
    ident = f"lock.{TAG}"
    for _ in range(5):
        r = client.post("/api/auth/login", json={"identifier": ident, "password": "mal", "platform": "native"})
        assert r.status_code == 401 and r.json()["detail"] == "Usuario o contraseña incorrectos"
    r = client.post("/api/auth/login", json={"identifier": ident, "password": "mal", "platform": "native"})
    assert r.status_code == 429 and "1 min" in r.json()["detail"] and int(r.headers["Retry-After"]) <= 61
    db = _sdb()
    key = f"login:id:{ident}"
    doc = db.login_attempts.find_one({"key": key})
    assert doc["lock_level"] == 1
    # escalera completa sin esperar: se simula el paso del tiempo y 5 fallos más por escalón
    for level, minutes in ((1, 5), (2, 15), (3, 60), (4, 60)):
        db.login_attempts.update_one({"key": key}, {"$set": {"locked_until": (datetime.now(timezone.utc) - timedelta(seconds=1)).isoformat(), "count": 4, "lock_level": level}})
        db.login_attempts.delete_many({"key": {"$regex": "^login:ip:"}})
        r = client.post("/api/auth/login", json={"identifier": ident, "password": "mal", "platform": "native"})
        assert r.status_code == 401
        r = client.post("/api/auth/login", json={"identifier": ident, "password": "mal", "platform": "native"})
        assert r.status_code == 429 and f"{minutes} min" in r.json()["detail"], (level, r.json())
    db.login_attempts.delete_many({"key": {"$regex": "^login:ip:"}})


# ───────────────────────────────── 8. REGRESIÓN HIVE: SSO «Entrar con BRUNO» (discovery, authorize, token, userinfo)
def test_08_hive_sso_contract(client):
    disc = client.get("/api/sso/.well-known/openid-configuration")
    assert disc.status_code == 200
    d = disc.json()
    for k in ("issuer", "authorization_endpoint", "token_endpoint", "userinfo_endpoint", "jwks_uri", "credentials_endpoint"):
        assert d.get(k), k
    assert client.get("/api/sso/.well-known/jwks.json").json()["keys"]
    db = _sdb()
    hive = db.sso_clients.find_one({"redirect_uris": HIVE_CB}, {"_id": 0})
    assert hive, "cliente OIDC de HIVE registrado con https://hivemsn.com/auth/callback"
    # authorize (prepare → approve, HIVE es first-party: sin pantalla de consentimiento) → code → token → userinfo, con PKCE
    login = client.post("/api/auth/login", json={"identifier": FORM_USER, "password": PW, "platform": "native"}).json()
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    params = {"client_id": hive["client_id"], "redirect_uri": HIVE_CB, "state": "st" + TAG, "code_challenge": challenge, "code_challenge_method": "S256", "scope": "openid profile email", "nonce": "n" + TAG}
    r = client.get("/api/sso/authorize", params={**params, "response_type": "code"}, follow_redirects=False)
    assert r.status_code == 302 and "/sso/authorize?client_id=hive" in r.headers["location"], "la URL OIDC pública sigue llevando a la pantalla BRUNO"
    prep = client.get("/api/sso/authorize/prepare", params=params, headers=_hdr(login["access_token"]))
    assert prep.status_code == 200, prep.text
    p = prep.json()
    assert p["client"]["first_party"] is True and p["auto_approve"] is True
    redirect = p.get("redirect")
    if not redirect:
        a = client.post("/api/sso/authorize/approve", json={"rid": p["rid"], "csrf": p["csrf"], "approved": True}, headers=_hdr(login["access_token"]))
        assert a.status_code == 200, a.text
        redirect = a.json()["redirect"]
    assert redirect.startswith(HIVE_CB) and "code=" in redirect and f"state=st{TAG}" in redirect, redirect
    code = re.search(r"code=([^&]+)", redirect).group(1)
    tok = client.post("/api/sso/token", data={"grant_type": "authorization_code", "code": code, "redirect_uri": HIVE_CB, "client_id": hive["client_id"], "code_verifier": verifier})
    assert tok.status_code == 200, tok.text
    t = tok.json()
    assert t["access_token"] and t["id_token"] and t["token_type"].lower() == "bearer"
    ui = client.get("/api/sso/userinfo", headers=_hdr(t["access_token"]))
    assert ui.status_code == 200 and ui.json()["sub"] == login["user"]["id"] and ui.json().get("username") == FORM_USER
    # redirect_uri no registrada → rechazo
    bad = client.get("/api/sso/authorize/prepare", params={**params, "redirect_uri": "https://evil.example/cb"}, headers=_hdr(login["access_token"]))
    assert bad.status_code == 400


# ───────────────────────────────── 9. REGRESIÓN DEAL: cliente OIDC confidencial + validación de credenciales
def test_09_deal_credentials_contract(client, monkeypatch):
    db = _sdb()
    deal = db.sso_clients.find_one({"client_id": {"$regex": "deal", "$options": "i"}}, {"_id": 0})
    assert deal and deal.get("confidential"), "cliente OIDC de DEAL (confidencial) registrado"
    # cliente confidencial propio de prueba (mismo contrato que DEAL: secreto en SSO_<ID>_CLIENT_SECRET) sin exponer el secreto real
    cid, secret = f"qa{TAG}", secrets.token_urlsafe(24)
    db.sso_clients.insert_one({"client_id": cid, "name": "QA Deal", "confidential": True, "credentials_grant": True, "first_party": True,
                               "redirect_uris": ["https://qa.example/cb"], "scopes": ["openid", "profile", "email", "phone"], "active": True, "created_at": datetime.now(timezone.utc).isoformat()})
    monkeypatch.setenv(f"SSO_{cid.upper()}_CLIENT_SECRET", secret)
    r = client.post("/api/sso/credentials", data={"client_id": cid, "client_secret": secret, "identifier": FORM_USER, "password": PW})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["access_token"] and body.get("id_token") and body["user"]["username"] == FORM_USER and body["user"]["sub"]
    r = client.post("/api/sso/credentials", data={"client_id": cid, "client_secret": secret, "identifier": FORM_USER, "password": "mal"})
    assert r.status_code == 400 and r.json()["detail"]["error"] == "invalid_grant", "contrato OAuth: credenciales malas → 400 invalid_grant genérico"
    r = client.post("/api/sso/credentials", data={"client_id": cid, "client_secret": "otro", "identifier": FORM_USER, "password": PW})
    assert r.status_code in (401, 403)
    r = client.post("/api/sso/credentials", data={"client_id": deal["client_id"], "client_secret": "incorrecto", "identifier": FORM_USER, "password": PW})
    assert r.status_code in (400, 401) and r.json()["detail"]["error"] == "invalid_client", "DEAL registrado: sin su secreto (o inactivo en Preview) no entrega tokens"


# ───────────────────────────────── 10. Integridad: nada existente se pierde ni se altera
def test_10_data_integrity(client, baseline):
    db = _sdb()
    created = {u["id"] for u in db.users.find({"email": {"$in": TEST_EMAILS}}, {"id": 1})}
    assert len(created) == 3
    others = sorted(u["id"] for u in db.users.find({"id": {"$nin": list(created)}}, {"id": 1}))
    assert hashlib.sha256(json.dumps(others, default=str).encode()).hexdigest() == baseline["users_hash"]
    assert db.users.count_documents({}) == baseline["users"] + 3
    assert db.cards.count_documents({}) == baseline["cards"]
    assert hashlib.sha256(json.dumps(sorted((c["id"], c.get("user_id")) for c in db.cards.find({}, {"id": 1, "user_id": 1})), default=str).encode()).hexdigest() == baseline["cards_hash"]
    # rutas de auth paralelas eliminadas: una sola puerta
    for path in ("/api/mobile/auth/refresh", "/api/mobile/biometric/challenge", "/api/auth/session/restore"):
        assert client.post(path, json={}).status_code == 404, path
