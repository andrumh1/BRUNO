/* Puerta única a la cámara con la firma de siempre ({ open, onClose, onCapture(file, meta), mode }).
   Abre la cámara BRUNO nueva (filtros, efectos, fondos, marcos…); si el teléfono no la soporta (sin WebGL,
   o sin red la primera vez) abre la cámara anterior, que se descarga solo en ese caso.
   surface: "story" | "reel" | "chat" | "bcard" — dónde se abre (si no, se deduce de mode). */
import React, { Suspense, lazy, useEffect, useState } from "react";
import BrunoCamera from "@/components/camera/BrunoCamera";

const Impl = lazy(() => import("@/components/bruno/BrunoQuickCamera"));

export default function LazyBrunoQuickCamera({ forceLegacy = false, surface, startWith, ...props }) {
  const [legacy, setLegacy] = useState(forceLegacy);
  useEffect(() => { if (!props.open) setLegacy(forceLegacy); }, [props.open, forceLegacy]);
  if (!props.open) return null;
  if (!legacy) {
    const mode = surface || (props.mode === "video" ? "reel" : props.mode === "photo" ? "bcard" : "story");
    return (
      <BrunoCamera
        mode={mode}
        startWith={startWith}
        onCapture={(file, meta) => props.onCapture?.(file, meta)}
        onClose={() => props.onClose?.()}
        onFail={() => setLegacy(true)}
      />
    );
  }
  return (
    <Suspense fallback={null}>
      <Impl {...props} />
    </Suspense>
  );
}
