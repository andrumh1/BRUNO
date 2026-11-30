/* Bloque público de subtarjetas en la tarjeta: estado real del servidor (activa · programada · pausada · vencida · agotada)
   y botón con destino real (enlace, WhatsApp o chat del dueño). En el editor muestra los borradores como vista previa. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { ArrowUpRight, MessageCircle, Clock, Users } from "lucide-react";
import { Surface, SectionTitle } from "./Surface";
import { buttonStyle, buttonSizeClass, rgba } from "@/lib/cardDesign";
import { useCardT } from "@/lib/cardLabels";
import { loadFeatures } from "@/hooks/useFeatures";
import { t as __t } from "@/contexts/LanguageContext";
import { SubcardActionSheet } from "@/components/cards/subcards/SubcardActionSheet";
import { FLOWS } from "@/components/cards/subcards/SubcardFlows";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const FLOW_LABEL = { membresia: "Hacerme miembro", afiliados: "Ser afiliado", afiliaciones: "Ver equipo y sedes", promocion: "Me interesa", combos: "Me interesa", cupon: "Obtener cupón", sellos_compra: "Mi tarjeta de sellos", sellos_visita: "Mi tarjeta de sellos", referidos: "Recomendar", catalogo: "Ver catálogo", reservas: "Reservar", cotizacion: "Pedir cotización", credencial_empleado: "Verificar credencial", solicitud_inclusion: "Pedir ser incluido", avisos_antesala: "Seguir avisos", compartir: __t("Compartir") };
const STATE_LABEL = { active: "Disponible", scheduled: "Próximamente", paused: "Pausada", expired: "Finalizada", exhausted: "Agotada", draft: "Borrador", closed: "Cerrada" };
const cache = new Map();

const summaryOf = (pf = {}) => {
  const f = { ...pf };
  const out = [];
  if (f.budget_min || f.budget_max) { out.push(["budget", `${f.currency || "USD"} ${[f.budget_min, f.budget_max].filter(Boolean).join(" – ")}`]); delete f.budget_min; delete f.budget_max; delete f.currency; }
  for (const [k, v] of Object.entries(f)) {
    if (out.length >= 3) break;
    if (typeof v === "boolean" || v == null || v === "") continue;
    out.push([k, Array.isArray(v) ? v.slice(0, 3).join(" · ") : String(v)]);
  }
  return out;
};

export const SubcardsBlock = ({ cardId, data, design }) => {
  const t = useCardT();
  const preview = data?.__subcards_preview;
  const [items, setItems] = useState(preview || cache.get(cardId)?.items || null);
  const [ownerHandle, setOwnerHandle] = useState(cache.get(cardId)?.owner_handle || null);
  const [openSub, setOpenSub] = useState(null);
  const refCode = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("ref") : null;
  useEffect(() => {
    if (preview) { setItems(preview); return; }
    if (!cardId || data?.is_example) return;
    let alive = true;
    loadFeatures().then((f) => { if (!f.subcards) return null; return axios.get(`${API}/subcards/public/${cardId}`).then((r) => r.data); }).then((d) => { if (alive && d) { cache.set(cardId, d); setItems(d.items); setOwnerHandle(d.owner_handle || null); } }).catch(() => {});
    return () => { alive = false; };
  }, [cardId, preview, data?.is_example]);
  useEffect(() => { // enlace de afiliado (?aff=): cuenta el clic una vez y deja la atribución para lo que haga el visitante en esta tarjeta
    if (preview || !items) return;
    const aff = new URLSearchParams(window.location.search).get("aff");
    if (!aff) return;
    try { sessionStorage.setItem(`bruno_aff_${cardId}`, aff.toUpperCase()); } catch { /* ignore */ }
    const a = items.find((s) => s.kind === "afiliados");
    if (a && !sessionStorage.getItem(`bruno_aff_clicked_${aff}`)) { sessionStorage.setItem(`bruno_aff_clicked_${aff}`, "1"); axios.post(`${API}/subcard-flows/${a.id}/act`, { type: "click", payload: { aff } }).catch(() => {}); }
  }, [items, preview, cardId]);
  useEffect(() => { // enlace de referido: abre la subtarjeta de Referidos al entrar
    if (!refCode || preview || !items) return;
    const r = items.find((s) => s.kind === "referidos"); if (r && !sessionStorage.getItem(`bruno_ref_opened_${cardId}`)) { sessionStorage.setItem(`bruno_ref_opened_${cardId}`, "1"); setOpenSub(r); }
  }, [items, refCode, preview, cardId]);
  const list = (items || []).filter((s) => s.state !== "draft" && s.state !== "closed" || preview);
  if (!list.length) return null;
  const tx = design.colors.text;
  const hasFlow = (s) => !!FLOWS[s.kind];
  const open = (e, s) => { if (preview) { e.preventDefault(); return; } if (hasFlow(s)) { e.preventDefault(); setOpenSub(s); } };
  return (
    <div data-testid="card-subcards-block">
      {!preview && <SubcardActionSheet open={!!openSub} onClose={() => setOpenSub(null)} subcard={openSub} cardId={cardId} cardTitle={data?.title} ownerHandle={ownerHandle} refCode={refCode} />}
      <SectionTitle design={design}>{__t("Más de esta tarjeta")}</SectionTitle>
      <div className="grid gap-2.5">
        {list.map((s) => {
          const live = s.state === "active";
          const cta = s.cta_url || "";
          const chat = cta.startsWith("/chat");
          return (
            <Surface key={s.id} design={design} className="p-3" data-testid={`subcard-public-${s.kind}`} style={{ opacity: live || preview ? 1 : 0.72 }}>
              <div className="flex items-start gap-3">
                {s.image ? <img src={s.image} alt="" className="w-14 h-14 rounded-xl object-cover shrink-0" /> : null}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm leading-tight">{s.title}</span>
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: rgba(tx, live ? 0.14 : 0.08), color: tx }} data-testid="subcard-public-state" data-state={s.state}>{__t(STATE_LABEL[s.state] || s.state)}</span>
                    {preview && <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-amber-400 text-black">{__t("Vista previa")}</span>}
                  </div>
                  {s.description && <p className="text-xs opacity-80 mt-1 whitespace-pre-line leading-snug">{s.description}</p>}
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5 text-[11px] opacity-70">
                    {s.ends_at && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{__t("Hasta")} {new Date(s.ends_at).toLocaleDateString()}</span>}
                    {s.limit ? <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" />{Math.max(0, s.limit - (s.used || 0))} {__t("disponibles")}</span> : null}
                    {summaryOf(s.public_fields).map(([k, v]) => <span key={k} className="truncate max-w-[220px]">{v}</span>)}
                  </div>
                </div>
              </div>
              {(s.cta_label && cta) || hasFlow(s) ? (
                live || preview || ["compartir", "credencial_empleado"].includes(s.kind) ? (
                  <a href={preview ? undefined : hasFlow(s) ? "#" : cta} onClick={(e) => open(e, s)} target={!hasFlow(s) && cta.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={`mt-2.5 inline-flex items-center justify-center gap-1.5 font-semibold w-full hover:scale-[1.02] active:scale-[0.98] ${buttonSizeClass(design)}`} style={buttonStyle(design, { primary: true })} data-testid={`subcard-cta-${s.kind}`} aria-disabled={preview ? "true" : undefined}>
                    {chat && !hasFlow(s) ? <MessageCircle className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}<span className="truncate">{s.cta_label || __t(FLOW_LABEL[s.kind] || "Ver")}{preview ? ` · ${__t("ejemplo")}` : ""}</span>
                  </a>
                ) : (
                  <p className="mt-2 text-[11px] opacity-70" data-testid={`subcard-closed-${s.kind}`}>{s.state === "paused" ? __t("Esta opción está pausada por el momento.") : s.state === "scheduled" ? __t("Estará disponible en la fecha indicada.") : s.state === "exhausted" ? __t("Se agotaron los cupos.") : __t("Esta opción ya finalizó.")} {__t("Puedes escribir al dueño de la tarjeta desde sus contactos.")}</p>
                )
              ) : null}
            </Surface>
          );
        })}
      </div>
    </div>
  );
};

export default SubcardsBlock;
