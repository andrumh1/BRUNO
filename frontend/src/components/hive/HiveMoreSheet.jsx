/* «Más en HIVE»: desde cualquier chat de BRUNO (página completa o chat mini) abre la MISMA conversación en HIVE y sus mejores
   funciones —videollamada, llamada, nota de voz con transcripción, stickers, correo, regalar Octo, B-Card y adjuntar—.
   BRUNO conserva lo esencial del chat mini; lo avanzado vive en HIVE, con tu sesión y el hilo sincronizado. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Video, Phone, Mic, Sticker, Mail, Coins, IdCard, Paperclip, MessageCircle, Loader2, RefreshCw } from "lucide-react";
import { BottomSheet } from "@/components/reels/ReelSheets";
import { HiveLogo } from "@/components/hive/HiveLogo";
import { openHiveThread } from "@/lib/hive";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const OPTIONS = [
  { id: "video", label: "Videollamada", desc: "Cara a cara en HD", Icon: Video },
  { id: "call", label: "Llamada", desc: "Voz clara, sin costo", Icon: Phone },
  { id: "voice", label: "Nota de voz", desc: "Con transcripción", Icon: Mic },
  { id: "stickers", label: "Stickers", desc: "Paquetes de HIVE y BRUNO", Icon: Sticker },
  { id: "mail", label: "Correo", desc: "HIVE Mail en el mismo hilo", Icon: Mail },
  { id: "octo", label: "Regalar Octo", desc: "Oro, Plata o Bronce", Icon: Coins },
  { id: "bcard", label: "B-Card", desc: "Ver o enviar tarjetas", Icon: IdCard },
  { id: "attach", label: "Adjuntar", desc: "Fotos, archivos, ubicación", Icon: Paperclip },
];

export default function HiveMoreSheet({ chat, token, onClose, otherName }) {
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(null);
  useEffect(() => {
    axios.get(`${API}/ovc/hive/link`, { params: { chat_id: chat.id }, headers: { Authorization: `Bearer ${token}` } }).then((r) => setLink(r.data)).catch(() => setLink({ mode: "inbox" }));
  }, [chat.id, token]);
  const go = async (action) => {
    setBusy(action);
    try { await openHiveThread({ chatId: chat.id, token, action, api: API }); } finally { setBusy(null); onClose?.(); }
  };
  const synced = link?.mode === "conversation";
  return (
    <BottomSheet open onClose={onClose} title={__t("Más en HIVE")} testid="hive-more-sheet" height="auto">
      <div className="px-4 pb-6 space-y-3">
        <div className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-xs ${synced ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" : "bg-[#F4B701]/12 text-foreground"}`} data-testid="hive-sync-state">
          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
          {link === null ? __t("Revisando la sincronización…") : synced ? __t("Conversación sincronizada: lo que escribas en HIVE llega aquí y viceversa.") : __t("Se abrirá tu bandeja de HIVE con este contacto; al primer mensaje queda sincronizada.")}
        </div>
        <button type="button" onClick={() => go("open")} disabled={!!busy} className="w-full flex items-center gap-3 rounded-2xl p-3 bg-[#F4B701] text-[#2a2a2a] font-semibold text-sm" data-testid="hive-more-open">
          <span className="w-10 h-10 rounded-xl bg-white/70 grid place-items-center shrink-0"><HiveLogo className="w-7 h-7" /></span>
          <span className="flex-1 text-left">{__t("Continuar esta conversación en HIVE")}{otherName ? <span className="block text-[11px] font-normal opacity-80">{otherName}</span> : null}</span>
          {busy === "open" ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
        </button>
        <div className="grid grid-cols-4 gap-2" data-testid="hive-more-grid">
          {OPTIONS.map(({ id, label, desc, Icon }) => (
            <button key={id} type="button" onClick={() => go(id)} disabled={!!busy} className="flex flex-col items-center gap-1 rounded-2xl p-2 hover:bg-muted text-center" data-testid={`hive-more-${id}`} title={__t(desc)}>
              <span className="w-11 h-11 rounded-full bg-[#F4B701]/15 text-[#B8860B] dark:text-[#F4B701] grid place-items-center">{busy === id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Icon className="w-5 h-5" />}</span>
              <span className="text-[11px] font-semibold leading-tight">{__t(label)}</span>
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground text-center">{__t("Entras a HIVE con tu misma cuenta de BRUNO. Tus chats, posts compartidos, B-Cards y regalos se ven en ambos lados.")}</p>
      </div>
    </BottomSheet>
  );
}

/* Etiqueta «vía HIVE» para los mensajes que llegaron desde HIVE */
export const ViaHiveTag = ({ message, className = "" }) => (message?.source_app === "hive" || message?.via_app === "hive") ? (
  <span className={`inline-flex items-center gap-0.5 text-[9px] font-semibold text-[#B8860B] dark:text-[#F4B701] ${className}`} title={__t("Enviado desde HIVE")} data-testid="msg-via-hive"><HiveLogo className="w-2.5 h-2.5" />HIVE</span>
) : null;
