"""QA 155: activation bar / sheet for a paid type (oferta_trabajo) in ES and EN as @viewerdos; deletes draft; restores EN."""
import asyncio, sys
sys.argv = [sys.argv[0], "none"]
from qa155_register_editor import *  # noqa

async def run(b):
    ctx = await b.new_context(viewport={"width": 1280, "height": 900}, locale="en-US")
    await ctx.add_init_script("localStorage.setItem('bruno_pwa_dismiss', String(Date.now())); localStorage.setItem('bruno_tour_done','1');")
    pg = await ctx.new_page()
    await pg.goto(f"{BASE}/login"); await settle(pg)
    await pg.fill('[data-testid="login-email-input"]', "@viewerdos"); await pg.fill('[data-testid="login-password-input"]', "Test1234!"); await pg.keyboard.press("Enter")
    try: await pg.wait_for_url(lambda u: "/login" not in u, timeout=60000)
    except Exception: pass
    await settle(pg)
    card_ids = []
    for lang in ("es", "en"):
        await set_lang_settings(pg, lang)
        await pg.goto(f"{BASE}/cards/new"); await settle(pg)
        cat = pg.locator('[data-testid="card-type-catalog"]')
        print(lang, "CATALOG spanish lines:" if lang == "en" else "CATALOG:", (await spanish(pg, '[data-testid="card-type-catalog"]')) if lang == "en" else (await cat.inner_text()).replace("\n", " | ")[:200])
        await pg.locator('[data-testid="type-card-oferta_trabajo"]').first.click(); await settle(pg)
        if await pg.locator('[data-testid="use-style-btn"]').count():
            await pg.click('[data-testid="use-style-btn"]'); await settle(pg)
        await pg.wait_for_timeout(2500)
        print(lang, "URL", pg.url)
        print(lang, "TABS:", (await pg.locator('[data-testid="builder-tabs"]').inner_text()).replace("\n", " | "))
        bar = pg.locator('[data-testid="activation-bar"]')
        bt = await bar.inner_text() if await bar.count() else ""
        print(lang, "BAR:", bt)
        rep(f"activation bar {lang}", bool(bt) and (("Activar" in bt) if lang == "es" else ("Activate" in bt and not SP.search(bt))), bt)
        if await pg.locator('[data-testid="activation-bar-activate"]').count():
            await pg.click('[data-testid="activation-bar-activate"]'); await pg.wait_for_timeout(4000)
            sh = pg.locator('[data-testid="activation-sheet"]')
            st = await sh.inner_text() if await sh.count() else ""
            print(lang, "SHEET:", st.replace("\n", " | ")[:600])
            ok = bool(st) and ((not SP.search(st)) if lang == "en" else ("Activar" in st))
            rep(f"activation sheet {lang}", ok, str([l for l in st.split("\n") if SP.search(l)]) if lang == "en" else "")
            await pg.screenshot(path=f"{SS}/q155_activation_{lang}.jpg", quality=40, type="jpeg")
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(800)
        m = re.search(r"/cards/([0-9a-f-]{36})", pg.url)
        if m: card_ids.append(m.group(1))
    tok = await pg.evaluate("""async () => { const r = await fetch('/api/auth/session/restore', {method:'POST', credentials:'include'}); return (await r.json()).access_token; }""")
    for cid in card_ids:
        if cid == CARD: continue
        st = await pg.evaluate("""async ([t, id]) => (await fetch('/api/cards/' + id, {method:'DELETE', headers:{Authorization:'Bearer '+t}})).status""", [tok, cid])
        print("DELETE draft", cid, st)
    print("final pref", await pg.evaluate("localStorage.getItem('bruno_language_pref')"))
    await ctx.close()

async def main2():
    async with async_playwright() as p:
        b = await p.webkit.launch()
        try: await run(b)
        except Exception as e: rep("EXC", False, str(e)[:300])
        await b.close()
    print("SUMMARY", sum(1 for _, o in R if o), "/", len(R))
asyncio.run(main2())
