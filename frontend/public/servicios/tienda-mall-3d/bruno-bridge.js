/* Integración BRUNO: regreso al origen y enlaces internos del mismo sitio (web, móvil y Capacitor). Sin cambios visuales. */
(function () {
  var from = new URLSearchParams(location.search).get('from');
  var back = function () {
    if (from && /^\/[^\/\\]/.test(from)) { location.assign(from); return; }
    if (history.length > 1) { history.back(); return; }
    location.assign('/');
  };
  var local = location.hostname !== 'brunocard.com' && location.hostname !== 'www.brunocard.com';
  var navBrand = document.querySelector('nav a.brand');
  if (navBrand) {
    navBrand.addEventListener('click', function (e) { e.preventDefault(); back(); });
    navBrand.setAttribute('aria-label', 'BRUNO · volver');
    navBrand.setAttribute('data-testid', 'service-nav-back');
  }
  document.querySelectorAll('a[href]').forEach(function (a) {
    var h = a.getAttribute('href') || '';
    if (h === 'https://brunocard.com' || h === 'https://brunocard.com/') {
      a.addEventListener('click', function (e) { e.preventDefault(); back(); });
      a.setAttribute('aria-label', (a.getAttribute('aria-label') || 'BRUNO') + ' · volver');
      return;
    }
    if (h.indexOf('https://brunocard.com/') === 0 && local) {
      a.addEventListener('click', function (e) { e.preventDefault(); location.assign(h.replace('https://brunocard.com', '')); });
    }
  });
  /* Botones visibles para volver: a BRUNO (donde estabas) y a todas las ofertas. */
  var hub = !!document.querySelector('[data-testid="services-hub"]');
  var fromApp = from && /^\/[^\/\\]/.test(from) && from.indexOf('/servicios') !== 0 ? from : null;
  var goBruno = function () {
    if (hub) { back(); return; }
    if (fromApp) { location.assign(fromApp); return; }
    if (history.length > 1 && document.referrer && document.referrer.indexOf('/servicios') === -1) { history.back(); return; }
    location.assign('/');
  };
  var css = document.createElement('style');
  css.textContent = '.bruno-backbar{display:flex;flex-wrap:wrap;gap:8px;max-width:1280px;margin:10px auto 0;padding:0 40px;position:relative;z-index:5}.bruno-backbar a{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:8px 14px;border-radius:999px;border:1px solid #ffffffc4;background:#ffffff8c;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:inset 0 1px 0 #fff,0 6px 16px #343b3212;font:700 13px/1 "DM Sans",sans-serif;color:#24251f;text-decoration:none}.bruno-backbar a:hover{background:#ffffffc4}@media(max-width:900px){.bruno-backbar{padding:0 22px}}@media(max-width:650px){.bruno-backbar{padding:0 12px;margin-top:8px}}';
  document.head.appendChild(css);
  var bar = document.createElement('div');
  bar.className = 'bruno-backbar';
  bar.setAttribute('data-testid', 'service-backbar');
  var mk = function (href, id, fn) { var a = document.createElement('a'); a.href = href; a.setAttribute('data-testid', id); a.addEventListener('click', function (e) { e.preventDefault(); fn(); }); bar.appendChild(a); return a; };
  var bBruno = mk('/', 'service-back-bruno', goBruno);
  var bAll = hub ? null : mk('../index.html', 'service-back-offers', function () { location.assign('../index.html' + (fromApp ? '?from=' + encodeURIComponent(fromApp) : '')); });
  var label = function () {
    var en = document.documentElement.lang === 'en' || (window.BRUNO_LOCALE && window.BRUNO_LOCALE.lang === 'en');
    bBruno.textContent = en ? '← Back to BRUNO' : '← Volver a BRUNO';
    if (bAll) bAll.textContent = en ? '← All offers' : '← Todas las ofertas';
  };
  label();
  window.addEventListener('bruno:locale', label);
  try { new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); } catch (e) {}
  var navEl = document.querySelector('nav');
  document.body.insertBefore(bar, navEl && navEl.parentNode === document.body ? navEl : document.body.firstChild);
})();

