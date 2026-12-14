// People in B-Mall 3D: the avatar you walk with, other users (live presence) and,
// for demos only, simulated visitors. Avatars are small BRUNO characters that every
// user customises: colour, outfit, accessory, dog ears, face (photo, initials or emoji).
// They speak in 3D speech bubbles and play emotes (wave, happy, dance, heart).
import {
  MathUtils,
  BoxGeometry, CanvasTexture, CapsuleGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, RingGeometry, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector2,
} from 'three';
import { applyPbr } from './materials';
import { avatarParts, onAvatarParts } from './avatarModels';
import { WINGS, buildWings } from './wings';
import { BODIES, VARIANTS_BY_BODY, HAIRS, TOPS, BOTTOMS, SHOES, HEADWEAR, BACKS, HANDS, FXS, EYES, okHex, buildLook, lookFace, skinMat } from './avatarLook';
export * from './avatarLook';
export { WINGS, PREMIUM_WINGS } from './wings';

const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
export const PALETTE = ['#E8731F', '#FF7000', '#3B82F6', '#22A06B', '#EC4899', '#8B5CF6', '#F59E0B', '#0EA5E9', '#E11D48', '#333333', '#F5E8D5'];
export const ACCESSORIES = HEADWEAR; // clásicos (goggles, cap, headphones, crown) + nuevos
export const OUTFITS = TOPS;
export const FACES = ['simple', 'photo', 'initials', '😀', '😎', '🤩', '🐶'];
export const SKINS = ['#E9B48A', '#F3CFAE', '#C98B5E', '#8D5A3B'];
// Avatar por defecto (referencia de lanzamiento): persona low-poly con sudadera naranja, pantalón grafito y cara simple.
export const DEFAULT_STYLE = { color: '#E8731F', outfit: 'hoodie', acc: 'none', ears: false, face: 'simple', skin: '#E9B48A', wings: 'none',
  body: 'hombre', hair: 'corto', hairColor: '#3A2A20', bottom: 'pantalon', pants: '#333333', shoes: 'tenis', shoeColor: '#2E2E2E', eyes: '#5A3A26', back: 'none', hand: 'none', fx: 'none', accent: '#FF7000' };

/** Keep only known values: avatar styles come from other users and are untrusted. */
export function cleanStyle(s = {}) {
  const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
  return {
    color: hex(s.color, DEFAULT_STYLE.color),
    outfit: OUTFITS.includes(s.outfit) ? s.outfit : DEFAULT_STYLE.outfit,
    acc: ACCESSORIES.includes(s.acc) ? s.acc : 'none',
    ears: Boolean(s.ears),
    face: FACES.includes(s.face) ? s.face : DEFAULT_STYLE.face,
    skin: okHex(s.skin, DEFAULT_STYLE.skin), // humanos, extraterrestres, robots y felinos tienen sus propios tonos
    wings: WINGS.includes(s.wings) ? s.wings : 'none', // alas premium (se despliegan al flotar)
    body: BODIES.includes(s.body) ? s.body : 'hombre',
    variant: (VARIANTS_BY_BODY[BODIES.includes(s.body) ? s.body : 'hombre'] || []).includes(s.variant) ? s.variant : (VARIANTS_BY_BODY[BODIES.includes(s.body) ? s.body : 'hombre'] || ['normal'])[0],
    hair: HAIRS.includes(s.hair) ? s.hair : 'corto',
    hairColor: okHex(s.hairColor, DEFAULT_STYLE.hairColor),
    bottom: BOTTOMS.includes(s.bottom) ? s.bottom : 'pantalon',
    pants: okHex(s.pants, DEFAULT_STYLE.pants),
    shoes: SHOES.includes(s.shoes) ? s.shoes : 'tenis',
    shoeColor: okHex(s.shoeColor, DEFAULT_STYLE.shoeColor),
    eyes: EYES.includes(s.eyes) ? s.eyes : DEFAULT_STYLE.eyes,
    back: BACKS.includes(s.back) ? s.back : 'none',
    hand: HANDS.includes(s.hand) ? s.hand : 'none',
    fx: FXS.includes(s.fx) ? s.fx : 'none',
    accent: okHex(s.accent, DEFAULT_STYLE.accent),
  };
}

