/* Recuperar contraseña (/forgot-password) y crear nueva (/reset-password?token=) con identidad BRUNO/OVC. */
import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle2, ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { OvcAttribution } from "@/components/brand/OvcAttribution";
import { smsUnsentMessage } from "@/lib/smsMessages";
import { t as __t } from "@/contexts/LanguageContext";
import LanguageSwitcher from "@/components/LanguageSwitcher";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const detail = (e, fb) => { const d = e?.response?.data?.detail; return typeof d === "string" ? d : Array.isArray(d) ? d.map((x) => x.msg).join(" ") : fb; };

const Shell = ({ title, description, children, testid }) => (
  <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden" data-testid={testid}>
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div className="absolute top-20 left-10 w-96 h-96 bg-primary/20 rounded-full blur-3xl" />
      <div className="absolute bottom-20 right-10 w-80 h-80 bg-accent/15 rounded-full blur-3xl" />
    </div>
    <Card className="w-full max-w-md relative z-10 backdrop-blur-xl bg-card/95 shadow-2xl">
      <div className="absolute top-3 right-3 z-20"><LanguageSwitcher variant="pill" /></div>
      <CardHeader className="space-y-1">
        <div className="flex items-center justify-center mb-4"><img src="/bruno-mascot.png" alt="BRUNO" className="h-20" /></div>
        <CardTitle className="text-2xl font-bold text-center">{title}</CardTitle>
        <CardDescription className="text-center">{description}</CardDescription>
        <div className="flex justify-center pt-1"><OvcAttribution variant="inline" /></div>
      </CardHeader>
      <CardContent>
        {children}
        <OvcAttribution className="mt-6 pt-5 border-t border-border/60" />
      </CardContent>
    </Card>
  </div>
);

