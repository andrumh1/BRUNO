"""DESBLOQUEO OCTO PARA HIVE — token SSO aceptado en rutas Octo + saldo de prueba por ajuste admin + E2E desde fuera.
Ejecutar: cd /app/backend && python3 tests/qa_octo_sso.py
"""
import asyncio
import json
import os
import sys
import time
import uuid

import httpx
from dotenv import load_dotenv

sys.path.insert(0, "/app/backend")
load_dotenv("/app/backend/.env")
load_dotenv("/app/frontend/.env")
from utils.database import db  # noqa: E402
from utils import sso_keys  # noqa: E402

API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
OK, FAIL = [], []


def check(name, cond, info=""):
    (OK if cond else FAIL).append(name)
    print(("✅" if cond else "❌"), name, ("· " + str(info)[:220]) if info else "")


def H(t):
    return {"Authorization": f"Bearer {t}"}


async def mint_sso(user_id: str, scope: str = "openid profile chat:read chat:write"):
    """Token SSO como el que HIVE recibe en «Entrar con BRUNO»: firmado RS256 por BRUNO, con sesión SSO activa y consentimiento vigente."""
    await sso_keys.ensure_keys()
    sid = f"qa-octo-{uuid.uuid4().hex[:10]}"
    await db.sso_sessions.insert_one({"sid": sid, "user_id": user_id, "client_id": "hive", "active": True, "created_at": time.time(), "qa": True})
    now = int(time.time())
    tok = sso_keys.sign({"iss": f"{API}/sso", "sub": user_id, "aud": "hive", "azp": "hive", "scope": scope, "sid": sid, "jti": str(uuid.uuid4()), "iat": now, "exp": now + 900}, typ="at+jwt")
    return tok, sid


def bal(w):
    return {k: v["amount"] for k, v in w["balances"].items() if k in ("A", "B", "C")}


