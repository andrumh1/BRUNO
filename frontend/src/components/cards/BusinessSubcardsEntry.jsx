/* Entrada a las subtarjetas desde la gestión del negocio (Sección 2): elige la tarjeta principal (Negocio/Empresa) y edita el MISMO registro
   que el editor de la tarjeta; nunca se crean copias según la pantalla de origen. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Layers, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useFeatures } from "@/hooks/useFeatures";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function BusinessSubcardsEntry() {
  const { token } = useAuth();
  const { subcards } = useFeatures();
  const navigate = useNavigate();
  const [cards, setCards] = useState(null);
  useEffect(() => { if (!subcards || !token) return; axios.get(`${API}/subcards/business-cards`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setCards(r.data.items)).catch(() => setCards([])); }, [subcards, token]);
  if (!subcards) return null;
  return (
    <section className="rounded-2xl border border-border/70 bg-background/60 p-4" data-testid="business-subcards-entry">
      <div className="flex items-center gap-2 mb-1"><Layers className="w-4 h-4 text-primary" /><h3 className="font-bold text-sm">{__t("Subtarjetas del negocio")}</h3></div>
      <p className="text-xs text-muted-foreground mb-3">{__t("Promociones, cupones, sellos, reservas y más. Se editan en la tarjeta principal: el mismo registro desde aquí o desde el editor.")}</p>
      {cards === null ? <p className="text-xs text-muted-foreground">{__t("Cargando…")}</p> : cards.length === 0 ? (
        <Button size="sm" variant="secondary" className="rounded-full" onClick={() => navigate("/cards/new?type=negocio")} data-testid="business-subcards-create-card"><Plus className="w-4 h-4 mr-1" />{__t("Crear la tarjeta de Negocio")}</Button>
      ) : (
        <ul className="space-y-1.5">
          {cards.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => navigate(`/cards/${c.id}/edit?tab=subcards`)} className="w-full flex items-center gap-3 rounded-xl border border-border/60 px-3 py-2 text-left hover:border-primary/50 transition-colors" data-testid={`business-subcards-card-${c.id}`}>
                {c.avatar_url ? <img src={c.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover" /> : <span className="w-8 h-8 rounded-full bg-muted" />}
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold truncate">{c.title || __t("Sin título")}</span><span className="block text-[11px] text-muted-foreground">{__t(c.card_type === "empresarial" ? "Empresa" : "Negocio")} · {c.subcards} {__t("subtarjetas")}{c.is_draft ? ` · ${__t("borrador")}` : ""}</span></span>
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