const geo = {};
function G() {
  if (geo.body) return geo;
  geo.body = new CapsuleGeometry(0.42, 0.55, 4, 12);
  geo.head = new SphereGeometry(0.46, 20, 14);
  geo.hood = new SphereGeometry(0.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  geo.face = new CircleGeometry(0.33, 24);
  geo.leg = new CapsuleGeometry(0.13, 0.3, 3, 8);
  geo.arm = new CapsuleGeometry(0.1, 0.42, 3, 8);
  geo.shadow = new CircleGeometry(0.6, 20).rotateX(-Math.PI / 2);
  geo.me = new RingGeometry(0.7, 0.86, 32).rotateX(-Math.PI / 2);
  geo.band = new TorusGeometry(0.47, 0.05, 8, 28).rotateX(Math.PI / 2);
  geo.lens = new BoxGeometry(0.27, 0.17, 0.1);
  geo.capTop = new SphereGeometry(0.49, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  geo.brim = new CylinderGeometry(0.3, 0.3, 0.04, 20, 1, false, 0, Math.PI);
  geo.phones = new TorusGeometry(0.5, 0.05, 8, 24, Math.PI);
  geo.cup = new CylinderGeometry(0.15, 0.15, 0.1, 16).rotateZ(Math.PI / 2);
  geo.crown = new CylinderGeometry(0.28, 0.33, 0.24, 8, 1, true);
  geo.ear = new SphereGeometry(0.2, 12, 8).scale(0.6, 1.5, 0.35);
  // persona low-poly (caras planas, como la referencia)
  geo.lpHead = new IcosahedronGeometry(0.4, 1).scale(0.92, 1.06, 0.9);
  geo.lpHair = new SphereGeometry(0.44, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.48).scale(0.98, 0.95, 0.98);
  geo.lpNose = new BoxGeometry(0.08, 0.1, 0.08);
  geo.lpEar = new BoxGeometry(0.08, 0.16, 0.1);
  geo.lpFace = new PlaneGeometry(0.58, 0.46);
  geo.lpNeck = new CylinderGeometry(0.11, 0.12, 0.16, 6);
  geo.lpTorso = new CylinderGeometry(0.38, 0.46, 0.92, 7);
  geo.lpHood = new TorusGeometry(0.27, 0.1, 5, 9);
  geo.lpPocket = new BoxGeometry(0.42, 0.18, 0.06);
  geo.lpArm = new CylinderGeometry(0.115, 0.13, 0.78, 6);
  geo.lpHand = new IcosahedronGeometry(0.1, 0);
  geo.lpLeg = new CylinderGeometry(0.155, 0.135, 0.95, 6);
  geo.lpCuff = new CylinderGeometry(0.135, 0.135, 0.1, 6);
  geo.lpHem = new CylinderGeometry(0.47, 0.47, 0.12, 7);
  geo.lpTuft = new ConeGeometry(0.14, 0.26, 4);
  geo.lpShoe = new BoxGeometry(0.25, 0.14, 0.4);
  geo.lpSole = new BoxGeometry(0.27, 0.04, 0.42);
  return geo;
}
const mats = new Map();
const mat = (key, make) => (mats.has(key) ? mats.get(key) : mats.set(key, make()).get(key));
const std = (color, extra = {}) => mat(`s${color}${JSON.stringify(extra)}`, () => new MeshStandardMaterial({ color, roughness: 0.6, ...extra }));
const flat = (color) => std(color, { flatShading: true, roughness: 0.85 });
// telas con relieve real (algodón en la sudadera, sarga en el pantalón) sin cambiar el color elegido
const fabric = (color, id, rep = 3) => mat(`f${color}${id}`, () => { const m = new MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }); applyPbr(m, id, { repeat: [rep, rep], maps: ['normal', 'roughness'], normalScale: 0.8 }); return m; });

