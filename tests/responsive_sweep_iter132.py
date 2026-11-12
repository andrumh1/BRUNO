# Responsive sweep (iteration 132): horizontal overflow, settings translate row, profile stats, dialogs at 320
import asyncio, json, os, sys
from playwright.async_api import async_playwright

BASE = [l.split("=", 1)[1].strip() for l in open("/app/frontend/.env") if l.startswith("REACT_APP_BACKEND_URL")][0].rstrip("/")
ROUTES = ["/feed", "/my-profile", "/edit-profile", "/settings", "/chat", "/notifications", "/compose", "/search",
          "/cards/new", "/c/d0f3a1ca-e2e9-4c0a-acba-c6dd46649a44", "/map", "/login", "/register"]
VIEWPORTS = [tuple(map(int, v.split("x"))) for v in (sys.argv[1].split(",") if len(sys.argv) > 1 else ["320x568", "390x844", "844x390", "1280x800"])]

JS = """() => {
  const vw = document.documentElement.clientWidth;
  const sw = document.documentElement.scrollWidth;
  const bad = [];
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.bottom < 0 || r.top > innerHeight * 6) continue;
    if (r.right > vw + 2 || r.left < -2) {
      let p = e, skip = false;
      while (p && p !== document.documentElement) {
        const cs = getComputedStyle(p);
        if (/(auto|scroll)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 2) { skip = true; break; }
        if ((cs.overflow === 'hidden' || cs.overflowX === 'hidden' || cs.overflowX === 'clip') && p.getBoundingClientRect().width < vw - 4) { skip = true; break; }
        if (cs.visibility === 'hidden' || cs.opacity === '0' || cs.display === 'none') { skip = true; break; }
        if (/blur/.test(cs.filter) || /blur-(2xl|3xl|xl)/.test(p.className && p.className.toString())) { skip = true; break; }
        p = p.parentElement;
      }
      if (skip) continue;
      const cs = getComputedStyle(e);
      if (cs.position === 'fixed' && (cs.opacity === '0' || cs.pointerEvents === 'none')) continue;
      bad.push({ tag: e.tagName.toLowerCase(), cls: (e.className && e.className.baseVal === undefined ? e.className : '').toString().slice(0, 80), tid: e.getAttribute('data-testid'), l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width) });
    }
  }
  return { vw, sw, pageOverflow: sw > vw + 2, count: bad.length, bad: bad.slice(0, 5) };
}"""

async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844})
        await ctx.add_init_script("try{sessionStorage.setItem('bruno-map-osm','1')}catch(e){}")
        page = await ctx.new_page()
        await page.goto(BASE + "/login"); await page.wait_for_timeout(3000)
        await page.fill('[data-testid="login-email-input"]', "viewerdos")
        await page.fill('[data-testid="login-password-input"]', "Test1234!")
        await page.click('[data-testid="login-submit"]')
        await page.wait_for_url(lambda u: "/login" not in u, timeout=20000)
        state = await ctx.storage_state()
        anon = await b.new_context()
        anon_page = await anon.new_page()
        for (w, h) in VIEWPORTS:
            for r in ROUTES:
                pg = anon_page if r in ("/login", "/register") else page
                await pg.set_viewport_size({"width": w, "height": h})
                try:
                    await pg.goto(BASE + r, wait_until="domcontentloaded", timeout=25000)
                except Exception as e:
                    out[f"{w}x{h} {r}"] = {"err": str(e)[:100]}; continue
                await pg.wait_for_timeout(3500)
                res = await pg.evaluate(JS)
                res["url"] = pg.url.replace(BASE, "")
                out[f"{w}x{h} {r}"] = res
                flag = "OVERFLOW" if res["pageOverflow"] or res["count"] else "ok"
                print(f"{w}x{h} {r} -> {res['url']} sw={res['sw']} vw={res['vw']} bad={res['count']} {flag} {res['bad'][:2] if res['count'] else ''}", flush=True)
                if w == 320 and r == "/settings":
                    sel = '[data-testid="setting-translate-language"]'
                    info = await pg.evaluate("""(sel) => { const row=document.querySelector(sel); if(!row) return null; row.scrollIntoView({block:'center'}); const rr=row.getBoundingClientRect();
                      const lab=[...row.querySelectorAll('span,p,label,div')].filter(e=>e.children.length===0 && e.textContent.trim().length>3)[0];
                      const s=row.querySelector('select,button[role=combobox],[role=combobox]')||row.querySelector('button');
                      const lr=lab?lab.getBoundingClientRect():null, sr=s?s.getBoundingClientRect():null;
                      return {row:[rr.left,rr.right,rr.height], label: lab&&lab.textContent.trim(), labelW: lr&&lr.width, labelH: lr&&lr.height, ctrl: sr&&[sr.left,sr.right,sr.width], ctrlTag: s&&s.tagName}; }""", sel)
                    print("  SETTINGS translate row:", info, flush=True)
                    await pg.screenshot(path="/tmp/audit/settings320.jpg", quality=40, type="jpeg")
                    out["settings320_translate"] = info
                if w == 320 and r == "/my-profile":
                    info = await pg.evaluate("""() => { const f=document.querySelector('[data-testid="my-followers-count"]'); if(!f) return null; const grid=f.parentElement.closest('.grid')||f.parentElement;
                      const cells=[...grid.children].map(c=>{const r=c.getBoundingClientRect(); const txt=[...c.querySelectorAll('*')].filter(e=>e.children.length===0); const ov=txt.map(t=>{const tr=t.getBoundingClientRect(); return [t.textContent.trim(), Math.round(tr.left), Math.round(tr.right), t.scrollWidth>t.clientWidth+1]}); return {l:Math.round(r.left), r:Math.round(r.right), txt: ov}});
                      return {gridCls: grid.className.toString().slice(0,80), cells}; }""")
                    print("  PROFILE stats:", json.dumps(info), flush=True)
                    out["profile320_stats"] = info
                    await pg.screenshot(path="/tmp/audit/profile320.jpg", quality=40, type="jpeg")
        await b.close()
    json.dump(out, open("/tmp/audit/report_iter132.json", "w"), indent=1)

asyncio.run(main())
