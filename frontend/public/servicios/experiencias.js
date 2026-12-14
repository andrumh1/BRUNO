/* BRUNO × OVC · «Lo nuevo en BRUNO»: sección con las nuevas experiencias de la app.
   Se inserta en el índice y en cada página de plan, ordenada según lo que más le sirve a ese plan. ES/EN. */
(function () {
  'use strict';
  const en = () => (window.BRUNO_LOCALE?.lang || document.documentElement.lang || 'es').slice(0, 2) === 'en';
  const X = {
    mall3d: { i: '🏬', es: ['B-Mall 3D: camina con tu avatar', 'Un centro comercial en 3D por pisos. Los clientes caminan, ven las vitrinas y entran a tu tienda cruzando la puerta: se abre sola cuando el local está abierto.'], en: ['B-Mall 3D: walk with your avatar', 'A 3D shopping center with floors. Customers walk around, look at the windows and walk into your store through the door, which opens on its own when you are open.'] },
    product: { i: '🛍️', es: ['Productos que se presentan solos', 'Al acercarse a una vitrina, la cámara se acomoda frente al producto. Tocarlo desde lejos también lo enfoca. Nada tapa la vista: lo que se cruza se vuelve transparente.'], en: ['Products that present themselves', 'When a customer walks up to a display, the camera lines up in front of the product. Tapping it from afar frames it too. Nothing blocks the view: whatever gets in the way turns see-through.'] },
    gps: { i: '🧭', es: ['Mapa GPS dentro del mall', 'Mapa con los nombres de las tiendas: tocas un punto y el avatar camina hasta allí, o entra directo al local que elijas.'], en: ['GPS map inside the mall', 'A map with every store name: tap a spot and the avatar walks there, or goes straight into the store you pick.'] },
    ads: { i: '🖼️', es: ['Publicidad en cuadros flotantes', 'Cuadros que siempre miran al visitante y ajustan tu anuncio para que se lea completo, de cerca o de lejos.'], en: ['Ads on floating boards', 'Boards that always face the visitor and fit your ad so it reads in full, up close or from a distance.'] },
    avatar: { i: '🧑‍🚀', es: ['Avatares para todos los gustos', 'Hombre, mujer, alien, robot o felino, con peinados, ropa, zapatos y accesorios animados. Vuelo libre entre pisos y alas premium.'], en: ['Avatars for every style', 'Man, woman, alien, robot or feline, with hairstyles, outfits, shoes and animated accessories. Free flight between floors and premium wings.'] },
    daynight: { i: '🌗', es: ['Día y noche en hora real', 'El mall se ilumina de día y se oscurece de noche siguiendo la hora: de claro a las 6:00 a oscuro a las 19:00.'], en: ['Day and night in real time', 'The mall lights up by day and goes dark at night with the clock: light at 6:00, dark at 19:00.'] },
    cardplaces: { i: '📇', es: ['Tu B-Card abre tu tienda y tu ubicación', 'Botones de B-Mall y B-Map en la tarjeta: un toque y el cliente entra directo a tu tienda o ve tu punto en el mapa.'], en: ['Your B-Card opens your store and location', 'B-Mall and B-Map buttons on the card: one tap and the customer walks straight into your store or sees your pin on the map.'] },
    guest: { i: '🙋', es: ['Visitantes sin cuenta', 'Cualquiera puede pasear y ver tu tienda con un avatar general. Para comprar crea su perfil en BRUNO y paga de forma segura.'], en: ['Visitors without an account', 'Anyone can stroll around and see your store with a default avatar. To buy, they create a BRUNO profile and pay securely.'] },
    store: { i: '🗂️', es: ['Página de tienda completa', 'Catálogo, información, horarios y ubicación con mini B-Map, dirección y «Cómo llegar».'], en: ['Complete store page', 'Catalog, info, hours and location with a mini B-Map, address and “Get directions”.'] },
    jobs: { i: '💼', es: ['B-Cards de empleo', 'Plantillas formales e informales para ofertas de trabajo, con los datos laborales básicos de cada país.'], en: ['Job B-Cards', 'Formal and casual templates for job offers, with the basic labor details for each country.'] },
    book: { i: '📖', es: ['B-ook con BRUNO IA', 'Libros y cómics que pasan de página con el dedo. BRUNO IA lee contigo, responde tus dudas y recuerda dónde quedaste. Subraya, anota y escribe con lápiz.'], en: ['B-ook with BRUNO AI', 'Books and comics you page through with your finger. BRUNO AI reads with you, answers questions and remembers where you left off. Highlight, take notes and write with a pencil.'] },
    chats: { i: '💬', es: ['Chats y grupos', 'Crea grupos y agrega personas por su @usuario.'], en: ['Chats and groups', 'Create groups and add people by their @username.'] },
    share: { i: '📲', es: ['Comparte con QR y NFC', 'Cada página y cada plan tiene su código QR; también el enlace de pago. En Android puedes grabarlo en una etiqueta NFC.'], en: ['Share with QR and NFC', 'Every page and plan has its QR code, and so does the payment link. On Android you can write it to an NFC tag.'] },
  };
  const ORDER = {
    hub: ['mall3d', 'cardplaces', 'avatar', 'product', 'gps', 'store', 'jobs', 'book', 'share'],
    A: ['cardplaces', 'jobs', 'share', 'chats', 'book', 'mall3d'],
    B: ['store', 'cardplaces', 'guest', 'gps', 'mall3d', 'share'],
    D: ['mall3d', 'product', 'gps', 'ads', 'avatar', 'daynight', 'guest', 'cardplaces'],
    C: ['mall3d', 'cardplaces', 'product', 'store', 'avatar', 'gps', 'ads', 'jobs', 'book', 'share'],
  };
  const plan = document.body.getAttribute('data-plan');
  const keys = ORDER[plan] || ORDER.hub;
  const css = `
  .bx-wrap{max-width:1180px;margin:56px auto;padding:0 24px}
  .bx-eyebrow{display:inline-flex;align-items:center;gap:8px;font:700 12px/1 inherit;letter-spacing:.12em;text-transform:uppercase;color:var(--orange,#fa632e)}
  .bx-wrap h2{margin:10px 0 6px;font-size:clamp(26px,4vw,40px);line-height:1.08;color:var(--ink,#24251f)}
  .bx-wrap>p{margin:0 0 22px;color:var(--muted,#6c6d64);max-width:640px;font-size:16px;line-height:1.5}
  .bx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
  .bx-card{background:rgba(255,255,255,.72);border:1px solid var(--line,#e6e3db);border-radius:20px;padding:18px 18px 16px;box-shadow:0 8px 22px rgba(52,59,50,.06)}
  .bx-card i{font-style:normal;font-size:24px;display:block;margin-bottom:8px}
  .bx-card b{display:block;font-size:16px;line-height:1.25;margin-bottom:6px;color:var(--ink,#24251f)}
  .bx-card span{display:block;font-size:14px;line-height:1.45;color:var(--muted,#6c6d64)}
  @media(max-width:650px){.bx-wrap{margin:40px auto;padding:0 16px}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const sec = document.createElement('section');
  sec.className = 'bx-wrap'; sec.id = 'lo-nuevo'; sec.setAttribute('data-testid', 'services-new');
  function render() {
    const E = en();
    const head = plan
      ? (E ? ['What your plan gets with the new BRUNO', 'The latest BRUNO experiences that work for this plan.'] : ['Lo que tu plan gana con el nuevo BRUNO', 'Las experiencias más nuevas de BRUNO que le sirven a este plan.'])
      : (E ? ['New experiences in BRUNO', 'BRUNO keeps growing. This is what your customers can do today.'] : ['Nuevas experiencias en BRUNO', 'BRUNO sigue creciendo. Esto es lo que tus clientes ya pueden hacer.']);
    sec.innerHTML = `<div class="bx-eyebrow">✦ ${E ? 'New in BRUNO' : 'Lo nuevo en BRUNO'}</div><h2>${head[0]}</h2><p>${head[1]}</p>
      <div class="bx-grid">${keys.map((k) => { const x = X[k]; const [t, d] = E ? x.en : x.es; return `<article class="bx-card" data-k="${k}"><i aria-hidden="true">${x.i}</i><b>${t}</b><span>${d}</span></article>`; }).join('')}</div>`;
  }
  function mount() {
    render();
    const anchor = plan ? document.getElementById('precio') : document.querySelector('.strip');
    if (!anchor) { (document.querySelector('main') || document.body).appendChild(sec); return; }
    if (plan) anchor.parentNode.insertBefore(sec, anchor); else anchor.insertAdjacentElement('afterend', sec);
  }
  window.addEventListener('bruno:locale', render);
  try { new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); } catch (e) { /* sin observador */ }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
