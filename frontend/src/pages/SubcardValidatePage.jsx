/* /validar — punto de venta: el dueño o un empleado con credencial vigente valida cupones, suma sellos y confirma reservas por código. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ScanLine, Store } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { CodeValidator } from "@/components/cards/builder/SubcardActivitySheet";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function SubcardValidatePage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [cards, setCards] = useState(null);
  useEffect(() => { axios.get(`${API}/subcard-flows/operator/cards`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setCards(r.data.items)).catch(() => setCards([])); }, [token]);
  return (
    <div className="min-h-screen bg-background pb-28" data-testid="validate-page">
      <header className="sticky top-0 z-20 bg-background/85 backdrop-blur-xl border-b border-border/40 px-3 h-14 flex items-center gap-2">
        <button type="button" onClick={() => navigate(-1)} className="w-9 h-9 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Volver")} data-testid="validate-back"><ArrowLeft className="w-5 h-5" /></button>
        <div className="min-w-0"><p className="font-bold leading-tight inline-flex items-center gap-1.5"><ScanLine className="w-4 h-4 text-primary" />{__t("Validador de códigos")}</p><p className="text-xs text-muted-foreground">{__t("Cupones, sellos, reservas y credenciales")}</p></div>
      </header>
      <main className="max-w-lg mx-auto p-4 space-y-4">
        <div className="rounded-2xl border border-border bg-card/60 p-4"><CodeValidator token={token} /></div>
        <section className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">{__t("Puedes validar en")}</p>
          {cards === null ? <p className="text-sm text-muted-foreground">…</p> : cards.length === 0 ? <p className="text-sm text-muted-foreground rounded-2xl border border-dashed border-border p-4" data-testid="validate-no-cards">{__t("No eres dueño ni tienes credencial vigente en ninguna tarjeta de Negocio. Pide al negocio que te emita una credencial de empleado.")}</p>
            : <ul className="space-y-1.5" data-testid="validate-cards">{cards.map((c) => <li key={c.id} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm"><Store className="w-4 h-4 text-primary" /><span className="flex-1 min-w-0 truncate">{c.title}</span><span className="text-[10px] rounded-full bg-muted px-2 py-0.5">{c.role === "owner" ? __t("Dueño") : c.role}</span></li>)}</ul>}
        </section>
      </main>
    </div>
  );
}
