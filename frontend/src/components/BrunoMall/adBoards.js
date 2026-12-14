// B-Mall 3D · vallas publicitarias y cuadros.
// Cada valla/cuadro muestra, en este orden:
//   1) publicidad pagada en B-Promotion (imagen o video) → al tocar: entrar a la tienda, chatear, abrir un sitio web o comprar el producto;
//   2) si no hay publicidad activa: una obra de arte famosa (dominio público) o, rotando, los productos que viste
//      o guardaste, como recordatorio para comprarlos rápido.
// Las texturas son de lienzo (una por valla) y se redibujan solo al cambiar de contenido (cada ~12 s).
import {
  BoxGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector3, VideoTexture,
} from 'three';

const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const base = () => { try { return new URL(`${process.env.PUBLIC_URL || ''}/models/bmall/art/`, document.baseURI).href; } catch { return '/models/bmall/art/'; } };
// Obras de dominio público (autores fallecidos hace más de 70 años, obras anteriores a 1929)
export const ARTWORKS = [
  { id: 'starry_night', title: 'La noche estrellada', titleEn: 'The Starry Night', artist: 'Vincent van Gogh', year: '1889' },
  { id: 'wave', title: 'La gran ola de Kanagawa', titleEn: 'The Great Wave off Kanagawa', artist: 'Katsushika Hokusai', year: '1831' },
  { id: 'the_scream', title: 'El grito', titleEn: 'The Scream', artist: 'Edvard Munch', year: '1893' },
  { id: 'shipwreck', title: 'El naufragio del Minotauro', titleEn: 'The Wreck of a Transport Ship', artist: 'J. M. W. Turner', year: '1810' },
].map((a) => ({ ...a, kind: 'art', src: `${base()}${a.id}.webp` }));

const imgCache = new Map();
function loadImg(src, cb) {
  if (!src) return null;
  let e = imgCache.get(src);
  if (!e) {
    e = { img: new Image(), ok: false, cbs: [] };
    e.img.crossOrigin = 'anonymous';
    e.img.onload = () => { e.ok = true; e.cbs.splice(0).forEach((f) => f()); };
    e.img.onerror = () => { e.bad = true; e.cbs.length = 0; };
    e.img.src = src;
    imgCache.set(src, e);
  }
  if (e.ok) return e.img;
  if (!e.bad && cb) e.cbs.push(cb);
  return null;
}

function cover(x, img, X, Y, W, H) {
  const r = Math.max(W / img.width, H / img.height);
  const w = img.width * r;
  const h = img.height * r;
  x.save();
  x.beginPath(); x.rect(X, Y, W, H); x.clip();
  x.drawImage(img, X + (W - w) / 2, Y + (H - h) / 2, w, h);
  x.restore();
}

// La publicidad se ve COMPLETA: la imagen se ajusta a la pantalla sin recortes y el espacio sobrante se rellena con
// la misma imagen desenfocada (como en las pantallas reales), así no se pierde información de lo que se anuncia.
function contain(x, img, X, Y, W, H) {
  x.save();
  x.beginPath(); x.rect(X, Y, W, H); x.clip();
  x.filter = 'blur(18px) brightness(0.55)';
  cover(x, img, X - 30, Y - 30, W + 60, H + 60);
  x.filter = 'none';
  const r = Math.min(W / img.width, H / img.height);
  const w = img.width * r;
  const h = img.height * r;
  x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 18;
  x.drawImage(img, X + (W - w) / 2, Y + (H - h) / 2, w, h);
  x.restore();
}

function fitText(x, text, max, weight, size, min = 14) {
  let s = size;
  x.font = `${weight} ${s}px ${FONT}`;
  while (x.measureText(text).width > max && s > min) { s -= 2; x.font = `${weight} ${s}px ${FONT}`; }
  if (x.measureText(text).width > max) { let t = text; while (t.length > 3 && x.measureText(`${t}…`).width > max) t = t.slice(0, -1); return `${t}…`; }
  return text;
}

