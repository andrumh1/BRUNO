/* Editor de subtarjetas (Sección 2): «Agregar subtarjeta» desde el catálogo del tipo, formulario generado por esquema, estados
   (borrador · publicada · pausada · cerrada; vencida/agotada las calcula el servidor), orden y auditoría (@usuario · fecha · acción). */
import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Plus, Pause, Play, Lock, Trash2, ChevronUp, ChevronDown, Pencil, Loader2, Clock, Users, Eye, EyeOff, ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useLanguage } from "@/contexts/LanguageContext";
import { t as __t } from "@/contexts/LanguageContext";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import SubcardActivitySheet from "./SubcardActivitySheet";
import CardRefPicker from "./CardRefPicker";
import { Activity } from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const STATE_STYLE = { active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", published: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", scheduled: "bg-sky-500/15 text-sky-700 dark:text-sky-300", draft: "bg-muted text-muted-foreground", paused: "bg-amber-400/20 text-amber-800 dark:text-amber-200", expired: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300", exhausted: "bg-rose-500/15 text-rose-700 dark:text-rose-300", closed: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300" };
export const STATE_LABEL = { active: "Activa", scheduled: "Programada", draft: "Borrador", paused: "Pausada", expired: "Vencida", exhausted: "Agotada", closed: "Cerrada" };
export const StateBadge = ({ state }) => <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATE_STYLE[state] || STATE_STYLE.draft}`} data-testid="subcard-state" data-state={state}>{__t(STATE_LABEL[state] || state)}</span>;

const FLOW_KINDS = new Set(["promocion", "combos", "cupon", "sellos_compra", "sellos_visita", "referidos", "catalogo", "reservas", "cotizacion", "credencial_empleado", "solicitud_inclusion", "avisos_antesala", "membresia", "afiliados", "afiliaciones"]);
const inputCls = "flex w-full rounded-xl border border-input bg-background/60 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Campo genérico según el esquema del catálogo */
const SchemaField = ({ f, value, onChange, token, L, kind, cardId, cfg }) => {
  const [uploading, setUploading] = useState(false);
  const label = L(f.label);
  const hint = f.hint ? L(f.hint) : null;
  const tid = `subcard-field-${f.key}`;
  const wrap = (child) => <div className="space-y-1.5"><div className="flex items-baseline justify-between"><label className="text-xs font-semibold text-foreground/80">{label}{f.required && <span className="text-destructive"> *</span>}</label>{hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}</div>{child}</div>;
  // Antesala: las referencias a tarjetas se eligen con un selector (propias) o pegando /c/… (autorizadas); la destacada solo entre las incluidas
  if (kind === "tarjetas_incluidas" && f.key === "cards") return wrap(<CardRefPicker value={value} onChange={onChange} token={token} excludeId={cardId} multi testId={tid} />);
  if (kind === "destacada" && f.key === "card") return wrap(<CardRefPicker value={value} onChange={onChange} token={token} excludeId={cardId} multi={false} only={cfg?.__included || null} testId={tid} />);
  if (f.type === "textarea") return wrap(<textarea rows={3} value={value || ""} onChange={(e) => onChange(e.target.value)} className={inputCls} data-testid={tid} />);
  if (f.type === "number") return wrap(<Input type="number" value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="rounded-xl bg-background/60" data-testid={tid} />);
  if (f.type === "datetime") return wrap(<Input type="datetime-local" value={value ? String(value).slice(0, 16) : ""} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : "")} className="rounded-xl bg-background/60" data-testid={tid} />);
  if (f.type === "toggle") return <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer"><span className="text-sm font-medium">{label}</span><Switch checked={!!value} onCheckedChange={onChange} data-testid={tid} /></label>;
  if (f.type === "select") return wrap(<div className="flex flex-wrap gap-1.5" data-testid={tid}>{(f.options || []).map((o) => <button key={o.value} type="button" onClick={() => onChange(o.value)} className={`px-3 h-8 rounded-full text-xs font-medium border transition-all ${value === o.value ? "bg-primary text-primary-foreground border-primary" : "bg-background/60 border-border hover:border-primary/50"}`} data-testid={`${tid}-${o.value}`}>{L(o)}</button>)}</div>);
  if (f.type === "list") return wrap(<textarea rows={3} value={Array.isArray(value) ? value.join("\n") : value || ""} onChange={(e) => onChange(e.target.value.split("\n"))} placeholder={__t("Un elemento por línea")} className={inputCls} data-testid={tid} />);
  if (f.type === "image") {
    const pick = async (e) => {
      const file = e.target.files?.[0]; if (!file) return; setUploading(true);
      try { const fd = new FormData(); fd.append("file", file); const { data } = await axios.post(`${API}/upload/image?aspect=free`, fd, { headers: { Authorization: `Bearer ${token}` } }); onChange(data.url); }
      catch { brunoToast.error(__t("No se pudo subir la imagen")); } finally { setUploading(false); }
    };
    return wrap(<div className="flex items-center gap-2">
      {value ? <img src={value} alt="" className="w-14 h-14 rounded-xl object-cover border border-border" /> : null}
      <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-dashed border-border text-xs cursor-pointer hover:border-primary/60">{uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}{__t("Subir")}<input type="file" accept="image/*" className="hidden" onChange={pick} data-testid={`${tid}-input`} /></label>
      {value && <button type="button" onClick={() => onChange("")} className="text-xs text-muted-foreground underline" data-testid={`${tid}-clear`}>{__t("Quitar")}</button>}
    </div>);
  }
  return wrap(<Input value={value || ""} onChange={(e) => onChange(e.target.value)} className="rounded-xl bg-background/60" data-testid={tid} placeholder={f.type === "url" ? "https://… · chat" : ""} />);
};

/** Formulario de una subtarjeta (crear o editar) */
const SubcardForm = ({ defn, initial, token, onSave, onCancel, saving, cardId, included }) => {
  const { language } = useLanguage();
  const L = (o) => (o ? o[language === "en" ? "en" : "es"] || o.es : "");
  const [cfg, setCfg] = useState(() => { const base = {}; defn.fields.forEach((f) => { base[f.key] = initial?.[f.key] ?? f.default ?? (f.type === "toggle" ? false : f.type === "list" ? [] : ""); }); return base; });
  const set = (k, v) => setCfg((p) => ({ ...p, [k]: v }));
  const ctx = { ...cfg, __included: included };
  return (
    <div className="space-y-3" data-testid="subcard-form">
      <div><p className="font-bold">{L(defn.name)}</p><p className="text-xs text-muted-foreground">{L(defn.desc)}</p></div>
      <div className="grid gap-3">{defn.fields.map((f) => <SchemaField key={f.key} f={f} value={cfg[f.key]} onChange={(v) => set(f.key, v)} token={token} L={L} kind={defn.id} cardId={cardId} cfg={ctx} />)}</div>
      <div className="flex flex-wrap gap-2 pt-2">
        <Button className="rounded-full" onClick={() => onSave(cfg, "published")} disabled={saving} data-testid="subcard-save-publish">{saving ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Eye className="w-4 h-4 mr-1.5" />}{__t("Guardar y publicar")}</Button>
        <Button variant="secondary" className="rounded-full" onClick={() => onSave(cfg, "draft")} disabled={saving} data-testid="subcard-save-draft"><EyeOff className="w-4 h-4 mr-1.5" />{__t("Guardar borrador")}</Button>
        <Button variant="ghost" className="rounded-full" onClick={onCancel} data-testid="subcard-cancel">{__t("Cancelar")}</Button>
      </div>
    </div>
  );
};

export default function SubcardsPanel({ cardId, cardType, token, onChange, saveCard }) {
  const { language } = useLanguage();
  const L = (o) => (o ? o[language === "en" ? "en" : "es"] || o.es : "");
  const [data, setData] = useState(null);
  const [picker, setPicker] = useState(false);
  const [editing, setEditing] = useState(null); // {defn, item?}
  const [activity, setActivity] = useState(null); // item con bandeja abierta
  const [saving, setSaving] = useState(false);
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  const load = useCallback(() => { if (!cardId) return; axios.get(`${API}/subcards/cards/${cardId}`, auth).then((r) => { setData(r.data); onChange?.(r.data.items); }).catch((e) => setData({ error: detailMsg(e) || true, items: [], catalog: [] })); }, [cardId, token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load]);

  const ensureCard = async () => { if (cardId) return cardId; const id = await saveCard?.(); if (!id) brunoToast.error(__t("Guarda la tarjeta antes de añadir subtarjetas")); return id; };
  const save = async (cfg, status) => {
    setSaving(true);
    try {
      if (editing.item) await axios.put(`${API}/subcards/${editing.item.id}`, { config: cfg, status }, auth);
      else await axios.post(`${API}/subcards/cards/${cardId}`, { kind: editing.defn.id, config: cfg, status }, auth);
      brunoToast.success(status === "published" ? __t("Subtarjeta publicada") : __t("Subtarjeta guardada como borrador"));
      setEditing(null); load();
    } catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo guardar la subtarjeta")); }
    finally { setSaving(false); }
  };
  const act = async (item, action) => {
    try { await axios.post(`${API}/subcards/${item.id}/status`, { action }, auth); load(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo cambiar el estado")); }
  };
  const remove = async (item) => {
    if (!window.confirm(__t("¿Eliminar esta subtarjeta?"))) return;
    try { await axios.delete(`${API}/subcards/${item.id}`, auth); load(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo eliminar")); }
  };
  const move = async (idx, dir) => {
    const ids = data.items.map((i) => i.id); const j = idx + dir; if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    try { const r = await axios.put(`${API}/subcards/cards/${cardId}/reorder`, { ids }, auth); setData((d) => ({ ...d, items: r.data.items })); onChange?.(r.data.items); } catch { /* ignore */ }
  };
  const openAdd = async () => { const id = await ensureCard(); if (id) setPicker(true); };

  if (!cardId) return (
    <div className="rounded-2xl border border-dashed border-border p-6 text-center" data-testid="subcards-need-save">
      <p className="text-sm font-semibold">{__t("Guarda la tarjeta para añadir subtarjetas")}</p>
      <Button className="mt-3 rounded-full" onClick={openAdd} data-testid="subcards-save-first"><Plus className="w-4 h-4 mr-1.5" />{__t("Guardar y agregar subtarjeta")}</Button>
    </div>
  );
  if (!data) return <div className="py-10 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>;
  if (data.error) return <p className="text-sm text-muted-foreground" data-testid="subcards-unavailable">{typeof data.error === "string" ? data.error : __t("Las subtarjetas no están disponibles para este tipo de tarjeta.")}</p>;
  const used = new Set(data.items.filter((i) => i.status !== "closed").map((i) => i.kind));
  return (
    <div className="space-y-3" data-testid="subcards-panel">
      <div className="flex items-start justify-between gap-2">
        <div><p className="font-bold text-sm">{__t("Subtarjetas")} <span className="text-muted-foreground font-normal">· {data.items.length}</span></p><p className="text-xs text-muted-foreground">{__t("Incluidas en tu tarjeta: crearlas, editarlas o pausarlas nunca cobra más.")}</p></div>
        <Button size="sm" className="rounded-full shrink-0" onClick={openAdd} data-testid="subcards-add-btn"><Plus className="w-4 h-4 mr-1" />{__t("Agregar subtarjeta")}</Button>
      </div>
      {data.items.some((i) => ["cupon", "sellos_compra", "sellos_visita", "credencial_empleado"].includes(i.kind)) && <a href="/validar" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary" data-testid="subcards-validate-link"><Activity className="w-3.5 h-3.5" />{__t("Abrir el validador de códigos (punto de venta)")}</a>}
      {data.items.length === 0 && <div className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground" data-testid="subcards-empty">{__t("Aún no tienes subtarjetas. Elige una de las")} {data.catalog.length} {__t("opciones de este tipo.")}</div>}
      <ul className="space-y-2" data-testid="subcards-list">
        {data.items.map((item, idx) => {
          const defn = data.catalog.find((c) => c.id === item.kind) || { name: item.name, desc: {}, fields: [] };
          const last = item.audit?.[item.audit.length - 1];
          return (
            <li key={item.id} className="rounded-2xl border border-border/70 bg-background/60 p-3" data-testid={`subcard-item-${item.kind}`}>
              <div className="flex items-start gap-2">
                {item.config?.image ? <img src={item.config.image} alt="" className="w-10 h-10 rounded-xl object-cover" /> : null}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap"><span className="font-semibold text-sm truncate">{item.config?.title || L(defn.name)}</span><StateBadge state={item.state} />{item.config?.visibility === "private" && <span className="text-[10px] text-muted-foreground inline-flex items-center gap-0.5"><Lock className="w-3 h-3" />{__t("Privada")}</span>}</div>
                  <p className="text-[11px] text-muted-foreground">{L(defn.name)}{item.config?.limit ? <> · <Users className="inline w-3 h-3" /> {item.used || 0}/{item.config.limit}</> : null}{item.config?.ends_at ? <> · <Clock className="inline w-3 h-3" /> {new Date(item.config.ends_at).toLocaleDateString()}</> : null}</p>
                  {last && <p className="text-[10px] text-muted-foreground mt-0.5" data-testid="subcard-audit">{__t("Último cambio")}: {__t(last.action)} · {last.by_handle} · {new Date(last.at).toLocaleString()}</p>}
                </div>
                <div className="flex flex-col gap-0.5">
                  <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} className="w-7 h-7 rounded-full grid place-items-center hover:bg-muted disabled:opacity-30" data-testid="subcard-move-up"><ChevronUp className="w-4 h-4" /></button>
                  <button type="button" onClick={() => move(idx, 1)} disabled={idx === data.items.length - 1} className="w-7 h-7 rounded-full grid place-items-center hover:bg-muted disabled:opacity-30" data-testid="subcard-move-down"><ChevronDown className="w-4 h-4" /></button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                <Button size="sm" variant="secondary" className="h-8 rounded-full" onClick={() => setEditing({ defn, item })} data-testid="subcard-edit"><Pencil className="w-3.5 h-3.5 mr-1" />{__t("Editar")}</Button>
                {FLOW_KINDS.has(item.kind) && <Button size="sm" variant="secondary" className="h-8 rounded-full" onClick={() => setActivity(item)} data-testid="subcard-activity"><Activity className="w-3.5 h-3.5 mr-1" />{__t("Actividad")}{item.used ? ` · ${item.used}` : ""}</Button>}
                {item.status === "draft" && <Button size="sm" className="h-8 rounded-full" onClick={() => act(item, "publish")} data-testid="subcard-publish"><Eye className="w-3.5 h-3.5 mr-1" />{__t("Publicar")}</Button>}
                {item.status === "published" && <Button size="sm" variant="outline" className="h-8 rounded-full" onClick={() => act(item, "pause")} data-testid="subcard-pause"><Pause className="w-3.5 h-3.5 mr-1" />{__t("Pausar")}</Button>}
                {item.status === "paused" && <Button size="sm" variant="outline" className="h-8 rounded-full" onClick={() => act(item, "resume")} data-testid="subcard-resume"><Play className="w-3.5 h-3.5 mr-1" />{__t("Reanudar")}</Button>}
                {item.status !== "closed" && <Button size="sm" variant="ghost" className="h-8 rounded-full" onClick={() => act(item, "close")} data-testid="subcard-close"><Lock className="w-3.5 h-3.5 mr-1" />{__t("Cerrar")}</Button>}
                {item.status === "closed" && <Button size="sm" variant="ghost" className="h-8 rounded-full" onClick={() => act(item, "reopen")} data-testid="subcard-reopen"><Play className="w-3.5 h-3.5 mr-1" />{__t("Reabrir")}</Button>}
                <Button size="sm" variant="ghost" className="h-8 rounded-full text-destructive" onClick={() => remove(item)} data-testid="subcard-delete"><Trash2 className="w-3.5 h-3.5" /></Button>
              </div>
            </li>
          );
        })}
      </ul>

      <SubcardActivitySheet item={activity} token={token} onClose={() => setActivity(null)} onChanged={load} />

      {/* Catálogo de las diez opciones del tipo */}
      <Sheet open={picker} onOpenChange={setPicker}>
        <SheetContent side="bottom" className="rounded-t-3xl p-5 pb-8 max-w-2xl mx-auto max-h-[88vh] overflow-y-auto" data-testid="subcard-picker">
          <p className="font-bold">{__t("Agregar subtarjeta")}</p>
          <p className="text-xs text-muted-foreground mb-3">{data.catalog.length} {__t("opciones para este tipo de tarjeta; sin cobro adicional.")}</p>
          <div className="grid sm:grid-cols-2 gap-2">
            {data.catalog.map((c) => { const blocked = !c.multi && used.has(c.id); return (
              <button key={c.id} type="button" disabled={blocked} onClick={() => { setPicker(false); setEditing({ defn: c }); }} className="text-left rounded-2xl border border-border/70 bg-background/60 p-3 hover:border-primary/50 disabled:opacity-50 transition-colors" data-testid={`subcard-kind-${c.id}`}>
                <div className="flex items-center justify-between gap-2"><span className="font-semibold text-sm">{L(c.name)}</span>{blocked ? <span className="text-[10px] text-muted-foreground">{__t("Ya añadida")}</span> : c.multi ? <span className="text-[10px] text-muted-foreground">{__t("Varias instancias")}</span> : null}</div>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{L(c.desc)}</p>
              </button>
            ); })}
          </div>
        </SheetContent>
      </Sheet>

      {/* Formulario */}
      <Sheet open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <SheetContent side="bottom" className="rounded-t-3xl p-5 pb-8 max-w-2xl mx-auto max-h-[92vh] overflow-y-auto" data-testid="subcard-editor">
          <button type="button" onClick={() => setEditing(null)} className="absolute right-4 top-4 w-8 h-8 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Cerrar")} data-testid="subcard-editor-close"><X className="w-4 h-4" /></button>
          {editing && <SubcardForm key={editing.item?.id || editing.defn.id} defn={editing.defn} initial={editing.item?.config} token={token} onSave={save} onCancel={() => setEditing(null)} saving={saving} cardId={cardId} included={(data.items.find((i) => i.kind === "tarjetas_incluidas" && i.status !== "closed")?.config?.cards || []).map((r) => (String(r).match(/\/c\/([A-Za-z0-9-]+)/) || [])[1] || String(r).trim())} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}
