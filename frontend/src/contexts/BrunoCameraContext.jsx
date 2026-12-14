import React, { createContext, useContext, useState, useCallback } from "react";
import BrunoQuickCamera from "@/components/bruno/LazyBrunoQuickCamera";
import BrunoCamera from "@/components/camera/BrunoCamera";

/**
 * Global Camera Context — lets ANY component open the BRUNO camera
 * without each one having to mount its own instance.
 *
 *   const { open } = useBrunoCamera();
 *   open({ onCapture: (file, meta) => { ... }, mode: "both", surface: "story" });
 *
 * surface (dónde se abre): "story" | "reel" | "chat" | "bcard" | "live". Si no se indica, se deduce de mode.
 * La cámara nueva (filtros, efectos, fondos, marcos…) es la de siempre; si el teléfono no la soporta
 * (sin WebGL o sin red la primera vez) se abre la cámara anterior, con la misma firma onCapture(file, meta).
 */

const CameraCtx = createContext({ open: () => {}, close: () => {}, isOpen: false });

const surfaceFor = (opts) => opts.surface || (opts.mode === "video" ? "reel" : opts.mode === "photo" ? "bcard" : "story");

export const BrunoCameraProvider = ({ children }) => {
  const [state, setState] = useState({ open: false, onCapture: null, mode: "both", surface: "story", startWith: undefined, legacy: false, key: 0 });

  const open = useCallback((opts = {}) => {
    setState((s) => ({
      open: true,
      onCapture: opts.onCapture || null,
      onPickMultiple: opts.onPickMultiple || null,
      mode: opts.mode || "both",
      surface: surfaceFor(opts),
      startWith: opts.startWith,
      legacy: false,
      key: s.key + 1,
    }));
  }, []);

  const close = useCallback(() => {
    setState((s) => ({ ...s, open: false }));
  }, []);

  const handleCapture = async (file, meta) => {
    if (state.onCapture) {
      try {
        await state.onCapture(file, meta);
      } catch (_) {
        /* swallow */
      }
    }
    close();
  };

  const handleMultiple = async (files, meta) => {
    if (state.onPickMultiple) { try { await state.onPickMultiple(files, meta); } catch (_) { /* swallow */ } close(); return; }
    if (files[0]) return handleCapture(files[0], { ...meta, type: (files[0].type || "").startsWith("video") ? "video" : "photo" });
    close();
  };

  return (
    <CameraCtx.Provider value={{ open, close, isOpen: state.open }}>
      {children}
      {state.open && !state.legacy && (
        <BrunoCamera
          key={state.key}
          mode={state.surface}
          startWith={state.startWith}
          onCapture={handleCapture}
          onPickMultiple={handleMultiple}
          onClose={close}
          onFail={() => setState((s) => ({ ...s, legacy: true }))}
        />
      )}
      {state.open && state.legacy && <BrunoQuickCamera
        forceLegacy
        open={state.open}
        onClose={close}
        onCapture={handleCapture}
        mode={state.mode}
      />}
    </CameraCtx.Provider>
  );
};

export const useBrunoCamera = () => useContext(CameraCtx);
