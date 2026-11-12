/* Motivo legible cuando un SMS no pudo entregarse (Twilio ausente, trial caducado, número no permitido…). Nunca simula envío. */
export function smsUnsentMessage(detail) {
  const d = String(detail || "");
  if (d === "sms_not_configured") return "El envío de SMS aún no está activo en BRUNO. Tu código quedó registrado: soporte puede verificarlo contigo.";
  if (/twilio_2000[38]|trial|upgrade|not verified|unverified/i.test(d)) return "La cuenta de SMS de BRUNO está en periodo de prueba y no permite enviar a este número todavía.";
  if (/twilio_21211|invalid.*To|not a valid phone/i.test(d)) return "Ese número no es válido para recibir SMS. Revisa el prefijo de país.";
  if (/twilio_21614|not a mobile|landline/i.test(d)) return "Ese número no puede recibir SMS (parece una línea fija).";
  if (/twilio_21608/i.test(d)) return "Ese número aún no está autorizado en la cuenta de SMS de BRUNO (modo prueba).";
  if (/twilio_/i.test(d)) return "El proveedor de SMS rechazó el envío. Inténtalo más tarde o usa el correo.";
  if (/unreachable|timeout/i.test(d)) return "No pudimos contactar al proveedor de SMS. Inténtalo en unos minutos.";
  return "No pudimos enviar el SMS ahora. Inténtalo más tarde o usa el correo.";
}
