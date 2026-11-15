"""Identidad @ obligatoria · sesiones ligadas al dispositivo · DEAL como cliente OIDC real — pruebas 1-9 del encargo (in-process).
Run: cd /app/backend && python3 -m pytest tests/test_identity_sessions_deal.py -q -p no:cacheprovider"""
import base64
import hashlib
import os
import secrets
import sys
import uuid
from datetime import datetime, timezone

os.environ["SSO_ENABLED"] = "true"
DEAL_SECRET = secrets.token_urlsafe(32)
os.environ["SSO_DEAL_CLIENT_SECRET"] = DEAL_SECRET  # solo en este proceso: el valor real lo guarda el dueño por la vía segura
DEAL_CB_PREVIEW = "https://deal-app-preview.preview.emergentagent.com/api/auth/bruno/callback"
os.environ["SSO_DEAL_REDIRECT_URIS"] = DEAL_CB_PREVIEW  # slot Test del secreto (lo guarda el dueño); aquí se fija en proceso para la prueba 8
sys.path.insert(0, "/app/backend")

import httpx  # noqa: E402
import pytest  # noqa: E402
import requests  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from pymongo import MongoClient  # noqa: E402

TAG = uuid.uuid4().hex[:6]
PW = "ClaveSegura123!"
LEGACY_EMAIL = f"qa.legacy2.{TAG}@brunoqa.com"
FORM_EMAIL, FORM_USER = f"qa.form2.{TAG}@brunoqa.com", f"qa.form2.{TAG}"
PHONE_EMAIL, PHONE_USER = f"qa.phone2.{TAG}@brunoqa.com", f"qa.phone2.{TAG}"
G_EMAIL = f"qa.google2.{TAG}@brunoqa.com"
PHONE = f"+1555{secrets.randbelow(10**7):07d}"
TEST_EMAILS = [LEGACY_EMAIL, FORM_EMAIL, PHONE_EMAIL, G_EMAIL]
UA_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
UA_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36"
DEAL_CB = "https://dealcrm.pro/api/auth/bruno/callback"  # Live (plantilla); la de Preview llega por SSO_DEAL_REDIRECT_URIS
LIVE = next(l.split("=", 1)[1].strip().strip('"') for l in open("/app/frontend/.env") if l.startswith("REACT_APP_BACKEND_URL="))  # Preview real por HTTPS (cookies Secure)


def _browser(ua):
    s = requests.Session()
    s.headers["User-Agent"] = ua
    return s


def _sdb():
    return MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


def _hdr(tok):
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def client():
    from server import app
    with TestClient(app) as c:
        yield c
    db = _sdb()
    ids = [u["id"] for u in db.users.find({"email": {"$in": TEST_EMAILS}}, {"id": 1})]
    for col, key in (("users", "id"), ("user_profiles", "user_id"), ("refresh_tokens", "user_id"), ("sso_sessions", "user_id"), ("sso_consents", "user_id"), ("known_devices", "user_id"), ("login_audit", "user_id")):
        db[col].delete_many({key: {"$in": ids}})
    db.login_attempts.delete_many({"key": {"$regex": TAG}})


class _FakeResp:
    def __init__(self, status, data):
        self.status_code, self._d = status, data

    def json(self):
        return self._d


def _fake_google(monkeypatch, email):
    class FakeClient:
        def __init__(self, *a, **k): ...
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def get(self, url, headers=None, timeout=None):
            return _FakeResp(200, {"id": "g-" + TAG, "email": email, "name": "Google QA Dos", "picture": "", "session_token": "emergent_" + TAG})
    monkeypatch.setattr(httpx, "AsyncClient", FakeClient)


