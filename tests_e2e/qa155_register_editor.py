"""QA iteration 155: register in EN, editor + activation bar in ES/EN; owner editor all tabs in EN."""
import asyncio, os, random, re, json, sys
from playwright.async_api import async_playwright

BASE = "https://premium-launch-13.preview.emergentagent.com"
CARD = "b8aefd68-4cc9-40fc-a8e3-188bfa460e4e"
SS = "/app/.screenshots"
SP = re.compile(r"[áéíóúñ¿¡]|\b(Guardar|Cancelar|Activar|Tarjeta|tarjeta|Contacto|Diseño|Estilo|Contenido|Enlaces|Subtarjetas|Ajustes|Publicar|Vista previa|Nombre|Correo|Teléfono|Siguiente|Atrás|Elige|para|con|del|los|las|una)\b")
R = []
RND = random.randint(10000, 99999)
UNAME = f"qa_i18n_{RND}"
EMAIL = f"test_qa_i18n_{RND}@example.com"
PWD = "Prueba1234!"


def rep(name, ok, extra=""):
    R.append((name, ok)); print(("PASS " if ok else "FAIL ") + name, extra, flush=True)


async def settle(pg):
    await pg.wait_for_timeout(1200)
    try: await pg.wait_for_selector('[data-testid="bruno-loader"]', state="detached", timeout=25000)
    except Exception: pass
    await pg.wait_for_timeout(800)


async def spanish(pg, sel="body"):
    txt = await pg.locator(sel).first.inner_text()
    lines = {l.strip() for l in txt.split("\n") if l.strip()}
    return sorted(l[:80] for l in lines if SP.search(l) and l not in ("Español",))


async def set_lang_settings(pg, lang):
    await pg.goto(f"{BASE}/settings"); await settle(pg)
    await pg.locator("text=/^(Appearance|Apariencia)$/").first.click(); await pg.wait_for_timeout(800)
    await pg.locator(f'[data-testid="setting-language"] [data-testid="language-option-{lang}"]').click()
    await pg.wait_for_timeout(4000); await settle(pg)


