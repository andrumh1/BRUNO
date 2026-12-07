"""QA Comunidades Fase 2 — grupos, top fans de la semana, reacciones en comentarios, scope wallet (SSO).
Uso: cd /app/backend && python3 tests/qa_groups.py
"""
import asyncio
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
    print(("✅" if cond else "❌"), name, ("· " + str(info)[:200]) if info else "")


def H(t):
    return {"Authorization": f"Bearer {t}"}


async def login(c, ident, pwd):
    r = await c.post(f"{API}/auth/login", json={"identifier": ident, "password": pwd})
    assert r.status_code == 200, f"login {ident}: {r.text[:200]}"
    d = r.json()
    return d["access_token"], d["user"]["id"] if d.get("user") else (await c.get(f"{API}/auth/me", headers=H(d["access_token"]))).json()["id"]


async def mint_sso(user_id: str, scope: str, iat_offset: int = 0):
    await sso_keys.ensure_keys()
    sid = f"qa-g-{uuid.uuid4().hex[:10]}"
    await db.sso_sessions.insert_one({"sid": sid, "user_id": user_id, "client_id": "hive", "active": True, "created_at": time.time(), "qa": True})
    now = int(time.time()) + iat_offset
    return sso_keys.sign({"iss": f"{API}/sso", "sub": user_id, "aud": "hive", "azp": "hive", "scope": scope, "sid": sid, "jti": str(uuid.uuid4()), "iat": now, "exp": int(time.time()) + 900}, typ="at+jwt"), sid


