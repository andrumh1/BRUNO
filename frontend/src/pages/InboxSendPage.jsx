import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { ArrowLeft, Check, Loader2, Send } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

/** /rx/:token — alguien abrió «Recibir tarjeta»; quien escaneó su QR (o lo tocó por NFC) elige qué tarjeta enviarle. */
export default function InboxSendPage() {
  const { token: inboxToken } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const headers = { Authorization: `Bearer ${token}` };
  const [inbox, setInbox] = useState(null);
  const [cards, setCards] = useState(null);
  const [sending, setSending] = useState(null);
  const [sent, setSent] = useState({});
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try { const r = await axios.get(`${API}/transfer/inbox/${inboxToken}`, { headers }); setInbox(r.data); }
      catch (e) { setError(e?.response?.data?.detail || __t("Este enlace para recibir ya no existe")); return; }
      try { const r = await axios.get(`${API}/cards`, { headers }); const list = Array.isArray(r.data) ? r.data : r.data?.cards || r.data?.items || []; setCards(list.filter((c) => !c.is_draft)); }
      catch { setCards([]); }
    })();
  }, [inboxToken]); // eslint-disable-line

  const send = async (c) => {
    setSending(c.id);
    try {
      await axios.post(`${API}/transfer/inbox/${inboxToken}/push`, { card_id: c.id }, { headers });
      setSent((s) => ({ ...s, [c.id]: true }));
      brunoToast.success(`${__t("Tarjeta enviada a")} ${inbox?.receiver?.name || ""}`);
      if (navigator.vibrate) navigator.vibrate(60);
    } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo enviar")); }
    finally { setSending(null); }
  };

  return (
    <div className="min-h-screen bg-background pb-28" data-testid="inbox-send-page">
      <div className="sticky top-0 z-20 flex items-center gap-2 px-3 h-14 bg-background/80 backdrop-blur border-b">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => navigate(-1)} data-testid="inbox-back-btn"><ArrowLeft className="w-5 h-5" /></Button>
        <h1 className="font-bold text-sm flex-1 truncate">{inbox?.receiver?.name ? `${__t("Enviar tarjeta a")} ${inbox.receiver.name}` : __t("Enviar tarjeta")}</h1>
      </div>
      <div className="max-w-md mx-auto px-4 pt-5 space-y-3">
        {error && <p className="text-sm text-center text-muted-foreground py-10" data-testid="inbox-error">{error}</p>}
        {inbox?.mine && <p className="text-sm text-center text-muted-foreground py-6">{__t("Este es tu propio enlace para recibir: muéstraselo a la otra persona.")}</p>}
        {inbox?.expired && !inbox?.mine && <p className="text-sm text-center text-muted-foreground py-6">{__t("Expiró: pide a la otra persona que vuelva a abrir «Recibir tarjeta».")}</p>}
        {inbox && !inbox.mine && !inbox.expired && (
          <>
            <p className="text-xs text-muted-foreground">{__t("Elige la tarjeta que quieres enviar:")}</p>
            {cards === null && <div className="py-10 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>}
            {cards?.length === 0 && <p className="text-sm text-center text-muted-foreground py-6">{__t("Aún no tienes tarjetas publicadas.")}</p>}
            {cards?.map((c) => (
              <div key={c.id} className="flex items-center gap-3 rounded-2xl border bg-card p-3" data-testid={`inbox-card-${c.id}`}>
                <span className="w-12 h-8 rounded-lg shrink-0" style={{ background: c.background_color || "#FF7000" }} />
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold truncate">{c.title}</p><p className="text-[11px] text-muted-foreground truncate">{c.subtitle || c.card_type}</p></div>
                <Button size="sm" className="rounded-full" disabled={sending === c.id} onClick={() => send(c)} data-testid={`inbox-send-${c.id}`}>
                  {sending === c.id ? <Loader2 className="w-4 h-4 animate-spin" /> : sent[c.id] ? <><Check className="w-4 h-4 mr-1" /> {__t("Enviada")}</> : <><Send className="w-4 h-4 mr-1" /> {__t("Enviar")}</>}
                </Button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
