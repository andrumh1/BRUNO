"""Prueba EN VIVO (brunocard.com) del SSO HIVE: cuenta QA → PKCE real → token con chat:read lee conversaciones; token con wallet lee la billetera.
Ejecutar: cd /app/backend && LIVE_BASE=https://brunocard.com QA_PASS=... python3 tests/live_hive_sso.py
"""
import base64
import hashlib
import json
import os
import secrets
import sys
import urllib.parse

import httpx

BASE = os.environ.get("LIVE_BASE", "https://brunocard.com").rstrip("/")
API = BASE + "/api"
QA_USER = os.environ.get("QA_USER", "qa_bruno_sso")
QA_PASS = os.environ["QA_PASS"]
REDIRECT = "https://hivemsn.com/auth/callback"
OK, FAIL = [], []


def check(name, cond, info=""):
    (OK if cond else FAIL).append(name)
    print(("✅" if cond else "❌"), name, ("· " + str(info)[:260]) if info else "")


def H(t):
    return {"Authorization": f"Bearer {t}"}


def jwt_payload(tok):
    p = tok.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(p + "=" * (-len(p) % 4)))


def pkce():
    v = secrets.token_urlsafe(64)[:96]
    ch = base64.urlsafe_b64encode(hashlib.sha256(v.encode()).digest()).rstrip(b"=").decode()
    return v, ch


def authorize(c, bruno_tok, scope):
    """Flujo real: prepare → (consentimiento) approve → code → /token (cliente público HIVE con PKCE)."""
    v, ch = pkce()
    state = secrets.token_urlsafe(12)
    q = {"client_id": "hive", "redirect_uri": REDIRECT, "state": state, "code_challenge": ch, "scope": scope}
    r = c.get(f"{API}/sso/authorize/prepare", params=q, headers=H(bruno_tok))
    check(f"prepare [{scope}] 200", r.status_code == 200, r.text[:200])
    prep = r.json()
    check(f"prepare [{scope}] scopes devueltos", [s["id"] for s in prep.get("scopes", [])] == scope.split(), prep.get("scopes"))
    if "wallet" in scope:
        print("   auto_approve:", prep.get("auto_approve"), "(wallet → la 1ª vez pide consentimiento explícito)")
    r = c.post(f"{API}/sso/authorize/approve", json={"rid": prep["rid"], "csrf": prep["csrf"], "approved": True}, headers=H(bruno_tok))
    check(f"approve [{scope}] 200", r.status_code == 200, r.text[:200])
    code = urllib.parse.parse_qs(urllib.parse.urlparse(r.json()["redirect"]).query)["code"][0]
    r = httpx.post(f"{API}/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code, "redirect_uri": REDIRECT, "code_verifier": v}, timeout=30)
    check(f"token [{scope}] 200", r.status_code == 200, r.text[:200])
    tok = r.json()
    check(f"token [{scope}] scope emitido", tok.get("scope") == scope, tok.get("scope"))
    return tok["access_token"]


def main():
    with httpx.Client(timeout=30) as c:
        r = c.post(f"{API}/auth/login", json={"identifier": QA_USER, "password": QA_PASS})
        if r.status_code != 200:
            r = c.post(f"{API}/auth/register", json={"email": f"{QA_USER}@qa.brunocard.com", "password": QA_PASS, "name": "QA SSO HIVE", "username": QA_USER})
            check("registro cuenta QA en producción", r.status_code == 201, r.text[:200])
        else:
            check("login cuenta QA en producción", True)
        bruno = r.json()["access_token"]
        me = c.get(f"{API}/auth/me", headers=H(bruno)).json()
        print("   usuario:", "@" + str(me.get("username")), me.get("id"))

        print("\n── A. Token con chat:read → lee conversaciones ──")
        t_chat = authorize(c, bruno, "openid profile chat:read")
        cl = jwt_payload(t_chat)
        check("claims azp=hive y scope chat:read", cl.get("azp") == "hive" and "chat:read" in cl.get("scope", ""), {"azp": cl.get("azp"), "scope": cl.get("scope")})
        anon = httpx.Client(timeout=30)
        r = anon.get(f"{API}/sso/chat/conversations", headers=H(t_chat))
        check("GET /sso/chat/conversations con token chat:read → 200", r.status_code == 200, f"{r.status_code} · {len(r.json()) if r.status_code == 200 and isinstance(r.json(), list) else r.text[:120]} conversaciones")
        r = anon.get(f"{API}/octo/wallet", headers=H(t_chat))
        check("GET /octo/wallet SIN wallet → 403 insufficient_scope", r.status_code == 403, r.text[:160])

        print("\n── B. Token con wallet → lee la billetera ──")
        t_wal = authorize(c, bruno, "openid profile chat:read chat:write wallet")
        r = anon.get(f"{API}/octo/wallet", headers=H(t_wal))
        check("GET /octo/wallet con token wallet → 200", r.status_code == 200, (r.text[:160]))
        r = anon.get(f"{API}/sso/chat/conversations", headers=H(t_wal))
        check("GET /sso/chat/conversations con token completo → 200", r.status_code == 200, r.status_code)
        r = anon.get(f"{API}/sso/userinfo", headers=H(t_wal))
        check("GET /sso/userinfo → 200", r.status_code == 200, r.text[:120])

        print("\n── C. Estado HIVE en vivo ──")
        st = anon.get(f"{API}/ovc/hive/status").json()
        check("chat_sync_enabled: true", st.get("chat_sync_enabled") is True, st)
        check("relay_configured/enabled/has_secret: true", st.get("relay_configured") and st.get("relay_enabled") and st.get("relay_has_secret"), st.get("relay_target_host"))
        r = c.get(f"{API}/ovc/hive/link", headers=H(bruno))
        check("GET /ovc/hive/link (sesión nativa) → 200", r.status_code == 200, r.text[:160])
    print(f"\n{len(OK)} OK · {len(FAIL)} FAIL", FAIL or "")


if __name__ == "__main__":
    main()
