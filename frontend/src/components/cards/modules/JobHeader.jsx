/* Cabecera en formato OFERTA DE EMPLEO (Oferta de trabajo · Búsqueda de personal · Solicitud de servicio).
   Plantillas formales e informales; piezas ordenables/ocultables (design.job.order / hidden). Incluye el bloque
   «Información legal» según el país del empleo: empleador identificado, contrato con su nombre legal, igualdad de
   oportunidades, proceso gratuito, tratamiento de datos y autoridad laboral para verificar. */
import React, { useMemo } from "react";
import { Building2, MapPin, Clock, Wallet, CheckCircle2, Gift, ListOrdered, CalendarClock, ShieldCheck, Send, Share2, BadgeCheck, Users, Briefcase, Zap } from "lucide-react";
import { FONT_FAMILIES, rgba } from "@/lib/cardDesign";
import { jobStyleOf, jobOrder } from "@/lib/jobStyles";
import { countryOf, contractLabel, SALARY_PERIODS, SCHEDULES, MODALITIES, APPLY_METHODS } from "@/lib/jobLaw";
import { useCardT } from "@/lib/cardLabels";

const money = (v, cur) => {
  const raw = String(v || "").replace(/[^\d.,]/g, "");
  // 38.000 / 38,000 / 1.200.000 = miles; 1200,50 / 1200.50 = decimales
  const n = Number(/^\d{1,3}([.,]\d{3})+$/.test(raw) ? raw.replace(/[.,]/g, "") : raw.replace(",", "."));
  if (!n) return v || "";
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "USD", maximumFractionDigits: 0 }).format(n); } catch { return `${n.toLocaleString()} ${cur || ""}`; }
};
const daysLeft = (d) => { if (!d) return null; const t = new Date(`${d}T23:59:59`); if (Number.isNaN(t.getTime())) return null; return Math.ceil((t.getTime() - Date.now()) / 864e5); };
const list = (x) => (Array.isArray(x) ? x : String(x || "").split("\n")).map((s) => String(typeof s === "string" ? s : s?.text || "").trim()).filter(Boolean);

export const JobFx = ({ design }) => {
  const s = jobStyleOf(design);
  const dots = useMemo(() => Array.from({ length: 16 }, (_, i) => ({ l: (i * 37) % 100, t: (i * 53) % 100, d: (i % 5) * 0.6 })), []);
  const wrap = (children, extra = {}) => <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none" data-testid="job-fx" style={extra}>{children}</div>;
  switch (s.fx) {
    case "lines": return wrap(null, { backgroundImage: `linear-gradient(90deg, ${rgba(s.accent, 0.06)} 1px, transparent 1px)`, backgroundSize: "36px 100%" });
    case "sheen": return wrap(<span className="absolute job-sheen" style={{ top: -100, left: "-60%", width: "40%", height: "160%", background: `linear-gradient(100deg, transparent, ${rgba(s.accent, 0.18)}, transparent)` }} />);
    case "seal": return wrap(<span className="absolute rounded-full" style={{ right: -60, top: -60, width: 220, height: 220, border: `10px double ${rgba(s.accent, 0.12)}` }} />);
    case "pulse": return wrap(<svg className="absolute left-0 w-full job-ecg" style={{ top: 18 }} height="40" viewBox="0 0 400 40" preserveAspectRatio="none"><path d="M0 20 H140 L152 6 L164 34 L176 20 H400" stroke={rgba(s.accent, 0.35)} strokeWidth="2" fill="none" /></svg>);
    case "blobs": return wrap(<>{[0, 1].map((i) => <span key={i} className="absolute rounded-full job-float" style={{ left: i ? "55%" : "-20%", top: i ? "30%" : "-10%", width: 280, height: 280, background: `radial-gradient(circle, ${rgba(i ? s.accent2 : s.accent, 0.35)}, transparent 70%)`, animationDelay: `${i * 2}s` }} />)}</>);
    case "confetti": return wrap(<>{dots.map((p, i) => <span key={i} className="absolute job-float" style={{ left: `${p.l}%`, top: `${p.t}%`, width: 8, height: 8, borderRadius: i % 3 ? 2 : 8, background: [s.accent, s.accent2, s.text][i % 3], opacity: 0.35, animationDelay: `${p.d}s` }} />)}</>);
    case "stripes": return wrap(<span className="absolute top-0 left-0 right-0" style={{ height: 10, background: `repeating-linear-gradient(135deg, ${s.accent} 0 14px, #111 14px 28px)` }} />);
    case "tape": return wrap(<span className="absolute job-tape" style={{ top: 22, left: -40, right: -40, height: 26, transform: "rotate(-4deg)", background: s.accent, opacity: 0.18 }} />);
    case "siren": return wrap(<span className="absolute job-siren rounded-full" style={{ right: -80, top: -80, width: 260, height: 260, background: `radial-gradient(circle, ${rgba(s.accent, 0.45)}, transparent 70%)` }} />);
    default: return null;
  }
};

