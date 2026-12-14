import React, { Suspense, lazy } from 'react';

let chunk;
/** Start downloading the map code early (e.g. when the app is idle, or on hover/touch of the Map tab). */
export const preloadBrunoMap = () => (chunk ||= import('./BrunoMap'));
const BrunoMapImpl = lazy(preloadBrunoMap);

// Shown for the instant the map chunk is downloading: BRUNO graphite with an orange bubble.
function Placeholder() {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: '#1C1C1C' }} aria-busy="true">
      <span style={{ width: 44, height: 44, borderRadius: '50%', border: '3px solid #FF7000', borderTopColor: 'transparent', animation: 'bm-spin .8s linear infinite' }} />
      <style>{'@keyframes bm-spin{to{transform:rotate(360deg)}}'}</style>
    </div>
  );
}

export default function LazyBrunoMap(props) {
  return (
    <Suspense fallback={<Placeholder />}>
      <BrunoMapImpl {...props} />
    </Suspense>
  );
}
