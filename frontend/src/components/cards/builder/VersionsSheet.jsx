/* Historial de versiones publicadas (últimas 5): «Volver a esta versión» la carga como borrador; el público no cambia hasta «Actualizar». */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { History, Loader2, RotateCcw, X } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function VersionsSheet({ open, onClose, cardId, token, onRestored }) {
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState("");
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  useEffect(() => { if (!open || !cardId) return; setItems(null); axios.get(`${API}/cards/${cardId}/versions`, auth).then((r) => setItems(r.data.items)).catch(() => setItems([])); }, [open, cardId]); // eslint-disable-line react-hooks/exhaustive-deps
  const restore = async (v) => {
    setBusy(v.id);
    try { const { data } = await axios.post(`${API}/cards/${cardId}/versions/${v.id}/restore`, {}, auth); onRestored?.(data); brunoToast.success(__t("Versión cargada como borrador. Revísala y pulsa «Actualizar» para publicarla.")); onClose(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo cargar la versión")); }
    finally { setBusy(""); }
  };
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="rounded-t-3xl p-5 pb-8 max-w-lg mx-auto max-h-[88vh] overflow-y-auto" data-testid="versions-sheet">
        <button type="button" onClick={onClose} className="absolute right-4 top-4 w-8 h-8 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Cerrar")} data-testid="versions-close"><X className="w-4 h-4" /></button>
        <p className="font-bold inline-flex items-center gap-2 pr-8"><History className="w-4 h-4 text-primary" />{__t("Historial de versiones")}</p>
        <p className="text-xs text-muted-foreground mb-3">{__t("Se guardan las últimas 5 versiones publicadas. Al volver a una, se carga como borrador: tu enlace y QR no cambian hasta que pulses «Actualizar».")}</p>
        {items === null ? <div className="py-8 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
          : items.length === 0 ? <p className="text-sm text-muted-foreground rounded-2xl border border-dashed border-border p-4 text-center" data-testid="versions-empty">{__t("Aún no hay versiones publicadas de esta tarjeta.")}</p>
            : <ul className="space-y-2" data-testid="versions-list">{items.map((v, i) => (
              <li key={v.id} className="flex items-center gap-3 rounded-2xl border border-border/70 bg-background/60 p-3" data-testid={`version-item-${v.no}`}>
                <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary grid place-items-center font-bold text-sm shrink-0">v{v.no}</span>
                <div className="min-w-0 flex-1"><p className="font-semibold text-sm truncate">{v.title || __t("Sin título")}{i === 0 && <span className="ml-2 text-[10px] rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5">{__t("Actual")}</span>}</p><p className="text-[11px] text-muted-foreground">{new Date(v.published_at).toLocaleString()}{v.preset ? ` · ${v.preset}` : ""}</p></div>
                <Button size="sm" variant={i === 0 ? "ghost" : "secondary"} className="rounded-full h-8 shrink-0" disabled={!!busy} onClick={() => restore(v)} data-testid={`version-restore-${v.no}`}>{busy === v.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5 mr-1" />}{__t("Volver a esta versión")}</Button>
              </li>))}</ul>}
      </SheetContent>
    </Sheet>
  );
}