# ───────────────────────────── 1. Cuenta sin @ (solo correo): forzada a elegir @ con sugerencias; nada usable antes; luego entra con su @
def test_01_legacy_email_only_account_must_choose_username(client):
    from utils.security import get_password_hash
    db = _sdb()
    uid = str(uuid.uuid4())
    db.users.insert_one({"id": uid, "email": LEGACY_EMAIL, "name": "", "hashed_password": get_password_hash(PW), "role": "personal", "is_active": True,
                         "created_at": "2025-01-01T00:00:00+00:00", "plan": "free"})
    r = client.post("/api/auth/login", json={"identifier": LEGACY_EMAIL, "password": PW, "platform": "native"})
    assert r.status_code == 200 and not r.json()["user"].get("username"), "transición: la cuenta antigua entra SOLO para elegir su @"
    tok = r.json()["access_token"]
    # el servidor bloquea toda la app hasta elegir el @ (no depende del frontend)
    for path in ("/api/cards", "/api/notifications", "/api/earnings/summary"):
        rr = client.get(path, headers=_hdr(tok))
        assert rr.status_code == 403 and rr.json()["detail"]["code"] == "username_required", (path, rr.status_code, rr.text[:120])
    rr = client.post("/api/posts/x/like", json={"liked": True}, headers=_hdr(tok))
    assert rr.status_code == 403 and rr.json()["detail"]["code"] == "username_required"
    assert client.get("/api/auth/me", headers=_hdr(tok)).status_code == 200, "verse a sí mismo sí (lo necesita la pantalla de @)"
    sug = client.get("/api/auth/username/suggest", params={"name": LEGACY_EMAIL.split("@")[0]}).json()["suggestions"]
    assert len(sug) >= 1 and all(client.get("/api/auth/username/check", params={"u": s}).json()["available"] for s in sug), "sugerencias disponibles"
    chosen = sug[0]
    ok = client.post("/api/auth/username/claim", json={"username": chosen}, headers=_hdr(tok))
    assert ok.status_code == 200 and ok.json()["user"]["username"] == chosen
    assert client.get("/api/cards", headers=_hdr(tok)).status_code == 200, "con @ la app se desbloquea con el mismo token"
    again = client.post("/api/auth/username/claim", json={"username": "otro.nombre"}, headers=_hdr(tok))
    assert again.status_code == 409 and again.json()["detail"]["error"] == "username_already_set", "el @ se elige una sola vez"
    assert client.post("/api/auth/login", json={"identifier": chosen, "password": PW, "platform": "native"}).status_code == 200, "ahora su login es el @"


# ───────────────────────────── 2. Registro nuevo: ninguna cuenta queda usable sin @
def test_02_register_requires_username(client):
    r = client.post("/api/auth/register", json={"email": FORM_EMAIL, "password": PW, "name": "QA Form Dos", "platform": "native"})
    assert r.status_code == 400 and r.json()["detail"]["field"] == "username"
    assert not _sdb().users.find_one({"email": FORM_EMAIL}), "sin @ no se crea nada"
    r = client.post("/api/auth/register", json={"email": FORM_EMAIL, "password": PW, "name": "QA Form Dos", "username": FORM_USER, "platform": "native"})
    assert r.status_code == 201 and r.json()["user"]["username"] == FORM_USER
    assert client.get("/api/cards", headers=_hdr(r.json()["access_token"])).status_code == 200


# ───────────────────────────── 3. Login con @ / teléfono verificado / Google (sin 403)
def test_03_login_username_phone_google(client, monkeypatch):
    from utils.security import get_password_hash
    assert client.post("/api/auth/login", json={"identifier": f"@{FORM_USER}", "password": PW, "platform": "native"}).status_code == 200
    db = _sdb()
    db.users.insert_one({"id": str(uuid.uuid4()), "email": PHONE_EMAIL, "name": "QA Phone Dos", "username": PHONE_USER, "username_set_at": datetime.now(timezone.utc).isoformat(),
                         "email_login_disabled": True, "hashed_password": get_password_hash(PW), "phone": PHONE, "phone_verified": True, "role": "personal", "is_active": True,
                         "created_at": datetime.now(timezone.utc).isoformat(), "plan": "free"})
    r = client.post("/api/auth/login", json={"identifier": PHONE, "password": PW, "platform": "native"})
    assert r.status_code == 200 and r.json()["user"]["username"] == PHONE_USER
    _fake_google(monkeypatch, G_EMAIL)
    g = client.post("/api/auth/google", json={"session_id": "sess_" + TAG, "platform": "native"})
    assert g.status_code == 200 and g.json()["access_token"], g.text
    assert not g.json()["user"].get("username"), "cuenta Google nueva: nace sin @ → la pantalla obligatoria lo pide"
    blocked = client.get("/api/cards", headers=_hdr(g.json()["access_token"]))
    assert blocked.status_code == 403 and blocked.json()["detail"]["code"] == "username_required"
    g2 = client.post("/api/auth/google", json={"session_id": "sess2_" + TAG, "platform": "native"})
    assert g2.status_code == 200 and g2.json()["user"]["id"] == g.json()["user"]["id"], "Google existente: misma cuenta, sin duplicados"