function draw(board, labels) {
  const { canvas: c, content: k } = board;
  const x = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  const art = k?.kind === 'art';
  const pad = art ? 26 : 14;
  // marco: dorado para obras, grafito con borde naranja para anuncios y recordatorios
  if (art) {
    const g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#8A6A2F'); g.addColorStop(0.5, '#E2C27A'); g.addColorStop(1, '#7A5B26');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = '#2A2219'; x.fillRect(pad - 6, pad - 6, W - 2 * pad + 12, H - 2 * pad + 12);
  } else {
    // vidrio: sin color sólido, apenas un tinte claro con canto brillante (se ve el mall a través)
    x.clearRect(0, 0, W, H);
    const gl = x.createLinearGradient(0, 0, 0, H);
    gl.addColorStop(0, 'rgba(255,255,255,.10)'); gl.addColorStop(1, 'rgba(200,225,255,.05)');
    x.fillStyle = gl; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 4; x.strokeRect(2, 2, W - 4, H - 4);
  }
  const capH = art ? 0 : Math.round(H * 0.17);
  const img = k ? loadImg(k.image || k.src, () => { draw(board, labels); board.tex.needsUpdate = true; }) : null;
  if (img) { if (!art) x.globalAlpha = 0.8; (art ? cover : contain)(x, img, pad, pad, W - 2 * pad, H - 2 * pad - capH); x.globalAlpha = 1; } // anuncio impreso sobre el vidrio: se transparenta
  else {
    const g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, 'rgba(255,255,255,.08)'); g.addColorStop(1, 'rgba(255,112,0,.22)');
    x.fillStyle = g; x.fillRect(pad, pad, W - 2 * pad, H - 2 * pad - capH);
    x.fillStyle = 'rgba(255,255,255,.92)'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(fitText(x, k?.title || 'B-Mall', W - 80, 800, 46), W / 2, (H - capH) / 2);
  }
  if (art) {
    // cartela del museo
    const t = labels.lang === 'en' ? (k.titleEn || k.title) : k.title;
    const bw = Math.min(W * 0.62, 420);
    x.fillStyle = 'rgba(250,246,238,.94)'; x.beginPath(); x.roundRect(W - bw - pad - 10, H - pad - 64, bw, 54, 10); x.fill();
    x.fillStyle = '#2A2219'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.fillText(fitText(x, t, bw - 24, 800, 20), W - bw - pad + 2, H - pad - 40);
    x.fillStyle = '#6B5B45'; x.fillText(fitText(x, `${k.artist} · ${k.year}`, bw - 24, 600, 16), W - bw - pad + 2, H - pad - 18);
    return;
  }
  // franja inferior: qué es y qué pasa al tocar
  const y0 = H - capH - 6;
  x.fillStyle = 'rgba(12,11,10,.42)'; x.fillRect(0, y0, W, capH);
  const tag = k?.kind === 'ad' ? (labels.sponsored || 'Sponsored') : (labels.seen || 'You viewed this');
  x.textAlign = 'left'; x.textBaseline = 'middle';
  x.font = `800 ${Math.round(capH * 0.22)}px ${FONT}`;
  const tw = x.measureText(tag).width + 26;
  x.fillStyle = k?.kind === 'ad' ? '#FF7000' : '#2FA4A0';
  x.beginPath(); x.roundRect(16, y0 + capH * 0.16, tw, capH * 0.34, capH * 0.17); x.fill();
  x.fillStyle = '#fff'; x.fillText(tag, 29, y0 + capH * 0.33);
  x.fillStyle = '#FFF4E6';
  x.fillText(fitText(x, k?.title || '', W - tw - 60, 700, Math.round(capH * 0.26)), tw + 30, y0 + capH * 0.33);
  const cta = k?.cta || (k?.kind === 'product' ? labels.buyNow : labels.tapOpen) || '';
  const price = k?.priceLabel ? `${k.priceLabel}  ·  ` : '';
  x.fillStyle = '#FFB070';
  x.fillText(fitText(x, `${price}${cta} ↗`, W - 40, 700, Math.round(capH * 0.22)), 18, y0 + capH * 0.74);
  glassSheen(x, W, H);
}

