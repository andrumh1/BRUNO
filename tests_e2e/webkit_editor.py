"""Reproducción del fallo del editor en WebKit (motor de Safari/WKWebView) con emulación iPhone.
Uso: python3 tests_e2e/webkit_editor.py <card_id> [vueltas]
Mide la memoria RSS del proceso WebContent de WebKit mientras recorre todas las pestañas del editor,
abre la vista previa móvil y detecta crash/pageerror/parpadeos (remontajes del editor)."""
import asyncio, os, subprocess, sys, time, json
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE_URL", "https://premium-launch-13.preview.emergentagent.com")
USER, PASS = os.environ.get("QA_USER", "@viewerdos"), os.environ.get("QA_PASS", "Test1234!")
IPHONE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True,
              user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1")
TABS = ["content", "media", "social", "design", "components", "effects", "type", "subcards"]


def webkit_rss_mb():
    """Suma RSS (MB) de los procesos WebKitWebProcess (contenido) en ejecución."""
    try:
        out = subprocess.check_output(["bash", "-c", "ps -eo rss,comm,args | grep -i 'WebKitWebProcess\\|WebProcess' | grep -v grep"], text=True)
    except subprocess.CalledProcessError:
        return 0
    return round(sum(int(l.split()[0]) for l in out.strip().splitlines() if l.split()) / 1024, 1)


async def block_heavy_media(ctx, allow=("mov_bbb.mp4", "flower.mp4")):
    """WebKit headless decodifica video por software y bloquea el hilo principal (reels/historias del shell de la app):
    se abortan los videos salvo los de la tarjeta bajo prueba. En un iPhone real el decodificado es por hardware."""
    async def handler(route):
        url = route.request.url
        if any(a in url for a in allow): await route.continue_()
        else: await route.abort()
    await ctx.route(lambda u: any(x in u for x in (".mp4", ".webm", ".m3u8", ".mov", "/video/upload/")), handler)


async def login(pg):
    await block_heavy_media(pg.context)
    await pg.goto(f"{BASE}/login", wait_until="domcontentloaded")
    await pg.wait_for_selector('[data-testid="login-email-input"]', timeout=30000)
    await pg.fill('[data-testid="login-email-input"]', USER)
    await pg.fill('[data-testid="login-password-input"]', PASS)
    await pg.keyboard.press("Enter")
    try: await pg.wait_for_url(lambda u: "/login" not in u, timeout=120000)
    except Exception: pass
    await pg.wait_for_timeout(1500)
    for _ in range(3):
        try: await pg.evaluate("localStorage.setItem('bruno_pwa_dismiss', String(Date.now()))"); break
        except Exception: await pg.wait_for_timeout(1500)  # el aviso «Instala BRUNO» no debe tapar la barra del editor en las pruebas


async def run(card_id, rounds=3):
    async with async_playwright() as p:
        browser = await p.webkit.launch()
        ctx = await browser.new_context(**IPHONE)
        pg = await ctx.new_page()
        events = {"crash": 0, "pageerror": [], "console_err": []}
        pg.on("crash", lambda: events.__setitem__("crash", events["crash"] + 1))
        pg.on("pageerror", lambda e: events["pageerror"].append(str(e)[:200]))
        pg.on("console", lambda m: events["console_err"].append(m.text[:160]) if m.type == "error" else None)
        await login(pg)
        print("rss after login MB:", webkit_rss_mb())
        for _try in range(3):
            try: await pg.goto(f"{BASE}/cards/{card_id}/edit", wait_until="domcontentloaded"); break
            except Exception: await pg.wait_for_timeout(3000)
        await pg.wait_for_selector('[data-testid="builder-tabs"]', timeout=150000)
        await pg.wait_for_timeout(2500)
        mounts0 = await pg.evaluate("window.__brunoEditorMounts || 0")
        samples = []
        for r in range(rounds):
            for tab in TABS:
                el = await pg.query_selector(f'[data-testid="tab-{tab}"]')
                if not el:
                    continue
                await el.click(force=True)
                await pg.wait_for_timeout(700)
                if tab == "design":  # abrir la vista previa móvil (plantilla animada + videos)
                    btn = await pg.query_selector('[data-testid="mobile-preview-btn"]')
                    if btn:
                        await btn.click(force=True); await pg.wait_for_timeout(2500)
                        n = await pg.evaluate("({canvas: document.querySelectorAll('canvas').length, video: document.querySelectorAll('video').length, cards: document.querySelectorAll('[data-card-renderer]').length})")
                        samples.append({"round": r, "tab": tab, "preview": n, "rss": webkit_rss_mb()})
                        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(600)
                samples.append({"round": r, "tab": tab, "rss": webkit_rss_mb(), "blank": await pg.evaluate("document.body.innerText.trim().length < 20")})
            print(f"round {r+1}: rss={webkit_rss_mb()} MB · crash={events['crash']} · pageerrors={len(events['pageerror'])}")
        mounts1 = await pg.evaluate("window.__brunoEditorMounts || 0")
        print(json.dumps({"samples": samples, "crash": events["crash"], "pageerror": events["pageerror"][:3], "console_err": events["console_err"][:3], "editor_remounts": mounts1 - mounts0,
                          "dom": await pg.evaluate("({canvas: document.querySelectorAll('canvas').length, video: document.querySelectorAll('video').length, cards: document.querySelectorAll('[data-card-renderer]').length})")}, indent=1, ensure_ascii=False))
        await browser.close()


if __name__ == "__main__":
    asyncio.run(run(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 3))