# ───────────────────────────── 4. El correo NO es identidad de login
def test_04_email_is_not_a_login_identity(client):
    r = client.post("/api/auth/login", json={"identifier": FORM_EMAIL, "password": "incorrecta", "platform": "native"})
    assert r.status_code == 401 and r.json()["detail"] == "Usuario o contraseña incorrectos", "contraseña mal: genérico, no revela si el correo existe"
    r = client.post("/api/auth/login", json={"identifier": FORM_EMAIL, "password": PW, "platform": "native"})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "use_username" and r.json()["detail"]["username"] == FORM_USER, r.text
    assert "access_token" not in r.json(), "nunca se emite sesión por correo"
    r = client.post("/api/sso/credentials", data={"client_id": "deal", "client_secret": DEAL_SECRET, "identifier": FORM_EMAIL, "password": PW})
    assert r.status_code == 400 and r.json()["detail"]["error"] == "invalid_grant", "tampoco en las apps OVC"


# ───────────────────────────── 5. Navegador nuevo: siempre credenciales; un refresh copiado a otro dispositivo no sirve
def test_05_new_device_never_inherits_a_session(client):
    fresh = _browser(UA_WINDOWS)
    assert fresh.get(f"{LIVE}/api/auth/me").status_code == 401
    r = fresh.post(f"{LIVE}/api/auth/refresh", json={"platform": "web"})
    assert r.status_code == 401 and r.json()["detail"]["code"] == "no_session"
    # sesión web real en un iPhone (cookies httpOnly)
    iphone = _browser(UA_IPHONE)
    r = iphone.post(f"{LIVE}/api/auth/login", json={"identifier": FORM_USER, "password": PW, "platform": "web"})
    assert r.status_code == 200 and not r.json().get("refresh_token"), "web: el refresh nunca viaja en el cuerpo"
    cookie = iphone.cookies.get("bruno_refresh")
    assert cookie
    # el mismo refresh token copiado a una PC con Windows/Chrome: rechazado y la familia queda revocada
    pc = _browser(UA_WINDOWS)
    pc.cookies.set("bruno_refresh", cookie, path="/api/auth")
    r = pc.post(f"{LIVE}/api/auth/refresh", json={"platform": "web"})
    assert r.status_code == 401 and r.json()["detail"]["code"] == "refresh_device_mismatch", r.text
    r = iphone.post(f"{LIVE}/api/auth/refresh", json={"platform": "web"})
    assert r.status_code == 401 and r.json()["detail"]["code"] == "refresh_revoked", "el dispositivo original también pierde la sesión (posible robo)"
    # un refresh NATIVO usado desde la web tampoco renueva
    r = requests.post(f"{LIVE}/api/auth/login", json={"identifier": FORM_USER, "password": PW, "platform": "native"}, headers={"User-Agent": UA_IPHONE})
    rt = r.json()["refresh_token"]
    r = pc.post(f"{LIVE}/api/auth/refresh", json={"platform": "web", "refresh_token": rt})
    assert r.status_code == 401 and r.json()["detail"]["code"] == "refresh_device_mismatch"
    # un access token viejo sin familia ya no se canjea por una sesión (vía de migración eliminada)
    from utils.security import create_access_token
    legacy = create_access_token({"sub": FORM_EMAIL})
    r = fresh.post(f"{LIVE}/api/auth/refresh", json={"platform": "web"}, headers=_hdr(legacy))
    assert r.status_code == 401 and r.json()["detail"]["code"] == "no_session"


