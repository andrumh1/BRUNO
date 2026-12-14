/* Página pública informativa de Octocoins (/octocoins): reglas REALES y vigentes, leídas de la configuración del servidor
 * (precios/porcentajes nunca fijos en el texto). Sin sesión. Enlaza a /octo/terminos. */
import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Coins, Medal, Eye, Gift, ArrowLeftRight, Landmark, ShieldCheck, Store, Sparkles, FileText, Wallet, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t as __t, getLanguage } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const usd = (minor) => `US$${(Number(minor || 0) / 100).toLocaleString(getLanguage() === "es" ? "es-CO" : "en-US", { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const n = (v) => Number(v || 0).toLocaleString(getLanguage() === "es" ? "es-CO" : "en-US");

export const OCTO_PUBLIC_RULES_FALLBACK = { a_per_usd: 100, creator_pct: 70, fee_pct: 30, min_withdrawal_minor: 1000, withdrawal_fee_minor: 300, premium_template_minor: 300, activation_minor: 500, transfer_fee_pct: 0, transfer_min: { A: 100, B: 1, C: 1 }, transfer_daily_caps: { A: 50000, B: 5000, C: 5000 } };

export function useOctoPublicRules() {
  const [rules, setRules] = useState(OCTO_PUBLIC_RULES_FALLBACK);
  useEffect(() => {
    axios.get(`${API}/octo/public-rules`).then((r) => setRules({ ...OCTO_PUBLIC_RULES_FALLBACK, ...(r.data || {}) })).catch(() => {});
  }, []);
  return rules;
}

const Section = ({ icon: Icon, title, children, testid, tone = "" }) => (
  <section className={`rounded-3xl border border-border/60 bg-card/70 p-5 sm:p-6 space-y-3 ${tone}`} data-testid={testid}>
    <h2 className="text-base md:text-lg font-bold flex items-center gap-2"><Icon className="w-5 h-5 text-primary" />{title}</h2>
    <div className="text-sm text-muted-foreground leading-relaxed space-y-2">{children}</div>
  </section>
);

const CoinCard = ({ color, name, tag, lines, testid }) => (
  <div className="rounded-3xl border p-5 space-y-2 bg-background/70" style={{ borderColor: `${color}55` }} data-testid={testid}>
    <div className="flex items-center gap-2"><span className="w-9 h-9 rounded-full grid place-items-center text-white shadow" style={{ background: color }}><Coins className="w-4 h-4" /></span><div><p className="font-bold leading-tight">{name}</p><p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{tag}</p></div></div>
    <ul className="text-sm text-muted-foreground space-y-1 list-disc pl-5">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
  </div>
);

export default function OctoCoinsPage() {
  const navigate = useNavigate();
  const es = getLanguage() === "es";
  const r = useOctoPublicRules();
  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); }, []);
  useEffect(() => { const prev = document.title; document.title = "Octocoins · BRUNO"; return () => { document.title = prev; }; }, []);
  const T = (a, b) => (es ? a : b);
  return (
    <div className="min-h-screen bg-background pb-24" data-testid="octocoins-page">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))} aria-label={__t("Volver")} data-testid="octocoins-back-btn"><ArrowLeft className="w-5 h-5" /></Button>
          <Coins className="w-5 h-5 text-primary" />
          <h1 className="text-lg font-bold leading-tight" data-testid="octocoins-title">{T("Dudas sobre Octo", "Octo FAQ")} <span className="text-muted-foreground font-normal text-sm">· {T("cómo funciona", "how it works")}</span></h1>
          <Link to="/octo/terminos" className="ml-auto text-xs font-semibold text-primary inline-flex items-center gap-1 hover:underline" data-testid="octocoins-terms-link-top"><FileText className="w-3.5 h-3.5" />{T("Términos de Octo", "Octo Terms")}</Link>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 pt-8 space-y-6">
        <header className="space-y-3" data-testid="octocoins-hero">
          <p className="text-[11px] uppercase tracking-[0.2em] text-primary font-bold">{T("Dudas e inquietudes", "Questions & answers")} · Octo · Oro · Plata · Bronce</p>
          <h2 className="text-4xl sm:text-5xl font-black leading-[1.05] tracking-tight">{T("Qué es Octo y cómo funciona", "What Octo is and how it works")}</h2>
          <p className="text-base text-muted-foreground max-w-2xl">{T(
            "Octo es el sistema de monedas de BRUNO. Tiene tres monedas con naturaleza distinta: Oro es dinero real, Plata premia la interacción y Bronce cuenta las vistas. Los saldos viven únicamente en los servidores de BRUNO y cada movimiento queda en un libro mayor que no se edita ni se borra.",
            "Octo is BRUNO's coin system. It has three coins of different nature: Gold is real money, Silver rewards interaction and Bronze counts views. Balances live only on BRUNO's servers and every movement is written to a ledger that is never edited or deleted.")}</p>
        </header>

        <div className="grid sm:grid-cols-3 gap-3" data-testid="octocoins-coins">
          <CoinCard color="#D4A017" name="Octo Oro" tag={T("Dinero real", "Real money")} testid="octocoins-coin-gold" lines={[
            T(`${n(r.a_per_usd)} Oro = ${usd(100)}. Se compra con tarjeta o se gana con regalos y ventas.`, `${n(r.a_per_usd)} Gold = ${usd(100)}. Bought by card or earned through gifts and sales.`),
            T(`Lo ganado es retirable a tu banco vía Stripe Connect: mínimo ${usd(r.min_withdrawal_minor)}, comisión de retiro ${usd(r.withdrawal_fee_minor)}.`, `Earned Gold can be withdrawn to your bank via Stripe Connect: minimum ${usd(r.min_withdrawal_minor)}, withdrawal fee ${usd(r.withdrawal_fee_minor)}.`),
            T("Lo comprado se gasta dentro de BRUNO (regalos, plantillas, activaciones, B-Mall); no se retira.", "Purchased Gold is spent inside BRUNO (gifts, templates, activations, B-Mall); it is not withdrawable."),
          ]} />
          <CoinCard color="#A8A9AD" name="Octo Plata" tag={T("Interacción", "Interaction")} testid="octocoins-coin-silver" lines={[
            T("Se gana interactuando: publicar, recibir likes, comentarios, guardados, rachas, ranking semanal.", "Earned by interacting: posting, receiving likes, comments, saves, streaks, weekly ranking."),
            T("No es dinero ni se convierte en dinero. Se usa en regalos, descuentos y transferencias entre @usuarios.", "Not money and never converts to money. Used for gifts, discounts and transfers between @users."),
          ]} />
          <CoinCard color="#B5651D" name="Octo Bronce" tag={T("Vistas", "Views")} testid="octocoins-coin-bronze" lines={[
            T("Se acredita por vistas válidas de tus videos y por ver contenido.", "Credited for valid views of your videos and for watching content."),
            T("NUNCA convertible a dinero: mide alcance y se puede regalar o transferir, nada más.", "NEVER convertible to money: it measures reach and can be gifted or transferred, nothing else."),
          ]} />
        </div>

        <Section icon={Gift} title={T("Cómo se gana", "How you earn")} testid="octocoins-earn">
          <p><b>{T("Regalos", "Gifts")}:</b> {T(`cuando alguien te envía un regalo en un live o video, recibes el ${r.creator_pct} % en la MISMA moneda con la que te lo pagaron (Oro, Plata o Bronce); BRUNO retiene el ${r.fee_pct} %. Cada regalo guarda el precio y la comisión del momento.`, `when someone sends you a gift in a live or video you receive ${r.creator_pct}% in the SAME coin it was paid with (Gold, Silver or Bronze); BRUNO keeps ${r.fee_pct}%. Each gift stores the price and fee of that moment.`)}</p>
          <p><b>{T("Contenido", "Content")}:</b> {T("publicar videos, series y lives te da Plata por interacción recibida y Bronce por vistas válidas.", "publishing videos, series and lives earns Silver for the interaction you receive and Bronze for valid views.")}</p>
          <p><b>{T("Actividad", "Activity")}:</b> {T("racha diaria, referidos, compras y ventas completadas en el B-Mall y el ranking semanal suman Plata.", "daily streak, referrals, completed B-Mall purchases and sales, and the weekly ranking add Silver.")}</p>
          <p><b>{T("Ventas", "Sales")}:</b> {T("lo que vendes en el B-Mall entra como Oro ganado (retirable).", "what you sell in the B-Mall comes in as earned Gold (withdrawable).")}</p>
        </Section>

        <Section icon={ArrowLeftRight} title={T("Transferencias entre @usuarios", "Transfers between @users")} testid="octocoins-transfers">
          <p>{T(`Puedes enviar Oro, Plata o Bronce a cualquier @usuario exacto. Son privadas y sin comisión (${r.transfer_fee_pct} %): quien recibe obtiene la misma cantidad y la misma moneda.`, `You can send Gold, Silver or Bronze to any exact @user. Transfers are private and fee-free (${r.transfer_fee_pct}%): the recipient gets the same amount in the same coin.`)}</p>
          <p>{T(`Mínimos: ${n(r.transfer_min.A)} Oro · ${n(r.transfer_min.B)} Plata · ${n(r.transfer_min.C)} Bronce. Topes diarios por seguridad: ${n(r.transfer_daily_caps.A)} Oro (${usd(r.transfer_daily_caps.A)}) · ${n(r.transfer_daily_caps.B)} Plata · ${n(r.transfer_daily_caps.C)} Bronce.`, `Minimums: ${n(r.transfer_min.A)} Gold · ${n(r.transfer_min.B)} Silver · ${n(r.transfer_min.C)} Bronze. Daily safety caps: ${n(r.transfer_daily_caps.A)} Gold (${usd(r.transfer_daily_caps.A)}) · ${n(r.transfer_daily_caps.B)} Silver · ${n(r.transfer_daily_caps.C)} Bronze.`)}</p>
        </Section>

        <Section icon={Store} title={T("Dónde se usa", "Where you spend it")} testid="octocoins-spend">
          <ul className="list-disc pl-5 space-y-1">
            <li>{T(`Plantillas premium de B-Card: ${n(r.premium_template_minor)} Oro (${usd(r.premium_template_minor)}).`, `Premium B-Card templates: ${n(r.premium_template_minor)} Gold (${usd(r.premium_template_minor)}).`)}</li>
            <li>{T(`Activación de tipos de tarjeta: ${n(r.activation_minor)} Oro (${usd(r.activation_minor)}).`, `Card-type activations: ${n(r.activation_minor)} Gold (${usd(r.activation_minor)}).`)}</li>
            <li>{T("Regalos en lives y videos (en Oro, Plata o Bronce según lo que acepte el creador).", "Gifts in lives and videos (Gold, Silver or Bronze, as the creator accepts).")}</li>
            <li>{T("B-Mall: pagos en Oro y descuentos con Plata en tiendas que lo permiten.", "B-Mall: payments in Gold and Silver discounts in stores that allow it.")}</li>
          </ul>
        </Section>

        <Section icon={Landmark} title={T("Retiros (solo Oro ganado)", "Withdrawals (earned Gold only)")} testid="octocoins-withdraw">
          <p>{T(`Conecta tu cuenta de cobros (Stripe Connect) y retira el Oro ganado a tu banco. Mínimo ${usd(r.min_withdrawal_minor)}; comisión fija de retiro ${usd(r.withdrawal_fee_minor)} que paga quien retira. El Oro comprado y la Plata/Bronce nunca se retiran.`, `Connect your payout account (Stripe Connect) and withdraw earned Gold to your bank. Minimum ${usd(r.min_withdrawal_minor)}; fixed withdrawal fee ${usd(r.withdrawal_fee_minor)} paid by the withdrawer. Purchased Gold and Silver/Bronze are never withdrawable.`)}</p>
        </Section>

        <Section icon={ShieldCheck} title={T("Seguridad de tus saldos", "Your balances' safety")} testid="octocoins-security">
          <p>{T("Los saldos solo cambian en el servidor. Cada movimiento es una transacción atómica con su asiento en un libro mayor de solo anexar: nada se edita ni se borra; las correcciones se hacen con contra-asientos. Toda operación lleva clave de idempotencia (repetir un envío no mueve fondos dos veces) y los movimientos anómalos se bloquean para revisión.", "Balances only change on the server. Every movement is an atomic transaction with an entry in an append-only ledger: nothing is edited or deleted; corrections are counter-entries. Every operation carries an idempotency key (repeating a request never moves funds twice) and anomalous movements are blocked for review.")}</p>
        </Section>

        <div className="rounded-3xl border border-primary/30 bg-primary/5 p-5 flex flex-col sm:flex-row sm:items-center gap-3" data-testid="octocoins-cta">
          <div className="flex-1"><p className="font-bold">{T("Reglas completas", "Full rules")}</p><p className="text-sm text-muted-foreground">{T("El texto operativo de estas reglas está en los Términos de Octo.", "The operative text of these rules is in the Octo Terms.")}</p></div>
          <Button asChild className="rounded-full"><Link to="/octo/terminos" data-testid="octocoins-terms-link"><FileText className="w-4 h-4 mr-2" />{T("Términos de Octo", "Octo Terms")}</Link></Button>
          <Button asChild variant="outline" className="rounded-full"><Link to="/octo" data-testid="octocoins-wallet-link"><Wallet className="w-4 h-4 mr-2" />{T("Mi billetera", "My wallet")}</Link></Button>
        </div>
        <p className="text-[11px] text-muted-foreground flex items-center gap-1.5"><Sparkles className="w-3 h-3" />{T("Valores leídos de la configuración vigente de BRUNO.", "Values read from BRUNO's current configuration.")} <Medal className="w-3 h-3" /> <Eye className="w-3 h-3" /> <CreditCard className="w-3 h-3" /></p>
      </div>
    </div>
  );
}
