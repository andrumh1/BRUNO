// Sonidos de BRUNO: un solo lugar para reproducir los sonidos de la marca.
// - playSound("nombre") desde cualquier función.
// - Se puede apagar en Ajustes → Notificaciones → Sonidos de BRUNO (se guarda en el teléfono).
// - Si dos partes de la app avisan el mismo evento a la vez (p. ej. dos conexiones reciben el mismo mensaje),
//   suena una sola vez gracias a `key`.
// - Los navegadores solo dejan sonar después del primer toque; antes de eso se ignora en silencio.

const FILES = {
  mensajeRecibido: "mensaje-recibido-1",        // 1 · mensaje en un chat que no tienes abierto
  mensajeRecibidoGrupo: "mensaje-recibido-2",   // 2 · mensaje en un grupo
  mensajeRecibidoAbierto: "mensaje-recibido-3", // 3 · mensaje en el chat que tienes abierto (suave)
  mensajeEnviado: "mensaje-enviado",            // 4
  correoNuevo: "correo-nuevo",                  // 5
  notificacion: "notificacion",                 // 6 · notificación principal de BRUNO
  abrirHive: "abrir-hive",                      // 7
  chatsAMail: "chats-a-mail",                   // 8
  copiarEnlace: "copiar-enlace",                // 9
  compartirBCard: "compartir-bcard",            // 10
  bcardRecibida: "bcard-recibida",              // 11
  ampliarPortafolio: "ampliar-portafolio",      // 12
  firmaBruno: "firma-bruno",                    // 15 · firma sonora del logo
};
const VOLUME = { firmaBruno: 0.85, mensajeRecibidoAbierto: 0.5, copiarEnlace: 0.6, ampliarPortafolio: 0.6 };
const KEY = "bruno_sounds";
const base = `${(process.env.PUBLIC_URL || "").replace(/\/$/, "")}/sounds/`;

let enabled = true;
try { enabled = localStorage.getItem(KEY) !== "0"; } catch (_) { /* sin almacenamiento: queda encendido */ }
let unlocked = false;
const cache = new Map();
const recent = new Map();

function audio(name) {
  if (!cache.has(name)) {
    const a = new Audio(`${base}${FILES[name]}.mp3`);
    a.preload = "auto";
    cache.set(name, a);
  }
  return cache.get(name);
}

export const SOUND_NAMES = Object.keys(FILES);
export const soundsEnabled = () => enabled;
export function setSoundsEnabled(on) {
  enabled = !!on;
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (_) { /* ignore */ }
}

export function playSound(name, { key, force = false } = {}) {
  if (!FILES[name] || (!enabled && !force)) return;
  if (typeof document !== "undefined" && document.hidden) return; // en segundo plano avisa el sistema (push)
  const k = key ? `${key}` : name;
  const now = Date.now();
  if (now - (recent.get(k) || 0) < 1200) return;
  recent.set(k, now);
  try {
    const src = audio(name);
    // si ya está sonando, una copia permite que se superpongan (varios mensajes seguidos)
    const a = src.paused || src.ended ? src : src.cloneNode(true);
    a.volume = VOLUME[name] ?? 0.75;
    a.currentTime = 0;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
  } catch (_) { /* sin audio disponible */ }
}

// Mensaje entrante: elige el sonido según dónde estás y el tipo de chat
export function playIncomingMessage({ chatId, isGroup = false, chatOpen = false } = {}) {
  const name = chatOpen ? "mensajeRecibidoAbierto" : isGroup ? "mensajeRecibidoGrupo" : "mensajeRecibido";
  playSound(name, { key: `msg:${chatId || "x"}` });
}

// Firma sonora del logo: una vez por sesión, al abrir la app
export function playSignature() {
  let played = false;
  try { played = sessionStorage.getItem("bruno_signature") === "1"; } catch (_) { /* ignore */ }
  if (played) return;
  try { sessionStorage.setItem("bruno_signature", "1"); } catch (_) { /* ignore */ }
  playSound("firmaBruno");
}

const HIVE_RX = /hivemsn\.com/i;
const LINK_RX = /^\s*(https?:\/\/|www\.)\S+\s*$/i;

// Conexiones globales: copiar enlaces, abrir HIVE y la firma sonora al abrir la app.
export function installSoundHooks() {
  if (typeof window === "undefined" || window.__brunoSounds) return;
  window.__brunoSounds = true;

  const unlock = () => {
    if (unlocked) return;
    unlocked = true;
    for (const n of ["notificacion", "mensajeRecibido", "mensajeEnviado", "copiarEnlace"]) audio(n);
    playSignature(); // en la web, la firma suena con el primer toque (antes el navegador no lo permite)
  };
  window.addEventListener("pointerdown", unlock, { once: true, capture: true });
  window.addEventListener("keydown", unlock, { once: true, capture: true });

  // Copiar enlace: cualquier botón que copie un enlace
  const clip = navigator.clipboard;
  if (clip && clip.writeText) {
    const orig = clip.writeText.bind(clip);
    try {
      clip.writeText = (text) => {
        const r = orig(text);
        if (LINK_RX.test(String(text || ""))) Promise.resolve(r).then(() => playSound("copiarEnlace")).catch(() => {});
        return r;
      };
    } catch (_) { /* navegador que no deja reemplazarlo */ }
  }

  // Abrir HIVE: enlaces y ventanas hacia hivemsn.com
  const origOpen = window.open;
  window.open = function open(url, ...rest) {
    if (HIVE_RX.test(String(url || ""))) playSound("abrirHive");
    return origOpen.call(window, url, ...rest);
  };
  document.addEventListener("click", (e) => {
    const a = e.target?.closest?.("a[href]");
    if (a && HIVE_RX.test(a.getAttribute("href") || "")) playSound("abrirHive");
  }, true);

  // Atajo para otras partes de la app (y para HIVE en el futuro): window.dispatchEvent(new CustomEvent("bruno:sound", { detail: "chatsAMail" }))
  window.addEventListener("bruno:sound", (e) => playSound(e.detail?.name || e.detail, e.detail?.key ? { key: e.detail.key } : undefined));
}
