import React, { useEffect, useRef, useState } from "react";
import { t as __t } from "@/contexts/LanguageContext";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Gift, Loader2, Plus, Trash2, Upload, Pencil, X, Star } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { OCTO_SHORT, OCTO_UNIT, GIFT_ANIMATIONS, fmtOcto, usdOfA } from "@/components/octo/octoFormat";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const EMOJIS = ["🎁", "💖", "🌹", "🔥", "⭐", "💎", "🚀", "👑", "🐙", "🎉", "🍕", "☕", "🎸", "🏆", "🦄", "🌈"];
const empty = { name: "", emoji: "🎁", image_url: "", animation: "float", price_usd: "1.00", accepted: ["A", "B", "C"], active: true };

const GiftForm = ({ initial, limits, onSaved, onCancel, token }) => {
  const [f, setF] = useState(initial ? { ...initial, price_usd: (initial.price_minor / 100).toFixed(2), image_url: initial.image_url || "" } : empty);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const headers = { Authorization: `Bearer ${token}` };
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggleCur = (c) => set("accepted", f.accepted.includes(c) ? f.accepted.filter((x) => x !== c) : [...f.accepted, c]);
  const upload = async (file) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) { brunoToast.error(__t("Solo PNG, JPG, WEBP o GIF")); return; }
    if (file.size > 3 * 1024 * 1024) { brunoToast.error(__t("La imagen debe pesar menos de 3 MB")); return; }
    setUploading(true);
    try { const fd = new FormData(); fd.append("file", file); const r = await axios.post(`${API}/albums/upload`, fd, { headers }); set("image_url", r.data.url); }
    catch (e) { brunoToast.error(detailMsg(e) || "No se pudo subir la imagen"); }
    finally { setUploading(false); }
  };
  const save = async () => {
    const price_minor = Math.round(parseFloat(f.price_usd || "0") * 100);
    const body = { name: f.name.trim(), emoji: f.image_url ? null : f.emoji, image_url: f.image_url || null, animation: f.animation, price_minor, accepted: f.accepted, active: f.active };
    setBusy(true);
    try {
      const r = initial ? await axios.patch(`${API}/creator-gifts/${initial.id}`, body, { headers }) : await axios.post(`${API}/creator-gifts`, body, { headers });
      brunoToast.success(initial ? "Regalo actualizado" : "Regalo creado"); onSaved(r.data);
    } catch (e) { brunoToast.error(detailMsg(e) || "No se pudo guardar"); }
    finally { setBusy(false); }
  };
  const price_minor = Math.round(parseFloat(f.price_usd || "0") * 100);
  const valid = f.name.trim() && (f.image_url || f.emoji) && f.accepted.length > 0 && price_minor >= (limits?.min_price_minor || 1) && price_minor <= (limits?.max_price_minor || 100000);
  return (
    <div className="rounded-2xl border p-4 space-y-3" data-testid="gift-form">
      <div className="flex items-center justify-between"><p className="font-semibold text-sm">{initial ? __t("Editar regalo") : __t("Nuevo regalo")}</p><button onClick={onCancel} className="w-8 h-8 rounded-full bg-muted grid place-items-center" data-testid="gift-form-cancel"><X className="w-4 h-4" /></button></div>
      <div className="flex items-start gap-4">
        <div className="w-24 h-24 rounded-2xl bg-muted grid place-items-center shrink-0 overflow-hidden" data-testid="gift-form-preview">
          {f.image_url ? <img src={f.image_url} alt="" className="w-16 h-16 object-contain" /> : <span className="text-5xl">{f.emoji}</span>}
        </div>
        <div className="flex-1 space-y-2 min-w-0">
          <Input value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={24} placeholder={__t("Nombre del regalo (máx. 24)")} data-testid="gift-form-name" />
          <div className="flex flex-wrap gap-1" data-testid="gift-form-emojis">
            {EMOJIS.map((e) => <button key={e} type="button" onClick={() => { set("emoji", e); set("image_url", ""); }} className={`w-8 h-8 rounded-lg text-lg ${f.emoji === e && !f.image_url ? "bg-primary/20 ring-2 ring-primary" : "bg-muted"}`} data-testid={`gift-form-emoji-${e.codePointAt(0).toString(16)}`}>{e}</button>)}
            <Input value={f.image_url ? "" : f.emoji} onChange={(e) => { set("emoji", e.target.value.slice(0, 8)); set("image_url", ""); }} className="h-8 w-16 text-center" placeholder="otro" data-testid="gift-form-emoji-custom" />
          </div>
          <div className="flex items-center gap-2">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => upload(e.target.files?.[0])} data-testid="gift-form-file" />
            <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => fileRef.current?.click()} disabled={uploading} data-testid="gift-form-upload">{uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Upload className="w-4 h-4 mr-1" /> {f.image_url ? "Cambiar imagen" : "Subir imagen"}</>}</Button>
            {f.image_url && <button type="button" className="text-xs text-muted-foreground underline" onClick={() => set("image_url", "")} data-testid="gift-form-remove-image">{__t("quitar imagen")}</button>}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="text-[11px] text-muted-foreground">Precio (US$ · 100 Oro = 1 US$)</span><Input type="number" step="0.01" min="0.10" value={f.price_usd} onChange={(e) => set("price_usd", e.target.value)} data-testid="gift-form-price" /><span className="text-[10px] text-muted-foreground">= {fmtOcto(price_minor, "A")} · {fmtOcto(price_minor, "B")} · {fmtOcto(price_minor, "C")}</span></label>
        <label className="block"><span className="text-[11px] text-muted-foreground">{__t("Animación")}</span>
          <select value={f.animation} onChange={(e) => set("animation", e.target.value)} className="h-10 w-full rounded-md border bg-background text-sm px-2" data-testid="gift-form-animation">{(limits?.animations || Object.keys(GIFT_ANIMATIONS)).map((a) => <option key={a} value={a}>{GIFT_ANIMATIONS[a] || a}</option>)}</select></label>
      </div>
      <div>
        <p className="text-[11px] text-muted-foreground mb-1">{__t("Qué Octo acepta este regalo")}</p>
        <div className="flex gap-2" data-testid="gift-form-accepted">
          {["A", "B", "C"].map((c) => <button key={c} type="button" onClick={() => toggleCur(c)} className={`h-8 px-3 rounded-full text-xs font-semibold border ${f.accepted.includes(c) ? "bg-primary text-primary-foreground border-primary" : "bg-muted"}`} aria-pressed={f.accepted.includes(c)} data-testid={`gift-form-accept-${c}`}>{OCTO_SHORT[c]}</button>)}
        </div>
        {f.accepted.length === 0 && <p className="text-[11px] text-destructive mt-1" data-testid="gift-form-accept-error">{__t("Elige al menos uno")}</p>}
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} data-testid="gift-form-active" /> {__t("Visible en mis lives")}</label>
      <Button className="w-full rounded-full" onClick={save} disabled={!valid || busy || uploading} data-testid="gift-form-save">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : initial ? __t("Guardar cambios") : __t("Crear regalo")}</Button>
    </div>
  );
};

