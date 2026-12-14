/* BRUNO × OVC · Compartir con código QR (y NFC donde el navegador lo permite).
   - Índice: botón "QR" para compartir la página + un botón QR en cada plan.
   - Página de plan: botón QR de la página + QR del enlace de pago de ese plan.
   Requiere ./qr.js (o ../qr.js). Sin dependencias externas, sin datos personales en la URL. */
(function () {
  'use strict';
  const lang = () => (window.BRUNO_LOCALE?.lang || document.documentElement.lang || 'es').slice(0, 2) === 'en' ? 'en' : 'es';
  const t = (es, en) => (lang() === 'en' ? en : es);
  const clean = (u) => { const x = new URL(u, location.href); x.hash = ''; x.search = ''; return x.href.replace(/index\.html$/, ''); };
  const PLAN = document.body.getAttribute('data-plan');
  const canNfc = 'NDEFReader' in window;
  const icon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/></svg>';

  const css = `
  .bq-btn{display:inline-flex;align-items:center;gap:7px;border:1.5px solid currentColor;background:rgba(255,255,255,.75);color:var(--ink,#24251f);border-radius:999px;padding:8px 14px;font:600 14px/1 inherit;font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;backdrop-filter:blur(6px)}
  .bq-btn:hover{background:#fff}.bq-btn:active{transform:scale(.97)}
  .bq-btn.solid{background:var(--ink,#24251f);color:#fff;border-color:var(--ink,#24251f)}
  .bq-fab{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));z-index:60;box-shadow:0 10px 30px rgba(0,0,0,.18);background:#fff}
  .bq-plan{margin-top:10px;align-self:flex-start}
  .bq-paybtn{margin-top:12px;width:100%;justify-content:center;padding:12px 14px}
  .bq-pricebtn{margin:12px 0 0 10px;padding:12px 16px;vertical-align:middle}
  .bq-back{position:fixed;inset:0;z-index:1000;background:rgba(20,18,15,.55);display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(4px);animation:bqf .18s ease-out}
  @keyframes bqf{from{opacity:0}to{opacity:1}}
  .bq-card{background:var(--paper,#faf8f3);color:var(--ink,#24251f);border-radius:24px;width:min(440px,100%);max-height:calc(100dvh - 32px);overflow:auto;padding:22px 22px 18px;box-shadow:0 30px 80px rgba(0,0,0,.35);text-align:center;font-family:inherit}
  .bq-card h3{margin:0 0 4px;font-size:21px;line-height:1.2}.bq-card p{margin:0 0 14px;color:var(--muted,#6c6d64);font-size:14px;line-height:1.4}
  .bq-tabs{display:flex;gap:6px;justify-content:center;margin:0 0 14px;flex-wrap:wrap}
  .bq-tab{border:1.5px solid var(--line,#e6e3db);background:#fff;border-radius:999px;padding:7px 12px;font:600 13px/1 inherit;font-family:inherit;cursor:pointer;color:inherit}
  .bq-tab[aria-pressed=true]{background:var(--orange,#fa632e);border-color:var(--orange,#fa632e);color:#fff}
  .bq-code{background:#fff;border-radius:18px;padding:12px;margin:0 auto 10px;width:min(300px,78vw);aspect-ratio:1;box-shadow:inset 0 0 0 1px var(--line,#e6e3db)}
  .bq-code svg{width:100%;height:100%;display:block}
  .bq-url{font-size:12px;color:var(--muted,#6c6d64);word-break:break-all;margin:0 0 14px}
  .bq-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
  .bq-note{font-size:12px;color:var(--muted,#6c6d64);margin:12px 0 0}
  .bq-status{min-height:18px;font-size:13px;margin:10px 0 0;color:var(--ink,#24251f)}
  .bq-close{position:sticky;top:0;float:right;margin:-8px -8px 0 0;border:0;background:transparent;font-size:26px;line-height:1;cursor:pointer;color:inherit;padding:4px 8px}
  .bq-big .bq-card{width:min(720px,100%);padding:28px}.bq-big .bq-code{width:min(560px,82vw,72dvh)}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // ── enlace de pago del plan (Stripe Payment Link si el sistema lo tiene; si no, la sección de pago de la página)
  let plans = null;
  const plansReady = PLAN ? fetch('/api/bruno-service/plans').then((r) => (r.ok ? r.json() : null)).then((d) => { plans = d && d.plans ? d : null; }).catch(() => {}) : Promise.resolve();
  function payTarget() {
    const market = window.BRUNO_LOCALE?.market || 'US';
    const link = plans?.plans?.[PLAN]?.payment_link_url;
    if (market !== 'CO' && link) return { url: link, direct: true };
    return { url: clean(location.href) + '#precio', direct: false };
  }

  // ── modal
  let back = null; let state = null;
  function close() { if (back) { back.remove(); back = null; document.removeEventListener('keydown', onKey); } }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function render() {
    const item = state.items[state.idx];
    const card = back.querySelector('.bq-card');
    card.innerHTML = `
      <button class="bq-close" type="button" aria-label="${t('Cerrar', 'Close')}">×</button>
      <h3>${item.title}</h3><p>${item.subtitle || ''}</p>
      ${state.items.length > 1 ? `<div class="bq-tabs" role="group">${state.items.map((it, i) => `<button type="button" class="bq-tab" data-i="${i}" aria-pressed="${i === state.idx}">${it.tab}</button>`).join('')}</div>` : ''}
      <div class="bq-code" data-testid="qr-code">${window.BrunoQR.svg(item.url, { ecl: 'M', dark: '#1E1B18', margin: 2 })}</div>
      <div class="bq-url" data-testid="qr-url">${item.url.replace(/</g, '&lt;')}</div>
      <div class="bq-actions">
        <button type="button" class="bq-btn" data-a="big">${back.classList.contains('bq-big') ? t('Tamaño normal', 'Normal size') : t('Mostrar grande', 'Show large')}</button>
        <button type="button" class="bq-btn" data-a="copy">${t('Copiar enlace', 'Copy link')}</button>
        ${navigator.share ? `<button type="button" class="bq-btn" data-a="share">${t('Compartir…', 'Share…')}</button>` : ''}
        ${canNfc ? `<button type="button" class="bq-btn solid" data-a="nfc">${t('Grabar en etiqueta NFC', 'Write to NFC tag')}</button>` : ''}
      </div>
      <div class="bq-status" role="status" aria-live="polite"></div>
      <p class="bq-note">${canNfc ? t('NFC: toca «Grabar» y acerca una etiqueta NFC a la parte trasera del teléfono. Luego cualquiera abre el enlace acercando su celular a la etiqueta.', 'NFC: tap “Write” and hold an NFC tag to the back of the phone. Anyone can then open the link by tapping their phone on the tag.') : t('Para compartir por NFC usa Chrome en Android, o una etiqueta NFC ya grabada con este enlace. En iPad e iPhone, el navegador no permite grabar NFC: usa el QR o «Compartir» (AirDrop).', 'To share by NFC use Chrome on Android, or an NFC tag already written with this link. On iPad and iPhone the browser cannot write NFC: use the QR or “Share” (AirDrop).')}</p>`;
    const say = (m) => { card.querySelector('.bq-status').textContent = m; };
    card.querySelector('.bq-close').onclick = close;
    card.querySelectorAll('.bq-tab').forEach((b) => { b.onclick = () => { state.idx = +b.dataset.i; render(); }; });
    card.querySelector('[data-a=big]').onclick = () => { back.classList.toggle('bq-big'); render(); };
    card.querySelector('[data-a=copy]').onclick = async () => {
      try { await navigator.clipboard.writeText(item.url); say(t('Enlace copiado ✓', 'Link copied ✓')); }
      catch { say(t('No se pudo copiar; mantén presionado el enlace.', 'Could not copy; long-press the link.')); }
    };
    const sh = card.querySelector('[data-a=share]');
    if (sh) sh.onclick = async () => { try { await navigator.share({ title: item.title, text: item.subtitle || item.title, url: item.url }); } catch {} };
    const nf = card.querySelector('[data-a=nfc]');
    if (nf) nf.onclick = async () => {
      try {
        say(t('Acerca la etiqueta NFC…', 'Hold the NFC tag near…'));
        const w = new window.NDEFReader();
        await w.write({ records: [{ recordType: 'url', data: item.url }] }, { overwrite: true });
        say(t('Etiqueta grabada ✓ Ya abre este enlace.', 'Tag written ✓ It now opens this link.'));
      } catch (e) { say(e && e.name === 'NotAllowedError' ? t('Permiso de NFC denegado.', 'NFC permission denied.') : t('No se pudo grabar la etiqueta. Inténtalo de nuevo.', 'Could not write the tag. Try again.')); }
    };
  }
  function open(items, idx = 0) {
    close();
    state = { items, idx };
    back = document.createElement('div'); back.className = 'bq-back'; back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true');
    back.setAttribute('data-testid', 'qr-modal');
    back.innerHTML = '<div class="bq-card"></div>';
    back.addEventListener('click', (e) => { if (e.target === back) close(); });
    document.body.appendChild(back); document.addEventListener('keydown', onKey);
    render();
  }

  const mk = (cls, label, testid) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'bq-btn ' + cls; b.innerHTML = icon + '<span>' + label + '</span>'; if (testid) b.dataset.testid = testid; return b; };
  const pageTitle = () => (document.querySelector('h1')?.textContent || document.title).trim();

  function initIndex() {
    // botón de la página (flotante, siempre a la mano con el iPad)
    const fab = mk('bq-fab', 'QR', 'qr-page-btn');
    fab.setAttribute('aria-label', t('Compartir esta página con código QR', 'Share this page with a QR code'));
    fab.onclick = () => open([{ tab: t('Página', 'Page'), title: t('Escanea para ver los planes', 'Scan to see the plans'), subtitle: 'BRUNO × OVC · ' + t('Lo hacemos por ti', 'We do it for you'), url: clean(location.href) }]);
    document.body.appendChild(fab);
    // un botón por plan
    document.querySelectorAll('article.plan').forEach((card) => {
      const a = card.querySelector('a[href*="index.html"], a[href^="./"]'); if (!a) return;
      const name = (card.querySelector('h2,h3')?.textContent || '').trim();
      const b = mk('bq-plan', t('Código QR', 'QR code'), 'qr-plan-' + (card.dataset.testid || '').slice(-1));
      b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); open([{ tab: name, title: name || t('Plan', 'Plan'), subtitle: t('Escanea para ver este plan y pagarlo', 'Scan to see this plan and pay for it'), url: clean(a.href) }]); };
      const holder = a.parentElement && a.parentElement !== card ? a.parentElement : card;
      holder.appendChild(b);
    });
  }

  function initPlan() {
    const pageItem = () => ({ tab: t('Esta página', 'This page'), title: pageTitle(), subtitle: t('Escanea para ver este plan', 'Scan to see this plan'), url: clean(location.href) });
    const payItem = () => { const p = payTarget(); return { tab: t('Enlace de pago', 'Payment link'), title: t('Escanea para pagar', 'Scan to pay'), subtitle: p.direct ? t('Abre el pago seguro de este plan (Stripe).', 'Opens the secure payment for this plan (Stripe).') : t('Abre la sección de pago de este plan.', 'Opens this plan’s payment section.'), url: p.url }; };
    const fab = mk('bq-fab', 'QR', 'qr-page-btn');
    fab.setAttribute('aria-label', t('Compartir con código QR', 'Share with a QR code'));
    fab.onclick = async () => { await plansReady; open([pageItem(), payItem()], 0); };
    document.body.appendChild(fab);
    const panel = document.getElementById('payStripe')?.closest('.payment-panel') || document.getElementById('payStripe')?.parentElement;
    if (panel) {
      const b = mk('bq-paybtn', t('QR del enlace de pago', 'Payment link QR'), 'qr-pay-btn');
      b.onclick = async () => { await plansReady; open([pageItem(), payItem()], 1); };
      const anchor = document.getElementById('wompiForm') || document.getElementById('payStripe');
      anchor.insertAdjacentElement('afterend', b);
    }
    // también a la vista en la sección de precio (para mostrarlo con el iPad sin abrir el formulario)
    const cta = document.querySelector('#precio .btn');
    if (cta) {
      const b2 = mk('bq-pricebtn', t('QR para pagar', 'QR to pay'), 'qr-price-btn');
      b2.onclick = async () => { await plansReady; open([pageItem(), payItem()], 1); };
      cta.insertAdjacentElement('afterend', b2);
    }
  }

  function boot() {
    if (!window.BrunoQR) return;
    if (PLAN) initPlan(); else initIndex();
    window.addEventListener('bruno:locale', () => {
      document.querySelectorAll('[data-testid^=qr-plan] span').forEach((s) => { s.textContent = t('Código QR', 'QR code'); });
      const pb = document.querySelector('[data-testid=qr-pay-btn] span'); if (pb) pb.textContent = t('QR del enlace de pago', 'Payment link QR');
      const pr = document.querySelector('[data-testid=qr-price-btn] span'); if (pr) pr.textContent = t('QR para pagar', 'QR to pay');
      if (back) render();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.BrunoShare = { open };
})();
