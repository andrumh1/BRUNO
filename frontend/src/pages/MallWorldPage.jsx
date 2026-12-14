/**
 * B-MALL 3D — el centro comercial de BRUNO para caminar: torre de 5 pisos, pasillos, tiendas en burbujas,
 * avatares de personas reales en vivo, chat 3D y tiendas que su dueño decora.
 * La vista de lista de siempre (buscador de publicaciones, PIUP oficial, carrito, mis tiendas) sigue en /mall?view=list.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { Bookmark, List, ShoppingCart, Store } from "lucide-react";
import { canBuyDigitalHere } from "@/lib/storePolicy";
import BrunoMall, { createMallApi, STRINGS_ES, STRINGS_PT, STRINGS_GN } from "@/components/BrunoMall";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeProvider";
import { useLanguage, t as __t } from "@/contexts/LanguageContext";
import AvatarBodySheet, { PENDING_AVATAR_KEY } from "@/components/mall/AvatarBodySheet";
import { StorePerksSheet } from "@/components/mall/StorePerks";
import { openHiveApp, HIVE_LOGO } from "@/lib/hive";
import "@/components/BrunoMap/bruno-app-theme.css";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const WS_URL = (process.env.REACT_APP_BACKEND_URL || "").replace(/^https:/, "wss:").replace(/^http:/, "ws:");

const mallApi = createMallApi({
  fetchMall: () => axios.get(`${API}/mall/world`).then((r) => r.data),
  fetchStoreProducts: (store) => axios.get(`${API}/mall/world/stores/${encodeURIComponent(store.id)}/products`, { params: { limit: 72 } }).then((r) => r.data.products || []),
  fetchAds: () => axios.get(`${API}/mall/world/ads`).then((r) => r.data.ads || []),
  fetchLoose: () => axios.get(`${API}/mall/world/loose`, { params: { limit: 160 } }).then((r) => r.data.products || []),
});

/** Presencia en vivo por WebSocket (/api/ws/mall). El servidor sella id, nombre y foto; reconecta solo. */
function mallPresence(token) {
  return {
    join(onPeople) {
      const others = new Map();
      let ws = null;
      let closed = false;
      let retry = 0;
      let pending = null;
      const emit = () => onPeople([...others.values()]);
      const open = () => {
        if (closed) return;
        ws = new WebSocket(`${WS_URL}/api/ws/mall?token=${encodeURIComponent(token)}`);
        ws.onopen = () => { retry = 0; if (pending) ws.send(JSON.stringify(pending)); };
        ws.onmessage = (e) => {
          let m; try { m = JSON.parse(e.data); } catch { return; }
          if (!m?.id) return;
          if (m.left) others.delete(m.id); else others.set(m.id, { ...m, seen: Date.now() });
          emit();
        };
        ws.onclose = () => { if (!closed) setTimeout(open, Math.min(15000, 1000 * 2 ** retry++)); };
      };
      open();
      const sweep = setInterval(() => { const now = Date.now(); let ch = false; for (const [k, v] of others) if (now - v.seen > 15000) { others.delete(k); ch = true; } if (ch) emit(); }, 5000);
      return {
        update: (st) => { pending = st; if (ws?.readyState === 1) ws.send(JSON.stringify(st)); },
        leave: () => { closed = true; clearInterval(sweep); try { ws?.close(); } catch { /* ignore */ } },
      };
    },
  };
}

