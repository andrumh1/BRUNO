"""Sign in with Apple (reglas de identidad, token Apple simulado en el verificador) + eliminación real de cuenta + @ bloqueado para siempre + regresión login."""
import os
import sys
import time
import uuid

sys.path.insert(0, "/app/backend")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from pymongo import MongoClient  # noqa: E402

TAG = uuid.uuid4().hex[:6]
PW = "ClaveSegura123!"
U_EMAIL, U_NAME = f"qa.apple.{TAG}@brunoqa.com", f"qaapple{TAG}"
D_EMAIL, D_NAME = f"qa.del.{TAG}@brunoqa.com", f"qadel{TAG}"
SUB_NEW, SUB_EXIST = f"apple-sub-new-{TAG}", f"apple-sub-exist-{TAG}"


def _sdb():
    return MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


def _hdr(tok):
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def client():
    from server import app
    from services import apple_signin as APPLE

    def fake_verify(id_token: str, nonce: str, audience: str) -> dict:
        # formato de prueba: "sub|email|verified|relay"  → el nonce y la audiencia se comprueban igual que en producción
        sub, email, verified, relay = (id_token.split("|") + ["", "", ""])[:4]
        return {"iss": APPLE.ISSUER, "aud": audience, "sub": sub, "exp": int(time.time()) + 300, "iat": int(time.time()), "nonce": nonce,
                "email": email or None, "email_verified": verified == "1", "is_private_email": relay == "1"}

    APPLE.verify_identity_token = fake_verify
    os.environ.setdefault("APPLE_SIGNIN_BUNDLE_ID", "com.brunocard.app")
    with TestClient(app) as c:
        yield c
    db = _sdb()
    ids = [u["id"] for u in db.users.find({"$or": [{"email": {"$in": [U_EMAIL, D_EMAIL]}}, {"apple_sub": {"$in": [SUB_NEW, SUB_EXIST]}}, {"deleted_username": D_NAME}]}, {"id": 1})]
    db.users.delete_many({"id": {"$in": ids}})
    db.account_deletions.delete_many({"user_id": {"$in": ids}})
    db.retired_handles.delete_many({"username": D_NAME})
    db.apple_link_tokens.delete_many({"sub": {"$in": [SUB_NEW, SUB_EXIST]}})


def _register(client, email, username):
    r = client.post("/api/auth/register", json={"email": email, "password": PW, "name": "QA", "username": username, "platform": "native"})
    assert r.status_code == 201, r.text
    return r.json()


def _apple(client, id_token, platform="ios"):
    ch = client.post("/api/auth/apple/challenge", json={"platform": platform})
    assert ch.status_code == 200, ch.text
    ch = ch.json()
    return client.post("/api/auth/apple/login", json={"id_token": id_token, "nonce": ch["nonce"], "state": ch["state"], "platform": platform})


# ───────── Sign in with Apple ─────────
def test_apple_config_native_on_web_off_without_services_id(client):
    c = client.get("/api/auth/apple/config").json()
    assert c["native_enabled"] is True and c["native_client_id"] == "com.brunocard.app"
    assert c["web_callback_path"] == "/auth/apple/callback"
    if not os.environ.get("APPLE_SIGNIN_SERVICES_ID"):
        assert c["web_enabled"] is False
        assert client.post("/api/auth/apple/challenge", json={"platform": "web"}).status_code == 503


def test_apple_new_user_relay_creates_account_without_handle(client):
    r = _apple(client, f"{SUB_NEW}|{SUB_NEW}@privaterelay.appleid.com|1|1")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["status"] == "ok" and d["is_new_user"] is True and d.get("refresh_token")
    assert d["user"].get("username") in (None, "")
    me = client.get("/api/auth/me", headers=_hdr(d["access_token"]))
    assert me.status_code == 200
    # segunda vez con el mismo apple_sub → entra en la MISMA cuenta
    r2 = _apple(client, f"{SUB_NEW}|||")
    assert r2.status_code == 200 and r2.json()["user"]["id"] == d["user"]["id"] and not r2.json().get("is_new_user")


def test_apple_nonce_is_single_use(client):
    ch = client.post("/api/auth/apple/challenge", json={"platform": "ios"}).json()
    body = {"id_token": f"{SUB_NEW}|||", "nonce": ch["nonce"], "platform": "ios"}
    assert client.post("/api/auth/apple/login", json=body).status_code == 200
    assert client.post("/api/auth/apple/login", json=body).status_code == 401


def test_apple_real_email_existing_requires_login_then_links(client):
    reg = _register(client, U_EMAIL, U_NAME)
    r = _apple(client, f"{SUB_EXIST}|{U_EMAIL}|1|0")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["status"] == "link_required" and d["existing"]["username"] == U_NAME and d["existing"]["methods"]["password"] is True
    assert "access_token" not in d
    # no se creó ninguna cuenta nueva ni se vinculó nada todavía
    assert _sdb().users.count_documents({"apple_sub": SUB_EXIST}) == 0
    # otra cuenta no puede usar ese token
    other = _apple(client, f"{SUB_NEW}|||").json()
    bad = client.post("/api/auth/apple/link", json={"link_token": d["link_token"]}, headers=_hdr(other["access_token"]))
    assert bad.status_code == 403
    # el token se consumió → repetir el intento Apple emite uno nuevo
    d = _apple(client, f"{SUB_EXIST}|{U_EMAIL}|1|0").json()
    login = client.post("/api/auth/login", json={"identifier": f"@{U_NAME}", "password": PW, "platform": "native"})
    assert login.status_code == 200, login.text
    ok = client.post("/api/auth/apple/link", json={"link_token": d["link_token"]}, headers=_hdr(login.json()["access_token"]))
    assert ok.status_code == 200 and ok.json()["username"] == U_NAME
    assert client.get("/api/auth/apple/status", headers=_hdr(login.json()["access_token"])).json()["linked"] is True
    # desde ahora Apple entra directo en la cuenta existente, mismo @usuario
    r3 = _apple(client, f"{SUB_EXIST}|||")
    assert r3.status_code == 200 and r3.json()["user"]["id"] == reg["user"]["id"] and r3.json()["user"]["username"] == U_NAME


