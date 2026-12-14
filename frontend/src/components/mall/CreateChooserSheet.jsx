/* «+» del Mall: pregunta una sola vez qué quieres crear.
   - Sin tienda: «Publicar un producto suelto» (fuera de tienda, suele ser gratuito) o «Crear una tienda».
   - Con tienda: aparece tu tienda y, por cada una, «Agregar producto dentro de la tienda»; además «Producto suelto (fuera de tienda)».
   Los productos sueltos no aparecen dentro de ninguna tienda: en el B-Mall 3D van en los estantes esquineros de cada piso. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Package, Store, Plus, ChevronRight } from "lucide-react";
import { BottomSheet } from "@/components/reels/ReelSheets";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

function Row({ icon, title, sub, onClick, testid, accent }) {
  return (
    <button type="button" onClick={onClick} data-testid={testid}
      className={`w-full flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors hover:bg-foreground/[0.04] active:scale-[.99] ${accent ? "border-primary/50 bg-primary/[0.06]" : "border-foreground/10"}`}>
      <span className={`w-11 h-11 rounded-xl grid place-items-center shrink-0 ${accent ? "bg-primary text-white" : "bg-foreground/[0.06]"}`}>{icon}</span>
      <span className="flex-1 min-w-0"><b className="block text-[15px] leading-tight">{title}</b>{sub && <small className="block text-xs text-muted-foreground mt-0.5 leading-snug">{sub}</small>}</span>
      <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
    </button>
  );
}

export default function CreateChooserSheet({ open, onClose, token }) {
  const navigate = useNavigate();
  const [stores, setStores] = useState(null);
  useEffect(() => {
    if (!open || !token) return;
    setStores(null);
    axios.get(`${API}/mall/my-stores`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => setStores((r.data.stores || []).filter((s) => s.status !== "deleted")))
      .catch(() => setStores([]));
  }, [open, token]);
  const go = (to) => { onClose?.(); navigate(to); };
  const active = (stores || []).filter((s) => s.status !== "pending_payment");
  const loose = (
    <Row icon={<Package className="w-5 h-5" />} testid="create-loose"
      title={active.length ? __t("Producto suelto (fuera de tienda)") : __t("Publicar un producto")}
      sub={__t("No va dentro de ninguna tienda: se ve en el Mall y en los estantes de las esquinas del B-Mall 3D. Ideal para lo gratuito.")}
      onClick={() => go("/mall/new?loose=1")} />
  );
  return (
    <BottomSheet open={open} onClose={onClose} title={__t("¿Qué quieres crear?")} testid="create-chooser" height="auto">
      <div className="px-4 pb-5 space-y-2.5 max-h-[70vh] overflow-y-auto">
        {stores === null ? <div className="py-8 text-center text-sm text-muted-foreground">{__t("Cargando…")}</div> : active.length === 0 ? (
          <>
            {loose}
            <Row icon={<Store className="w-5 h-5" />} accent testid="create-store"
              title={__t("Crear una tienda")} sub={__t("Tu local en el B-Mall con catálogo, B-Card y lugar en el mapa.")}
              onClick={() => go("/mall/store/new?from=chooser")} />
          </>
        ) : (
          <>
            {active.map((s) => (
              <div key={s.id} className="rounded-2xl border border-primary/30 p-3 space-y-2" data-testid={`create-store-${s.id}`}>
                <button type="button" onClick={() => go(`/mall/store/${s.id}`)} className="w-full flex items-center gap-3 text-left">
                  <span className="w-11 h-11 rounded-xl overflow-hidden bg-primary/10 grid place-items-center shrink-0">
                    {s.logo ? <img src={s.logo} alt="" className="w-full h-full object-cover" /> : <Store className="w-5 h-5 text-primary" />}
                  </span>
                  <span className="flex-1 min-w-0"><b className="block text-[15px] truncate">{s.name}</b><small className="text-xs text-muted-foreground">{__t("Tu tienda")} · {__t("ver")}</small></span>
                </button>
                <Row icon={<Plus className="w-5 h-5" />} accent testid={`create-in-store-${s.id}`}
                  title={__t("Agregar producto dentro de la tienda")} sub={__t("Aparece en el catálogo y en las vitrinas de tu tienda.")}
                  onClick={() => go(`/mall/new?store=${encodeURIComponent(s.id)}`)} />
              </div>
            ))}
            {loose}
            <button type="button" onClick={() => go("/mall/store/new?from=chooser")} className="w-full text-center text-sm font-semibold text-primary py-2" data-testid="create-another-store">
              + {__t("Crear otra tienda")}
            </button>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
