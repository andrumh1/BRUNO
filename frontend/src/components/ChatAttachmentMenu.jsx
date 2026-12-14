import React, { useRef, useState } from "react";
import {
  Camera, Image as ImageIcon, FileText, Smile, Video, BarChart3, AudioLines, Music, Mic, Link2, MapPin, UserRound,
  CalendarDays, Sparkles, Map as MapIcon, Newspaper, IdCard, ShoppingBag, Coins, Send,
} from "lucide-react";
import { useBrunoCamera } from "@/contexts/BrunoCameraContext";
import { isVideoFile } from "@/lib/media";
import { BottomSheet } from "@/components/reels/ReelSheets";
import { HiveLogo } from "@/components/hive/HiveLogo";
import { openHiveThread } from "@/lib/hive";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

/* «Compartir en el chat» con las mismas opciones y el mismo diseño que HIVE (tiles redondeados, icono de color; lo propio de
   BRUNO en miel). Lo que BRUNO resuelve aquí mismo se hace aquí; lo que vive completo en HIVE abre la MISMA conversación en HIVE
   con esa función (marcado con el logo de HIVE). Se conservan las opciones de siempre (video, sticker, voz IA). */
const OPTIONS = [
  { id: "gallery", icon: ImageIcon, label: "Fotos y videos", fg: "#7cc4ff", accept: "image/*,video/*" },
  { id: "camera", icon: Camera, label: "Cámara", fg: "currentColor", bruno: "photo" },
  { id: "music", icon: Music, label: "Música", fg: "#f08bd0", accept: "audio/*" },
  { id: "audio", icon: Mic, label: "Audio", fg: "#ff9f6b", hive: "voice" },
  { id: "document", icon: FileText, label: "Documento", fg: "#5aa9ff", accept: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip" },
  { id: "link", icon: Link2, label: "Enlace", fg: "#9ad0c2" },
  { id: "location", icon: MapPin, label: "Ubicación", fg: "#3ccf6e", hive: "attach" },
  { id: "contact", icon: UserRound, label: "Contacto", fg: "#a3a3a3", hive: "bcard" },
  { id: "poll", icon: BarChart3, label: "Encuesta", fg: "#ffc94d", hive: "attach" },
  { id: "event", icon: CalendarDays, label: "Evento", fg: "#ff5c6c", hive: "attach" },
  { id: "ai_image", icon: Sparkles, label: "Imagen con IA", fg: "#b9b4f0", hive: "attach" },
  { id: "video", icon: Video, label: "Video", fg: "#ff6b9a", bruno: "video" },
  { id: "sticker", icon: Smile, label: "Sticker", fg: "#ffb547", hive: "stickers" },
  { id: "ai_voice", icon: AudioLines, label: "Voz IA", fg: "#5eead4" },
  { id: "bmaps", icon: MapIcon, label: "B-Maps", honey: true, hive: "attach" },
  { id: "post", icon: Newspaper, label: "Post de BRUNO", honey: true, hive: "attach" },
  { id: "card", icon: IdCard, label: "B-Card", honey: true, hive: "bcard" },
  { id: "bmall", icon: ShoppingBag, label: "B-Mall", honey: true, hive: "attach" },
  { id: "octos", icon: Coins, label: "Octos", honey: true, hive: "octo" },
];

export const ChatAttachmentMenu = ({ isOpen, onClose, onFileSelect, onCardPick, onStickerPick, onPollPick, onAiVoicePick, onAudioPick, onLocationPick, onInsertText, onEventPick, chat, token }) => {
  const fileRefs = useRef({});
  const { open: openBrunoCamera } = useBrunoCamera();
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState("");

  // Qué resuelve BRUNO aquí mismo (si la pantalla pasó el manejador); lo demás va a HIVE con la misma conversación.
  const local = { card: onCardPick, contact: onCardPick, sticker: onStickerPick, poll: onPollPick, ai_voice: onAiVoicePick, audio: onAudioPick, location: onLocationPick, bmaps: onLocationPick, event: onEventPick || onCardPick };
  const viaHive = (o) => !!o.hive && !local[o.id] && !!chat?.id;
  const visible = OPTIONS.filter((o) => o.accept || o.bruno || o.id === "link" || local[o.id] || viaHive(o));

  if (!isOpen) return null;

  const click = (o) => {
    if (o.id === "link") { setLinkOpen((v) => !v); return; }
    if (local[o.id]) { local[o.id](); onClose(); return; }
    if (o.bruno) {
      onClose();
      openBrunoCamera({ mode: o.bruno === "video" ? "video" : "photo", surface: "chat", startWith: "camera", onCapture: async (file, meta) => onFileSelect?.(file, isVideoFile(file) ? "video" : "image", meta) });
      return;
    }
    if (o.accept) { fileRefs.current[o.id]?.click(); return; }
    if (viaHive(o)) { openHiveThread({ chatId: chat.id, token, action: o.hive, api: API }); onClose(); }
  };
  const onFile = (e, o) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onFileSelect?.(file, o.id === "document" || o.id === "music" ? "document" : isVideoFile(file) ? "video" : "image");
    onClose();
    e.target.value = "";
  };
  const sendLink = () => {
    const v = link.trim();
    if (!v) return;
    onInsertText?.(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    setLink(""); setLinkOpen(false); onClose();
  };

  return (
    <BottomSheet open onClose={onClose} title={__t("Compartir en el chat")} testid="attach-menu-drawer" height="auto">
      <div className="px-4 pb-6 max-h-[70vh] overflow-y-auto overscroll-contain">
        {linkOpen && (
          <div className="mb-3 flex gap-2" data-testid="attach-link-row">
            <input autoFocus value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendLink()} placeholder={__t("Pega un enlace")} className="flex-1 h-11 rounded-full bg-foreground/[0.07] px-4 text-sm outline-none" data-testid="attach-link-input" />
            <button type="button" onClick={sendLink} className="w-11 h-11 rounded-full bg-[#F5B700] text-[#1a1a1a] grid place-items-center" aria-label={__t("Agregar enlace")} data-testid="attach-link-add"><Send className="w-4 h-4" /></button>
          </div>
        )}
        <div className="grid grid-cols-4 gap-x-1.5 gap-y-3.5" data-testid="attach-grid">
          {visible.map((o) => (
            <button key={o.id} type="button" onClick={() => click(o)} className="flex flex-col items-center gap-1.5 active:scale-95 transition-transform touch-manipulation" data-testid={`attach-option-${o.id}`}>
              <span className={`relative w-14 h-14 rounded-[18px] grid place-items-center ${o.honey ? "bg-[#F5B700]/16" : "bg-foreground/[0.07]"}`} style={{ color: o.honey ? "#F5B700" : o.fg }}>
                <o.icon className="w-6 h-6" strokeWidth={1.8} />
                {viaHive(o) && <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-card grid place-items-center shadow" title={__t("Se abre en HIVE")}><HiveLogo className="w-3.5 h-3.5" /></span>}
              </span>
              <span className="text-[11.5px] leading-tight text-center">{__t(o.label)}</span>
            </button>
          ))}
        </div>
        {visible.some(viaHive) && <p className="mt-4 text-[11px] text-muted-foreground text-center inline-flex w-full items-center justify-center gap-1"><HiveLogo className="w-3.5 h-3.5" />{__t("Las opciones con este logo se abren en HIVE, en esta misma conversación.")}</p>}
        {visible.filter((o) => o.accept).map((o) => (
          <input key={o.id} ref={(el) => { fileRefs.current[o.id] = el; }} type="file" accept={o.accept} className="hidden" onChange={(e) => onFile(e, o)} data-testid={`attach-input-${o.id}`} />
        ))}
      </div>
    </BottomSheet>
  );
};

export default ChatAttachmentMenu;
