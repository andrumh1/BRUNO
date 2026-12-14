/* eslint-disable react-hooks/exhaustive-deps */
import { useCallback, useEffect, useRef, useState } from "react";
import Daily from "@daily-co/daily-js";

/**
 * useDailyLive — transporte de audio/video del live sobre Daily.co (SFU).
 *  host:   publica cámara + micrófono (token owner, canSend).
 *  viewer: solo recibe (token canSend=false) → remoteStream del anfitrión.
 * Expone estado de red para mostrar "Reconectando…" y controles de dispositivos.
 */
// Varias conexiones a la vez (p. ej. la sala del rival en una batalla): cada una tiene su clave y solo reemplaza a la suya.
const CALLS = {};
export function useDailyLive({ url, token, role, hostId, enabled = true, inputStream = null, key = "main", audioOnly = false }) {
  // inputStream: video+audio ya procesados por la cámara BRUNO (filtros/efectos). Si llega, Daily transmite eso en vez de abrir la cámara.
  const inputRef = useRef(inputStream);
  inputRef.current = inputStream;
  const callRef = useRef(null);
  const [state, setState] = useState("idle"); // idle | connecting | connected | interrupted | left | error
  const [quality, setQuality] = useState("good");
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [participants, setParticipants] = useState(0);
  const [devices, setDevices] = useState({ cameras: [], mics: [] });
  const [error, setError] = useState(null);
  const [remoteParticipants, setRemoteParticipants] = useState([]); // invitados (y anfitrión si soy invitado)
  // B-Gamer: proyección de pantalla (partida) con su sonido; la cámara del anfitrión queda como recuadro aparte
  const [screenOn, setScreenOn] = useState(false);
  const [remoteCamStream, setRemoteCamStream] = useState(null);
  const publish = role === "host" || role === "guest";

  const syncTracks = useCallback(() => {
    const call = callRef.current; if (!call) return;
    const all = call.participants();
    setParticipants(Object.keys(all).length);
    const local = all.local;
    // invitados con cámara y comentaristas de solo voz (sin pista de video)
    setRemoteParticipants(Object.values(all).filter((p) => !p.local && p.user_id !== hostId && !String(p.user_id || "").startsWith("battle-") && (p.tracks?.video?.persistentTrack || p.tracks?.audio?.persistentTrack)).map((p) => {
      const v = p.tracks?.video?.state === "playable" || p.tracks?.video?.state === "loading" ? p.tracks.video.persistentTrack : null;
      return { id: p.user_id || p.session_id, name: p.user_name, hasVideo: !!v, stream: new MediaStream([v, p.tracks?.audio?.persistentTrack].filter(Boolean)) };
    }));
    if (publish && local) {
      const scr = local.tracks?.screenVideo?.persistentTrack;
      setScreenOn(Boolean(scr && local.tracks?.screenVideo?.state !== "off"));
      const tracks = (scr ? [scr, local.tracks?.screenAudio?.persistentTrack, local.tracks?.audio?.persistentTrack] : [local.tracks?.video?.persistentTrack, local.tracks?.audio?.persistentTrack]).filter(Boolean);
      setLocalStream((prev) => (prev && tracks.every((t) => prev.getTracks().includes(t)) && prev.getTracks().length === tracks.length ? prev : tracks.length ? new MediaStream(tracks) : null));
    }
    if (role !== "host") {
      const host = Object.values(all).find((p) => !p.local && (p.user_id === hostId || p.owner));
      const scr = host?.tracks?.screenVideo?.state === "playable" ? host.tracks.screenVideo.persistentTrack : null;
      // con pantalla: se ve la partida (con su sonido) y la cámara va en un recuadro
      const tracks = host ? (scr ? [scr, host.tracks?.screenAudio?.persistentTrack, host.tracks?.audio?.persistentTrack] : [host.tracks?.video?.persistentTrack, host.tracks?.audio?.persistentTrack]).filter(Boolean) : [];
      const cam = scr && host.tracks?.video?.state === "playable" ? host.tracks.video.persistentTrack : null;
      setRemoteCamStream((prev) => (cam ? (prev && prev.getVideoTracks()[0] === cam ? prev : new MediaStream([cam])) : null));
      setRemoteStream((prev) => (prev && tracks.length && tracks.every((t) => prev.getTracks().includes(t)) && prev.getTracks().length === tracks.length ? prev : tracks.length ? new MediaStream(tracks) : null));
    }
  }, [role, hostId]);

  useEffect(() => {
    if (!enabled || !url || !token) return;
    let destroyed = false;
    let call = null;
    (async () => {
      // Daily permite una sola instancia: si quedó una viva (reload, re-render rápido) la cerramos antes de crear otra.
      const prev = CALLS[key] || (key === "main" && !Object.keys(CALLS).length ? Daily.getCallInstance?.() : null);
      if (prev) { try { await prev.leave(); } catch (_) { /* ignore */ } try { await prev.destroy(); } catch (_) { /* ignore */ } delete CALLS[key]; }
      if (destroyed) return;
      const custom = publish ? inputRef.current : null;
      const cv = custom?.getVideoTracks?.()[0]; const ca = custom?.getAudioTracks?.()[0];
      call = Daily.createCallObject({ subscribeToTracksAutomatically: true, allowMultipleCallInstances: true, ...(cv ? { videoSource: cv } : {}), ...(ca ? { audioSource: ca } : {}) });
      callRef.current = call; CALLS[key] = call;
      setState("connecting"); setError(null);
      call.on("joined-meeting", () => { setState("connected"); syncTracks(); if (publish) call.enumerateDevices().then((d) => setDevices({ cameras: d.devices.filter((x) => x.kind === "videoinput"), mics: d.devices.filter((x) => x.kind === "audioinput") })).catch(() => {}); })
        .on("participant-joined", syncTracks).on("participant-updated", syncTracks).on("participant-left", syncTracks).on("track-started", syncTracks).on("track-stopped", syncTracks)
        .on("network-connection", (e) => { if (e.event === "interrupted") setState("interrupted"); else if (e.event === "connected") setState("connected"); })
        .on("network-quality-change", (e) => setQuality(e.threshold || e.networkState || "good"))
        .on("left-meeting", () => setState("left"))
        .on("error", (e) => { setState("error"); setError(e?.errorMsg || "Error de conexión con el servidor de video"); })
        .on("camera-error", (e) => setError(e?.errorMsg?.errorMsg || "No se pudo acceder a la cámara o el micrófono"));
      call.join({ url, token, startVideoOff: !publish || audioOnly, startAudioOff: !publish }).catch((e) => { if (!destroyed) { setState("error"); setError(e?.message || "No se pudo conectar"); } });
    })();
    return () => { destroyed = true; callRef.current = null; if (call) { if (CALLS[key] === call) delete CALLS[key]; call.leave().catch(() => {}).finally(() => call.destroy()); } };
  }, [url, token, role, enabled]);

  const setMic = useCallback((on) => callRef.current?.setLocalAudio(on), []);
  /** Cambia en caliente el video/audio transmitido por otro stream (la cámara BRUNO lo rehízo, p. ej. al girar la cámara). */
  const setInputStream = useCallback(async (stream) => {
    const call = callRef.current; if (!call || !stream) return;
    const v = stream.getVideoTracks()[0]; const a = stream.getAudioTracks()[0];
    try { await call.setInputDevicesAsync({ ...(v ? { videoSource: v } : {}), ...(a ? { audioSource: a } : {}) }); } catch (_) { /* ignore */ }
  }, []);
  const setCam = useCallback((on) => callRef.current?.setLocalVideo(on), []);
  const cycleCamera = useCallback(async () => { if (filterRef.current) { const cur = filterRef.current; filterRef.current = null; cur.comp.stop(); cur.stream.getTracks().forEach((t) => t.stop()); try { await callRef.current?.setInputDevicesAsync({ videoSource: true }); } catch (_) { /* ignore */ } } return callRef.current?.cycleCamera({ preferDifferentFacingMode: true }); }, []); // girar la cámara quita el filtro (se vuelve a elegir)
  const setVideoDevice = useCallback((videoDeviceId) => callRef.current?.setInputDevicesAsync({ videoDeviceId }), []);
  const setAudioDevice = useCallback((audioDeviceId) => callRef.current?.setInputDevicesAsync({ audioDeviceId }), []);

  /** Filtro de cámara EN EL VIDEO TRANSMITIDO (lo ven los espectadores): la cámara pasa por un canvas con el filtro y Daily envía ese video.
   *  css "" = sin filtro (vuelve la cámara original). Si el navegador no puede componer, devuelve false y no cambia nada. */
  const filterRef = useRef(null); // { comp, stream, video, deviceId }
  const setFilter = useCallback(async (css) => {
    const call = callRef.current;
    if (!call) return false;
    const cur = filterRef.current;
    if (!css) {
      if (!cur) return true;
      filterRef.current = null;
      try { await call.setInputDevicesAsync(cur.deviceId ? { videoDeviceId: cur.deviceId } : { videoSource: true }); } catch (_) { /* ignore */ }
      cur.comp.stop(); cur.stream.getTracks().forEach((t) => t.stop());
      return true;
    }
    if (cur) { cur.comp.setFilter(css); return true; }
    const { canComposite, startCompositor } = await import("@/lib/filterCompositor");
    if (!canComposite()) return false;
    const local = call.participants()?.local;
    const deviceId = local?.tracks?.video?.persistentTrack?.getSettings?.().deviceId;
    const stream = await navigator.mediaDevices.getUserMedia({ video: deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } } : { facingMode: "user" }, audio: false });
    const video = document.createElement("video");
    video.muted = true; video.playsInline = true; video.srcObject = stream;
    await video.play().catch(() => {});
    await new Promise((r) => { if (video.videoWidth) r(); else video.onloadedmetadata = () => r(); setTimeout(r, 1500); });
    const comp = startCompositor({ video, filter: css, fps: 30 });
    if (!comp.filterSupported) { comp.stop(); stream.getTracks().forEach((t) => t.stop()); return false; }
    await call.setInputDevicesAsync({ videoSource: comp.stream.getVideoTracks()[0] });
    filterRef.current = { comp, stream, video, deviceId };
    return true;
  }, []);
  useEffect(() => () => { const cur = filterRef.current; if (cur) { cur.comp.stop(); cur.stream.getTracks().forEach((t) => t.stop()); filterRef.current = null; } }, [url, token]);

  /** Proyectar la pantalla (juego) con su sonido, sin retraso: alta tasa de cuadros y envío optimizado para movimiento. */
  const startScreen = useCallback(async () => {
    const call = callRef.current;
    if (!call) throw new Error("not-connected");
    await call.startScreenShare({
      displayMediaOptions: { video: { frameRate: { ideal: 60, max: 60 }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, systemAudio: "include", selfBrowserSurface: "exclude", surfaceSwitching: "include", preferCurrentTab: false },
      screenVideoSendSettings: "motion-optimized",
    });
  }, []);
  const stopScreen = useCallback(() => { callRef.current?.stopScreenShare(); }, []);

  return { state, quality, error, setFilter, setInputStream, localStream, remoteStream, remoteCamStream, remoteParticipants, participants, devices, setMic, setCam, cycleCamera, setVideoDevice, setAudioDevice, screenOn, startScreen, stopScreen };
}
