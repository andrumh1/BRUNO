
// girar a mirar a alguien con suavidad (si están casi encima uno del otro, no gira: evita que den vueltas sin parar)
function faceTo(a, b, dt = 0.016) {
  const dx = b.w.pos.x - a.w.pos.x; const dz = b.w.pos.y - a.w.pos.y;
  if (dx * dx + dz * dz < 0.09) return;
  const want = Math.atan2(dx, dz);
  const diff = Math.atan2(Math.sin(want - a.w.facing), Math.cos(want - a.w.facing));
  a.w.facing += Math.max(-6 * dt, Math.min(6 * dt, diff));
}
// B-Mall 3D · vida de los visitantes simulados (solo en la demo): historias al azar en cada sesión.
//   novios · discusión · familia feliz · amigos · propuesta de matrimonio
//   trabajadores: guardia que patrulla, aseo, domiciliario, barista (en la cafetería) y músico (en la plaza)
// Cada historia es un grupo de personas con un guion que se repite en distintos lugares del piso.
// El motor entrega: crear persona, caminar con ruta por los pasillos, lugares del piso y frases (es/en).

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);
const NAMES = ['Lucía', 'Mateo', 'Sofía', 'Diego', 'Valentina', 'Samuel', 'Camila', 'Tomás', 'Isabela', 'Nicolás', 'Mariana', 'Andrés', 'Paula', 'Julián', 'Sara', 'Emilio', 'Daniela', 'Gabriel', 'Ana', 'Leo'];
const SKIN = ['#F3CFAE', '#E9B48A', '#C98B5E', '#8D5A3B', '#5C3A24'];
const HAIR = ['#3A2A20', '#1E1A18', '#7A4A2A', '#D9A441', '#B23A2E'];
const COL = ['#E8731F', '#3B82F6', '#22A06B', '#EC4899', '#8B5CF6', '#F59E0B', '#0EA5E9', '#E11D48', '#333333', '#F5E8D5'];

function person(body, extra = {}) {
  const fem = body === 'mujer';
  return {
    body, variant: extra.variant || 'normal', skin: pick(SKIN), hair: extra.hair || (fem ? pick(['largo', 'melena', 'coleta', 'trenzas', 'mono']) : pick(['corto', 'rapado', 'rizado', 'afro'])),
    hairColor: pick(HAIR), outfit: extra.outfit || pick(fem ? ['tee', 'vestido', 'sueter', 'chaqueta'] : ['hoodie', 'tee', 'chaqueta', 'sueter']), color: extra.color || pick(COL),
    bottom: extra.bottom || (fem ? pick(['falda', 'pantalon', 'jogger']) : pick(['pantalon', 'jogger', 'shorts'])), pants: pick(['#2B3A55', '#333333', '#5B4636', '#1E3A8A', '#F5E8D5']),
    shoes: 'tenis', shoeColor: pick(['#F5F5F5', '#2E2E2E', '#FF7000']), acc: extra.acc || 'none', hand: extra.hand || 'none', back: extra.back || 'none', fx: extra.fx || 'none', face: 'simple', eyes: '#5A3A26',
  };
}

/**
 * api: { floors(), spawn(id, name, style, floorIdx, x, z, speed) → p, route(p, x, z, cb), spot(floorIdx, kind) → {x,z}|null,
 *        randomPoint(floorIdx) → {x,z}, storeDoor(floorIdx) → {x,z}|null, lines }
 */
