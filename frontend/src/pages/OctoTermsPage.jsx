/* Términos y Condiciones de Octo (/octo/terminos). Texto operativo de las reglas vigentes, leídas del servidor.
 * BORRADOR EN PREVIEW: pendiente de revisión legal del dueño (no está aprobado). */
import React, { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, FileText, AlertTriangle, Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t as __t, getLanguage } from "@/contexts/LanguageContext";
import { useOctoPublicRules } from "@/pages/OctoCoinsPage";

const usd = (minor) => `US$${(Number(minor || 0) / 100).toLocaleString(getLanguage() === "es" ? "es-CO" : "en-US", { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const n = (v) => Number(v || 0).toLocaleString(getLanguage() === "es" ? "es-CO" : "en-US");

const Clause = ({ num, title, children, testid }) => (
  <section className="space-y-2" data-testid={testid}>
    <h2 className="text-base md:text-lg font-bold">{num}. {title}</h2>
    <div className="text-sm leading-relaxed text-foreground/85 space-y-2">{children}</div>
  </section>
);

export default function OctoTermsPage() {
  const navigate = useNavigate();
  const es = getLanguage() === "es";
  const r = useOctoPublicRules();
  const T = (a, b) => (es ? a : b);
  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); }, []);
  useEffect(() => { const prev = document.title; document.title = T("Términos de Octo · BRUNO", "Octo Terms · BRUNO"); return () => { document.title = prev; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="min-h-screen bg-background pb-24" data-testid="octo-terms-page">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/octocoins"))} aria-label={__t("Volver")} data-testid="octo-terms-back-btn"><ArrowLeft className="w-5 h-5" /></Button>
          <FileText className="w-5 h-5 text-primary" />
          <h1 className="text-lg font-bold leading-tight" data-testid="octo-terms-title">{T("Términos y Condiciones de Octo", "Octo Terms & Conditions")}</h1>
          <Link to="/octocoins" className="ml-auto text-xs font-semibold text-primary inline-flex items-center gap-1 hover:underline" data-testid="octo-terms-info-link"><Coins className="w-3.5 h-3.5" />Octocoins</Link>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 pt-6 space-y-7">
        <div className="rounded-2xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-100 px-4 py-3 text-xs flex items-start gap-2" data-testid="octo-terms-draft-notice">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{T("Borrador operativo en Preview, pendiente de revisión legal por el titular de BRUNO (Octopus Vision Company). No constituye versión aprobada.", "Operational draft in Preview, pending legal review by BRUNO's owner (Octopus Vision Company). Not an approved version.")}</p>
        </div>
        <p className="text-xs text-muted-foreground">{T("Última actualización: 6 de diciembre de 2026 · Estos términos complementan los Términos y Condiciones generales de BRUNO.", "Last updated: December 6, 2026 · These terms complement BRUNO's general Terms & Conditions.")} <Link to="/terms" className="text-primary hover:underline" data-testid="octo-terms-general-link">{T("Ver términos generales", "See general terms")}</Link></p>

        <Clause num={1} title={T("Naturaleza de cada moneda", "Nature of each coin")} testid="octo-terms-nature">
          <p><b>Octo Oro.</b> {T(`Unidad de valor con respaldo en dinero real a razón de ${n(r.a_per_usd)} Oro = ${usd(100)}. Existe Oro comprado (adquirido con tarjeta) y Oro ganado (recibido por regalos, ventas u otras fuentes habilitadas). Solo el Oro ganado es retirable.`, `Unit of value backed by real money at ${n(r.a_per_usd)} Gold = ${usd(100)}. There is purchased Gold (bought by card) and earned Gold (received from gifts, sales or other enabled sources). Only earned Gold is withdrawable.`)}</p>
          <p><b>Octo Plata.</b> {T("Unidad de reconocimiento por interacción. No es dinero, no tiene valor monetario, no se compra ni se convierte en dinero en ningún caso.", "Unit of recognition for interaction. It is not money, has no monetary value, cannot be bought and never converts to money.")}</p>
          <p><b>Octo Bronce.</b> {T("Unidad de medida de alcance (vistas). NUNCA es convertible a dinero ni a Oro, no se compra y solo puede regalarse o transferirse.", "Unit measuring reach (views). It is NEVER convertible to money or Gold, cannot be bought and can only be gifted or transferred.")}</p>
        </Clause>

        <Clause num={2} title={T("Conversión según el origen del Oro", "Conversion by Gold origin")} testid="octo-terms-conversion">
          <p>{T("Cada unidad de Oro conserva su origen (comprado o ganado) en el libro mayor. El Oro comprado solo puede gastarse dentro de BRUNO; el Oro ganado puede gastarse o retirarse. Al gastar se consume primero el Oro comprado y después el ganado. Ninguna regla permite convertir Plata o Bronce en Oro ni en dinero.", "Every Gold unit keeps its origin (purchased or earned) in the ledger. Purchased Gold can only be spent inside BRUNO; earned Gold can be spent or withdrawn. When spending, purchased Gold is consumed first, then earned Gold. No rule allows converting Silver or Bronze into Gold or money.")}</p>
        </Clause>

        <Clause num={3} title={T("Compra de Oro", "Buying Gold")} testid="octo-terms-purchase">
          <p>{T(`El Oro se compra en paquetes con tarjeta a través de Stripe. Al comprar aceptas estos Términos de Octo. Una compra acredita Oro comprado no retirable. Los impuestos y comisiones del procesador se informan en el pago.`, `Gold is bought in packs by card through Stripe. By purchasing you accept these Octo Terms. A purchase credits non-withdrawable purchased Gold. Processor taxes and fees are shown at checkout.`)}</p>
        </Clause>

        <Clause num={4} title={T("Regalos: comisión 70/30", "Gifts: 70/30 fee")} testid="octo-terms-gifts">
          <p>{T(`Por cada regalo enviado a un creador en lives o videos, el creador recibe el ${r.creator_pct} % en la misma moneda con la que se pagó el regalo y BRUNO retiene el ${r.fee_pct} % como comisión de plataforma. El precio y la comisión aplicables quedan registrados en cada regalo en el momento del envío y no cambian retroactivamente.`, `For every gift sent to a creator in lives or videos, the creator receives ${r.creator_pct}% in the same coin the gift was paid with and BRUNO keeps ${r.fee_pct}% as platform fee. The applicable price and fee are recorded on each gift at sending time and never change retroactively.`)}</p>
        </Clause>

        <Clause num={5} title={T("Transferencias entre usuarios", "Transfers between users")} testid="octo-terms-transfers">
          <p>{T(`Las transferencias entre @usuarios son privadas, conservan la moneda y no tienen comisión (${r.transfer_fee_pct} %). Mínimos: ${n(r.transfer_min.A)} Oro, ${n(r.transfer_min.B)} Plata, ${n(r.transfer_min.C)} Bronce. Topes diarios por seguridad: ${n(r.transfer_daily_caps.A)} Oro, ${n(r.transfer_daily_caps.B)} Plata, ${n(r.transfer_daily_caps.C)} Bronce. BRUNO puede retener para revisión transferencias con patrones anómalos (ráfagas o montos fuera de patrón). El Oro transferido conserva su origen: lo comprado sigue sin ser retirable en manos del receptor.`, `Transfers between @users are private, keep the coin and have no fee (${r.transfer_fee_pct}%). Minimums: ${n(r.transfer_min.A)} Gold, ${n(r.transfer_min.B)} Silver, ${n(r.transfer_min.C)} Bronze. Daily safety caps: ${n(r.transfer_daily_caps.A)} Gold, ${n(r.transfer_daily_caps.B)} Silver, ${n(r.transfer_daily_caps.C)} Bronze. BRUNO may hold for review transfers with anomalous patterns (bursts or out-of-pattern amounts). Transferred Gold keeps its origin: purchased Gold remains non-withdrawable in the recipient's hands.`)}</p>
        </Clause>

        <Clause num={6} title={T("Retiros", "Withdrawals")} testid="octo-terms-withdrawals">
          <p>{T(`Solo el Oro ganado es retirable, a través de una cuenta de cobros Stripe Connect verificada a nombre del usuario. Retiro mínimo: ${usd(r.min_withdrawal_minor)}. Comisión fija de retiro: ${usd(r.withdrawal_fee_minor)}, a cargo de quien retira. Los plazos dependen del procesador y del banco. BRUNO puede suspender retiros mientras investiga actividad sospechosa.`, `Only earned Gold is withdrawable, through a verified Stripe Connect payout account in the user's name. Minimum withdrawal: ${usd(r.min_withdrawal_minor)}. Fixed withdrawal fee: ${usd(r.withdrawal_fee_minor)}, paid by the withdrawer. Timing depends on the processor and the bank. BRUNO may suspend withdrawals while investigating suspicious activity.`)}</p>
        </Clause>

        <Clause num={7} title={T("Uso dentro de BRUNO", "Use inside BRUNO")} testid="octo-terms-spend">
          <p>{T(`El Oro se usa en plantillas premium (${n(r.premium_template_minor)} Oro), activaciones de tipos de tarjeta (${n(r.activation_minor)} Oro), regalos y compras en el B-Mall. Los precios vigentes se muestran siempre antes de confirmar. Las compras digitales consumidas no son reembolsables salvo obligación legal.`, `Gold is used for premium templates (${n(r.premium_template_minor)} Gold), card-type activations (${n(r.activation_minor)} Gold), gifts and B-Mall purchases. Current prices are always shown before confirming. Consumed digital purchases are non-refundable except where required by law.`)}</p>
        </Clause>

        <Clause num={8} title={T("Registro contable y seguridad", "Ledger and security")} testid="octo-terms-ledger">
          <p>{T("Los saldos solo se modifican en los servidores de BRUNO. Cada operación es una transacción atómica registrada en un libro mayor de solo anexar; los asientos no se editan ni se borran y las correcciones se realizan mediante contra-asientos. Toda operación lleva una clave de idempotencia: repetir el mismo envío no mueve fondos dos veces. Los ajustes manuales de administración quedan registrados con responsable, fecha y motivo. El libro mayor de BRUNO es la fuente de verdad ante cualquier discrepancia.", "Balances are only modified on BRUNO's servers. Every operation is an atomic transaction recorded in an append-only ledger; entries are never edited or deleted and corrections are made through counter-entries. Every operation carries an idempotency key: repeating the same request never moves funds twice. Manual administrative adjustments are recorded with the responsible person, date and reason. BRUNO's ledger is the source of truth in any discrepancy.")}</p>
        </Clause>

        <Clause num={9} title={T("Uso prohibido", "Prohibited use")} testid="octo-terms-prohibited">
          <ul className="list-disc pl-5 space-y-1">
            <li>{T("Comprar, vender o intercambiar Octo fuera de BRUNO, o presentarlo como inversión o criptomoneda.", "Buying, selling or exchanging Octo outside BRUNO, or presenting it as an investment or cryptocurrency.")}</li>
            <li>{T("Generar interacción o vistas artificiales (bots, granjas, cuentas múltiples) para obtener Plata, Bronce o regalos.", "Generating artificial interaction or views (bots, farms, multiple accounts) to obtain Silver, Bronze or gifts.")}</li>
            <li>{T("Usar Octo para lavado de dinero, fraude con tarjetas, contracargos abusivos o evasión de los topes.", "Using Octo for money laundering, card fraud, abusive chargebacks or cap evasion.")}</li>
            <li>{T("Manipular, interceptar o intentar alterar saldos, el libro mayor o las claves de idempotencia.", "Manipulating, intercepting or attempting to alter balances, the ledger or idempotency keys.")}</li>
          </ul>
        </Clause>

        <Clause num={10} title={T("Suspensión por fraude y reversiones", "Fraud suspension and reversals")} testid="octo-terms-fraud">
          <p>{T("Ante indicios de fraude, BRUNO puede suspender temporal o definitivamente la billetera, retener retiros y transferencias, revertir mediante contra-asientos los movimientos originados en pagos disputados o actividad artificial, y cerrar la cuenta. Las reversiones por contracargo pueden dejar el saldo en negativo hasta su regularización. El usuario puede solicitar revisión a través del soporte de BRUNO.", "Upon signs of fraud, BRUNO may temporarily or permanently suspend the wallet, hold withdrawals and transfers, reverse through counter-entries movements originating from disputed payments or artificial activity, and close the account. Chargeback reversals may leave the balance negative until regularized. The user may request a review through BRUNO support.")}</p>
        </Clause>

        <Clause num={11} title={T("Cambios en las reglas", "Changes to the rules")} testid="octo-terms-changes">
          <p>{T("Los parámetros (precios, porcentajes, mínimos y topes) pueden actualizarse; los valores vigentes se muestran en /octocoins y en la billetera antes de cada operación. Los cambios no afectan movimientos ya registrados.", "Parameters (prices, percentages, minimums and caps) may be updated; current values are shown at /octocoins and in the wallet before each operation. Changes do not affect already recorded movements.")}</p>
        </Clause>

        <div className="rounded-3xl border p-5 flex flex-col sm:flex-row gap-3 sm:items-center" data-testid="octo-terms-footer">
          <p className="text-sm text-muted-foreground flex-1">{T("¿Dudas? Escríbenos desde Ayuda o Contacto. BRUNO pertenece a Octopus Vision Company.", "Questions? Reach us through Help or Contact. BRUNO belongs to Octopus Vision Company.")}</p>
          <Button asChild variant="outline" className="rounded-full"><Link to="/octocoins" data-testid="octo-terms-back-info">Octocoins</Link></Button>
          <Button asChild className="rounded-full"><Link to="/octo" data-testid="octo-terms-wallet-link">{T("Mi billetera", "My wallet")}</Link></Button>
        </div>
      </div>
    </div>
  );
}
