/* Compras en la tienda (App Store / Google Play) desde la app nativa — solo cuando el interruptor `native_store_billing` está encendido
   y el servidor tiene esa tienda configurada. En la web devuelve `available: false` y nada cambia (Stripe). */
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useFeatures } from "@/hooks/useFeatures";
import { isNative, platform } from "@/native/capacitor";
import { buyWithStore, fetchStoreCatalog, listenStoreTransactions, storeBillingSupported, storeName, storeProducts } from "@/native/storeBilling";

export function useStoreBilling() {
  const { token, user } = useAuth();
  const flags = useFeatures();
  const [state, setState] = useState({ available: false, catalog: [], prices: {} });
  const [busy, setBusy] = useState(false);
  const enabled = isNative() && !!flags.native_store_billing && !!token;
  useEffect(() => {
    if (!enabled) return undefined;
    let on = true;
    (async () => {
      if (!(await storeBillingSupported())) return;
      const cat = await fetchStoreCatalog(token);
      if (!cat || !on) return;
      const key = platform() === "ios" ? "ios_product_id" : "android_product_id";
      const prices = await storeProducts(cat.items.map((i) => i[key]));
      if (!on) return;
      setState({ available: true, catalog: cat.items.map((i) => ({ ...i, store_product_id: i[key] })), prices });
      listenStoreTransactions(token);
    })();
    return () => { on = false; };
  }, [enabled, token]);

  const item = useCallback((product) => state.catalog.find((i) => i.product === product), [state.catalog]);
  const priceLabel = useCallback((product) => {
    const it = item(product);
    if (!it) return "";
    return state.prices[it.store_product_id]?.priceString || `US$ ${(it.price_usd_minor / 100).toFixed(2)}`;
  }, [item, state.prices]);

  const buy = useCallback(async ({ product, cardId, option }) => {
    const it = item(product);
    if (!it) throw new Error("store_product_missing");
    setBusy(true);
    try {
      return await buyWithStore({ token, userId: user?.id, product, storeProductId: it.store_product_id, cardId, option });
    } finally { setBusy(false); }
  }, [item, token, user?.id]);

  return { available: state.available, busy, storeName: storeName(), priceLabel, buy };
}

/** Mensaje humano para errores de la compra en tienda (cancelación del usuario incluida). */
export const storeErrorMsg = (e, fallback) => {
  const m = String(e?.message || "");
  if (/cancel/i.test(m)) return null; // el usuario canceló: sin error
  const d = e?.response?.data?.detail;
  return (typeof d === "string" ? d : d?.message) || fallback;
};