export function createStories(api) {
  const L = api.lines || {};
  const say = (p, key) => { const arr = L[key]; if (arr && arr.length && p.av.group.visible) p.av.say(pick(arr), 4200); };
  const emote = (p, k) => { if (p.av.group.visible) p.av.emote(k); };
  const scenes = [];
  const nFloors = Math.max(1, api.floors().length);
  let uid = 0;
  const names = shuffle(NAMES);
  const nm = () => names[uid++ % names.length];
  const mk = (style, fi, speed = 3.4) => { const pt = api.randomPoint(fi); return api.spawn(`st:${uid}`, nm(), style, fi, pt.x, pt.z, speed); };
  // seguir a alguien a un lado (grupos que caminan juntos)
  const follow = (p, lead, side, back = 0) => {
    const f = lead.w.facing; const fx = Math.sin(f); const fz = Math.cos(f);
    let tx = lead.w.pos.x + fz * side - fx * back; let tz = lead.w.pos.y - fx * side - fz * back;
    if (api.clampWalk) [tx, tz] = api.clampWalk(lead.floorIdx, tx, tz, lead); // el acompañante no se mete contra los locales
    // solo cambia de meta si el lugar se movió de verdad (evita girar en el sitio cuadro a cuadro)
    const g = p.w.goal;
    if (Math.hypot(p.w.pos.x - tx, p.w.pos.y - tz) < 0.45) { if (g && !p.w.arrived) p.w.goal = null; return; }
    if (!g || Math.hypot(g.x - tx, g.y - tz) > 0.6) { p.w.goal = new p.w.pos.constructor(tx, tz); p.w.arrived = null; }
  };
  const wanderGroup = (lead, fi, cb) => { const pt = Math.random() < 0.6 ? (api.storeDoor(fi) || api.randomPoint(fi)) : api.randomPoint(fi); api.route(lead, pt.x, pt.z, cb); };

  const builders = {
    novios(fi) {
      const a = mk(person('hombre', { hand: Math.random() < 0.4 ? 'bolsa' : 'none' }), fi); const b = mk(person('mujer', { hand: Math.random() < 0.4 ? 'helado' : 'none' }), fi);
      const st = { t: 0, mode: 'walk' };
      const next = () => wanderGroup(a, fi, () => { st.mode = 'stop'; st.t = 0; });
      next();
      return (dt) => {
        if (st.mode === 'walk') follow(b, a, 0.75);
        else { st.t += dt; if (st.t > 0.1 && !st.said) { st.said = true; say(a, 'couple'); emote(b, 'heart'); } if (st.t > 2.5 && !st.said2) { st.said2 = true; say(b, 'coupleB'); emote(a, 'heart'); } if (st.t > 6) { st.mode = 'walk'; st.said = st.said2 = false; next(); } }
      };
    },
    discusion(fi) {
      const a = mk(person(pick(['hombre', 'mujer'])), fi); const b = mk(person(pick(['hombre', 'mujer'])), fi);
      const st = { phase: 'go', t: 0, turns: 0 };
      const start = () => { const pt = api.randomPoint(fi); st.phase = 'go'; api.route(a, pt.x, pt.z, () => { st.phase = 'argue'; st.t = 0; st.turns = 0; }); api.route(b, pt.x + 1.4, pt.z, null); };
      start();
      return (dt) => {
        if (st.phase !== 'argue') return;
        st.t += dt;
        // se miran de frente
        faceTo(a, b, dt); faceTo(b, a, dt);
        if (st.t > 2.6) { st.t = 0; st.turns += 1; const who = st.turns % 2 ? a : b; say(who, st.turns % 2 ? 'argueA' : 'argueB'); emote(who, 'angry'); }
        if (st.turns >= 6) { st.phase = 'leave'; emote(b, 'sad'); say(a, 'argueEnd'); const pt = api.randomPoint(fi); api.route(a, pt.x, pt.z, () => setTimeout(start, 6000)); const q = api.randomPoint(fi); api.route(b, q.x, q.z, null); }
      };
    },
    familia(fi) {
      const dad = mk(person('hombre'), fi); const mom = mk(person('mujer', { hand: 'bolsa' }), fi);
      const kids = [mk(person(pick(['hombre', 'mujer']), { variant: 'nino', hand: pick(['globo', 'helado']) }), fi)];
      if (Math.random() < 0.6) kids.push(mk(person(pick(['hombre', 'mujer']), { variant: 'nino', hand: 'globo' }), fi));
      kids.forEach((k) => { k.av.setStyle({ ...k.av.style, variant: k.av.style.body === 'mujer' ? 'nina' : 'nino' }); });
      const st = { t: 0, mode: 'walk' };
      const next = () => wanderGroup(dad, fi, () => { st.mode = 'stop'; st.t = 0; });
      next();
      return (dt) => {
        if (st.mode === 'walk') { follow(mom, dad, 0.8); kids.forEach((k, i) => follow(k, dad, i ? -0.8 : 0.4, 1.1)); return; }
        st.t += dt;
        if (!st.said) { st.said = true; say(kids[0], 'kid'); emote(kids[0], 'happy'); }
        if (st.t > 2.4 && !st.said2) { st.said2 = true; say(pick([dad, mom]), 'parent'); emote(mom, 'heart'); kids.forEach((k) => emote(k, 'happy')); }
        if (st.t > 6.5) { st.mode = 'walk'; st.said = st.said2 = false; next(); }
      };
    },
    amigos(fi) {
      const g = [mk(person(pick(['hombre', 'mujer'])), fi), mk(person(pick(['hombre', 'mujer'])), fi), mk(person(pick(['hombre', 'mujer']), { hand: 'celular' }), fi)];
      const st = { t: 0, mode: 'walk' };
      const next = () => wanderGroup(g[0], fi, () => { st.mode = 'stop'; st.t = 0; });
      next();
      return (dt) => {
        if (st.mode === 'walk') { follow(g[1], g[0], 0.8); follow(g[2], g[0], -0.8, 0.4); return; }
        st.t += dt;
        if (!st.said) { st.said = true; say(g[0], 'friends'); }
        if (st.t > 2 && !st.l) { st.l = true; g.forEach((p) => emote(p, 'laugh')); }
        if (st.t > 4 && !st.ph) { st.ph = true; emote(g[2], 'photo'); say(g[2], 'selfie'); }
        if (st.t > 7) { st.mode = 'walk'; st.said = st.l = st.ph = false; next(); }
      };
    },
    propuesta(fi) {
      const a = mk(person('hombre', { outfit: 'traje', color: '#2E2E2E' }), fi); const b = mk(person('mujer', { outfit: 'vestido' }), fi);
      const st = { phase: 'go', t: 0 };
      const start = () => { const pt = api.spot(fi, 'plaza') || api.randomPoint(fi); st.phase = 'go'; api.route(b, pt.x, pt.z, () => { st.phase = 'ask'; st.t = 0; }); api.route(a, pt.x, pt.z + 1.2, null); };
      start();
      return (dt) => {
        if (st.phase !== 'ask') return;
        st.t += dt;
        faceTo(a, b, dt);
        a.av.body.scale.y = Math.max(0.72, 1 - st.t * 0.4); // se arrodilla
        if (st.t > 0.8 && !st.q) { st.q = true; emote(a, 'ring'); say(a, 'propose'); }
        if (st.t > 4 && !st.y) { st.y = true; emote(b, 'heart'); say(b, 'yes'); }
        if (st.t > 6.5) { a.av.body.scale.y = 1; st.phase = 'walk'; emote(a, 'happy'); const pt = api.randomPoint(fi); api.route(a, pt.x, pt.z, () => setTimeout(start, 40000)); api.route(b, pt.x + 0.8, pt.z, null); }
      };
    },
    guardia(fi) {
      const g = mk(person('hombre', { outfit: 'traje', color: '#1F2A44', acc: 'cap', bottom: 'pantalon' }), fi, 2.6);
      const loop = () => { const pt = api.randomPoint(fi); api.route(g, pt.x, pt.z, () => { if (Math.random() < 0.5) say(g, 'guard'); setTimeout(loop, 2500); }); };
      loop();
      return () => {};
    },
    aseo(fi) {
      const c = mk(person(pick(['hombre', 'mujer']), { outfit: 'deportiva', color: '#0EA5A4', acc: 'cap' }), fi, 1.6);
      const loop = () => { const pt = api.randomPoint(fi); api.route(c, pt.x, pt.z, () => { emote(c, 'warn'); say(c, 'clean'); setTimeout(loop, 5000); }); };
      loop();
      return () => {};
    },
    domicilio(fi) {
      const d = mk(person('hombre', { outfit: 'chaqueta', color: '#FF7000', acc: 'cap', back: 'mochila', hand: 'bolsa' }), fi, 5.2);
      const loop = () => { const pt = api.storeDoor(fi) || api.randomPoint(fi); api.route(d, pt.x, pt.z, () => { emote(d, 'box'); say(d, 'delivery'); setTimeout(loop, 3000); }); };
      loop();
      return () => {};
    },
    barista(fi) {
      const pt = api.spot(fi, 'cafe'); if (!pt) return null;
      const b = api.spawn(`st:${uid++}`, nm(), person(pick(['hombre', 'mujer']), { outfit: 'tee', color: '#3B3836', hand: 'cafe' }), fi, pt.x + 1.9, pt.z, 2);
      let t = 0;
      return (dt) => { t += dt; b.w.facing = -Math.PI / 2; if (t > 9) { t = 0; emote(b, 'coffee'); say(b, 'barista'); } };
    },
    musico(fi) {
      const pt = api.spot(fi, 'plaza') || api.randomPoint(fi);
      const m = api.spawn(`st:${uid++}`, nm(), person('hombre', { outfit: 'chaqueta', color: '#8B5CF6', fx: 'estrellas', acc: 'headphones' }), fi, pt.x + 4.6, pt.z + 0.5, 2);
      let t = 0;
      return (dt) => { t += dt; if (t > 7) { t = 0; m.av.emote(pick(['dance', 'music'])); if (Math.random() < 0.5) say(m, 'music'); } };
    },
  };

  // reparte al azar: historias en todos los pisos, distintas en cada sesión
  const plan = shuffle(['novios', 'discusion', 'familia', 'amigos', 'propuesta', 'guardia', 'aseo', 'domicilio', 'novios', 'familia', 'amigos', 'musico', 'barista']);
  plan.forEach((k, i) => { const step = builders[k](i % nFloors); if (step) scenes.push(step); });
  // en cada piso con cafetería hay barista
  for (let fi = 0; fi < nFloors; fi++) if (api.spot(fi, 'cafe') && !plan.includes('barista')) { const s = builders.barista(fi); if (s) scenes.push(s); }
  return { step(dt) { for (const s of scenes) s(dt); } };
}
