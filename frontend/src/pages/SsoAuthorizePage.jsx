/* Pantalla de consentimiento SSO: /sso/authorize?client_id&redirect_uri&state&code_challenge&scope... */
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ShieldCheck, X, Loader2, AlertTriangle, Wallet } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { BrunoHeaderMark } from "@/components/bruno/BrunoLogo";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export default function SsoAuthorizePage() {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ phase: "loading", data: null, error: null });
  const started = useRef(false);
  const query = typeof window !== "undefined" ? window.location.search : "";

  useEffect(() => {
    if (window.top !== window.self) {
      try { window.top.location = window.location.href; } catch { setState({ phase: "error", error: __t("Esta pantalla no puede mostrarse dentro de otra página.") }); }
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    if (token === undefined) return;
    started.current = true;
    const run = async () => {
      try {
        const params = Object.fromEntries(new URLSearchParams(query));
        if (!token || !user) {
          navigate(`/login?next=${encodeURIComponent(`/sso/authorize${query}`)}`, { replace: true });
          return;
        }
        const { data } = await axios.get(`${API}/sso/authorize/prepare`, { params, headers: { Authorization: `Bearer ${token}` } });
        if (data.redirect) { finish({ redirect: data.redirect, response_mode: params.response_mode, redirect_origin: data.redirect_origin, response: Object.fromEntries(new URL(data.redirect).searchParams) }); return; }
        if (data.needs_login) { navigate(`/login?next=${encodeURIComponent(`/sso/authorize${query}`)}`, { replace: true }); return; }
        if (data.auto_approve) { await approve(data, true); return; }
        setState({ phase: "consent", data, error: null });
      } catch (e) {
        const d = e?.response?.data?.detail;
        setState({ phase: "error", error: (d && (d.error_description || d.error)) || d || __t("No se pudo iniciar la autorización.") });
      }
    };
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user]);

  /* Entrega el resultado a la app: popup (web_message → postMessage al opener y cierre) o redirección clásica. */
  const finish = (r) => {
    const origin = r.redirect_origin || (r.redirect ? new URL(r.redirect).origin : null);
    const isPopup = !!window.opener && window.opener !== window;
    if (r.response_mode === "web_message" && isPopup && origin) {
      try {
        window.opener.postMessage({ type: "authorization_response", source: "bruno-id", response: r.response || {} }, origin);
        setState({ phase: "done", data: null, error: null });
        setTimeout(() => window.close(), 150);
        return;
      } catch { /* fall through to redirect */ }
    }
    if (r.redirect) window.location.replace(r.redirect);
  };

  const approve = async (data, approved) => {
    setState((s) => ({ ...s, phase: "submitting" }));
    try {
      const res = await axios.post(`${API}/sso/authorize/approve`, { rid: data.rid, csrf: data.csrf, approved }, { headers: { Authorization: `Bearer ${token}` } });
      finish(res.data);
    } catch (e) {
      const d = e?.response?.data?.detail;
      setState({ phase: "error", error: (d && (d.error_description || d.error)) || __t("La solicitud caducó. Vuelve a intentarlo desde la app.") });
    }
  };

  const d = state.data;
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-4 py-10" data-testid="sso-authorize-page">
      <div className="w-full max-w-md rounded-3xl bg-card border border-border/60 shadow-xl p-7 space-y-6">
        <div className="flex items-center justify-center gap-3">
          <BrunoHeaderMark />
          <span className="text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">BRUNO ID</span>
        </div>

        {(state.phase === "loading" || state.phase === "submitting") && (
          <div className="flex flex-col items-center gap-3 py-8 text-muted-foreground" data-testid="sso-loading">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-sm">{state.phase === "submitting" ? __t("Conectando con la app…") : __t("Verificando tu sesión…")}</p>
          </div>
        )}

        {state.phase === "done" && (
          <div className="flex flex-col items-center gap-3 py-8 text-muted-foreground" data-testid="sso-done">
            <ShieldCheck className="w-7 h-7 text-primary" />
            <p className="text-sm">{__t("Listo, ya puedes volver a la app.")}</p>
            <Button variant="outline" className="rounded-full" onClick={() => window.close()} data-testid="sso-close-btn">{__t("Cerrar ventana")}</Button>
          </div>
        )}

        {state.phase === "error" && (
          <div className="space-y-4" data-testid="sso-error">
            <div className="flex items-start gap-3 rounded-2xl bg-destructive/10 text-destructive p-4">
              <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0" />
              <p className="text-sm" data-testid="sso-error-text">{String(state.error)}</p>
            </div>
            <Button variant="outline" className="w-full rounded-full" onClick={() => navigate("/")} data-testid="sso-error-home-btn">{__t("Volver a BRUNO")}</Button>
          </div>
        )}

        {state.phase === "consent" && d && (
          <>
            <div className="text-center space-y-2">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-primary/10 text-primary grid place-items-center">
                {d.client.logo_url ? <img src={d.client.logo_url} alt="" className="w-12 h-12 rounded-xl object-cover" /> : <ShieldCheck className="w-8 h-8" />}
              </div>
              <h1 className="text-xl font-bold" data-testid="sso-consent-title">
                <span className="text-primary">{d.client.name}</span> {__t("quiere acceder a tu cuenta de BRUNO")}
              </h1>
              <p className="text-sm text-muted-foreground">{__t("Inicia sesión en")} {d.client.name} {__t("con tu identidad BRUNO.")}</p>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-muted/50 p-3" data-testid="sso-consent-user">
              <div className="w-11 h-11 rounded-full overflow-hidden bg-primary/15 grid place-items-center text-primary font-bold">
                {d.user.picture ? <img src={d.user.picture} alt="" className="w-full h-full object-cover" /> : (d.user.name || "?").slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="font-semibold truncate">{d.user.name}</p>
                <p className="text-xs text-muted-foreground truncate">{d.user.handle ? `@${d.user.handle}` : __t("Sin @usuario todavía")}</p>
              </div>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-2">{__t("Podrá ver")}</p>
              <ul className="space-y-1.5" data-testid="sso-consent-scopes">
                {d.scopes.map((s) => (
                  <li key={s.id} className={`flex items-center gap-2 text-sm ${s.id === "wallet" ? "font-semibold" : ""}`} data-testid={`sso-consent-scope-${s.id}`}>
                    {s.id === "wallet" ? <Wallet className="w-4 h-4 text-amber-500 shrink-0" /> : <ShieldCheck className="w-4 h-4 text-primary shrink-0" />}{__t(s.label)}
                  </li>
                ))}
                {d.scopes.some((s) => s.id === "wallet") && (
                  <li className="mt-1 rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-200 px-3 py-2 text-xs leading-snug" data-testid="sso-consent-wallet-note">
                    {__t("Octo: esta app podrá ver tus saldos y movimientos y enviar Octo desde tu billetera en tu nombre. Nunca podrá tocar la billetera de otra persona ni retirar dinero.")}
                  </li>
                )}
              </ul>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" className="rounded-full h-11" onClick={() => approve(d, false)} data-testid="sso-deny-btn"><X className="w-4 h-4 mr-1" />{__t("Cancelar")}</Button>
              <Button className="rounded-full h-11" onClick={() => approve(d, true)} data-testid="sso-approve-btn">{__t("Aprobar")}</Button>
            </div>
            <p className="text-[11px] text-center text-muted-foreground">{__t("Puedes revocar el acceso cuando quieras en Configuración › Apps conectadas.")}</p>
          </>
        )}
      </div>
    </div>
  );
}