# ───────────────────────────── 6. Cerrar sesión invalida en el servidor; sesiones visibles y «cerrar las demás»
def test_06_logout_revokes_server_side_and_sessions_panel(client):
    a, b = _browser(UA_IPHONE), _browser(UA_WINDOWS)
    ra = a.post(f"{LIVE}/api/auth/login", json={"identifier": FORM_USER, "password": PW, "platform": "web"}).json()
    rb = b.post(f"{LIVE}/api/auth/login", json={"identifier": FORM_USER, "password": PW, "platform": "web"}).json()
    nat = requests.post(f"{LIVE}/api/auth/login", json={"identifier": FORM_USER, "password": PW, "platform": "native"}, headers={"User-Agent": UA_IPHONE}).json()
    sess = a.get(f"{LIVE}/api/auth/sessions", headers=_hdr(ra["access_token"])).json()["sessions"]
    assert len(sess) >= 3 and sum(1 for s in sess if s["current"]) == 1 and any("iPhone" in s["device"] for s in sess) and any("Windows" in s["device"] for s in sess), sess
    # logout del navegador A: su access y su refresh mueren en el servidor
    assert a.post(f"{LIVE}/api/auth/logout", headers=_hdr(ra["access_token"])).status_code == 200
    assert a.get(f"{LIVE}/api/auth/me", headers=_hdr(ra["access_token"])).status_code == 401, "token viejo rechazado tras cerrar sesión"
    assert a.post(f"{LIVE}/api/auth/refresh", json={"platform": "web"}).status_code == 401
    assert b.get(f"{LIVE}/api/auth/me", headers=_hdr(rb["access_token"])).status_code == 200, "las otras sesiones siguen"
    # «cerrar las demás» desde B: la nativa cae, B sigue
    r = b.post(f"{LIVE}/api/auth/sessions/revoke-others", headers=_hdr(rb["access_token"]))
    assert r.status_code == 200 and r.json()["revoked"] >= 1, r.text
    assert requests.post(f"{LIVE}/api/auth/refresh", json={"platform": "native", "refresh_token": nat["refresh_token"]}, headers={"User-Agent": UA_IPHONE}).status_code == 401
    assert requests.get(f"{LIVE}/api/auth/me", headers=_hdr(nat["access_token"])).status_code == 401, "access de la familia revocada muere de inmediato"
    assert b.get(f"{LIVE}/api/auth/me", headers=_hdr(rb["access_token"])).status_code == 200
    # cerrar sesión en todos los dispositivos
    assert b.post(f"{LIVE}/api/auth/logout?all_devices=true", headers=_hdr(rb["access_token"])).status_code == 200
    assert b.post(f"{LIVE}/api/auth/refresh", json={"platform": "web"}).status_code == 401


