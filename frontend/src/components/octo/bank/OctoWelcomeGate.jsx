import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, ChevronRight, FileText, HelpCircle, Lightbulb, Loader2, ShieldCheck } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { buildGuide, RULES } from "@/components/octo/OctoGuideSheet";
import { API, CARD_THEME, headersOf } from "./bankUtils";

// Puntos clave de los Términos de Octo (resumen del texto completo de /octo/terminos)
const TERMS_POINTS = [
  "Octo Oro es dinero real: 100 Oro = 1 USD. El Oro comprado se gasta dentro de BRUNO; el Oro ganado se puede gastar o retirar a tu banco.",
  "Octo Plata y Octo Bronce no son dinero: no se compran ni se convierten en dinero ni en Oro. Viven dentro de BRUNO.",
  "En los regalos de los lives, quien recibe se queda con el 70 % y BRUNO con el 30 %.",
  "Las transferencias entre usuarios llegan en la misma moneda, tienen topes diarios y las altas piden tu contraseña.",
  "Para retirar necesitas tu cuenta bancaria confirmada. Cada movimiento queda registrado y no se edita ni se borra.",
  "Está prohibido vender o cambiar Octo fuera de BRUNO, usar bots o cuentas múltiples, o usar Octo para fraude. Ante fraude, BRUNO puede suspender la billetera y revertir movimientos.",
  "Los precios, porcentajes y topes pueden actualizarse; siempre verás los valores vigentes antes de cada operación.",
];