export const JobHeader = ({ data, design, pad, onChat }) => {
  const s = jobStyleOf(design);
  const tr = useCardT();
  const cf = data.custom_fields || {};
  const jd = cf.job_details || {};
  const c = countryOf(jd.country);
  const type = data.card_type || "oferta_trabajo";
  const service = type === "solicitud_servicio";
  const hidden = new Set(design.job?.hidden || []);
  const formal = s.tone === "formal";
  const titleFont = FONT_FAMILIES[design.typography.family] || FONT_FAMILIES.corporate;
  const display = design.typography.family === "display";
  const muted = rgba(s.text, 0.7);
  const chip = { background: rgba(s.text, 0.07), border: `1px solid ${rgba(s.text, 0.13)}` };
  const reqs = list(jd.requirements); const bens = list(jd.benefits); const steps = list(jd.steps); const tasks = list(jd.tasks);
  const left = daysLeft(jd.application_deadline);
  const cur = jd.salary_currency || c.currency;
  const salary = jd.salary_type === "agreement" ? tr("A convenir") : (jd.salary_min || jd.salary_max) ? [money(jd.salary_min, cur), jd.salary_max ? money(jd.salary_max, cur) : null].filter(Boolean).join(" – ") : null;
  const period = SALARY_PERIODS[jd.salary_period || "month"];
  const position = jd.position || data.title;
  const company = jd.company_name || (jd.position ? data.title : data.subtitle);
  const applyHref = jd.apply_method === "email" && jd.apply_email ? `mailto:${jd.apply_email}?subject=${encodeURIComponent(`${tr("Postulación")}: ${position || ""}`)}`
    : jd.apply_method === "link" && /^https?:\/\//.test(jd.apply_url || "") ? jd.apply_url
    : jd.apply_method === "whatsapp" && jd.apply_phone ? `https://wa.me/${String(jd.apply_phone).replace(/\D/g, "")}?text=${encodeURIComponent(`${tr("Hola, quiero postular a")} ${position || ""}`)}` : null;
  const apply = (e) => { if (applyHref) return; e.preventDefault(); onChat?.(); };
  const share = () => { const url = typeof window !== "undefined" ? window.location.href.split("?")[0] : ""; if (navigator.share) navigator.share({ title: position, url }).catch(() => {}); else navigator.clipboard?.writeText(url); };
  const label = (k, Icon) => <p className="text-[10px] uppercase tracking-[0.2em] font-bold mb-2 inline-flex items-center gap-1.5" style={{ color: s.accent }}><Icon className="w-3.5 h-3.5" />{tr(k)}</p>;

  const items = {
    brand: () => (company || data.avatar_url) && (
      <div key="brand" className="flex items-center gap-3" data-testid="job-brand">
        {data.avatar_url && <img src={data.avatar_url} alt="" className={`w-12 h-12 object-cover shrink-0 ${formal ? "rounded-xl" : "rounded-full"}`} style={{ boxShadow: `0 0 0 2px ${rgba(s.accent, 0.4)}` }} />}
        <div className="min-w-0">
          <p className="font-bold text-sm truncate inline-flex items-center gap-1">{company || ""}{jd.company_id && <BadgeCheck className="w-4 h-4" style={{ color: s.accent }} />}</p>
          <p className="text-[11px] truncate" style={{ color: muted }}>{[jd.area, jd.company_id ? `${c.idLabel} ${jd.company_id}` : null].filter(Boolean).join(" · ") || tr(service ? "Solicitud de servicio" : type === "busqueda_personal" ? "Búsqueda de personal" : "Oferta de trabajo")}</p>
        </div>
      </div>
    ),
    title: () => (
      <div key="title" data-testid="job-title-block">
        {!formal && (jd.urgency === "urgent" || s.fx === "siren") && <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-widest mb-2 job-blink" style={{ background: s.accent, color: s.bg }}><Zap className="w-3 h-3" />{tr("Urgente")}</span>}
        <p className="text-[10px] uppercase tracking-[0.28em] font-bold" style={{ color: s.accent }}>{tr(service ? "Se necesita" : formal ? "Vacante" : "¡Estamos contratando!")}</p>
        <h1 className={`mt-1 leading-[0.98] break-words [overflow-wrap:anywhere] ${display ? "uppercase" : ""}`} style={{ fontFamily: titleFont, fontSize: display ? "clamp(38px, 10.5vw, 60px)" : "clamp(28px, 7.4vw, 42px)", fontWeight: display ? 400 : 800, color: s.text }}>{position}</h1>
        {data.subtitle && jd.company_name && <p className="mt-1.5 text-sm" style={{ color: muted }}>{data.subtitle}</p>}
      </div>
    ),
    tags: () => {
      const t = [MODALITIES[jd.remote_option] || jd.remote_option, SCHEDULES[jd.schedule] || jd.schedule, contractLabel(jd), jd.vacancies > 1 ? `${jd.vacancies} ${tr("vacantes")}` : null, jd.experience_required ? `${tr("Experiencia")}: ${jd.experience_required}` : null, jd.education_level].filter(Boolean);
      return t.length > 0 && <div key="tags" className="flex flex-wrap gap-1.5" data-testid="job-tags">{t.map((x, i) => <span key={i} className="rounded-full px-3 py-1 text-[11.5px] font-semibold" style={i === 0 ? { background: rgba(s.accent, 0.16), color: s.accent, border: `1px solid ${rgba(s.accent, 0.4)}` } : chip}>{tr(x)}</span>)}</div>;
    },
    salary: () => salary && (
      <div key="salary" className="flex items-center gap-3 rounded-2xl p-3" style={{ ...chip, background: rgba(s.accent, 0.1) }} data-testid="job-salary">
        <Wallet className="w-5 h-5 shrink-0" style={{ color: s.accent }} />
        <div className="min-w-0 flex-1"><p className="text-[10px] uppercase tracking-widest" style={{ color: muted }}>{tr(service ? "Presupuesto" : "Salario")}</p><p className="text-lg font-black truncate">{salary} {jd.salary_type !== "agreement" && <span className="text-xs font-semibold" style={{ color: muted }}>{tr(period)}</span>}</p></div>
        {jd.salary_extra && <span className="text-[11px] text-right max-w-[40%]" style={{ color: muted }}>{jd.salary_extra}</span>}
      </div>
    ),
    place: () => (jd.city || jd.schedule_text || jd.start_date) && (
      <div key="place" className="grid gap-2 text-sm" data-testid="job-place">
        {jd.city && <div className="flex items-center gap-2.5"><MapPin className="w-4 h-4 shrink-0" style={{ color: s.accent }} />{[jd.city, c.name !== "Otro país" ? c.name : null].filter(Boolean).join(", ")}</div>}
        {jd.schedule_text && <div className="flex items-center gap-2.5"><Clock className="w-4 h-4 shrink-0" style={{ color: s.accent }} />{jd.schedule_text}{jd.hours_per_week ? ` · ${jd.hours_per_week} h/${tr("semana")}` : ""}</div>}
        {jd.start_date && <div className="flex items-center gap-2.5"><Briefcase className="w-4 h-4 shrink-0" style={{ color: s.accent }} />{tr("Inicio")}: {new Date(`${jd.start_date}T12:00:00`).toLocaleDateString()}</div>}
      </div>
    ),
    summary: () => (tasks.length > 0 || data.description) && (
      <div key="summary" data-testid="job-summary">
        {label("Funciones", Briefcase)}
        {tasks.length ? <ul className="space-y-1 text-sm">{tasks.map((x, i) => <li key={i} className="flex gap-2"><span style={{ color: s.accent }}>•</span>{x}</li>)}</ul> : <p className="text-sm" style={{ color: muted }}>{data.description}</p>}
      </div>
    ),
    requirements: () => reqs.length > 0 && (
      <div key="requirements" data-testid="job-requirements">{label("Requisitos", CheckCircle2)}<ul className="space-y-1.5 text-sm">{reqs.map((x, i) => <li key={i} className="flex gap-2"><CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: s.accent }} />{x}</li>)}</ul></div>
    ),
    benefits: () => bens.length > 0 && (
      <div key="benefits" data-testid="job-benefits">{label("Beneficios", Gift)}<div className="flex flex-wrap gap-1.5">{bens.map((x, i) => <span key={i} className="rounded-full px-3 py-1.5 text-xs font-semibold" style={chip}>{x}</span>)}</div></div>
    ),
    process: () => (
      <div key="process" data-testid="job-process">
        {label("Cómo postular", ListOrdered)}
        <ol className="space-y-1.5 text-sm">
          {(steps.length ? steps : [tr(APPLY_METHODS[jd.apply_method || "chat"]), tr("Revisión de perfiles"), tr("Entrevista")]).map((x, i) => (
            <li key={i} className="flex items-center gap-2.5"><span className="w-6 h-6 rounded-full grid place-items-center text-[11px] font-black shrink-0" style={{ background: s.accent, color: s.bg }}>{i + 1}</span>{x}</li>
          ))}
        </ol>
      </div>
    ),
    deadline: () => left != null && (
      <div key="deadline" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold" style={{ background: rgba(left <= 3 ? "#EF4444" : s.accent, 0.12), border: `1px solid ${rgba(left <= 3 ? "#EF4444" : s.accent, 0.35)}` }} data-testid="job-deadline">
        <CalendarClock className="w-4 h-4 shrink-0" style={{ color: left <= 3 ? "#EF4444" : s.accent }} />
        {left < 0 ? tr("Convocatoria cerrada") : left === 0 ? tr("Último día para postular") : `${tr("Postula antes de")} ${new Date(`${jd.application_deadline}T12:00:00`).toLocaleDateString()} · ${left} ${tr(left === 1 ? "día" : "días")}`}
      </div>
    ),
    legal: () => (
      <details key="legal" className="rounded-2xl p-3 text-[12px] leading-relaxed" style={chip} data-testid="job-legal" open={formal}>
        <summary className="cursor-pointer list-none font-bold inline-flex items-center gap-1.5 text-[12.5px]"><ShieldCheck className="w-4 h-4" style={{ color: s.accent }} />{tr("Información legal")} · {c.name}</summary>
        <ul className="mt-2 space-y-1" style={{ color: muted }}>
          {!service && company && <li>• {tr("Empleador")}: <b style={{ color: s.text }}>{company}</b>{jd.company_id ? ` · ${c.idLabel} ${jd.company_id}` : ""}</li>}
          {jd.contract_type && <li>• {tr(service ? "Tipo de vínculo" : "Contrato")}: <b style={{ color: s.text }}>{contractLabel(jd)}</b>{jd.trial_period ? ` · ${tr("periodo de prueba")}: ${jd.trial_period}` : ""}</li>}
          {service ? <li>• {tr("Relación civil o comercial por servicios, no laboral.")}</li> : <li>• {tr("Igualdad de oportunidades: se evalúa por capacidades, sin discriminación por edad, sexo, origen, religión, discapacidad, orientación o estado civil.")}</li>}
          <li>• {tr("El proceso es gratuito: nadie debe cobrarte por postular o por entrevistas.")}</li>
          <li>• {tr("Tus datos se usan solo para este proceso, según")} {c.data}.</li>
          <li>• {tr("Para verificar condiciones o denunciar abusos")}: {c.authority}.</li>
        </ul>
      </details>
    ),
    actions: () => (
      <div key="actions" className="flex gap-2" data-testid="job-actions">
        <a href={applyHref || "#postular"} target={applyHref && !applyHref.startsWith("mailto:") ? "_blank" : undefined} rel="noreferrer" onClick={apply} className="flex-1 h-12 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 job-cta" style={{ background: s.accent, color: s.bg, borderRadius: design.buttons?.radius }} data-testid="job-apply">
          <Send className="w-4 h-4" />{tr(service ? "Enviar propuesta" : "Postular")}
        </a>
        <button type="button" onClick={share} className="h-12 w-12 rounded-xl grid place-items-center shrink-0" style={chip} aria-label={tr("Compartir")}><Share2 className="w-4 h-4" /></button>
        {jd.vacancies > 1 && <span className="h-12 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 shrink-0" style={chip}><Users className="w-4 h-4" />{jd.vacancies}</span>}
      </div>
    ),
  };
  return (
    <div className="relative flex flex-col" style={{ padding: `${pad + 4}px ${pad}px ${pad * 0.3}px`, gap: pad * 0.75, paddingTop: s.fx === "stripes" ? pad + 14 : pad + 4 }} data-testid="job-header" data-job-style={design.job?.style}>
      {jobOrder(design).filter((k) => !hidden.has(k)).map((k) => items[k]?.()).filter(Boolean)}
    </div>
  );
};

