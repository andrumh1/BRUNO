import React, { Suspense, lazy } from 'react';

let chunk;
/** Start downloading B-Mall 3D early (app idle, or hover/touch on the B-MALL tab). */
export const preloadBrunoMall = () => (chunk ||= import('./BrunoMall'));
const Impl = lazy(preloadBrunoMall);

function Placeholder() {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'radial-gradient(120% 80% at 50% 0%, #3a2614 0%, #1c1c1c 45%, #121212 100%)' }} aria-busy="true">
      <span style={{ width: 46, height: 46, borderRadius: '50%', border: '3px solid #FF7000', borderTopColor: 'transparent', animation: 'bml-spin .8s linear infinite' }} />
      <style>{'@keyframes bml-spin{to{transform:rotate(360deg)}}'}</style>
    </div>
  );
}

export default function LazyBrunoMall(props) {
  return (
    <Suspense fallback={<Placeholder />}>
      <Impl {...props} />
    </Suspense>
  );
}
