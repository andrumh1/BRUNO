"""QA Comunidades Fase 1 — comentarios transversales, comunidad de seguidores, moderación y notificaciones.
Uso: cd /app/backend && python3 tests/qa_community.py
Cuentas: @viewerdos (creador), @viewer.tres (seguidor/comentarista), @testc.admin (admin). Crea una cuenta nueva (<24 h) para anti-spam.
"""
import asyncio
import os
import sys
import time
import uuid

import httpx
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
OK, FAIL = [], []


def check(name, cond, info=""):
    (OK if cond else FAIL).append(name)
    print(("✅" if cond else "❌"), name, ("· " + str(info)[:160]) if info else "")


async def login(c, ident, pwd):
    r = await c.post(f"{API}/auth/login", json={"identifier": ident, "password": pwd})
    assert r.status_code == 200, f"login {ident}: {r.status_code} {r.text[:200]}"
    d = r.json()
    return d["access_token"], d.get("user", {}).get("id") or (await c.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {d['access_token']}"})).json()["id"]


def H(t):
    return {"Authorization": f"Bearer {t}"}


async def main():
    async with httpx.AsyncClient(timeout=40) as c:
        tA, idA = await login(c, "viewerdos", "Test1234!")       # creador / dueño del contenido
        tB, idB = await login(c, "viewer.tres", "Test1234!")     # seguidor que comenta
        tAdm, idAdm = await login(c, "testc.admin", "Prueba1234!")
        # cuenta nueva (<24 h) para límites de spam
        tag = uuid.uuid4().hex[:6]
        r = await c.post(f"{API}/auth/register", json={"email": f"qa.comm.{tag}@brunoqa.com", "password": "Prueba1234!", "name": f"QA Comm {tag}", "username": f"qacomm{tag}"})
        check("registro cuenta nueva (<24h)", r.status_code in (200, 201), r.text[:120])
        d = r.json(); tN = d.get("access_token"); idN = (d.get("user") or {}).get("id")
        if tN and not idN:
            idN = (await c.get(f"{API}/auth/me", headers=H(tN))).json()["id"]

        # asegurar que B sigue a A (y que no hay bloqueo previo)
        for t, other in ((tA, idB), (tB, idA)):
            bl = (await c.get(f"{API}/community/blocked", headers=H(t))).json()["items"]
            if any(u["id"] == other for u in bl):
                await c.post(f"{API}/users/{other}/block", headers=H(t))
        prof = (await c.get(f"{API}/users/{idA}/profile", headers=H(tB))).json()
        if not prof.get("is_following"):
            await c.post(f"{API}/users/{idA}/follow", headers=H(tB))

        # ── 1. Comentarios transversales ─────────────────────────────────────
        post = (await c.post(f"{API}/posts", json={"content": f"Reel QA comunidad {tag}", "visibility": "public"}, headers=H(tA))).json()
        pid = post["id"]
        r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": pid, "content": f"Primer comentario {tag}"}, headers=H(tB))
        check("1.1 comentar en post/reel (API unificada)", r.status_code == 200 and r.json()["status"] == "visible", r.text[:120])
        c1 = r.json()
        r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": pid, "content": "respuesta nivel 1", "parent_id": c1["id"]}, headers=H(tA))
        check("1.2 respuesta (1 nivel)", r.status_code == 200 and r.json()["parent_id"] == c1["id"])
        rep1 = r.json()
        r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": pid, "content": "respuesta a respuesta → se cuelga del padre", "parent_id": rep1["id"]}, headers=H(tB))
        check("1.3 respuesta a respuesta se re-ancla al comentario raíz", r.status_code == 200 and r.json()["parent_id"] == c1["id"])
        lst = (await c.get(f"{API}/comments", params={"target_type": "post", "target_id": pid}, headers=H(tB))).json()
        check("1.4 listado unificado con respuestas y total", lst["total"] >= 3 and lst["items"][0]["replies_total"] == 2, f"total={lst['total']}")
        legacy = (await c.get(f"{API}/posts/{pid}/comments", headers=H(tB))).json()
        check("1.5 endpoint legacy /posts/{id}/comments sigue funcionando (array)", isinstance(legacy, list) and legacy[0]["id"] == c1["id"])
        r = await c.post(f"{API}/comments/{c1['id']}/like", headers=H(tA))
        check("1.6 me gusta en comentario", r.json().get("liked") is True and r.json().get("likes_count") == 1, r.text[:80])
        r = await c.patch(f"{API}/comments/{c1['id']}", json={"content": f"Primer comentario editado {tag}"}, headers=H(tB))
        check("1.7 editar comentario propio", r.status_code == 200)
        r = await c.patch(f"{API}/comments/{c1['id']}", json={"content": "hack"}, headers=H(tA))
        check("1.8 editar ajeno → 403", r.status_code == 403)
        r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": pid, "content": "segundo comentario raíz"}, headers=H(tB))
        c2 = r.json()
        r = await c.post(f"{API}/comments/{c2['id']}/pin", headers=H(tA))
        r2 = await c.post(f"{API}/comments/{c1['id']}/pin", headers=H(tA))
        lst = (await c.get(f"{API}/comments", params={"target_type": "post", "target_id": pid}, headers=H(tB))).json()
        pinned = [i for i in lst["items"] if i["pinned"]]
        check("1.9 fijar: solo UNO fijado y va primero", len(pinned) == 1 and lst["items"][0]["id"] == c1["id"], f"pinned={[p['id'][:6] for p in pinned]}")
        r = await c.post(f"{API}/comments/{c1['id']}/pin", headers=H(tB))
        check("1.10 fijar por quien no es autor del contenido → 403", r.status_code == 403)
        r = await c.post(f"{API}/comments/{c2['id']}/heart", headers=H(tA))
        check("1.11 corazón del autor", r.json().get("author_heart") is True)
        r = await c.post(f"{API}/comments/{c2['id']}/feature", headers=H(tA))
        check("1.12 comentario destacado", r.json().get("featured") is True)
        # B-Card pública de A
        cards = (await c.get(f"{API}/users/{idA}/cards", headers=H(tB))).json()
        card = next((x for x in cards if x.get("is_public")), None)
        if card:
            r = await c.post(f"{API}/comments", json={"target_type": "card", "target_id": card["id"], "content": f"Comentario en B-Card {tag}"}, headers=H(tB))
            check("1.13 comentar en B-Card pública", r.status_code == 200, r.text[:100])
            lc = (await c.get(f"{API}/comments", params={"target_type": "card", "target_id": card["id"]})).json()
            check("1.14 listado B-Card (anónimo) incluye el comentario", any(i["id"] == r.json()["id"] for i in lc["items"]))
        else:
            check("1.13 comentar en B-Card pública", False, "sin tarjeta pública de @viewerdos")
        # producto del B-Mall
        prods = (await c.get(f"{API}/marketplace/products", params={"limit": 5})).json()
        plist = prods if isinstance(prods, list) else prods.get("items") or prods.get("products") or []
        prod = plist[0] if plist else None
        if prod:
            r = await c.post(f"{API}/comments", json={"target_type": "product", "target_id": prod["id"], "content": f"Pregunta sobre el producto {tag}"}, headers=H(tB))
            check("1.15 comentar en producto del B-Mall", r.status_code == 200, r.text[:100])
        else:
            check("1.15 comentar en producto del B-Mall", False, "sin productos")
        r = await c.get(f"{API}/comments", params={"target_type": "post", "target_id": "no-existe"})
        check("1.16 destino inexistente → 404", r.status_code == 404)
        r = await c.delete(f"{API}/comments/{rep1['id']}", headers=H(tB))
        check("1.17 borrar comentario ajeno (no dueño) → 403", r.status_code == 403)
        r = await c.delete(f"{API}/comments/{rep1['id']}", headers=H(tA))
        check("1.18 borrar comentario propio (soft) → ok y recuento", r.status_code == 200 and "comments_count" in r.json())
        mig = await c.get(f"{API}/comments", params={"target_type": "post", "target_id": pid})
        check("1.19 comentarios borrados no aparecen", all(i["id"] != rep1["id"] for it in mig.json()["items"] for i in [it] + it["replies"]))

        # ── 2. Comunidad de seguidores ───────────────────────────────────────
        fo = (await c.post(f"{API}/posts", json={"content": f"Solo para seguidores {tag}", "visibility": "followers"}, headers=H(tA))).json()
        check("2.1 crear post solo seguidores", fo.get("visibility") == "followers")
        r = await c.get(f"{API}/posts/{fo['id']}", headers=H(tB))
        check("2.2 seguidor ve el post por enlace directo", r.status_code == 200)
        r = await c.get(f"{API}/posts/{fo['id']}", headers=H(tN))
        check("2.3 NO seguidor por enlace directo → 403", r.status_code == 403, r.status_code)
        r = await c.get(f"{API}/posts/{fo['id']}")
        check("2.4 anónimo por enlace directo → 403", r.status_code == 403)
        lp = (await c.get(f"{API}/users/{idA}/posts", headers=H(tB))).json()
        ln = (await c.get(f"{API}/users/{idA}/posts", headers=H(tN))).json()
        check("2.5 perfil: seguidor ve el post, no seguidor no", any(p["id"] == fo["id"] for p in lp) and not any(p["id"] == fo["id"] for p in ln))
        await asyncio.sleep(1.2)
        nB = (await c.get(f"{API}/notifications", headers=H(tB))).json()
        nBl = nB if isinstance(nB, list) else nB.get("items") or nB.get("notifications") or []
        n_fo = next((n for n in nBl if n.get("type") == "creator_post_followers" and n.get("target_id") == fo["id"]), None)
        check("2.6 notificación «publicó solo para seguidores» con enlace", bool(n_fo) and (n_fo.get("url") or "").startswith("/post/"), (n_fo or {}).get("url"))
        comm = (await c.get(f"{API}/community/profile/{idA}", headers=H(tB))).json()
        check("2.7 insignias calculadas en servidor (B respecto a A)", "viewer_badges" in comm and isinstance(comm["viewer_badges"], list), comm.get("viewer_badges"))
        check("2.8 fundador: B está entre los primeros 100 seguidores", "founder" in comm["viewer_badges"], f"followers_total={comm.get('followers_total')}")
        r = await c.post(f"{API}/community/close-friends", json={"user_id": idB, "on": True}, headers=H(tA))
        check("2.9 amigos cercanos: A marca a B", r.json().get("close_friend") is True)
        lst = (await c.get(f"{API}/comments", params={"target_type": "post", "target_id": pid}, headers=H(tA))).json()
        bB = next((i["badges"] for i in lst["items"] if i["user_id"] == idB), [])
        check("2.10 insignias visibles en comentarios (cercano/fundador)", "close_friend" in bB, bB)
        rel = comm.get("relationship", {})
        check("2.11 antigüedad del seguimiento disponible (aviso 1 año cuando aplique)", rel.get("i_follow") is not None and "years" in rel["i_follow"], rel.get("i_follow"))

        # ── 3. Moderación y seguridad ────────────────────────────────────────
        st = (await c.get(f"{API}/community/admin/settings", headers=H(tAdm))).json()
        check("3.1 ajustes admin: límites por defecto 10/min y 3/min (<24h) sin enlaces", st["limits"]["per_minute"] == 10 and st["limits"]["new_account_per_minute"] == 3 and st["limits"]["new_account_links"] is False, st["limits"])
        r = await c.get(f"{API}/community/admin/settings", headers=H(tB))
        check("3.2 ajustes admin solo para admin → 403", r.status_code == 403)
        word = f"zzprohibida{tag}"
        r = await c.put(f"{API}/community/admin/settings", json={"banned_words": list(set(st["banned_words"] + [word]))}, headers=H(tAdm))
        check("3.3 admin añade palabra prohibida", word in r.json()["banned_words"])
        r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": pid, "content": f"esto tiene {word} dentro"}, headers=H(tB))
        held = r.json()
        check("3.4 comentario con palabra prohibida queda «held» (En revisión)", r.status_code == 200 and held["status"] == "held", r.text[:120])
        lA = (await c.get(f"{API}/comments", params={"target_type": "post", "target_id": pid}, headers=H(tA))).json()
        lB = (await c.get(f"{API}/comments", params={"target_type": "post", "target_id": pid}, headers=H(tB))).json()
        check("3.5 retenido: solo lo ve su autor (B), no el dueño (A) ni cuenta en el total", not any(i["id"] == held["id"] for i in lA["items"]) and any(i["id"] == held["id"] and i["status"] == "held" for i in lB["items"]) and lA["total"] == lB["total"])
        hq = (await c.get(f"{API}/community/admin/held-comments", headers=H(tAdm))).json()["items"]
        check("3.6 cola admin de retenidos lo incluye", any(h["id"] == held["id"] for h in hq))
        r = await c.post(f"{API}/community/admin/held-comments/{held['id']}/review", json={"approve": True}, headers=H(tAdm))
        check("3.7 admin aprueba → visible", r.json().get("status") == "visible")
        lA = (await c.get(f"{API}/comments", params={"target_type": "post", "target_id": pid}, headers=H(tA))).json()
        check("3.8 tras aprobar lo ve el dueño", any(i["id"] == held["id"] for i in lA["items"]))
        # anti-spam cuenta nueva: 3/min y sin enlaces
        r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": pid, "content": "mira https://spam.example.com"}, headers=H(tN))
        check("3.9 cuenta <24h no puede poner enlaces → 400 links_not_allowed", r.status_code == 400 and (r.json().get("detail") or {}).get("code") == "links_not_allowed", r.text[:120])
        codes = []
        for i in range(4):
            r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": pid, "content": f"spam {i} {tag}"}, headers=H(tN))
            codes.append(r.status_code)
        check("3.10 cuenta <24h: 3 ok y el 4º → 429", codes == [200, 200, 200, 429], codes)
        # ocultar en mi espacio (autor del contenido)
        r = await c.post(f"{API}/comments/{c2['id']}/hide", headers=H(tA))
        lB = (await c.get(f"{API}/comments", params={"target_type": "post", "target_id": pid}, headers=H(tB))).json()
        check("3.11 autor oculta comentario → desaparece para otros", r.json().get("status") == "hidden" and not any(i["id"] == c2["id"] for i in lB["items"]))
        await c.post(f"{API}/comments/{c2['id']}/unhide", headers=H(tA))
        # reportes
        r = await c.post(f"{API}/reports", json={"content_type": "comment", "content_id": c2["id"], "reason": "spam"}, headers=H(tB))
        check("3.12 reportar comentario", r.status_code == 200 and r.json().get("success"), r.text[:100])
        rid = r.json().get("report_id")
        r = await c.post(f"{API}/reports", json={"content_type": "profile", "content_id": idA, "reason": "impersonation"}, headers=H(tB))
        check("3.13 reportar perfil (alias → user)", r.status_code == 200)
        rid_user = r.json().get("report_id")
        if card:
            r = await c.post(f"{API}/reports", json={"content_type": "card", "content_id": card["id"], "reason": "other"}, headers=H(tB))
            check("3.14 reportar B-Card", r.status_code == 200)
        reps = (await c.get(f"{API}/admin/reports", params={"status": "pending"}, headers=H(tAdm))).json()
        mine = next((x for x in reps if x["id"] == rid), None)
        check("3.15 panel admin muestra el reporte de comentario con vista previa", bool(mine) and (mine.get("target") or {}).get("kind") == "comment", (mine or {}).get("target"))
        r = await c.put(f"{API}/admin/reports/{rid}", params={"action": "remove_content"}, headers=H(tAdm))
        lB = (await c.get(f"${API}/comments".replace("$", ""), params={"target_type": "post", "target_id": pid}, headers=H(tB))).json()
        check("3.16 acción admin «quitar contenido» oculta el comentario de verdad", r.status_code == 200 and not any(i["id"] == c2["id"] for i in lB["items"]))
        r = await c.put(f"{API}/admin/reports/{rid_user}", params={"action": "dismiss"}, headers=H(tAdm))
        rep_done = next((x for x in (await c.get(f"{API}/admin/reports", params={"status": "dismissed"}, headers=H(tAdm))).json() if x["id"] == rid_user), None)
        check("3.17 descartar reporte + auditoría (quién/cuándo)", bool(rep_done) and rep_done.get("reviewed_by") == idAdm and rep_done.get("reviewed_at"), (rep_done or {}).get("reviewed_by"))
        # suspensión de comentarios 24h vía reporte sobre comentario de N
        r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": pid, "content": f"comentario N a suspender {tag}"}, headers=H(tN))
        # (puede chocar con el 429 de arriba) → esperar ventana si hace falta
        if r.status_code == 429:
            await asyncio.sleep(61)
            r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": pid, "content": f"comentario N a suspender {tag}"}, headers=H(tN))
        cN = r.json()
        r = await c.post(f"{API}/reports", json={"content_type": "comment", "content_id": cN["id"], "reason": "harassment"}, headers=H(tA))
        ridN = r.json().get("report_id")
        r = await c.put(f"{API}/admin/reports/{ridN}", params={"action": "suspend_comments_24h"}, headers=H(tAdm))
        check("3.18 admin suspende comentarios 24h desde el reporte", r.status_code == 200, r.text[:100])
        r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": pid, "content": "intento con suspensión"}, headers=H(tN))
        check("3.19 usuario suspendido no puede comentar → 403 comments_suspended", r.status_code == 403 and (r.json().get("detail") or {}).get("code") == "comments_suspended", r.text[:120])
        r = await c.post(f"{API}/community/admin/comment-ban", json={"user_id": idN, "duration": "lift"}, headers=H(tAdm))
        check("3.20 admin levanta la suspensión", r.status_code == 200 and r.json().get("ban") is None)
        # bloqueo MUTUO: A bloquea a N
        r = await c.post(f"{API}/users/{idN}/block", headers=H(tA))
        check("3.21 A bloquea a N", r.json().get("blocked") is True)
        r = await c.get(f"{API}/profile/{idA}", headers=H(tN))
        check("3.22 N no ve el perfil de A (404)", r.status_code == 404, r.status_code)
        r = await c.get(f"{API}/profile/{idN}", headers=H(tA))
        check("3.23 A tampoco ve el perfil de N (mutuo, 404)", r.status_code == 404, r.status_code)
        r = await c.get(f"{API}/posts/{pid}", headers=H(tN))
        check("3.24 N no ve el contenido de A (404)", r.status_code == 404)
        r = await c.post(f"{API}/comments", json={"target_type": "post", "target_id": pid, "content": "no debería poder"}, headers=H(tN))
        check("3.25 N no puede comentar a A → 403", r.status_code == 403)
        r = await c.post(f"{API}/users/{idA}/follow", headers=H(tN))
        check("3.26 N no puede seguir a A → 403", r.status_code == 403)
        r = await c.post(f"{API}/chats", params={"participant_id": idA}, headers=H(tN))
        check("3.27 N no puede escribir a A → 403", r.status_code == 403, r.status_code)
        r = await c.post(f"{API}/chats", params={"participant_id": idN}, headers=H(tA))
        check("3.28 A tampoco puede abrir chat con N (mutuo) → 403", r.status_code == 403)
        lA = (await c.get(f"{API}/comments", params={"target_type": "post", "target_id": pid}, headers=H(tA))).json()
        check("3.29 A ya no ve los comentarios de N", not any(i["user_id"] == idN for i in lA["items"]))
        r = await c.post(f"{API}/users/{idN}/block", headers=H(tA))
        check("3.30 desbloquear", r.json().get("blocked") is False)

        # ── 4. Notificaciones de comunidad ──────────────────────────────────
        await asyncio.sleep(1)
        nA = (await c.get(f"{API}/notifications", headers=H(tA))).json()
        nAl = nA if isinstance(nA, list) else nA.get("items") or nA.get("notifications") or []
        nB = (await c.get(f"{API}/notifications", headers=H(tB))).json()
        nBl = nB if isinstance(nB, list) else nB.get("items") or nB.get("notifications") or []
        types_A = {n.get("type") for n in nAl}
        types_B = {n.get("type") for n in nBl}
        check("4.1 A recibió «comentó» con enlace al comentario", any(n.get("type") == "comment" and n.get("target_id") == c1["id"] and "comment=" in (n.get("url") or "") for n in nAl), [n.get("url") for n in nAl if n.get("type") == "comment"][:1])
        check("4.2 B recibió «respondió» (reply)", any(n.get("type") == "reply" and n.get("target_id") == rep1["id"] for n in nBl))
        check("4.3 B recibió «fijó tu comentario»", any(n.get("type") == "comment_pinned" and n.get("target_id") == c1["id"] for n in nBl))
        check("4.4 B recibió «corazón del autor»", "comment_hearted" in types_B)
        check("4.5 B recibió aviso de publicación solo para seguidores", "creator_post_followers" in types_B)
        check("4.6 A recibió «nuevo seguidor» con enlace a perfil (histórico)", any(n.get("type") == "follow" for n in nAl), sorted(types_A)[:8])
        n_comment = next((n for n in nAl if n.get("type") == "comment" and n.get("target_id") == c1["id"]), {})
        check("4.7 destino exacto: /post/{id}?comment={id}", n_comment.get("url") == f"/post/{pid}?comment={c1['id']}", n_comment.get("url"))

        # limpieza mínima (contenido QA propio; sin borrados masivos)
        await c.delete(f"{API}/posts/{pid}", headers=H(tA))
        await c.delete(f"{API}/posts/{fo['id']}", headers=H(tA))
        await c.put(f"{API}/community/admin/settings", json={"banned_words": [w for w in st["banned_words"]]}, headers=H(tAdm))
        await c.post(f"{API}/community/close-friends", json={"user_id": idB, "on": False}, headers=H(tA))

    print(f"\n{len(OK)} OK · {len(FAIL)} FAIL")
    if FAIL:
        print("FALLOS:", *FAIL, sep="\n - ")
    return 0 if not FAIL else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