export const JOB_CSS = `
@keyframes jobSheen{0%{transform:translateX(0) rotate(12deg)}100%{transform:translateX(420%) rotate(12deg)}}
.job-sheen{animation:jobSheen 5s ease-in-out infinite}
@keyframes jobFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-14px)}}
.job-float{animation:jobFloat 6s ease-in-out infinite}
@keyframes jobEcg{0%{stroke-dashoffset:600}100%{stroke-dashoffset:0}}
.job-ecg path{stroke-dasharray:600;animation:jobEcg 3.5s linear infinite}
@keyframes jobSiren{0%,100%{opacity:.35;transform:scale(.9)}50%{opacity:1;transform:scale(1.15)}}
.job-siren{animation:jobSiren 1.6s ease-in-out infinite}
@keyframes jobBlink{0%,100%{opacity:1}50%{opacity:.55}}
.job-blink{animation:jobBlink 1.2s ease-in-out infinite}
@keyframes jobCta{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
.job-cta{animation:jobCta 2.4s ease-in-out infinite}
.card-lite .job-sheen,.card-lite .job-float,.card-lite .job-ecg path,.card-lite .job-siren,.card-lite .job-blink,.card-lite .job-cta{animation:none}
@media (prefers-reduced-motion: reduce){.job-sheen,.job-float,.job-ecg path,.job-siren,.job-blink,.job-cta{animation:none}}
`;
