"""Auditoría de localización: abre BRUNO en inglés (pref manual "en") y lista, por pantalla, los textos visibles que siguen en español.
Uso: python3 tests_e2e/i18n_audit.py [--public-only] [routes...]  → escribe /app/memory/patches/i18n_audit.json"""
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE_URL", "https://premium-launch-13.preview.emergentagent.com")
USER, PASS = os.environ.get("QA_USER", "@viewerdos"), os.environ.get("QA_PASS", "Test1234!")
CARD = os.environ.get("QA_CARD", "b8aefd68-4cc9-40fc-a8e3-188bfa460e4e")
PUBLIC = ["/welcome", "/login", "/register", "/forgot-password", f"/c/{CARD}", "/pricing", "/help", "/contact", "/privacy", "/terms"]
PRIVATE = ["/feed", "/my-profile", "/settings", "/settings/notifications", "/settings/devices", "/edit-profile", "/notifications", "/chat", "/map", "/mall", "/mall/cart",
           "/marketplace", "/search", "/reels", "/lives", "/dashboard", "/cards/examples", "/cards/new", f"/cards/{CARD}/edit", "/wallet", "/octo", "/validar", "/mis-subtarjetas", "/premium", "/analytics", "/camera", "/compose", "/saved", "/albums", "/purchases", "/earnings", "/points", "/nfc/activate", "/piup"]
SPANISH = re.compile(r"[áéíóúñ¿¡]|\b(el|la|los|las|del|una|para|con|sin|por|que|pero|también|aquí|ahora|hoy|este|esta|esto|nuevo|nueva|ver|crear|guardar|cancelar|cerrar|abrir|buscar|enviar|compartir|seguir|cargando|publicar|editar|eliminar|borrar|añadir|agregar|elegir|activar|iniciar|cuenta|correo|contraseña|tarjeta|tarjetas|perfil|mensaje|mensajes|notificaciones|ajustes|configuración|tienda|tiendas|pedido|pedidos|hola|gracias|puedes|tienes|tus|mis|nosotros|contacto|inicio|regalos|regalo|premio|semana|día|días|historias|publicaciones|seguidores|siguiendo|comentarios|comentar|vistas|explorar|en vivo|mapa|cerca|desde|hasta|todavía|aún|sólo|solo|más|menos|otro|otra|otros|otras|cada|todos|todas|algo|nada|nadie|siempre|nunca|donde|dónde|cuando|cuándo|como|cómo|porque|por qué|entre|sobre|bajo|tras|según|hacia|ante)\b", re.I)
IGNORE = re.compile(r"^(BRUNO|OVC|Octo|MALL|PIUP|Reels?|Lives?|@\w+|#\w+|[\d\s.,:%/€$+\-·—–()]+|[A-Z]{2,})$")


async def collect(pg):
    return await pg.evaluate("""() => {
      const out = new Set(); const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const vis = (el) => { if (!el) return false; const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && el.closest('script,style,noscript,[aria-hidden="true"] svg') === null; };
      let n; while ((n = walker.nextNode())) { const t = n.textContent.replace(/\\s+/g, ' ').trim(); if (t.length >= 2 && t.length <= 200 && vis(n.parentElement)) out.add(t); }
      for (const el of document.querySelectorAll('[placeholder],[title],[aria-label]')) { for (const a of ['placeholder','title','aria-label']) { const v = el.getAttribute(a); if (v && v.trim().length >= 2) out.add(v.trim()); } }
      return [...out];
    }""")


async def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    routes = args or (PUBLIC + ([] if "--public-only" in sys.argv else PRIVATE))
    report = {}
    async with async_playwright() as p:
        browser = await p.webkit.launch()
        ctx = await browser.new_context(viewport={"width": 1280, "height": 900}, locale="en-US")
        await ctx.add_init_script("localStorage.setItem('bruno_language_pref','en'); localStorage.setItem('bruno_language','en'); localStorage.setItem('bruno_pwa_dismiss', String(Date.now())); localStorage.setItem('bruno_tour_done','1');")
        pg = await ctx.new_page()
        if "--public-only" not in sys.argv:
            await pg.goto(f"{BASE}/login", wait_until="domcontentloaded")
            await pg.wait_for_selector('[data-testid="login-email-input"]', timeout=30000)
            await pg.fill('[data-testid="login-email-input"]', USER); await pg.fill('[data-testid="login-password-input"]', PASS); await pg.keyboard.press("Enter")
            try: await pg.wait_for_url(lambda u: "/login" not in u, timeout=60000)
            except Exception: pass
            await pg.wait_for_timeout(2500)
            print("after login:", pg.url, flush=True)
        for r in routes:
            try:
                try: await pg.goto(f"{BASE}{r}", wait_until="domcontentloaded")
                except Exception: pass
                await pg.wait_for_timeout(1500)
                try: await pg.wait_for_selector('[data-testid="bruno-loader"]', state="detached", timeout=20000)
                except Exception: pass
                await pg.wait_for_timeout(1500)
                texts = await collect(pg)
                if "--debug" in sys.argv: print("   url:", pg.url, texts[:12])
                bad = sorted({t for t in texts if SPANISH.search(t) and not IGNORE.match(t)})
                report[r] = bad
                print(f"{r}: {len(texts)} texts, {len(bad)} spanish", flush=True)
            except Exception as e:
                report[r] = [f"ERROR {str(e)[:120]}"]; print(r, "ERR", str(e)[:120])
        await browser.close()
    json.dump(report, open("/app/memory/patches/i18n_audit.json", "w"), ensure_ascii=False, indent=1)

asyncio.run(main())
