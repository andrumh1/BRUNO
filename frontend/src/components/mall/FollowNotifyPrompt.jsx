/* Al empezar a seguir una tienda se pregunta si quiere avisos (campana + push) cuando publique algo nuevo. También sirve para cambiarlo después. */
import React from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export const setFollowNotify = async (storeId, notify, token) => {
  const r = await axios.patch(`${API}/mall/stores/${storeId}/follow/notify`, { notify }, { headers: { Authorization: `Bearer ${token}` } });
  return r.data;
};

export const FollowNotifyPrompt = ({ store, token, onClose, onChange }) => {
  if (!store) return null;
  const choose = async (notify) => {
    try { await setFollowNotify(store.id, notify, token); onChange?.(notify); brunoToast.success(notify ? __t("Te avisaremos cuando publique algo nuevo") : __t("Sin avisos de esta tienda")); }
    catch { brunoToast.error(__t("No se pudo guardar la preferencia")); }
    onClose();
  };
  return createPortal(
    <div className="fixed inset-0 z-[10002] bg-black/50 backdrop-blur-sm grid place-items-center p-4" onClick={onClose} data-testid="follow-notify-prompt">
      <div className="w-full max-w-xs rounded-3xl bg-card/95 backdrop-blur-xl border border-white/20 shadow-2xl p-5 text-center" onClick={(e) => e.stopPropagation()}>
        <div className="w-12 h-12 rounded-full bg-primary/10 text-primary grid place-items-center mx-auto mb-3"><Bell className="w-6 h-6" /></div>
        <p className="font-bold text-sm">{__t("Ahora sigues a")} {store.name}</p>
        <p className="text-xs text-muted-foreground mt-1">{__t("¿Quieres recibir una notificación cada vez que publique un producto, servicio o plato nuevo?")}</p>
        <div className="grid gap-2 mt-4">
          <Button className="rounded-full" onClick={() => choose(true)} data-testid="follow-notify-yes"><Bell className="w-4 h-4 mr-1.5" />{__t("Sí, avísame")}</Button>
          <Button variant="outline" className="rounded-full" onClick={() => choose(false)} data-testid="follow-notify-no"><BellOff className="w-4 h-4 mr-1.5" />{__t("No, gracias")}</Button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default FollowNotifyPrompt;
