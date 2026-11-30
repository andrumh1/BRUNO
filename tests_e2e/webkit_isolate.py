"""Aísla la causa del crash de WebKit en el editor: carga la tarjeta con distintas piezas desactivadas vía window flags/CSS."""
import asyncio, sys, json
sys.path.insert(0, '/app/tests_e2e')
from webkit_editor import BASE, IPHONE, login, webkit_rss_mb
from playwright.async_api import async_playwright

CID = sys.argv[1] if len(sys.argv) > 1 else "2f8c1773-2c9c-4427-9d93-4e34aa15bc7b"
PATH = sys.argv[2] if len(sys.argv) > 2 else f"/cards/{CID}/edit"
SCENARIOS = {
    "base": "",
    "sin_canvas": "window.__BRUNO_FORCE_STATIC__ = true;",
    "sin_video": "document.addEventListener('DOMContentLoaded', () => {}); const _p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function(){ this.removeAttribute('src'); this.load(); return Promise.resolve(); };",
    "sin_backdrop": "const s = document.createElement('style'); s.textContent = '* { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }'; document.addEventListener('DOMContentLoaded', () => document.head.appendChild(s));",
    "sin_animaciones_css": "const s = document.createElement('style'); s.textContent = '*, *::before, *::after { animation: none !important; transition: none !important; }'; document.addEventListener('DOMContentLoaded', () => document.head.appendChild(s));",
    "sin_shadowblur": "Object.defineProperty(CanvasRenderingContext2D.prototype, 'shadowBlur', { set(v) {}, get() { return 0; }, configurable: true });",
    "sin_composite": "const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'globalCompositeOperation'); Object.defineProperty(CanvasRenderingContext2D.prototype, 'globalCompositeOperation', { set(v) {}, get() { return 'source-over'; }, configurable: true });",
    "canvas_dpr1": "Object.defineProperty(window, 'devicePixelRatio', { get() { return 1; } });",
    "sin_raf": "window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 1000);",
    "sin_decor": "const s = document.createElement('style'); s.textContent = '.premium-sparkles, .premium-frame { display: none !important; }'; document.addEventListener('DOMContentLoaded', () => document.head.appendChild(s));",
    "sin_getcontext": "HTMLCanvasElement.prototype.getContext = function() { return null; };",
    "sin_ro": "window.ResizeObserver = undefined;",
    "sin_io": "window.IntersectionObserver = undefined;",
    "sin_mp4": "__ROUTE_ABORT_MP4__",
    "combo_sin_canvas_video_decor": "__COMBO__",
    "sin_filtros": "const s = document.createElement('style'); s.textContent = '* { filter: none !important; box-shadow: none !important; }'; document.addEventListener('DOMContentLoaded', () => document.head.appendChild(s));",
}


async def scenario(p, name, init, seconds=14):
    b = await p.webkit.launch(); ctx = await b.new_context(**IPHONE)
    if init == "__COMBO__":
        await ctx.route("**/*.mp4*", lambda r: r.abort())
        await ctx.add_init_script(SCENARIOS["sin_getcontext"] + SCENARIOS["sin_decor"])
    elif init == "__ROUTE_ABORT_MP4__":
        await ctx.route("**/*.mp4*", lambda r: r.abort())
    elif init:
        await ctx.add_init_script(init)
    pg = await ctx.new_page()
    ev = {"crash": 0, "err": []}
    pg.on("crash", lambda: ev.__setitem__("crash", ev["crash"] + 1)); pg.on("pageerror", lambda e: ev["err"].append(str(e)[:200]))
    await login(pg)
    await pg.goto(f"{BASE}{PATH}", wait_until="domcontentloaded")
    alive, peak, t_crash = True, 0, None
    for i in range(seconds):
        await pg.wait_for_timeout(1000)
        peak = max(peak, webkit_rss_mb())
        try:
            await pg.evaluate("1")
        except Exception:
            alive = False; t_crash = i + 1; break
    dom = {}
    if alive:
        try:
            dom = await pg.evaluate("({tabs: !!document.querySelector('[data-testid=\"builder-tabs\"]'), canvases: document.querySelectorAll('canvas').length, videos: document.querySelectorAll('video').length, mode: document.querySelector('[data-testid=\"premium-mode\"]')?.dataset.mode})")
        except Exception:
            alive = False
    print(f"{name:22s} → {'CRASH a los %ss' % t_crash if not alive else 'OK'} · pico RSS {peak} MB · {json.dumps(dom)} · errores {ev['err'][:1]}")
    await b.close()


async def main():
    async with async_playwright() as p:
        names = sys.argv[3].split(",") if len(sys.argv) > 3 else list(SCENARIOS)
        for n in names:
            await scenario(p, n, SCENARIOS[n])

asyncio.run(main())
