import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { appleAvailable, signInWithApple, describeAppleError } from "@/lib/appleLogin";
import { t as __t } from "@/contexts/LanguageContext";

const AppleMark = () => (
  <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.37 12.64c.03 2.9 2.54 3.86 2.57 3.88-.02.07-.4 1.38-1.33 2.73-.8 1.17-1.63 2.33-2.94 2.35-1.29.02-1.7-.76-3.17-.76-1.47 0-1.93.74-3.15.79-1.26.05-2.22-1.26-3.03-2.42C3.67 16.83 2.4 12.5 4.1 9.6c.85-1.44 2.36-2.36 4-2.38 1.24-.02 2.42.84 3.17.84.76 0 2.19-1.04 3.69-.89.63.03 2.39.25 3.52 1.91-.09.06-2.1 1.23-2.11 3.56ZM13.94 5.6c.67-.82 1.13-1.95 1-3.08-.97.04-2.15.65-2.84 1.46-.62.72-1.17 1.88-1.02 2.98 1.08.08 2.19-.55 2.86-1.36Z" /></svg>
);

/** «Continuar con Apple»: mismo nivel visual que Google. Se oculta cuando la plataforma no lo permite (web sin Services ID). */
export const AppleSignInButton = ({ className = "", onLinkRequired, testId = "login-apple-btn" }) => {
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => { let alive = true; appleAvailable().then((v) => { if (alive) setAvailable(v); }); return () => { alive = false; }; }, []);
  if (!available) return null;

  const go = async () => {
    setBusy(true); setError("");
    try {
      const data = await signInWithApple();
      if (data.status === "link_required") {
        if (onLinkRequired) onLinkRequired(data);
        else navigate(`/login?apple_link=1&u=${encodeURIComponent(data.existing?.username || "")}`, { replace: true });
        return;
      }
      const token = data.access_token || data.session_token;
      await login(data.user, token, true, data.refresh_token || null);
      navigate(data.user?.username ? "/dashboard" : "/choose-username", { replace: true });
    } catch (e) {
      if (String(e?.message) !== "cancelled") setError(describeAppleError(e));
    } finally { setBusy(false); }
  };

  return (
    <div className={className}>
      <Button type="button" variant="outline" className="w-full" onClick={go} disabled={busy} data-testid={testId}>
        {busy ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <AppleMark />}
        {__t("Continuar con Apple")}
      </Button>
      {error && <p className="mt-2 text-xs text-destructive" role="alert" data-testid={`${testId}-error`}>{error}</p>}
    </div>
  );
};
