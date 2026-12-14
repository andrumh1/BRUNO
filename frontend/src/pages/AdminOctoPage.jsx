import React, { useEffect, useState } from "react";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, Save, ShieldAlert, History, RotateCcw } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { OCTO_UNIT, OCTO_BRAND } from "@/components/octo/octoFormat";
import { WelcomeMediaPicker } from "@/components/octo/WelcomeMediaPicker";
import OctoNewsAdmin from "@/components/octo/bank/OctoNewsAdmin";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const num = (v) => (v === "" || v === null || v === undefined ? null : Number(v));

const Field = ({ label, value, onChange, testId, step = 1, min = 0, suffix, allowEmpty }) => (
  <label className="block">
    <span className="text-[11px] text-muted-foreground">{label}</span>
    <div className="flex items-center gap-1">
      <Input type="number" step={step} min={min} value={value ?? ""} placeholder={allowEmpty ? "∞" : ""} onChange={(e) => onChange(allowEmpty && e.target.value === "" ? null : num(e.target.value))} className="h-8 text-sm min-w-0" data-testid={testId} />
      {suffix && <span className="text-[11px] text-muted-foreground shrink-0">{suffix}</span>}
    </div>
  </label>
);

// Admin: edita en vivo recompensas, topes, descuento, racha y regalos personalizados de Octo; cada guardado deja constancia en el registro de cambios.
export default function AdminOctoPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const headers = { Authorization: `Bearer ${token}` };
  const [data, setData] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const load = () => { setLoadError(false); return Promise.all([axios.get(`${API}/octo/admin/config`, { headers }), axios.get(`${API}/octo/admin/config/log`, { headers })])
    .then(([c, l]) => { setData(c.data); setCfg(JSON.parse(JSON.stringify(c.data.effective))); setLog(l.data); })
    .catch((e) => { if (e?.response?.status === 403) setForbidden(true); else { setLoadError(true); brunoToast.error(detailMsg(e) || "No se pudo cargar"); } }); };
  useEffect(() => { if (token) load(); /* eslint-disable-next-line */ }, [token]);

  const setEarn = (ev, k, v) => setCfg((c) => ({ ...c, earn: { ...c.earn, [ev]: { ...c.earn[ev], [k]: v } } }));
  const setPath = (path, v) => setCfg((c) => { const n = JSON.parse(JSON.stringify(c)); let o = n; const ks = path.split("."); ks.slice(0, -1).forEach((k) => { o = o[k]; }); o[ks[ks.length - 1]] = v; return n; });

  const save = async () => {
    setBusy(true);
    try {
      const body = { earn: cfg.earn, transfer: cfg.transfer, marketplace_b_discount_pct: cfg.marketplace_b_discount_pct, fee_rounding: cfg.fee_rounding, streak: cfg.streak, custom_gifts: cfg.custom_gifts, referral_claim_days: cfg.referral_claim_days,
        weekly_ranking: { ...cfg.weekly_ranking, prizes: (cfg.weekly_ranking.prizes || []).filter((p) => p !== null && p !== undefined) }, streak_reminders: { ...cfg.streak_reminders, hours_utc: (cfg.streak_reminders.hours_utc || []).filter((h) => h !== null && h !== undefined) },
        official_account: cfg.official_account };
      await axios.put(`${API}/octo/admin/config`, body, { headers });
      brunoToast.success(__t("Configuración guardada"), { description: __t("Ya está en vigor para todos los usuarios.") });
      await load();
    } catch (e) { brunoToast.error(detailMsg(e) || "No se pudo guardar"); }
    finally { setBusy(false); }
  };
  const resetDefaults = () => { setCfg(JSON.parse(JSON.stringify(data.defaults))); brunoToast.info(__t("Valores por defecto cargados"), { description: __t("Pulsa Guardar para aplicarlos.") }); };

  if (forbidden) return <div className="min-h-screen grid place-items-center p-6 text-center" data-testid="admin-octo-forbidden"><div><ShieldAlert className="w-10 h-10 mx-auto text-destructive mb-2" /><p className="font-semibold">{__t("Solo administración")}</p></div></div>;
  if (loadError && !cfg) return <div className="min-h-screen grid place-items-center p-6 text-center" data-testid="admin-octo-error"><div><p className="font-semibold mb-2">{__t("No se pudo cargar la configuración")}</p><Button variant="outline" className="rounded-full" onClick={load} data-testid="admin-octo-retry">Reintentar</Button></div></div>;
  if (!cfg) return <div className="grid place-items-center py-24"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  const dirty = JSON.stringify(cfg) !== JSON.stringify(data.effective);
  // campos obligatorios vacíos (null) → no se puede guardar
  const required = [cfg.marketplace_b_discount_pct, cfg.referral_claim_days, cfg.streak.start_day, cfg.streak.base, cfg.streak.step, cfg.streak.max, cfg.custom_gifts.max_per_creator, cfg.custom_gifts.min_price_minor, cfg.custom_gifts.max_price_minor, cfg.streak_reminders.hours_utc[0],
    ...Object.values(cfg.earn).map((r) => r.amount), ...["A", "B", "C"].flatMap((c) => [cfg.transfer.daily_caps[c], cfg.transfer.min[c]])];
  const invalid = required.some((v) => v === null || v === undefined || Number.isNaN(v)) || (cfg.official_account?.welcome_text || "").trim().length < 10;

  return (
    <div className="min-h-screen bg-background" style={{ paddingBottom: "calc(var(--content-bottom) + 1rem)" }} data-testid="admin-octo-page">
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur border-b">
        <div className="max-w-4xl mx-auto h-14 px-3 flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} data-testid="admin-octo-back"><ArrowLeft className="w-5 h-5" /></Button>
          <h1 className="text-base font-bold min-w-0 truncate">{OCTO_BRAND} · <span className="hidden sm:inline">{__t("Administración")}</span><span className="sm:hidden">Admin</span></h1>
          <Button variant="ghost" size="sm" className="ml-auto rounded-full shrink-0" onClick={resetDefaults} title={__t("Cargar valores por defecto")} data-testid="admin-octo-defaults"><RotateCcw className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">{__t("Por defecto")}</span></Button>
          <Button size="sm" className="rounded-full shrink-0" onClick={save} disabled={busy || !dirty || invalid} data-testid="admin-octo-save">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Save className="w-4 h-4 mr-1" /> {__t("Guardar")}</>}</Button>
        </div>
      </div>
      <div className="max-w-4xl mx-auto px-4 py-5 space-y-6">
        {invalid && <p className="text-xs text-destructive" data-testid="admin-octo-invalid">{__t("Hay campos vacíos: complétalos para poder guardar.")}</p>}
        <p className="text-xs text-muted-foreground">Los cambios se aplican al instante (sin publicar código). 100 Oro = 1 USD no se puede cambiar; las ganancias solo pueden ser en Plata o Bronce. Los topes diarios se reinician a las {cfg.day_reset}.</p>

        <OctoNewsAdmin token={token} />

        <section className="rounded-2xl border p-4 space-y-3" data-testid="admin-octo-earn">
          <p className="font-semibold text-sm">{__t("Tabla de ganancias (importe por evento · tope de eventos por día)")}</p>
          <div className="divide-y">
            {Object.entries(cfg.earn).map(([ev, r]) => (
              <div key={ev} className="grid grid-cols-1 sm:grid-cols-[minmax(200px,1fr)_minmax(0,360px)] gap-2 items-end py-2" data-testid={`admin-earn-${ev}`}>
                <div className="min-w-0"><p className="text-sm font-medium truncate">{r.label}</p><p className="text-[10px] text-muted-foreground">{ev}</p></div>
                <div className="grid grid-cols-3 gap-2 items-end">
                  <label className="block min-w-0"><span className="text-[11px] text-muted-foreground">Moneda</span>
                    <select value={r.currency} onChange={(e) => setEarn(ev, "currency", e.target.value)} className="h-8 w-full rounded-md border bg-background text-sm px-2" data-testid={`admin-earn-${ev}-currency`}><option value="B">Plata</option><option value="C">Bronce</option></select></label>
                  <Field label="Importe" value={r.amount} onChange={(v) => setEarn(ev, "amount", v)} testId={`admin-earn-${ev}-amount`} suffix={OCTO_UNIT[r.currency]} />
                  <Field label={__t("Tope/día")} value={r.max_per_day} onChange={(v) => setEarn(ev, "max_per_day", v)} testId={`admin-earn-${ev}-cap`} allowEmpty />
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid sm:grid-cols-2 gap-4">
          <section className="rounded-2xl border p-4 space-y-2" data-testid="admin-octo-streak">
            <p className="font-semibold text-sm">{__t("Racha diaria")}</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!cfg.streak.enabled} onChange={(e) => setPath("streak.enabled", e.target.checked)} data-testid="admin-streak-enabled" /> Activa</label>
            <div className="grid grid-cols-2 gap-2">
              <Field label={__t("Empieza a pagar el día")} value={cfg.streak.start_day} onChange={(v) => setPath("streak.start_day", v)} testId="admin-streak-start" min={1} />
              <Field label={__t("Bono inicial")} value={cfg.streak.base} onChange={(v) => setPath("streak.base", v)} testId="admin-streak-base" suffix={OCTO_UNIT[cfg.earn.streak?.currency || "B"]} />
              <Field label={__t("Sube por día")} value={cfg.streak.step} onChange={(v) => setPath("streak.step", v)} testId="admin-streak-step" />
              <Field label={__t("Máximo por día")} value={cfg.streak.max} onChange={(v) => setPath("streak.max", v)} testId="admin-streak-max" suffix={OCTO_UNIT[cfg.earn.streak?.currency || "B"]} />
            </div>
            <p className="text-[11px] text-muted-foreground">{__t("Cuenta cualquier acción del usuario o movimiento Octo del día. Un día sin actividad reinicia la racha.")}</p>
          </section>
          <section className="rounded-2xl border p-4 space-y-2" data-testid="admin-octo-market">
            <p className="font-semibold text-sm">{__t("MALL y redondeo")}</p>
            <Field label={__t("Descuento máximo con Plata (% del precio)")} value={cfg.marketplace_b_discount_pct} onChange={(v) => setPath("marketplace_b_discount_pct", v)} testId="admin-market-pct" suffix="%" step={1} />
            <label className="block"><span className="text-[11px] text-muted-foreground">{__t("Redondeo del corte de plataforma (regalos)")}</span>
              <select value={cfg.fee_rounding} onChange={(e) => setPath("fee_rounding", e.target.value)} className="h-8 w-full rounded-md border bg-background text-sm px-2" data-testid="admin-fee-rounding"><option value="half_up">{__t("half_up (0,5 sube)")}</option><option value="floor">{__t("floor (a favor del creador)")}</option><option value="ceil">{__t("ceil (a favor de BRUNO)")}</option></select></label>
            <Field label={__t("Ventana para vincular referidor (días)")} value={cfg.referral_claim_days} onChange={(v) => setPath("referral_claim_days", v)} testId="admin-referral-days" />
          </section>
          <section className="rounded-2xl border p-4 space-y-2" data-testid="admin-octo-transfer">
            <p className="font-semibold text-sm">{__t("Transferencias (tope diario · mínimo)")}</p>
            {["A", "B", "C"].map((c) => (
              <div key={c} className="grid grid-cols-2 gap-2">
                <Field label={`Tope diario ${OCTO_UNIT[c]}${c === "A" ? " (centavos)" : ""}`} value={cfg.transfer.daily_caps[c]} onChange={(v) => setPath(`transfer.daily_caps.${c}`, v)} testId={`admin-transfer-cap-${c}`} />
                <Field label={`Mínimo ${OCTO_UNIT[c]}`} value={cfg.transfer.min[c]} onChange={(v) => setPath(`transfer.min.${c}`, v)} testId={`admin-transfer-min-${c}`} min={1} />
              </div>
            ))}
          </section>
          <section className="rounded-2xl border p-4 space-y-2" data-testid="admin-octo-gifts">
            <p className="font-semibold text-sm">{__t("Regalos personalizados de creadores")}</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!cfg.custom_gifts.enabled} onChange={(e) => setPath("custom_gifts.enabled", e.target.checked)} data-testid="admin-gifts-enabled" /> Activos</label>
            <div className="grid grid-cols-3 gap-2">
              <Field label={__t("Máx. por creador")} value={cfg.custom_gifts.max_per_creator} onChange={(v) => setPath("custom_gifts.max_per_creator", v)} testId="admin-gifts-max" min={1} />
              <Field label={__t("Precio mín. (Oro)")} value={cfg.custom_gifts.min_price_minor} onChange={(v) => setPath("custom_gifts.min_price_minor", v)} testId="admin-gifts-min-price" min={1} />
              <Field label={__t("Precio máx. (Oro)")} value={cfg.custom_gifts.max_price_minor} onChange={(v) => setPath("custom_gifts.max_price_minor", v)} testId="admin-gifts-max-price" min={1} />
            </div>
          </section>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <section className="rounded-2xl border p-4 space-y-2" data-testid="admin-octo-ranking">
            <p className="font-semibold text-sm">{__t("Ranking semanal (cierra lunes 00:00 UTC)")}</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!cfg.weekly_ranking.enabled} onChange={(e) => setPath("weekly_ranking.enabled", e.target.checked)} data-testid="admin-ranking-enabled" /> {__t("Activo (reparte premios)")}</label>
            <label className="block"><span className="text-[11px] text-muted-foreground">{__t("Tabla con premio")}</span>
              <select value={cfg.weekly_ranking.board} onChange={(e) => setPath("weekly_ranking.board", e.target.value)} className="h-8 w-full rounded-md border bg-background text-sm px-2" data-testid="admin-ranking-board"><option value="all">{__t("Todo lo recibido (regalos + likes/comentarios/guardados/views)")}</option><option value="gifts">{__t("Solo regalos recibidos")}</option></select></label>
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => <Field key={i} label={`Premio #${i + 1}`} value={cfg.weekly_ranking.prizes[i]} onChange={(v) => setPath(`weekly_ranking.prizes.${i}`, v)} testId={`admin-ranking-prize-${i + 1}`} suffix={OCTO_UNIT[cfg.weekly_ranking.currency || "B"]} />)}
            </div>
            <p className="text-[11px] text-muted-foreground">{__t("Premios en")} {OCTO_UNIT[cfg.weekly_ranking.currency || "B"]}; se acreditan al cerrar la semana y quedan en el historial del ganador.</p>
          </section>
          <section className="rounded-2xl border p-4 space-y-2" data-testid="admin-octo-reminders">
            <p className="font-semibold text-sm">{__t("Recordatorio de racha (campana + push)")}</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!cfg.streak_reminders.enabled} onChange={(e) => setPath("streak_reminders.enabled", e.target.checked)} data-testid="admin-reminders-enabled" /> Activo</label>
            <div className="grid grid-cols-2 gap-2">
              {[0, 1].map((i) => <Field key={i} label={i === 0 ? "Primer aviso (hora UTC)" : __t("Última llamada (hora UTC)")} value={cfg.streak_reminders.hours_utc[i]} onChange={(v) => setPath(`streak_reminders.hours_utc.${i}`, v)} testId={`admin-reminders-hour-${i + 1}`} min={0} allowEmpty={i === 1} />)}
            </div>
            <p className="text-[11px] text-muted-foreground">{__t("Solo a quien tiene racha activa y aún no interactuó ese día; un aviso por hora configurada. El día se reinicia a las 00:00 UTC (22 UTC = 5 pm Bogotá · 4 pm CDMX).")}</p>
          </section>
        </div>

        <section className="rounded-2xl border p-4 space-y-2" data-testid="admin-octo-welcome">
          <p className="font-semibold text-sm">{__t("Cuenta oficial @bruno · mensaje de bienvenida")}</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cfg.official_account?.welcome_enabled !== false} onChange={(e) => setPath("official_account.welcome_enabled", e.target.checked)} data-testid="admin-welcome-enabled" /> {__t("Enviar mensaje y seguir a cada usuario nuevo")}</label>
          <textarea value={cfg.official_account?.welcome_text || ""} onChange={(e) => setPath("official_account.welcome_text", e.target.value.slice(0, 1200))} rows={6} className="w-full rounded-xl border bg-background text-sm p-3 outline-none focus:ring-2 focus:ring-primary/40" data-testid="admin-welcome-text" />
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Usa <code className="font-mono bg-muted px-1 rounded">{"{name}"}</code> {__t("donde quieras el primer nombre del usuario (se sustituye por « Ana» o se omite si no lo hay).")}</span>
            <span data-testid="admin-welcome-count">{(cfg.official_account?.welcome_text || "").length}/1200</span>
          </div>
          <WelcomeMediaPicker media={cfg.official_account?.welcome_media || null} onChange={(m) => setPath("official_account.welcome_media", m)} token={token} />
          <div className="rounded-xl bg-muted/50 p-3 text-xs whitespace-pre-wrap" data-testid="admin-welcome-preview"><span className="font-semibold text-muted-foreground block mb-1">{__t("Vista previa (usuario «Ana»):")}</span>{(cfg.official_account?.welcome_text || "").replaceAll("{name}", " Ana")}</div>
        </section>

        <section className="rounded-2xl border p-4 space-y-2" data-testid="admin-octo-log">
          <div className="flex items-center gap-2"><History className="w-4 h-4 text-primary" /><p className="font-semibold text-sm">{__t("Registro de cambios")}</p><span className="text-[11px] text-muted-foreground ml-auto">{log.length} entradas</span></div>
          {log.length === 0 ? <p className="text-sm text-muted-foreground" data-testid="admin-octo-log-empty">{__t("Aún no hay cambios registrados.")}</p> : (
            <ul className="divide-y text-sm">
              {log.map((l) => (
                <li key={l.id} className="py-2" data-testid={`admin-octo-log-${l.id}`}>
                  <p className="text-[11px] text-muted-foreground">{new Date(l.created_at).toLocaleString(numberLocale())} · @{l.admin_username}</p>
                  <ul className="mt-0.5 space-y-0.5">{l.changes.map((c) => <li key={c.path} className="font-mono text-[11px]"><span className="text-muted-foreground">{c.path}</span>: {String(c.before)} → <b>{String(c.after)}</b></li>)}</ul>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