async def main():
    sids = []
    async with httpx.AsyncClient(timeout=40) as c:
        tA, idA = await login(c, "viewerdos", "Test1234!")
        tB, idB = await login(c, "viewer.tres", "Test1234!")
        tAdm, _ = await login(c, "testc.admin", "Prueba1234!")
        tag = uuid.uuid4().hex[:6]
        r = await c.post(f"{API}/auth/register", json={"email": f"qa.grp.{tag}@brunoqa.com", "password": "Prueba1234!", "name": f"QA Grp {tag}", "username": f"qagrp{tag}"})
        d = r.json(); tN = d["access_token"]; idN = d["user"]["id"]

        print("\n── 1. GRUPOS ──")
        # límite de seguidores: bajar a 1 para la prueba (admin) y restaurar al final
        st = (await c.get(f"{API}/community/admin/settings", headers=H(tAdm))).json()
        check("1.0 ajustes de grupos por defecto (100 seguidores / 5 grupos)", st["limits"].get("groups_min_followers") == 100 and st["limits"].get("groups_max_per_user") == 5, st["limits"])
        r = await c.post(f"{API}/groups", json={"name": f"Grupo bloqueado {tag}", "join_mode": "open"}, headers=H(tN))
        check("1.1 cuenta sin seguidores no puede crear grupo → 403 groups_min_followers", r.status_code == 403 and (r.json().get("detail") or {}).get("code") == "groups_min_followers", r.text[:120])
        await c.put(f"{API}/community/admin/settings", json={"limits": {"groups_min_followers": 1}}, headers=H(tAdm))
        r = await c.post(f"{API}/groups", json={"name": f"Club QA abierto {tag}", "description": "Grupo abierto de prueba", "join_mode": "open"}, headers=H(tA))
        check("1.2 creador con seguidores crea grupo abierto", r.status_code == 200 and r.json().get("my_role") == "owner", r.text[:120])
        g_open = r.json()
        r = await c.post(f"{API}/groups", json={"name": f"Club QA privado {tag}", "description": "Con aprobación", "join_mode": "approval"}, headers=H(tA))
        check("1.3 crea grupo con aprobación", r.status_code == 200 and r.json()["join_mode"] == "approval")
        g_appr = r.json()
        r = await c.get(f"{API}/groups/by/{idA}")
        check("1.4 grupos públicos del creador (anónimo) incluye ambos", {g_open["id"], g_appr["id"]} <= {g["id"] for g in r.json()["items"]})
        r = await c.post(f"{API}/groups/{g_open['id']}/join", headers=H(tB))
        check("1.5 unirse a grupo abierto → active", r.json().get("status") == "active", r.text[:100])
        r = await c.post(f"{API}/groups/{g_appr['id']}/join", headers=H(tB))
        check("1.6 unirse a grupo con aprobación → pending", r.json().get("status") == "pending")
        r = await c.get(f"{API}/groups/{g_appr['id']}/posts", headers=H(tB))
        check("1.7 pendiente no ve publicaciones → 403 group_members_only", r.status_code == 403 and (r.json().get("detail") or {}).get("code") == "group_members_only")
        r = await c.get(f"{API}/groups/{g_appr['id']}/members", headers=H(tB), params={"status": "pending"})
        check("1.8 pendientes solo los ve el creador → 403", r.status_code == 403)
        r = await c.get(f"{API}/groups/{g_appr['id']}/members", headers=H(tA), params={"status": "pending"})
        check("1.9 creador ve la solicitud de B", any(m["id"] == idB for m in r.json()["items"]))
        r = await c.post(f"{API}/groups/{g_appr['id']}/members/{idB}/approve", headers=H(tA))
        check("1.10 creador aprueba → active", r.json().get("status") == "active")
        det = (await c.get(f"{API}/groups/{g_appr['id']}", headers=H(tB))).json()
        check("1.11 detalle: B es miembro y puede ver publicaciones", det["my_status"] == "active" and det["can_view_posts"] is True and det["members_count"] == 2, {k: det[k] for k in ("my_status", "members_count")})
        # publicación de grupo
        r = await c.post(f"{API}/posts", json={"content": f"Hola grupo privado {tag}", "group_id": g_appr["id"]}, headers=H(tA))
        check("1.12 creador publica en el grupo (visibility=group)", r.status_code == 200 and r.json().get("visibility") == "group" and r.json().get("group_id") == g_appr["id"], r.text[:120])
        gp = r.json()
        r = await c.post(f"{API}/posts", json={"content": "intruso", "group_id": g_appr["id"]}, headers=H(tN))
        check("1.13 no miembro no puede publicar → 403", r.status_code == 403)
        r = await c.get(f"{API}/groups/{g_appr['id']}/posts", headers=H(tB))
        check("1.14 miembro ve la publicación del grupo", r.status_code == 200 and any(p["id"] == gp["id"] for p in r.json()))
        r = await c.get(f"{API}/posts/{gp['id']}", headers=H(tN))
        check("1.15 enlace directo al post de grupo sin ser miembro → 403", r.status_code == 403)
        r = await c.get(f"{API}/posts/{gp['id']}")
        check("1.16 anónimo → 403", r.status_code == 403)
        r = await c.get(f"{API}/posts/{gp['id']}", headers=H(tB))
        check("1.17 miembro abre el post por enlace directo → 200", r.status_code == 200)
        feed = (await c.get(f"{API}/users/{idA}/posts", headers=H(tB))).json()
        prof = (await c.get(f"{API}/posts", params={"user_id": idA}, headers=H(tA))).json()
        check("1.18 el post de grupo NO sale en el perfil (ni para el propio creador)", not any(p["id"] == gp["id"] for p in feed) and not any(p["id"] == gp["id"] for p in prof))
        r = await c.get(f"{API}/search", params={"q": f"privado {tag}"}, headers=H(tB))
        check("1.19 el post de grupo no está en el buscador", r.status_code != 200 or gp["id"] not in r.text)
        # comentarios en post de grupo con el motor único
        r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": gp["id"], "content": "comentario de miembro"}, headers=H(tB))
        check("1.20 miembro comenta el post de grupo (motor único)", r.status_code == 200, r.text[:100])
        cg = r.json()
        r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": gp["id"], "content": "intruso"}, headers=H(tN))
        check("1.21 no miembro no puede comentar → 403", r.status_code == 403)
        r = await c.get(f"{API}/comments", params={"target_type": "post", "target_id": gp["id"]}, headers=H(tN))
        check("1.22 no miembro no lista comentarios → 403", r.status_code == 403)
        await asyncio.sleep(1)
        nB = (await c.get(f"{API}/notifications", headers=H(tB))).json()
        nBl = nB if isinstance(nB, list) else nB.get("items") or nB.get("notifications") or []
        check("1.23 B recibió «aprobado» y «nueva publicación en el grupo» con enlace /g/…", any(n["type"] == "group_approved" for n in nBl) and any(n["type"] == "group_post" and (n.get("url") or "").startswith(f"/g/{g_appr['id']}?post=") for n in nBl), [(n["type"], n.get("url")) for n in nBl if n["type"].startswith("group")][:3])
        nA = (await c.get(f"{API}/notifications", headers=H(tA))).json()
        nAl = nA if isinstance(nA, list) else nA.get("items") or nA.get("notifications") or []
        check("1.24 creador recibió «pidió unirse» y «se unió»", any(n["type"] == "group_join_request" for n in nAl) and any(n["type"] == "group_joined" for n in nAl))
        r = await c.post(f"{API}/groups/{g_open['id']}/members/{idB}/ban", headers=H(tA))
        r2 = await c.post(f"{API}/groups/{g_open['id']}/join", headers=H(tB))
        check("1.25 expulsado no puede volver a entrar → 403", r.json().get("status") == "banned" and r2.status_code == 403)
        r = await c.post(f"{API}/groups/{g_appr['id']}/leave", headers=H(tB))
        det = (await c.get(f"{API}/groups/{g_appr['id']}", headers=H(tA))).json()
        check("1.26 salir del grupo actualiza miembros", r.json().get("status") == "left" and det["members_count"] == 1)
        r = await c.patch(f"{API}/groups/{g_open['id']}", json={"name": f"Club QA renombrado {tag}", "join_mode": "approval"}, headers=H(tA))
        check("1.27 creador edita nombre y modo", r.json().get("name", "").startswith("Club QA renombrado") and r.json()["join_mode"] == "approval")
        r = await c.patch(f"{API}/groups/{g_open['id']}", json={"name": "hack"}, headers=H(tB))
        check("1.28 otro usuario no puede editar → 403", r.status_code == 403)
        mine = (await c.get(f"{API}/groups/mine", headers=H(tA))).json()
        check("1.29 /groups/mine lista los creados y límites", len(mine["owned"]) >= 2 and mine["limits"]["groups_max_per_user"] == 5)
        # tope de 5 grupos
        owned_now = len(mine["owned"])
        extra = []
        for i in range(max(0, 5 - owned_now)):
            rr = await c.post(f"{API}/groups", json={"name": f"Relleno {tag} {i}", "join_mode": "open"}, headers=H(tA)); extra.append(rr.json().get("id"))
        r = await c.post(f"{API}/groups", json={"name": f"Sexto {tag}", "join_mode": "open"}, headers=H(tA))
        check("1.30 sexto grupo → 403 groups_max_per_user", r.status_code == 403 and (r.json().get("detail") or {}).get("code") == "groups_max_per_user", r.text[:100])

        print("\n── 2. TOP FANS DE LA SEMANA ──")
        r = await c.get(f"{API}/community/top-fans/{idA}", params={"window": "week"})
        check("2.1 público (sin sesión) → 200, ventana 7 días, máx 3", r.status_code == 200 and r.json()["days"] == 7 and len(r.json()["fans"]) <= 3, r.json().get("fans"))
        fans = r.json()["fans"]
        check("2.2 @viewer.tres (comentó esta semana) aparece con rank y usuario", any(f["user_id"] == idB and f["rank"] >= 1 and f["user"]["username"] == "viewer.tres" for f in fans))

        print("\n── 3. REACCIONES EN COMENTARIOS ──")
        post = (await c.post(f"{API}/posts", json={"content": f"Post reacciones {tag}", "visibility": "public"}, headers=H(tA))).json()
        cm = (await c.post(f"{API}/comments", json={"target_type": "post", "target_id": post["id"], "content": "reacciona aquí"}, headers=H(tB))).json()
        r = await c.post(f"{API}/comments/{cm['id']}/react", json={"reaction": "laugh"}, headers=H(tA))
        check("3.1 reaccionar 😂 → my_reaction=laugh, reactions.laugh=1", r.json().get("my_reaction") == "laugh" and r.json()["reactions"].get("laugh") == 1 and r.json()["likes_count"] == 1, r.text[:120])
        r = await c.post(f"{API}/comments/{cm['id']}/react", json={"reaction": "wow"}, headers=H(tA))
        check("3.2 cambiar a 😮 sustituye (no suma)", r.json().get("my_reaction") == "wow" and r.json()["reactions"] == {"wow": 1}, r.json()["reactions"])
        r = await c.post(f"{API}/comments/{cm['id']}/like", headers=H(tN))
        check("3.3 toque corto (like legacy) = ❤️ love", r.json().get("my_reaction") == "love" and r.json()["likes_count"] == 2)
        lst = (await c.get(f"{API}/comments", params={"target_type": "post", "target_id": post["id"]}, headers=H(tA))).json()
        it = next(i for i in lst["items"] if i["id"] == cm["id"])
        check("3.4 listado expone reactions y my_reaction", it["reactions"] == {"wow": 1, "love": 1} and it["my_reaction"] == "wow" and it["liked"] is True, it["reactions"])
        r = await c.post(f"{API}/comments/{cm['id']}/react", json={"reaction": "wow"}, headers=H(tA))
        check("3.5 repetir la misma la quita", r.json().get("my_reaction") is None and r.json()["likes_count"] == 1)
        r = await c.post(f"{API}/comments/{cm['id']}/react", json={"reaction": "xx"}, headers=H(tA))
        check("3.6 reacción inválida → 400", r.status_code == 400)
        await asyncio.sleep(0.8)
        nB = (await c.get(f"{API}/notifications", headers=H(tB))).json()
        nBl = nB if isinstance(nB, list) else nB.get("items") or nB.get("notifications") or []
        check("3.7 autor del comentario recibe «reaccionó 😂» con deep link", any(n["type"] == "comment_reaction" and n.get("target_id") == cm["id"] and "comment=" in (n.get("url") or "") for n in nBl))

        print("\n── 4. SCOPE WALLET (SSO) ──")
        cut = await db.sso_settings.find_one({"key": "wallet_scope_enforced_from"}, {"_id": 0})
        check("4.1 corte de aplicación registrado en sso_settings", bool(cut and cut.get("value")), cut)
        t_new_no, s1 = await mint_sso(idA, "openid profile chat:read"); sids.append(s1)
        r = await c.get(f"{API}/octo/wallet", headers=H(t_new_no))
        check("4.2 token SSO NUEVO sin scope wallet → 403 insufficient_scope (estricto)", r.status_code == 403 and (r.json().get("detail") or {}).get("scope") == "wallet", f"{r.status_code} {r.text[:100]}")
        t_new_ok, s2 = await mint_sso(idA, "openid profile wallet"); sids.append(s2)
        r = await c.get(f"{API}/octo/wallet", headers=H(t_new_ok))
        check("4.3 token SSO nuevo CON scope wallet → 200 sin avisos", r.status_code == 200 and not r.json().get("warnings") and r.headers.get("X-Octo-Warning") is None)
        t_old, s3 = await mint_sso(idA, "openid profile chat:read", iat_offset=-(int(time.time()) - int(cut["value"])) - 60); sids.append(s3)
        r = await c.get(f"{API}/octo/wallet", headers=H(t_old))
        check("4.4 sesión HIVE anterior al corte sin scope → 200 con aviso wallet_scope_missing (transición)", r.status_code == 200 and (r.json().get("warnings") or [{}])[0].get("code") == "wallet_scope_missing" and r.headers.get("X-Octo-Warning") == "wallet_scope_missing", f"{r.status_code} warn={r.headers.get('X-Octo-Warning')}")
        oc = (await c.get(f"{API}/sso/.well-known/openid-configuration")).json() if (await c.get(f"{API}/sso/.well-known/openid-configuration")).status_code == 200 else {}
        check("4.5 «wallet» anunciado en scopes_supported y permitido para HIVE", "wallet" in (oc.get("scopes_supported") or []) and "wallet" in ((await db.sso_clients.find_one({"client_id": "hive"}, {"_id": 0, "scopes": 1})) or {}).get("scopes", []), oc.get("scopes_supported"))

        # limpieza (contenido QA propio) + restaurar límite
        await c.put(f"{API}/community/admin/settings", json={"limits": {"groups_min_followers": 100}}, headers=H(tAdm))
        for gid in [g_open["id"], g_appr["id"], *[e for e in extra if e]]:
            await db.groups.update_one({"id": gid}, {"$set": {"status": "deleted", "deleted_at": "qa"}})
        await c.delete(f"{API}/posts/{post['id']}", headers=H(tA))
    await db.sso_sessions.update_many({"sid": {"$in": sids}}, {"$set": {"active": False, "ended_at": "qa"}})
    print(f"\n{len(OK)} OK · {len(FAIL)} FAIL")
    if FAIL:
        print("FALLOS:", *FAIL, sep="\n - ")
    return 0 if not FAIL else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
