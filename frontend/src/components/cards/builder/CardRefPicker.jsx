/* Selector de tarjetas BRUNO para la Antesala: propias (públicas y publicadas) con un toque, más enlaces /c/… de tarjetas autorizadas de otros. */
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Check, Link2, Loader2, Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cardTypeLabel } from "@/lib/cardDesign";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const refId = (r) => { const m = String(r || "").trim().match(/\/c\/([A-Za-z0-9-]+)/); return m ? m[1] : String(r || "").trim(); };

/** value: lista de refs (ids o /c/…) · multi=false → una sola. `only` restringe a estos ids (p. ej. destacada ⊂ incluidas). */
export default function CardRefPicker({ value, onChange, token, excludeId, multi = true, only = null, testId = "card-ref-picker" }) {
  const [cards, setCards] = useState(null);
  const [extra, setExtra] = useState("");
  const selected = useMemo(() => (Array.isArray(value) ? value : value ? [value] : []).map(refId).filter(Boolean), [value]);
  useEffect(() => {
    let alive = true;
    axios.get(`${API}/cards`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => alive && setCards((r.data || []).filter((c) => c.id !== excludeId && c.card_type !== "antesala" && c.is_public && !c.is_draft)))
      .catch(() => alive && setCards([]));
    return () => { alive = false; };
  }, [token, excludeId]);
  const emit = (ids) => onChange(multi ? ids : (ids[0] || ""));
  const toggle = (id) => { if (selected.includes(id)) emit(selected.filter((x) => x !== id)); else emit(multi ? [...selected, id] : [id]); };
  const addExtra = () => { const id = refId(extra); if (!id) return; if (!selected.includes(id)) emit(multi ? [...selected, id] : [id]); setExtra(""); };
  const mine = (cards || []).filter((c) => !only || only.includes(c.id));
  const foreign = selected.filter((id) => !mine.some((c) => c.id === id));
  if (!cards) return <div className="py-4 grid place-items-center"><Loader2 className="w-4 h-4 animate-spin opacity-60" /></div>;
  return (
    <div className="space-y-2" data-testid={testId}>
      {mine.length === 0 && <p className="text-xs text-muted-foreground" data-testid={`${testId}-empty`}>{only ? __t("Primero añade tarjetas en «Tarjetas incluidas».") : __t("No tienes otras tarjetas públicas publicadas. Pega abajo el enlace /c/… de una tarjeta autorizada.")}</p>}
      <div className="grid gap-1.5 max-h-56 overflow-y-auto pr-0.5">
        {mine.map((c) => { const on = selected.includes(c.id); return (
          <button key={c.id} type="button" onClick={() => toggle(c.id)} className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition-colors ${on ? "border-primary bg-primary/5" : "border-border/70 hover:border-primary/40"}`} data-testid={`${testId}-card-${c.id}`} aria-pressed={on}>
            <span className="w-9 h-9 rounded-lg overflow-hidden grid place-items-center text-white font-bold text-sm shrink-0" style={{ background: c.background_color || "#FF6A00" }}>{c.avatar_url ? <img src={c.avatar_url} alt="" className="w-full h-full object-cover" /> : (c.title || "?").charAt(0)}</span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold truncate">{c.title || __t("Sin título")}</span><span className="block text-[11px] text-muted-foreground truncate">{__t(cardTypeLabel(c.card_type))}{c.subtitle ? ` · ${c.subtitle}` : ""}</span></span>
            <span className={`w-5 h-5 rounded-full grid place-items-center shrink-0 ${on ? "bg-primary text-primary-foreground" : "border border-border"}`}>{on && <Check className="w-3 h-3" />}</span>
          </button>
        ); })}
      </div>
      {foreign.length > 0 && (
        <ul className="space-y-1" data-testid={`${testId}-foreign`}>
          {foreign.map((id) => <li key={id} className="flex items-center gap-2 text-xs rounded-xl border border-border/70 px-2.5 py-1.5"><Link2 className="w-3.5 h-3.5 opacity-60" /><span className="flex-1 truncate font-mono">{id}</span><button type="button" onClick={() => emit(selected.filter((x) => x !== id))} className="w-6 h-6 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Quitar")} data-testid={`${testId}-remove-${id}`}><X className="w-3 h-3" /></button></li>)}
        </ul>
      )}
      {!only && (
        <div className="flex gap-2">
          <Input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder={__t("Enlace /c/… o id de una tarjeta autorizada")} className="rounded-xl bg-background/60 text-xs" data-testid={`${testId}-extra`} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addExtra(); } }} />
          <button type="button" onClick={addExtra} className="h-9 px-3 rounded-full border border-border text-xs font-semibold inline-flex items-center gap-1 hover:border-primary/50" data-testid={`${testId}-add`}><Plus className="w-3.5 h-3.5" />{__t("Añadir")}</button>
        </div>
      )}
      <p className="text-[10px] text-muted-foreground">{__t("El servidor comprueba que cada tarjeta exista, sea pública y no forme ciclos entre antesalas.")}</p>
    </div>
  );
}
