/* /settings/delete-account — Eliminar mi cuenta (Apple 5.1.1(v)). 3 pasos: qué se borra → confirmación reforzada → borrado real + pantalla final.
 * Alcance desde el perfil: Perfil → Ajustes → Eliminar mi cuenta (3 toques). */
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { clearSession } from "@/lib/session";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const Row = ({ label, value }) => (
  <li className="flex items-center justify-between text-sm py-1.5 border-b border-border/40 last:border-0"><span>{label}</span><span className="font-semibold tabular-nums" data-testid={`delete-count-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`}>{value}</span></li>
);

export default function DeleteAccountPage() {
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const [step, setStep] = useState(1);
  const [preview, setPreview] = useState(null);
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!token) return;
    axios.get(`${API}/account/delete/preview`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setPreview(r.data)).catch(() => setPreview({ counts: {}, requires_password: true }));
  }, [token]);

  const canConfirm = confirmText.trim().toUpperCase() === "ELIMINAR" && (!preview?.requires_password || password.length > 0);

  const doDelete = async () => {
    setLoading(true); setError("");
    try {
      const r = await axios.post(`${API}/account/delete`, { confirm_text: confirmText.trim(), password: password || null }, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true });
      setResult(r.data);
      clearSession();  // la sesión ya no existe en el servidor
      setStep(3);
    } catch (e) {
      const d = e?.response?.data?.detail;
      setError(typeof d === "string" ? d : __t("No se pudo eliminar la cuenta. Inténtalo de nuevo."));
    } finally { setLoading(false); }
  };

  const c = preview?.counts || {};

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-md mx-auto px-4 py-6 space-y-5" data-testid="delete-account-page">
        {step !== 3 && (
          <button type="button" onClick={() => (step === 2 ? setStep(1) : navigate(-1))} className="inline-flex items-center gap-1 text-sm text-muted-foreground" data-testid="delete-back-btn"><ArrowLeft className="w-4 h-4" /> {__t("Volver")}</button>
        )}

        {step === 1 && (
          <section className="space-y-4" data-testid="delete-step-explain">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center"><Trash2 className="w-5 h-5" /></span>
              <div><h1 className="text-xl font-bold">{__t("Eliminar mi cuenta")}</h1><p className="text-xs text-muted-foreground">@{user?.username || preview?.username || ""}</p></div>
            </div>
            <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm space-y-2">
              <p className="font-semibold flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-destructive" /> {__t("Esto es definitivo e irreversible")}</p>
              <p>{__t("Se elimina tu perfil, tus B-Cards, publicaciones, historias, comentarios, productos y tiendas, grupos que administras, chats de tu lado y todos tus datos de uso. Se cierran todas tus sesiones en BRUNO y en las apps conectadas (HIVE, DEAL).")}</p>
              <p>{__t("Tu @usuario queda bloqueado para siempre: nadie podrá volver a usarlo.")}</p>
              <p className="text-muted-foreground">{__t("Solo se conservan, sin tu nombre ni tu @, los registros que la ley obliga a guardar: pagos, movimientos Octo y derechos adquiridos. El saldo Octo que tengas se pierde.")}</p>
            </div>
            <ul className="rounded-2xl border border-border/60 bg-card/60 px-4 py-2" data-testid="delete-preview-list">
              <Row label={__t("B-Cards")} value={c.cards ?? "…"} /><Row label={__t("Publicaciones")} value={c.posts ?? "…"} /><Row label={__t("Historias")} value={c.stories ?? "…"} />
              <Row label={__t("Comentarios")} value={c.comments ?? "…"} /><Row label={__t("Productos")} value={c.products ?? "…"} /><Row label={__t("Tiendas")} value={c.stores ?? "…"} />
              <Row label={__t("Grupos que administras")} value={c.groups_owned ?? "…"} /><Row label={__t("Chats")} value={c.chats ?? "…"} /><Row label={__t("Seguidores")} value={c.followers ?? "…"} />
            </ul>
            <Button variant="destructive" className="w-full rounded-full h-11" onClick={() => setStep(2)} data-testid="delete-continue-btn">{__t("Entiendo, quiero eliminar mi cuenta")}</Button>
            <Button variant="ghost" className="w-full" onClick={() => navigate("/settings")} data-testid="delete-cancel-btn">{__t("Cancelar")}</Button>
          </section>
        )}

        {step === 2 && (
          <section className="space-y-4" data-testid="delete-step-confirm">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center"><ShieldAlert className="w-5 h-5" /></span>
              <div><h1 className="text-xl font-bold">{__t("Confirmación final")}</h1><p className="text-xs text-muted-foreground">{__t("Último paso. No se puede deshacer.")}</p></div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("Escribe ELIMINAR para confirmar")}</label>
              <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="ELIMINAR" autoComplete="off" className="uppercase tracking-widest" data-testid="delete-confirm-text" />
            </div>
            {preview?.requires_password && (
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("Tu contraseña")}</label>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" data-testid="delete-password" />
              </div>
            )}
            {!preview?.requires_password && <p className="text-xs text-muted-foreground" data-testid="delete-no-password-hint">{__t("Tu cuenta entra con Google o Apple: basta con escribir ELIMINAR.")}</p>}
            {error && <p className="text-sm text-destructive" role="alert" data-testid="delete-error">{error}</p>}
            <Button variant="destructive" className="w-full rounded-full h-11" disabled={!canConfirm || loading} onClick={doDelete} data-testid="delete-execute-btn">
              {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}{__t("Eliminar mi cuenta definitivamente")}
            </Button>
          </section>
        )}

        {step === 3 && (
          <section className="text-center space-y-4 pt-10" data-testid="delete-step-done">
            <span className="mx-auto w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center"><CheckCircle2 className="w-8 h-8" /></span>
            <h1 className="text-xl font-bold">{__t("Tu cuenta fue eliminada")}</h1>
            <p className="text-sm text-muted-foreground">{__t("Tu perfil, tu contenido y tus sesiones ya no existen.")}{result?.username_retired ? ` ${__t("El @usuario")} @${result.username_retired} ${__t("queda bloqueado para siempre.")}` : ""}</p>
            <p className="text-xs text-muted-foreground">{__t("Gracias por haber estado en BRUNO.")}</p>
            <Button className="rounded-full" onClick={() => { window.location.replace("/login"); }} data-testid="delete-done-btn">{__t("Ir al inicio")}</Button>
          </section>
        )}
      </div>
    </div>
  );
}
