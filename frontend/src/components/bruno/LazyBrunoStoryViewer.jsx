/* Carga diferida de BrunoStoryViewer: su código se descarga la primera vez que se usa, no en el arranque de la app. */
import React, { Suspense, lazy } from "react";

const Impl = lazy(() => import("@/components/bruno/BrunoStoryViewer"));

export default function LazyBrunoStoryViewer(props) {
  return (
    <Suspense fallback={null}>
      <Impl {...props} />
    </Suspense>
  );
}