export function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
  const [channel, setChannel] = useState("email");
  const [step, setStep] = useState("start"); // start | sms | done
  const [res, setRes] = useState(null);
  const [sms, setSms] = useState({ code: "", pw: "", show: false });
  const [state, setState] = useState({ loading: false, error: "" });
  const submit = async (e) => {
    e.preventDefault();
    setState({ loading: true, error: "" });
    try {
      const r = await axios.post(`${API}/auth/recovery/start`, { identifier: identifier.trim(), channel });
      setRes(r.data);
      setStep(r.data.channel === "sms" ? "sms" : "done");
      setState({ loading: false, error: "" });
    } catch (err) { setState({ loading: false, error: detail(err, "No se pudo iniciar la recuperación. Inténtalo de nuevo.") }); }
  };
  const submitSms = async (e) => {
    e.preventDefault();
    if (sms.pw.length < 8) return setState({ loading: false, error: __t("La contraseña debe tener al menos 8 caracteres") });
    setState({ loading: true, error: "" });
    try { await axios.post(`${API}/auth/recovery/verify-sms`, { identifier: identifier.trim(), code: sms.code, new_password: sms.pw }); setStep("reset_ok"); setState({ loading: false, error: "" }); }
    catch (err) { setState({ loading: false, error: detail(err, "Código incorrecto o caducado.") }); }
  };
  return (
    <Shell title={__t("Recuperar cuenta")} description={__t("Por correo o por SMS al teléfono verificado")} testid="forgot-password-page">
      {step === "reset_ok" ? (
        <div className="text-center space-y-3" data-testid="forgot-reset-ok">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
          <p className="text-sm">{__t("Contraseña actualizada. Ya puedes iniciar sesión con tu @usuario o teléfono.")}</p>
          <Link to="/login"><Button className="rounded-full mt-2" data-testid="forgot-go-login">{__t("Iniciar sesión")}</Button></Link>
        </div>
      ) : step === "done" ? (
        <div className="text-center space-y-3" data-testid="forgot-sent">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
          <p className="text-sm">{__t("Si la cuenta existe, recibirás un correo en unos minutos. Revisa también la carpeta de spam.")}</p>
          {res?.channel === "email_only" && <p className="text-xs text-amber-700 dark:text-amber-300" data-testid="forgot-email-only">{__t("Esa cuenta no tiene teléfono verificado, así que usamos el correo.")}</p>}
          <p className="text-xs text-muted-foreground">{__t("El enlace caduca en 60 minutos y solo puede usarse una vez.")}</p>
          <Link to="/login"><Button variant="outline" className="rounded-full mt-2" data-testid="forgot-back-login"><ArrowLeft className="w-4 h-4 mr-1.5" /> {__t("Volver a iniciar sesión")}</Button></Link>
        </div>
      ) : step === "sms" ? (
        <form onSubmit={submitSms} className="space-y-4" data-testid="forgot-sms-form">
          {state.error && <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" data-testid="forgot-error"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />{state.error}</div>}
          {res?.delivery === "unsent" ? (
            <p className="text-sm" data-testid="forgot-sms-unsent"><span className="font-semibold text-amber-700 dark:text-amber-300">{__t("El código NO pudo enviarse a")} {res?.phone_masked}.</span> {smsUnsentMessage(res?.detail)} {__t("Si ya tienes un código, puedes usarlo aquí.")}</p>
          ) : (
            <p className="text-sm">{__t("Código enviado a")} <strong>{res?.phone_masked}</strong>. {__t("Caduca en 10 minutos.")}</p>
          )}
          <Input value={sms.code} onChange={(e) => setSms((s) => ({ ...s, code: e.target.value.replace(/\D/g, "").slice(0, 6) }))} placeholder="123456" inputMode="numeric" autoComplete="one-time-code" required data-testid="forgot-sms-code" />
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input type={sms.show ? "text" : "password"} required minLength={8} value={sms.pw} onChange={(e) => setSms((s) => ({ ...s, pw: e.target.value }))} placeholder={__t("Nueva contraseña (mín. 8)")} className="pl-10 pr-10" data-testid="forgot-sms-password" />
            <button type="button" onClick={() => setSms((s) => ({ ...s, show: !s.show }))} className="absolute right-2 top-1/2 -translate-y-1/2 grid place-items-center w-8 h-8 rounded-full text-muted-foreground hover:bg-muted" aria-label="toggle">{sms.show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
          </div>
          <Button type="submit" className="w-full rounded-full" disabled={state.loading || sms.code.length !== 6} data-testid="forgot-sms-submit">{state.loading ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Cambiar contraseña")}</Button>
          <button type="button" onClick={() => { setStep("start"); setChannel("email"); }} className="w-full text-center text-sm text-muted-foreground hover:text-primary" data-testid="forgot-use-email">{__t("Prefiero recibir un correo")}</button>
        </form>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {state.error && <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" data-testid="forgot-error"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />{state.error}</div>}
          <div className="space-y-2">
            <label className="text-sm font-medium">{__t("@usuario, teléfono o correo")}</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input type="text" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="juan.perez · +57 300… · tu@email.com" className="pl-10" autoCapitalize="none" data-testid="forgot-email-input" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2" data-testid="forgot-channel">
            {[["email", __t("Por correo")], ["sms", __t("Por SMS")]].map(([k, label]) => (
              <button key={k} type="button" onClick={() => setChannel(k)} className={`rounded-full border px-3 py-2 text-sm font-medium transition-colors ${channel === k ? "border-primary bg-primary/10 text-primary" : "border-border/60 text-muted-foreground hover:bg-muted"}`} data-testid={`forgot-channel-${k}`}>{label}</button>
            ))}
          </div>
          {channel === "sms" && <p className="text-xs text-muted-foreground">{__t("Solo si tu teléfono está verificado en BRUNO; si no, te escribiremos al correo.")}</p>}
          <Button type="submit" className="w-full rounded-full" disabled={state.loading} data-testid="forgot-submit">{state.loading ? <Loader2 className="w-4 h-4 animate-spin" /> : channel === "sms" ? __t("Enviarme el código") : __t("Enviarme el enlace")}</Button>
          <p className="text-center text-sm text-muted-foreground"><Link to="/login" className="hover:text-primary">{__t("← Volver a iniciar sesión")}</Link></p>
        </form>
      )}
    </Shell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") || "";
  const [valid, setValid] = useState(null);
  const [hint, setHint] = useState("");
  const [pw, setPw] = useState({ a: "", b: "" });
  const [show, setShow] = useState(false);
  const [state, setState] = useState({ loading: false, done: false, error: "" });

  useEffect(() => {
    if (!token) { setValid(false); return; }
    axios.get(`${API}/auth/reset-password/validate`, { params: { token } }).then((r) => { setValid(true); setHint(r.data.email_hint); }).catch((e) => { setValid(false); setState((s) => ({ ...s, error: detail(e, "El enlace no es válido o ya caducó.") })); });
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    if (pw.a.length < 8) return setState({ loading: false, done: false, error: __t("La contraseña debe tener al menos 8 caracteres") });
    if (pw.a !== pw.b) return setState({ loading: false, done: false, error: __t("Las contraseñas no coinciden") });
    setState({ loading: true, done: false, error: "" });
    try { await axios.post(`${API}/auth/reset-password`, { token, new_password: pw.a }); setState({ loading: false, done: true, error: "" }); setTimeout(() => navigate("/login"), 2500); }
    catch (err) { setState({ loading: false, done: false, error: detail(err, "No se pudo cambiar la contraseña.") }); }
  };

  return (
    <Shell title={__t("Nueva contraseña")} description={hint ? `Para la cuenta ${hint}` : __t("Crea una contraseña segura para tu cuenta")} testid="reset-password-page">
      {valid === null ? <div className="grid place-items-center py-8"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        : valid === false ? (
          <div className="text-center space-y-3" data-testid="reset-invalid">
            <AlertCircle className="w-12 h-12 text-destructive mx-auto" />
            <p className="text-sm">{state.error || "El enlace no es válido o ya caducó."}</p>
            <Link to="/forgot-password"><Button className="rounded-full mt-2" data-testid="reset-request-new">{__t("Solicitar un enlace nuevo")}</Button></Link>
          </div>
        ) : state.done ? (
          <div className="text-center space-y-3" data-testid="reset-done">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
            <p className="text-sm font-medium">{__t("Contraseña actualizada. Te llevamos a iniciar sesión…")}</p>
            <Link to="/login"><Button variant="outline" className="rounded-full">{__t("Iniciar sesión")}</Button></Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {state.error && <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" data-testid="reset-error"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />{state.error}</div>}
            {[["a", "Nueva contraseña", "reset-password-input"], ["b", "Repite la contraseña", "reset-password-confirm"]].map(([k, label, tid]) => (
              <div key={k} className="space-y-2">
                <label className="text-sm font-medium">{label}</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input type={show ? "text" : "password"} required minLength={8} value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} className="pl-10 pr-10" data-testid={tid} />
                  {k === "a" && <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 grid place-items-center w-8 h-8 rounded-full text-muted-foreground" aria-label={__t("Mostrar contraseña")}>{show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>}
                </div>
              </div>
            ))}
            <p className="text-[11px] text-muted-foreground">{__t("Mínimo 8 caracteres. Al guardar, cerraremos las sesiones que usen la contraseña anterior.")}</p>
            <Button type="submit" className="w-full rounded-full" disabled={state.loading} data-testid="reset-submit">{state.loading ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Guardar contraseña")}</Button>
          </form>
        )}
    </Shell>
  );
}

export default ForgotPasswordPage;

/** /verify-email?token=… — confirma el correo. Abrir el enlace no inicia sesión ni toca la sesión existente. */
export const VerifyEmailPage = () => {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [state, setState] = useState({ status: "loading", email: "", error: "" });
  useEffect(() => {
    if (!token) { setState({ status: "error", error: __t("Enlace incompleto. Pide uno nuevo desde tu perfil.") }); return; }
    axios.post(`${API}/auth/verify-email`, { token }, { __skipAuthRetry: true })
      .then((r) => setState({ status: "ok", email: r.data.email, already: r.data.already }))
      .catch((e) => setState({ status: "error", error: detail(e, "No pudimos confirmar el correo.") }));
  }, [token]);
  return (
    <Shell title={__t("Confirmación de correo")} description={__t("BRUNO · seguridad de tu cuenta")} testid="verify-email-page">
      {state.status === "loading" && <div className="flex justify-center py-6"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>}
      {state.status === "ok" && (
        <div className="space-y-4 text-center" data-testid="verify-email-success">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          <p className="font-semibold">{state.already ? __t("Este correo ya estaba confirmado.") : __t("¡Correo confirmado!")}</p>
          <p className="text-sm text-muted-foreground break-all">{state.email}</p>
          <Button asChild className="w-full rounded-full" data-testid="verify-email-continue"><Link to="/my-profile">{__t("Ir a mi perfil")}</Link></Button>
        </div>
      )}
      {state.status === "error" && (
        <div className="space-y-4 text-center" data-testid="verify-email-error">
          <AlertCircle className="w-12 h-12 text-destructive mx-auto" />
          <p className="text-sm">{state.error}</p>
          <Button asChild variant="outline" className="w-full rounded-full" data-testid="verify-email-back"><Link to="/my-profile">{__t("Volver a BRUNO")}</Link></Button>
        </div>
      )}
    </Shell>
  );
};
