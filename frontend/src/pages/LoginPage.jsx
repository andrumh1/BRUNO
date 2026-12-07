import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import axios from "axios";
import { OvcAttribution } from "@/components/brand/OvcAttribution";
import AccountPicker from "@/components/auth/AccountPicker";
import { listAccounts, forgetAccount, storedAccountToken, maskEmail, initials } from "@/lib/rememberedAccounts";
import { authenticateBiometric, biometricInfo } from "@/native/biometric";
import { isNative } from "@/native/capacitor";
import { takeSessionClosedNotice } from "@/lib/session";
import { startGoogleLogin } from "@/lib/googleLogin";
import { describeAuthError } from "@/lib/authErrors";
import GoogleNativeStatus from "@/components/auth/GoogleNativeStatus";
import { Lock, AlertCircle, Eye, EyeOff } from "lucide-react";
import HandleInput from "@/components/auth/HandleInput";
import { normalizeIdentifier } from "@/lib/handle";
import { t as __t } from "@/contexts/LanguageContext";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { AppleSignInButton } from "@/components/auth/AppleSignInButton";
import { pendingAppleLink } from "@/lib/appleLogin";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const safeRedirect = () => { const q = new URLSearchParams(window.location.search); const r = q.get("next") || q.get("redirect"); return r && /^\/[^/\\]/.test(r) ? r : "/my-profile"; };