async def register_flow(b):
    ctx = await b.new_context(viewport={"width": 1280, "height": 900}, locale="en-US")
    await ctx.add_init_script("localStorage.setItem('bruno_pwa_dismiss', String(Date.now())); localStorage.setItem('bruno_tour_done','1');")
    pg = await ctx.new_page()
    toasts = []
    await pg.goto(f"{BASE}/register"); await settle(pg)
    await pg.click('[data-testid="language-option-en"]'); await settle(pg)
    print("REGISTER SPANISH LINES:", await spanish(pg))
    ph = {t: await pg.get_attribute(f'[data-testid="{t}"]', "placeholder") for t in ("register-name-input", "register-email-input", "register-username-input", "register-password-input")}
    print("placeholders:", ph)
    await pg.fill('[data-testid="register-name-input"]', "TEST QA i18n")
    await pg.fill('[data-testid="register-email-input"]', EMAIL)
    await pg.fill('[data-testid="register-username-input"]', UNAME)
    await pg.fill('[data-testid="register-password-input"]', PWD)
    await pg.wait_for_timeout(1500)
    hint = await pg.locator('[data-testid="register-username-hint"]').inner_text() if await pg.locator('[data-testid="register-username-hint"]').count() else ""
    print("username hint:", hint)
    c = pg.locator('[data-testid="register-legal-consent"]')
    if await c.count():
        try: await c.check()
        except Exception: await c.click()
    await pg.click('[data-testid="register-submit"]')
    await pg.wait_for_timeout(2500)
    toasts = await pg.evaluate("[...document.querySelectorAll('[data-sonner-toast]')].map(e=>e.innerText)")
    print("TOASTS:", toasts)
    try: await pg.wait_for_url(lambda u: "/register" not in u, timeout=30000)
    except Exception: pass
    await settle(pg)
    err = await pg.locator('[data-testid="register-error"]').inner_text() if await pg.locator('[data-testid="register-error"]').count() else ""
    rep("register success", "/register" not in pg.url, f"{pg.url} {err}")
    rep("register toast English", toasts and not any(SP.search(t) for t in toasts), str(toasts))
    print("POST-REGISTER SPANISH:", pg.url, await spanish(pg))
    await pg.screenshot(path=f"{SS}/q155_after_register.jpg", quality=40, type="jpeg")
    # switch to ES and open the editor
    await set_lang_settings(pg, "es")
    rep("switched to ES", await pg.evaluate("localStorage.getItem('bruno_language_pref')") == "es")
    await pg.goto(f"{BASE}/cards/new"); await settle(pg)
    cat = await pg.locator('[data-testid="card-type-catalog"]').inner_text() if await pg.locator('[data-testid="card-type-catalog"]').count() else ""
    print("CATALOG ES head:", cat.replace("\n", " | ")[:300])
    tile = pg.locator('[data-testid="type-card-oferta_trabajo"]')
    rep("oferta_trabajo tile", await tile.count() > 0)
    await tile.first.click(); await settle(pg)
    if await pg.locator('[data-testid="use-style-btn"]').count():
        await pg.click('[data-testid="use-style-btn"]'); await settle(pg)
    tabs = await pg.locator('[data-testid="builder-tabs"]').inner_text()
    print("TABS ES:", tabs.replace("\n", " | "))
    bar = pg.locator('[data-testid="activation-bar"]')
    bar_es = await bar.inner_text() if await bar.count() else ""
    print("ACT BAR ES:", bar_es)
    rep("activation bar ES present", bool(bar_es) and "Activar" in bar_es)
    if await pg.locator('[data-testid="activation-bar-activate"]').count():
        await pg.click('[data-testid="activation-bar-activate"]'); await pg.wait_for_timeout(3500)
        sh = pg.locator('[data-testid="activation-sheet"]')
        st = await sh.inner_text() if await sh.count() else ""
        print("ACT SHEET ES:", st.replace("\n", " | ")[:500])
        await pg.screenshot(path=f"{SS}/q155_activation_es.jpg", quality=40, type="jpeg")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(800)
    card_url = pg.url
    print("card url", card_url)
    await set_lang_settings(pg, "en")
    await pg.goto(card_url); await settle(pg)
    if await pg.locator('[data-testid="use-style-btn"]').count():
        await pg.click('[data-testid="use-style-btn"]'); await settle(pg)
    tabs_en = await pg.locator('[data-testid="builder-tabs"]').inner_text() if await pg.locator('[data-testid="builder-tabs"]').count() else ""
    print("TABS EN:", tabs_en.replace("\n", " | "))
    bar_en = await bar.inner_text() if await bar.count() else ""
    print("ACT BAR EN:", bar_en)
    rep("activation bar EN", bool(bar_en) and "Activate" in bar_en and not SP.search(bar_en), bar_en)
    if await pg.locator('[data-testid="activation-bar-activate"]').count():
        await pg.click('[data-testid="activation-bar-activate"]'); await pg.wait_for_timeout(3500)
        sh = pg.locator('[data-testid="activation-sheet"]')
        st = await sh.inner_text() if await sh.count() else ""
        print("ACT SHEET EN:", st.replace("\n", " | ")[:500])
        rep("activation sheet EN", bool(st) and not SP.search(st), str([l for l in st.split("\n") if SP.search(l)]))
        await pg.screenshot(path=f"{SS}/q155_activation_en.jpg", quality=40, type="jpeg")
    # cleanup: delete account (deletes its draft cards)
    tok = await pg.evaluate("""async () => { const r = await fetch('/api/auth/session/restore', {method:'POST', credentials:'include'}); return (await r.json()).access_token; }""")
    res = await pg.evaluate("""async ([t, p]) => { const r = await fetch('/api/profile/delete-account', {method:'DELETE', headers:{'Content-Type':'application/json', Authorization:'Bearer '+t}, body: JSON.stringify({password:p, confirm_text:'ELIMINAR MI CUENTA'})}); return r.status + ' ' + (await r.text()).slice(0,150); }""", [tok, PWD])
    print("DELETE ACCOUNT:", res)
    await ctx.close()


async def owner_editor_tabs(b):
    ctx = await b.new_context(viewport={"width": 1280, "height": 900}, locale="en-US")
    await ctx.add_init_script("localStorage.setItem('bruno_pwa_dismiss', String(Date.now())); localStorage.setItem('bruno_tour_done','1'); localStorage.setItem('bruno_language_pref','en');")
    pg = await ctx.new_page()
    await pg.goto(f"{BASE}/login"); await settle(pg)
    await pg.fill('[data-testid="login-email-input"]', "@viewerdos"); await pg.fill('[data-testid="login-password-input"]', "Test1234!"); await pg.keyboard.press("Enter")
    try: await pg.wait_for_url(lambda u: "/login" not in u, timeout=60000)
    except Exception: pass
    await pg.goto(f"{BASE}/cards/{CARD}/edit"); await settle(pg)
    ids = await pg.evaluate("[...document.querySelectorAll('[data-testid=builder-tabs] [data-testid^=tab-]')].map(e=>e.dataset.testid)")
    print("TABS:", ids, (await pg.locator('[data-testid="builder-tabs"]').inner_text()).replace("\n", " | "))
    out = {}
    for t in ids:
        await pg.click(f'[data-testid="{t}"]'); await pg.wait_for_timeout(1800)
        sel = "div.lg\\:overflow-y-auto"
        try: s = await spanish(pg, sel)
        except Exception: s = await spanish(pg)
        out[t] = s
        print(f"{t}: {s}")
    json.dump(out, open("/tmp/editor_tabs_es.json", "w"), ensure_ascii=False, indent=1)
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.webkit.launch()
        for f in (register_flow, owner_editor_tabs):
            if len(sys.argv) > 1 and f.__name__ not in sys.argv[1:]: continue
            try: await f(b)
            except Exception as e: rep(f.__name__ + " EXC", False, str(e)[:300])
        await b.close()
    print("SUMMARY", sum(1 for _, o in R if o), "/", len(R))

asyncio.run(main())