async def main():
    sids = []
    async with httpx.AsyncClient(timeout=40) as c:
        u1 = await db.users.find_one({"username": "hivesynctest1"}, {"_id": 0, "id": 1, "username": 1})
        u2 = await db.users.find_one({"username": "hivesynctest2"}, {"_id": 0, "id": 1, "username": 1})
        assert u1 and u2, "faltan cuentas hivesynctest"
        adm = (await c.post(f"{API}/auth/login", json={"identifier": "testc.admin", "password": "Prueba1234!"})).json()["access_token"]
        nat = (await c.post(f"{API}/auth/login", json={"identifier": "viewerdos", "password": "Test1234!"})).json()["access_token"]

        print("\n── 1. TOKEN SSO ACEPTADO EN RUTAS OCTO ──")
        t1, s1 = await mint_sso(u1["id"]); sids.append(s1)
        t2, s2 = await mint_sso(u2["id"]); sids.append(s2)
        async with httpx.AsyncClient(timeout=20) as anon:  # cliente limpio: sin cookie de sesión ni Authorization
            r = await anon.get(f"{API}/octo/wallet")
        check("1.1 sin token → 401", r.status_code == 401, r.status_code)
        r = await c.get(f"{API}/octo/wallet", headers=H("Bearer.invalido.xxx"))
        check("1.2 token inválido → 401", r.status_code == 401, r.status_code)
        r1 = await c.get(f"{API}/octo/wallet", headers=H(t1))
        check("1.3 SSO @hivesynctest1 → 200 con SUS saldos", r1.status_code == 200 and r1.json().get("username") == "hivesynctest1", f"{r1.status_code} user={r1.json().get('username') if r1.status_code == 200 else r1.text[:120]}")
        r2 = await c.get(f"{API}/octo/wallet", headers=H(t2))
        check("1.4 SSO @hivesynctest2 → 200 solo con los saldos de esa otra cuenta", r2.status_code == 200 and r2.json().get("username") == "hivesynctest2", f"user={r2.json().get('username')}")
        rn = await c.get(f"{API}/octo/wallet", headers=H(nat))
        check("1.5 sesión nativa BRUNO sigue funcionando (@viewerdos)", rn.status_code == 200 and rn.json().get("username") == "viewerdos")
        r = await c.get(f"{API}/octo/resolve/hivesynctest2", headers=H(t1))
        check("1.6 SSO: GET /octo/resolve/hivesynctest2 → 200", r.status_code == 200 and r.json().get("username") == "hivesynctest2" and r.json().get("is_self") is False, r.text[:140])
        r = await c.get(f"{API}/octo/public-rules")
        check("1.7 public-rules sigue pública (200 sin token)", r.status_code == 200 and r.json().get("a_per_usd") == 100)
        r = await c.get(f"{API}/octo/history", headers=H(t1))
        check("1.8 SSO: GET /octo/history → 200", r.status_code == 200 and isinstance(r.json(), list))
        # sesión SSO cerrada → el token deja de valer (misma validación que /sso/chat)
        tdead, sdead = await mint_sso(u1["id"]); sids.append(sdead)
        await db.sso_sessions.update_one({"sid": sdead}, {"$set": {"active": False}})
        r = await c.get(f"{API}/octo/wallet", headers=H(tdead))
        check("1.9 token SSO con sesión cerrada → 401", r.status_code == 401, r.status_code)
        # consentimiento revocado → 401 (se simula en una copia: revocar y restaurar)
        cons = await db.sso_consents.find_one({"user_id": u2["id"], "client_id": "hive", "revoked_at": None}, {"_id": 0, "id": 1})
        if cons:
            await db.sso_consents.update_one({"id": cons["id"]}, {"$set": {"revoked_at": "qa"}})
            r = await c.get(f"{API}/octo/wallet", headers=H(t2))
            await db.sso_consents.update_one({"id": cons["id"]}, {"$set": {"revoked_at": None}})
            check("1.10 token SSO con acceso revocado → 401", r.status_code == 401, r.status_code)
        r = await c.get(f"{API}/octo/admin/overview", headers=H(t1))
        check("1.11 rutas admin Octo NO aceptan token SSO (401/403)", r.status_code in (401, 403), r.status_code)

        print("\n── 2. SALDO DE PRUEBA VÍA AJUSTE ADMIN (en el libro) ──")
        want = {"A": 500, "B": 200, "C": 200}
        reason = "Saldo de prueba en Preview para la verificación HIVE↔Octo (cuenta QA hivesynctest, 2026-12-06)"
        for u, t in ((u1, t1), (u2, t2)):
            cur = bal((await c.get(f"{API}/octo/wallet", headers=H(t))).json())
            for k, target in want.items():
                delta = target - int(cur.get(k, 0))
                if delta == 0:
                    continue
                r = await c.post(f"{API}/octo/admin/adjust", json={"user_id": u["id"], "currency": k, "amount": delta, "reason": reason}, headers=H(adm))
                check(f"2.x ajuste admin {u['username']} {k} {delta:+}", r.status_code == 200 and r.json().get("movement"), r.text[:120])
            after = (await c.get(f"{API}/octo/wallet", headers=H(t))).json()
            check(f"2.1 {u['username']} saldos = 500 Oro / 200 Plata / 200 Bronce", bal(after) == want, bal(after))
            hist = after["history"]
            adj = [h for h in hist if h.get("kind") == "adjustment"]
            check(f"2.2 {u['username']} ajuste en el historial con motivo", len(adj) >= 1 and any(w in (adj[0].get("concept") or adj[0].get("note") or "") for w in ("Ajuste administrativo", "Administrative adjustment")) and "HIVE" in (adj[0].get("concept") or ""), (adj[0].get("concept") or adj[0].get("note")) if adj else hist[:1])
        v = (await c.get(f"{API}/octo/admin/ledger/verify", headers=H(adm))).json()
        check("2.3 verificación del ledger: 0 sellos rotos", v.get("broken_seals") == [] and v.get("unsealed_legacy") == 0, {k: v[k] for k in ("checked", "sealed_ok", "unsealed_legacy", "mismatch_count")})
        for u in (u1, u2):
            vu = (await c.get(f"{API}/octo/admin/ledger/verify", params={"user_id": u["id"]}, headers=H(adm))).json()
            check(f"2.4 ledger {u['username']}: saldos cuadran con el libro", vu.get("mismatch_count") == 0 and vu.get("broken_seals") == [], {k: vu[k] for k in ("checked", "sealed_ok", "mismatch_count")})
        adjl = (await c.get(f"{API}/octo/admin/adjustments", headers=H(adm))).json()["items"]
        check("2.5 ajustes registrados con admin/motivo en octo_admin_adjustments", any(a["user_id"] == u1["id"] and a["reason"] == reason and a["admin"]["id"] for a in adjl))

        print("\n── 3. E2E DESDE FUERA (secuencia de HIVE con token SSO de @hivesynctest1) ──")
        w1 = (await c.get(f"{API}/octo/wallet", headers=H(t1))).json()
        w2 = (await c.get(f"{API}/octo/wallet", headers=H(t2))).json()
        print("   GET /octo/wallet (hivesynctest1) →", json.dumps(bal(w1)), "| hist:", len(w1["history"]))
        print("   GET /octo/wallet (hivesynctest2) →", json.dumps(bal(w2)))
        rs = await c.get(f"{API}/octo/resolve/hivesynctest2", headers=H(t1))
        print("   GET /octo/resolve/hivesynctest2 →", rs.status_code, json.dumps({k: rs.json().get(k) for k in ("id", "username", "name", "is_self")}))
        idem = f"hive-qa-{uuid.uuid4().hex[:12]}"
        body = {"to_username": "hivesynctest2", "currency": "A", "amount": 100, "note": "Prueba HIVE↔Octo", "idem": idem}  # mínimo vigente: 100 Oro (regla intacta)
        tr1 = await c.post(f"{API}/octo/transfer", json=body, headers=H(t1))
        print("   POST /octo/transfer (100 Oro, idem) →", tr1.status_code, tr1.text[:260])
        check("3.1 transferencia SSO 100 Oro → 200", tr1.status_code == 200 and tr1.json().get("balances", {}).get("A") == bal(w1)["A"] - 100, tr1.text[:120])
        tr2 = await c.post(f"{API}/octo/transfer", json=body, headers=H(t1))
        print("   POST /octo/transfer (MISMA idem) →", tr2.status_code, tr2.text[:200])
        check("3.2 repetir con la misma idem NO duplica (mismo resultado, saldo igual)", tr2.status_code == 200 and tr2.json().get("balances", {}).get("A") == tr1.json()["balances"]["A"] and tr2.json().get("duplicate", tr2.json().get("idempotent", True)), tr2.text[:120])
        w1b = (await c.get(f"{API}/octo/wallet", headers=H(t1))).json()
        w2b = (await c.get(f"{API}/octo/wallet", headers=H(t2))).json()
        print("   GET /octo/wallet (hivesynctest1) →", json.dumps(bal(w1b)))
        print("   GET /octo/wallet (hivesynctest2) →", json.dumps(bal(w2b)))
        check("3.3 saldos finales: 1 = 400 Oro, 2 = 600 Oro (un solo movimiento)", bal(w1b)["A"] == bal(w1)["A"] - 100 and bal(w2b)["A"] == bal(w2)["A"] + 100, f"{bal(w1b)} / {bal(w2b)}")
        out1 = [h for h in w1b["history"] if h.get("amount") == -100 and idem in str((h.get("ref") or {}).get("transfer_id"))]
        in2 = [h for h in w2b["history"] if h.get("amount") == 100 and idem in str((h.get("ref") or {}).get("transfer_id"))]
        check("3.4 movimiento una sola vez en cada historial", len(out1) == 1 and len(in2) == 1, f"out={len(out1)} in={len(in2)} kinds={[h.get('kind') for h in w1b['history'][:3]]}")
        print("   historial 1:", json.dumps(w1b["history"][0], ensure_ascii=False)[:300])
        print("   historial 2:", json.dumps(w2b["history"][0], ensure_ascii=False)[:300])
        # aislamiento: token de 2 no puede mover la billetera de 1 (el remitente SIEMPRE es el dueño del token)
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "hivesynctest1", "currency": "A", "amount": 100, "idem": f"iso-{uuid.uuid4().hex[:8]}"}, headers=H(t2))
        w1c = bal((await c.get(f"{API}/octo/wallet", headers=H(t1))).json())
        w2c = bal((await c.get(f"{API}/octo/wallet", headers=H(t2))).json())
        check("3.5 el token de @2 solo mueve la billetera de @2 (devuelve 100 → ambas vuelven a 500)", r.status_code == 200 and w1c["A"] == 500 and w2c["A"] == 500, f"{r.status_code} A1={w1c['A']} A2={w2c['A']}")
        v = (await c.get(f"{API}/octo/admin/ledger/verify", headers=H(adm))).json()
        check("3.6 ledger tras las pruebas: 0 sellos rotos", v.get("broken_seals") == [], {k: v[k] for k in ("checked", "sealed_ok", "mismatch_count")})
        aud = await db.sso_audit.find({"action": "octo.transfer", "user_id": u1["id"]}, {"_id": 0}).sort("created_at", -1).limit(1).to_list(1)
        check("3.7 auditoría SSO registra el origen (hive) de la transferencia", bool(aud) and aud[0].get("client_id") == "hive", aud[0] if aud else None)

    # cierre de las sesiones SSO de QA (acción explícita de la prueba)
    await db.sso_sessions.update_many({"sid": {"$in": sids}}, {"$set": {"active": False, "ended_at": "qa"}})
    print(f"\n{len(OK)} OK · {len(FAIL)} FAIL")
    if FAIL:
        print("FALLOS:", *FAIL, sep="\n - ")
    return 0 if not FAIL else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
