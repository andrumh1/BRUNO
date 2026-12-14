import React from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const CommunityGuidelinesPage = () => {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card/50 backdrop-blur-xl sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="rounded-full h-9 w-9">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <h1 className="text-base font-bold">{__t("Normas de la Comunidad")}</h1>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-4 py-8 prose prose-sm dark:prose-invert">
        <p className="text-sm text-muted-foreground">{__t("Ultima actualizacion: Marzo 2026")}</p>

        <h2>{__t("1. Respeto Mutuo")}</h2>
        <p>{__t("BRUNO es una comunidad profesional. Trata a todos con respeto y cortesia. No se tolera el acoso, bullying, discriminacion ni discursos de odio.")}</p>

        <h2>{__t("2. Contenido Permitido")}</h2>
        <ul>
          <li>{__t("Publicaciones profesionales y de networking")}</li>
          <li>{__t("Contenido educativo y de valor")}</li>
          <li>{__t("Promocion de servicios y productos legitimos")}</li>
          <li>{__t("Eventos profesionales y oportunidades laborales")}</li>
        </ul>

        <h2>{__t("3. Contenido Prohibido")}</h2>
        <ul>
          <li>{__t("Contenido explicito, violento o ilegal")}</li>
          <li>{__t("Spam, phishing o estafas")}</li>
          <li>{__t("Suplantacion de identidad")}</li>
          <li>{__t("Informacion falsa o enganosa")}</li>
          <li>{__t("Contenido que infrinja derechos de autor")}</li>
          <li>{__t("Publicidad no autorizada o invasiva")}</li>
        </ul>

        <h2>{__t("4. Tarjetas Profesionales")}</h2>
        <p>{__t("Las tarjetas deben contener informacion veridica. No se permite crear tarjetas con identidades falsas o con propositos fraudulentos.")}</p>

        <h2>{__t("5. Productos NFC (PIUP)")}</h2>
        <p>{__t("Los productos NFC de BRUNO son exclusivos de la plataforma. Queda prohibido manipular, clonar o usar los tags NFC para fines no autorizados.")}</p>

        <h2>{__t("6. Sistema de Reportes")}</h2>
        <p>{__t("Si encuentras contenido que viola estas normas, usa el boton de reporte. Nuestro equipo revisara cada caso en un plazo de 24-48 horas.")}</p>

        <h2>{__t("7. Sanciones")}</h2>
        <ul>
          <li><strong>{__t("Primera infraccion:")}</strong> {__t("Advertencia y eliminacion del contenido")}</li>
          <li><strong>{__t("Segunda infraccion:")}</strong> {__t("Suspension temporal (7 dias)")}</li>
          <li><strong>{__t("Tercera infraccion:")}</strong> {__t("Suspension permanente de la cuenta")}</li>
          <li><strong>{__t("Infracciones graves:")}</strong> {__t("Eliminacion inmediata de la cuenta")}</li>
        </ul>

        <h2>{__t("8. Contacto")}</h2>
        <p>{__t("Para reportar problemas o apelar una sancion: community@bruno.social")}</p>
      </main>
    </div>
  );
};

export default CommunityGuidelinesPage;
