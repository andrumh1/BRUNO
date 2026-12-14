import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { ANTESALA_TEMPLATES } from "@/lib/antesala";
import { DEFAULT_DESIGN, EMPTY_CUSTOM_FIELDS, applyPreset, deepMerge, resolveDesign } from "@/lib/cardDesign";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const SAVE_FIELDS = ["card_type", "title", "subtitle", "description", "avatar_url", "banner_url", "gallery_photos", "gallery_videos", "social_links", "contact_info", "location", "locations", "custom_fields", "is_public", "show_in_feed", "is_animated", "is_draft", "card_design", "background_color", "text_color", "links", "showcase", "banner_credit", "gallery_credits"];
const BACKUP_TTL = 30 * 24 * 3600 * 1000; // la copia local del borrador se conserva 30 días
const RETRY_STEPS = [3000, 6000, 12000, 30000];
const hasText = (v) => typeof v === "string" && v.trim().length > 0;
/** Una tarjeta nueva solo se crea en el servidor cuando ya tiene contenido real (no al elegir tipo o plantilla). */
export const hasUserContent = (c) => {
  if (!c) return false;
  if (hasText(c.title) || hasText(c.subtitle) || hasText(c.description) || hasText(c.avatar_url) || hasText(c.banner_url)) return true;
  if ((c.gallery_photos || []).length || (c.gallery_videos || []).length || (c.links || []).some((l) => hasText(l?.url) || hasText(l?.title))) return true;
  if ((c.social_links || []).some((l) => hasText(l?.url))) return true;
  if (Object.values(c.contact_info || {}).some(hasText)) return true;
  const stable = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, k) => { o[k] = x[k]; return o; }, {}) : x));
  const cf = c.custom_fields || {};
  return Object.entries(cf).some(([k, v]) => {
    if (k in EMPTY_CUSTOM_FIELDS) return stable(v) !== stable(EMPTY_CUSTOM_FIELDS[k]); // solo cuenta si cambió respecto al vacío por defecto
    return Array.isArray(v) ? v.length > 0 : v && typeof v === "object" ? Object.values(v).some((x) => hasText(x) || (Array.isArray(x) && x.length)) : hasText(v);
  });
};

export const newCard = (type = "personal") => ({
  card_type: type, title: "", subtitle: "", description: "", avatar_url: "", banner_url: "", gallery_photos: [], gallery_videos: [], social_links: [], links: [], showcase: {},
  contact_info: {}, location: null, locations: [], custom_fields: EMPTY_CUSTOM_FIELDS, is_public: true, show_in_feed: true, is_animated: true, is_draft: true,
  card_design: applyPreset(DEFAULT_DESIGN, type === "invitacion" ? "inv_dorada" : type === "evento" ? "evt_neon" : ["oferta_trabajo", "busqueda_personal"].includes(type) ? "job_corporativo" : type === "solicitud_servicio" ? "job_oficios" : "modern"), // la Invitación nace con formato de invitación
});

const toPayload = (card) => {
  const out = {};
  SAVE_FIELDS.forEach((k) => { if (card[k] !== undefined) out[k] = card[k]; });
  out.location = card.location || {};
  out.contact_info = card.contact_info || {};
  out.background_color = card.card_design.background.color;
  out.text_color = card.card_design.colors.text;
  return out;
};

/* ── copia local de respaldo (por tarjeta): sobrevive a cierres, recargas y caídas de red ── */
const backupKey = (id) => `bruno_editor_backup:${id || "new"}`;
export const readBackup = (id) => {
  try {
    const b = JSON.parse(localStorage.getItem(backupKey(id)) || "null");
    if (!b || Date.now() - b.ts > BACKUP_TTL) { localStorage.removeItem(backupKey(id)); return null; }
    return b;
  } catch { return null; }
};
const writeBackup = (id, card, pos) => { try { localStorage.setItem(backupKey(id), JSON.stringify({ ts: Date.now(), card, pos })); } catch { /* cuota llena: seguimos con el servidor */ } };
export const clearBackup = (id) => { try { localStorage.removeItem(backupKey(id)); } catch { /* ignore */ } };
const sameContent = (a, b) => { try { return JSON.stringify(toPayload(a)) === JSON.stringify(toPayload(b)); } catch { return false; } };