export default function MallWorldPage() {
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const { resolved } = useTheme();
  const { language } = useLanguage();
  const [params] = useSearchParams();
  const apiRef = useRef(null);
  const presence = useMemo(() => (token ? mallPresence(token) : undefined), [token]);
  const self = useMemo(() => (user ? { name: (user.name || user.username || "").split(" ")[0], photo: user.avatar_url || "" } : undefined), [user]);
  const H = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  // B-Gamer como piso extra del B-Mall: solo si el usuario lo activó en Ajustes de B-Gamer
  const api = useMemo(() => (token ? createMallApi({
    fetchMall: async () => {
      const world = (await axios.get(`${API}/mall/world`)).data;
      try {
        const me = (await axios.get(`${API}/gamer/me`, H)).data;
        if (!me?.mall_floor) return world;
        const arc = (await axios.get(`${API}/gamer/arcade`, H)).data;
        const n = world.floors.length + 1;
        const fid = "arcade";
        return {
          floors: [...world.floors, { ...arc.floors[0], id: fid, number: n, label: `${__t("Piso")} ${n}`, name: "B-Gamer Arcade" }],
          aisles: [...world.aisles, ...arc.aisles],
          stores: [...world.stores, ...arc.stores.filter((x) => !x.is_door)],
        };
      } catch { return world; }
    },
    fetchStoreProducts: (store) => axios.get(`${API}/mall/world/stores/${encodeURIComponent(store.id)}/products`, { params: { limit: 72 } }).then((r) => r.data.products || []),
    fetchAds: () => axios.get(`${API}/mall/world/ads`).then((r) => r.data.ads || []),
  fetchLoose: () => axios.get(`${API}/mall/world/loose`, { params: { limit: 160 } }).then((r) => r.data.products || []),
  }) : mallApi), [token]); // eslint-disable-line react-hooks/exhaustive-deps
  // Cuerpos premium del avatar (US$3 c/u): cuáles tiene la cuenta y compra al guardar uno bloqueado
  const [bodies, setBodies] = useState(null);
  const [buyBody, setBuyBody] = useState(null); // { body, style }
  const loadBodies = () => (token ? axios.get(`${API}/mall/avatar/bodies`, H).then((r) => { setBodies(r.data); return r.data; }).catch(() => null) : Promise.resolve(null));
  useEffect(() => {
    loadBodies().then((b) => { // volviendo del pago: si ya es suyo, se guarda el look que había elegido
      let pend = null; try { pend = JSON.parse(sessionStorage.getItem(PENDING_AVATAR_KEY) || "null"); } catch { /* ignore */ }
      if (!pend || !b || !(b.owned || []).includes(pend.body)) return;
      try { sessionStorage.removeItem(PENDING_AVATAR_KEY); localStorage.setItem("bruno-mall-avatar", JSON.stringify(pend)); } catch { /* ignore */ }
      axios.put(`${API}/mall/avatar`, pend, H).catch(() => {});
      setAvatarKey((k) => k + 1);
    });
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  // Avatar guardado en la cuenta → disponible en cualquier dispositivo
  const [avatarKey, setAvatarKey] = useState(0);
  useEffect(() => {
    if (!token) return;
    axios.get(`${API}/mall/avatar`, H).then((r) => {
      if (!r.data) return;
      const next = JSON.stringify(r.data);
      let cur = null; try { cur = localStorage.getItem("bruno-mall-avatar"); } catch { /* ignore */ }
      if (cur !== next) { try { localStorage.setItem("bruno-mall-avatar", next); } catch { /* ignore */ } setAvatarKey((k) => k + 1); }
    }).catch(() => {});
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- compras, Mi B-Mall y capacidad del catálogo ----------
  const [cartCount, setCartCount] = useState(0);
  const [savedIds, setSavedIds] = useState(undefined);
  const [perksStore, setPerksStore] = useState(null); // beneficios de cliente dentro de la tienda 3D
  const [capacity, setCapacity] = useState(undefined);
  const loadCart = () => token && axios.get(`${API}/marketplace/cart`, H).then((r) => setCartCount((r.data.items || []).reduce((a, i) => a + (i.quantity || 1), 0))).catch(() => {});
  useEffect(() => {
    if (!token) return;
    loadCart();
    axios.get(`${API}/mall/saved-stores/ids`, H).then((r) => setSavedIds(r.data.ids || [])).catch(() => setSavedIds([]));
    axios.get(`${API}/mall/plan`, H).then((r) => setCapacity({ used: r.data.usage.used, limit: r.data.plan.products })).catch(() => {});
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const detail = (e, fb) => { const d = e?.response?.data?.detail; return (typeof d === "string" ? d : d?.message) || fb; };
  const addToCart = async (p) => {
    if (!user) { navigate("/login"); throw new Error(__t("Inicia sesión para comprar")); }
    try { await axios.post(`${API}/marketplace/cart/add`, { product_id: p.id, quantity: 1 }, H); }
    catch (e) {
      if (e?.response?.data?.detail?.code === "variant_required") { navigate(`/mall/p/${p.id}`); return; } // tiene color/talla: se elige en la ficha
      throw new Error(detail(e, __t("No se pudo agregar al carrito")));
    }
    loadCart();
  };
  const buyNow = async (p) => {
    // igual que «Comprar» en 2D: se paga solo este producto (no todo el carrito), con sus opciones, Octo-B y envío
    if (p.source === "piup") { navigate(p.url || "/mall/piup"); return; }
    if (!user) { navigate("/login?next=" + encodeURIComponent(`/mall/p/${p.id}?buy=1`)); return; }
    navigate(`/mall/p/${p.id}?buy=1`);
  };
  const toggleSaveStore = async (s, on) => {
    if (!user) { navigate("/login"); throw new Error(__t("Inicia sesión para guardar tiendas")); }
    try {
      if (on) await axios.post(`${API}/mall/saved-stores/${s.id}`, {}, H); else await axios.delete(`${API}/mall/saved-stores/${s.id}`, H);
      setSavedIds((ids) => (on ? [...new Set([...(ids || []), s.id])] : (ids || []).filter((x) => x !== s.id)));
    } catch (e) { throw new Error(detail(e, __t("No se pudo guardar la tienda"))); }
  };

  const goList = () => { try { localStorage.setItem("bruno_mall_mode", "list"); } catch { /* ignore */ } navigate("/mall?view=list"); };
  const barBtn = "bml-ib";
  const barExtra = (
    <>
      {user && <button type="button" className={barBtn} onClick={() => navigate("/mall/mine")} aria-label={__t("Mi B-Mall")} title={__t("Mi B-Mall")} data-testid="mall3d-my-mall"><Bookmark className="w-[18px] h-[18px]" /></button>}
      {user && <button type="button" className={barBtn} onClick={() => navigate("/mall/cart")} aria-label={__t("Carrito")} title={__t("Carrito")} data-testid="mall3d-cart"><ShoppingCart className="w-[18px] h-[18px]" /></button>}
      {user && <button type="button" className={`${barBtn} bml-hide-sm`} onClick={() => navigate("/mall/my-stores")} aria-label={__t("Mis tiendas")} title={__t("Mis tiendas")} data-testid="mall3d-my-stores"><Store className="w-[18px] h-[18px]" /></button>}
      <button type="button" className={barBtn} onClick={goList} aria-label={__t("Vista de lista")} title={__t("Vista de lista")} data-testid="mall3d-list-view"><List className="w-[18px] h-[18px]" /></button>
    </>
  );

  // Pantalla inmersiva: oculta las burbujas flotantes mientras está abierta
  useEffect(() => { document.documentElement.dataset.world = "1"; return () => { delete document.documentElement.dataset.world; }; }, []);

  return (
    <div className="fixed inset-x-0 top-0 z-0 bruno-mall-host" style={{ bottom: "var(--nav-reserve, 64px)" }} data-testid="mall-3d-page">
      <BrunoMall
        key={avatarKey}
        api={api}
        onPickStore={(s) => { if (s?.raw?.is_game) { navigate(`/gamer/game/${s.raw.game_id}`); return true; } return false; }}
        theme={resolved === "dark" ? "dark" : "light"}
        strings={{ es: STRINGS_ES, pt: STRINGS_PT, gn: STRINGS_GN }[language]}
        initialStoreId={params.get("store")}
        guest={!token}
        onJoin={() => navigate("/register?next=" + encodeURIComponent(window.location.pathname + window.location.search))}
        autoEnter={params.get("enter") === "1"}
        onAddToCart={addToCart}
        onBuyNow={buyNow}
        cartCount={cartCount}
        onOpenCart={() => navigate("/mall/cart")}
        savedStoreIds={savedIds}
        onToggleSaveStore={toggleSaveStore}
        onSearchStores={(q) => axios.get(`${API}/mall/stores`, { params: { q: q || undefined, limit: 40 } }).then((r) => r.data?.stores || [])}
        onOpenStorePage={(s) => navigate(`/mall/store/${s.id}`)}
        capacity={capacity}
        canBuyDigital={canBuyDigitalHere()}
        onAddProduct={(s) => navigate(`/mall/new?store=${encodeURIComponent(s.id)}&return=mall3d`)}
        onScanProduct={(p, s) => navigate(`/mall/scan/${p.id}?store=${encodeURIComponent(s.id)}`)}
        onCustomizeStore={(s) => navigate(`/mall/store/${s.id}/space`)}
        onBack={() => (window.history.length > 1 ? navigate(-1) : navigate("/reels"))}
        barExtra={barExtra}
        onOpenStore={(s) => navigate(`/mall/store/${s.id}`)}
        onOpenBCard={(s) => (s.bcardId ? navigate(`/c/${s.bcardId}`) : s.ownerId ? navigate(`/profile/${s.ownerId}`) : navigate(`/mall/store/${s.id}`))}
        onOpenProduct={(p) => navigate(p.url && p.source === "piup" ? p.url.replace("/marketplace/", "/mall/") : `/mall/p/${p.id}`)}
        onOpen2D={goList}
        onOpenMap={(s) => navigate(`/map?store=${s.id}`)}
        onCreateStore={() => navigate("/servicios/tienda-mall")}
        self={self}
        presence={process.env.REACT_APP_DEMO === "1" ? undefined : presence}
        demoCrowd={process.env.REACT_APP_DEMO === "1" ? ["Ana", "Leo", "Kim", "Sofía", "Mateo", "Valen"] : undefined}
        onOpenProfile={(person) => person?.id && navigate(`/profile/${person.id}`)}
        canEditStore={(s) => Boolean(user && s && s.ownerId === user.id)}
        onPromoteProduct={async (p, s, req) => {
          try { await axios.post(`${API}/mall/promotions/request`, req, H); }
          catch (e) { throw new Error(e?.response?.data?.detail || __t("No se pudo enviar la solicitud")); }
        }}
        onOpenHive={openHiveApp}
        hiveLogo={HIVE_LOGO}
        onOpenStorePerks={(s) => (user ? setPerksStore(s) : navigate("/login"))}
        onOpenCustomers={(s) => navigate(`/mall/store/${s.id}/clientes`)}
        onOpenChat={async (userId) => {
          if (!user) { navigate("/login"); return; }
          try { const r = await axios.post(`${API}/chats?participant_id=${encodeURIComponent(userId)}`, {}, H); navigate(`/chat/${r.data.id}`); }
          catch { navigate(`/profile/${userId}`); }
        }}
        fetchStoreLayout={(s) => axios.get(`${API}/mall/stores/${s.id}/layout`).then((r) => r.data || null)}
        onSaveStoreLayout={(s, layout) => axios.put(`${API}/mall/stores/${s.id}/layout`, layout, H)}
        onSaveAvatar={(style) => token && axios.put(`${API}/mall/avatar`, style, H).catch((e) => { const d = e?.response?.data?.detail; if (d?.code === "body_locked") setBuyBody({ body: d.body, style }); })}
        ownedBodies={token && bodies ? bodies.owned : null}
        onLockedBody={(body, style) => setBuyBody({ body, style })}
        apiRef={apiRef}
      />
      <AvatarBodySheet open={!!buyBody} onOpenChange={(v) => { if (!v) setBuyBody(null); }} body={buyBody?.body} owned={bodies?.owned || []} priceMinor={bodies?.price_usd_minor || 300}
        pendingStyle={buyBody?.style} onPurchased={() => loadBodies().then((b) => {
          const st = buyBody?.style;
          if (b && st && (b.owned || []).includes(st.body)) {
            try { sessionStorage.removeItem(PENDING_AVATAR_KEY); localStorage.setItem("bruno-mall-avatar", JSON.stringify(st)); } catch { /* ignore */ }
            axios.put(`${API}/mall/avatar`, st, H).catch(() => {});
            setBuyBody(null); setAvatarKey((k) => k + 1);
          }
        })} />
      {perksStore && <StorePerksSheet store={perksStore} onClose={() => setPerksStore(null)}
        onSavedChange={(on) => setSavedIds((ids) => (on ? [...new Set([...(ids || []), perksStore.id])] : (ids || []).filter((x) => x !== perksStore.id)))} />}
    </div>
  );
}