/* Barra de herramientas BRUNO (la misma de la app): Reels · B-Mall · B-Map · BRUNO · Buscar · Notificaciones · Perfil. */
(function () {
  if (document.querySelector('[data-testid="service-bottom-nav"]')) return;
  var i = location.pathname.indexOf('/servicios/');
  var base = i > 0 ? location.pathname.slice(0, i) : '';
  // app en la raíz (brunocard.com / app nativa) → ruta directa; demo (app dentro de una carpeta) → su índice con la ruta guardada
  var goApp = function (route) {
    if (!base) { location.assign(route); return; }
    try { sessionStorage.setItem('bruno_demo_stack', JSON.stringify([route])); } catch (e) { /* sin almacenamiento */ }
    location.assign(base + '/index.html');
  };
  var ic = function (d) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d.split('|').map(function (x) { return '<path d="' + x + '"/>'; }).join('') + '</svg>'; };
  var items = [
    ['reels', '/reels', 'Reels', 'Reels', ic('M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z|M7 3v18|M17 3v18|M3 12h18|M3 7.5h4|M3 16.5h4|M17 7.5h4|M17 16.5h4')],
    ['mall', '/mall', 'B-Mall', 'B-Mall', ic('M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z|M3 6h18|M16 10a4 4 0 0 1-8 0')],
    ['map', '/map', 'B-Map', 'B-Map', ic('M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z|M9 4v14|M15 6v14')],
    ['bruno', '/camera', 'BRUNO', 'BRUNO', '<span class="bn-mark" aria-hidden="true"></span>'],
    ['search', '/search', 'Buscar', 'Search', ic('M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z|M21 21l-4.3-4.3')],
    ['notifications', '/notifications', 'Notificaciones', 'Notifications', ic('M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9|M10.3 21a1.94 1.94 0 0 0 3.4 0')],
    ['profile', '/my-profile', 'Perfil', 'Profile', ic('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 21a8 8 0 0 1 16 0')],
  ];
  var css = document.createElement('style');
  css.textContent = ':root{--bn-h:64px}body{padding-bottom:calc(var(--bn-h) + 22px + env(safe-area-inset-bottom,0px))!important}'
    + '.bruno-bottom-nav{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:80;width:min(560px,calc(100% - 20px));height:var(--bn-h);display:grid;grid-template-columns:repeat(7,1fr);align-items:center;padding:0 6px;border-radius:20px;'
    + 'background:rgba(255,255,255,.55);-webkit-backdrop-filter:blur(22px) saturate(160%);backdrop-filter:blur(22px) saturate(160%);border:1px solid rgba(255,255,255,.7);box-shadow:0 14px 34px -12px rgba(36,37,31,.28),inset 0 1px 0 rgba(255,255,255,.8)}'
    + '.bruno-bottom-nav a{display:grid;place-items:center;height:46px;border-radius:14px;color:#24251f;text-decoration:none;-webkit-tap-highlight-color:transparent;transition:transform .15s,background .15s}'
    + '.bruno-bottom-nav a:hover{background:rgba(36,37,31,.06)}.bruno-bottom-nav a:active{transform:scale(.9)}'
    + '.bruno-bottom-nav .bn-mark{display:block;width:26px;height:26px;background:#FF7000;-webkit-mask:url(' + (base || '') + '/brand/icon-white.png) center/contain no-repeat;mask:url(' + (base || '') + '/brand/icon-white.png) center/contain no-repeat}'
    + '.bq-fab{bottom:calc(var(--bn-h) + 24px + env(safe-area-inset-bottom,0px))!important}'
    + '.mobile-cta{bottom:calc(var(--bn-h) + 20px + env(safe-area-inset-bottom,0px))!important}'
    + 'body:has(.mobile-cta) .bq-fab{bottom:calc(var(--bn-h) + 92px + env(safe-area-inset-bottom,0px))!important}@media(min-width:901px){body:has(.mobile-cta) .bq-fab{bottom:calc(var(--bn-h) + 24px + env(safe-area-inset-bottom,0px))!important}}'
    + '@media (prefers-color-scheme:dark){.bruno-bottom-nav{background:rgba(40,38,36,.6);border-color:rgba(255,255,255,.12)}.bruno-bottom-nav a{color:#f4efe8}}';
  document.head.appendChild(css);
  var nav = document.createElement('nav');
  nav.className = 'bruno-bottom-nav';
  nav.setAttribute('data-testid', 'service-bottom-nav');
  var en = function () { return document.documentElement.lang === 'en' || (window.BRUNO_LOCALE && window.BRUNO_LOCALE.lang === 'en'); };
  nav.setAttribute('aria-label', en() ? 'BRUNO toolbar' : 'Barra de herramientas BRUNO');
  items.forEach(function (it) {
    var a = document.createElement('a');
    a.href = base ? base + '/index.html' : it[1];
    a.innerHTML = it[4];
    a.setAttribute('data-testid', 'service-nav-' + it[0]);
    a.setAttribute('aria-label', en() ? it[3] : it[2]); a.title = en() ? it[3] : it[2];
    a.addEventListener('click', function (e) { e.preventDefault(); goApp(it[1]); });
    nav.appendChild(a);
  });
  var mount = function () { document.body.appendChild(nav); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
