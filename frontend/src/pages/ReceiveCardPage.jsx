import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { isNative, isAndroid, isIOS } from "@/native/capacitor";
import { readTagUrl, parseBrunoLink, startHceEmulation, stopHceEmulation, checkHceSupport } from "@/native/nfcShare";
import { ArrowLeft, Loader2, Nfc, QrCode, RefreshCw, Smartphone, Wifi } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

/** Receptor: /recibir — cualquier teléfono recibe una B-Card por toque NFC o por QR.
 *  · Android: escucha en modo lector (recibe de otro Android que emite). Si quien envía tiene iPhone,
 *    cambia a «emitir» y el iPhone lo lee con «Enviar por toque».
 *  · iPhone: lee al Android que emite, o muestra su QR para que el otro lo escanee con la cámara.
 *  · Todos: el QR de esta pantalla sirve para que cualquier teléfono con BRUNO le envíe su tarjeta. */
export default function ReceiveCardPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const headers = { Authorization: `Bearer ${token}` };
  const [inbox, setInbox] = useState(null);
  const [left, setLeft] = useState(0);
  const [hce, setHce] = useState(false);
  const [mode, setMode] = useState("listen"); // listen (lector) | emit (para iPhone que envía)
  const [status, setStatus] = useState("idle"); // idle | listening | emitting | reading | nfc_off
  const abortRef = useRef(null);
  const seen = useRef(0);
  const android = isNative() && isAndroid();
  const ios = isNative() && isIOS();

  const open = useCallback(async () => {
    try { const r = await axios.post(`${API}/transfer/inbox`, {}, { headers }); setInbox(r.data); seen.current = 0; return r.data; }
    catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo preparar la recepción")); return null; }
  }, [token]); // eslint-disable-line

  useEffect(() => { open(); checkHceSupport().then(setHce); return () => { abortRef.current?.abort(); stopHceEmulation(); }; }, []); // eslint-disable-line

  const go = (link) => {
    if (link?.kind === "card") { abortRef.current?.abort(); stopHceEmulation(); navigate(link.path); return true; }
    if (link?.kind === "inbox") brunoToast.info(__t("Ese teléfono también está esperando recibir"), { description: __t("Uno de los dos debe abrir «Transferir» en su tarjeta.") });
    else brunoToast.error(__t("Eso no es una tarjeta BRUNO"));
    return false;
  };

  // Cuenta atrás + llegada por el buzón (iPhone que tocó, o alguien que escaneó el QR)
  useEffect(() => {
    if (!inbox) return undefined;
    const tick = () => setLeft(Math.max(0, Math.floor((new Date(inbox.expires_at) - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    const poll = setInterval(async () => {
      try {
        const r = await axios.get(`${API}/transfer/inbox/${inbox.token}`, { headers });
        const d = r.data.deliveries || [];
        if (d.length > seen.current) {
          const last = d[d.length - 1]; seen.current = d.length;
          if (navigator.vibrate) navigator.vibrate([40, 30, 40]);
          brunoToast.success(`${last.from?.name || __t("Alguien")} ${__t("te envió su tarjeta")}`);
          abortRef.current?.abort(); stopHceEmulation();
          navigate(`/t/${last.transfer_token}`);
        }
      } catch { /* ignore */ }
    }, 2000);
    return () => { clearInterval(t); clearInterval(poll); };
  }, [inbox]); // eslint-disable-line

  // Android: modo lector continuo, o emitir el buzón para un iPhone
  useEffect(() => {
    if (!android || !inbox) return undefined;
    let alive = true;
    abortRef.current?.abort();
    const ctrl = new AbortController(); abortRef.current = ctrl;
    if (mode === "emit") {
      startHceEmulation(inbox.url).then((ok) => alive && setStatus(ok ? "emitting" : "idle")).catch(() => alive && setStatus("nfc_off"));
      return () => { alive = false; stopHceEmulation(); };
    }
    const loop = async () => {
      setStatus("listening");
      while (alive && !ctrl.signal.aborted) {
        try { const url = await readTagUrl({ signal: ctrl.signal }); if (go(parseBrunoLink(url))) return; }
        catch (e) {
          if (e?.name === "AbortError") return;
          if (String(e?.message).includes("NFC_DISABLED")) { setStatus("nfc_off"); return; }
          await new Promise((r) => setTimeout(r, 600));
        }
      }
    };
    loop();
    return () => { alive = false; ctrl.abort(); };
  }, [android, inbox?.url, mode]); // eslint-disable-line

  const iosRead = async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController(); abortRef.current = ctrl;
    setStatus("reading");
    try { const url = await readTagUrl({ signal: ctrl.signal }); go(parseBrunoLink(url)); }
    catch (e) { if (e?.name !== "AbortError") brunoToast.error(__t("No se leyó el otro teléfono"), { description: __t("Acerca la parte de arriba de los teléfonos o escanea su QR.") }); }
    finally { setStatus("idle"); }
  };

  const mm = String(Math.floor(left / 60)).padStart(2, "0"), ss = String(left % 60).padStart(2, "0");
  const headline = status === "nfc_off" ? __t("Activa el NFC del teléfono")
    : status === "emitting" ? __t("Listo: que el iPhone toque «Enviar por toque»")
    : status === "listening" ? __t("Acerca el teléfono que envía")
    : status === "reading" ? __t("Acerca los teléfonos…")
    : __t("Recibir una B-Card");

  return (
    <div className="min-h-screen bg-background pb-28" data-testid="receive-card-page">
      <div className="sticky top-0 z-20 flex items-center gap-2 px-3 h-14 bg-background/80 backdrop-blur border-b">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => navigate(-1)} data-testid="receive-back-btn"><ArrowLeft className="w-5 h-5" /></Button>
        <h1 className="font-bold text-sm flex-1">{__t("Recibir tarjeta")}</h1>
      </div>
      <div className="max-w-md mx-auto px-4 pt-5 space-y-5">
        <motion.div className="relative rounded-3xl p-6 text-white overflow-hidden shadow-2xl bg-gradient-to-br from-[#FF7000] to-[#FF9A3D]" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          {[0, 1, 2].map((i) => (
            <motion.span key={i} className="absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/40" style={{ width: 110 + i * 90, height: 110 + i * 90 }}
              animate={{ scale: [0.9, 1.12], opacity: [0.5, 0] }} transition={{ repeat: Infinity, duration: 1.8, delay: i * 0.35 }} />
          ))}
          <div className="relative flex flex-col items-center gap-2 pt-2">
            <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 1.6 }} className="grid place-items-center w-16 h-16 rounded-full bg-white/20"><Wifi className="w-8 h-8 rotate-90" /></motion.div>
            <p className="font-bold text-lg leading-tight text-center" data-testid="receive-status">{headline}</p>
            <p className="text-xs text-white/85 text-center">
              {status === "nfc_off" ? __t("Enciende el NFC en los ajustes y vuelve a esta pantalla.")
                : android && mode === "listen" ? __t("Si quien envía tiene Android, que abra «Transferir» en su tarjeta y acerquen la parte de arriba de los teléfonos.")
                : android ? __t("Tu teléfono está emitiendo. En el iPhone, abre «Transferir» en la tarjeta y toca «Enviar por toque».")
                : ios ? __t("Si quien envía tiene Android, toca «Leer teléfono» y acércalos. Si tiene iPhone, que escanee tu QR con la cámara.")
                : __t("Que la otra persona escanee tu QR con la cámara de su teléfono.")}
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {android && (
                <Button className="rounded-full bg-white text-black hover:bg-white/90" onClick={() => setMode((m) => (m === "listen" ? "emit" : "listen"))} data-testid="receive-mode-btn">
                  <Smartphone className="w-4 h-4 mr-2" /> {mode === "listen" ? __t("Quien envía tiene iPhone") : __t("Quien envía tiene Android")}
                </Button>
              )}
              {ios && (
                <Button className="rounded-full bg-white text-black hover:bg-white/90" onClick={iosRead} disabled={status === "reading"} data-testid="receive-ios-read-btn">
                  {status === "reading" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Nfc className="w-4 h-4 mr-2" />} {__t("Leer teléfono")}
                </Button>
              )}
            </div>
          </div>
        </motion.div>

        <div className="rounded-3xl border bg-card p-5 flex flex-col items-center gap-3" data-testid="receive-qr-card">
          <div className="flex items-center gap-2 self-start text-sm font-semibold"><QrCode className="w-4 h-4 text-primary" /> {__t("O que escaneen este QR")}</div>
          {inbox ? <img src={inbox.qr_code} alt="QR" className="w-52 h-52 rounded-2xl" data-testid="receive-qr-img" /> : <div className="w-52 h-52 rounded-2xl bg-muted animate-pulse" />}
          <p className="text-[11px] text-muted-foreground text-center">{__t("Funciona entre cualquier teléfono: quien envía lo escanea con la cámara, elige su tarjeta y te llega aquí.")}</p>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className={`font-mono font-semibold ${left < 60 ? "text-red-500" : ""}`} data-testid="receive-countdown">{left > 0 ? `${__t("Válido")} ${mm}:${ss}` : __t("Expirado")}</span>
            <button onClick={open} className="inline-flex items-center gap-1 text-primary font-medium" data-testid="receive-renew-btn"><RefreshCw className="w-3.5 h-3.5" /> {__t("Renovar")}</button>
          </div>
        </div>
        {hce === false && android && <p className="text-[11px] text-muted-foreground text-center">{__t("Este Android no puede emitir NFC: para recibir de un iPhone usa el QR.")}</p>}
      </div>
    </div>
  );
}