# ───────────────────────────── 8. DEAL registrado como cliente OIDC: flujo completo con cuenta real de prueba
def test_08_deal_oidc_full_flow(client):
    db = _sdb()
    deal = db.sso_clients.find_one({"client_id": "deal"}, {"_id": 0})
    assert deal and deal["active"] and deal["confidential"], deal
    assert set(deal["redirect_uris"]) == {DEAL_CB_PREVIEW, DEAL_CB}, deal["redirect_uris"]  # exactas: env (Preview) + producción; sin www ni /auth/callback antiguas
    disc = client.get("/api/sso/.well-known/openid-configuration").json()
    assert disc["token_endpoint"].endswith("/api/sso/token") and disc["credentials_endpoint"].endswith("/api/sso/credentials")
    db.users.update_one({"email": FORM_EMAIL}, {"$set": {"email_verified": True}})  # el claim email solo se entrega verificado
    login = client.post("/api/auth/login", json={"identifier": FORM_USER, "password": PW, "platform": "native"}).json()
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    state, nonce = secrets.token_urlsafe(12), secrets.token_urlsafe(12)
    prep = client.get("/api/sso/authorize/prepare", params={"client_id": "deal", "redirect_uri": DEAL_CB_PREVIEW, "state": state, "code_challenge": challenge,
                                                             "scope": "openid profile email phone handle", "nonce": nonce}, headers=_hdr(login["access_token"]))
    assert prep.status_code == 200 and prep.json()["auto_approve"] is True, prep.text
    appr = client.post("/api/sso/authorize/approve", json={"rid": prep.json()["rid"], "csrf": prep.json()["csrf"], "approved": True}, headers=_hdr(login["access_token"]))
    assert appr.status_code == 200 and appr.json()["redirect"].startswith(DEAL_CB_PREVIEW + "?code=")
    code = appr.json()["response"]["code"]
    bad = client.post("/api/sso/token", data={"grant_type": "authorization_code", "client_id": "deal", "code": code, "redirect_uri": DEAL_CB_PREVIEW, "code_verifier": verifier, "client_secret": "equivocado"})
    assert bad.status_code == 401 and bad.json()["detail"]["error"] == "invalid_client", "sin el secreto de DEAL no hay tokens"
    tok = client.post("/api/sso/token", data={"grant_type": "authorization_code", "client_id": "deal", "code": code, "redirect_uri": DEAL_CB_PREVIEW, "code_verifier": verifier, "client_secret": DEAL_SECRET})
    assert tok.status_code == 200, tok.text
    body = tok.json()
    assert body["access_token"] and body["id_token"] and body.get("refresh_token")
    ui = client.get("/api/sso/userinfo", headers=_hdr(body["access_token"]))
    assert ui.status_code == 200 and ui.json()["preferred_username"] == FORM_USER and ui.json()["email"] == FORM_EMAIL
    for bad_uri in ("https://evil.example/cb", "https://www.dealcrm.pro/api/auth/bruno/callback", "https://dealcrm.pro/auth/callback", DEAL_CB + "/"):
        wrong_cb = client.get("/api/sso/authorize/prepare", params={"client_id": "deal", "redirect_uri": bad_uri, "state": state, "code_challenge": challenge}, headers=_hdr(login["access_token"]))
        assert wrong_cb.status_code == 400 and wrong_cb.json()["detail"]["error"] == "invalid_redirect_uri", bad_uri


# ───────────────────────────── 9. Validación real de credenciales para las apps OVC (+ bloqueo progresivo)
def test_09_deal_credentials_validation_and_lockout(client):
    ok = client.post("/api/sso/credentials", data={"client_id": "deal", "client_secret": DEAL_SECRET, "identifier": FORM_USER, "password": PW})
    assert ok.status_code == 200 and ok.json()["user"]["username"] == FORM_USER and ok.json()["id_token"], ok.text
    ok2 = client.post("/api/sso/credentials", data={"client_id": "deal", "client_secret": DEAL_SECRET, "identifier": PHONE, "password": PW})
    assert ok2.status_code == 200 and ok2.json()["user"]["username"] == PHONE_USER, "teléfono verificado + contraseña también vale"
    assert client.post("/api/sso/credentials", data={"client_id": "deal", "client_secret": "malo", "identifier": FORM_USER, "password": PW}).status_code == 401
    for _ in range(5):
        r = client.post("/api/sso/credentials", data={"client_id": "deal", "client_secret": DEAL_SECRET, "identifier": PHONE_USER, "password": "mala"})
        assert r.status_code == 400 and r.json()["detail"]["error"] == "invalid_grant"
    locked = client.post("/api/sso/credentials", data={"client_id": "deal", "client_secret": DEAL_SECRET, "identifier": PHONE_USER, "password": PW})
    assert locked.status_code == 429 and "1 min" in str(locked.json()["detail"]), "5 fallos → bloqueo de 1 minuto aunque la contraseña ahora sea correcta"
    # el IdP de prueba (BRUNO_TEST_IDP) vive en DEAL; del lado de BRUNO solo existen estos endpoints reales. Con SSO apagado, no responden:
    from routers import sso as _sso
    import utils.sso_webhooks as _flags
    orig = _flags.enabled
    _flags.enabled = lambda: False
    _sso.sso_enabled = _flags.enabled
    try:
        off = client.post("/api/sso/credentials", data={"client_id": "deal", "client_secret": DEAL_SECRET, "identifier": FORM_USER, "password": PW})
        assert off.status_code == 404
    finally:
        _flags.enabled = orig
        _sso.sso_enabled = orig
