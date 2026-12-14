import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './BrunoMall.css';
import { createMallEngine } from './engine';
import { isOpenNow, nextOpen } from './hours';
import { DEFAULT_STYLE, cleanStyle, isPremiumBody } from './people';
import AvatarEditor from './AvatarEditor';
import { DECOR, DISPLAYS, FLOORS, WALL_COLORS, WALLS } from './storeRoom';
import { PreviewModal, ProductArt, ProductPanel, Rotate3DModal, ShelfEditor } from './StorePanels';

/*
  <BrunoMall /> — B-Mall as a 3D glass mall. Floors → aisles → stores (bubbles with each
  store's logo). Every store belongs to a B-Card. All app actions are callbacks so the
  host app keeps its own routes and screens.
*/

import { STRINGS_EN } from './strings';

export { STRINGS_EN, STRINGS_ES, STRINGS_PT, STRINGS_GN } from './strings';

const P = {
  lock: 'M6 11h12v10H6z|M8 11V7a4 4 0 0 1 8 0v4',
  mapIcon: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z|M9 4v14|M15 6v14', float: 'M12 3c3 0 5 2 5 5v3H7V8c0-3 2-5 5-5z|M7 11c0 3 2 5 5 5s5-2 5-5|M5 20c2-1.4 4.4-2 7-2s5 .6 7 2',
  storeList: 'M3 9l1.5-5h15L21 9|M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z|M5 13v8h14v-8|M10 21v-5h4v5',
  back: 'M15 18l-6-6 6-6', sliders: 'M4 7h10|M18 7h2|M4 17h4|M12 17h8|M16 5v4|M10 15v4', search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z|M21 21l-4.3-4.3', close: 'M18 6L6 18|M6 6l12 12',
  plus: 'M12 5v14|M5 12h14', minus: 'M5 12h14', reset: 'M3 12a9 9 0 1 0 3-6.7L3 8|M3 3v5h5',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z|M12 1v2|M12 21v2|M4.2 4.2l1.4 1.4|M18.4 18.4l1.4 1.4|M1 12h2|M21 12h2', moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  tower: 'M4 21V8l8-5 8 5v13|M4 13h16|M4 17h16|M9 21v-4h6v4', bookmark: 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z',
  share: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8|M16 6l-4-4-4 4|M12 2v13', pin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z|M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  card: 'M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z|M7 9.5h5|M7 13h3|M15.5 13a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  bag: 'M6 7h12l1 14H5z|M9 7a3 3 0 0 1 6 0', check: 'M5 12.5l4.5 4.5L19 7.5', left: 'M15 18l-6-6 6-6', right: 'M9 18l6-6-6-6',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  door: 'M5 21V4a1 1 0 0 1 1-1h9l4 2v16|M3 21h18|M13 12h.01', enter: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4|M10 17l5-5-5-5|M15 12H3', users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M22 21v-2a4 4 0 0 0-3-3.9|M16 3.1a4 4 0 0 1 0 7.8',   send: 'M22 2L11 13|M22 2l-7 20-4-9-9-4z', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 21a8 8 0 0 1 16 0', brush: 'M18.4 2.6a2 2 0 0 1 2.9 2.9L10 16.8 7.2 14z|M7 14.5c-2 0-3.5 1.5-3.5 3.5 0 1.3-.7 2.2-1.5 2.8 4 .5 7-1.3 7-4.3', rotate: 'M21 12a9 9 0 1 1-3-6.7L21 8|M21 3v5h-5', trash: 'M3 6h18|M8 6V4h8v2|M6 6l1 15h10l1-15', chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
};
const Icon = ({ d, size = 18, sw = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.split('|').map((p, i) => <path key={i} d={p} />)}
  </svg>
);
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* unavailable */ } },
};
const money = (p, cur = 'USD') => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(p); } catch { return `${p} ${cur}`; } };

