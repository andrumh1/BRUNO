/* Vista previa 3D en vivo del local en el B-Mall: el mismo modelo que se ve en el centro comercial,
   con la fachada por sector, el diseño interior, los materiales, el mobiliario y el color elegidos.
   Gira sola; se puede girar con el dedo. */
import React, { useEffect, useRef } from "react";
import { ACESFilmicToneMapping, AmbientLight, CircleGeometry, DirectionalLight, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, WebGLRenderer } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildStorefront } from "@/components/BrunoMall/storefront";

export default function StorePreview3D({ name, space, className = "", testid = "store-preview-3d" }) {
  const box = useRef(null);
  const api = useRef(null);
  useEffect(() => {
    const el = box.current; if (!el) return undefined;
    let renderer;
    try { renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }); } catch { return undefined; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    const scene = new Scene();
    const pm = new PMREMGenerator(renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.add(new AmbientLight("#fff4e6", 0.6));
    const sun = new DirectionalLight("#fff1dc", 1.6); sun.position.set(5, 8, 7); scene.add(sun);
    const floorM = new MeshStandardMaterial({ color: "#E9DFD2", roughness: 0.7 });
    const floorG = new CircleGeometry(9, 48).rotateX(-Math.PI / 2);
    const floor = new Mesh(floorG, floorM); floor.position.y = -0.01; scene.add(floor);
    const cam = new PerspectiveCamera(34, 1, 0.1, 100);
    const pivot = new Group(); scene.add(pivot);
    let front = null;
    const build = (n, sp) => {
      if (front) { pivot.remove(front.group); front.dispose(); }
      front = buildStorefront({ id: "preview", name: n || "Mi tienda", space: sp || {}, sector: sp?.sector || undefined });
      front.group.position.z = 1.25; // centra el módulo (la fachada mira al frente)
      front.setNear(true);
      pivot.add(front.group);
    };
    api.current = { build };
    build(name, space);
    let yaw = -0.45; let t0 = -0.8; let drag = null; let last = performance.now(); let raf = 0; let alive = true; let idle = 0;
    const resize = () => { const w = el.clientWidth || 320; const h = el.clientHeight || 220; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); const far = cam.aspect < 1.2 ? 15.5 : 13.5; cam.position.set(0, 3.9, far); cam.lookAt(0, 1.75, 0); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);
    const down = (e) => { drag = { x: e.clientX, yaw }; idle = 0; el.setPointerCapture?.(e.pointerId); };
    const move = (e) => { if (drag) yaw = Math.max(-1.3, Math.min(1.3, drag.yaw + (e.clientX - drag.x) * 0.012)); };
    const up = () => { drag = null; };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    const loop = (now) => {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      // se mece mostrando la fachada y los costados (nunca la parte de atrás); con el dedo se gira libre
      if (!drag) { idle += dt; if (idle > 1.5) { t0 += dt * 0.45; yaw += (Math.sin(t0) * 0.6 - yaw) * Math.min(1, dt * 2); } }
      pivot.rotation.y = yaw;
      front?.update(now / 1000, dt);
      renderer.render(scene, cam);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false; cancelAnimationFrame(raf); ro.disconnect();
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      front?.dispose(); floorG.dispose(); floorM.dispose(); env.dispose(); pm.dispose(); renderer.dispose(); renderer.forceContextLoss?.(); renderer.domElement.remove();
    };
  }, []);
  const key = JSON.stringify([name, space?.sector, space?.design, space?.material, space?.furniture, space?.accent]);
  useEffect(() => { api.current?.build(name, space); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={box} className={`touch-pan-y cursor-grab ${className}`} data-testid={testid} />;
}
