import React from "react";
import { Plus, Trash2, ShieldCheck, AlertTriangle } from "lucide-react";
import { JOB_COUNTRIES, countryOf, reviewJob, SALARY_PERIODS, SCHEDULES, MODALITIES, APPLY_METHODS } from "@/lib/jobLaw";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CurriculumFields } from "@/components/CurriculumFields";
import ProfileSpecificFields from "@/components/ProfileSpecificFields";
import { Section, TextField, Choice } from "./controls";
import { t as __t } from "@/contexts/LanguageContext";

const EMPTY = {
  experience: { company: "", position: "", startDate: "", endDate: "", current: false, description: "" },
  education: { institution: "", degree: "", startDate: "", endDate: "", description: "" },
  skills: { name: "", level: 80 }, languages: { name: "", level: "intermediate" },
  certifications: { name: "", issuer: "", date: "", url: "" }, documents: { name: "", url: "", type: "pdf" },
  references: { name: "", position: "", company: "", relationship: "", phone: "", email: "" },
};
const JOB_TYPES = ["oferta_trabajo", "busqueda_personal", "solicitud_servicio"];

const ListEditor = ({ label, items = [], onChange, testId }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-semibold text-foreground/80">{label}</label>
    {items.map((it, i) => (
      <div key={i} className="flex gap-2">
        <Input value={typeof it === "string" ? it : it.text || ""} onChange={(e) => { const n = [...items]; n[i] = e.target.value; onChange(n); }} className="h-8 text-xs rounded-xl" data-testid={`${testId}-${i}`} />
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 className="w-3.5 h-3.5 text-destructive" /></Button>
      </div>
    ))}
    <Button type="button" variant="outline" size="sm" className="rounded-full h-7 text-xs" onClick={() => onChange([...items, ""])} data-testid={`${testId}-add`}><Plus className="w-3 h-3 mr-1" />{__t("Agregar")}</Button>
  </div>
);

const opts = (o) => Object.entries(o).map(([value, label]) => ({ value, label: __t(label) }));

/* Cuestionario de empleo por país: nombres legales de contrato, documento del empleador, moneda y periodo de pago, jornada,
   cómo postular y una revisión que avisa de requisitos discriminatorios o datos que la ley pide (no bloquea). */
