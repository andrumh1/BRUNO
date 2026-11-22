import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import { AudioLines, X, Loader2, Play, Square, Send } from "lucide-react";
import useSpeaker from "@/components/tts/useSpeaker";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const MAX = 1500;

/** AiVoiceNoteSheet — escribe un texto y BRUNO lo convierte en nota de voz dentro del chat. */
export const AiVoiceNoteSheet = ({ chatId, token, isOpen, onClose, onSent }) => {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const { toggle, state, stop } = useSpeaker();
  useEffect(() => { if (!isOpen) { setText(""); setBusy(false); stop(); } }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const valid = text.trim().length >= 2;

  const send = async () => {
    if (!valid || busy) return;
    setBusy(true); stop();
    try {
      const r = await axios.post(`${API}/ai/voice-note`, { chat_id: chatId, text: text.trim() }, { headers: { Authorization: `Bearer ${token}` } });
      onSent?.(r.data); onClose();
    } catch (e) {
      brunoToast.error(e?.response?.data?.detail || __t("No se pudo crear la nota de voz"));
    } finally { setBusy(false); }
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div className="fixed inset-0 z-[10600] flex items-end sm:items-center justify-center bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} data-testid="ai-voice-note-sheet">
          <motion.div className="w-full sm:max-w-md bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 flex flex-col gap-3" style={{ maxHeight: "88vh", overflowY: "auto" }}
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} transition={{ type: "spring", damping: 26, stiffness: 300 }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold flex items-center gap-2"><AudioLines className="w-4 h-4 text-primary" /> {__t("Nota de voz con IA")}</h3>
              <button onClick={onClose} className="p-1.5 rounded-full hover:bg-muted" aria-label={__t("Cerrar")} data-testid="ai-voice-note-close"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-muted-foreground">{__t("Escribe lo que quieres decir y se enviará como audio con tu voz de BRUNO (la eliges en Ajustes). El texto queda como transcripción.")}</p>
            <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, MAX))} rows={4} placeholder={__t("Ej.: Hola, te confirmo la cita de mañana a las 10.")} className="rounded-xl bg-muted/60 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/40 resize-none" autoFocus data-testid="ai-voice-note-text" />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{text.length}/{MAX}</span>
              <button type="button" disabled={!valid} onClick={() => toggle({ text }).catch(() => brunoToast.error(__t("No se pudo reproducir la voz")))} className="inline-flex items-center gap-1 text-primary font-semibold disabled:opacity-40" data-testid="ai-voice-note-preview">
                {state === "loading" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : state === "playing" ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {state === "playing" ? __t("Detener") : __t("Escuchar antes de enviar")}
              </button>
            </div>
            <button onClick={send} disabled={!valid || busy} className="h-11 rounded-full bg-primary text-white font-semibold text-sm disabled:opacity-50 flex items-center justify-center gap-2" data-testid="ai-voice-note-send">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} {busy ? __t("Generando y enviando…") : __t("Enviar nota de voz")}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default AiVoiceNoteSheet;
