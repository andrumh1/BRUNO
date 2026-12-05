/* «Restaurar compras» (App Store / Google Play): solo en la app nativa con el interruptor de tiendas encendido. En la web no se muestra. */
import React, { useState } from "react";
import { RotateCcw } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useStoreBilling } from "@/hooks/useStoreBilling";
import { restoreStorePurchases } from "@/native/storeBilling";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

export const RestorePurchasesRow = () => {
  const { token } = useAuth();
  const store = useStoreBilling();
  const [busy, setBusy] = useState(false);
  if (!store.available) return null;
  const restore = async () => {
    setBusy(true);
    try {
      const r = await restoreStorePurchases({ token });
      if (!r) return;
      const applied = (r.granted || 0) + (r.revoked || 0);
      const pending = (r.unclaimed || []).length;
      if (!applied && !pending) brunoToast.info(__t("No hay compras pendientes de restaurar"));
      else brunoToast.success(`${__t("Compras restauradas")}: ${applied}${pending ? ` · ${pending} ${__t("sin aplicar")}` : ""}`);
    } catch (_) { brunoToast.error(__t("No se pudieron restaurar las compras")); }
    finally { setBusy(false); }
  };
  return (
    <button type="button" onClick={restore} disabled={busy} className="w-full flex items-center gap-3 py-3.5 px-1 text-left disabled:opacity-60" data-testid="setting-restore-purchases">
      <RotateCcw className={`w-5 h-5 shrink-0 ${busy ? "animate-spin" : ""}`} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{busy ? __t("Restaurando…") : __t("Restaurar compras")} · {store.storeName}</p>
        <p className="text-[11px] text-muted-foreground">{__t("Recupera compras de la tienda que no quedaron aplicadas en tu cuenta")}</p>
      </div>
    </button>
  );
};

export default RestorePurchasesRow;
