"""Auditoría responsive: recorre rutas clave en 3 viewports y reporta desbordes horizontales reales.
Uso: python3 /app/scripts/responsive_audit.py  (necesita playwright instalado: pip install playwright && playwright install chromium)"""
import asyncio, json, os, sys

from playwright.async_api import async_playwright

BASE = [l.split("=", 1)[1].strip() for l in open("/app/frontend/.env") if l.startswith("REACT_APP_BACKEND_URL=")][0]
USER, PWD = "viewerdos", "Test1234!"
ME = "3636b29b-ae7d-49c4-8a1e-2312500d0eeb"
ROUTES = ["/feed", f"/profile/{ME}", "/my-profile", "/edit-profile", "/settings", "/settings/notifications", "/settings/devices", "/settings/phone",
          "/search", "/chat", "/notifications", "/cards/new", "/c/d0f3a1ca-e2e9-4c0a-acba-c6dd46649a44", "/c/c30c6e48-3f80-4486-9d70-a99b9db523f3",
          "/marketplace", "/events", "/wallet", "/saved", "/compose", "/piup", "/premium", "/help", "/login", "/register", "/forgot-password", "/welcome"]
VIEWPORTS = {"mobile": (390, 844), "small": (320, 568), "landscape": (844, 390), "tablet": (768, 1024), "desktop": (1280, 800)}
if len(sys.argv) > 1:
    VIEWPORTS = {k: v for k, v in VIEWPORTS.items() if k in sys.argv[1].split(",")}
if len(sys.argv) > 2:
    ROUTES = sys.argv[2].split(",")

JS = """() => {
  const vw = document.documentElement.clientWidth;
  const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  const bad = [];
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.right > vw + 2 || r.left < -2) {
      // ignorar lo que vive dentro de un contenedor con scroll horizontal propio o está oculto/transformado fuera de pantalla a propósito
      let p = e, scrollable = false, hidden = false;
      while (p && p !== document.body) {
        const cs = getComputedStyle(p);
        if (/(auto|scroll)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 2) { scrollable = true; break; }
        // un clip de página completa (html/body/root con overflow hidden) NO cuenta: el contenido se corta de verdad
        const isPageClip = p.getBoundingClientRect().width >= vw - 4;
        if ((cs.overflow === 'hidden' || cs.overflowX === 'hidden') && !isPageClip) { hidden = true; break; }
        if (cs.visibility === 'hidden' || cs.opacity === '0') { hidden = true; break; }
        p = p.parentElement;
      }
      if (scrollable || hidden) continue;
      const cs = getComputedStyle(e);
      if (cs.position === 'fixed' && (cs.opacity === '0' || cs.pointerEvents === 'none')) continue;
      bad.push({ tag: e.tagName.toLowerCase(), cls: (e.className && e.className.baseVal === undefined ? e.className : '').toString().slice(0, 70), tid: e.getAttribute('data-testid'), right: Math.round(r.right), left: Math.round(r.left), w: Math.round(r.width) });
    }
  }
  return { vw, sw, pageOverflow: sw > vw + 2, bad: bad.slice(0, 6), count: bad.length };
}"""


async def main():
    out = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for name, (w, h) in VIEWPORTS.items():
            ctx = await browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, is_mobile=name == "mobile", has_touch=name != "desktop")
            page = await ctx.new_page()
            await page.goto(BASE + "/login", wait_until="domcontentloaded")
            await page.wait_for_selector('[data-testid="login-email-input"]', timeout=15000)
            await page.fill('[data-testid="login-email-input"]', USER)
            await page.fill('[data-testid="login-password-input"]', PWD)
            await page.click('button[type="submit"]', force=True)
            await page.wait_for_timeout(3000)
            for route in ROUTES:
                try:
                    await page.goto(BASE + route, wait_until="domcontentloaded")
                    await page.wait_for_timeout(2500)
                    res = await page.evaluate(JS)
                    out[f"{name} {route}"] = res
                    flag = "OVERFLOW" if (res["pageOverflow"] or res["count"]) else "ok"
                    print(f"[{name}] {route}: {flag} page={res['sw']}/{res['vw']} bad={res['count']} {json.dumps(res['bad'][:3], ensure_ascii=False) if res['count'] else ''}")
                    if res["pageOverflow"] or res["count"]:
                        os.makedirs("/tmp/audit", exist_ok=True)
                        await page.screenshot(path=f"/tmp/audit/{name}_{route.strip('/').replace('/', '_') or 'root'}.jpg", quality=35, type="jpeg")
                except Exception as e:  # noqa: BLE001
                    print(f"[{name}] {route}: ERROR {str(e)[:80]}")
            await ctx.close()
        await browser.close()
    json.dump(out, open("/tmp/audit/report.json", "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