export default function BrunoMall({
  api,
  theme: themeProp = 'dark',
  strings,
  initialStoreId,
  guest = false, // visitante sin cuenta: avatar general, puede mirar; para comprar crea su perfil
  onJoin,
  onBack,
  onOpenStore,
  onOpenBCard,
  onOpenProduct,
  onOpenMap,
  onCreateStore,
  ownedBodies,     // cuerpos del avatar que la cuenta tiene (hombre y mujer siempre); null = sin cobro
  onLockedBody,    // (body, style) → abrir la compra del cuerpo premium antes de guardar
  self,          // { name, color, photo } of the person walking
  presence,      // { join(onPeople) -> { update(state), leave() } } — live users (see README)
  onOpenHive,    // () → abre HIVE (la app de chat) con la sesión de BRUNO
  hiveLogo,      // URL del logo oficial de HIVE
  demoCrowd,     // array of names: simulated visitors for demos only
  demoLines,     // { chat, review, hello } lines the demo visitors say
  onOpenProfile, // (person) a person's profile / B-Card
  canEditStore = () => false, // (store) -> true for the store's owner
  fetchStoreLayout, // async (store) -> saved layout JSON or null
  onSaveStoreLayout, // (store, layout) save the owner's layout
  onSaveAvatar,  // (style) save the user's avatar
  apiRef,        // gets { say, emote, celebrate } so the app can react, e.g. after a review
  barExtra,      // botones propios de la app dentro de la barra superior (carrito, mis tiendas, vista lista)
  shareUrl = (s) => `${window.location.origin}/mall?store=${encodeURIComponent(s.id)}`,
  // tienda boutique · compras
  onAddToCart,   // async (product, store) → agrega al carrito (rechaza con Error(mensaje) si no se puede)
  onBuyNow,      // (product, store) → compra directa
  cartCount = 0, // número de artículos en el carrito (insignia)
  onOpenCart,    // () → abrir el carrito
  savedStoreIds, // ids de tiendas guardadas en Mi B-Mall (si viene, se usa en vez del guardado local)
  onToggleSaveStore, // async (store, save:boolean)
  onCustomizeStore, // (store) abrir «Personalizar tienda» (fachada, interior, ubicación)
  onSearchStores, // async (q) => tiendas de TODO BRUNO (no solo las de este Mall)
  onOpenStorePage, // (store) abrir la página de una tienda que no está en este Mall
  autoEnter = false, // con initialStoreId: entrar directo a la tienda (p. ej. desde Mi B-Mall)
  onAddProduct,  // (store) → crear producto (dueño)
  onScanProduct, // (product, store) → escaneo 3D (dueño)
  capacity,      // { used, limit } capacidad del catálogo del dueño
  canBuyDigital = true,
  onOpen2D,      // () → B-Mall 2D (vista de lista) // false en la app de Google Play hasta conectar su cobro (lib/storePolicy.js)
  onPromoteProduct, // async (product, store, request) → solicitud de B-Promotion del dueño (vallas, cuadros, valla exterior)
  onOpenChat,    // (userId, store) → abrir un chat con el dueño (acción de un anuncio)
  onOpenStorePerks, // (store) → beneficios de cliente: promociones, guardar, contacto (visitante)
  onOpenCustomers,  // (store) → «Clientes de mi tienda» (dueño)
  onPickStore,   // (store) → true si la app abre su propia pantalla (p. ej. un juego del Arcade B-Gamer) en vez del panel de tienda
  className = '',
}) {
  const S = useMemo(() => {
    const m = { ...STRINGS_EN, ...strings };
    return { ...m, tabs: { ...STRINGS_EN.tabs, ...strings?.tabs }, cats: { ...STRINGS_EN.cats, ...strings?.cats } };
  }, [strings]);
  const floorLabel = (f) => (S.floorLabel ? S.floorLabel(f) : f.label);
  const aisleLabel = (a) => (S.aisleLabel ? S.aisleLabel(a) : a.label);

  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const eng = useRef(null);
  // El tema sigue al de la app (claro/oscuro); el botón día/noche lo cambia solo aquí hasta que la app cambie de tema.
  const [theme, setTheme] = useState(themeProp);
  // «Día y noche reales»: claro de 6:00 a 19:00 y oscuro el resto, según la hora de tu teléfono (se revisa cada 30 s)
  const [autoDay, setAutoDay] = useState(() => { try { return localStorage.getItem('bruno_mall_autoday') === '1'; } catch { return false; } });
  useEffect(() => { if (!autoDay) setTheme(themeProp); }, [themeProp]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    try { localStorage.setItem('bruno_mall_autoday', autoDay ? '1' : '0'); } catch { /* sin almacenamiento */ }
    if (!autoDay) return undefined;
    const tick = () => { const h = new Date().getHours(); setTheme(h >= 6 && h < 19 ? 'light' : 'dark'); };
    tick();
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, [autoDay]);
  const [mall, setMall] = useState(null);
  const [error, setError] = useState('');
  const [floorIdx, setFloorIdx] = useState(-1);
  const [aisleId, setAisleId] = useState(null);
  const [tab, setTab] = useState('mall');
  const [cat, setCat] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [slot, setSlot] = useState(null);
  const [products, setProducts] = useState(null);
  const [saved, setSaved] = useState(() => new Set(savedStoreIds || store.get('bruno-mall-saved', [])));
  useEffect(() => { if (savedStoreIds) setSaved(new Set(savedStoreIds)); }, [savedStoreIds]);
  const [product, setProduct] = useState(null);   // ficha de producto abierta dentro de la tienda
  const [rotateP, setRotateP] = useState(null);
  const [previewP, setPreviewP] = useState(null);
  const [toast, setToast] = useState('');
  const [hint, setHint] = useState(() => !store.get('bruno-mall-hinted', false));
  const [narrow, setNarrow] = useState(false);
  const [full, setFull] = useState(false);
  const [nearId, setNearId] = useState(null);
  const [inside, setInside] = useState(null);   // store we are inside
  const [roomProducts, setRoomProducts] = useState([]);
  const [people, setPeople] = useState({ total: 1, perFloor: {} });
  const roomRef = useRef({ store: null, products: [] });
  roomRef.current = { store: inside, products: roomProducts };
  const cb = useRef({});
  cb.current = { onOpenBCard, onOpenProduct, openProduct: (p) => setProduct(p), tapBoard: (c) => tapBoardRef.current?.(c) };
  const tapBoardRef = useRef(null);
  // la última cámara que el usuario eligió se queda hasta que él la cambie
  const [cam, setCam] = useState(() => { const c = store.get('bruno-mall-cam', 'third'); return ['third', 'orbit', 'first'].includes(c) ? c : 'third'; });
  const [person, setPerson] = useState(null);
  const [chat, setChat] = useState('');
  const chatRef = useRef(null);
  // «Di algo…» empieza como botón y se despliega al tocarlo (no tapa la vista del Mall)
  const [chatOpen, setChatOpen] = useState(false);
  const [chatLog, setChatLog] = useState([]); // conversación de esta zona del B-Mall (lo que se dice cerca: tú, visitantes y personas en vivo)
  const [chatUnread, setChatUnread] = useState(0);
  const chatOpenRef = useRef(false);
  const liftBeat = useRef(null); // mientras mantienes ▲/▼ se reenvía cada 200 ms; si se pierde el «soltar», el motor lo apaga solo
  useEffect(() => () => clearInterval(liftBeat.current), []);
  useEffect(() => { chatOpenRef.current = chatOpen; if (chatOpen) setChatUnread(0); }, [chatOpen]);
  const openChat = useCallback(() => { setChatOpen(true); setTimeout(() => chatRef.current?.focus(), 60); }, []);
  const [avatarOpen, setAvatarOpen] = useState(false);
  // Directorio general: buscar cualquier tienda de BRUNO y agregarla a Mi B-Mall
  const [dirOpen, setDirOpen] = useState(false);
  const [dockMin, setDockMin] = useState(() => { try { return localStorage.getItem('bml-dock-min') === '1'; } catch { return false; } });
  const [dirQ, setDirQ] = useState('');
  const [dirRows, setDirRows] = useState(null);
  useEffect(() => {
    if (!dirOpen) return undefined;
    let alive = true;
    setDirRows(null);
    const t = setTimeout(async () => {
      let rows = [];
      try { rows = onSearchStores ? (await onSearchStores(dirQ.trim())) || [] : []; } catch { rows = []; }
      if (!rows.length && !onSearchStores) {
        const q = dirQ.trim().toLowerCase();
        rows = (mall?.stores || []).filter((s) => !q || `${s.name} ${s.category || ''}`.toLowerCase().includes(q));
      }
      if (alive) setDirRows(rows);
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [dirOpen, dirQ, onSearchStores, mall]);
  const [avatar, setAvatar] = useState(() => cleanStyle(store.get('bruno-mall-avatar', { ...DEFAULT_STYLE, ...(self?.color ? { color: self.color } : {}) })));
  const [editing, setEditing] = useState(false);
  // velocidad x1/x2/x3, flotar, mapa desplegable y solicitud de B-Promotion
  const [speed, setSpeed] = useState(() => { const v = Number(store.get('bml-speed', 1)); return [1, 2, 3].includes(v) ? v : 1; });
  const [floating, setFloating] = useState(() => Boolean(store.get('bml-float', false)));
  useEffect(() => { if (!floating) { clearInterval(liftBeat.current); eng.current?.setLift(0); } }, [floating]);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapPlan, setMapPlan] = useState(null);
  const [mePos, setMePos] = useState(null);
  const [promoteP, setPromoteP] = useState(null);
  const [editSel, setEditSel] = useState(null);
  const [layoutNow, setLayoutNow] = useState(null);
  const layouts = useRef({});

  const flash = useCallback((m) => { setToast(m); clearTimeout(flash.t); flash.t = setTimeout(() => setToast(''), 2400); }, []);
  const storeById = useMemo(() => new Map((mall?.stores || []).map((s) => [s.id, s])), [mall]);
  const sRef = useRef(storeById);
  sRef.current = storeById;

  // ---------- engine ----------
  useEffect(() => {
    const e = createMallEngine(stageRef.current, {
      theme,
      onSelectStore: (id) => openStore(sRef.current.get(id)),
      onEnterStore: (id) => { const st = sRef.current.get(id); if (st) goInside(st); },
      onClosedDoor: (id) => { const st = sRef.current.get(id); flash(`${st?.name || ''} · ${S.closedNow}`); },
      onSelectSlot: (sl) => { setSelected(null); setSlot(sl); },
      onFloorChange: (i, a) => { setFloorIdx(i); setAisleId(a); },
      onUserMove: () => { if (hint) { setHint(false); store.set('bruno-mall-hinted', true); } },
      onNearStore: setNearId,
      onModeChange: (m, id) => { if (m !== 'store') { setInside(null); setProduct(null); } },
      onPeople: setPeople,
      onChat: (m) => { setChatLog((l) => [...l.slice(-39), { ...m, t: Date.now(), k: `${Date.now()}-${Math.random()}` }]); if (!chatOpenRef.current && !m.me) setChatUnread((n) => Math.min(99, n + 1)); },
      onTapLoose: (p) => cb.current.onOpenProduct?.(p, null),
      onCarOnly: () => flash(S.carOnly || 'Solo puedes ingresar con un auto 🚗'),
      onTapProduct: (id) => { const r = roomRef.current; const p = r.products.find((x) => String(x.id) === String(id)); if (p) cb.current.openProduct(p); },
      onTapBCard: (st) => cb.current.onOpenBCard?.(st),
      onSelfMove: (st) => { selfState.current = st; },
      onTapPerson: setPerson,
      onEditSelect: setEditSel,
      onLayoutChange: setLayoutNow,
      onTapBoard: (c) => cb.current.tapBoard(c),
    });
    e.setLabels({ exit: S.exit, tapCard: S.tapCard, neon: S.neon, physical: S.physical, digital: S.digital, open: S.openSign, closed: S.closedSign, h24: S.h24Sign,
      boards: { sponsored: S.sponsored, seen: S.seenTag, buyNow: S.adBuy, tapOpen: S.tapOpen, lang: S.openSign === 'ABIERTO' ? 'es' : 'en' } });
    if (apiRef) apiRef.current = { say: (t) => e.say(t), emote: (k) => e.emote(k), celebrate: (t) => { e.emote('review'); if (t) e.say(t); } };
    eng.current = e;
    if (process.env.REACT_APP_DEMO === '1') window.__mallEng = e; // pruebas de la demo
    const ro = new ResizeObserver(() => { if (rootRef.current) setNarrow(rootRef.current.clientWidth < 720); });
    ro.observe(rootRef.current);
    api?.fetchMall?.().then(setMall).catch(() => setError(S.loadFail));
    return () => { ro.disconnect(); e.dispose(); eng.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mall || !eng.current) return;
    // signs in the 3D scene use the same (translated) labels as the UI
    eng.current.setRentLabels({ forRent: S.forRent, yourStore: S.yourStore, tapToRent: S.tapToRent, signRent: S.signRent, inaugurate: S.inaugurate, cafe: S.cafeSign, art: S.artSign, parking: S.parking, carsOnly: S.carsOnlySign, exitStreet: S.exitStreet });
    eng.current.setData({
      ...mall,
      floors: mall.floors.map((f) => ({ ...f, label: floorLabel(f) })),
      aisles: mall.aisles.map((x) => ({ ...x, label: aisleLabel(x) })),
    });
    eng.current.setSelf({ name: self?.name || S.you, photo: self?.photo || '', style: avatar });
    if (demoCrowd?.length) eng.current.startDemoCrowd(demoCrowd, { ...(demoLines || {}), stories: S.stories || {} });
    eng.current.setSpeed(speed);
    eng.current.setCamMode(cam);
    eng.current.setFloat(floating);
    eng.current.setReminders(store.get('bruno-mall-seen', []));
    // sin cuenta: en los cuadros rota también «Crea tu perfil en BRUNO» (toca → crear perfil o iniciar sesión)
    const joinAd = guest ? [{ id: 'bruno-join', title: S.joinAdTitle || 'Crea tu perfil en BRUNO', cta: S.joinAdCta || 'Crear perfil o iniciar sesión', image: '/bruno-bubble-512.png', action: { type: 'join' } }] : [];
    api?.fetchAds?.().then((ads) => eng.current?.setAds([...joinAd, ...(ads || [])])).catch(() => eng.current?.setAds(joinAd));
    // productos sueltos (sin tienda) → estantes esquineros de cada piso
    api?.fetchLoose?.().then((list) => eng.current?.setLoose(list || [], { looseShelf: S.looseShelf, free: S.free })).catch(() => {});
    if (initialStoreId && mall.stores.some((s) => s.id === String(initialStoreId))) {
      const s = mall.stores.find((x) => x.id === String(initialStoreId));
      if (autoEnter) goInside(s); else eng.current.focusStore(s.id).then(() => openStore(s));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mall]);

  // live presence: send where you are (10×/s at most), draw everyone else
  const selfState = useRef(null);
  useEffect(() => {
    if (!presence || !mall) return undefined;
    const conn = presence.join((list) => eng.current?.setPeople(list));
    let lastSent = '';
    const iv = setInterval(() => {
      const st = selfState.current;
      if (!st || !conn) return;
      const msg = { floorId: st.floorId, storeId: st.storeId, x: Math.round(st.x * 10) / 10, z: Math.round(st.z * 10) / 10, style: st.style, say: st.say, emote: st.emote };
      const key = JSON.stringify(msg);
      if (key !== lastSent) { lastSent = key; conn.update?.(msg); }
    }, 100);
    return () => { clearInterval(iv); conn?.leave?.(); };
  }, [presence, mall]);
  useEffect(() => { if (mall) eng.current?.setSelf({ name: self?.name || S.you, photo: self?.photo || '', style: avatar }); }, [self?.name, self?.photo, avatar, mall]); // eslint-disable-line react-hooks/exhaustive-deps

  const firstTheme = useRef(true);
  useEffect(() => {
    store.set('bruno-mall-theme', theme);
    if (firstTheme.current) { firstTheme.current = false; return; }
    eng.current?.setTheme(theme);
  }, [theme]);
  useEffect(() => { store.set('bruno-mall-saved', [...saved]); }, [saved]);
  useEffect(() => { store.set('bml-speed', speed); eng.current?.setSpeed(speed); }, [speed]);
  useEffect(() => { store.set('bml-float', floating); eng.current?.setFloat(floating); }, [floating]);
  // mapa: plano del piso + tu posición (se refresca mientras está abierto)
  useEffect(() => {
    if (!mapOpen) return undefined;
    const tick = () => {
      const e = eng.current;
      if (!e) return;
      const fi = e.floorIndex >= 0 ? e.floorIndex : 0;
      setMapPlan((cur) => (cur && cur.index === fi && Date.now() - (cur.at || 0) < 5000 ? cur : { ...e.getFloorPlan(fi), at: Date.now() }));
      const st = selfState.current;
      setMePos(st && !st.storeId ? { x: st.x, z: st.z, a: st.a, floorId: st.floorId, goal: e.goal } : null);
    };
    tick();
    const iv = setInterval(tick, 200);
    return () => clearInterval(iv);
  }, [mapOpen]);

  // ---------- filters → highlight bubbles ----------
  const matches = useCallback((s) => {

    if (cat !== 'all' && s.category !== cat) return false;
    const q = query.trim().toLowerCase();
    if (q && !`${s.name} ${s.subcategory} ${s.username} ${s.tags.join(' ')} ${s.description}`.toLowerCase().includes(q)) return false;
    return true;
  }, [tab, cat, query]);
  const filtering = tab !== 'mall' || cat !== 'all' || query.trim() !== '';
  const hits = useMemo(() => (mall ? mall.stores.filter(matches) : []), [mall, matches]);
  useEffect(() => { eng.current?.setHighlight(filtering ? new Set(hits.map((s) => s.id)) : null); }, [hits, filtering]);

  // ---------- store panel ----------
  function openStore(s) {
    if (!s) return;
    if (onPickStore?.(s)) return;
    setSlot(null);
    setSelected(s);
    setFull(false);
    setSearchOpen(false);
    setProducts('loading');
    api?.fetchStoreProducts?.(s).then((p) => setProducts((cur) => (cur === 'loading' ? p : cur))).catch(() => setProducts([]));
  }
  const goToStore = (s) => { eng.current?.focusStore(s.id); openStore(s); };
  // Entrada a la tienda: burbuja que se abre con el nombre y color de la tienda mientras carga el interior
  const [entering, setEntering] = useState(null);
  async function goInside(s) {
    if (!s) return;
    if (onPickStore?.(s)) return;
    const color = floors.find((f) => f.id === s.floorId)?.color || '#FF7000';
    setEntering({ name: s.name, color, logo: s.logo || '', phase: 'in' });
    const t0 = performance.now();
    setSelected(null);
    setSlot(null);
    let list = Array.isArray(products) && selected?.id === s.id ? products : null;
    if (!list) { try { list = (await api?.fetchStoreProducts?.(s)) || []; } catch { list = []; } }
    let layout = layouts.current[s.id] ?? store.get(`bruno-mall-layout:${s.id}`, null);
    if (!layout && fetchStoreLayout) { try { layout = await fetchStoreLayout(s); } catch { layout = null; } }
    setRoomProducts(list);
    setInside(s);
    setEditing(false);
    if (eng.current?.mode !== 'floor' || floors[eng.current.floorIndex]?.id !== s.floorId) await eng.current?.focusStore(s.id);
    const wait = Math.max(0, 420 - (performance.now() - t0)); // la burbuja siempre se ve completa
    if (wait) await new Promise((r) => setTimeout(r, wait));
    const done = eng.current?.enterStore(s, list, layout);
    setEntering((e) => (e ? { ...e, phase: 'out' } : e));
    setTimeout(() => setEntering(null), 520);
    await done;
    return list;
  }
  const close = () => { setSelected(null); setSlot(null); eng.current?.select(null); };
  const sendChat = (e) => { e?.preventDefault(); const t = chat.trim(); if (!t) return; eng.current?.say(t); setChat(''); };
  const setCamMode = (m) => { setCam(m); eng.current?.setCamMode(m); };
  const pickCam = (m) => { store.set('bruno-mall-cam', m); setCamMode(m); };
  const openAvatar = async () => {
    close();
    setPerson(null);
    if (eng.current?.mode === 'tower') await eng.current.enterFloor(0);
    setAvatarOpen(true);
    setCamMode('orbit');
  };
  const closeAvatar = (saveIt) => {
    // cuerpo premium sin comprar: primero la compra (el editor sigue abierto con el look elegido)
    if (saveIt && isPremiumBody(avatar.body) && Array.isArray(ownedBodies) && !ownedBodies.includes(avatar.body) && onLockedBody) { onLockedBody(avatar.body, avatar); return; }
    setAvatarOpen(false);
    setCamMode(store.get('bruno-mall-cam', 'third'));
    if (saveIt) { store.set('bruno-mall-avatar', avatar); onSaveAvatar?.(avatar); flash(S.avatarSaved); }
  };
  const startEdit = () => { closeProduct(); setEditing(true); setEditSel(null); eng.current?.setEditMode(true); setLayoutNow(eng.current?.getLayout() || null); };
  const finishEdit = () => {
    const lay = eng.current?.getLayout();
    eng.current?.setEditMode(false);
    setEditing(false);
    setEditSel(null);
    if (inside && lay) {
      layouts.current[inside.id] = lay;
      store.set(`bruno-mall-layout:${inside.id}`, lay);
      onSaveStoreLayout?.(inside, lay);
      flash(S.layoutSaved);
    }
  };
  const toggleSave = (s) => {
    const on = !saved.has(s.id);
    setSaved((x) => { const n = new Set(x); if (on) n.add(s.id); else n.delete(s.id); return n; });
    if (onToggleSaveStore) {
      Promise.resolve(onToggleSaveStore(s, on)).then(() => flash(on ? S.storeSavedToast : S.storeRemovedToast)).catch((e) => {
        setSaved((x) => { const n = new Set(x); if (on) n.delete(s.id); else n.add(s.id); return n; });
        flash(e?.message || S.loadFail);
      });
    }
  };
  // ---------- ficha de producto dentro de la tienda ----------
  const openProduct = (p) => {
    setProduct(p);
    eng.current?.highlightProduct(p.id);
    // recordatorio: los productos que viste aparecen en los cuadros cuando no hay publicidad
    const img = p.image || p.images?.[0] || p.thumbnail || '';
    const seen = [{ id: String(p.id), title: p.title, image: img, priceLabel: Number.isFinite(p.price) ? money(p.price, p.currency) : '', storeId: inside?.id || p.storeId || null, product: { id: p.id, title: p.title, price: p.price, currency: p.currency, image: img } },
      ...store.get('bruno-mall-seen', []).filter((x) => x.id !== String(p.id))].slice(0, 12);
    store.set('bruno-mall-seen', seen);
    eng.current?.setReminders(seen);
  };
  // tocar una valla o un cuadro
  const openProductIn = async (storeId, productId, fallback) => {
    const st = storeId && storeById.get(String(storeId));
    if (!st) { if (fallback) onOpenProduct?.(fallback, null); return; }
    const list = await goInside(st);
    const p = (list || []).find((x) => String(x.id) === String(productId));
    if (p) { setProduct(p); eng.current?.highlightProduct(p.id); } else if (fallback) onOpenProduct?.(fallback, st);
  };
  tapBoardRef.current = (c) => {
    if (!c) return;
    if (c.kind === 'art') { flash(`${S.openSign === 'ABIERTO' ? c.title : (c.titleEn || c.title)} — ${c.artist}, ${c.year}`); return; }
    if (c.kind === 'product') { openProductIn(c.storeId, c.id, c.product); return; }
    const a = c.action || {};
    const st = a.store_id && storeById.get(String(a.store_id));
    if (a.type === 'join') { onJoin?.(); return; }
    if (a.type === 'web' && /^https:\/\//.test(a.url || '')) { window.open(a.url, '_blank', 'noopener,noreferrer'); return; }
    if (a.type === 'chat' && (a.user_id || st?.ownerId)) { onOpenChat?.(a.user_id || st.ownerId, st || null); return; }
    if (a.type === 'product' && a.product_id) { openProductIn(a.store_id, a.product_id, { id: a.product_id, title: c.title }); return; }
    if (st) { goInside(st); return; }
    if (a.store_id) onOpenStorePage?.({ id: a.store_id, name: c.title });
  };
  const closeProduct = () => { setProduct(null); eng.current?.highlightProduct(null); };
  const addToCart = async (p) => {
    if (!onAddToCart) { onOpenProduct?.(p, inside); return; }
    await onAddToCart(p, inside);
    flash(S.addedToast);
  };
  const isBoutique = editing && layoutNow?.style !== 'classic';
  // el joystick queda justo encima de la ficha de producto (referencia)
  useEffect(() => {
    if (!product) return undefined;
    const el = rootRef.current?.querySelector('.bml-pp');
    if (!el) return undefined;
    const ro = new ResizeObserver(() => rootRef.current?.style.setProperty('--pp-h', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, [product]);
  const share = async (s) => {
    const url = shareUrl(s);
    try {
      if (navigator.share) { await navigator.share({ title: s.name, url }); return; }
      await navigator.clipboard.writeText(url);
      flash(S.linkCopied);
    } catch { /* cancelled or blocked */ }
  };

  const floors = mall?.floors || [];
  const floor = floors[floorIdx];
  const floorAisles = (mall?.aisles || []).filter((a) => a.floorId === floor?.id);
  const countOn = (f) => (mall?.stores || []).filter((s) => s.floorId === f.id).length;
  const liveOn = (f) => (mall?.stores || []).filter((s) => s.floorId === f.id && s.isLive).length;
  const sel = selected;
  const selFloor = sel && floors.find((f) => f.id === sel.floorId);
  const selAisle = sel && mall.aisles.find((a) => a.id === sel.aisleId);
  const panelOpen = Boolean(sel || slot || avatarOpen);

  return (
    <div ref={rootRef} className={`bml-root bml-${theme} ${narrow ? 'bml-narrow' : ''} ${panelOpen ? 'bml-has-panel' : ''} ${inside ? 'bml-in-store' : ''} ${product ? 'bml-has-product' : ''} ${className}`}>
      <div ref={stageRef} className="bml-stage" />

      {/* top */}
      <div className="bml-top">
        <div className="bml-bar bml-glass">
          {onBack && <button type="button" className="bml-ib" onClick={onBack} aria-label="Back"><Icon d={P.back} /></button>}
          <label className="bml-search">
            <Icon d={P.search} size={17} />
            <input value={query} placeholder={S.search} aria-label={S.search} enterKeyHint="search"
              onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); }} onFocus={() => setSearchOpen(true)}
              onKeyDown={(e) => { if (e.key === 'Enter' && hits[0] && query.trim()) goToStore(hits[0]); }} />
            {query && <button type="button" className="bml-ib bml-ib--sm" onClick={() => setQuery('')} aria-label="Clear"><Icon d={P.close} size={15} /></button>}
          </label>
          <button type="button" className="bml-ib bml-alldir" onClick={() => setDirOpen(true)} aria-label={S.allStores} title={S.allStores} data-testid="mall-all-stores-top"><Icon d={P.storeList} size={18} /></button>
          {barExtra}
        </div>
        {searchOpen && query.trim() && (
          <div className="bml-suggest bml-glass" role="listbox">
            {hits.length === 0 && <p className="bml-empty">{S.noResults}</p>}
            {hits.slice(0, 7).map((s) => {
              const f = floors.find((x) => x.id === s.floorId);
              const a = mall.aisles.find((x) => x.id === s.aisleId);
              return (
                <button type="button" key={s.id} onClick={() => goToStore(s)}>
                  <span className="bml-logo">{s.logo ? <img src={s.logo} alt="" /> : s.name[0]}</span>
                  <span className="bml-two"><b>{s.name}</b><small>{f && floorLabel(f)} · {a && aisleLabel(a)} · {S.cats[s.category]}</small></span>
                </button>
              );
            })}
          </div>
        )}
        {/* Fila 2 (referencia): pestañas subrayadas B-Mall / PIUP + Filtros (categorías y «Te creamos la tienda» viven en Filtros) */}
        <div className="bml-tabsrow">
          <div className="bml-utabs" role="tablist">
            {Object.entries(S.tabs).filter(([k]) => k !== 'mall2d' || onOpen2D).map(([k, v]) => <button type="button" role="tab" key={k} aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => (k === 'mall2d' ? onOpen2D?.() : setTab(k))} data-testid={`mall-tab-${k}`}>{v}</button>)}
          </div>
          <button type="button" className={`bml-filterbtn ${filtersOpen || cat !== 'all' ? 'is-on-soft' : ''}`} onClick={() => setFiltersOpen((v) => !v)} aria-expanded={filtersOpen}>
            <Icon d={P.sliders} size={17} /> <span>{S.filters}</span>{cat !== 'all' && <em className="bml-badge">1</em>}
          </button>
        </div>
      </div>

      {filtersOpen && (
        <div className="bml-filters bml-glass" role="dialog" aria-label={S.filters}>
          <div className="bml-filters__head"><b>{S.filters}</b><button type="button" className="bml-ib" onClick={() => setFiltersOpen(false)} aria-label="Close"><Icon d={P.close} size={16} /></button></div>
          <p className="bml-kicker">{S.categories}</p>
          <div className="bml-chips bml-chips--wrap" role="toolbar">
            {Object.entries(S.cats).map(([k, v]) => <button type="button" key={k} className={`bml-chip ${cat === k ? 'is-on' : ''}`} onClick={() => setCat(k)} aria-pressed={cat === k}>{v}</button>)}
          </div>
          {onCreateStore && <button type="button" className="bml-chip bml-chip--cta" onClick={() => onCreateStore({})}><Icon d={P.sparkle} size={15} /> {S.weCreate}</button>}
          <div className="bml-filters__foot">
            <button type="button" className="bml-b" onClick={() => setCat('all')} disabled={cat === 'all'}>{S.clear}</button>
            <button type="button" className="bml-b bml-b--primary" onClick={() => setFiltersOpen(false)}>{S.done}</button>
          </div>
        </div>
      )}

      {/* elevator */}
      {floors.length > 0 && !inside && (
        <FloatingElevator floorIdx={floorIdx} label={floorIdx < 0 ? null : String(floors[floorIdx]?.number ?? '').padStart(2, '0')} towerIcon={<Icon d={P.tower} size={18} />} aria={S.floor}>
          <button type="button" className={`bml-lift ${floorIdx < 0 ? 'is-on' : ''}`} onClick={() => { close(); eng.current?.showTower(); }} aria-label={S.tower} title={S.tower}><Icon d={P.tower} size={18} /></button>
          {[...floors].reverse().map((f) => {
            const i = floors.indexOf(f);
            return (
              <button type="button" key={f.id} className={`bml-lift ${floorIdx === i ? 'is-on' : ''}`} style={{ '--fc': f.color }} onClick={() => { close(); eng.current?.enterFloor(i); }} aria-label={`${floorLabel(f)} ${f.name}`} title={`${floorLabel(f)} · ${f.name}`}>
                {String(f.number).padStart(2, '0')}{liveOn(f) > 0 && <i className="bml-livedot" />}
              </button>
            );
          })}
        </FloatingElevator>
      )}

      {/* controls */}
      <div className="bml-controls" role="toolbar">
        {/* una sola columna agrupada (referencia): + · − · reiniciar · mi avatar · día/noche; cámaras aparte dentro de un piso */}
        <div className="bml-ctl-group bml-glass">
          <button type="button" className="bml-ctl" onClick={() => eng.current?.zoom(0.75)} aria-label="Zoom in"><Icon d={P.plus} /></button>
          <button type="button" className="bml-ctl" onClick={() => eng.current?.zoom(1.33)} aria-label="Zoom out"><Icon d={P.minus} /></button>
          <span className="bml-ctl-sep" aria-hidden="true" />
          <button type="button" className="bml-ctl" onClick={() => eng.current?.reset()} aria-label={S.reset} title={S.reset}><Icon d={P.reset} /></button>
          <button type="button" className={`bml-ctl ${avatarOpen ? 'is-on' : ''}`} onClick={() => (avatarOpen ? closeAvatar(false) : openAvatar())} aria-label={S.myAvatar} title={S.myAvatar}><Icon d={P.user} /></button>
          {(() => {
            // un solo botón: Día → Noche → Día y noche reales (según la hora) → Día…
            const state = autoDay ? 'auto' : theme === 'dark' ? 'night' : 'day';
            const next = state === 'day' ? 'night' : state === 'night' ? 'auto' : 'day';
            const label = { day: S.day, night: S.night, auto: S.autoDay || 'Día y noche reales' }[state];
            const go = () => {
              if (next === 'auto') { setAutoDay(true); flash(S.autoDayOn || 'Día y noche reales'); }
              else { setAutoDay(false); setTheme(next === 'night' ? 'dark' : 'light'); flash(next === 'night' ? S.night : S.day); }
            };
            return (
              <button type="button" className={`bml-ctl ${autoDay ? 'is-on' : ''}`} onClick={go} aria-label={label} title={label} data-testid="mall-daynight">
                <Icon d={state === 'auto' ? 'M12 7v5l3 2M12 3a9 9 0 1 0 9 9' : state === 'night' ? P.moon : P.sun} />
              </button>
            );
          })()}
        </div>
        {floorIdx >= 0 && !editing && (
          <div className="bml-ctl-group bml-glass bml-move" role="group" aria-label={S.speed}>
            <button type="button" className={`bml-ctl ${mapOpen ? 'is-on' : ''}`} onClick={() => setMapOpen((v) => !v)} aria-label={S.mapTitle} title={S.mapTitle} aria-expanded={mapOpen} data-testid="mall-map-btn"><Icon d={P.mapIcon} /></button>
            <span className="bml-ctl-sep" aria-hidden="true" />
            {/* velocidad: cada toque cambia x1 → x2 → x3 */}
            <button type="button" className={`bml-ctl bml-ctl--txt ${speed > 1 ? 'is-on' : ''}`} onClick={() => setSpeed((k) => (k % 3) + 1)} title={S.speedTitle(speed)} aria-label={S.speedTitle(speed)} data-testid="mall-speed">x{speed}</button>
            <button type="button" className={`bml-ctl ${floating ? 'is-on' : ''}`} onClick={() => setFloating((v) => !v)} aria-pressed={floating} title={S.floatTitle} aria-label={S.floatTitle} data-testid="mall-float"><Icon d={P.float} /></button>
          </div>
        )}
        {floorIdx >= 0 && !editing && (
          <CamPicker cam={cam} S={S} onPick={pickCam} />
        )}
      </div>

      {/* bottom dock */}
      <section className={`bml-dock bml-glass ${editing || product ? 'is-hidden' : ''} ${dockMin ? 'is-min' : ''}`} data-testid="mall-dock">
        <button type="button" className="bml-dockmin" onClick={() => setDockMin((v) => { try { localStorage.setItem('bml-dock-min', v ? '0' : '1'); } catch { /* ignore */ } return !v; })}
          aria-expanded={!dockMin} aria-label={dockMin ? S.dockShow : S.dockHide} title={dockMin ? S.dockShow : S.dockHide} data-testid="mall-dock-toggle">
          <Icon d={dockMin ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} size={15} />
        </button>
        {floorIdx < 0 ? (
          <>
            <header className="bml-dock__head bml-dock__head--tower"><b>{S.exploreFloors}</b>
              <button type="button" className="bml-dirbtn" onClick={() => { close(); setDirOpen(true); }} data-testid="mall-all-stores"><Icon d={P.search} size={14} /> {S.allStoresShort}</button>
              <small className="bml-dock__meta">{mall ? `${S.stores(mall.stores.length)} · ${S.visitors(people.total)}` : S.loading}</small></header>
            <div className="bml-row">
              {floors.map((f, i) => (
                <button type="button" key={f.id} className="bml-floorcard" style={{ '--fc': f.color }} onClick={() => eng.current?.enterFloor(i)}>
                  <span className="bml-floorcard__n">{String(f.number).padStart(2, '0')}</span>
                  <span className="bml-two"><b>{f.name || floorLabel(f)}</b><small>{S.stores(countOn(f))}{liveOn(f) ? ` · ${S.liveNow(liveOn(f))}` : ''}{people.perFloor[f.id] ? ` · 👤 ${people.perFloor[f.id]}` : ''}</small>
                    <em className="bml-floorcard__go">{S.enterFloor}</em></span>
                </button>
              ))}
            </div>
          </>
        ) : inside ? (
          <>
            <header className="bml-dock__head"><b>{S.catalog}</b><small>{S.insideHint}</small></header>
            <div className="bml-row">
              {roomProducts.map((p) => (
                <button type="button" key={p.id} className="bml-mini" onClick={() => openProduct(p)}>
                  <span className="bml-mini__img"><ProductArt product={p} /></span>
                  <span className="bml-two"><b>{p.title}</b><small className="bml-price">{p.product_kind === 'digital' ? `${S.digital} · ` : ''}{Number.isFinite(p.price) ? money(p.price, p.currency) : ''}</small></span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <header className="bml-dock__head">
              <b><i style={{ background: floor?.color }} />{floor && floorLabel(floor)} · {floor?.name}</b>
              <small>{floor && S.stores(countOn(floor))}</small>
              <span className="bml-people"><Icon d={P.users} size={14} /> {S.peopleHere(people.total)}</span>
              <button type="button" className="bml-dirbtn" onClick={() => { close(); setDirOpen(true); }} data-testid="mall-all-stores" aria-label={S.allStores}><Icon d={P.search} size={14} /> {S.allStoresShort}</button>
            </header>
            <div className="bml-row bml-row--aisles">
              <div className="bml-aisles">
                {floorAisles.map((a) => (
                  <button type="button" key={a.id} className={`bml-chip ${aisleId === a.id ? 'is-on' : ''}`} onClick={() => eng.current?.setAisle(a.id)}>
                    <b>{aisleLabel(a)}</b>{a.name ? ` · ${a.name}` : ''}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </section>

      {mapOpen && mapPlan && !editing && (
        <MiniMap plan={mapPlan} me={mePos} S={S} floors={floors} floorLabel={floorLabel} aisleLabel={aisleLabel}
          inside={Boolean(inside)} onClose={() => setMapOpen(false)}
          onFloor={(i) => { close(); eng.current?.enterFloor(i).then(() => setMapPlan({ ...eng.current.getFloorPlan(i), at: Date.now() })); }}
          onGo={(id) => { close(); eng.current?.teleportTo(id); if (narrow) setMapOpen(false); }}
          onWalk={(x, z) => eng.current?.walkTo(x, z)}
          onWalkStore={(id) => { if (!eng.current?.walkToStore(id)) eng.current?.teleportTo(id); }}
          onEnter={(id) => { const st = sRef.current.get(id); setMapOpen(false); if (st) eng.current?.teleportTo(id).then(() => goInside(st)); }} />
      )}
      {promoteP && inside && <PromoteSheet product={promoteP} store={inside} S={S} onClose={() => setPromoteP(null)}
        onSend={async (req) => { await onPromoteProduct?.(promoteP, inside, req); setPromoteP(null); flash(S.promoteSent); }} />}

      {floorIdx >= 0 && !panelOpen && !editing && <Joystick onMove={(x, y) => eng.current?.setMove(x, y)} />}
      {floating && floorIdx >= 0 && !editing && (
        <div className="bml-fly" role="group" aria-label={S.flyTitle || 'Volar'} data-testid="mall-fly">
          {[[1, 'M6 15l6-6 6 6', S.flyUp || 'Subir'], [-1, 'M6 9l6 6 6-6', S.flyDown || 'Bajar']].map(([v, d, l]) => (
            <button type="button" key={v} className="bml-fly__btn" aria-label={l} title={l} data-testid={`mall-fly-${v > 0 ? 'up' : 'down'}`}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); eng.current?.setLift(v); clearInterval(liftBeat.current); liftBeat.current = setInterval(() => eng.current?.setLift(v), 200); }}
              onPointerUp={() => { clearInterval(liftBeat.current); eng.current?.setLift(0); }} onPointerCancel={() => { clearInterval(liftBeat.current); eng.current?.setLift(0); }}
              onLostPointerCapture={() => { clearInterval(liftBeat.current); eng.current?.setLift(0); }} onPointerLeave={(e) => { if (e.buttons === 0) { clearInterval(liftBeat.current); eng.current?.setLift(0); } }}>
              <Icon d={d} size={22} />
            </button>
          ))}
        </div>
      )}

      {/* ficha de producto dentro de la tienda (físico o digital) */}
      {inside && product && !editing && (
        <ProductPanel
          product={product}
          S={S}
          onClose={closeProduct}
          onAddToCart={addToCart}
          onBuyNow={(p) => (onBuyNow ? onBuyNow(p, inside) : onOpenProduct?.(p, inside))}
          onOpenPage={onOpenProduct ? (p) => onOpenProduct(p, inside) : undefined}
          onRotate={setRotateP}
          onPreview={setPreviewP}
          canBuyDigital={canBuyDigital}
          isOwner={!!canEditStore(inside)}
          onPromote={canEditStore(inside) && onPromoteProduct ? (p) => setPromoteP(p) : undefined}
        />
      )}
      {rotateP && <Rotate3DModal product={rotateP} S={S} onClose={() => setRotateP(null)} />}
      {previewP && <PreviewModal product={previewP} S={S} onClose={() => setPreviewP(null)} />}

      {nearId && !inside && !panelOpen && storeById.get(nearId) && (() => {
        const s = storeById.get(nearId);
        return (
          <div className="bml-near bml-glass" role="status">
            <span className="bml-logo">{s.logo ? <img src={s.logo} alt="" /> : s.name[0]}</span>
            {isOpenNow(s) === false
              ? <span className="bml-closedtag" data-testid="mall-near-closed"><Icon d={P.lock} size={14} /> {S.closedNow}{s.hours ? ` · ${S.closedSign === 'CERRADO' ? 'abre' : 'opens'} ${nextOpen(s) || ''}` : ''}</span>
              : <button type="button" className="bml-b bml-b--primary" onClick={() => goInside(s)}><Icon d={P.enter} size={16} /> {S.enterNamed(s.name)}</button>}
            <button type="button" className="bml-b" onClick={() => openStore(s)}>{S.view}</button>
          </div>
        );
      })()}

      {inside && (
        <>
          {/* barra de la tienda (referencia): volver · nombre · Guardar tienda · carrito */}
          <div className="bml-storebar bml-glass" data-testid="mall-store-bar">
            {!editing && <button type="button" className="bml-ib" onClick={() => eng.current?.exitStore()} aria-label={S.exit} title={S.exit}><Icon d={P.back} /></button>}
            <span className="bml-storebar__name"><b>{inside.name}</b><small>{(() => { const f = floors.find((x) => x.id === inside.floorId); const a = mall.aisles.find((x) => x.id === inside.aisleId); return `${f ? floorLabel(f) : ''} · ${a ? aisleLabel(a) : ''}`; })()}</small></span>
            {!editing && !canEditStore(inside) && <button type="button" className={`bml-savebtn ${saved.has(inside.id) ? 'is-on' : ''}`} onClick={() => toggleSave(inside)} aria-pressed={saved.has(inside.id)} data-testid="mall-save-store"><Icon d={P.bookmark} size={16} /> <span>{saved.has(inside.id) ? S.storeSaved : S.saveStore}</span></button>}
            {onOpenCart && !editing && <button type="button" className="bml-ib bml-cartbtn" onClick={onOpenCart} aria-label={S.cart} title={S.cart} data-testid="mall-cart-btn"><Icon d={P.bag} />{cartCount > 0 && <em className="bml-badge">{cartCount > 99 ? '99+' : cartCount}</em>}</button>}
          </div>
          {!editing && (
            <div className="bml-storetools" role="toolbar" aria-label={S.storeTools}>
              {canEditStore(inside) && onOpenCustomers && <button type="button" className="bml-chip bml-glass" onClick={() => onOpenCustomers(inside)} data-testid="mall-store-customers"><Icon d={P.card} size={15} /> {S.customers}</button>}
              {canEditStore(inside) && <button type="button" className="bml-chip bml-glass" onClick={startEdit} data-testid="mall-decorate"><Icon d={P.brush} size={15} /> {S.decorate}</button>}
              {canEditStore(inside) && onCustomizeStore && <button type="button" className="bml-chip bml-glass" onClick={() => onCustomizeStore(inside)} data-testid="mall-customize"><Icon d={P.door} size={15} /> {S.customize}</button>}
              {!canEditStore(inside) && onOpenStorePerks && <button type="button" className="bml-chip bml-glass" onClick={() => onOpenStorePerks(inside)} data-testid="mall-store-perks"><Icon d={P.bookmark} size={15} /> {S.perks}</button>}
              <button type="button" className="bml-chip bml-glass" onClick={() => onOpenBCard?.(inside)}><Icon d={P.card} size={15} /> {S.bcard}</button>
              <button type="button" className="bml-chip bml-glass" onClick={() => onOpenStore?.(inside)}><Icon d={P.bag} size={15} /> {S.openStore}</button>
            </div>
          )}
        </>
      )}

      {/* store editor (owner) */}
      {inside && editing && isBoutique && (
        <ShelfEditor
          S={S}
          sel={editSel?.kind === 'slot' ? editSel : null}
          products={roomProducts}
          layout={layoutNow}
          capacity={capacity}
          onAssign={(pid) => eng.current?.edit.assign(pid)}
          onAuto={() => eng.current?.edit.auto()}
          onLabel={(u, t) => eng.current?.edit.label(u, t)}
          onStyle={(st) => eng.current?.edit.setStyle(st)}
          onDone={finishEdit}
          onAddProduct={onAddProduct ? () => onAddProduct(inside) : undefined}
          onScan={onScanProduct ? (p) => onScanProduct(p, inside) : undefined}
        />
      )}
      {inside && editing && !isBoutique && (
        <section className="bml-editor bml-glass" aria-label={S.editTitle}>
          <header className="bml-editor__head">
            <b>{S.editTitle}</b>
            <small>{S.ownerDemo === undefined ? '' : ''}{S.dragHint}</small>
            <button type="button" className="bml-b" onClick={() => eng.current?.edit.setStyle('boutique')}>{S.boutique}</button>
            <button type="button" className="bml-b" onClick={() => eng.current?.edit.reset()}>{S.resetLayout}</button>
            <button type="button" className="bml-b bml-b--primary" onClick={finishEdit}>{S.done}</button>
          </header>
          {editSel ? (
            <div className="bml-editor__rows">
              {editSel.kind === 'product' ? (
                <div className="bml-opt"><span>{S.showOn}</span>
                  {DISPLAYS.map((d) => <button type="button" key={d} className={`bml-chip ${editSel.display === d ? 'is-on' : ''}`} onClick={() => eng.current?.edit.display(d)}>{S.displays[d]}</button>)}
                </div>
              ) : <div className="bml-opt"><span>{S.decor[editSel.kind] || ''}</span></div>}
              <div className="bml-opt">
                <button type="button" className="bml-chip" onClick={() => eng.current?.edit.rotate()}><Icon d={P.rotate} size={15} /> {S.rotate}</button>
                {editSel.kind !== 'product' && <button type="button" className="bml-chip" onClick={() => eng.current?.edit.remove()}><Icon d={P.trash} size={15} /> {S.remove}</button>}
              </div>
            </div>
          ) : (
            <div className="bml-editor__rows">
              <div className="bml-opt"><span>{S.walls}</span>
                {WALLS.map((w) => <button type="button" key={w} className={`bml-chip ${layoutNow?.walls?.type === w ? 'is-on' : ''}`} onClick={() => eng.current?.edit.walls(w)}>{S.wallTypes[w]}</button>)}
                {layoutNow?.walls?.type === 'color' && WALL_COLORS.map((c) => <button type="button" key={c} className={`bml-swatch ${layoutNow.walls.color === c ? 'is-on' : ''}`} style={{ background: c }} onClick={() => eng.current?.edit.walls('color', c)} aria-label={c} />)}
              </div>
              <div className="bml-opt"><span>{S.floorStyle}</span>
                {FLOORS.map((f) => <button type="button" key={f} className={`bml-chip ${layoutNow?.floor === f ? 'is-on' : ''}`} onClick={() => eng.current?.edit.floor(f)}>{S.floorTypes[f]}</button>)}
              </div>
              <div className="bml-opt"><span>{S.add}</span>
                {DECOR.map((d) => <button type="button" key={d} className="bml-chip" onClick={() => eng.current?.edit.addDecor(d)}>+ {S.decor[d]}</button>)}
              </div>
            </div>
          )}
        </section>
      )}

      {/* a person you tapped */}
      {person && (
        <div className="bml-person bml-glass" role="dialog" aria-label={person.name}>
          <span className="bml-person__av">{(person.name || '?')[0].toUpperCase()}</span>
          <span className="bml-two"><b>{person.name}</b>{person.bot && <small>{S.sampleTag}</small>}</span>
          <button type="button" className="bml-b bml-b--primary" onClick={() => { eng.current?.greet(person.id); eng.current?.say(S.hello(person.name)); setPerson(null); }}>👋 {S.greet}</button>
          <button type="button" className="bml-b" onClick={() => { setChat(`@${person.name} `); openChat(); setPerson(null); }}><Icon d={P.chat} size={15} /> <span className="bml-hide-sm">{S.reply}</span></button>
          {!person.bot && onOpenProfile && <button type="button" className="bml-b" onClick={() => onOpenProfile(person)}>{S.profile}</button>}
          <button type="button" className="bml-ib bml-ib--sm" onClick={() => setPerson(null)} aria-label="Close"><Icon d={P.close} size={15} /></button>
        </div>
      )}

      {/* chat de esta zona: botón flotante de HIVE (se arrastra como el de los pisos) con un chat simple; la conversación completa sigue en HIVE */}
      {floorIdx >= 0 && !panelOpen && !editing && !avatarOpen && !product && !dirOpen && (
        <FloatingElevator aria={S.chatPlaceholder} floorIdx={-1} storageKey="bruno_mall_chatfab" defaultPos={{ side: 'right', y: 0.6 }} fabClass="bml-hivefab"
          boxTestId="mall-hive-chat" btnTestId="mall-chat-open" badge={chatUnread || null} onToggle={(o) => { setChatOpen(o); if (o) setTimeout(() => chatRef.current?.focus(), 80); }}
          towerIcon={hiveLogo ? <img src={hiveLogo} alt="HIVE" className="bml-hivefab__logo" draggable={false} /> : <Icon d={P.chat} size={20} />}
          renderPanel={(close) => (
            <div className="bml-hivechat bml-glass" data-dropdown="" data-testid="mall-chat-bar" onKeyDown={(e) => { if (e.key === 'Escape') close(); }}>
              <header className="bml-hivechat__head">
                {hiveLogo && <img src={hiveLogo} alt="" className="bml-hivechat__logo" />}
                <span className="bml-hivechat__title"><b>HIVE</b><small>{S.hiveArea || 'Chat de esta zona del B-Mall'}</small></span>
                {onOpenHive && <button type="button" className="bml-b bml-hivechat__open" onClick={() => onOpenHive()} data-testid="mall-chat-hive-open">{S.openHive || 'Abrir HIVE'}</button>}
                <button type="button" className="bml-ib bml-ib--sm" onClick={close} aria-label={S.chatClose} data-testid="mall-chat-close"><Icon d={P.close} size={15} /></button>
              </header>
              <div className="bml-hivechat__log" data-testid="mall-chat-log">
                {chatLog.length === 0 ? <p className="bml-hivechat__empty">{S.hiveEmpty || 'Saluda a quien está cerca: lo que escribas aparece en una burbuja sobre tu avatar.'}</p>
                  : chatLog.map((m) => (
                    <p key={m.k} className={`bml-hivechat__msg ${m.me ? 'is-me' : ''}`}>{!m.me && <b>{m.name || '—'}</b>}<span>{m.text}</span></p>
                  ))}
              </div>
              <form className="bml-hivechat__form" onSubmit={(e) => sendChat(e)}>
                <input ref={chatRef} value={chat} onChange={(e) => setChat(e.target.value.slice(0, 90))} placeholder={S.chatPlaceholder} aria-label={S.chatPlaceholder} enterKeyHint="send" />
                <button type="submit" className="bml-ib bml-ib--sm" aria-label={S.send}><Icon d={P.send} size={16} /></button>
              </form>
              <div className="bml-hivechat__emos">
                {[['wave', '👋'], ['happy', '😄'], ['dance', '💃'], ['heart', '❤️']].map(([k, e]) => (
                  <button type="button" key={k} className="bml-emo" onClick={() => eng.current?.emote(k)} aria-label={S.emotes[k]} title={S.emotes[k]}>{e}</button>
                ))}
              </div>
            </div>
          )} />
      )}

      {/* directorio general de tiendas */}
      {dirOpen && (
        <aside data-swipe-sheet="" className="bml-panel bml-panel--dir bml-glass" aria-label={S.allStores} data-testid="mall-dir">
          <div className="bml-body">
            <div className="bml-avhead"><b>{S.allStores}</b><button type="button" className="bml-ib bml-ib--sm" onClick={() => setDirOpen(false)} aria-label="Close" data-testid="mall-dir-close"><Icon d={P.close} size={15} /></button></div>
            <p className="bml-dir__hint">{S.allStoresHint}</p>
            <label className="bml-dir__search"><Icon d={P.search} size={16} /><input value={dirQ} onChange={(e) => setDirQ(e.target.value.slice(0, 80))} placeholder={S.allStoresSearch} aria-label={S.allStoresSearch} enterKeyHint="search" data-testid="mall-dir-input" /></label>
            <ul className="bml-dir__list">
              {dirRows === null && <li className="bml-dir__empty">{S.loading}</li>}
              {dirRows && !dirRows.length && <li className="bml-dir__empty">{S.allStoresNone}</li>}
              {(dirRows || []).map((s) => {
                const here = storeById.get(s.id);
                const logo = s.logo || s.logo_url || s.avatar;
                return (
                  <li key={s.id} className="bml-dir__row">
                    <span className="bml-dir__logo">{logo ? <img src={logo} alt="" /> : (s.name || '?')[0].toUpperCase()}</span>
                    <span className="bml-two"><b>{s.name}</b><small>{[s.category || s.kind_label, s.location, here ? S.inThisMall : null].filter(Boolean).join(' · ')}</small></span>
                    <button type="button" className={`bml-b ${saved.has(s.id) ? 'is-on' : ''}`} onClick={() => toggleSave(here || s)} aria-pressed={saved.has(s.id)} data-testid={`mall-dir-add-${s.id}`}>{saved.has(s.id) ? `✓ ${S.added}` : `+ ${S.add}`}</button>
                    <button type="button" className="bml-ib bml-ib--sm" onClick={() => { setDirOpen(false); if (here) goInside(here); else onOpenStorePage?.(s); }} aria-label={here ? S.enterStore : S.viewStore}><Icon d={P.enter} size={15} /></button>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      )}

      {/* avatar editor */}
      {avatarOpen && (
        <aside data-swipe-sheet="" className="bml-panel bml-panel--avatar bml-glass" aria-label={S.avatarTitle}>
          <button type="button" className="bml-grab" aria-hidden="true" tabIndex={-1} />
          <div className="bml-body">
            <div className="bml-avhead"><b>{S.avatarTitle}</b><button type="button" className="bml-ib bml-ib--sm" onClick={() => closeAvatar(false)} aria-label="Close"><Icon d={P.close} size={15} /></button></div>
            <AvatarEditor avatar={avatar} setAvatar={setAvatar} S={S} floating={floating} setFloating={setFloating} flash={flash} ownedBodies={ownedBodies} />
            <button type="button" className="bml-b bml-b--primary bml-b--wide" onClick={() => closeAvatar(true)}>{S.save}</button>
          </div>
        </aside>
      )}

      {hint && mall && <p className="bml-hint" role="status">{floorIdx < 0 ? S.towerHint : S.walkHint}</p>}

      {/* store panel */}
      {sel && (
        <aside className={`bml-panel bml-glass ${full ? 'is-full' : ''}`} aria-label={sel.name}>
          <button type="button" className="bml-grab" onClick={() => setFull((v) => !v)} aria-label="Expand" />
          <div className="bml-cover" style={{ '--c': selFloor?.color || '#FF7000' }}>
            {sel.cover && <img className="bml-cover__img" src={sel.cover} alt="" loading="lazy" decoding="async" />}
            <span className="bml-bubble">{sel.logo ? <img src={sel.logo} alt="" /> : <b>{sel.name[0]}</b>}</span>
            <span className="bml-cover__pill">{selFloor && floorLabel(selFloor)} · {selAisle && aisleLabel(selAisle)}</span>
            {sel.isLive && <span className="bml-cover__live">● {S.live}</span>}
            <button type="button" className="bml-ib bml-ib--glass bml-cover__x" onClick={close} aria-label="Close"><Icon d={P.close} size={16} /></button>
          </div>
          <div className="bml-body">
            <h2 className="bml-title">{sel.name}{sel.bcardId && <span className="bml-verified" title="B-Card"><Icon d={P.check} size={11} sw={3.2} /></span>}</h2>
            <p className="bml-meta">
              <span>{sel.subcategory || S.cats[sel.category]}</span>
              {sel.rating ? <span>★ {sel.rating.toFixed(1)} <small>({sel.reviews} {S.reviews})</small></span> : null}
              {sel.productsCount ? <span>{S.items(sel.productsCount)}</span> : null}
              {sel.isPiup && <span className="bml-tag">{S.piup}</span>}
              {sel.openNow != null && <span className={sel.openNow ? 'bml-ok' : 'bml-no'}>{sel.openNow ? S.openNow : S.closed}</span>}
            </p>
            {(sel.username || sel.ownerName) && (
              <button type="button" className="bml-owner" onClick={() => onOpenBCard?.(sel)}>
                <span className="bml-owner__av">{sel.avatar ? <img src={sel.avatar} alt="" /> : (sel.ownerName || sel.username)[0].toUpperCase()}</span>
                <span className="bml-two"><b>{sel.ownerName || sel.name}</b><small>@{sel.username} · {S.bcard}</small></span>
                <Icon d={P.card} size={18} />
              </button>
            )}
            {sel.description && <p className="bml-desc">{sel.description}</p>}
            <div className="bml-actions">
              <button type="button" className="bml-b bml-b--primary" onClick={() => goInside(sel)}><Icon d={P.enter} size={16} /> {S.enterStore}</button>
              <button type="button" className="bml-b" onClick={() => onOpenStore?.(sel)}><Icon d={P.bag} size={16} /> {S.openStore}</button>
              <button type="button" className="bml-b" onClick={() => onOpenBCard?.(sel)}><Icon d={P.card} size={16} /> {S.bcard}</button>
              {Number.isFinite(sel.lat) && Number.isFinite(sel.lng) && <button type="button" className="bml-b" onClick={() => onOpenMap?.(sel)}><Icon d={P.pin} size={16} /> {S.map}</button>}
              <button type="button" className={`bml-b ${saved.has(sel.id) ? 'is-on' : ''}`} onClick={() => toggleSave(sel)} aria-pressed={saved.has(sel.id)}><Icon d={P.bookmark} size={16} /> {saved.has(sel.id) ? S.saved : S.save}</button>
              <button type="button" className="bml-b" onClick={() => share(sel)}><Icon d={P.share} size={16} /> {S.share}</button>
              {sel.phone && <a className="bml-b" href={`tel:${sel.phone.replace(/[^+\d]/g, '')}`}><Icon d={P.phone} size={16} /> {S.call}</a>}
            </div>
            <section className="bml-products">
              <header><b>{S.products}</b>{onOpenStore && <button type="button" onClick={() => onOpenStore(sel)}>{S.seeAll}</button>}</header>
              {products === 'loading' && <p className="bml-fine">{S.loading}</p>}
              {Array.isArray(products) && (
                <div className="bml-prow">
                  {products.map((p) => (
                    <button type="button" key={p.id} className="bml-product" onClick={() => onOpenProduct?.(p, sel)}>
                      <span className="bml-product__img">{p.image ? <img src={p.image} alt="" loading="lazy" decoding="async" /> : <Icon d={P.bag} size={22} />}</span>
                      <b>{p.title}</b>
                      {Number.isFinite(p.price) && <small>{money(p.price, p.currency)}</small>}
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </aside>
      )}

      {/* free spot */}
      {slot && (
        <aside data-swipe-sheet="" className="bml-panel bml-panel--slot bml-glass" aria-label={S.freeTitle}>
          <button type="button" className="bml-grab" aria-hidden="true" tabIndex={-1} />
          <div className="bml-body">
            <div className="bml-slot">
              <span className="bml-slot__icon"><Icon d={P.plus} size={26} /></span>
              <div className="bml-two">
                <b>{S.freeTitle}</b>
                <small>{(() => { const f = floors.find((x) => x.id === slot.floorId); const a = mall.aisles.find((x) => x.id === slot.aisleId); return `${f ? floorLabel(f) : ''} · ${a ? aisleLabel(a) : ''}`; })()}</small>
              </div>
              <button type="button" className="bml-ib" onClick={close} aria-label="Close"><Icon d={P.close} size={16} /></button>
            </div>
            <p className="bml-desc">{S.freeBody}</p>
            <button type="button" className="bml-b bml-b--primary bml-b--wide" onClick={() => onCreateStore?.(slot)}><Icon d={P.sparkle} size={16} /> {S.freeCta}</button>
            <p className="bml-fine">{S.freeFrom}</p>
          </div>
        </aside>
      )}

      {error && <div className="bml-toast" role="alert">{error}</div>}
      {toast && <div className="bml-toast" role="status">{toast}</div>}
      {entering && (
        <div className={`bml-door is-${entering.phase}`} style={{ '--door': entering.color }} aria-live="polite" role="status">
          <div className="bml-door-bubble" />
          <div className="bml-door-label">
            <span className="bml-door-logo">{entering.logo ? <img src={entering.logo} alt="" /> : (entering.name || '?').slice(0, 1)}</span>
            <b>{entering.name}</b>
          </div>
        </div>
      )}
    </div>
  );
}

// Virtual joystick: drag the knob; sends -1..1 on both axes (y down = back).
/** Ascensor flotante: un botón (muestra el piso actual) que se arrastra a cualquier borde de la pantalla y se queda pegado
 *  a la pared donde lo sueltas; al tocarlo se despliegan los pisos. */
function FloatingElevator({ children, label, towerIcon, aria, floorIdx, storageKey = 'bruno_mall_elev', defaultPos = { side: 'left', y: 0.32 }, fabClass = '', boxTestId = 'mall-elevator', btnTestId = 'mall-elevator-btn', renderPanel, badge, onToggle }) {
  const [open, setOpenRaw] = useState(false);
  const setOpen = useCallback((v) => setOpenRaw((o) => { const n = typeof v === 'function' ? v(o) : v; if (n !== o) onToggle?.(n); return n; }), [onToggle]);
  const [pos, setPos] = useState(() => { try { return JSON.parse(localStorage.getItem(storageKey)) || defaultPos; } catch { return defaultPos; } });
  const [drag, setDrag] = useState(null); // { x, y } mientras arrastras
  const g = useRef(null);
  useEffect(() => { setOpen(false); }, [floorIdx]);
  const down = (e) => { g.current = { x0: e.clientX, y0: e.clientY, moved: false, id: e.pointerId }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = (e) => {
    const s = g.current; if (!s || s.id !== e.pointerId) return;
    if (!s.moved && Math.hypot(e.clientX - s.x0, e.clientY - s.y0) < 8) return;
    s.moved = true; setOpen(false); setDrag({ x: e.clientX, y: e.clientY });
  };
  const up = (e) => {
    const s = g.current; g.current = null;
    if (!s) return;
    if (!s.moved) { setOpen((v) => !v); return; }
    const W = window.innerWidth; const H = window.innerHeight;
    const next = { side: e.clientX < W / 2 ? 'left' : 'right', y: Math.min(0.78, Math.max(0.12, e.clientY / H)) };
    setPos(next); setDrag(null);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* sin almacenamiento */ }
  };
  // No se monta encima de otros controles: busca el hueco libre más cercano en su borde (al lado o abajo).
  const box = useRef(null);
  const [fitTop, setFitTop] = useState(null);
  const fit = useCallback(() => {
    const el = box.current; const host = el?.offsetParent; if (!el || !host) return;
    const hr = host.getBoundingClientRect(); const S = 44; const M = 8;
    const x0 = pos.side === 'left' ? hr.left + 10 : hr.right - 10 - S; const x1 = x0 + S;
    const busy = [];
    host.querySelectorAll('button, .bml-glass, [role=toolbar], .bml-stickzone.is-active').forEach((o) => {
      if (el.contains(o)) return;
      const ofab = o.closest('.bml-elevfab'); if (ofab && !o.classList.contains('bml-elevfab__btn')) return; // de otro botón flotante solo cuenta el botón, no su lista
      const r = o.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
      const cs = getComputedStyle(o); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return;
      if (r.right <= x0 - M || r.left >= x1 + M) return;
      busy.push([r.top - hr.top - M, r.bottom - hr.top + M]);
    });
    const want = pos.y * hr.height - S / 2; const lo = 0.06 * hr.height; const hi = 0.86 * hr.height - S;
    const free = (y) => busy.every(([a, b]) => y + S <= a || y >= b);
    let best = null;
    for (let d = 0; d <= hr.height && best == null; d += 4) {
      for (const y of [want + d, want - d]) if (y >= lo && y <= hi && free(y)) { best = y; break; }
    }
    setFitTop(best == null ? null : Math.round(best));
  }, [pos]);
  useLayoutEffect(() => { if (drag) return undefined; fit(); const id = setInterval(fit, 900); window.addEventListener('resize', fit); return () => { clearInterval(id); window.removeEventListener('resize', fit); }; }, [fit, drag]);
  const style = drag ? { left: drag.x - 22, top: drag.y - 22, transition: 'none', position: 'fixed' } : { [pos.side]: 10, top: fitTop != null ? fitTop : `calc(${(pos.y * 100).toFixed(1)}% - 22px)` };
  return (
    <div ref={box} className={`bml-elevfab ${fabClass} ${open ? 'is-open' : ''} is-${pos.side} ${drag ? 'is-drag' : ''}`} style={style} data-testid={boxTestId}>
      <button type="button" className="bml-elevfab__btn bml-glass" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { g.current = null; setDrag(null); }} aria-label={aria} aria-expanded={open} data-testid={btnTestId}>
        {label ? <b>{label}</b> : towerIcon}
        {!renderPanel && <small>▾</small>}
        {badge ? <i className="bml-elevfab__badge">{badge}</i> : null}
      </button>
      {open && (renderPanel ? renderPanel(() => setOpen(false)) : <nav className="bml-elevator bml-glass bml-elevfab__list" aria-label={aria} data-dropdown="">{children}</nav>)}
    </div>
  );
}

/** Cámara en un desplegable: se ve solo la que está activa; al tocar se abren las tres. */
function CamPicker({ cam, S, onPick }) {
  const [open, setOpen] = useState(false);
  const modes = ['third', 'orbit', 'first'];
  return (
    <div className={`bml-ctl-group bml-glass bml-cams bml-campick ${open ? 'is-open' : ''}`} role="radiogroup" aria-label="Camera" data-testid="mall-campick">
      {(open ? modes : [cam]).map((m) => (
        <button type="button" key={m} role="radio" aria-checked={cam === m} className={`bml-ctl ${cam === m ? 'is-on' : ''}`} title={S.cam && S.camTitle[m]}
          onClick={() => { if (!open) { setOpen(true); return; } onPick(m); setOpen(false); }} data-testid={`mall-cam-${m}`}>{S.cam[m]}</button>
      ))}
    </div>
  );
}

function Joystick({ onMove }) {
  // Mando flotante: aparece justo donde tocas en la zona inferior izquierda y se esconde al soltar
  // (no hay que estirar el dedo hasta una esquina, y si no lo usas no estorba).
  const [k, setK] = useState({ x: 0, y: 0, on: false, cx: 0, cy: 0 });
  const finger = useRef(null); // solo el dedo que lo tomó lo mueve (los demás quedan libres para la cámara)
  const center = useRef({ x: 0, y: 0 });
  const R = 52;
  const move = (e) => {
    let x = (e.clientX - center.current.x) / R;
    let y = (e.clientY - center.current.y) / R;
    const l = Math.hypot(x, y);
    // si el dedo se va muy lejos, el mando lo sigue (como en los juegos)
    if (l > 1.6) { const pull = (l - 1.6) * R; center.current.x += (x / l) * pull; center.current.y += (y / l) * pull; x = (e.clientX - center.current.x) / R; y = (e.clientY - center.current.y) / R; }
    const l2 = Math.hypot(x, y);
    if (l2 > 1) { x /= l2; y /= l2; }
    const box = e.currentTarget.getBoundingClientRect();
    setK({ x, y, on: true, cx: center.current.x - box.left, cy: center.current.y - box.top });
    onMove(x, y);
  };
  const end = (e) => { if (e && finger.current !== e.pointerId) return; finger.current = null; setK((p) => ({ ...p, x: 0, y: 0, on: false })); onMove(0, 0); };
  return (
    <div
      className={`bml-stickzone ${k.on ? 'is-on' : ''}`}
      onPointerDown={(e) => { if (finger.current != null) return; finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); center.current = { x: e.clientX, y: e.clientY }; move(e); }}
      onPointerMove={(e) => { if (e.pointerId === finger.current) move(e); }}
      onPointerUp={end}
      onPointerCancel={end}
      role="application"
      aria-label="Joystick"
      data-testid="mall-joystick"
    >
      <div className={`bml-stick ${k.on ? 'is-on' : ''}`} style={{ left: k.cx - 56, top: k.cy - 56 }}>
        <span className="bml-stick__knob" style={{ transform: `translate(${k.x * 34}px, ${k.y * 34}px)` }} />
      </div>
    </div>
  );
}


/** Mapa desplegable del piso: dónde estás, pasillos y tiendas (abiertas, cerradas o 24 h). Tocar una tienda = llegar ya. */
function MiniMap({ plan, me, S, floors, floorLabel, aisleLabel, inside, onClose, onFloor, onGo, onWalk, onWalkStore, onEnter }) {
  // Mapa tipo GPS: nombres de los almacenes, tu flecha con la dirección en la que miras, tocar el piso = caminar hasta ahí
  // (con ruta punteada y destino), tocar un almacén = caminar, llegar ya o entrar. Al cerrar el mapa quedas donde llegaste.
  const [pick, setPick] = useState(null);
  const [big, setBig] = useState(false);
  const svgRef = useRef(null);
  const W = plan.w;
  const D = plan.d;
  const sx = (x) => x + W / 2;
  const sz = (z) => z + D / 2;
  const sel = plan.stores.find((s) => s.id === pick);
  const meHere = me && String(me.floorId) === String(plan.id);
  const goal = meHere && !inside ? me.goal : null;
  const short = (n) => (String(n || '').length > 11 ? `${String(n).slice(0, 10)}…` : n);
  const tapFloor = (e) => {
    if (e.target.closest('.bml-mm-store')) return;
    const svg = svgRef.current;
    if (!svg || !meHere || inside) return;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    setPick(null);
    onWalk?.(p.x - W / 2, p.y - D / 2);
  };
  const deg = (a) => (-(a || 0) * 180) / Math.PI;
  return (
    <section className={`bml-minimap bml-glass ${big ? 'is-big' : ''}`} data-dropdown="" data-swipe-sheet="" role="region" aria-label={S.mapTitle} data-testid="mall-minimap">
      <header className="bml-minimap__head">
        <b><Icon d={P.mapIcon} size={15} /> {S.mapTitle} · GPS</b>
        <span style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="bml-ib bml-ib--sm" onClick={() => setBig((v) => !v)} aria-label={big ? 'Reducir' : 'Ampliar'} data-testid="mall-minimap-big"><Icon d={big ? 'M9 9H4M9 9V4M15 9h5M15 9V4M9 15H4M9 15v5M15 15h5M15 15v5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} size={15} /></button>
          <button type="button" className="bml-ib bml-ib--sm" onClick={onClose} aria-label="Close" data-testid="mall-minimap-close"><Icon d={P.close} size={15} /></button>
        </span>
      </header>
      <div className="bml-minimap__floors" role="tablist">
        {floors.map((f, i) => (
          <button type="button" key={f.id} role="tab" aria-selected={plan.index === i} className={plan.index === i ? 'is-on' : ''} style={{ '--fc': f.color }} onClick={() => onFloor(i)} title={`${floorLabel(f)} · ${f.name}`}>{String(f.number).padStart(2, '0')}</button>
        ))}
      </div>
      <svg ref={svgRef} viewBox={`-1 -1 ${W + 2} ${D + 2}`} className="bml-minimap__svg" role="img" aria-label={S.mapTitle} onClick={tapFloor} data-testid="mall-minimap-svg">
        <rect x="0" y="0" width={W} height={D} rx="2.2" className="bml-mm-floor" style={{ stroke: plan.color }} />
        {plan.aisles.map((a) => (
          <g key={a.id}>
            <rect x="2.5" y={sz(a.z) - 0.8} width={W - 5} height="1.6" rx="0.8" className="bml-mm-lane" />
            <text x="1.2" y={sz(a.z) + 0.55} className="bml-mm-aisle">{a.code || ''}</text>
          </g>
        ))}
        {plan.boards.filter((b) => b.place === 'aisle').map((b, i) => <rect key={i} x={sx(b.x) - 0.35} y={sz(b.z) - 1.4} width="0.7" height="2.8" className="bml-mm-board" />)}
        {plan.stores.map((s) => {
          const y0 = sz(s.z) - (s.side > 0 ? 0 : 3.2);
          return (
            <g key={s.id} onClick={() => setPick(s.id)} className="bml-mm-store" data-testid={`mall-mm-store-${s.id}`}>
              <rect x={sx(s.x) - 2.5} y={y0} width="5" height="3.2" rx="0.5" className={`${s.open ? 'is-open' : 'is-closed'} ${s.h24 ? 'is-24' : ''} ${pick === s.id ? 'is-pick' : ''}`} />
              <rect x={sx(s.x) - 0.8} y={sz(s.z) - (s.side > 0 ? 0.25 : -0.05)} width="1.6" height="0.2" className="bml-mm-door" />
              <text x={sx(s.x)} y={y0 + 1.95} textAnchor="middle" className="bml-mm-name">{short(s.name)}</text>
            </g>
          );
        })}
        {goal && meHere && (
          <g data-testid="mall-mm-route">
            <line x1={sx(me.x)} y1={sz(me.z)} x2={sx(goal.x)} y2={sz(goal.z)} className="bml-mm-route" />
            <g transform={`translate(${sx(goal.x)} ${sz(goal.z)})`}><circle r="0.9" className="bml-mm-goal" /><circle r="0.35" fill="#fff" /></g>
          </g>
        )}
        {meHere && !inside && (
          <g transform={`translate(${sx(me.x)} ${sz(me.z)})`} data-testid="mall-mm-me">
            <circle r="1.9" className="bml-mm-me-pulse" />
            <g transform={`rotate(${deg(me.a)})`}><path d="M0 1.6 L1 -0.9 L0 -0.3 L-1 -0.9 Z" className="bml-mm-me-arrow" /></g>
          </g>
        )}
      </svg>
      <footer className="bml-minimap__foot">
        {sel ? (
          <>
            <span className="bml-two"><b>{sel.name}</b><small className={sel.open ? 'is-ok' : 'is-no'}>{sel.h24 ? S.open24 : sel.open ? S.openNow : S.closedNow}</small></span>
            <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {meHere && !inside && <button type="button" className="bml-b" onClick={() => { onWalkStore?.(sel.id); setPick(null); }} data-testid="mall-mm-walk">{S.walkThere || 'Ir caminando'}</button>}
              <button type="button" className="bml-b" onClick={() => onGo(sel.id)} data-testid="mall-mm-go">{S.goNow}</button>
              <button type="button" className="bml-b bml-b--primary" onClick={() => onEnter?.(sel.id)} data-testid="mall-mm-enter"><Icon d={P.enter} size={15} /> {S.enterStore}</button>
            </span>
          </>
        ) : (
          <small className="bml-mm-legend">{meHere && <span><i className="is-me" />{S.youAreHere}</span>}<span><i className="is-open" />{S.openNow}</span><span><i className="is-closed" />{S.closedNow}</span><span><i className="is-24" />24 h</span><em>{S.mapTapHint || S.mapHint}</em></small>
        )}
      </footer>
    </section>
  );
}

/** Solicitud de B-Promotion para un producto (dueño de la tienda). No cobra nada: el cobro de B-Promotion se conectará después. */
function PromoteSheet({ product, store: st, S, onClose, onSend }) {
  const [places, setPlaces] = useState(['aisle', 'wall']);
  const [action, setAction] = useState('product');
  const [url, setUrl] = useState('');
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toggle = (k) => setPlaces((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]));
  const okUrl = action !== 'web' || /^https:\/\/\S+\.\S+/.test(url.trim());
  const send = async () => {
    if (!places.length || !okUrl || busy) return;
    setBusy(true); setErr('');
    try { await onSend({ placements: places, action, url: action === 'web' ? url.trim() : '', days, product_id: product.id, store_id: st.id }); }
    catch (e) { setErr(e?.message || ''); setBusy(false); }
  };
  return (
    <div className="bml-modal" role="dialog" aria-label={S.promoteTitle} onClick={onClose}>
      <div className="bml-promote bml-glass" data-swipe-sheet="" onClick={(e) => e.stopPropagation()} data-testid="mall-promote-sheet">
        <header className="bml-minimap__head"><b><Icon d={P.sparkle} size={15} /> {S.promoteTitle}</b><button type="button" className="bml-ib bml-ib--sm" onClick={onClose} aria-label="Close" data-testid="mall-promote-close"><Icon d={P.close} size={15} /></button></header>
        <p className="bml-promote__prod"><span className="bml-mini__img"><ProductArt product={product} /></span><b>{product.title}</b></p>
        <p className="bml-kicker">{S.promoteWhere}</p>
        <div className="bml-chips bml-chips--wrap">
          {[['aisle', S.placeAisle], ['wall', S.placeWall], ['exterior', S.placeExterior]].map(([k, l]) => <button type="button" key={k} className={`bml-chip ${places.includes(k) ? 'is-on' : ''}`} aria-pressed={places.includes(k)} onClick={() => toggle(k)}>{l}</button>)}
        </div>
        <p className="bml-kicker">{S.promoteAction}</p>
        <div className="bml-chips bml-chips--wrap" role="radiogroup">
          {[['product', S.actProduct], ['store', S.actStore], ['chat', S.actChat], ['web', S.actWeb]].map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={action === k} className={`bml-chip ${action === k ? 'is-on' : ''}`} onClick={() => setAction(k)}>{l}</button>)}
        </div>
        {action === 'web' && <input className="bml-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={S.webUrl} inputMode="url" aria-label={S.webUrl} />}
        <p className="bml-kicker">{S.promoteDays}</p>
        <div className="bml-chips">{[7, 15, 30].map((d) => <button type="button" key={d} className={`bml-chip ${days === d ? 'is-on' : ''}`} onClick={() => setDays(d)}>{S.days(d)}</button>)}</div>
        <p className="bml-promote__note">{S.promoteNote}</p>
        {err && <p className="bml-pp__err" role="alert">{err}</p>}
        <button type="button" className="bml-b bml-b--primary bml-b--wide" onClick={send} disabled={busy || !places.length || !okUrl} data-testid="mall-promote-send">{S.promoteSend}</button>
      </div>
    </div>
  );
}
