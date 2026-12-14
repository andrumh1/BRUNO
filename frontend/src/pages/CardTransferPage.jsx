import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { nfcCapabilities, writeUrlToTag, readTagUrl, parseBrunoLink, startHceEmulation, stopHceEmulation, checkHceSupport, checkNativeNfc } from "@/native/nfcShare";
import { ArrowLeft, Check, Copy, Download, Loader2, Nfc, QrCode, RefreshCw, Share2, Smartphone, Wallet, Wifi } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

const Phone = ({ label, color, filled }) => (
  <div className="relative w-14 h-24 rounded-[16px] border-[3px] border-white/90 bg-black/20 flex items-center justify-center">
    <span className="absolute top-1.5 w-5 h-1 rounded-full bg-white/70" />
    <motion.div className="w-8 h-5 rounded-md" style={{ background: color }} animate={{ opacity: filled ? [0.2, 1] : [1, 0.3] }} transition={{ repeat: Infinity, repeatType: "reverse", duration: 1.5 }} />
    <span className="absolute -bottom-5 text-[10px] font-semibold text-white/80 whitespace-nowrap">{label}</span>
  </div>
);

/** Sender side: /cards/:cardId/transfer — NFC tap · QR · link, live "received by" feedback */
export default function CardTransferPage() {
  const { cardId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [card, setCard] = useState(null);
  const [transfer, setTransfer] = useState(null);
  const [left, setLeft] = useState(0);
  const [nfcState, setNfcState] = useState("idle"); // idle | waiting | written | error
  const [copied, setCopied] = useState(false);
  const [receivers, setReceivers] = useState([]);
  const abortRef = useRef(null);
  const [hce, setHce] = useState(false);
  const [, setNfcProbe] = useState(false);
  useEffect(() => { checkHceSupport().then(setHce); checkNativeNfc().then(setNfcProbe); }, []);
  const caps = { ...nfcCapabilities(), hce };
  const headers = { Authorization: `Bearer ${token}` };

  const createToken = useCallback(async () => {
    try {
      const r = await axios.post(`${API}/cards/${cardId}/transfer-token`, {}, { headers });
      setTransfer(r.data); setReceivers([]);
      return r.data;
    } catch (e) { brunoToast.error(e?.response?.data?.detail || "No se pudo preparar la transferencia"); return null; }
  }, [cardId, token]); // eslint-disable-line

  useEffect(() => {
    (async () => {
      try { const r = await axios.get(`${API}/cards/${cardId}`, { headers }); setCard(r.data); } catch { navigate(-1); }
      await createToken();
    })();
    return () => { abortRef.current?.abort(); stopHceEmulation(); };
  }, [cardId]); // eslint-disable-line

  // Countdown + poll for receivers
  useEffect(() => {
    if (!transfer) return undefined;
    const tick = () => setLeft(Math.max(0, Math.floor((new Date(transfer.expires_at) - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    const poll = setInterval(async () => {
      try {
        const r = await axios.get(`${API}/transfer/${transfer.token}`, { headers });
        if ((r.data.receivers || []).length > receivers.length) {
          const fresh = r.data.receivers.slice(receivers.length);
          fresh.forEach((u) => brunoToast.success(`¡${u.name} guardó tu tarjeta!`));
          if (navigator.vibrate) navigator.vibrate([40, 30, 40]);
        }
        setReceivers(r.data.receivers || []);
      } catch { /* ignore */ }
    }, 3000);
    return () => { clearInterval(t); clearInterval(poll); };
  }, [transfer, receivers.length]); // eslint-disable-line

  // Native Android: emulate a tag so iPhones/Androids read it with a tap
  useEffect(() => {
    if (!transfer?.url || !hce) return undefined;
    startHceEmulation(transfer.url)
      .then((ok) => { if (ok) setNfcState((s) => (s === "idle" ? "emitting" : s)); })
      .catch(() => { setNfcState("nfc_off"); });
    return () => { stopHceEmulation(); };
  }, [transfer?.url, hce]);

  const startNfc = async () => {
    if (!transfer?.url) return;
    abortRef.current?.abort();
    const ctrl = new AbortController(); abortRef.current = ctrl;
    setNfcState("waiting");
    if (hce) await stopHceEmulation(); // para grabar un tag el teléfono debe dejar de emitir y volver a «sondear»
    const resume = () => { if (hce) startHceEmulation(transfer.url).catch(() => {}); };
    ctrl.signal.addEventListener("abort", resume);
    try {
      await writeUrlToTag(transfer.url, { signal: ctrl.signal });
      resume();
      setNfcState("written");
      brunoToast.success(__t("Tarjeta transferida por NFC"), { description: __t("El otro dispositivo ya puede abrirla.") });
      if (navigator.vibrate) navigator.vibrate(60);
    } catch (e) {
      if (e?.name !== "AbortError") { resume(); setNfcState("error"); brunoToast.error(__t("No se completó el toque NFC"), { description: __t("Acerca bien los teléfonos o usa el QR.") }); }
      else setNfcState("idle");
    }
  };

  // iPhone (y cualquier teléfono que lea NFC): toca el teléfono que abrió «Recibir»; leemos su enlace y le enviamos la tarjeta.
  const [sendState, setSendState] = useState("idle"); // idle | reading | sending | sent
  const sendByTouch = async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController(); abortRef.current = ctrl;
    setSendState("reading");
    try {
      const url = await readTagUrl({ signal: ctrl.signal });
      const link = parseBrunoLink(url);
      if (link?.kind === "inbox") {
        setSendState("sending");
        const r = await axios.post(`${API}/transfer/inbox/${link.token}/push`, { card_id: cardId }, { headers });
        setSendState("sent");
        brunoToast.success(`${__t("Tarjeta enviada a")} ${r.data?.receiver?.name || __t("la otra persona")}`);
        if (navigator.vibrate) navigator.vibrate(60);
      } else if (link?.kind === "card") {
        setSendState("idle");
        navigate(link.path); // el otro teléfono también estaba enviando: abrimos su tarjeta
      } else {
        setSendState("idle");
        brunoToast.error(__t("Ese teléfono no está en «Recibir»"), { description: __t("Pide a la otra persona que abra BRUNO → Recibir tarjeta, o muéstrale tu QR.") });
      }
    } catch (e) {
      setSendState("idle");
      if (e?.name === "AbortError") return;
      if (String(e?.message).includes("NFC_DISABLED")) brunoToast.error(__t("Activa el NFC en los ajustes del teléfono"));
      else brunoToast.error(e?.response?.data?.detail || __t("No se completó el toque NFC"), { description: __t("Acerca la parte de arriba de los teléfonos o usa el QR.") });
    }
  };

  const share = async () => {
    if (!transfer?.url) return;
    if (navigator.share) {
      try { await navigator.share({ title: card?.title || "Mi tarjeta BRUNO", text: `Te comparto mi tarjeta digital: ${card?.title || ""}`, url: transfer.url }); } catch { /* cancelled */ }
    } else { await navigator.clipboard.writeText(transfer.url); setCopied(true); setTimeout(() => setCopied(false), 1800); }
  };
  const copy = async () => { if (!transfer?.url) return; await navigator.clipboard.writeText(transfer.url); setCopied(true); setTimeout(() => setCopied(false), 1800); };

  const mm = String(Math.floor(left / 60)).padStart(2, "0"), ss = String(left % 60).padStart(2, "0");
  const color = card?.background_color || "#FF7000";

  return (
    <div className="min-h-screen bg-background pb-28" data-testid="card-transfer-page">
      <div className="sticky top-0 z-20 flex items-center gap-2 px-3 h-14 bg-background/80 backdrop-blur border-b">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => navigate(-1)} data-testid="transfer-back-btn"><ArrowLeft className="w-5 h-5" /></Button>
        <div className="flex-1 min-w-0"><h1 className="font-bold text-sm truncate">{__t("Transferir por contacto")}</h1><p className="text-[11px] text-muted-foreground truncate">{card?.title}</p></div>
        <Button variant="ghost" size="sm" className="rounded-full text-xs" onClick={() => navigate("/wallet")} data-testid="transfer-wallet-btn"><Wallet className="w-4 h-4 mr-1" /> {__t("Recibidas")}</Button>
      </div>

      <div className="max-w-md mx-auto px-4 pt-5 space-y-5">
        {/* Tap stage */}
        <motion.div className="relative rounded-3xl p-6 text-white overflow-hidden shadow-2xl" style={{ background: `linear-gradient(135deg, ${color}, ${color}AA)` }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          {[0, 1, 2].map((i) => (
            <motion.span key={i} className="absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/40" style={{ width: 120 + i * 90, height: 120 + i * 90 }}
              animate={{ scale: nfcState === "waiting" ? [0.8, 1.15] : [0.95, 1.05], opacity: [0.5, 0] }} transition={{ repeat: Infinity, duration: nfcState === "waiting" ? 1.4 : 2.6, delay: i * 0.35 }} />
          ))}
          <div className="relative flex items-center justify-center gap-4 pt-2 pb-8">
            <motion.div animate={{ x: [0, 10, 10, 0] }} transition={{ repeat: Infinity, duration: 3, repeatDelay: 0.6 }}><Phone label={__t("Tú")} color="#fff" /></motion.div>
            <motion.div animate={{ scale: [1, 1.25, 1] }} transition={{ repeat: Infinity, duration: 1.4 }} className="flex flex-col items-center"><Wifi className="w-7 h-7 rotate-90" /><span className="text-[9px] font-black">NFC</span></motion.div>
            <motion.div animate={{ x: [0, -10, -10, 0] }} transition={{ repeat: Infinity, duration: 3, repeatDelay: 0.6 }}><Phone label={__t("Android · iPhone")} color="#fff" filled /></motion.div>
          </div>
          <div className="relative text-center">
            <p className="font-bold text-lg leading-tight">{nfcState === "written" ? __t("¡Transferida!") : nfcState === "waiting" ? __t("Acerca los teléfonos…") : nfcState === "emitting" ? __t("Emitiendo por NFC · acerca el otro teléfono") : __t("Acerca tu teléfono al otro")}</p>
            <p className="text-xs text-white/85 mt-1">
              {nfcState === "nfc_off" ? __t("El NFC está apagado. Actívalo en los ajustes del teléfono y vuelve a esta pantalla.") :
               caps.hce ? __t("Tu teléfono está emitiendo la tarjeta por NFC. Acerca la parte de arriba de los teléfonos: cualquier iPhone o Android la recibe.") :
               caps.ios && caps.native ? __t("Toca «Enviar por toque» y acerca tu iPhone al teléfono que abrió «Recibir tarjeta» en BRUNO (Android o iPhone con QR).") :
               caps.webNfc ? __t("Pulsa Activar NFC y acerca el otro teléfono o un tag PIUP.") :
               caps.ios ? __t("iPhone: comparte con AirDrop desde “Compartir” o muestra el QR.") :
               __t("Este navegador no expone NFC: usa el QR o el enlace, funcionan en cualquier teléfono.")}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {caps.ios && caps.native && (
                <Button className="rounded-full bg-white text-black hover:bg-white/90" onClick={sendByTouch} disabled={sendState === "reading" || sendState === "sending"} data-testid="transfer-touch-send-btn">
                  {sendState === "reading" || sendState === "sending" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : sendState === "sent" ? <Check className="w-4 h-4 mr-2" /> : <Nfc className="w-4 h-4 mr-2" />}
                  {sendState === "reading" ? __t("Acerca los teléfonos…") : sendState === "sending" ? __t("Enviando…") : sendState === "sent" ? __t("Enviar a otro") : __t("Enviar por toque")}
                </Button>
              )}
              {caps.webNfc && !caps.hce && !(caps.ios && caps.native) && nfcState !== "written" && (
                <Button className="rounded-full bg-white text-black hover:bg-white/90" onClick={startNfc} disabled={nfcState === "waiting"} data-testid="transfer-nfc-btn">
                  {nfcState === "waiting" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Nfc className="w-4 h-4 mr-2" />} {nfcState === "waiting" ? __t("Esperando toque") : __t("Activar NFC")}
                </Button>
              )}
              {nfcState === "written" && <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-4 py-2 text-sm font-semibold"><Check className="w-4 h-4" /> {__t("Listo")}</span>}
              <Button variant="secondary" className="rounded-full bg-white/20 text-white hover:bg-white/30 border-0" onClick={share} data-testid="transfer-share-btn"><Share2 className="w-4 h-4 mr-2" /> {caps.ios ? __t("AirDrop / Compartir") : __t("Compartir")}</Button>
            </div>
          </div>
        </motion.div>

        <div className="flex items-center justify-between gap-2 -mt-2 px-1">
          <button type="button" onClick={() => navigate("/recibir")} className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary" data-testid="transfer-goto-receive"><Download className="w-3.5 h-3.5" /> {__t("¿Vas a recibir? Abre «Recibir tarjeta»")}</button>
          {caps.hce && (
            <button type="button" onClick={startNfc} disabled={nfcState === "waiting"} className="text-[11px] text-muted-foreground underline" data-testid="transfer-write-tag-btn">{nfcState === "waiting" ? __t("Acerca el tag PIUP…") : __t("Grabar en un tag PIUP")}</button>
          )}
        </div>

        {/* QR */}
        <div className="rounded-3xl border bg-card p-5 flex flex-col items-center gap-3" data-testid="transfer-qr-card">
          <div className="flex items-center gap-2 self-start text-sm font-semibold"><QrCode className="w-4 h-4 text-primary" /> {__t("Código QR de transferencia")}</div>
          {transfer ? (
            <motion.img key={transfer.token} src={transfer.qr_code} alt="QR" className="w-52 h-52 rounded-2xl" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} data-testid="transfer-qr-img" />
          ) : <div className="w-52 h-52 rounded-2xl bg-muted animate-pulse" />}
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className={`font-mono font-semibold ${left < 60 ? "text-red-500" : ""}`} data-testid="transfer-countdown">{left > 0 ? `Válido ${mm}:${ss}` : "Expirado"}</span>
            <button onClick={createToken} className="inline-flex items-center gap-1 text-primary font-medium" data-testid="transfer-renew-btn"><RefreshCw className="w-3.5 h-3.5" /> {__t("Renovar")}</button>
          </div>
          <div className="w-full flex gap-2">
            <button onClick={copy} className="flex-1 min-w-0 h-10 rounded-full bg-muted text-xs font-medium flex items-center justify-center gap-1.5 px-3" data-testid="transfer-copy-btn">
              {copied ? <><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" /> {__t("Copiado")}</> : <><Copy className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{transfer?.url?.replace(/^https?:\/\//, "") || "…"}</span></>}
            </button>
          </div>
        </div>

        {/* Received by */}
        <AnimatePresence>
          {receivers.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-3xl border bg-emerald-500/10 border-emerald-500/30 p-4" data-testid="transfer-receivers">
              <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-2"><Check className="w-4 h-4" /> {__t("Guardada por")} {receivers.length} persona{receivers.length > 1 ? "s" : ""}</p>
              <p className="text-xs text-muted-foreground mt-1">{receivers.map((r) => r.name).join(", ")}</p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="rounded-2xl bg-muted/50 p-4 text-[11px] text-muted-foreground leading-relaxed flex gap-3">
          <Smartphone className="w-4 h-4 shrink-0 mt-0.5" />
          <p><b>{__t("Cómo funciona:")}</b> {__t("Android → iPhone o Android: tu teléfono emite la tarjeta y basta un toque. iPhone → Android: quien recibe abre «Recibir tarjeta» y tú tocas «Enviar por toque». iPhone → iPhone: Apple no deja que un iPhone emita NFC, así que se usa AirDrop o el QR. Quien recibe pulsa «Guardar» y la tarjeta queda en su BRUNO.")}</p>
        </div>
      </div>
    </div>
  );
}
