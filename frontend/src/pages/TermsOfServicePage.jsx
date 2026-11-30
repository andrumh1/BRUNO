import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft, FileText, Ban, CheckCircle, Shield, MessageSquare } from "lucide-react";
import { OvcAttribution } from "@/components/brand/OvcAttribution";
import { t as __t, getLanguage } from "@/contexts/LanguageContext";

const TermsOfServicePage = () => {
  const navigate = useNavigate();
  const isEs = getLanguage() === "es";

  useEffect(() => {
    const prev = document.title;
    document.title = "Terms & Conditions · BRUNO";
    if (window.location.hash === "#sms-terms") {
      setTimeout(() => document.getElementById("sms-terms")?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    }
    return () => { document.title = prev; };
  }, []);

  return (
    <div className="min-h-screen bg-background pb-20" data-testid="terms-page">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} data-testid="terms-back-btn">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <FileText className="w-5 h-5 text-primary" />
          <h1 className="text-xl font-bold leading-tight" data-testid="terms-title">
            Terms &amp; Conditions
            {isEs && <span className="block text-xs font-normal text-muted-foreground">{__t("Términos y Condiciones")}</span>}
          </h1>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="prose prose-sm max-w-none">
          {/* Last Updated */}
          <p className="text-sm text-muted-foreground mb-6">
            {__t("Última actualización: 26 de Febrero, 2026")}
          </p>

          {/* Introduction */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("1. Aceptación de los Términos")}</h2>
            <p className="text-muted-foreground leading-relaxed">
              {__t("Al acceder o utilizar BRUNO (\"la Plataforma\"), aceptas estar sujeto a estos Términos de Servicio. Si no estás de acuerdo con alguna parte de estos términos, no podrás acceder a la Plataforma.")}
            </p>
          </section>

          {/* Service Description */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("2. Descripción del Servicio")}</h2>
            <p className="text-muted-foreground mb-4">
              {__t("BRUNO es una red social profesional que permite a los usuarios:")}
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2">
              <li>{__t("Crear y compartir tarjetas profesionales digitales")}</li>
              <li>{__t("Publicar contenido (posts, fotos, videos, historias)")}</li>
              <li>{__t("Conectar con otros profesionales")}</li>
              <li>{__t("Acceder a un marketplace de productos y servicios")}</li>
              <li>{__t("Utilizar herramientas de análisis y promoción")}</li>
            </ul>
          </section>

          {/* User Accounts */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("3. Cuentas de Usuario")}</h2>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2">
              <li>{__t("Debes tener al menos 13 años para crear una cuenta")}</li>
              <li>{__t("Debes proporcionar información precisa y actualizada")}</li>
              <li>{__t("Eres responsable de mantener la seguridad de tu cuenta")}</li>
              <li>{__t("Una persona o entidad solo puede mantener una cuenta")}</li>
              <li>{__t("Nos reservamos el derecho de suspender cuentas que violen estos términos")}</li>
            </ul>
          </section>

          {/* Content Policy Section */}
          <section className="mb-8 p-6 bg-destructive/5 rounded-2xl border border-destructive/20">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <Ban className="w-5 h-5 text-destructive" />
              {__t("4. Política de Contenido Prohibido")}
            </h2>
            <p className="text-muted-foreground mb-4">
              {__t("Está estrictamente prohibido publicar contenido que:")}
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2">
              <li><strong>{__t("Violencia:")}</strong> {__t("Promueva, glorifique o incite a la violencia")}</li>
              <li><strong>{__t("Odio:")}</strong> {__t("Contenga discurso de odio basado en raza, etnia, religión, género, orientación sexual o discapacidad")}</li>
              <li><strong>{__t("Acoso:")}</strong> {__t("Acose, intimide o amenace a otros usuarios")}</li>
              <li><strong>{__t("Contenido sexual:")}</strong> {__t("Material sexualmente explícito, pornografía o explotación")}</li>
              <li><strong>{__t("Menores:")}</strong> {__t("Cualquier contenido que involucre o explote a menores")}</li>
              <li><strong>{__t("Desinformación:")}</strong> {__t("Información falsa que pueda causar daño")}</li>
              <li><strong>{__t("Spam:")}</strong> {__t("Contenido repetitivo, engañoso o promocional no solicitado")}</li>
              <li><strong>{__t("Ilegal:")}</strong> {__t("Actividades ilegales, venta de sustancias controladas o bienes robados")}</li>
              <li><strong>{__t("Propiedad intelectual:")}</strong> {__t("Material que infrinja derechos de autor o marcas registradas")}</li>
              <li><strong>{__t("Suplantación:")}</strong> {__t("Hacerse pasar por otra persona u organización")}</li>
            </ul>
          </section>

          {/* Moderation */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <Shield className="w-5 h-5 text-primary" />
              {__t("5. Moderación y Consecuencias")}
            </h2>
            <p className="text-muted-foreground mb-4">
              {__t("BRUNO se reserva el derecho de:")}
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2">
              <li>{__t("Eliminar contenido que viole estas políticas sin previo aviso")}</li>
              <li>{__t("Emitir advertencias a usuarios")}</li>
              <li>{__t("Suspender temporalmente cuentas")}</li>
              <li>{__t("Eliminar permanentemente cuentas en casos graves o reincidentes")}</li>
              <li>{__t("Reportar actividades ilegales a las autoridades competentes")}</li>
            </ul>
          </section>

          {/* Intellectual Property */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("6. Propiedad Intelectual")}</h2>
            <p className="text-muted-foreground mb-4">
              <strong>{__t("Tu contenido:")}</strong> {__t("Mantienes la propiedad de todo el contenido que publicas. Al publicar, nos otorgas una licencia mundial, no exclusiva, libre de regalías para usar, mostrar y distribuir tu contenido en la Plataforma.")}
            </p>
            <p className="text-muted-foreground">
              <strong>{__t("Nuestra propiedad:")}</strong> {__t("BRUNO, su logo, diseño y tecnología son propiedad de Octopus Vision Company (OVC) y están protegidos por leyes de propiedad intelectual.")}
            </p>
          </section>

          {/* Subscriptions */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("7. Suscripciones y Pagos")}</h2>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2">
              <li>{__t("Las suscripciones se renuevan automáticamente")}</li>
              <li>{__t("Puedes cancelar en cualquier momento desde tu perfil")}</li>
              <li>{__t("Los reembolsos se procesarán según la política de la tienda de aplicaciones correspondiente")}</li>
              <li>{__t("Los precios pueden cambiar con previo aviso")}</li>
            </ul>
          </section>

          {/* Disclaimer */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("8. Exención de Responsabilidad")}</h2>
            <p className="text-muted-foreground">
              La Plataforma se proporciona "tal cual". No garantizamos que el servicio esté libre de errores 
              o interrupciones. No somos responsables del contenido publicado por los usuarios ni de las 
              transacciones realizadas entre usuarios en el marketplace.
            </p>
          </section>

          {/* Limitation of Liability */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("9. Limitación de Responsabilidad")}</h2>
            <p className="text-muted-foreground">
              {__t("En la máxima medida permitida por la ley, BRUNO no será responsable de daños indirectos, incidentales, especiales o consecuentes que surjan del uso de la Plataforma.")}
            </p>
          </section>

          {/* Termination */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("10. Terminación")}</h2>
            <p className="text-muted-foreground mb-4">
              {__t("Puedes eliminar tu cuenta en cualquier momento desde la configuración de tu perfil.")}
            </p>
            <p className="text-muted-foreground">
              {__t("Nos reservamos el derecho de suspender o eliminar tu cuenta si violas estos términos, con o sin previo aviso.")}
            </p>
          </section>

          {/* Changes */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("11. Modificaciones")}</h2>
            <p className="text-muted-foreground">
              {__t("Podemos modificar estos términos en cualquier momento. Te notificaremos sobre cambios significativos. El uso continuado de la Plataforma después de las modificaciones constituye tu aceptación de los nuevos términos.")}
            </p>
          </section>

          {/* Governing Law */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("12. Ley Aplicable")}</h2>
            <p className="text-muted-foreground">
              {__t("Estos términos se rigen por las leyes aplicables en tu jurisdicción. Cualquier disputa se resolverá en los tribunales competentes.")}
            </p>
          </section>

          {/* SMS Terms — A2P 10DLC (English, required by carriers) */}
          <section id="sms-terms" className="mb-8 p-6 bg-card rounded-2xl border scroll-mt-20" data-testid="terms-sms-section" lang="en">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-primary" />
              {__t("SMS Terms")}
            </h2>
            <p className="text-muted-foreground mb-4" data-testid="terms-sms-consent">
              By providing your mobile phone number and registering (or signing in) with it, you agree to receive
              account verification codes by SMS from Octopus Vision Company LLC (BRUNO). These messages are
              transactional one-time passcodes used to verify your number and secure your account; they are not
              marketing messages.
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2 mb-4">
              <li><strong>Frequency:</strong> {__t("messages are sent only when you request a code (sign-up, sign-in, phone verification or account recovery). No recurring messages.")}</li>
              <li><strong>Cost:</strong> <span data-testid="terms-sms-rates">{__t("Message and data rates may apply.")}</span></li>
              <li><strong>Opt-out:</strong> reply <strong>STOP</strong> {__t("to cancel at any time. After you opt out you will not receive further messages unless you request a new code.")}</li>
              <li><strong>Help:</strong> reply <strong>HELP</strong> for help, or contact us at legal@bruno.app.</li>
              <li><strong>Carriers:</strong> {__t("mobile carriers are not liable for delayed or undelivered messages.")}</li>
            </ul>
            <p className="text-sm text-muted-foreground">
              Opting out of SMS may prevent you from signing in with your phone number; you can still sign in with your @username or Google.
              How we handle your phone number is described in our <a href="/privacy" className="text-primary hover:underline" data-testid="terms-sms-privacy-link">{__t("Privacy Policy")}</a>.
            </p>
          </section>

          {/* Contact */}
          <section className="p-6 bg-card rounded-2xl border">
            <h2 className="text-xl font-bold mb-4">{__t("13. Contacto")}</h2>
            <p className="text-muted-foreground mb-4">
              {__t("Para preguntas sobre estos términos:")}
            </p>
            <ul className="text-muted-foreground space-y-2">
              <li><strong>{__t("Email:")}</strong> legal@bruno.app</li>
              <li><strong>{__t("Formulario:")}</strong> <a href="/contact" className="text-primary hover:underline">{__t("Página de Contacto")}</a></li>
            </ul>
          </section>

          {/* Acceptance */}
          <section className="mt-8 p-6 bg-primary/5 rounded-2xl border border-primary/20">
            <div className="flex items-start gap-3">
              <CheckCircle className="w-6 h-6 text-primary flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="font-bold mb-2">{__t("Aceptación")}</h3>
                <p className="text-sm text-muted-foreground">
                  {__t("Al crear una cuenta o usar BRUNO, confirmas que has leído, entendido y aceptas estar sujeto a estos Términos de Servicio y nuestra Política de Privacidad.")}
                </p>
              </div>
            </div>
          </section>
          <OvcAttribution variant="legal" className="pt-8 pb-6" />
        </div>
      </div>
    </div>
  );
};

export default TermsOfServicePage;
