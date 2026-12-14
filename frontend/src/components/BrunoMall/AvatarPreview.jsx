// Vista previa del avatar en tiempo real: una burbuja en la esquina del editor que muestra el avatar girando.
// Cada selección (cuerpo, variación, ropa, colores…) se ve al instante.
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AmbientLight, DirectionalLight, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three';
import { makeAvatar } from './people';

export default function AvatarPreview({ style, name = '', label = 'Preview' }) {
  const box = useRef(null);
  const st = useRef(null);
  useEffect(() => {
    const el = box.current; if (!el) return undefined;
    let renderer;
    try { renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); } catch { return undefined; }
    const size = el.clientWidth || 112;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size);
    renderer.outputColorSpace = SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new Scene();
    scene.add(new AmbientLight('#ffffff', 1.3));
    const sun = new DirectionalLight('#ffffff', 2.2); sun.position.set(3, 6, 5); scene.add(sun);
    const rim = new DirectionalLight('#FFB070', 1.1); rim.position.set(-4, 3, -4); scene.add(rim);
    const cam = new PerspectiveCamera(30, 1, 0.1, 50);
    cam.position.set(0, 1.95, 5.6); cam.lookAt(0, 1.6, 0);
    const av = makeAvatar({ name, style });
    av.tag.visible = false;
    av.group.children.forEach((c) => { if (c.isSprite) c.visible = false; });
    scene.add(av.group);
    st.current = av;
    let raf = 0; let last = performance.now(); let alive = true;
    const loop = (now) => {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      av.group.rotation.y += dt * 0.7;
      av.update(dt, false, now);
      renderer.render(scene, cam);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf); av.dispose(); renderer.dispose(); renderer.forceContextLoss?.(); renderer.domElement.remove(); st.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { st.current?.setStyle(style); }, [style]);
  // va al body: los paneles del editor tienen transformaciones que recortarían una burbuja fija
  return createPortal(
    <div className="bml-avprev" aria-label={label} data-testid="aved-preview">
      <div ref={box} className="bml-avprev__gl" />
      <small>{label}</small>
    </div>,
    document.body,
  );
}