// Regalos personalizados del creador: se muestran en sus lives junto al catálogo; BRUNO retiene el mismo 30 % en la moneda pagada.
export default function MyGiftsPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const headers = { Authorization: `Bearer ${token}` };
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | gift
  const load = () => axios.get(`${API}/creator-gifts/mine`, { headers }).then((r) => setData(r.data)).catch(() => brunoToast.error(__t("No se pudieron cargar tus regalos")));
  useEffect(() => { if (token) load(); /* eslint-disable-next-line */ }, [token]);
  const remove = async (g) => {
    if (!window.confirm(`¿Borrar «${g.name}»?`)) return;
    try { await axios.delete(`${API}/creator-gifts/${g.id}`, { headers }); brunoToast.success(__t("Regalo borrado")); load(); } catch (e) { brunoToast.error(detailMsg(e) || "No se pudo borrar"); }
  };
  const [featBusy, setFeatBusy] = useState(false);
  const toggleFeatured = async (g) => {
    if (featBusy) return;
    setFeatBusy(true);
    try { await axios.patch(`${API}/creator-gifts/${g.id}`, { featured: !g.featured }, { headers }); brunoToast.success(g.featured ? __t("Ya no está destacado") : `«${g.name}» aparecerá primero en tus lives`); await load(); } catch (e) { brunoToast.error(detailMsg(e) || "No se pudo actualizar"); }
    finally { setFeatBusy(false); }
  };
  const toggleActive = async (g) => {
    try { await axios.patch(`${API}/creator-gifts/${g.id}`, { active: !g.active }, { headers }); load(); } catch (e) { brunoToast.error(detailMsg(e) || "No se pudo actualizar"); }
  };
  if (!data) return <div className="grid place-items-center py-24"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  const max = data.limits?.max_per_creator ?? 6;
  return (
    <div className="min-h-screen bg-background" style={{ paddingBottom: "calc(var(--content-bottom) + 1rem)" }} data-testid="my-gifts-page">
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur border-b">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="w-9 h-9 rounded-full hover:bg-muted grid place-items-center" aria-label="Volver" data-testid="my-gifts-back"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="font-bold text-lg flex items-center gap-2"><Gift className="w-5 h-5 text-primary" /> {__t("Mis regalos")}</h1>
          <span className="ml-auto text-xs text-muted-foreground" data-testid="my-gifts-count">{data.items.length}/{max}</span>
        </div>
      </div>
      <div className="max-w-3xl mx-auto px-4 py-5 space-y-4">
        <p className="text-xs text-muted-foreground">{__t("Diseña regalos propios para tus lives: emoji o imagen, nombre, animación y precio. Tú eliges qué Octo aceptan. Puedes")} <b>{__t("destacar uno")}</b> (★) para que aparezca el primero en el panel de regalos. Recibes el 70 % en la misma moneda con la que te lo envían (BRUNO retiene el 30 %). Precio entre {usdOfA(data.limits?.min_price_minor || 10)} y {usdOfA(data.limits?.max_price_minor || 100000)}.</p>
        {data.limits && data.limits.enabled === false && <p className="text-sm text-destructive" data-testid="my-gifts-disabled">{__t("Los regalos personalizados están desactivados temporalmente.")}</p>}
        {editing && <GiftForm key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? null : editing} limits={data.limits} token={token} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
        {!editing && <Button className="rounded-full" onClick={() => setEditing("new")} disabled={data.items.length >= max} data-testid="my-gifts-new"><Plus className="w-4 h-4 mr-1" /> {__t("Nuevo regalo")} {data.items.length >= max ? `(máximo ${max})` : ""}</Button>}
        {data.items.length === 0 ? <p className="text-sm text-muted-foreground text-center py-10" data-testid="my-gifts-empty">{__t("Aún no tienes regalos propios.")}</p> : (
          <ul className="grid sm:grid-cols-2 gap-3 pt-2" data-testid="my-gifts-list">
            {data.items.map((g) => (
              <li key={g.id} className={`rounded-2xl border p-3 flex items-center gap-3 relative ${g.active ? "" : "opacity-60"} ${g.featured ? "border-amber-400 bg-amber-500/5" : ""}`} data-testid={`my-gift-${g.id}`}>
                {g.featured && <span className="absolute -top-2 left-3 text-[10px] font-bold bg-amber-400 text-black rounded-full px-2 py-0.5 inline-flex items-center gap-1" data-testid={`my-gift-featured-${g.id}`}><Star className="w-3 h-3 fill-current" /> Destacado</span>}
                <div className="w-14 h-14 rounded-xl bg-muted grid place-items-center shrink-0 overflow-hidden">{g.image_url ? <img src={g.image_url} alt="" className="w-10 h-10 object-contain" /> : <span className="text-3xl">{g.emoji}</span>}</div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm truncate" data-testid={`my-gift-name-${g.id}`}>{g.name}</p>
                  <p className="text-[11px] text-muted-foreground" data-testid={`my-gift-price-${g.id}`}>{fmtOcto(g.price_minor, "A")} ({usdOfA(g.price_minor)}) · {GIFT_ANIMATIONS[g.animation] || g.animation}</p>
                  <p className="text-[11px] text-muted-foreground" data-testid={`my-gift-accepted-${g.id}`}>Acepta: {g.accepted.map((c) => OCTO_UNIT[c]).join(", ")}{g.active ? "" : " · oculto"}</p>
                </div>
                <div className="flex flex-col gap-1">
                  <button onClick={() => toggleFeatured(g)} className={`w-8 h-8 rounded-full grid place-items-center ${g.featured ? "bg-amber-400 text-black" : "bg-muted"}`} aria-label={g.featured ? "Quitar destacado" : "Destacar"} title={g.featured ? "Quitar destacado" : "Destacar (aparece primero)"} data-testid={`my-gift-feature-${g.id}`}><Star className={`w-3.5 h-3.5 ${g.featured ? "fill-current" : ""}`} /></button>
                  <button onClick={() => setEditing(g)} className="w-8 h-8 rounded-full bg-muted grid place-items-center" aria-label={__t("Editar")} data-testid={`my-gift-edit-${g.id}`}><Pencil className="w-3.5 h-3.5" /></button>
                  <button onClick={() => toggleActive(g)} className="h-6 px-2 rounded-full bg-muted text-[10px] font-semibold" data-testid={`my-gift-toggle-${g.id}`}>{g.active ? "Ocultar" : "Mostrar"}</button>
                  <button onClick={() => remove(g)} className="w-8 h-8 rounded-full bg-destructive/10 text-destructive grid place-items-center" aria-label={__t("Borrar")} data-testid={`my-gift-delete-${g.id}`}><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