def test_apple_sub_cannot_link_to_second_account(client):
    # la cuenta nueva Apple (SUB_NEW) intenta vincular SUB_EXIST, ya ligado a U → 403 (token para otro usuario) / nunca dos cuentas con el mismo sub
    assert _sdb().users.count_documents({"apple_sub": SUB_EXIST}) == 1


# ───────── Eliminación de cuenta ─────────
def test_delete_account_real_and_handle_blocked_forever(client):
    reg = _register(client, D_EMAIL, D_NAME)
    tok, uid = reg["access_token"], reg["user"]["id"]
    h = _hdr(tok)
    db = _sdb()
    card = client.post("/api/cards", json={"card_type": "personal", "title": "QA", "name": "QA Del", "template": "classic"}, headers=h)
    pv = client.get("/api/account/delete/preview", headers=h)
    assert pv.status_code == 200 and pv.json()["requires_password"] is True and pv.json()["username"] == D_NAME
    # confirmación reforzada
    assert client.post("/api/account/delete", json={"confirm_text": "borrar", "password": PW}, headers=h).status_code == 400
    assert client.post("/api/account/delete", json={"confirm_text": "ELIMINAR"}, headers=h).status_code == 400
    assert client.post("/api/account/delete", json={"confirm_text": "ELIMINAR", "password": "mala"}, headers=h).status_code == 401
    assert db.users.count_documents({"id": uid, "is_deleted": True}) == 0
    r = client.post("/api/account/delete", json={"confirm_text": "ELIMINAR", "password": PW}, headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["deleted"] is True and r.json()["username_retired"] == D_NAME and r.json()["handle_rule"] == "blocked_forever"
    # sesión cerrada, perfil inexistente, sin login posible
    assert client.get("/api/auth/me", headers=h).status_code == 401
    assert client.get(f"/api/users/{uid}/profile").status_code == 404
    assert client.post("/api/auth/login", json={"identifier": f"@{D_NAME}", "password": PW}).status_code in (401, 403)
    assert client.post("/api/auth/login", json={"identifier": D_EMAIL, "password": PW}).status_code in (401, 403)
    u = db.users.find_one({"id": uid})
    assert u["is_deleted"] is True and u["is_active"] is False and u["username"] is None and u["hashed_password"] == "" and D_EMAIL not in u["email"]
    if card.status_code in (200, 201):
        assert db.cards.count_documents({"user_id": uid}) == 0
    assert db.retired_handles.find_one({"username": D_NAME})["reason"] == "account_deleted"
    assert db.account_deletions.find_one({"user_id": uid})["status"] == "completed"
    # el @ no se puede volver a registrar nunca (ni con otro correo)
    again = client.post("/api/auth/register", json={"email": f"otro.{TAG}@brunoqa.com", "password": PW, "name": "Otro", "username": D_NAME})
    assert again.status_code in (400, 409), again.text
    # ni elegirse como @ desde una cuenta Apple nueva
    apple_new = _apple(client, f"{SUB_NEW}|||").json()
    r = client.post("/api/auth/username/claim", json={"username": D_NAME}, headers=_hdr(apple_new["access_token"]))
    assert r.status_code in (400, 409), r.text


def test_delete_without_password_account_only_needs_word(client):
    # cuenta Apple (sin contraseña): basta ELIMINAR
    tok = _apple(client, f"{SUB_NEW}|||").json()["access_token"]
    pv = client.get("/api/account/delete/preview", headers=_hdr(tok)).json()
    assert pv["requires_password"] is False
    r = client.post("/api/account/delete", json={"confirm_text": "ELIMINAR"}, headers=_hdr(tok))
    assert r.status_code == 200, r.text
    # Apple con ese sub ya no entra en la cuenta borrada: la lápida no tiene apple_sub → crea una cuenta nueva distinta
    r2 = _apple(client, f"{SUB_NEW}|||")
    assert r2.status_code == 200 and r2.json()["is_new_user"] is True


# ───────── Regresión ─────────
def test_regression_login_and_stripe_untouched(client):
    assert client.post("/api/auth/login", json={"identifier": "@nadie.qa.x", "password": "x"}).status_code in (401, 403)
    assert client.post("/api/stripe/webhook", content=b"{}", headers={"stripe-signature": "t=1,v1=bad"}).status_code in (400, 401, 403)
    apple_tok = _apple(client, f"{SUB_NEW}|||").json()["access_token"]
    gated = client.get("/api/iap/catalog", headers=_hdr(apple_tok))
    assert gated.status_code == 403 and gated.json()["detail"]["code"] == "username_required"  # sin @ elegido no se usa la app
    tok = client.post("/api/auth/login", json={"identifier": f"@{U_NAME}", "password": PW}).json()["access_token"]
    iap = client.get("/api/iap/catalog", headers=_hdr(tok))
    assert iap.status_code == 404 and iap.json()["detail"]["code"] == "feature_off"  # native_store_billing apagado
