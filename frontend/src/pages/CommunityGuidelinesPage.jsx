import React from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { t } from "@/contexts/LanguageContext";

const CommunityGuidelinesPage = () => {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card/50 backdrop-blur-xl sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="rounded-full h-9 w-9">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <h1 className="text-base font-bold">{t("Normas de la Comunidad")}</h1>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-4 py-8 prose prose-sm dark:prose-invert">
        <p className="text-sm text-muted-foreground">{t("Ultima actualizacion: Marzo 2026")}</p>

        <h2>1. Respeto Mutuo</h2>
        <p>{t("BRUNO es una comunidad profesional. Trata a todos con respeto y cortesia. No se tolera el acoso, bullying, discriminacion ni discursos de odio.")}</p>

        <h2>2. Contenido Permitido</h2>
        <ul>
          <li>{t("Publicaciones profesionales y de networking")}</li>
          <li>{t("Contenido educativo y de valor")}</li>
          <li>{t("Promocion de servicios y productos legitimos")}</li>
          <li>{t("Eventos profesionales y oportunidades laborales")}</li>
        </ul>

        <h2>3. Contenido Prohibido</h2>
        <ul>
          <li>{t("Contenido explicito, violento o ilegal")}</li>
          <li>{t("Spam, phishing o estafas")}</li>
          <li>{t("Suplantacion de identidad")}</li>
          <li>{t("Informacion falsa o enganosa")}</li>
          <li>{t("Contenido que infrinja derechos de autor")}</li>
          <li>{t("Publicidad no autorizada o invasiva")}</li>
        </ul>

        <h2>4. Tarjetas Profesionales</h2>
        <p>{t("Las tarjetas deben contener informacion veridica. No se permite crear tarjetas con identidades falsas o con propositos fraudulentos.")}</p>

        <h2>5. Productos NFC (PIUP)</h2>
        <p>{t("Los productos NFC de BRUNO son exclusivos de la plataforma. Queda prohibido manipular, clonar o usar los tags NFC para fines no autorizados.")}</p>

        <h2>6. Sistema de Reportes</h2>
        <p>{t("Si encuentras contenido que viola estas normas, usa el boton de reporte. Nuestro equipo revisara cada caso en un plazo de 24-48 horas.")}</p>

        <h2>7. Sanciones</h2>
        <ul>
          <li><strong>{t("Primera infraccion:")}</strong> {t("Advertencia y eliminacion del contenido")}</li>
          <li><strong>{t("Segunda infraccion:")}</strong> {t("Suspension temporal (7 dias)")}</li>
          <li><strong>{t("Tercera infraccion:")}</strong> {t("Suspension permanente de la cuenta")}</li>
          <li><strong>{t("Infracciones graves:")}</strong> {t("Eliminacion inmediata de la cuenta")}</li>
        </ul>

        <h2>8. Contacto</h2>
        <p>Para reportar problemas o apelar una sancion: community@bruno.social</p>
      </main>
    </div>
  );
};

export default CommunityGuidelinesPage;
