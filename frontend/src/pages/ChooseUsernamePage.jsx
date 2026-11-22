/* /choose-username — pantalla única y obligatoria para cuentas que aún no tienen @usuario (migración). */
import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import axios from "axios";
import { AlertCircle, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import UsernameField from "@/components/auth/UsernameField";
import { describeAuthError } from "@/lib/authErrors";
import { OvcAttribution } from "@/components/brand/OvcAttribution";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";
import LanguageSwitcher from "@/components/LanguageSwitcher";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const safeNext = () => { const r = new URLSearchParams(window.location.search).get("next"); return r && /^\/[^/\\]/.test(r) ? r : "/my-profile"; };

export default function ChooseUsernamePage() {
  const navigate = useNavigate();
  const { user, token, refreshUser, logout, isLoading } = useAuth();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState({});
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  if (!isLoading && !user) return <Navigate to={`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`} replace />;
  if (!done && user?.username) return <Navigate to={safeNext()} replace />;

  // La comprobación en vivo es una ayuda; quien valida y decide es el backend (/auth/username/claim). Nunca se bloquea el botón por ella.
  const submit = async (e) => {
    e.preventDefault();
    const h = value.replace(/^@/, "");
    if (h.length < 3) { setError(__t("Tu @usuario debe tener al menos 3 caracteres")); return; }
    setLoading(true); setError(""); setFieldError({});
    try {
      await axios.post(`${API}/auth/username/claim`, { username: h }, { headers: { Authorization: `Bearer ${token}` }, timeout: 25000 });
      setDone(true);
      await refreshUser();
      brunoToast.success(`${__t("Listo")}: @${h}`);
      navigate(safeNext(), { replace: true });
    } catch (err) {
      const d = describeAuthError(err, __t("No se pudo guardar tu @usuario. Inténtalo de nuevo."));
      if (d.code === "username_already_set") { await refreshUser(); navigate(safeNext(), { replace: true }); return; }
      setError(d.message);
      if (d.field === "username") setFieldError({ username: d.message, suggestions: d.suggestions || [] });
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden" data-testid="choose-username-page">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-96 h-96 bg-primary/20 rounded-full blur-3xl" />
        <div className="absolute bottom-20 right-10 w-80 h-80 bg-accent/15 rounded-full blur-3xl" />
      </div>
      <Card className="w-full max-w-md relative z-10 backdrop-blur-xl bg-card/95 shadow-2xl">
        <div className="absolute top-3 right-3 z-20"><LanguageSwitcher variant="pill" /></div>
        <CardHeader className="space-y-1">
          <div className="flex items-center justify-center mb-4"><img src="/bruno-mascot.png" alt="BRUNO" className="h-20" /></div>
          <CardTitle className="text-2xl font-bold text-center">{__t("Elige tu @usuario")}</CardTitle>
          <CardDescription className="text-center">{__t("Será tu identidad única en todo el OVC Universe: BRUNO, HIVE, DEAL y MEOW. Con él iniciarás sesión y te encontrarán para chatear.")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            {error && <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" data-testid="choose-username-error"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />{error}</div>}
            <UsernameField value={value} onChange={(v) => { setValue(v); setError(""); setFieldError({}); }} name={user?.name || (user?.email || "").split("@")[0] || ""} email={user?.email || ""} autoFocus testid="choose-username"
                           serverError={fieldError.username || ""} serverSuggestions={fieldError.suggestions || []} />
            <div className="flex items-start gap-2 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
              <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
              <span>{__t("A partir de ahora entrarás con tu @usuario o tu teléfono verificado (o con Google). Tu correo deja de usarse para iniciar sesión y queda para recuperar la cuenta.")}</span>
            </div>
            <Button type="submit" className="w-full rounded-full" disabled={loading || value.replace(/^@/, "").length < 3} data-testid="choose-username-submit">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Confirmar mi @usuario")}
            </Button>
            <button type="button" onClick={() => logout().then(() => navigate("/login", { replace: true }))} className="w-full text-center text-xs text-muted-foreground hover:text-foreground" data-testid="choose-username-logout">{__t("Cerrar sesión")}</button>
          </form>
          <OvcAttribution className="mt-6 pt-5 border-t border-border/60" />
        </CardContent>
      </Card>
    </div>
  );
}