function tex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
function faceTexture(name, color, face, photo) {
  const t = tex(128, 128, (x) => {
    x.beginPath(); x.arc(64, 64, 64, 0, Math.PI * 2); x.clip();
    x.fillStyle = face.length <= 2 || face === 'photo' && !photo ? color : color;
    x.fillRect(0, 0, 128, 128);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    if (face !== 'photo' && face !== 'initials') { x.font = `84px ${FONT}`; x.fillText(face, 64, 70); return; }
    x.fillStyle = '#fff';
    x.font = `800 58px ${FONT}`;
    x.fillText((name || '?').trim().slice(0, 1).toUpperCase(), 64, 68);
  });
  if (face === 'photo' && photo) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const x = t.image.getContext('2d');
      x.save(); x.beginPath(); x.arc(64, 64, 64, 0, Math.PI * 2); x.clip();
      const s = Math.max(128 / img.width, 128 / img.height);
      x.drawImage(img, (128 - img.width * s) / 2, (128 - img.height * s) / 2, img.width * s, img.height * s);
      x.restore();
      t.needsUpdate = true;
    };
    img.src = photo;
  }
  return t;
}
function tagTexture(text, me) {
  return tex(256, 64, (x, w, h) => {
    x.font = `700 30px ${FONT}`;
    const tw = Math.min(x.measureText(text).width, w - 40);
    const bw = tw + 30;
    x.fillStyle = me ? 'rgba(88,82,76,.86)' : 'rgba(40,40,40,.85)'; // referencia: píldora de vidrio grafito con texto blanco
    x.beginPath(); x.roundRect((w - bw) / 2, 8, bw, h - 16, 20); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, w / 2, h / 2 + 1, tw);
  });
}
// Speech bubble: white rounded box with a tail; wraps to 3 lines.
function bubbleTexture(text) {
  return tex(512, 220, (x, w) => {
    x.font = `700 34px ${FONT}`;
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = '';
    for (const wd of words) {
      const test = line ? `${line} ${wd}` : wd;
      if (x.measureText(test).width > w - 80 && line) { lines.push(line); line = wd; } else line = test;
      if (lines.length === 3) break;
    }
    if (line && lines.length < 3) lines.push(line);
    const lw = Math.max(...lines.map((l) => x.measureText(l).width), 60);
    const bw = Math.min(lw + 48, w - 8);
    const bh = lines.length * 42 + 30;
    const X = (w - bw) / 2;
    const Y = 200 - bh - 26;
    x.fillStyle = 'rgba(0,0,0,.18)';
    x.beginPath(); x.roundRect(X + 3, Y + 5, bw, bh, 26); x.fill();
    x.fillStyle = '#FFFFFF';
    x.beginPath(); x.roundRect(X, Y, bw, bh, 26); x.fill();
    x.beginPath(); x.moveTo(w / 2 - 16, Y + bh - 1); x.lineTo(w / 2, Y + bh + 22); x.lineTo(w / 2 + 16, Y + bh - 1); x.fill();
    x.strokeStyle = '#FF7000'; x.lineWidth = 3;
    x.beginPath(); x.roundRect(X, Y, bw, bh, 26); x.stroke();
    x.fillStyle = '#333333'; x.textAlign = 'center'; x.textBaseline = 'middle';
    lines.forEach((l, i) => x.fillText(l, w / 2, Y + 36 + i * 42, w - 60));
  });
}
const EMOTE_ICON = { happy: '😄', heart: '❤️', wave: '👋', dance: '🎵', review: '⭐', angry: '😤', laugh: '😂', ring: '💍', clap: '👏', coffee: '☕', music: '🎶', warn: '⚠️', box: '📦', sad: '😢', photo: '📸', shop: '🛍️' };
function emoteTexture(k) {
  return tex(128, 128, (x) => { x.font = `92px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(EMOTE_ICON[k] || '✨', 64, 70); });
}

function buildAccessory(style) {
  const g = G();
  const acc = new Group();
  acc.userData.acc = true;
  if (style.acc === 'goggles') { // BRUNO's blue goggles
    const band = new Mesh(g.band, std('#333333'));
    band.position.y = 2.24;
    const lensM = std('#3B82F6', { emissive: '#1E40AF', emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.2 });
    const l1 = new Mesh(g.lens, lensM);
    const l2 = new Mesh(g.lens, lensM);
    l1.position.set(-0.15, 2.3, 0.4);
    l2.position.set(0.15, 2.3, 0.4);
    acc.add(band, l1, l2);
  } else if (style.acc === 'cap') {
    const top = new Mesh(g.capTop, std(style.color));
    top.position.y = 2.2;
    const brim = new Mesh(g.brim, std('#333333'));
    brim.position.set(0, 2.24, 0.32);
    acc.add(top, brim);
  } else if (style.acc === 'headphones') {
    const arc = new Mesh(g.phones, std('#333333'));
    arc.position.y = 2.14;
    const c1 = new Mesh(g.cup, std('#FF7000'));
    const c2 = new Mesh(g.cup, std('#FF7000'));
    c1.position.set(-0.5, 2.12, 0);
    c2.position.set(0.5, 2.12, 0);
    acc.add(arc, c1, c2);
  } else if (style.acc === 'crown') {
    const cr = new Mesh(g.crown, std('#F5B700', { metalness: 0.6, roughness: 0.3, emissive: '#7a5a00', emissiveIntensity: 0.3 }));
    cr.position.y = 2.62;
    acc.add(cr);
  }
  if (style.ears) { // BRUNO dog ears
    const earM = std('#5b4b42');
    const e1 = new Mesh(g.ear, earM);
    const e2 = new Mesh(g.ear, earM);
    e1.position.set(-0.42, 2.05, -0.02);
    e2.position.set(0.42, 2.05, -0.02);
    e1.rotation.z = 0.35;
    e2.rotation.z = -0.35;
    acc.add(e1, e2);
  }
  return acc;
}

/** One avatar. { group, body, update(dt, moving), setName, setStyle, say, emote, dispose } */
export function makeAvatar({ name = '', photo = '', me = false, style: st = DEFAULT_STYLE }) {
  const g = G();
  let style = cleanStyle(st);
  const root = new Group();
  const body = new Group();
  body.rotation.order = 'YXZ'; // primero mira hacia donde va y luego se inclina (antes se inclinaba siempre hacia el mismo lado)
  root.add(body);
  let wingsObj = null;
  const parts = new Group();
  body.add(parts);
  let faceM = null;
  let armL = null;
  let armR = null;
  let l1 = null;
  let l2 = null;
  function build() {
    parts.clear();
    faceM?.map?.dispose();
    faceM?.dispose();
    faceM = null;
    const cloth = fabric(style.color, '13-bruno-orange-cotton');
    const skin = skinMat(style);
    // piernas: pantalón (o piel con shorts, falda o vestido); calzado con su color (o piel descalzo)
    const bareLegs = style.bottom === 'shorts' || style.bottom === 'falda' || style.outfit === 'vestido';
    const pants = bareLegs ? skin : fabric(style.pants, '14-charcoal-twill');
    const shoeM = style.shoes === 'descalzo' ? skin : flat(style.shoeColor);
    const soleM = style.shoes === 'descalzo' ? skin : flat(style.shoes === 'botas' || style.shoes === 'tacones' ? style.shoeColor : '#F1ECE4');
    const bareArms = style.outfit === 'tee' || style.outfit === 'esqueleto' || style.outfit === 'vestido';
    const hoodie = style.outfit === 'hoodie';
    const showHair = style.hair === 'corto' && style.body !== 'robot';
    const P = avatarParts();
    if (P) {
      // avatar modelado en Blender (mismas piezas y pivotes: la animación y la personalización no cambian)
      const rib = flat(new Color(style.color).multiplyScalar(0.86).getStyle());
      const put = (parent, key, material, x = 0) => { const m = new Mesh(P[key], material); if (x < 0) m.scale.x = -1; parent.add(m); return m; };
      l1 = new Group(); l2 = new Group();
      for (const [leg, x] of [[l1, -0.17], [l2, 0.17]]) {
        put(leg, 'AV_Leg', pants); put(leg, 'AV_Shoe', shoeM); put(leg, 'AV_Sole', soleM);
        leg.position.set(x, 1.09, 0);
      }
      const upper = new Group(); upper.position.y = 0.17;
      parts.add(l1, l2, upper);
      put(upper, 'AV_Torso', cloth); put(upper, 'AV_Neck', skin);
      if (hoodie) { put(upper, 'AV_Hood', cloth); put(upper, 'AV_Pocket', rib); put(upper, 'AV_Hem', rib); }
      armL = new Group(); armR = new Group();
      for (const [arm, x] of [[armL, -0.52], [armR, 0.52]]) {
        put(arm, 'AV_Arm', bareArms ? skin : cloth, x); put(arm, 'AV_Hand', skin, x);
        if (hoodie) put(arm, 'AV_Cuff', rib, x);
        arm.position.set(x, 1.76, 0);
      }
      armL.rotation.z = -0.1; armR.rotation.z = 0.1;
      const hairM = flat(style.hairColor);
      upper.add(armL, armR);
      for (const k of ['AV_Head', 'AV_EarL', 'AV_EarR', 'AV_Nose']) put(upper, k, skin);
      if (showHair) { put(upper, 'AV_Hair', hairM); put(upper, 'AV_Tufts', hairM); }
      if (style.face === 'simple') {
        const f = new Mesh(g.lpFace, lookFace(style)); f.position.set(0, 2.3, 0.352); upper.add(f);
      } else {
        faceM = new MeshBasicMaterial({ map: faceTexture(name, style.color, style.face, photo), transparent: true });
        const face = new Mesh(g.face, faceM); face.scale.setScalar(0.9); face.position.set(0, 2.27, 0.36); upper.add(face);
      }
      upper.add(buildAccessory(style));
      return upper;
    }
    // piernas + zapatos
    l1 = new Group(); l2 = new Group();
    // referencia: piernas más largas (proporción juvenil), tenis grafito con suela blanca
    for (const [leg, x] of [[l1, -0.17], [l2, 0.17]]) {
      const m = new Mesh(g.lpLeg, pants); m.position.y = -0.475;
      const shoe = new Mesh(g.lpShoe, shoeM); shoe.position.set(0, -0.97, 0.05);
      const sole = new Mesh(g.lpSole, soleM); sole.position.set(0, -1.05, 0.05);
      leg.add(m, shoe, sole); leg.position.set(x, 1.09, 0);
    }
    const upper = new Group(); upper.position.y = 0.17;
    // torso con sudadera (o camiseta)
    const torso = new Mesh(g.lpTorso, cloth); torso.position.y = 1.36;
    const neck = new Mesh(g.lpNeck, skin); neck.position.y = 1.88;
    parts.add(l1, l2, upper);
    upper.add(torso, neck);
    if (hoodie) {
      const rib = flat(new Color(style.color).multiplyScalar(0.86).getStyle());
      const hood = new Mesh(g.lpHood, cloth); hood.position.set(0, 1.84, -0.04); hood.rotation.x = Math.PI / 2 - 0.2;
      const pocket = new Mesh(g.lpPocket, rib); pocket.position.set(0, 1.08, 0.43); pocket.rotation.x = -0.12;
      const hem = new Mesh(g.lpHem, rib); hem.position.y = 0.93;
      upper.add(hood, pocket, hem);
    }
    // brazos (pivote en el hombro para caminar)
    armL = new Group(); armR = new Group();
    for (const [arm, x] of [[armL, -0.52], [armR, 0.52]]) {
      const sleeve = new Mesh(g.lpArm, bareArms ? skin : cloth); sleeve.position.y = -0.36;
      const hand = new Mesh(g.lpHand, skin); hand.position.y = -0.8;
      arm.add(sleeve, hand); arm.position.set(x, 1.76, 0);
      if (hoodie) { const cuff = new Mesh(g.lpCuff, flat(new Color(style.color).multiplyScalar(0.86).getStyle())); cuff.position.y = -0.7; arm.add(cuff); }
    }
    armL.rotation.z = -0.1; armR.rotation.z = 0.1;
    // cabeza low-poly: piel, pelo, nariz, orejas y cara
    const head = new Mesh(g.lpHead, skin); head.position.y = 2.24;
    const hairM = flat(style.hairColor);
    const hair = new Mesh(g.lpHair, hairM); hair.position.set(0, 2.34, -0.03); hair.rotation.x = -0.18;
    // mechones al frente (peinado corto con volumen, como la referencia)
    for (const [tx, tz, rz, rx] of [[-0.18, 0.22, 0.5, 0.9], [0, 0.27, 0, 1.0], [0.18, 0.22, -0.5, 0.9], [-0.28, 0.05, 0.9, 0.3], [0.28, 0.05, -0.9, 0.3], [0.08, 0.12, -0.2, 0.2]]) {
      const t = new Mesh(g.lpTuft, hairM); t.position.set(tx, 2.6, tz); t.rotation.set(rx, 0, rz); upper.add(t);
    }
    const nose = new Mesh(g.lpNose, skin); nose.position.set(0, 2.2, 0.37);
    const e1 = new Mesh(g.lpEar, skin); e1.position.set(-0.37, 2.22, 0);
    const e2 = new Mesh(g.lpEar, skin); e2.position.set(0.37, 2.22, 0);
    upper.add(armL, armR, head, nose, e1, e2);
    if (showHair) upper.add(hair); else upper.children.filter((c) => c.geometry === g.lpTuft).forEach((c) => upper.remove(c));
    if (style.face === 'simple') {
      const f = new Mesh(g.lpFace, lookFace(style)); f.position.set(0, 2.25, 0.355); upper.add(f);
    } else {
      faceM = new MeshBasicMaterial({ map: faceTexture(name, style.color, style.face, photo), transparent: true });
      const face = new Mesh(g.face, faceM); face.scale.setScalar(0.9); face.position.set(0, 2.24, 0.37); upper.add(face);
    }
    upper.add(buildAccessory(style));
    return upper;
  }
  let anims = [];
  let headG = null;
  let flyingNow = false;
  let baseY = 1; // estatura de la variación (la respiración oscila sobre ella)
  const buildAll = () => {
    const upper = build();
    // cuerpo: proporciones (mujer más estilizada, extraterrestre con cabeza grande, robot cuadrado)
    parts.scale.set(style.body === 'mujer' ? 0.93 : style.body === 'robot' ? 1.06 : 1, 1, style.body === 'mujer' ? 0.95 : 1);
    // variaciones: complexión y estatura propias de cada una
    const VS = { atletico: [1.08, 1.04, 1.02], atletica: [0.96, 1.03, 0.95], robusto: [1.18, 0.98, 1.15], curvy: [1.04, 1, 1.05], nino: [0.88, 0.74, 0.88], nina: [0.86, 0.74, 0.86],
      mecha: [1.16, 1.1, 1.1], androide: [0.95, 1.04, 0.95], raptor: [0.92, 1.0, 0.92], rex: [1.08, 1.04, 1.06], tricera: [1.12, 0.96, 1.1], estego: [1.12, 0.98, 1.1],
      koala: [1.02, 0.86, 1.02], polar: [1.12, 1.04, 1.1], conejito: [0.9, 0.82, 0.9], liebre: [0.92, 1.06, 0.92], pantera: [0.94, 1.04, 0.94], leon: [1.08, 1.04, 1.04] }[style.variant];
    if (VS) parts.scale.set(parts.scale.x * VS[0], VS[1], parts.scale.z * VS[2]);
    baseY = parts.scale.y;
    anims = buildLook(style, { upper, parts, l1, l2, armR, flying: () => flyingNow });
    // la cabeza va en su propio grupo (pivote en el cuello) para escalarla y que mire a los lados
    headG = new Group(); headG.position.set(0, 1.95, 0); upper.add(headG);
    for (const c of [...upper.children]) {
      if (c === armL || c === armR || c === headG) continue;
      let cy = c.position.y;
      if (c.geometry) { if (!c.geometry.boundingBox) c.geometry.computeBoundingBox(); const bb = c.geometry.boundingBox; cy += ((bb.min.y + bb.max.y) / 2) * c.scale.y; }
      else if (c.isGroup && c.children.length && !c.userData.acc) cy = c.position.y;
      if (cy >= 1.97 || c.userData.acc) { upper.remove(c); c.position.y -= 1.95; headG.add(c); }
    }
    headG.scale.setScalar(style.body === 'alien' ? 1.2 : (style.variant === 'nino' || style.variant === 'nina' || style.variant === 'conejito') ? 1.14 : 1);
    wingsObj = buildWings(style.wings); parts.add(wingsObj.group);
  };
  buildAll();
  const offParts = onAvatarParts(() => buildAll());
  const shadow = new Mesh(g.shadow, mat('shadow', () => new MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false })));
  shadow.position.y = 0.03;
  root.add(shadow);
  if (me) {
    const ring = new Mesh(g.me, mat('me', () => new MeshBasicMaterial({ color: '#FF7000', transparent: true, opacity: 0.9, depthWrite: false })));
    ring.position.y = 0.05;
    root.add(ring);
  }
  const tagM = new SpriteMaterial({ map: tagTexture(name, me), transparent: true, depthTest: false });
  const tag = new Sprite(tagM);
  tag.renderOrder = 6;
  tag.scale.set(2.6, 0.65, 1);
  tag.position.y = 3.25;
  root.add(tag);
  const sayM = new SpriteMaterial({ transparent: true, depthTest: false });
  const sayS = new Sprite(sayM);
  sayS.renderOrder = 7;
  sayS.scale.set(4.4, 1.9, 1);
  sayS.position.y = 4.2;
  sayS.visible = false;
  root.add(sayS);
  const emoM = new SpriteMaterial({ transparent: true, depthTest: false });
  const emoS = new Sprite(emoM);
  emoS.renderOrder = 7;
  emoS.visible = false;
  root.add(emoS);

  let phase = Math.random() * 6;
  let sayUntil = 0;
  let emote = null; // { k, t0 }
  return {
    group: root,
    body,
    tag,
    get style() { return style; },
    update(dt, moving, now = performance.now(), pace = 1) {
      // paso al ritmo de la velocidad real; quieto: solo respira (sin mover los pies)
      phase += dt * (moving ? 4 + 8 * pace : 1.6);
      const swing = moving ? Math.sin(phase) * (0.3 + 0.28 * Math.min(pace, 1)) : 0;
      l1.rotation.x = swing;
      l2.rotation.x = -swing;
      armL.rotation.x = -swing * 0.8;
      armR.rotation.x = swing * 0.8;
      armR.rotation.z = 0.12;
      body.position.y = moving ? Math.abs(Math.sin(phase)) * 0.06 * Math.min(pace, 1) : 0;
      parts.scale.y = baseY * (moving ? 1 : 1 + Math.sin(phase) * 0.006);
      parts.rotation.y = 0;
      const t = now / 1000;
      for (const a of anims) a(t, dt, moving);
      if (headG) { // mira a los lados cuando está quieto, asiente un poco al caminar
        headG.rotation.y = moving ? 0 : Math.sin(t * 0.45 + phase * 0.05) * 0.28 * Math.max(0, Math.sin(t * 0.21));
        headG.rotation.x = moving ? Math.sin(phase * 2) * 0.03 : Math.sin(t * 0.7) * 0.02;
      }
      if (emote) {
        const e = (now - emote.t0) / 1000;
        if (e > 2.4) { emote = null; emoS.visible = false; }
        else {
          const k = emote.k;
          if (k === 'wave') { armR.rotation.z = 2.6 + Math.sin(e * 14) * 0.35; }
          if (k === 'happy' || k === 'review' || k === 'heart') { body.position.y = Math.abs(Math.sin(e * 7)) * 0.55; armL.rotation.z = -2.4; armR.rotation.z = 2.4; }
          if (k === 'dance') { parts.rotation.y = Math.sin(e * 12) * 0.45; // baila meciéndose (antes giraba sobre sí mismo)
            body.position.y = Math.abs(Math.sin(e * 9)) * 0.25; armL.rotation.z = -1.6 + Math.sin(e * 9); armR.rotation.z = 1.6 + Math.sin(e * 9); }
          emoS.position.y = 3.4 + e * 0.6;
          emoS.material.opacity = Math.max(0, 1 - e / 2.4);
          const sc = 0.9 + Math.min(e * 2, 0.5);
          emoS.scale.set(sc, sc, 1);
        }
      }
      if (sayS.visible && now > sayUntil) sayS.visible = false;
    },
    setName(n) { name = n; tagM.map.dispose(); tagM.map = tagTexture(n, me); buildAll(); },
    setStyle(s) { style = cleanStyle(s); buildAll(); },
    /** alas: se despliegan al flotar/volar y aletean al moverte */
    wings(dt, flying, moving) { flyingNow = flying; wingsObj?.update(dt, flying, moving); },
    say(text, ms = 6500) {
      if (!text) return;
      sayM.map?.dispose();
      sayM.map = bubbleTexture(String(text).slice(0, 90));
      sayM.needsUpdate = true;
      sayS.visible = true;
      sayUntil = performance.now() + ms;
    },
    emote(k) {
      emote = { k, t0: performance.now() };
      emoM.map?.dispose();
      emoM.map = emoteTexture(k);
      emoM.needsUpdate = true;
      emoS.visible = true;
    },
    dispose() { offParts(); faceM?.map.dispose(); faceM?.dispose(); tagM.map.dispose(); tagM.dispose(); sayM.map?.dispose(); sayM.dispose(); emoM.map?.dispose(); emoM.dispose(); },
  };
}

/** Position + heading with smooth turning. Faster when the stick is pushed all the way. */
export class Walker {
  constructor(avatar, x = 0, z = 0) {
    this.av = avatar;
    this.pos = new Vector2(x, z);
    this.goal = null;
    this.input = new Vector2();
    this.speed = 8.5;
    this.facing = 0;
    this.moving = false;
  }
  step(dt, world, turnTo) {
    // Movimiento con inercia real: acelera y frena con suavidad (no arranca ni para en seco), gira con peso,
    // se inclina hacia la curva y hacia adelante al acelerar, y frena suave al llegar a un destino.
    if (!this.vel) { this.vel = new Vector2(); this.turnV = 0; }
    dt = Math.min(dt, 0.05);
    const v = new Vector2();
    if (this.input.lengthSq() > 0.01) {
      const m = Math.min(this.input.length(), 1);
      v.copy(this.input).setLength(this.speed * (m > 0.92 ? 1.35 : m));
      this.goal = null;
    } else if (this.goal) {
      const d = this.goal.clone().sub(this.pos);
      const dist = d.length();
      // sin avanzar hacia la meta (rodeando un obstáculo, empujado por otro): se rinde en vez de dar vueltas sin fin
      if (this.goal !== this.goalRef) { this.goalRef = this.goal; this.bestDist = dist; this.noProg = 0; }
      else if (dist < this.bestDist - 0.08) { this.bestDist = dist; this.noProg = 0; }
      else { this.noProg += dt; if (this.noProg > 1.2) { this.goal = null; this.goalRef = null; const cb = this.arrived; this.arrived = null; cb?.(); return this.step(dt, world, turnTo); } }
      if (dist < 0.12 || (dist < 0.3 && this.vel.length() < 0.8)) { this.goal = null; const cb = this.arrived; this.arrived = null; cb?.(); }
      else v.copy(d.setLength(Math.min(this.speed, dist * 2.6))); // frena al acercarse
    }
    if (v.lengthSq() > 0.09) world?.avoid?.(this.pos, v); // rodea solo las materas, fuentes y estantes (no se frena contra ellos)
    const accel = v.lengthSq() > this.vel.lengthSq() ? 9 : 12; // arranca firme, frena un poco más rápido
    const prevVel = this.vel.clone();
    this.vel.lerp(v, 1 - Math.exp(-dt * accel));
    if (v.lengthSq() < 0.0001 && this.vel.lengthSq() < 0.02) this.vel.set(0, 0);
    const wants = this.vel.lengthSq() > 0.05;
    const before = this.pos.clone();
    const prevFacing = this.facing;
    if (wants) this.pos.addScaledVector(this.vel, dt);
    world?.constrain(this.pos);
    const real = dt > 0 ? this.pos.distanceTo(before) / dt : 0;
    // hacia dónde mira: hacia donde DE VERDAD avanzó (no hacia un empuje que una pared o un obstáculo anulan),
    // y con giro máximo por segundo: así nadie queda dando vueltas como loco contra una pared o entre dos obstáculos
    let want = turnTo;
    if (want == null && wants && real > 0.5) want = Math.atan2(this.pos.x - before.x, this.pos.y - before.y);
    if (turnTo != null && !wants) this.facing = turnTo;
    else if (want != null) {
      let diff = Math.atan2(Math.sin(want - this.facing), Math.cos(want - this.facing));
      diff *= 1 - Math.exp(-dt * 10);
      const maxTurn = 7.5 * dt; // ~430°/s como tope
      this.facing += MathUtils.clamp(diff, -maxTurn, maxTurn);
    }
    // contra una pared: la velocidad se ajusta a lo que de verdad avanzó (se desliza, no se queda «empujando»)
    if (wants && real < this.vel.length() * 0.5) this.vel.multiplyScalar(0.6);
    this.moving = wants && real > 0.6;
    if (wants && this.goal && !this.input.lengthSq()) {
      this.stuck = real < Math.min(1, this.speed * 0.25) ? (this.stuck || 0) + dt : 0;
      if (this.stuck > 0.5) { this.stuck = 0; this.goal = null; const cb = this.arrived; this.arrived = null; cb?.(); }
    }
    this.av.body.rotation.y = this.facing;
    // inclinación: hacia la curva (velocidad de giro) y hacia adelante al acelerar
    const turnRate = Math.atan2(Math.sin(this.facing - prevFacing), Math.cos(this.facing - prevFacing)) / Math.max(dt, 1e-3);
    this.turnV += (turnRate - this.turnV) * (1 - Math.exp(-dt * 8));
    const acc = (this.vel.length() - prevVel.length()) / Math.max(dt, 1e-3);
    const bank = MathUtils.clamp(-this.turnV * Math.min(real, 10) * 0.006, -0.16, 0.16);
    const pitchWalk = MathUtils.clamp(acc * 0.012, -0.08, 0.1) + Math.min(real, 12) * 0.006;
    if (this.hover) {
      // flotando: sin pasos, se inclina hacia donde avanza (en su propia dirección)
      const lean = (this.moving ? 0.22 : 0.04) + MathUtils.clamp(acc * 0.01, -0.06, 0.08);
      this.av.body.rotation.x += (lean - this.av.body.rotation.x) * Math.min(1, dt * 6);
      this.av.body.rotation.z += (bank * 1.6 - this.av.body.rotation.z) * Math.min(1, dt * 6);
      this.av.update(dt, false, undefined, 0);
    } else {
      this.av.body.rotation.x += (pitchWalk - this.av.body.rotation.x) * Math.min(1, dt * 10);
      this.av.body.rotation.z += (bank - this.av.body.rotation.z) * Math.min(1, dt * 10);
      this.av.update(dt, this.moving, undefined, Math.min(1.4, real / 6));
    }
    this.av.wings?.(dt, Boolean(this.hover), this.moving);
  }
}
