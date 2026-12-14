/* Destino «Antesala»: elige una Antesala publicada (todas tus tarjetas en un solo QR / etiqueta NFC) o crea una. Se usa en el QR de la tarjeta y en la asignación de etiquetas NFC. */
import React from "react";
import { useNavigate } from "react-router-dom";
import { DoorOpen, Plus, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t as __t } from "@/contexts/LanguageContext";

export const isAntesala = (c) => c?.card_type === "antesala";
export const splitAntesalas = (cards = []) => ({ antesalas: cards.filter(isAntesala), others: cards.filter((c) => !isAntesala(c)) });

export const AntesalaDestination = ({ cards = [], selected, onSelect, compact = false, testid = "antesala-destination" }) => {
  const navigate = useNavigate();
  const antesalas = cards.filter(isAntesala);
  return (
    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3 space-y-2" data-testid={testid}>
      <div className="flex items-start gap-2">
        <span className="w-8 h-8 rounded-full bg-primary/15 text-primary grid place-items-center shrink-0"><DoorOpen className="w-4 h-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{__t("Destino: Antesala")}</p>
          <p className="text-[11px] text-muted-foreground">{__t("Una Antesala reúne varias tarjetas: quien escanee o acerque el teléfono verá todas tus tarjetas en un solo lugar.")}</p>
        </div>
      </div>
      {antesalas.length === 0 ? (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-background/70 p-2.5">
          <p className="text-xs text-muted-foreground">{__t("Aún no tienes una Antesala publicada.")}</p>
          <Button type="button" size="sm" variant="outline" className="rounded-full h-8 shrink-0" onClick={() => navigate("/cards/new?type=antesala")} data-testid={`${testid}-create`}><Plus className="w-3.5 h-3.5 mr-1" />{__t("Crear Antesala")}</Button>
        </div>
      ) : antesalas.map((a) => {
        const on = selected === a.id;
        return (
          <button type="button" key={a.id} onClick={() => onSelect(a.id)} className={`w-full flex items-center gap-3 rounded-xl border-2 p-2.5 text-left transition-colors ${on ? "border-primary bg-background shadow-sm" : "border-transparent bg-background/70 hover:border-primary/40"}`} data-testid={`${testid}-${a.id}`} aria-pressed={on}>
            <span className="w-9 h-9 rounded-lg grid place-items-center text-white font-bold overflow-hidden shrink-0" style={{ backgroundColor: a.background_color || "#FF7000" }}>{a.avatar_url ? <img src={a.avatar_url} alt="" className="w-full h-full object-cover" /> : (a.title?.charAt(0) || "A")}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium truncate">{a.title || __t("Antesala")}</span>
              {!compact && <span className="block text-[11px] text-muted-foreground truncate">{a.is_draft ? __t("Borrador · publícala para que el destino funcione") : (a.subtitle || __t("Antesala publicada"))}</span>}
            </span>
            {on && <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />}
          </button>
        );
      })}
    </div>
  );
};

export default AntesalaDestination;
