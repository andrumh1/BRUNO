/* /servicios/pago — retorno del pago de un plan $30 (Stripe Payment Link / Checkout · Wompi). Solo con pago confirmado se abre el formulario. */
import React, { useEffect, useRef, useState } from "react";
import { t as __t } from "@/contexts/LanguageContext";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Clock, XCircle, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { API, t, glass, errText } from "./serviceApi";

const PLAN_NAME = { A: ["B-Card BRUNO $30", "BRUNO B-Card $30"], B: ["Tienda B-MALL $30", "B-MALL Store $30"], D: ["B-Mall 3D $50", "B-Mall 3D $50"], C: ["BRUNO Total $80", "BRUNO Total $80"] };
const LANDING = { A: "/servicios/tarjeta-bruno/", B: "/servicios/tienda-mall/", D: "/servicios/tienda-mall-3d/", C: "/servicios/bruno-total/" };

export default function PlanPaymentReturnPage() {
  const navigate = useNavigate();
  const q = new URLSearchParams(window.location.search);
  const plan = q.get("plan") || "A";
  const sessionId = q.get("session_id");
  const orderId = q.get("order");
  const wompiTx = q.get("id");
  const [res, setRes] = useState(null);
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0);
  const timer = useRef(null);

  useEffect(() => {
    let alive = true;
    const tick = async (n) => {
      try {
        const r = sessionId ? await axios.post(`${API}/plans/claim`, { session_id: sessionId }) : await axios.get(`${API}/plans/orders/${orderId}/status`, { params: wompiTx ? { id: wompiTx } : {} });
        if (!alive) return;
        setRes(r.data);
        if (r.data.paid || n >= 8) return;
      } catch (e) {
        if (!alive) return;
        if (e.response?.status === 400 || e.response?.status === 404) { setError(errText(e, t("No pudimos verificar este pago.", "We could not verify this payment."))); return; }
        if (n >= 8) { setError(errText(e, t("No pudimos verificar este pago.", "We could not verify this payment."))); return; }
      }
      timer.current = setTimeout(() => { setTries(n + 1); tick(n + 1); }, 3000);
    };
    if (sessionId || orderId) tick(0); else setError(t("Falta la referencia del pago.", "Payment reference missing."));
    return () => { alive = false; clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, orderId]);

  const paid = !!res?.paid;
  const name = t(...(PLAN_NAME[res?.plan || plan] || PLAN_NAME.A));
  const landing = LANDING[res?.plan || plan] || LANDING.A;
  return (
    <div className="min-h-screen bg-[linear-gradient(160deg,#fff7f1,#ffffff_45%,#fff1e6)] px-4 py-10" data-testid="plan-payment-return">
      <div className={`${glass} max-w-lg mx-auto p-8 text-center`}>
        {paid ? <CheckCircle2 className="w-14 h-14 mx-auto text-emerald-500 mb-3" /> : error ? <XCircle className="w-14 h-14 mx-auto text-red-400 mb-3" /> : <Clock className="w-14 h-14 mx-auto text-amber-500 mb-3 animate-pulse" />}
        <p className="text-xs uppercase tracking-wide text-gray-500 mb-1" data-testid="plan-return-plan">{name}</p>
        <h1 className="text-2xl font-semibold text-gray-900 mb-2" data-testid="plan-return-title">
          {paid ? t("Pago confirmado", "Payment confirmed") : error ? t("No pudimos confirmar el pago", "We could not confirm the payment") : t("Estamos verificando tu pago", "We are verifying your payment")}
        </h1>
        <p className="text-sm text-gray-600 mb-5" data-testid="plan-return-text">
          {paid ? t("Gracias. Tu orden quedó registrada como PAGADA. El siguiente paso es completar el formulario con la información para crear tu " + (res.plan === "B" ? "tienda." : res.plan === "D" ? "tienda y su versión 3D." : res.plan === "C" ? "perfil, tus B-Cards, tu tienda y tus imprimibles." : __t("tarjeta.")), "Thank you. Your order is registered as PAID. Next, complete the form with the information to create your " + (res.plan === "B" ? "store." : res.plan === "D" ? "store and its 3D version." : res.plan === "C" ? "profile, B-Cards, store and printables." : "card."))
            : error ? error
            : t("Esperamos la confirmación del proveedor. El formulario se abre solo cuando el pago esté confirmado.", "Waiting for the provider's confirmation. The form opens only once the payment is confirmed.")}
        </p>
        {paid && res.form_url && (
          <Button className="rounded-full h-12 px-6" onClick={() => navigate(res.form_url)} data-testid="plan-return-open-form"><FileText className="w-4 h-4 mr-2" />{t("Abrir mi formulario", "Open my form")}</Button>
        )}
        {paid && !res.form_url && <p className="text-xs text-gray-600" data-testid="plan-return-emailed">{t("Te enviamos por correo tu enlace personal al formulario.", "We emailed you your personal form link.")}</p>}
        {paid && <p className="text-[11px] text-gray-500 mt-4">{t("Referencia", "Reference")}: <span className="font-mono">{res.order_id}</span> · {t("También te enviamos este enlace por correo.", "We also emailed you this link.")}</p>}
        {!paid && !error && tries >= 8 && <p className="text-xs text-amber-800 mb-4" data-testid="plan-return-slow">{t("Aún sin confirmación. Si pagaste, recibirás el enlace del formulario por correo en cuanto el proveedor confirme.", "No confirmation yet. If you paid, you will receive the form link by email as soon as the provider confirms.")}</p>}
        {!paid && <Button variant="outline" className="rounded-full" onClick={() => window.location.assign(landing)} data-testid="plan-return-back">{t("Volver a la página del plan", "Back to the plan page")}</Button>}
      </div>
    </div>
  );
}
