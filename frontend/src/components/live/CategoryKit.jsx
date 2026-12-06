/* Kit por categoría (B-Live y B-Series): selector de categoría, hashtags listos para insertar, campos propios y ficha de lectura. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { Hash, Plus, X, Gamepad2, GraduationCap, Sparkles, Music, Trophy, ChefHat, Briefcase, Laugh, PawPrint, Radio, Link2, ListVideo, Users } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
export const CATEGORY_ICONS = { education: GraduationCap, gamers: Gamepad2, beauty: Sparkles, music: Music, sports: Trophy, cooking: ChefHat, business: Briefcase, comedy: Laugh, pets: PawPrint, general: Radio };

let cache = null;
export const useLiveCategories = () => {
  const [cats, setCats] = useState(cache || []);
  useEffect(() => { if (cache) return; axios.get(`${API}/live-categories`).then((r) => { cache = r.data || []; setCats(cache); }).catch(() => setCats([])); }, []);
  return cats;
};

export const CategoryPills = ({ value, onChange, allLabel, testid = "category-filter", className = "" }) => {
  const cats = useLiveCategories();
  return (
    <div className={`flex gap-2 overflow-x-auto scrollbar-none pb-1 ${className}`} data-testid={testid}>
      {allLabel !== null && <button type="button" onClick={() => onChange(null)} className={`shrink-0 h-8 px-3 rounded-full text-xs font-semibold ${!value ? "bg-primary text-white" : "bg-white/10 text-white/80 hover:bg-white/15"}`} data-testid={`${testid}-all`}>{allLabel || __t("Todas")}</button>}
      {cats.map((c) => { const I = CATEGORY_ICONS[c.id] || Radio; return (
        <button type="button" key={c.id} onClick={() => onChange(value === c.id ? null : c.id)} aria-pressed={value === c.id} className={`shrink-0 h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${value === c.id ? "bg-primary text-white" : "bg-white/10 text-white/80 hover:bg-white/15"}`} data-testid={`${testid}-${c.id}`}><I className="w-3.5 h-3.5" />{c.name}</button>
      ); })}
    </div>
  );
};

const Field = ({ f, value, onChange }) => {
  const base = "w-full rounded-xl bg-foreground/[0.06] px-3 text-sm outline-none";
  if (f.type === "select") return <select value={value || ""} onChange={(e) => onChange(e.target.value || null)} className={`${base} h-10`} data-testid={`cat-field-${f.key}`}><option value="">{f.label}</option>{f.options.map((o) => <option key={o} value={o}>{o}</option>)}</select>;
  if (f.type === "bool") return <label className="flex items-center gap-2 text-sm h-10"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="accent-primary w-4 h-4" data-testid={`cat-field-${f.key}`} />{f.label}</label>;
  if (f.type === "textarea") return <textarea value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={f.label} rows={3} className={`${base} py-2`} data-testid={`cat-field-${f.key}`} />;
  if (f.type === "list") return <textarea value={Array.isArray(value) ? value.join("\n") : (value || "")} onChange={(e) => onChange(e.target.value.split("\n"))} placeholder={`${f.label} · ${__t("una por línea")}`} rows={3} className={`${base} py-2`} data-testid={`cat-field-${f.key}`} />;
  if (f.type === "links") {
    const items = Array.isArray(value) ? value : [];
    const set = (i, k, v) => onChange(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
    return (
      <div className="space-y-1.5" data-testid={`cat-field-${f.key}`}>
        <p className="text-xs text-muted-foreground">{f.label}</p>
        {items.map((it, i) => <div key={i} className="flex gap-1.5"><input value={it.label || ""} onChange={(e) => set(i, "label", e.target.value)} placeholder={__t("Nombre")} className={`${base} h-9 flex-1`} /><input value={it.url || ""} onChange={(e) => set(i, "url", e.target.value)} placeholder="https://" className={`${base} h-9 flex-[1.4]`} /><button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="w-9 h-9 rounded-xl bg-foreground/[0.06] grid place-items-center" aria-label={__t("Quitar")}><X className="w-3.5 h-3.5" /></button></div>)}
        <button type="button" onClick={() => onChange([...items, { label: "", url: "" }])} className="h-8 px-3 rounded-full bg-foreground/[0.06] text-xs font-semibold inline-flex items-center gap-1" data-testid={`cat-field-${f.key}-add`}><Plus className="w-3.5 h-3.5" />{__t("Añadir")}</button>
      </div>
    );
  }
  return <input value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={f.label} className={`${base} h-10`} data-testid={`cat-field-${f.key}`} />;
};

/** Editor completo: categoría + paquete de hashtags (insertar en la descripción) + campos propios. */
export const CategoryKit = ({ category, meta, onCategory, onMeta, description, onDescription, testid = "category-kit", dark = false }) => {
  const cats = useLiveCategories();
  const cur = cats.find((c) => c.id === (category || "general")) || cats.find((c) => c.id === "general");
  const [custom, setCustom] = useState("");
  const present = (description || "").toLowerCase();
  const insertTag = (tag) => { if (present.includes(tag.toLowerCase())) return; onDescription?.(`${description || ""}${description && !description.endsWith(" ") && !description.endsWith("\n") ? " " : ""}${tag}`.trim()); };
  const insertAll = () => { const missing = (cur?.hashtags || []).filter((h) => !present.includes(h.toLowerCase())); if (!missing.length) return; onDescription?.(`${description || ""}${description ? "\n" : ""}${missing.join(" ")}`.trim()); };
  const removeTag = (tag) => onDescription?.((description || "").replace(new RegExp(`\\s*${tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "ig"), "").trim());
  const tagsIn = Array.from(new Set(((description || "").match(/#[\p{L}\p{N}_]+/gu) || []).map((t) => t.toLowerCase())));
  const pill = (on) => dark ? (on ? "bg-primary text-white" : "bg-white/10 text-white/85") : (on ? "bg-primary text-white" : "bg-foreground/[0.06]");
  return (
    <div className="space-y-3" data-testid={testid}>
      <div>
        <p className="text-xs font-semibold mb-1.5">{__t("Categoría")}</p>
        <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1">
          {cats.map((c) => { const I = CATEGORY_ICONS[c.id] || Radio; return <button type="button" key={c.id} onClick={() => onCategory(c.id)} aria-pressed={(category || "general") === c.id} className={`shrink-0 h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1 ${pill((category || "general") === c.id)}`} data-testid={`${testid}-cat-${c.id}`}><I className="w-3.5 h-3.5" />{c.name}</button>; })}
        </div>
      </div>
      {cur && (
        <div className="rounded-2xl border border-border/50 p-3 space-y-2" data-testid={`${testid}-pack`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold inline-flex items-center gap-1"><Hash className="w-3.5 h-3.5 text-primary" />{__t("Hashtags de")} {cur.name}</p>
            <button type="button" onClick={insertAll} className="h-7 px-2.5 rounded-full bg-primary text-white text-[11px] font-semibold" data-testid={`${testid}-insert-all`}>{__t("Insertar paquete")}</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {cur.hashtags.map((h) => { const on = present.includes(h.toLowerCase()); return <button type="button" key={h} onClick={() => (on ? removeTag(h) : insertTag(h))} aria-pressed={on} className={`h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 ${pill(on)}`} data-testid={`${testid}-tag-${h.slice(1)}`}>{h}{on && <X className="w-3 h-3" />}</button>; })}
            {tagsIn.filter((t) => !cur.hashtags.map((h) => h.toLowerCase()).includes(t)).map((t) => <button type="button" key={t} onClick={() => removeTag(t)} className={`h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 ${pill(true)}`}>{t}<X className="w-3 h-3" /></button>)}
            <span className="inline-flex items-center gap-1"><input value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && custom.trim()) { e.preventDefault(); insertTag(`#${custom.trim().replace(/^#/, "").replace(/\s+/g, "")}`); setCustom(""); } }} placeholder={__t("+ otro hashtag")} className="h-7 w-28 rounded-full bg-foreground/[0.06] px-2.5 text-[11px] outline-none" data-testid={`${testid}-tag-custom`} /></span>
          </div>
          {cur.fields.length > 0 && (
            <div className="space-y-2 pt-1" data-testid={`${testid}-fields`}>
              <p className="text-xs font-semibold">{__t("Ficha de")} {cur.name}</p>
              {cur.fields.map((f) => <Field key={f.key} f={f} value={(meta || {})[f.key]} onChange={(v) => onMeta({ ...(meta || {}), [f.key]: v })} />)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/** Ficha de lectura: muestra los campos propios de la categoría (juego/plataforma, productos, nivel…). */
export const CategoryMetaView = ({ category, meta, className = "", testid = "category-meta" }) => {
  const cats = useLiveCategories();
  const cur = cats.find((c) => c.id === category);
  const entries = cur ? cur.fields.filter((f) => { const v = (meta || {})[f.key]; return v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length) && !(f.type === "bool" && !v); }) : [];
  if (!cur || !entries.length) return null;
  const I = CATEGORY_ICONS[cur.id] || Radio;
  return (
    <div className={`rounded-2xl border border-border/40 bg-card/60 p-3 text-sm space-y-1.5 ${className}`} data-testid={testid} data-category={cur.id}>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground inline-flex items-center gap-1"><I className="w-3.5 h-3.5 text-primary" />{cur.name}</p>
      {entries.map((f) => { const v = meta[f.key]; return (
        <div key={f.key} data-testid={`${testid}-${f.key}`}>
          <span className="text-muted-foreground">{f.label}: </span>
          {f.type === "bool" ? <span className="font-medium">{__t("Sí")}</span>
            : f.type === "list" ? <ol className="list-decimal pl-5">{v.map((x, i) => <li key={i}>{x}</li>)}</ol>
            : f.type === "links" ? <ul className="space-y-0.5">{v.map((x, i) => <li key={i}><a href={x.url || "#"} target="_blank" rel="noreferrer" className="text-primary underline inline-flex items-center gap-1"><Link2 className="w-3 h-3" />{x.label || x.url}</a></li>)}</ul>
            : f.type === "url" ? <a href={v} target="_blank" rel="noreferrer" className="text-primary underline break-all">{v}</a>
            : <span className="font-medium whitespace-pre-wrap">{v}</span>}
        </div>
      ); })}
    </div>
  );
};

/** «Más de esta categoría»: otros lives/series de la misma categoría y creadores destacados para seguir. */
export const RelatedByCategory = ({ url, token, dark = false, testid = "related-category", onFollow }) => {
  const [data, setData] = useState(null);
  useEffect(() => { if (!url) return; axios.get(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} }).then((r) => setData(r.data)).catch(() => setData({ lives: [], series: [], creators: [] })); }, [url, token]);
  if (!data) return null;
  const empty = !data.lives?.length && !data.series?.length && !data.creators?.length;
  if (empty) return null;
  const tx = dark ? "text-white" : "text-foreground";
  const sub = dark ? "text-white/60" : "text-muted-foreground";
  return (
    <div className={`space-y-2 ${tx}`} data-testid={testid} data-category={data.category}>
      <p className="text-xs font-bold uppercase tracking-wide">{__t("Más de")} {data.category_name}</p>
      {(data.lives?.length > 0 || data.series?.length > 0) && (
        <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1">
          {data.lives?.map((l) => <Link key={l.id} to={`/lives/${l.id}`} className={`shrink-0 w-32 rounded-xl overflow-hidden ${dark ? "bg-white/10" : "bg-card border"}`} data-testid={`${testid}-live-${l.id}`}><div className="h-16 bg-black/40 relative">{(l.thumbnail_url || l.cover_url || l.host_avatar) && <img src={l.thumbnail_url || l.cover_url || l.host_avatar} alt="" className="w-full h-full object-cover" />}<span className={`absolute top-1 left-1 rounded-full px-1.5 text-[9px] font-bold ${l.status === "live" ? "bg-red-500 text-white" : "bg-black/60 text-white"}`}>{l.status === "live" ? __t("EN VIVO") : __t("Próximo")}</span></div><p className="text-[11px] font-semibold truncate px-2 pt-1">{l.title}</p><p className={`text-[10px] truncate px-2 pb-1.5 ${sub}`}>@{l.host_name}</p></Link>)}
          {data.series?.map((s) => <Link key={s.id} to={`/series/${s.id}`} className={`shrink-0 w-32 rounded-xl overflow-hidden ${dark ? "bg-white/10" : "bg-card border"}`} data-testid={`${testid}-series-${s.id}`}><div className="h-16 bg-black/40 relative">{s.cover_url && <img src={s.cover_url} alt="" className="w-full h-full object-cover" />}<span className="absolute top-1 left-1 rounded-full bg-black/60 text-white px-1.5 text-[9px] font-bold inline-flex items-center gap-0.5"><ListVideo className="w-2.5 h-2.5" />{s.count}</span></div><p className="text-[11px] font-semibold truncate px-2 py-1.5">{s.title}</p></Link>)}
        </div>
      )}
      {data.creators?.length > 0 && (
        <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1" data-testid={`${testid}-creators`}>
          {data.creators.map((c) => (
            <div key={c.id} className={`shrink-0 flex items-center gap-2 rounded-full pl-1 pr-2 h-10 ${dark ? "bg-white/10" : "bg-card border"}`} data-testid={`${testid}-creator-${c.id}`}>
              <Link to={`/profile/${c.id}`} className="w-8 h-8 rounded-full overflow-hidden bg-black/30 grid place-items-center shrink-0">{c.avatar_url ? <img src={c.avatar_url} alt="" className="w-full h-full object-cover" /> : <Users className="w-4 h-4" />}</Link>
              <Link to={`/profile/${c.id}`} className="min-w-0 leading-tight"><p className="text-[11px] font-semibold truncate max-w-[90px]">{c.name}</p><p className={`text-[10px] ${sub}`}>{c.lives_count ? `${c.lives_count} lives` : c.series_count ? `${c.series_count} series` : ""}</p></Link>
              {onFollow && !c.is_following && <button type="button" onClick={() => onFollow(c)} className="h-7 px-2 rounded-full bg-primary text-white text-[10px] font-bold" data-testid={`${testid}-follow-${c.id}`}>{__t("Seguir")}</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