// State + undo/redo + debounced autosave for the BRUNO Card Builder.
const fromSelection = () => {
  const q = new URLSearchParams(window.location.search);
  let type = q.get("type"), template = q.get("template");
  if (!type) { try { const p = JSON.parse(localStorage.getItem("bruno_pending_template") || "null"); if (p) { type = p.type; template = p.template; } } catch { /* ignore */ } }
  try { localStorage.removeItem("bruno_pending_template"); } catch { /* ignore */ }
  const c = newCard(type || "personal");
  if (template) c.card_design = applyPreset(c.card_design, template);
  const qTitle = (q.get("title") || "").trim().slice(0, 80); // BRUNO IA puede abrir el editor con el nombre ya escrito
  if (qTitle && !c.title) c.title = qTitle;
  const anteTpl = q.get("antesala");
  if (type === "antesala" && anteTpl) {
    const at = ANTESALA_TEMPLATES.find((x) => x.id === anteTpl);
    if (at) c.card_design = { ...applyPreset(c.card_design, at.preset), antesala: { template: at.id, layout: at.layout } };
  }
  // Recarga/corte antes del primer guardado en servidor: se restaura la copia local de la tarjeta nueva
  const b = readBackup(null);
  if (b?.card && hasUserContent(b.card) && (!type || b.card.card_type === type)) {
    const merged = { ...c, ...b.card, editor_pos: b.pos || null };
    if (template) merged.card_design = applyPreset(merged.card_design, template);
    return merged;
  }
  // Prefill desde un lugar recomendado del Mapa (Guardar lugares → "Crear tarjeta")
  try {
    const place = JSON.parse(localStorage.getItem("bruno_pending_place") || "null");
    localStorage.removeItem("bruno_pending_place");
    if (place && place.lat != null && place.lng != null) {
      c.title = place.name || c.title;
      c.subtitle = place.category_label || c.subtitle;
      c.location = { lat: place.lat, lng: place.lng, address: place.address || place.name || "", place_name: place.name || "", is_public_address: true };
      c.contact_info = { ...(c.contact_info || {}), ...(place.phone ? { phone: place.phone } : {}), ...(place.website ? { website: place.website } : {}) };
    }
  } catch { /* ignore */ }
  return c;
};

