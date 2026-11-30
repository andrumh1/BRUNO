"""QA iteration 155: language pill on /login, settings<->profile sync, public card in EN, sheet X, booking tz, /validar QR."""
import asyncio, os, sys
from playwright.async_api import async_playwright

BASE = "https://premium-launch-13.preview.emergentagent.com"
CARD = "b8aefd68-4cc9-40fc-a8e3-188bfa460e4e"
SS = "/app/.screenshots"
os.makedirs(SS, exist_ok=True)
R = []


def rep(name, ok, extra=""):
    R.append((name, ok)); print(("PASS " if ok else "FAIL ") + name, extra, flush=True)


async def settle(pg):
    await pg.wait_for_timeout(1200)
    try: await pg.wait_for_selector('[data-testid="bruno-loader"]', state="detached", timeout=20000)
    except Exception: pass
    await pg.wait_for_timeout(800)


async def body(pg):
    return await pg.inner_text("body")


async def pref(pg):
    return await pg.evaluate("localStorage.getItem('bruno_language_pref')")


async def login_page_tests(b):
    ctx = await b.new_context(viewport={"width": 1280, "height": 900}, locale="en-US")
    await ctx.add_init_script("localStorage.setItem('bruno_pwa_dismiss', String(Date.now()));")
    pg = await ctx.new_page()
    await pg.goto(f"{BASE}/login"); await settle(pg)
    pill = pg.locator('[data-testid="language-pill"]').first
    rep("login pill visible", await pill.is_visible())
    for o in ("auto", "es", "en"):
        rep(f"option {o}", await pg.locator(f'[data-testid="language-option-{o}"]').count() > 0)
    print("initial pref:", await pref(pg), "| has Password:", "Password" in await body(pg))
    await pg.click('[data-testid="language-option-es"]'); await settle(pg)
    t = await body(pg); rep("ES -> Contraseña", "Contraseña" in t)
    await pg.click('[data-testid="language-option-en"]'); await settle(pg)
    t = await body(pg); rep("EN -> Password", "Password" in t and "Contraseña" not in t)
    await pg.reload(); await settle(pg)
    rep("EN persists after reload", "Password" in await body(pg) and await pref(pg) == "en", await pref(pg))
    await pg.click('[data-testid="language-option-auto"]'); await settle(pg)
    rep("AUTO (US) -> English", "Password" in await body(pg) and await pref(pg) == "auto", await pref(pg))
    await pg.click('[data-testid="language-option-es"]'); await settle(pg)
    rep("ES again -> Contraseña", "Contraseña" in await body(pg) and await pref(pg) == "es")
    await pg.screenshot(path=f"{SS}/q155_login_es.jpg", quality=40, type="jpeg")
    await ctx.close()


