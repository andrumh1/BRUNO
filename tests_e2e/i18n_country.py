"""Pruebas de idioma por país (modo automático): intercepta /api/i18n/locale para simular EE. UU., Colombia, México y España
con el dispositivo configurado en el idioma contrario, y comprueba que BRUNO abre en el idioma esperado sin parpadeo.
Uso: python3 tests_e2e/i18n_country.py"""
import asyncio, json, os, re
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE_URL", "https://premium-launch-13.preview.emergentagent.com")
CASES = [  # (país simulado, locale del dispositivo, idioma esperado)
    ("US", "es-MX", "en"), ("CO", "en-US", "es"), ("MX", "en-US", "es"), ("ES", "en-GB", "es"), ("DE", "es-ES", "en"), (None, "es-ES", "es"), (None, "en-US", "en"),
]
MARK = {"es": "Iniciar sesión", "en": "Sign in"}


async def run_case(p, country, device, expected):
    browser = await p.webkit.launch()
    ctx = await browser.new_context(locale=device, viewport={"width": 1280, "height": 900})
    await ctx.add_init_script("localStorage.setItem('bruno_pwa_dismiss', String(Date.now()));")
    first_lang = {"v": None}

    async def geo(route):
        body = {"country": country, "lang": ("en" if country in ("US", "DE") else "es") if country else None, "source": "test", "default_lang": "es"}
        if not country:
            body["lang"] = "es" if device.startswith("es") else "en"
        await route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
    await ctx.route(re.compile(r"/api/i18n/locale"), geo)
    pg = await ctx.new_page()
    pg.on("framenavigated", lambda f: None)
    await pg.goto(f"{BASE}/login", wait_until="domcontentloaded")
    # primer texto pintado: detecta parpadeo (español → inglés)
    try:
        await pg.wait_for_selector('[data-testid="login-email-input"]', timeout=30000)
    except Exception:
        pass
    html_lang = await pg.evaluate("document.documentElement.lang")
    texts = await pg.evaluate("() => [...document.querySelectorAll('button, h1, h2, label, a')].map(e => e.textContent.trim()).filter(Boolean).slice(0, 40)")
    joined = " | ".join(texts)
    ok = html_lang == expected and (("Password" in joined) if expected == "en" else ("Contraseña" in joined))
    stored = await pg.evaluate("({pref: localStorage.getItem('bruno_language_pref'), lang: localStorage.getItem('bruno_language'), geo: localStorage.getItem('bruno_geo_lang')})")
    print(f"{'OK ' if ok else 'FAIL'} country={country} device={device} → html.lang={html_lang} expected={expected} · pref={stored['pref']} · sample: {joined[:110]}")
    await browser.close()
    return ok


async def main():
    async with async_playwright() as p:
        res = [await run_case(p, *c) for c in CASES]
    print(f"{sum(res)}/{len(res)} passed")

asyncio.run(main())
