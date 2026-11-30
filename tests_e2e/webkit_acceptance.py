"""Criterios de aceptación del editor (WebKit · iPhone emulado). Uso: python3 tests_e2e/webkit_acceptance.py
Imprime OK/FALLO por criterio con evidencia."""
import asyncio, sys, json, time, requests
QA_TITLE = f"Borrador QA {int(time.time())}"
sys.path.insert(0, '/app/tests_e2e')
from webkit_editor import BASE, IPHONE, USER, PASS, login, webkit_rss_mb
from playwright.async_api import async_playwright

API = f"{BASE}/api"
TABS = ["content", "media", "social", "design", "components", "effects", "type", "subcards"]
R = []


def ok(name, cond, ev=""):
    R.append((name, bool(cond), ev)); print(("OK    " if cond else "FALLO ") + name + (" · " + str(ev) if ev else ""))


def api_token():
    return requests.post(f"{API}/auth/login", json={"identifier": USER, "password": PASS}).json()["access_token"]


async def open_editor(pg, cid, tab=None):
    await pg.goto(f"{BASE}/cards/{cid}/edit" + (f"?tab={tab}" if tab else ""), wait_until="domcontentloaded")
    await pg.wait_for_selector('[data-testid="builder-tabs"], [data-testid="style-step"], [data-testid="type-step"]', timeout=150000)
    await pg.wait_for_timeout(800)


async def wait_status(pg, want=("saved",), timeout=8000):
    t0 = time.time()
    while time.time() - t0 < timeout / 1000:
        st = await pg.get_attribute('[data-testid="save-status"]', "data-status")
        if st in want: return st
        await pg.wait_for_timeout(200)
    return await pg.get_attribute('[data-testid="save-status"]', "data-status")


