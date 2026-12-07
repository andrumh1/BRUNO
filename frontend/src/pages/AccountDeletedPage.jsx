/* /cuenta-eliminada — pantalla final pública tras eliminar la cuenta (la sesión ya no existe). */
import React from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t as __t } from "@/contexts/LanguageContext";

export default function AccountDeletedPage() {
  const [params] = useSearchParams();
  const handle = params.get("u") || null;
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-6">
      <section className="max-w-sm w-full text-center space-y-4" data-testid="delete-step-done">
        <span className="mx-auto w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center"><CheckCircle2 className="w-8 h-8" /></span>
        <h1 className="text-xl font-bold">{__t("Tu cuenta fue eliminada")}</h1>
        <p className="text-sm text-muted-foreground">{__t("Tu perfil, tu contenido y tus sesiones ya no existen.")}{handle ? ` ${__t("El @usuario")} @${handle} ${__t("queda bloqueado para siempre.")}` : ""}</p>
        <p className="text-xs text-muted-foreground">{__t("Gracias por haber estado en BRUNO.")}</p>
        <Button className="rounded-full" onClick={() => { sessionStorage.removeItem("bruno_account_deleted"); window.location.replace("/login"); }} data-testid="delete-done-btn">{__t("Ir al inicio")}</Button>
      </section>
    </div>
  );
}