async def public_card_tests(b):
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, locale="en-US", timezone_id="Europe/Madrid")
    await ctx.add_init_script("localStorage.setItem('bruno_pwa_dismiss', String(Date.now()));")
    pg = await ctx.new_page()
    await pg.goto(f"{BASE}/c/{CARD}"); await settle(pg)
    await pg.wait_for_timeout(2000)
    blk = pg.locator('[data-testid="card-subcards-block"]')
    try: await blk.scroll_into_view_if_needed(timeout=8000)
    except Exception: pass
    btxt = await blk.inner_text() if await blk.count() else ""
    print("SUBCARDS BLOCK:", btxt.replace("\n", " | ")[:600])
    rep("public block EN 'Get my coupon'", "Get my coupon" in btxt or "Get coupon" in btxt)
    rep("public block EN 'Book'", "Book" in btxt)
    el = pg.locator('[data-testid="subcard-cta-reservas"]'); await el.scroll_into_view_if_needed(); await el.click(); await pg.wait_for_timeout(2500)
    sh = pg.locator('[data-testid="subcard-sheet-reservas"]')
    stxt = await sh.inner_text()
    print("COUPON SHEET:", stxt.replace("\n", " | ")[:500])
    rep("guest form EN", "What's your name" in stxt or "What’s your name" in stxt, "")
    ph = [await pg.get_attribute('[data-testid="guest-name"]', "placeholder"), await pg.get_attribute('[data-testid="guest-phone"]', "placeholder")]
    rep("guest placeholders EN", ph[0] == "Name" and ph[1] and ph[1].startswith("Phone"), str(ph))
    # count close buttons in the sheet
    n_close = await pg.evaluate("""() => { const s = document.querySelector('[data-testid="subcard-sheet-reservas"]'); if (!s) return -1;
        return [...s.querySelectorAll('button')].filter(b => b.querySelector('svg.lucide-x') || /close|cerrar/i.test(b.getAttribute('aria-label')||'') || /^(close|cerrar)$/i.test((b.innerText||'').trim()) || b.querySelector('.sr-only')?.innerText.match(/close|cerrar/i)).length; }""")
    rep("exactly one close X", n_close == 1 and await pg.locator('[data-testid="subcard-sheet-close"]').count() == 1, f"n={n_close}")
    lb = pg.locator('[data-testid="guest-login-link"]')
    box_info = await lb.evaluate("""el => { const svg = el.querySelector('svg'); const r = el.getBoundingClientRect(); const s = svg.getBoundingClientRect(); const sp = document.createRange(); sp.selectNodeContents(el); const rects = [...sp.getClientRects()]; const tops = new Set(rects.map(x => Math.round(x.top))); return {h: r.height, svgTop: s.top - r.top, svgH: s.height, lines: tops.size, text: el.innerText}; }""")
    rep("login button icon inline", box_info["h"] <= 48 and box_info["lines"] <= 2, str(box_info))
    await pg.screenshot(path=f"{SS}/q155_coupon_sheet.jpg", quality=40, type="jpeg")
    sh = pg.locator('[data-testid="subcard-sheet-reservas"]')
    print("BOOK SHEET:", (await sh.inner_text()).replace("\n", " | ")[:400])
    if await pg.locator('[data-testid="guest-name"]').count():
        await pg.fill('[data-testid="guest-name"]', "TEST_tz ui"); await pg.fill('[data-testid="guest-phone"]', "+573009998877")
        await pg.click('[data-testid="guest-continue"]'); await pg.wait_for_timeout(1000)
    tz = pg.locator('[data-testid="booking-tz"]')
    rep("booking tz hint", await tz.count() > 0 and "Bogota" in await tz.inner_text(), await tz.inner_text() if await tz.count() else "")
    import datetime, random
    d = (datetime.date.today() + datetime.timedelta(days=50 + random.randint(0, 200))).isoformat()
    await pg.fill('[data-testid="booking-when"]', f"{d}T10:30")
    await pg.click('[data-testid="flow-booking-btn"]'); await pg.wait_for_timeout(2500)
    lst = pg.locator('[data-testid="booking-list"]')
    ltxt = await lst.inner_text() if await lst.count() else ""
    print("BOOK LIST:", ltxt.replace("\n", " | "))
    rep("booking list shows 10:30 (Bogota)", "10:30" in ltxt and "Bogota" in ltxt)
    await pg.screenshot(path=f"{SS}/q155_booking.jpg", quality=40, type="jpeg")
    # cleanup: cancel our booking(s)
    while await pg.locator('[data-testid="booking-cancel"]').count():
        pg.once("dialog", lambda dlg: asyncio.ensure_future(dlg.accept()))
        await pg.locator('[data-testid="booking-cancel"]').first.click(); await pg.wait_for_timeout(1500)
        if await pg.locator('[data-testid="booking-cancel"]').count() and await pg.locator('[data-testid="booking-cancel"]').first.is_visible() is False: break
        break
    print("after cancel:", (await lst.inner_text() if await lst.count() else "").replace("\n", " | "))
    await ctx.close()


async def open_appearance(pg):
    await pg.locator("text=/^(Appearance|Apariencia)$/").first.click(); await pg.wait_for_timeout(1200)