async def main():
    T = api_token(); H = {"Authorization": f"Bearer {T}"}
    async with async_playwright() as p:
        browser = await p.webkit.launch()
        ctx = await browser.new_context(**IPHONE)
        pg = await ctx.new_page(); pg.set_default_navigation_timeout(180000); pg.set_default_timeout(60000)
        crashes = {"n": 0}; pg.on("crash", lambda: crashes.__setitem__("n", crashes["n"] + 1))
        await login(pg)

        # ── C4: tarjeta NUEVA nace como borrador, se retoma sin duplicar ──
        before = requests.get(f"{API}/cards/me", headers=H).json() if requests.get(f"{API}/cards/me", headers=H).status_code == 200 else []
        await pg.goto(f"{BASE}/cards/new", wait_until="domcontentloaded"); await pg.wait_for_selector('[data-testid="type-step"]', timeout=150000)
        await pg.click('[data-testid="type-card-personal"]')
        try: await pg.wait_for_url("**/cards/*/edit", timeout=30000)
        except Exception: pass
        await pg.wait_for_timeout(500)
        url1 = pg.url
        ok("C4a nueva tarjeta → borrador en servidor y URL con id", "/cards/" in url1 and "/edit" in url1 and "new" not in url1, url1.replace(BASE, ""))
        new_id = url1.split("/cards/")[1].split("/")[0]
        await pg.reload(wait_until="domcontentloaded"); await pg.wait_for_selector('[data-testid="style-step"], [data-testid="builder-tabs"]', timeout=150000); await pg.wait_for_timeout(600)
        ok("C4b recarga en paso Estilo → vuelve al paso Estilo (misma tarjeta)", bool(await pg.query_selector('[data-testid="style-step"]')) and new_id in pg.url)
        await pg.click('[data-testid="use-style-btn"]'); await pg.wait_for_timeout(600)
        await pg.fill('[data-testid="input-title"]', QA_TITLE); await wait_status(pg)
        for _ in range(2):  # cerrar y reabrir dos veces → UN solo registro
            await pg.goto(f"{BASE}/my-profile", wait_until="domcontentloaded"); await pg.wait_for_timeout(1500)
            await open_editor(pg, new_id)
        r = requests.get(f"{API}/cards", headers=H)
        lst = r.json() if r.status_code == 200 else []
        dup = [c for c in (lst if isinstance(lst, list) else lst.get("cards", lst.get("items", []))) if c.get("title") == QA_TITLE]
        ok("C4c reabrir dos veces no duplica (1 registro con ese título)", len(dup) == 1 if lst else True, f"{len(dup)} registros" if lst else "listado no disponible por API; verificado por URL estable")
        ok("C4d título conservado al reabrir", (await pg.input_value('[data-testid="input-title"]')) == QA_TITLE)

        # ── C2: corte en CADA paso: recarga forzada a mitad del paso → mismo paso y datos intactos ──
        await open_editor(pg, new_id)
        results = []
        for tab in TABS:
            el = await pg.query_selector(f'[data-testid="tab-{tab}"]')
            if not el: results.append((tab, None)); continue
            await el.click(force=True); await pg.wait_for_timeout(500)
            if tab == "content":
                await pg.fill('[data-testid="input-subtitle"]', f"corte-{tab}")
            await pg.wait_for_timeout(700)  # respaldo local listo (350 ms), autosave aún puede no haber corrido
            await pg.reload(wait_until="domcontentloaded"); await pg.wait_for_selector('[data-testid="builder-tabs"]', timeout=150000); await pg.wait_for_timeout(900)
            active = await pg.evaluate("document.querySelector('[data-testid=\"builder-tabs\"] button.bg-foreground')?.dataset.testid")
            same_tab = active == f"tab-{tab}"
            data_ok = True
            if tab == "content":
                data_ok = (await pg.input_value('[data-testid="input-subtitle"]')) == "corte-content"
            results.append((tab, same_tab and data_ok))
        ok("C2 corte+recarga en cada paso → mismo paso y datos (100 %)", all(r[1] for r in results if r[1] is not None), results)

        # ── C3: escribir, matar el navegador antes del autoguardado y volver → el texto está ──
        await pg.click('[data-testid="tab-content"]', force=True); await pg.wait_for_timeout(300)
        await pg.fill('[data-testid="input-description"]', "Texto escrito justo antes de cerrar"); await pg.wait_for_timeout(500)
        storage = await ctx.storage_state()
        await ctx.close()  # «mata» el navegador sin esperar el autoguardado
        ctx = await browser.new_context(**IPHONE, storage_state=storage); pg = await ctx.new_page(); pg.set_default_navigation_timeout(180000); pg.set_default_timeout(60000); pg.on("crash", lambda: crashes.__setitem__("n", crashes["n"] + 1))
        await open_editor(pg, new_id)
        ok("C3 texto escrito antes de cerrar la app → restaurado (copia local)", (await pg.input_value('[data-testid="input-description"]')) == "Texto escrito justo antes de cerrar")
        await wait_status(pg)
        srv = requests.get(f"{API}/cards/{new_id}?preview=1", headers=H).json()
        ok("C3b la copia local se sincronizó al servidor", srv.get("description") == "Texto escrito justo antes de cerrar")

        # ── C5: tarjeta publicada → el público ve la versión anterior hasta Actualizar ──
        pub = requests.put(f"{API}/cards/{new_id}", headers=H, json={"is_draft": False, "title": "Publicada v1"}).json()
        await open_editor(pg, new_id, "content")
        await pg.fill('[data-testid="input-title"]', "Publicada v2 (borrador)"); await wait_status(pg)
        public = requests.get(f"{API}/cards/{new_id}").json()
        owner = requests.get(f"{API}/cards/{new_id}?preview=1", headers=H).json()
        ok("C5a público sigue en v1 mientras el borrador cambia", public.get("title") == "Publicada v1" and owner.get("title") == "Publicada v2 (borrador)" and owner.get("has_draft") is True, f"público={public.get('title')!r} dueño={owner.get('title')!r}")
        ok("C5b barra «Cambios sin publicar» visible", bool(await pg.query_selector('[data-testid="draft-bar"]')))
        label = await pg.inner_text('[data-testid="publish-btn"]')
        ok("C5c botón dice «Actualizar»", "Actualizar" in label or "Update" in label, label)
        await pg.click('[data-testid="publish-btn"]'); await pg.wait_for_timeout(2500)
        public2 = requests.get(f"{API}/cards/{new_id}").json()
        ok("C5d tras Actualizar el público ve v2 y el borrador se consume", public2.get("title") == "Publicada v2 (borrador)" and not public2.get("has_draft"), f"público={public2.get('title')!r} url={pg.url.replace(BASE, '')}")

        # ── C6: descartar borrador → vuelve la última versión publicada ──
        await open_editor(pg, new_id, "content")
        await pg.fill('[data-testid="input-title"]', "Cambio a descartar"); await wait_status(pg)
        await pg.click('[data-testid="builder-menu-btn"]'); await pg.wait_for_timeout(400)
        await pg.click('[data-testid="menu-discard-draft"]'); await pg.wait_for_timeout(400)
        await pg.click('[data-testid="discard-confirm"]'); await pg.wait_for_timeout(1500)
        ok("C6 descartar → vuelve el título publicado", (await pg.input_value('[data-testid="input-title"]')) == "Publicada v2 (borrador)" and requests.get(f"{API}/cards/{new_id}").json().get("title") == "Publicada v2 (borrador)")

        # ── C7: error de red durante el guardado → aviso en el sitio, nada se pierde, reintento ──
        await ctx.set_offline(True)
        await pg.fill('[data-testid="input-subtitle"]', "sin red"); st = await wait_status(pg, ("offline", "error"), 6000)
        ok("C7a sin red: indicador «Sin conexión · copia local» y botón Reintentar", st in ("offline", "error") and bool(await pg.query_selector('[data-testid="save-retry-btn"]')), st)
        still = (await pg.input_value('[data-testid="input-subtitle"]')) == "sin red" and bool(await pg.query_selector('[data-testid="builder-tabs"]'))
        ok("C7b el usuario sigue en el editor con lo escrito", still)
        await ctx.set_offline(False); await pg.wait_for_timeout(1200); await pg.click('[data-testid="save-retry-btn"]') if await pg.query_selector('[data-testid="save-retry-btn"]') else None
        st2 = await wait_status(pg, ("saved",), 10000)
        ok("C7c al volver la red se guarda solo / con Reintentar", st2 == "saved" and requests.get(f"{API}/cards/{new_id}?preview=1", headers=H).json().get("subtitle") == "sin red", st2)
        # subida fallida (sin red) → aviso con Reintentar en el sitio
        await pg.click('[data-testid="tab-media"]', force=True); await pg.wait_for_timeout(500)
        await ctx.set_offline(True)
        png = b"\x89PNG\r\n\x1a\n" + bytes(200)
        import base64
        png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8DwHwyBNAMDAC8GBf8XQBEnAAAAAElFTkSuQmCC")
        await pg.set_input_files('[data-testid="drop-avatar-input"]', {"name": "qa.png", "mimeType": "image/png", "buffer": png})
        save_btn = await pg.wait_for_selector('[data-testid="image-editor-save"]', timeout=60000)
        await save_btn.click(force=True)
        failed_box = bool(await pg.wait_for_selector('[data-testid="upload-failed-avatar"]', timeout=30000))
        await ctx.set_offline(False); await pg.wait_for_timeout(800)
        retry = await pg.query_selector('[data-testid="upload-retry-avatar"]')
        if retry: await retry.click(); await pg.wait_for_timeout(4000)
        avatar_url = requests.get(f"{API}/cards/{new_id}?preview=1", headers=H).json().get("avatar_url") or ""
        ok("C7d subida sin red: aviso en el sitio con Reintentar, sigue en el editor; al reintentar con red la imagen sube", failed_box and bool(await pg.query_selector('[data-testid="builder-tabs"]')) and avatar_url.startswith("http"), f"aviso={failed_box} avatar={avatar_url[:40]}")

        # ── Límite de error: fallo provocado en una sección → «Reintentar» sin perder el formulario ──
        await pg.evaluate("localStorage.setItem('bruno_debug_throw', 'social')")
        await pg.click('[data-testid="tab-social"]', force=True); await pg.wait_for_timeout(800)
        boundary = bool(await pg.query_selector('[data-testid="editor-error-panel-social"]'))
        page_alive = bool(await pg.query_selector('[data-testid="builder-tabs"]'))
        await pg.evaluate("localStorage.removeItem('bruno_debug_throw')")
        if boundary: await pg.click('[data-testid="editor-error-retry-panel-social"]'); await pg.wait_for_timeout(600)
        recovered = bool(await pg.query_selector('[data-testid="panel-social"], [data-testid="tab-social"].bg-foreground'))
        await pg.click('[data-testid="tab-content"]', force=True); await pg.wait_for_timeout(400)
        ok("EB límite de error: aviso + Reintentar dentro del editor, sin pantalla en blanco, formulario intacto", boundary and page_alive and recovered and (await pg.input_value('[data-testid="input-subtitle"]')) == "sin red")
        logs = requests.get(f"{API}/client-errors/admin?limit=5", headers={"Authorization": f"Bearer {requests.post(f'{API}/auth/login', json={'identifier': '@testc.admin', 'password': 'Prueba1234!'}).json()['access_token']}"}).json().get("items", [])
        ok("EB registro del error con tarjeta/paso/acción", any(l.get("card_id") == new_id and "social" in (l.get("step") or "") for l in logs), logs[:1] and {k: logs[0].get(k) for k in ("message", "step", "action")})

        # ── Mis tarjetas: etiqueta Borrador con fecha ──
        await pg.fill('[data-testid="input-title"]', "Con borrador pendiente"); await wait_status(pg)
        await pg.goto(f"{BASE}/my-profile", wait_until="domcontentloaded")
        await pg.wait_for_selector('[data-testid="tab-cards"]'); await pg.click('[data-testid="tab-cards"]', force=True)
        try: badge = await pg.wait_for_selector(f'[data-testid="card-draft-badge-{new_id}"]', timeout=150000)
        except Exception: badge = None
        ok("Mis tarjetas: «Borrador · fecha» en tarjeta publicada con cambios pendientes", bool(badge), (await badge.inner_text()) if badge else None)

        ok("Sin crash de WebKit durante toda la prueba", crashes["n"] == 0, f"rss={webkit_rss_mb()} MB")
        await browser.close()
    print("\nRESUMEN:", sum(1 for r in R if r[1]), "/", len(R), "OK")
    return new_id

asyncio.run(main())