export const useCardBuilder = ({ cardId, token, onCreated, getPos }) => {
  const [card, setCardState] = useState(cardId ? null : fromSelection());
  const [id, setId] = useState(cardId || null);
  const [status, setStatus] = useState(cardId ? "loading" : "idle"); // loading | idle | dirty | saving | saved | error | offline
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState(null);
  const newRestored = !cardId && hasUserContent(readBackup(null)?.card);
  const [meta, setMeta] = useState({ has_draft: false, draft_updated_at: null, editor_pos: newRestored ? (readBackup(null)?.pos || null) : null, restored: newRestored });
  const [, bump] = useState(0);
  const hist = useRef({ past: [], future: [], lastPush: 0 });
  const dirty = useRef(newRestored);
  const saving = useRef(false);
  const inflight = useRef(null); const lastId = useRef(null);
  const failures = useRef(0);
  const latest = useRef(card);
  latest.current = card;
  const auth = { headers: { Authorization: `Bearer ${token}` } };

  const hydrate = useCallback((c) => { c.card_design = resolveDesign(c); c.custom_fields = deepMerge(EMPTY_CUSTOM_FIELDS, c.custom_fields || {}); return c; }, []);

  useEffect(() => {
    if (!cardId || cardId === id && card) return;
    setStatus("loading");
    axios.get(`${API}/cards/${cardId}?preview=1`, auth).then((r) => {
      const c = hydrate(r.data);
      const serverTs = Date.parse(c.draft_updated_at || c.updated_at || 0) || 0;
      const b = readBackup(cardId);
      let restored = false;
      if (b?.card && b.ts > serverTs + 1500 && !sameContent(hydrate({ ...b.card }), c)) { // la copia local es más reciente que el servidor: lo escrito no se pierde
        Object.assign(c, hydrate({ ...b.card }), { has_draft: c.has_draft, editor_pos: b.pos || c.editor_pos });
        dirty.current = true; restored = true;
      }
      setMeta({ has_draft: !!c.has_draft, draft_updated_at: c.draft_updated_at || null, editor_pos: c.editor_pos || b?.pos || null, restored });
      setCardState(c); setId(cardId); setStatus(restored ? "dirty" : "saved");
    }).catch((e) => {
      const b = readBackup(cardId);
      if (b?.card && !e.response) { // sin red: seguimos con la copia local y sincronizamos al volver
        setCardState(hydrate({ ...b.card })); setId(cardId); dirty.current = true;
        setMeta({ has_draft: false, draft_updated_at: null, editor_pos: b.pos || null, restored: true }); setStatus("offline"); return;
      }
      setError(e.response?.data?.detail || "No se pudo cargar la tarjeta"); setStatus("error");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId]);

  const update = useCallback((patch) => {
    setCardState((prev) => {
      if (!prev) return prev;
      const next = typeof patch === "function" ? patch(prev) : { ...prev, ...patch };
      const now = Date.now();
      const h = hist.current;
      if (now - h.lastPush > 700) h.past = [...h.past.slice(-49), prev];
      h.lastPush = now; h.future = [];
      dirty.current = true;
      return next;
    });
    setStatus((s) => (s === "saved" || s === "idle" ? "dirty" : s));
  }, []);

  // respaldo local inmediato de cada cambio (debounce corto)
  useEffect(() => {
    if (!card || !dirty.current) return;
    const t = setTimeout(() => writeBackup(id, latest.current, getPos?.()), 350);
    return () => clearTimeout(t);
  }, [card, id, getPos]);

  const updateDesign = useCallback((patch) => update((p) => ({ ...p, card_design: deepMerge(p.card_design, typeof patch === "function" ? patch(p.card_design) : patch) })), [update]);
  const setDesign = useCallback((design) => update((p) => ({ ...p, card_design: design })), [update]);
  const setPreset = useCallback((presetId) => update((p) => ({ ...p, card_design: applyPreset(p.card_design, presetId) })), [update]);
  const resetDesign = useCallback(() => update((p) => ({ ...p, card_design: applyPreset(p.card_design, p.card_design.preset) })), [update]);

  const undo = useCallback(() => { const h = hist.current; if (!h.past.length) return; const prev = h.past.pop(); h.future.push(latest.current); dirty.current = true; setCardState(prev); setStatus("dirty"); bump((n) => n + 1); }, []);
  const redo = useCallback(() => { const h = hist.current; if (!h.future.length) return; const next = h.future.pop(); h.past.push(latest.current); dirty.current = true; setCardState(next); setStatus("dirty"); bump((n) => n + 1); }, []);

  const applyServer = useCallback((data) => {
    setMeta((m) => ({ ...m, has_draft: !!data.has_draft, draft_updated_at: data.draft_updated_at || null }));
    setSavedAt(new Date());
  }, []);

  /** Guarda el borrador (servidor). Nunca publica: la publicación es un paso explícito (publish). */
  const save = useCallback(async (extra = {}) => {
    const c = latest.current; if (!c) return id;
    if (saving.current) { const r = await inflight.current; return r || id; } // espera el guardado en curso y devuelve el id real
    let done; inflight.current = new Promise((r) => { done = r; });
    saving.current = true; dirty.current = false; setStatus("saving");
    const pos = getPos?.();
    try {
      let res;
      if (id) res = await axios.put(`${API}/cards/${id}/draft`, { ...toPayload(c), ...extra, editor_pos: pos || undefined }, auth);
      else {
        res = await axios.post(`${API}/cards`, { ...toPayload(c), ...extra, is_draft: true }, auth);
        setId(res.data.id); clearBackup(null); writeBackup(res.data.id, c, pos); onCreated?.(res.data.id);
      }
      if (Object.keys(extra).length) setCardState((p) => ({ ...p, ...extra }));
      applyServer(res.data); failures.current = 0;
      if (!dirty.current) clearBackup(res.data.id);
      setStatus(dirty.current ? "dirty" : "saved");
      lastId.current = res.data.id;
      return res.data.id;
    } catch (e) {
      const d = e.response?.data?.detail;
      dirty.current = true; writeBackup(id, latest.current, pos);
      if (!e.response) { failures.current += 1; setStatus("offline"); return null; } // sin red: copia local lista, reintento automático
      failures.current += 1; setStatus("error"); setError((typeof d === "string" ? d : d?.message) || "Error al guardar");
      if (d?.code === "premium_required") window.dispatchEvent(new CustomEvent("bruno:premium-required", { detail: d }));
      return null;
    } finally { saving.current = false; done?.(lastId.current); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token]);

  // autoguardado: 1.2 s tras el último cambio; si falló, reintento con espera creciente (3 s → 30 s) sin perder nada
  useEffect(() => {
    if (!dirty.current || status === "loading" || status === "saving") return;
    if (!id && !hasUserContent(latest.current)) return; // elegir tipo/plantilla todavía no crea borrador en «Mis tarjetas»
    const delay = failures.current ? RETRY_STEPS[Math.min(failures.current - 1, RETRY_STEPS.length - 1)] : 1200;
    const t = setTimeout(() => { if (dirty.current && !saving.current) save(); }, delay);
    return () => clearTimeout(t);
  }, [card, status, save]);

  // al volver la conexión, sincroniza enseguida
  useEffect(() => {
    const on = () => { failures.current = 0; if (dirty.current) save(); };
    window.addEventListener("online", on); return () => window.removeEventListener("online", on);
  }, [save]);

  /** Publicar / Actualizar: aplica el borrador a la versión pública. Devuelve el id o null (402 activación, premium…). */
  const publish = useCallback(async () => {
    let cid = id;
    if (dirty.current || !cid) { cid = await save(); if (!cid) return null; }
    try {
      const r = await axios.post(`${API}/cards/${cid}/publish`, {}, auth);
      setCardState((p) => ({ ...p, is_draft: false })); setMeta((m) => ({ ...m, has_draft: false, draft_updated_at: null })); clearBackup(cid); setStatus("saved");
      return r.data.id;
    } catch (e) {
      const d = e.response?.data?.detail;
      if (d?.code === "activation_required") { window.dispatchEvent(new CustomEvent("bruno:activation-required", { detail: d })); return null; }
      if (d?.code === "premium_required") { window.dispatchEvent(new CustomEvent("bruno:premium-required", { detail: d })); return null; }
      setError((typeof d === "string" ? d : d?.message) || "No se pudo publicar"); setStatus("error"); return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, save, token]);

  /** Carga una versión restaurada (ya guardada como borrador en el servidor) como estado actual, sin pasar por el autosave. */
  const loadRestored = useCallback((data) => {
    dirty.current = false; hist.current = { past: [], future: [], lastPush: 0 }; if (id) clearBackup(id);
    setCardState(hydrate({ ...data })); setMeta((m) => ({ ...m, has_draft: !!data.has_draft, draft_updated_at: data.draft_updated_at || null, restored: false })); setStatus("saved"); setSavedAt(new Date());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  /** Descartar el borrador: tarjeta publicada → vuelve la versión pública; nunca publicada → se elimina. */
  const discard = useCallback(async () => {
    if (!id) { clearBackup(null); return { deleted: true }; }
    if (latest.current?.is_draft) { await axios.delete(`${API}/cards/${id}`, auth); clearBackup(id); return { deleted: true }; }
    const r = await axios.delete(`${API}/cards/${id}/draft`, auth);
    dirty.current = false; hist.current = { past: [], future: [], lastPush: 0 }; clearBackup(id);
    setCardState(hydrate(r.data)); setMeta({ has_draft: false, draft_updated_at: null, editor_pos: null, restored: false }); setStatus("saved");
    return { deleted: false };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token]);

  return { card, id, status, error, savedAt, meta, update, updateDesign, setDesign, setPreset, resetDesign, undo, redo, canUndo: hist.current.past.length > 0, canRedo: hist.current.future.length > 0, save, publish, discard, loadRestored, isNew: !id, isDirty: () => dirty.current };
};