/** Primera vez en la Banca Octo: «Cómo funciona» + Términos con casilla. Sin aceptar no se abre la billetera. */
export default function OctoWelcomeGate({ token, config, onAccepted, onExit }) {
  const [status, setStatus] = useState(null);
  const [step, setStep] = useState(1); // 1 = una sola pantalla (casilla + abrir Wallet); 0 = «Cómo funciona» opcional
  const [check, setCheck] = useState(false);
  const [busy, setBusy] = useState(false);
  const H = headersOf(token);
  useEffect(() => {
    axios.get(`${API}/octo/bank/terms`, { headers: H }).then((r) => { setStatus(r.data); if (r.data.accepted) onAccepted?.(); })
      .catch(() => { setStatus({ accepted: true }); onAccepted?.(); }); // si el servidor no responde, no bloqueamos la billetera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  if (!status || status.accepted) return null;
  const guide = buildGuide(config, 70);
  const accept = async () => {
    setBusy(true);
    try { await axios.post(`${API}/octo/bank/terms/accept`, { version: status.version, accept: true }, { headers: H }); onAccepted?.(); setStatus({ ...status, accepted: true }); }
    catch (e) {
      const d = e?.response?.data?.detail;
      if (d?.code === "terms_version_changed") { setStatus({ ...status, version: d.version }); setCheck(false); }
      brunoToast.error(detailMsg(e) || __t("No se pudo guardar tu aceptación"));
    } finally { setBusy(false); }
  };
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex flex-col bg-[#FBF6F0] dark:bg-[#1C1917]" style={{ backgroundImage: "radial-gradient(120% 40% at 50% -10%, rgba(255,112,0,.18), transparent 60%)" }} data-testid="octo-welcome-gate" role="dialog" aria-modal="true">
      <div className="relative max-w-xl w-full mx-auto px-5 pt-4 flex items-center gap-2" style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}>
        <button onClick={() => (step === 0 ? setStep(1) : onExit?.())} className="w-9 h-9 rounded-full bg-muted grid place-items-center" aria-label={__t("Volver")} data-testid="octo-gate-back"><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1 text-center text-sm font-bold">{step === 0 ? __t("Cómo funciona Octo") : __t("Abrir Mi Wallet")}</div>
        <span className="w-9" />
      </div>
      <div className="relative flex-1 overflow-y-auto overscroll-contain">
        <div className="max-w-xl mx-auto px-5 py-5 space-y-4">
          {step === 0 ? (
            <>
              <p className="text-xs font-bold text-[#FF7000] uppercase tracking-wider flex items-center gap-1.5"><HelpCircle className="w-4 h-4" /> {__t("Antes de empezar")}</p>
              <h1 className="text-3xl font-black leading-tight">{__t("Así funciona tu Banca Octo")}</h1>
              <p className="text-sm text-muted-foreground">{__t("Octo es el sistema de monedas de BRUNO. Cada moneda es una tarjeta Octo con su origen y su uso:")}</p>
              {guide.map((g) => { const th = CARD_THEME[g.cur]; return (
                <section key={g.cur} className="rounded-3xl border bg-white dark:bg-[#292524] p-4 space-y-2" data-testid={`octo-gate-cur-${g.cur}`}>
                  <div className="flex items-center gap-3"><span className="w-14 h-9 rounded-lg shadow-md shrink-0" style={{ background: th.bg }} /><p className="font-bold">{g.title}</p></div>
                  <p className="text-sm">{g.what}</p>
                  <p className="text-xs"><b>{__t("Cómo se gana")}:</b> {g.earn}</p>
                  <p className="text-xs"><b>{__t("Para qué sirve")}:</b> {g.use}</p>
                  <p className="text-xs rounded-xl bg-muted/60 p-2.5 flex gap-2"><Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" /><span>{g.example}</span></p>
                </section>); })}
              <ul className="text-xs text-muted-foreground space-y-1 list-disc pl-4">{RULES(config).map((r, i) => <li key={i}>{r}</li>)}</ul>
              <Link to="/octocoins" className="inline-flex items-center gap-1 text-sm font-semibold text-[#FF7000]" data-testid="octo-gate-faq">{__t("Ver todas las dudas sobre Octo")} <ChevronRight className="w-4 h-4" /></Link>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-black leading-tight">{__t("Antes de abrir tu Wallet")}</h1>
              <div className="grid grid-cols-3 gap-2" data-testid="octo-gate-coins">
                {guide.map((g) => <div key={g.cur} className="rounded-2xl border bg-white dark:bg-[#292524] p-2.5 min-w-0"><span className="block w-10 h-6 rounded-md shadow mb-1.5" style={{ background: CARD_THEME[g.cur].bg }} /><p className="text-[12px] font-bold leading-tight">{g.title}</p></div>)}
              </div>
              <button type="button" onClick={() => setStep(0)} className="inline-flex items-center gap-1 text-sm font-semibold text-[#FF7000]" data-testid="octo-gate-how"><HelpCircle className="w-4 h-4" /> {__t("Ver cómo funciona cada moneda")} <ChevronRight className="w-4 h-4" /></button>
              <p className="text-xs font-bold text-[#FF7000] uppercase tracking-wider flex items-center gap-1.5 pt-1"><FileText className="w-4 h-4" /> {__t("Términos y Condiciones de Octo")}</p>
              <ul className="space-y-2.5" data-testid="octo-gate-terms">
                {TERMS_POINTS.map((t, i) => <li key={i} className="flex gap-3 text-sm"><span className="w-6 h-6 rounded-full bg-[#FF7000]/12 text-[#FF7000] grid place-items-center shrink-0 text-xs font-black">{i + 1}</span><span>{__t(t)}</span></li>)}
              </ul>
              <Link to="/octo/terminos" className="inline-flex items-center gap-1 text-sm font-semibold text-[#FF7000]" data-testid="octo-gate-terms-link">{__t("Leer los Términos completos")} <ChevronRight className="w-4 h-4" /></Link>
              <p className="text-[11px] text-muted-foreground">{__t("Versión")} {status.version} · {__t("Complementan los Términos y Condiciones generales de BRUNO.")}</p>
            </>
          )}
        </div>
      </div>
      <div className="relative border-t bg-[#FBF6F0] dark:bg-[#1C1917]" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <div className="max-w-xl mx-auto px-5 pt-3 space-y-3">
          {step === 0 ? (
            <button onClick={() => setStep(1)} className="w-full h-12 rounded-full bg-[#FF7000] text-white font-bold flex items-center justify-center gap-2" data-testid="octo-gate-next">{__t("Entendido, volver")} <ChevronRight className="w-4 h-4" /></button>
          ) : (
            <>
              <label className="flex items-start gap-3 cursor-pointer select-none" data-testid="octo-gate-check-label">
                <button type="button" role="checkbox" aria-checked={check} onClick={() => setCheck((c) => !c)} className={`w-6 h-6 rounded-md border-2 grid place-items-center shrink-0 mt-0.5 ${check ? "bg-[#FF7000] border-[#FF7000] text-white" : "border-muted-foreground/40"}`} data-testid="octo-gate-check">{check && <Check className="w-4 h-4" strokeWidth={3} />}</button>
                <span className="text-sm" onClick={() => setCheck((c) => !c)}>{__t("He leído y acepto los Términos y Condiciones de Octo y entiendo cómo funcionan Octo Oro, Plata y Bronce.")}</span>
              </label>
              <button onClick={accept} disabled={!check || busy} className="w-full h-12 rounded-full bg-[#FF7000] text-white font-bold disabled:opacity-40 flex items-center justify-center gap-2" data-testid="octo-gate-accept">
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <><ShieldCheck className="w-5 h-5" /> {__t("Aceptar y abrir mi billetera")}</>}
              </button>
            </>
          )}
        </div>
      </div>
    </div>, document.body);
}
