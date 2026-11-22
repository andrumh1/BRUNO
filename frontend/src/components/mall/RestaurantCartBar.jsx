/* Barra flotante «Ver pedido» en el perfil de un restaurante: platos de ESTE restaurante que ya están en el carrito. */
import React, { useCallback, useEffect, useImperativeHandle, useState, forwardRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ShoppingBag, ChevronRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { fmtMoney } from "@/hooks/useBrunoCheckout";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export const RestaurantCartBar = forwardRef(({ store }, ref) => {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [group, setGroup] = useState(null);
  const load = useCallback(async () => {
    if (!token || store.is_owner) return setGroup(null);
    try { const r = await axios.get(`${API}/marketplace/cart/summary`, { headers: { Authorization: `Bearer ${token}` } }); setGroup((r.data.groups || []).find((g) => g.type === "restaurant" && g.store_id === store.id) || null); }
    catch { setGroup(null); }
  }, [token, store.id, store.is_owner]);
  useEffect(() => { load(); }, [load]);
  useImperativeHandle(ref, () => ({ refresh: load }), [load]);
  if (!group || group.items.length === 0) return null;
  const n = group.items.reduce((a, i) => a + i.quantity, 0);
  return (
    <div className="fixed left-3 right-3 z-[45] mx-auto max-w-md" style={{ bottom: "calc(var(--nav-reserve, 96px) + 10px)" }} data-testid="restaurant-cart-bar">
      <button onClick={() => navigate("/mall/cart")} className="w-full rounded-full bg-primary text-white shadow-2xl px-4 h-12 flex items-center gap-3 active:scale-[0.99] transition-transform" data-testid="restaurant-cart-open">
        <span className="relative"><ShoppingBag className="w-5 h-5" /><span className="absolute -top-2 -right-2 rounded-full bg-white text-primary text-[10px] font-bold w-4 h-4 grid place-items-center">{n}</span></span>
        <span className="flex-1 text-left text-sm font-bold">{__t("Ver pedido")} · {n} {n === 1 ? __t("plato") : __t("platos")}</span>
        <span className="text-sm font-bold tabular-nums">{fmtMoney(group.subtotal, group.currency)}</span>
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
});

export default RestaurantCartBar;
