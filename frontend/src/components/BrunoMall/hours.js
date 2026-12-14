// Horario de atención de cada tienda en el B-Mall 3D (mismo formato que guarda el servidor):
//   hours = { mon: [{ open: '08:00', close: '22:00' }], ... } · lista vacía = cerrado ese día · close < open = cruza la medianoche
// Se recalcula en el teléfono cada minuto, en la zona horaria de la tienda, para abrir o cerrar las fachadas sin recargar.
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const hm = (v) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '').trim()); return m ? Math.min(24 * 60, Number(m[1]) * 60 + Number(m[2])) : null; };

function localNow(tz, now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz || 'America/Bogota', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    const get = (t) => parts.find((p) => p.type === t)?.value;
    const wd = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }[get('weekday')] ?? 0;
    return { day: wd, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
  } catch {
    const d = now;
    return { day: (d.getDay() + 6) % 7, minutes: d.getHours() * 60 + d.getMinutes() };
  }
}
const inRange = (r, min) => { const o = hm(r?.open); const c = hm(r?.close); if (o == null || c == null) return false; return o < c ? o <= min && min < c : min >= o || min < c; };

/** true/false según el horario; null si la tienda no tiene horario (se muestra abierta, como hoy). */
export function isOpenNow(store, now) {
  const hours = store?.hours;
  if (!hours || typeof hours !== 'object') return store?.openNow ?? null;
  const { day, minutes } = localNow(store.timezone, now);
  if ((hours[DAYS[day]] || []).some((r) => inRange(r, minutes))) return true;
  // turno de ayer que cruza la medianoche
  return (hours[DAYS[(day + 6) % 7]] || []).some((r) => { const o = hm(r?.open); const c = hm(r?.close); return o != null && c != null && c < o && minutes < c; });
}

/** Atiende las 24 horas todos los días (rango que cubre el día completo, p. ej. 00:00–23:59). */
export function is24h(store) {
  if (store?.is24h != null) return Boolean(store.is24h);
  const hours = store?.hours;
  if (!hours || typeof hours !== 'object') return false;
  return DAYS.every((d) => (hours[d] || []).some((r) => { const o = hm(r?.open); const c = hm(r?.close); return o != null && c != null && (o === c || (o <= 1 && c >= 23 * 60 + 58) || ((c - o + 1440) % 1440) >= 1438); }));
}

/** Hora a la que vuelve a abrir hoy o mañana ("08:00"), para el aviso de tienda cerrada. */
export function nextOpen(store, now) {
  const hours = store?.hours;
  if (!hours || typeof hours !== 'object') return '';
  const { day, minutes } = localNow(store.timezone, now);
  const today = (hours[DAYS[day]] || []).map((r) => r.open).filter((o) => hm(o) != null && hm(o) > minutes).sort();
  if (today.length) return today[0];
  for (let k = 1; k <= 7; k++) { const r = (hours[DAYS[(day + k) % 7]] || [])[0]; if (r?.open) return r.open; }
  return '';
}
