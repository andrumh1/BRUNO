/* B-ook · compra (referencia BRUNO): resumen del pedido, método de pago y «Pagar».
   Gratis → se agrega a la Biblioteca. Paga → el cobro aún no está conectado (en la app de Android/iOS los
   productos digitales deben ir por la facturación de la tienda): se informa con claridad, sin cobrar. */
import React, { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronRight, Lock, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { BookShell, KIND_LABEL, RoundBtn, StateCard, TopBar, bookApi, price } from "@/components/book/BookUI";

export default function BookCheckoutPage() {
  const { pubId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { token } = useAuth();
  const [pub, setPub] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [params] = useSearchParams();
  const status = params.get("status"); // processing | success | canceled | failed (regreso del pago seguro)
  useEffect(() => { if (!token) navigate("/login"); else bookApi.pub(token, pubId).then((r) => setPub(r.pub)).catch(() => setPub({ error: true })); }, [pubId, token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!pub) return <BookShell><div className="py-40 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div></BookShell>;
  const toPub = () => (location.key !== "default" ? navigate(-1) : navigate(`/book/p/${pub.id}`, { replace: true }));
  if (status === "processing") return <BookShell><TopBar title={__t("Pago")} /><StateCard title={__t("Confirmando tu pago")} text={__t("Podrás leer apenas se confirme el pago.")} actions={<button type="button" className="bk-btn bk-btn--ghost w-full" onClick={() => window.location.reload()}>{__t("Revisar estado del pago")}</button>} /></BookShell>;
  if (status === "success") return <BookShell><TopBar title={__t("Compra completa")} /><StateCard title={__t("Agregado a tu Biblioteca")} text={`${pub.title} ${__t("ya está lista para leer en tus dispositivos.")}`} actions={<><button type="button" className="bk-btn w-full" onClick={toPub}>{__t("Leer ahora")}</button><button type="button" className="bk-btn bk-btn--ghost w-full" onClick={() => navigate("/book?tab=library")}>{__t("Abrir Biblioteca")}</button></>} /></BookShell>;
  if (status === "canceled") return <BookShell><TopBar title={__t("Pago")} /><StateCard tone="warn" title={__t("Pago cancelado")} text={__t("Vuelve a la publicación cuando quieras comprarla.")} actions={<button type="button" className="bk-btn w-full" onClick={toPub}>{__t("Volver a la publicación")}</button>} /></BookShell>;
  if (status === "failed") return <BookShell><TopBar title={__t("Pago")} /><StateCard tone="warn" title={__t("El pago falló")} text={__t("No se confirmó tu compra. Inténtalo de nuevo o elige otro método.")} actions={<><button type="button" className="bk-btn w-full" onClick={() => navigate(`/book/checkout/${pub.id}`, { replace: true })}>{__t("Intentar de nuevo")}</button><button type="button" className="bk-btn bk-btn--ghost w-full" onClick={toPub}>{__t("Volver a la publicación")}</button></>} /></BookShell>;
  if (pending) return <BookShell><TopBar title={__t("Pago")} /><StateCard tone="warn" title={__t("Pagos en activación")} text={__t("Los pagos de B-ook se están activando. No se hizo ningún cobro; te avisaremos cuando puedas comprar esta obra.")} actions={<button type="button" className="bk-btn w-full" onClick={toPub} data-testid="book-pay-pending">{__t("Volver a la publicación")}</button>} /></BookShell>;
  const total = Number(pub.price_usd || 0);
  const pay = async () => {
    setBusy(true);
    try { const r = await bookApi.checkout(token, pub.id); brunoToast.success(r.status === "owned" ? __t("Ya está en tu biblioteca") : __t("Agregado a tu biblioteca")); navigate(`/book/p/${pub.id}`, { replace: true }); }
    catch (e) { if (e?.response?.status === 402) setPending(true); else brunoToast.error(e?.response?.data?.detail || __t("No se pudo completar")); }
    finally { setBusy(false); }
  };
  return (
    <BookShell>
      <TopBar title={__t("Pago")} right={<RoundBtn label={__t("Pago seguro")}><Lock className="w-4 h-4" /></RoundBtn>} />
      <div className="px-4 space-y-5" data-testid="book-checkout">
        <div className="flex items-center gap-3 border-b border-[var(--bk-line)] pb-4">
          <span className="bk-thumb !w-12">{pub.cover_url && <img src={pub.cover_url} alt="" />}</span>
          <span><b className="block text-[15px]">{pub.title}</b><small className="text-[12px] text-[var(--bk-ink2)]">{pub.author_name} · {__t(KIND_LABEL[pub.kind])} {__t("digital")}</small></span>
        </div>
        <h2 className="bk-h1 !text-[30px]">{__t("Resumen del pedido")}</h2>
        <div className="space-y-3 text-[14px]">
          <div className="flex justify-between border-b border-[var(--bk-line)] pb-3"><b>{__t("Publicación")}</b><span>{price(pub)}</span></div>
          <div className="flex justify-between border-b border-[var(--bk-line)] pb-3"><b>{__t("Impuestos")}</b><span>$0.00</span></div>
          <div className="flex justify-between items-baseline"><b>{__t("Total")} · USD</b><span className="text-[24px] font-bold">${total.toFixed(2)}</span></div>
        </div>
        <button type="button" className="w-full flex items-center justify-between border-y border-[var(--bk-line)] py-3 text-left">
          <span><b className="block text-[14px]">{__t("Método de pago")}</b><small className="text-[12px] text-[var(--bk-ink2)]">{__t("Lo eliges en el pago seguro")}</small></span>
          <RoundBtn label={__t("Elegir")}><ChevronRight className="w-4 h-4" /></RoundBtn>
        </button>
        <p className="text-[11.5px] text-[var(--bk-ink2)]">{__t("Al continuar aceptas los")} <button type="button" className="underline" onClick={() => navigate("/book/terms")}>{__t("Términos y Condiciones de BRUNO")}</button>.</p>
      </div>
      <div className="fixed inset-x-0 px-4 z-20 max-w-[560px] mx-auto" style={{ bottom: "calc(var(--content-bottom, 84px) + 12px)" }}>
        <button type="button" className="bk-btn w-full" onClick={pay} disabled={busy} data-testid="book-pay">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Lock className="w-4 h-4" />{total ? `${__t("Pagar")} $${total.toFixed(2)}` : __t("Agregar gratis")}</>}</button>
      </div>
    </BookShell>
  );
}