async def logged_tests(b):
    ctx = await b.new_context(viewport={"width": 1280, "height": 900}, locale="en-US")
    await ctx.add_init_script("localStorage.setItem('bruno_pwa_dismiss', String(Date.now())); localStorage.setItem('bruno_tour_done','1');")
    pg = await ctx.new_page()
    await pg.goto(f"{BASE}/login"); await settle(pg)
    await pg.fill('[data-testid="login-email-input"]', "@viewerdos"); await pg.fill('[data-testid="login-password-input"]', "Test1234!")
    await pg.keyboard.press("Enter")
    try: await pg.wait_for_url(lambda u: "/login" not in u, timeout=60000)
    except Exception: pass
    await settle(pg); print("after login", pg.url, "pref", await pref(pg))
    await pg.goto(f"{BASE}/settings"); await settle(pg); await open_appearance(pg)
    sl = pg.locator('[data-testid="setting-language"]')
    rep("settings language block", await sl.count() > 0)
    await sl.locator('[data-testid="language-option-es"]').click(); await pg.wait_for_timeout(4000); await settle(pg)
    t = await body(pg)
    rep("settings ES -> Spanish UI", "Idioma" in t or "Ajustes" in t or "Configuración" in t, await pref(pg))
    await pg.goto(f"{BASE}/my-profile"); await settle(pg)
    await pg.click('[data-testid="profile-settings-btn"]'); await pg.wait_for_timeout(1000)
    tg = pg.locator('[data-testid="profile-language-toggle"]')
    es_sel = await tg.locator('[data-testid="language-option-es"]').get_attribute("aria-checked")
    rep("profile pill shows ES selected", es_sel == "true", str(es_sel))
    await tg.locator('[data-testid="language-option-en"]').click(); await pg.wait_for_timeout(4000); await settle(pg)
    await pg.goto(f"{BASE}/settings"); await settle(pg); await open_appearance(pg)
    en_sel = await pg.locator('[data-testid="setting-language"] [data-testid="language-option-en"]').get_attribute("aria-checked")
    t = await body(pg)
    rep("settings shows EN selected + English UI", en_sel == "true" and "Language" in t, str(en_sel))
    await pg.screenshot(path=f"{SS}/q155_settings_en.jpg", quality=40, type="jpeg")
    # persistence: new page in same context
    pg2 = await ctx.new_page(); await pg.close()
    await pg2.goto(f"{BASE}/settings"); await settle(pg2); await open_appearance(pg2)
    rep("EN persists after reopening", await pref(pg2) == "en" and "Language" in await body(pg2))
    # /validar
    await pg2.goto(f"{BASE}/validar"); await settle(pg2)
    btn = pg2.locator('[data-testid="qr-scan-btn"]')
    rep("qr-scan-btn present", await btn.count() > 0, await btn.first.inner_text() if await btn.count() else "")
    errs = []
    pg2.on("pageerror", lambda e: errs.append(str(e)))
    if await btn.count():
        await btn.first.click(); await pg2.wait_for_timeout(3000)
        er = pg2.locator('[data-testid="qr-scan-error"]')
        rep("qr-scan-error shown (no camera)", await er.count() > 0, (await er.first.inner_text()) if await er.count() else "")
    rep("no page crash", not errs and await pg2.locator('[data-testid="validate-code-input"]').count() > 0, str(errs))
    await pg2.fill('[data-testid="validate-code-input"]', "CUP-NOPE00")
    await pg2.click('[data-testid="validate-code-btn"]'); await pg2.wait_for_timeout(2500)
    v = await pg2.locator('[data-testid="code-validator"]').inner_text()
    print("VALIDATOR:", v.replace("\n", " | "))
    rep("typed code validated (EN not found msg)", "not found" in v.lower(), "")
    await pg2.screenshot(path=f"{SS}/q155_validar.jpg", quality=40, type="jpeg")
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.webkit.launch()
        for f in (login_page_tests, public_card_tests, logged_tests):
            if len(sys.argv) > 1 and f.__name__ not in sys.argv[1:]: continue
            try: await f(b)
            except Exception as e: rep(f.__name__ + " EXC", False, str(e)[:300])
        await b.close()
    print("SUMMARY", sum(1 for _, o in R if o), "/", len(R))

asyncio.run(main())
