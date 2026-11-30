/* /settings/phone — teléfono verificado por SMS (login por teléfono y recuperación por código). */
import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Loader2, Phone, ShieldCheck, Trash2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { smsUnsentMessage } from "@/lib/smsMessages";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const detail = (e, fb) => { const d = e?.response?.data?.detail; return typeof d === "string" ? d : d?.message || fb; };

export default function PhonePage() {
  const navigate = useNavigate();
  const { token, refreshUser } = useAuth();
  const H = { headers: { Authorization: `Bearer ${token}` } };
  const [status, setStatus] = useState(null);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState("idle"); // idle | code
  const [sent, setSent] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => axios.get(`${API}/auth/phone`, H).then((r) => { setStatus(r.data); if (r.data.pending) setStep("code"); }).catch(() => setStatus({}));
  useEffect(() => { if (token) load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await axios.post(`${API}/auth/phone/start`, { phone }, H);
      setSent(r.data); setStep("code");
      if (r.data.delivery === "sent") brunoToast.success(__t("Te enviamos un código por SMS"));
      else brunoToast.error(smsUnsentMessage(r.data.detail));
    } catch (err) { brunoToast.error(detail(err, __t("No se pudo iniciar la verificación"))); }
    finally { setBusy(false); }
  };

  const verify = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      await axios.post(`${API}/auth/phone/verify`, { code }, H);
      brunoToast.success(__t("Teléfono verificado"));
      setCode(""); setStep("idle"); setSent(null);
      await refreshUser(); await load();
    } catch (err) { brunoToast.error(detail(err, __t("Código incorrecto"))); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    setBusy(true);
    try { await axios.delete(`${API}/auth/phone`, H); brunoToast.success(__t("Teléfono eliminado")); await refreshUser(); await load(); }
    catch { brunoToast.error(__t("No se pudo eliminar")); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-background pb-24" data-testid="phone-page">
      <header className="sticky top-0 z-30 border-b bg-card/80 backdrop-blur-xl">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="grid place-items-center h-9 w-9 rounded-full hover:bg-muted" aria-label={__t("Volver")} data-testid="phone-back"><ArrowLeft className="w-5 h-5" /></button>
          <Phone className="w-5 h-5 text-primary" />
          <div className="flex-1"><h1 className="font-bold text-base leading-tight">{__t("Teléfono verificado")}</h1><p className="text-[10px] text-muted-foreground">{__t("Para iniciar sesión y recuperar tu cuenta por SMS")}</p></div>
        </div>
      </header>
      <div className="max-w-2xl mx-auto px-4 py-5 space-y-4">
        {status === null ? <div className="grid place-items-center py-12"><Loader2 className="w-7 h-7 animate-spin text-primary" /></div> : (
          <>
            {status.phone_verified && (
              <div className="flex items-center gap-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 px-4 py-3" data-testid="phone-verified-banner">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                <div className="flex-1 min-w-0"><p className="text-sm font-semibold">{status.phone}</p><p className="text-[11px] text-muted-foreground">{__t("Verificado")} · {status.phone_verified_at?.slice(0, 10)}</p></div>
                <button onClick={remove} disabled={busy} className="inline-flex items-center gap-1 text-xs font-semibold rounded-full px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-300" data-testid="phone-remove"><Trash2 className="h-3 w-3" /> {__t("Quitar")}</button>
              </div>
            )}
            {!status.sms_configured && (
              <div className="flex items-start gap-2 rounded-2xl bg-amber-500/10 border border-amber-500/20 px-4 py-3 text-xs text-amber-800 dark:text-amber-200" data-testid="phone-sms-unconfigured">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />{__t("El envío de SMS aún no está activo en este entorno. Puedes registrar el teléfono; el código quedará pendiente de entrega.")}
              </div>
            )}
            {step === "idle" ? (
              <form onSubmit={start} className="bg-card border border-border/60 rounded-2xl p-4 space-y-3" data-testid="phone-form">
                <label className="text-sm font-medium">{status.phone_verified ? __t("Cambiar teléfono") : __t("Añadir teléfono")}</label>
                <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+57 300 123 4567" required inputMode="tel" autoComplete="tel" data-testid="phone-input" />
                <p className="text-xs text-muted-foreground">{__t("Formato internacional con prefijo de país. Te enviaremos un código de 6 dígitos.")}</p>
                <Button type="submit" className="w-full rounded-full" disabled={busy} data-testid="phone-send-code">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Enviar código")}</Button>
                <p className="text-xs text-muted-foreground leading-relaxed" data-testid="phone-sms-consent">
                  {__t("Al solicitar el código aceptas recibir mensajes SMS de Octopus Vision Company LLC (BRUNO).")}{" "}
                  Message and data rates may apply.{" "}
                  {__t("Revisa nuestros")}{" "}
                  <Link to="/terms" target="_blank" rel="noopener" className="text-primary font-medium underline underline-offset-2" data-testid="phone-terms-link">{__t("Terms of Service")}</Link>
                  {" "}{__t("y nuestra")}{" "}
                  <Link to="/privacy" target="_blank" rel="noopener" className="text-primary font-medium underline underline-offset-2" data-testid="phone-privacy-link">{__t("Privacy Policy")}</Link>.
                </p>
              </form>
            ) : (
              <form onSubmit={verify} className="bg-card border border-border/60 rounded-2xl p-4 space-y-3" data-testid="phone-code-form">
                <label className="text-sm font-medium">{__t("Código recibido")} {sent?.phone_masked || status.pending ? `· ${sent?.phone_masked || status.pending}` : ""}</label>
                <Input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="123456" inputMode="numeric" autoComplete="one-time-code" required data-testid="phone-code-input" />
                {sent?.delivery === "unsent" && <p className="text-xs text-amber-700 dark:text-amber-300" data-testid="phone-code-unsent">{smsUnsentMessage(sent.detail)}</p>}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" className="rounded-full flex-1" onClick={() => { setStep("idle"); setCode(""); }} data-testid="phone-code-back">{__t("Cambiar número")}</Button>
                  <Button type="submit" className="rounded-full flex-1" disabled={busy || code.length !== 6} data-testid="phone-verify">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Verificar")}</Button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
