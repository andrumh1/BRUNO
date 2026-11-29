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

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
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
  const [items, setItems] = useState(preview || cache.get(cardId) || null);
  useEffect(() => {
    if (preview) { setItems(preview); return; }
    if (!cardId || data?.is_example) return;
    let alive = true;
    loadFeatures().then((f) => { if (!f.subcards) return null; return axios.get(`${API}/subcards/public/${cardId}`).then((r) => r.data.items); }).then((list) => { if (alive && list) { cache.set(cardId, list); setItems(list); } }).catch(() => {});
    return () => { alive = false; };
  }, [cardId, preview, data?.is_example]);
  const list = (items || []).filter((s) => s.state !== "draft" && s.state !== "closed" || preview);
  if (!list.length) return null;
  const tx = design.colors.text;
  return (
    <div data-testid="card-subcards-block">
      <SectionTitle design={design}>{t("Más de esta tarjeta")}</SectionTitle>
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
              {s.cta_label && cta && (
                live || preview ? (
                  <a href={preview ? undefined : cta} onClick={preview ? (e) => e.preventDefault() : undefined} target={cta.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={`mt-2.5 inline-flex items-center justify-center gap-1.5 font-semibold w-full hover:scale-[1.02] active:scale-[0.98] ${buttonSizeClass(design)}`} style={buttonStyle(design, { primary: true })} data-testid={`subcard-cta-${s.kind}`} aria-disabled={preview ? "true" : undefined}>
                    {chat ? <MessageCircle className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}<span className="truncate">{s.cta_label}{preview ? ` · ${__t("ejemplo")}` : ""}</span>
                  </a>
                ) : (
                  <p className="mt-2 text-[11px] opacity-70" data-testid={`subcard-closed-${s.kind}`}>{s.state === "paused" ? __t("Esta opción está pausada por el momento.") : s.state === "scheduled" ? __t("Estará disponible en la fecha indicada.") : s.state === "exhausted" ? __t("Se agotaron los cupos.") : __t("Esta opción ya finalizó.")} {__t("Puedes escribir al dueño de la tarjeta desde sus contactos.")}</p>
                )
              )}
            </Surface>
          );
        })}
      </div>
    </div>
  );
};

export default SubcardsBlock;