const JobFields = ({ jd, setJD, type }) => {
  const c = countryOf(jd.country);
  const service = type === "solicitud_servicio";
  const tips = reviewJob(jd, type);
  return (
    <>
      <Section title={__t(service ? "Datos de quien solicita" : "Empleador y puesto")} testId="section-job">
        <Choice label={__t("País del empleo")} value={jd.country || "XX"} testId="job-country"
          onChange={(v) => setJD({ country: v, salary_currency: jd.salary_currency && jd.country ? jd.salary_currency : countryOf(v).currency, contract_type: countryOf(v).contracts[jd.contract_type] ? jd.contract_type : "" })}
          options={Object.entries(JOB_COUNTRIES).map(([value, x]) => ({ value, label: x.name }))} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label={__t(service ? "Nombre o empresa" : "Empresa / empleador")} value={jd.company_name} onChange={(v) => setJD({ company_name: v })} placeholder="Nébula Labs" testId="job-company" />
          <TextField label={c.idLabel} value={jd.company_id} onChange={(v) => setJD({ company_id: v })} placeholder={__t("Opcional")} testId="job-company-id" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <TextField label={__t(service ? "Servicio que necesitas" : "Puesto / cargo")} value={jd.position} onChange={(v) => setJD({ position: v })} placeholder={__t(service ? "Pintor de fachada" : "Diseñador/a UX")} testId="job-position" />
          <TextField label={__t("Área")} value={jd.area} onChange={(v) => setJD({ area: v })} placeholder={__t("Tecnología")} testId="job-area" />
        </div>
        <ListEditor label={__t(service ? "Qué hay que hacer" : "Funciones del cargo")} items={jd.tasks || []} onChange={(v) => setJD({ tasks: v })} testId="job-task" />
      </Section>

      <Section title={__t(service ? "Presupuesto y condiciones" : "Contrato y salario")} testId="section-job-pay">
        <Choice label={__t(service ? "Tipo de vínculo" : "Tipo de contrato")} value={jd.contract_type} onChange={(v) => setJD({ contract_type: v })} testId="job-contract" options={[{ value: "", label: __t("Elegir") }, ...Object.entries(c.contracts).map(([value, label]) => ({ value, label }))]} />
        <Choice label={__t("Salario")} value={jd.salary_type || "range"} onChange={(v) => setJD({ salary_type: v })} testId="job-salary-type" options={opts({ range: "Rango", fixed: "Monto fijo", agreement: "A convenir" })} />
        {jd.salary_type !== "agreement" && (
          <div className="grid grid-cols-3 gap-3">
            <TextField label={__t(jd.salary_type === "fixed" ? "Monto" : "Salario mín.")} value={jd.salary_min} onChange={(v) => setJD({ salary_min: v })} placeholder="1200" testId="job-salary-min" />
            {jd.salary_type !== "fixed" && <TextField label={__t("Salario máx.")} value={jd.salary_max} onChange={(v) => setJD({ salary_max: v })} placeholder="1800" testId="job-salary-max" />}
            <TextField label={__t("Moneda")} value={jd.salary_currency || c.currency} onChange={(v) => setJD({ salary_currency: v.toUpperCase().slice(0, 3) })} placeholder={c.currency} testId="job-currency" />
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Choice label={__t("Pago")} value={jd.salary_period || "month"} onChange={(v) => setJD({ salary_period: v })} testId="job-period" options={opts(SALARY_PERIODS)} />
          <TextField label={__t("Además del salario")} value={jd.salary_extra} onChange={(v) => setJD({ salary_extra: v })} placeholder={__t("+ comisiones")} testId="job-salary-extra" />
        </div>
        {!service && <TextField label={__t("Periodo de prueba")} value={jd.trial_period} onChange={(v) => setJD({ trial_period: v })} placeholder={__t("2 meses")} testId="job-trial" />}
      </Section>

      <Section title={__t("Lugar, jornada y perfil")} testId="section-job-place">
        <div className="grid grid-cols-2 gap-3">
          <Choice label={__t("Modalidad")} value={jd.remote_option} onChange={(v) => setJD({ remote_option: v })} testId="job-remote" options={opts(MODALITIES)} />
          <Choice label={__t("Jornada")} value={jd.schedule || "full"} onChange={(v) => setJD({ schedule: v })} testId="job-schedule" options={opts(SCHEDULES)} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <TextField label={__t("Ciudad")} value={jd.city} onChange={(v) => setJD({ city: v })} placeholder="Medellín" testId="job-city" />
          <TextField label={__t("Horario")} value={jd.schedule_text} onChange={(v) => setJD({ schedule_text: v })} placeholder={__t("L-V 8:00–17:00")} testId="job-schedule-text" />
          <TextField label={__t("Horas/semana")} type="number" value={jd.hours_per_week} onChange={(v) => setJD({ hours_per_week: v })} testId="job-hours" />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <TextField label={__t("Experiencia")} value={jd.experience_required} onChange={(v) => setJD({ experience_required: v })} placeholder={__t("2 años")} testId="job-exp" />
          <TextField label={__t("Vacantes")} type="number" value={jd.vacancies} onChange={(v) => setJD({ vacancies: Number(v) || 1 })} testId="job-vacancies" />
          <TextField label={__t("Inicio")} type="date" value={jd.start_date} onChange={(v) => setJD({ start_date: v })} testId="job-start" />
        </div>
        <TextField label={__t("Formación")} value={jd.education_level} onChange={(v) => setJD({ education_level: v })} placeholder={__t("Técnico o profesional")} testId="job-education" />
        <Choice label={__t("Urgencia")} value={jd.urgency} onChange={(v) => setJD({ urgency: v })} testId="job-urgency" options={[{ value: "low", label: __t("Baja") }, { value: "normal", label: __t("Normal") }, { value: "urgent", label: __t("Urgente") }]} />
        <ListEditor label={__t("Requisitos")} items={jd.requirements} onChange={(v) => setJD({ requirements: v })} testId="job-req" />
        <ListEditor label={__t("Beneficios")} items={jd.benefits} onChange={(v) => setJD({ benefits: v })} testId="job-benefit" />
      </Section>

      <Section title={__t("Cómo postular")} testId="section-job-apply">
        <Choice label={__t("Recibir postulaciones")} value={jd.apply_method || "chat"} onChange={(v) => setJD({ apply_method: v })} testId="job-apply-method" options={opts(APPLY_METHODS)} />
        {jd.apply_method === "email" && <TextField label={__t("Correo")} value={jd.apply_email} onChange={(v) => setJD({ apply_email: v })} placeholder="talento@empresa.com" testId="job-apply-email" />}
        {jd.apply_method === "link" && <TextField label={__t("Enlace")} value={jd.apply_url} onChange={(v) => setJD({ apply_url: v })} placeholder="https://" testId="job-apply-url" />}
        {jd.apply_method === "whatsapp" && <TextField label="WhatsApp" value={jd.apply_phone} onChange={(v) => setJD({ apply_phone: v })} placeholder="+57 300 000 0000" testId="job-apply-phone" />}
        <TextField label={__t("Fecha límite")} type="date" value={jd.application_deadline} onChange={(v) => setJD({ application_deadline: v })} testId="job-deadline" />
        <ListEditor label={__t("Pasos del proceso")} items={jd.steps || []} onChange={(v) => setJD({ steps: v })} testId="job-step" />
      </Section>

      <div className="rounded-2xl border border-border/70 bg-card/60 p-3 space-y-2" data-testid="job-legal-review">
        <p className="text-sm font-bold inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-[#FF7000]" />{__t("Revisión legal")} · {c.name}</p>
        {tips.length === 0 && <p className="text-xs text-emerald-600">{__t("Todo en orden: tu oferta muestra lo esencial y no tiene requisitos discriminatorios.")}</p>}
        {tips.map((t, i) => <p key={i} className={`text-xs flex gap-1.5 ${t.level === "warn" ? "text-amber-600" : "text-muted-foreground"}`} data-testid="job-legal-tip"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{__t(t.msg)}</p>)}
        <p className="text-[10.5px] text-muted-foreground">{__t("La tarjeta agrega automáticamente igualdad de oportunidades, proceso gratuito, uso de datos y la autoridad laboral del país. Es una guía, no asesoría legal:")} {c.authority}.</p>
      </div>
    </>
  );
};

// Type-specific content (card type ≠ design). Reuses the existing field editors.
const TypeFieldsPanel = ({ card, update }) => {
  const setCF = (patch) => update((p) => ({ ...p, custom_fields: { ...p.custom_fields, ...(typeof patch === "function" ? patch(p.custom_fields) : patch) } }));
  if (card.card_type === "curriculum") {
    return (
      <div className="space-y-3 [&_.glass-card]:rounded-2xl" data-testid="panel-type-fields">
        <CurriculumFields
          formData={card}
          setFormData={(next) => update(typeof next === "function" ? next : () => next)}
          addCurriculumItem={(f) => setCF((cf) => ({ [f]: [...(cf[f] || []), EMPTY[f] || {}] }))}
          updateCurriculumItem={(f, i, k, v) => setCF((cf) => { const l = [...(cf[f] || [])]; l[i] = { ...l[i], [k]: v }; return { [f]: l }; })}
          removeCurriculumItem={(f, i) => setCF((cf) => ({ [f]: (cf[f] || []).filter((_, j) => j !== i) }))}
        />
      </div>
    );
  }
  if (JOB_TYPES.includes(card.card_type)) {
    const jd = card.custom_fields?.job_details || {};
    return <div data-testid="panel-type-fields"><JobFields type={card.card_type} jd={jd} setJD={(patch) => setCF((cf) => ({ job_details: { ...(cf.job_details || {}), ...patch } }))} /></div>;
  }
  return (
    <div className="space-y-3 [&_.glass-card]:rounded-2xl" data-testid="panel-type-fields">
      <ProfileSpecificFields cardType={card.card_type} customFields={card.custom_fields || {}} onChange={(fields) => update({ custom_fields: fields })} />
    </div>
  );
};

export default TypeFieldsPanel;
