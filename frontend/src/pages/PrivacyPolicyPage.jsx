import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Shield, CheckCircle, MessageSquare } from "lucide-react";
import { OvcAttribution } from "@/components/brand/OvcAttribution";
import { t as __t, getLanguage } from "@/contexts/LanguageContext";

const PrivacyPolicyPage = () => {
  const navigate = useNavigate();
  const isEs = getLanguage() === "es";

  useEffect(() => {
    const prev = document.title;
    document.title = "Privacy Policy · BRUNO";
    return () => { document.title = prev; };
  }, []);

  return (
    <div className="min-h-screen bg-background pb-20" data-testid="privacy-policy-page">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} data-testid="privacy-back-btn">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <Shield className="w-5 h-5 text-primary" />
          <h1 className="text-xl font-bold leading-tight" data-testid="privacy-title">
            Privacy Policy
            {isEs && <span className="block text-xs font-normal text-muted-foreground">{__t("Política de Privacidad")}</span>}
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
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <Shield className="w-5 h-5 text-primary" />
              {__t("Introducción")}
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              En BRUNO, nos comprometemos a proteger tu privacidad y la seguridad de tus datos personales. 
              Esta Política de Privacidad explica cómo recopilamos, usamos, compartimos y protegemos tu información 
              cuando utilizas nuestra plataforma de red social profesional.
            </p>
          </section>

          {/* Data Collection */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("1. Información que Recopilamos")}</h2>
            
            <h3 className="text-lg font-semibold mb-2">{__t("1.1 Información que nos proporcionas:")}</h3>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2 mb-4">
              <li>{__t("Datos de registro (nombre, email, contraseña)")}</li>
              <li>{__t("Información de perfil (foto, biografía, ubicación, sitio web)")}</li>
              <li>{__t("Contenido que publicas (posts, fotos, videos, historias)")}</li>
              <li>{__t("Información de tarjetas profesionales")}</li>
              <li>{__t("Mensajes y comunicaciones")}</li>
              <li>{__t("Información de pago (procesada por terceros seguros)")}</li>
            </ul>

            <h3 className="text-lg font-semibold mb-2">{__t("1.2 Información recopilada automáticamente:")}</h3>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2">
              <li>{__t("Datos de uso y navegación")}</li>
              <li>{__t("Información del dispositivo")}</li>
              <li>{__t("Dirección IP y ubicación aproximada")}</li>
              <li>{__t("Cookies y tecnologías similares")}</li>
            </ul>
          </section>

          {/* Data Usage */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("2. Cómo Usamos tu Información")}</h2>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2">
              <li>{__t("Proporcionar y mejorar nuestros servicios")}</li>
              <li>{__t("Personalizar tu experiencia")}</li>
              <li>{__t("Facilitar conexiones profesionales")}</li>
              <li>{__t("Procesar transacciones")}</li>
              <li>{__t("Enviar notificaciones relevantes")}</li>
              <li>{__t("Garantizar la seguridad de la plataforma")}</li>
              <li>{__t("Cumplir con obligaciones legales")}</li>
            </ul>
          </section>

          {/* Data Sharing */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("3. Compartir Información")}</h2>
            <p className="text-muted-foreground mb-4">
              {__t("No vendemos tu información personal. Podemos compartir datos con:")}
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2">
              <li>{__t("Otros usuarios (según tu configuración de privacidad)")}</li>
              <li>{__t("Proveedores de servicios (hosting, analytics, pagos)")}</li>
              <li>{__t("Autoridades legales (cuando sea requerido por ley)")}</li>
              <li>{__t("En caso de fusión o adquisición empresarial")}</li>
            </ul>
          </section>

          {/* User Rights */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("4. Tus Derechos")}</h2>
            <p className="text-muted-foreground mb-4">
              {__t("Tienes derecho a:")}
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2">
              <li><strong>{__t("Acceso:")}</strong> {__t("Solicitar una copia de tus datos")}</li>
              <li><strong>{__t("Rectificación:")}</strong> {__t("Corregir datos inexactos")}</li>
              <li><strong>{__t("Eliminación:")}</strong> {__t("Solicitar la eliminación de tu cuenta y datos")}</li>
              <li><strong>{__t("Portabilidad:")}</strong> {__t("Exportar tus datos en formato común")}</li>
              <li><strong>{__t("Oposición:")}</strong> {__t("Oponerte al procesamiento de tus datos")}</li>
              <li><strong>{__t("Limitación:")}</strong> {__t("Restringir el uso de tus datos")}</li>
            </ul>
          </section>

          {/* Data Retention */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("5. Retención de Datos")}</h2>
            <p className="text-muted-foreground">
              Conservamos tu información mientras tu cuenta esté activa o sea necesario para proporcionarte servicios. 
              Puedes solicitar la eliminación de tu cuenta en cualquier momento desde la configuración de tu perfil.
              Tras la eliminación, tus datos serán eliminados permanentemente en un plazo máximo de 30 días, 
              salvo que la ley requiera su conservación.
            </p>
          </section>

          {/* Security */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("6. Seguridad")}</h2>
            <p className="text-muted-foreground">
              {__t("Implementamos medidas de seguridad técnicas y organizativas para proteger tus datos, incluyendo:")}
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2 mt-2">
              <li>{__t("Encriptación de datos en tránsito y en reposo")}</li>
              <li>{__t("Autenticación segura")}</li>
              <li>{__t("Monitoreo de seguridad continuo")}</li>
              <li>{__t("Control de acceso estricto")}</li>
            </ul>
          </section>

          {/* Children */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("7. Menores de Edad")}</h2>
            <p className="text-muted-foreground">
              {__t("BRUNO no está dirigido a menores de 13 años. No recopilamos conscientemente información de menores. Si eres padre/tutor y crees que tu hijo ha proporcionado información, contáctanos para eliminarla.")}
            </p>
          </section>

          {/* International */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("8. Transferencias Internacionales")}</h2>
            <p className="text-muted-foreground">
              {__t("Tus datos pueden ser procesados en servidores ubicados fuera de tu país. Garantizamos que todas las transferencias cumplan con las leyes de protección de datos aplicables y se realicen con las salvaguardas adecuadas.")}
            </p>
          </section>

          {/* Changes */}
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">{__t("9. Cambios en esta Política")}</h2>
            <p className="text-muted-foreground">
              Podemos actualizar esta política ocasionalmente. Te notificaremos sobre cambios significativos 
              a través de la aplicación o por email. El uso continuado de BRUNO después de los cambios 
              constituye tu aceptación de la política actualizada.
            </p>
          </section>

          {/* SMS / A2P 10DLC disclosure (English, required by carriers) */}
          <section className="mb-8 p-6 bg-card rounded-2xl border" data-testid="privacy-sms-section" lang="en">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-primary" />
              {__t("SMS / Text Messaging")}
            </h2>
            <p className="text-muted-foreground mb-4">
              When you register, sign in or verify your account with a mobile phone number, Octopus Vision Company LLC
              (BRUNO) collects your phone number, your opt-in consent to receive SMS verification codes, the date and time
              of that consent, and the delivery status of the messages we send you.
            </p>
            <p className="text-muted-foreground mb-4">
              {__t("We use this information solely to send one-time verification codes (OTP), to confirm that you own the number, and to protect your account. We do not send marketing or promotional text messages.")}
            </p>
            <p className="text-foreground font-semibold mb-4" data-testid="privacy-sms-no-sharing">
              {__t("We do not sell or share your SMS opt-in data or personal information with third parties for marketing purposes.")}
            </p>
            <p className="text-muted-foreground mb-4">
              {__t("Phone numbers are disclosed only to the telecommunications provider that delivers the messages on our behalf, acting as our service provider and bound by confidentiality obligations, or when required by law.")}
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-2">
              <li><strong>Frequency:</strong> {__t("messages are sent only when you request a verification code.")}</li>
              <li><strong>Opt-out:</strong> reply <strong>STOP</strong> to cancel at any time; reply <strong>HELP</strong> {__t("for help.")}</li>
              <li><strong>Cost:</strong> {__t("Message and data rates may apply.")}</li>
              <li><strong>Retention:</strong> {__t("your phone number and consent record are kept while your account is active and removed with your account, unless the law requires otherwise.")}</li>
            </ul>
            <p className="text-sm text-muted-foreground mt-4">
              {__t("See also our")} <a href="/terms#sms-terms" className="text-primary hover:underline" data-testid="privacy-sms-terms-link">{__t("SMS Terms")}</a>.
            </p>
          </section>

          {/* Contact */}
          <section className="mb-8 p-6 bg-card rounded-2xl border">
            <h2 className="text-xl font-bold mb-4">{__t("10. Contacto")}</h2>
            <p className="text-muted-foreground mb-4">
              {__t("Para preguntas sobre esta política o ejercer tus derechos:")}
            </p>
            <ul className="text-muted-foreground space-y-2">
              <li><strong>{__t("Email:")}</strong> privacy@bruno.app</li>
              <li><strong>{__t("Formulario:")}</strong> <a href="/contact" className="text-primary hover:underline">{__t("Página de Contacto")}</a></li>
            </ul>
          </section>

          {/* GDPR/CCPA Notice */}
          <section className="p-6 bg-primary/5 rounded-2xl border border-primary/20">
            <h3 className="font-bold mb-2 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-primary" />
              {__t("Cumplimiento Legal")}
            </h3>
            <p className="text-sm text-muted-foreground">
              {__t("Esta política cumple con el Reglamento General de Protección de Datos (GDPR), la Ley de Privacidad del Consumidor de California (CCPA), y otras leyes de protección de datos aplicables a nivel mundial.")}
            </p>
          </section>
          <OvcAttribution variant="legal" className="pt-8 pb-6" />
        </div>
      </div>
    </div>
  );
};

export default PrivacyPolicyPage;
