/* Selector de fotos de Wikimedia Commons: imágenes con licencia libre, mostrando autor, licencia y fuente. */
import React, { useState } from "react";
import axios from "axios";
import { Search, Loader2, ExternalLink, BadgeCheck } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function WikimediaPicker({ open, onOpenChange, token, onPick, initialQuery = "" }) {
  const [q, setQ] = useState(initialQuery);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);

  const search = async (e) => {
    e?.preventDefault?.();
    if (q.trim().length < 2) return;
    setBusy(true);
    try {
      const { data } = await axios.get(`${API}/media/wikimedia/search`, { params: { q: q.trim(), limit: 24 }, headers: { Authorization: `Bearer ${token}` } });
      setItems(data.results || []); setSearched(true);
    } catch (err) {
      brunoToast.error(err?.response?.data?.detail || __t("No se pudo buscar en Wikimedia Commons"));
    } finally { setBusy(false); }
  };

  const pick = (it) => {
    onPick({ url: it.url, credit: { author: it.author, license: it.license, license_url: it.license_url, source_url: it.source_url, source: "Wikimedia Commons", title: it.title } });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-hidden flex flex-col" data-testid="wikimedia-picker">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><BadgeCheck className="w-5 h-5 text-primary" />{__t("Fotos verificadas de Wikimedia Commons")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={search} className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={__t("Busca el lugar, monumento o ciudad…")} className="flex-1 h-10 rounded-full border border-border bg-background px-4 text-sm" data-testid="wikimedia-search-input" />
          <Button type="submit" className="rounded-full h-10" disabled={busy} data-testid="wikimedia-search-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}</Button>
        </form>
        <p className="text-[11px] text-muted-foreground">{__t("Solo se muestran imágenes con licencia libre (CC BY, CC BY-SA, CC0 o dominio público). El autor y la licencia se guardan y se muestran en la tarjeta.")}</p>
        <div className="flex-1 overflow-y-auto -mx-1 px-1">
          {searched && items.length === 0 && !busy && <p className="text-sm text-muted-foreground text-center py-8" data-testid="wikimedia-empty">{__t("Sin resultados con licencia libre. Prueba otro nombre.")}</p>}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {items.map((it) => (
              <button key={it.url} type="button" onClick={() => pick(it)} className="text-left rounded-2xl overflow-hidden border border-border bg-card hover:border-primary/60 transition-colors" data-testid={`wikimedia-item-${it.title.slice(0, 30).replace(/[^a-z0-9]+/gi, "-")}`}>
                <img src={it.thumb} alt={it.title} loading="lazy" className="w-full aspect-[4/3] object-cover" />
                <div className="p-2 space-y-0.5">
                  <p className="text-[11px] font-semibold truncate">{it.title}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{__t("Autor")}: {it.author}</p>
                  <p className="text-[10px] text-primary font-medium truncate">{it.license} · {it.width}×{it.height}</p>
                  {it.source_url && <a href={it.source_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"><ExternalLink className="w-3 h-3" />{__t("Ver fuente")}</a>}
                </div>
              </button>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