const LoginPage = () => {
  const navigate = useNavigate();
  const { login, logout, user: sessionUser, isAuthenticated, isLoading: authLoading } = useAuth();
  const [switching, setSwitching] = useState(new URLSearchParams(window.location.search).get("add") === "1"); // ?add=1: añadir otra cuenta sin cerrar la actual
  const [formData, setFormData] = useState({ identifier: normalizeIdentifier(new URLSearchParams(window.location.search).get("email") || new URLSearchParams(window.location.search).get("u") || ""), password: "" });
  const [error, setError] = useState("");
  const [closedNotice] = useState(() => takeSessionClosedNotice());
  const [appleLink, setAppleLink] = useState(() => (new URLSearchParams(window.location.search).get("apple_link") === "1" ? pendingAppleLink() : null));
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [keepActive, setKeepActive] = useState(true);
  const [accounts, setAccounts] = useState([]);
  const [picked, setPicked] = useState(null);
  const [showPicker, setShowPicker] = useState(false);
  const [bioReady, setBioReady] = useState(false);

  useEffect(() => {
    (async () => {
      const list = await listAccounts();
      const withTok = await Promise.all(list.map(async (a) => ({ ...a, hasToken: !!(await storedAccountToken(a.id)) })));
      setAccounts(withTok);
      setShowPicker(withTok.length > 0 && !new URLSearchParams(window.location.search).get("email") && new URLSearchParams(window.location.search).get("add") !== "1");
      if (isNative()) biometricInfo().then((i) => setBioReady(!!i.available));
    })();
  }, []);

  const pickAccount = (a) => { setPicked(a); setFormData((p) => ({ ...p, identifier: normalizeIdentifier(a.username || a.email), password: "" })); setShowPicker(false); setError(""); };
  const removeAccount = async (a) => { const list = await forgetAccount(a.id); setAccounts(list); if (list.length === 0) setShowPicker(false); };
  const biometricLogin = async () => {
    if (!picked) return;
    setLoading(true); setError("");
    try {
      const stored = await storedAccountToken(picked.id);
      if (!stored) throw new Error("no-token");
      const ok = await authenticateBiometric(`Entrar como ${picked.name || picked.email}`);
      if (!ok) throw new Error("bio-cancel");
      if (isAuthenticated && sessionUser && sessionUser.id !== picked.id && !isNative()) await logout(); // web: cerrar la cuenta activa ANTES; en nativo la sesión anterior queda guardada (multi-cuenta)
      const r = await axios.post(`${API}/auth/refresh`, { refresh_token: stored, platform: "native" }, { __skipAuthRetry: true });
      await login(r.data.user, r.data.access_token, true, r.data.refresh_token);
      navigate(safeRedirect());
    } catch (e) {
      const st = e?.response?.status;
      setError(st === 401 || e.message === "no-token" ? __t("La sesión guardada de esta cuenta caducó o fue revocada. Entra con tu contraseña.") : e.message === "bio-cancel" ? __t("Biometría cancelada.") : __t("No se pudo restaurar la sesión."));
      if (st === 401) { const { dropAccountToken } = await import("@/lib/rememberedAccounts"); dropAccountToken(picked.id); }
    } finally { setLoading(false); }
  };

  // Restore remembered email on mount
  useEffect(() => {
    try {
      const rememberedEmail = localStorage.getItem("bruno_remembered_identifier") || localStorage.getItem("bruno_remembered_email");
      if (rememberedEmail) {
        setFormData((p) => ({ ...p, identifier: normalizeIdentifier(rememberedEmail) }));
        setRememberMe(true);
      }
    } catch (_) { /* no-op */ }
  }, []);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const isMobile = /iPhone|iPad|iPod|Android|webOS|BlackBerry|Opera Mini|IEMobile/i.test(navigator.userAgent);
      const payload = {
        identifier: formData.identifier.trim(),
        password: formData.password,
        platform: isNative() ? "native" : isMobile ? "mobile" : "web",
        keep_session_active: keepActive,
        remember: keepActive,
      };
      // Si hay otra sesión activa se cierra ANTES de iniciar la nueva (sus cookies/tokens se revocan sin tocar los de la cuenta entrante)
      if (isAuthenticated && sessionUser && !isNative()) await logout(); // web: una sola sesión; nativo: la anterior queda guardada para cambiar sin contraseña
      const response = await axios.post(`${API}/auth/login`, payload, { withCredentials: true, __skipAuthRetry: true });
      if (!response.data?.access_token || !response.data?.user) throw new Error("Respuesta de acceso inválida");
      // Persist preferences
      try {
        if (rememberMe) {
          localStorage.setItem("bruno_remembered_identifier", formData.identifier);
        } else {
          localStorage.removeItem("bruno_remembered_identifier");
        }
        localStorage.removeItem("bruno_remembered_email");
        localStorage.setItem("bruno_keep_session_active", keepActive ? "1" : "0");
      } catch (_) { /* no-op */ }
      await login(response.data.user, response.data.access_token, keepActive, response.data.refresh_token || null);
      navigate(safeRedirect());
    } catch (err) {
      const status = err.response?.status;
      const d = describeAuthError(err, __t("No se pudo iniciar sesión. Inténtalo de nuevo."));
      if (d.code === "use_username") {
        // El correo no es identidad: se explica y se deja el @ listo para entrar (la contraseña ya fue correcta, se conserva)
        setError(d.username ? `${__t("Tu identidad en BRUNO es tu @usuario. Entra con")} @${d.username} ${__t("(el correo solo sirve para recuperar la cuenta).")}` : d.message);
        if (d.username) setFormData((p) => ({ ...p, identifier: normalizeIdentifier(d.username) }));
        return;
      }
      setError(status === 401 ? __t("Usuario o contraseña incorrectos") : d.message);
    } finally {
      setLoading(false);
    }
  };

  // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
  const handleGoogleLogin = () => { startGoogleLogin(); };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      {/* Blurred Bubbles Background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-96 h-96 bg-primary/20 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute bottom-20 right-10 w-80 h-80 bg-accent/15 rounded-full blur-3xl animate-pulse" style={{ animationDelay: "1s" }}></div>
      </div>

      <Card className="w-full max-w-md relative z-10 backdrop-blur-xl bg-card/95 shadow-2xl">
        <div className="absolute top-3 right-3 z-20"><LanguageSwitcher variant="pill" /></div>
        <CardHeader className="space-y-1">
          <div className="flex items-center justify-center mb-4">
            <img src="/bruno-mascot.png" alt="BRUNO" className="h-20" />
          </div>
          <CardTitle className="text-3xl font-bold text-center">{__t("Iniciar Sesión")}</CardTitle>
          <CardDescription className="text-center">
            {__t("Accede a tu cuenta de BRUNO")}
          </CardDescription>
          <div className="flex justify-center pt-1"><OvcAttribution variant="inline" /></div>
        </CardHeader>
        <CardContent>
          {!authLoading && isAuthenticated && sessionUser && !switching && (
            <div className="mb-4 p-3 rounded-xl border border-primary/30 bg-primary/5 text-sm space-y-2" data-testid="existing-session-banner">
              <p>{__t("Ya tienes sesión iniciada como")} <strong data-testid="existing-session-name">{sessionUser.name || sessionUser.email}</strong>.</p>
              <div className="flex gap-2">
                <Button type="button" size="sm" className="rounded-full flex-1" onClick={() => navigate(safeRedirect())} data-testid="existing-session-continue">{__t("Continuar")}</Button>
                <Button type="button" size="sm" variant="outline" className="rounded-full flex-1" onClick={async () => { if (!isNative()) await logout(); setSwitching(true); setFormData({ email: "", password: "" }); }} data-testid="existing-session-switch">{isNative() ? __t("Añadir otra cuenta") : __t("Cambiar de cuenta")}</Button>
              </div>
            </div>
          )}
          {showPicker && !isAuthenticated && (
            <AccountPicker accounts={accounts} onPick={pickAccount} onRemove={removeAccount} onOther={() => { setPicked(null); setFormData({ email: "", password: "" }); setShowPicker(false); }} biometricReady={bioReady} />
          )}
          {picked && !showPicker && (
            <div className="mb-4 flex items-center gap-3 rounded-2xl border border-border/60 p-3" data-testid="picked-account">
              {picked.avatar_url ? <img src={picked.avatar_url} alt="" className="w-10 h-10 rounded-full object-cover" /> : <span className="w-10 h-10 rounded-full bg-primary/15 text-primary font-bold grid place-items-center">{initials(picked.name)}</span>}
              <div className="min-w-0 flex-1"><p className="text-sm font-semibold truncate">{picked.name}</p><p className="text-[11px] text-muted-foreground truncate">{maskEmail(picked.email)}</p></div>
              <button type="button" onClick={() => { setPicked(null); setShowPicker(true); }} className="text-xs text-primary font-medium" data-testid="picked-account-change">{__t("Cambiar")}</button>
            </div>
          )}
          {picked && !showPicker && bioReady && picked.hasToken && (
            <Button type="button" variant="outline" className="w-full rounded-full mb-3" onClick={biometricLogin} disabled={loading} data-testid="biometric-login-btn">{__t("Entrar con Face ID / huella")}</Button>
          )}
          <form onSubmit={handleSubmit} className={`space-y-4 ${showPicker && !isAuthenticated ? "hidden" : ""}`}>
            {closedNotice && !error && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-sm" role="status" data-testid="session-closed-notice">
                <p className="font-semibold text-amber-800 dark:text-amber-300">{__t("Tu sesión fue cerrada desde otro dispositivo")}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{closedNotice.by_device ? `${__t("Desde")} ${closedNotice.by_device}` : __t("Desde tus Dispositivos y sesiones")}{closedNotice.at ? ` · ${new Date(closedNotice.at).toLocaleString()}` : ""}. {__t("Si no fuiste tú, cambia tu contraseña al entrar.")}</p>
              </div>
            )}
            {appleLink && !error && (
              <div className="p-3 rounded-lg bg-foreground/[0.04] border border-border text-sm" role="status" data-testid="apple-link-notice">
                <p className="font-semibold">{__t("Tu Apple ID usa el correo de una cuenta BRUNO que ya existe")}{appleLink.existing?.username ? ` (@${appleLink.existing.username})` : ""}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{__t("Inicia sesión en esa cuenta una sola vez para vincular Apple. Después entrarás con Apple directamente, con el mismo @usuario.")}</p>
              </div>
            )}
            {error && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm" role="alert" data-testid="login-error">
                <AlertCircle className="w-4 h-4" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("@usuario o teléfono")}</label>
              <HandleInput
                allowContact
                name="identifier"
                type="text"
                placeholder="juan.perez · +57 300 123 4567"
                value={formData.identifier}
                onChange={(v) => { setFormData((p) => ({ ...p, identifier: v })); setError(""); }}
                autoComplete="username"
                required
                prefixTestId="login-handle-prefix"
                data-testid="login-email-input"
              />
              <p className="text-[11px] text-muted-foreground" data-testid="login-legacy-hint">{__t("¿Aún no tienes @usuario? Entra con tu correo una última vez para elegirlo.")}</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">{__t("Contraseña")}</label>
                <Link to="/forgot-password" className="text-xs text-primary hover:underline" data-testid="login-forgot-link">{__t("¿Olvidaste tu contraseña?")}</Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={handleChange}
                  className="pl-10 pr-10"
                  required
                  data-testid="login-password-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 grid place-items-center w-8 h-8 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  aria-label={showPassword ? __t("Ocultar contraseña") : __t("Mostrar contraseña")}
                  data-testid="login-password-toggle"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Remember me + Keep session */}
            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-orange-300 text-primary accent-orange-500 focus:ring-2 focus:ring-orange-400"
                  data-testid="login-remember-me"
                />
                <span className="text-sm">{__t("Recordar mi usuario")}</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={keepActive}
                  onChange={(e) => setKeepActive(e.target.checked)}
                  className="h-4 w-4 rounded border-orange-300 text-primary accent-orange-500 focus:ring-2 focus:ring-orange-400"
                  data-testid="login-keep-active"
                />
                <span className="text-sm">{__t("Mantener sesión activa")}</span>
              </label>
            </div>

            <Button type="submit" className="w-full" disabled={loading} data-testid="login-submit">
              {loading ? __t("Iniciando sesión...") : __t("Iniciar Sesión")}
            </Button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">{__t("O continúa con")}</span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleGoogleLogin}
            data-testid="login-google-btn"
          >
            <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            {__t("Continuar con Google")}
          </Button>
          <div className="mt-3"><GoogleNativeStatus /></div>
          <AppleSignInButton className="mt-3" testId="login-apple-btn" onLinkRequired={(d) => { setAppleLink({ token: d.link_token, existing: d.existing }); setFormData((p) => ({ ...p, identifier: d.existing?.username || p.identifier })); setShowPicker(false); }} />

          <p className="text-center text-sm text-muted-foreground mt-6">
            {__t("¿No tienes una cuenta?")}{" "}
            <Link to={`/register${window.location.search}`} className="text-primary font-medium hover:underline">
              {__t("Regístrate")}
            </Link>
          </p>

          <p className="text-center text-sm text-muted-foreground mt-4">
            <Link to="/" className="hover:text-primary transition-colors">
              ← {__t("Volver al inicio")}
            </Link>
          </p>
          <OvcAttribution className="mt-6 pt-5 border-t border-border/60" />
        </CardContent>
      </Card>
    </div>
  );
};

export default LoginPage;
