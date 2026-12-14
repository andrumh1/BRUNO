/* Publicar la tarjeta Evento en el Feed, el B-Map y la cartelera del B-Mall desde un solo lugar. */
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Newspaper, Map as MapIcon, Store, Loader2, Megaphone } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function EventPublishPage() {
  const { cardId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);
  const [st, setSt] = useState(null);
  const [card, setCard] = useState(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(null);
  const [needsActivation, setNeedsActivation] = useState(false);
  useEffect(() => {
    axios.get(`${API}/event-publish/${cardId}`, { headers }).then((r) => setSt(r.data)).catch((e) => brunoToast.error(e?.response?.data?.detail || __t("No se pudo cargar")));
    axios.get(`${API}/cards/${cardId}`, { headers }).then((r) => setCard(r.data)).catch(() => {});
  }, [cardId]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = async (key, val) => {
    setBusy(key);
    try {
      const r = await axios.post(`${API}/event-publish/${cardId}`, { [key]: val, ...(key === "feed" && val && msg.trim() ? { message: msg.trim() } : {}) }, { headers });
      setSt(r.data);
      brunoToast.success(val ? __t("Evento publicado") : __t("Retirado"));
    } catch (e) {
      const d = e?.response?.data?.detail;
      if (d?.code === "activation_required") setNeedsActivation(true);
      brunoToast.error((typeof d === "string" ? d : d?.message) || __t("No se pudo actualizar"));
    }
    setBusy(null);
  };
  const rows = [
    { key: "feed", Icon: Newspaper, title: "Feed", desc: "Una publicación con tu tarjeta del evento para tus seguidores y la comunidad.", go: "/feed" },
    { key: "map", Icon: MapIcon, title: "B-Map", desc: "Tu evento aparece en el mapa con la categoría Evento, en su ubicación.", go: "/map", needLoc: true },
    { key: "mall", Icon: Store, title: "B-Mall", desc: "Entra en la cartelera de eventos del B-Mall, ordenada por fecha.", go: "/mall" },
  ];
  return (
    <div className="min-h-screen bg-background" data-testid="event-publish-page" style={{ paddingBottom: "calc(var(--content-bottom, 96px) + 16px)" }}>
      <div className="sticky top-0 z-20 bg-background/90 backdrop-blur border-b">
        <div className="max-w-2xl mx-auto h-14 px-3 flex items-center gap-2">
          <button type="button" onClick={() => navigate(-1)} className="w-9 h-9 rounded-full hover:bg-muted grid place-items-center" aria-label={__t("Volver")}><ArrowLeft className="w-5 h-5" /></button>
          <div className="min-w-0"><h1 className="font-bold text-base truncate">{__t("Publicar evento")}</h1><p className="text-[11px] text-muted-foreground truncate">{card?.title || ""}</p></div>
        </div>
      </div>
      <div className="max-w-2xl mx-auto px-4 py-4 space-y-3">
        <div className="rounded-2xl bg-gradient-to-br from-[#FF7000]/15 to-transparent border border-[#FF7000]/25 p-4 flex gap-3">
          <Megaphone className="w-6 h-6 text-[#FF7000] shrink-0" />
          <p className="text-sm">{__t("Publicita tu evento en todo BRUNO con un toque. Puedes encender o apagar cada lugar cuando quieras.")}</p>
        </div>
        {needsActivation && (
          <div className="rounded-2xl bg-[#FF7000]/10 border border-[#FF7000]/30 p-3 text-sm" data-testid="event-publish-activation">
            <b>{__t("Activa tu tarjeta Evento")}</b>
            <p className="text-xs text-muted-foreground mt-0.5">{__t("Incluye las plantillas dinámicas de evento, el acomodo del cartel y la publicación en Feed, B-Map y B-Mall.")}</p>
            <button type="button" onClick={() => navigate(`/cards/${cardId}/edit?activate=1`)} className="mt-2 h-9 px-4 rounded-full bg-[#FF7000] text-white text-xs font-bold">{__t("Activar evento")}</button>
          </div>
        )}
        {!st ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : rows.map(({ key, Icon, title, desc, go, needLoc }) => (
          <div key={key} className="rounded-2xl border p-4" data-testid={`event-publish-${key}`}>
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-[#FF7000]/12 text-[#FF7000] grid place-items-center shrink-0"><Icon className="w-5 h-5" /></span>
              <div className="flex-1 min-w-0"><p className="font-bold text-sm">{title}</p><p className="text-xs text-muted-foreground">{__t(desc)}</p></div>
              {busy === key ? <Loader2 className="w-5 h-5 animate-spin" /> : <Switch checked={!!st[key]} onCheckedChange={(v) => set(key, v)} data-testid={`event-publish-${key}-switch`} />}
            </div>
            {key === "feed" && !st.feed && <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={2} maxLength={600} placeholder={__t("Mensaje para la publicación (opcional)")} className="mt-3 w-full rounded-xl border bg-background p-2.5 text-sm" data-testid="event-publish-message" />}
            {needLoc && !st.has_location && <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">{__t("Agrega la ubicación del evento en la pestaña Ubicación para mostrarlo en el mapa.")}</p>}
            {st[key] && <button type="button" onClick={() => navigate(go)} className="mt-2 text-xs font-semibold text-[#FF7000]">{__t("Ver dónde aparece")} →</button>}
          </div>
        ))}
      </div>
    </div>
  );
}