// reflejo de vidrio: dos franjas diagonales suaves y un brillo en el canto superior
function glassSheen(x, W, H) {
  x.save();
  x.globalCompositeOperation = 'lighter';
  const band = (from, width, a) => {
    const g = x.createLinearGradient(W * from, 0, W * (from + width), H * 0.6);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  };
  band(-0.1, 0.45, 0.16); band(0.45, 0.22, 0.09);
  const top = x.createLinearGradient(0, 0, 0, H * 0.12);
  top.addColorStop(0, 'rgba(255,255,255,.22)'); top.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = top; x.fillRect(0, 0, W, H * 0.12);
  x.restore();
}

export function createBoards({ labels = {} } = {}) {
  const boards = [];
  const shared = {
    post: new BoxGeometry(0.16, 1, 0.16).translate(0, 0.5, 0),
    postMat: new MeshStandardMaterial({ color: '#2B2A29', roughness: 0.4, metalness: 0.6 }),
    back: new MeshStandardMaterial({ color: '#1B1A19', roughness: 0.6, metalness: 0.2 }),
    glass: new MeshStandardMaterial({ color: '#d6ecff', roughness: 0.04, metalness: 0.85, transparent: true, opacity: 0.14, depthWrite: false }),
  };
  let L = labels;
  const _v = new Vector3();

  /** Nueva valla/cuadro. place: 'aisle' (fondo del pasillo) · 'wall' (cuadro sobre las vitrinas) · 'exterior' (fachada de la torre). */
  function add(parent, { place, floorIdx = -1, w, h, x, y, z, rotY = 0, stand = false, fixed = false }) {
    const ratio = h / w;
    const canvas = document.createElement('canvas');
    canvas.width = place === 'exterior' ? 768 : 1024; // más resolución: texto y producto nítidos
    canvas.height = Math.round(canvas.width * ratio);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    const mat = new MeshBasicMaterial({ map: tex, side: DoubleSide, toneMapped: false, transparent: true, depthWrite: false });
    const g = new Group();
    const face = new Mesh(new PlaneGeometry(w, h), mat);
    face.position.z = 0.07;
    const backing = new Mesh(new BoxGeometry(w + 0.18, h + 0.18, 0.12), shared.back);
    g.add(backing, face);
    // dentro del mall: cuadros flotantes sin palos que giran en su sitio para mirar siempre al que camina
    const floating = place !== 'exterior' && !fixed; // las vallas de los estantes van fijas a su lado
    if (stand && !floating) for (const sx of [-1, 1]) { const p = new Mesh(shared.post, shared.postMat); p.scale.y = y - h / 2; p.position.set(sx * (w / 2 - 0.4), -y, 0); g.add(p); }
    const fwd = floating && place === 'wall' ? 0.45 : 0; // un poco despegado de la fachada para girar libre
    g.position.set(x + Math.sin(rotY) * fwd, y, z + Math.cos(rotY) * fwd);
    g.rotation.y = rotY;
    g.userData.float = floating ? { y, phase: Math.random() * 6.28, yaw: rotY } : null;
    parent.add(g);
    const b = { place, floorIdx, group: g, face, backing, mat, tex, canvas, content: null, key: '', video: null };
    face.userData = { board: b };
    boards.push(b);
    return b;
  }

  function setContent(b, content) {
    const key = content ? `${content.kind}:${content.id}` : '';
    if (key === b.key) return;
    b.key = key;
    b.content = content;
    b.backing.material = content?.kind === 'art' ? shared.back : shared.glass; // anuncios: vidrio; obras: marco sólido
    if (b.video) { b.video.pause(); b.video.removeAttribute('src'); b.video.load(); b.vtex?.dispose(); b.video = null; b.vtex = null; }
    if (content?.video) {
      const v = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, playsInline: true, crossOrigin: 'anonymous', src: content.video });
      v.setAttribute('playsinline', '');
      b.video = v;
      b.vtex = new VideoTexture(v);
      b.vtex.colorSpace = SRGBColorSpace;
      b.mat.map = b.vtex;
    } else {
      b.mat.map = b.tex;
      draw(b, L);
      b.tex.needsUpdate = true;
    }
    b.mat.needsUpdate = true;
  }

  // Reparte el contenido: anuncios del lugar → si no, obras y recordatorios alternando, con desfase por valla
  let pool = { ads: [], reminders: [] };
  let turn = 0;
  function assign() {
    const byPlace = (p) => pool.ads.filter((a) => !a.placements?.length || a.placements.includes(p));
    const fallback = [];
    const rem = pool.reminders;
    ARTWORKS.forEach((a, i) => { fallback.push(a); if (rem[i]) fallback.push(rem[i]); });
    rem.slice(ARTWORKS.length).forEach((r) => fallback.push(r));
    // cada anuncio ocupa hasta 2 vallas/cuadros por tipo de lugar (rotando); los demás muestran arte o recordatorios
    const used = {};
    const order = boards.map((b, i) => i).sort((p, q) => ((p + turn * 3) % boards.length) - ((q + turn * 3) % boards.length));
    const pick = {};
    for (const i of order) {
      const b = boards[i];
      const ads = byPlace(b.place);
      const n = used[b.place] || 0;
      if (ads.length && n < ads.length * 2) { pick[i] = ads[(n + turn) % ads.length]; used[b.place] = n + 1; }
    }
    boards.forEach((b, i) => {
      // los recordatorios de productos no van en la fachada exterior (es un espacio de marca)
      const fb = b.place === 'exterior' ? ARTWORKS : fallback;
      setContent(b, pick[i] || (fb.length ? fb[(i + turn) % fb.length] : null));
    });
  }
  return {
    boards,
    add,
    get meshes() { return boards.map((b) => b.face); },
    setPool(p) { pool = { ads: p.ads || pool.ads, reminders: p.reminders || pool.reminders }; for (const b of boards) b.key = ''; assign(); },
    setLabels(l) { L = l; for (const b of boards) b.key = ''; assign(); },
    rotate() { turn++; assign(); },
    /** videos solo cuando la valla se ve (ahorra batería) */
    tick(camera, t = 0, focus = null) {
      if (camera) {
        // un cuadro que queda entre la cámara y tu personaje se vuelve casi transparente (no te tapa)
        if (focus) {
          const toMe = focus.clone().sub(camera.position); const dMe = toMe.length(); toMe.normalize();
          for (const b of boards) {
            if (!b.group.userData.float) continue;
            const wp = b.group.getWorldPosition(_v).sub(camera.position);
            const d = wp.length();
            const block = d < dMe && wp.normalize().dot(toMe) > Math.cos(Math.atan2(1.8, Math.max(d, 0.5)));
            const want = block ? 0.18 : 1;
            b.mat.transparent = true;
            b.mat.opacity += (want - b.mat.opacity) * 0.2;
            b.backing.visible = b.mat.opacity > 0.9;
          }
        }
        for (const b of boards) {
          const f = b.group.userData.float;
          if (!f || b.group.parent?.visible === false || !b.group.visible) continue;
          const wp = b.group.getWorldPosition(_v);
          const want = Math.atan2(camera.position.x - wp.x, camera.position.z - wp.z) - (b.group.parent?.rotation.y || 0);
          let d = want - f.yaw;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          f.yaw += d * 0.12; // gira suave, sin moverse del lugar
          b.group.rotation.y = f.yaw;
          b.group.position.y = f.y + Math.sin(t * 1.3 + f.phase) * 0.06;
        }
      }
      for (const b of boards) if (b.video) { const on = b.group.parent?.visible !== false && b.group.visible; if (on && b.video.paused) b.video.play().catch(() => {}); else if (!on && !b.video.paused) b.video.pause(); } },
    clear() {
      for (const b of boards) { b.video?.pause(); b.vtex?.dispose(); b.tex.dispose(); b.mat.dispose(); b.face.geometry.dispose(); b.group.children[0].geometry.dispose(); b.group.parent?.remove(b.group); }
      boards.length = 0;
    },
    dispose() { this.clear(); shared.post.dispose(); shared.postMat.dispose(); shared.back.dispose(); },
  };
}
