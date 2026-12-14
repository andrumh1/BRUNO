/* Normas laborales por país para las tarjetas de empleo (Oferta de trabajo · Búsqueda de personal · Solicitud de servicio).
   Es ORIENTACIÓN para publicar ofertas claras y respetuosas, no asesoría legal: cada tarjeta muestra la autoridad laboral del país
   para verificar. Se usa en el cuestionario (tipos de contrato, documento del empleador, moneda, avisos obligatorios) y en el bloque
   «Información legal» de la tarjeta. */

// contratos: valor estable (se guarda) → nombre legal en el país
export const JOB_COUNTRIES = {
  CO: { name: "Colombia", currency: "COP", idLabel: "NIT", authority: "Ministerio del Trabajo", data: "Ley 1581 de 2012 (protección de datos)",
    contracts: { indefinite: "Término indefinido", fixed: "Término fijo", project: "Obra o labor", apprentice: "Aprendizaje (SENA)", services: "Prestación de servicios (no laboral)" } },
  MX: { name: "México", currency: "MXN", idLabel: "RFC", authority: "Secretaría del Trabajo y Previsión Social (STPS)", data: "Ley Federal de Protección de Datos Personales en Posesión de los Particulares",
    contracts: { indefinite: "Por tiempo indeterminado", fixed: "Por tiempo determinado", project: "Por obra determinada", trial: "Periodo de prueba", training: "Capacitación inicial", season: "Por temporada" } },
  AR: { name: "Argentina", currency: "ARS", idLabel: "CUIT", authority: "Secretaría de Trabajo", data: "Ley 25.326 (protección de datos personales)",
    contracts: { indefinite: "Tiempo indeterminado", fixed: "Plazo fijo", eventual: "Eventual", season: "De temporada", parttime: "A tiempo parcial" } },
  CL: { name: "Chile", currency: "CLP", idLabel: "RUT", authority: "Dirección del Trabajo", data: "Ley 19.628 y Ley 21.719 (datos personales)",
    contracts: { indefinite: "Indefinido", fixed: "Plazo fijo", project: "Por obra o faena", parttime: "Jornada parcial" } },
  PE: { name: "Perú", currency: "PEN", idLabel: "RUC", authority: "SUNAFIL / Ministerio de Trabajo y Promoción del Empleo", data: "Ley 29733 (protección de datos personales)",
    contracts: { indefinite: "Plazo indeterminado", fixed: "Sujeto a modalidad (plazo fijo)", parttime: "Tiempo parcial", services: "Locación de servicios (civil, no laboral)" } },
  EC: { name: "Ecuador", currency: "USD", idLabel: "RUC", authority: "Ministerio del Trabajo", data: "Ley Orgánica de Protección de Datos Personales",
    contracts: { indefinite: "Indefinido", eventual: "Eventual", occasional: "Ocasional", project: "Por obra cierta", season: "De temporada", services: "Servicios profesionales (no laboral)" } },
  PY: { name: "Paraguay", currency: "PYG", idLabel: "RUC", authority: "Ministerio de Trabajo, Empleo y Seguridad Social (MTESS)", data: "normativa paraguaya de protección de datos personales",
    contracts: { indefinite: "Por tiempo indefinido", fixed: "Por tiempo determinado", project: "Por obra determinada", trial: "Periodo de prueba" } },
  UY: { name: "Uruguay", currency: "UYU", idLabel: "RUT", authority: "Ministerio de Trabajo y Seguridad Social (MTSS)", data: "Ley 18.331 (protección de datos personales)",
    contracts: { indefinite: "Por tiempo indeterminado", fixed: "Plazo determinado", trial: "Periodo de prueba", season: "Zafral / de temporada" } },
  BO: { name: "Bolivia", currency: "BOB", idLabel: "NIT", authority: "Ministerio de Trabajo, Empleo y Previsión Social", data: "normativa boliviana de datos personales",
    contracts: { indefinite: "Indefinido", fixed: "Plazo fijo", project: "Por obra o servicio", season: "De temporada" } },
  VE: { name: "Venezuela", currency: "VES", idLabel: "RIF", authority: "Ministerio del Poder Popular para el Proceso Social de Trabajo", data: "normativa venezolana de datos personales",
    contracts: { indefinite: "Por tiempo indeterminado", fixed: "Por tiempo determinado", project: "Para una obra determinada" } },
  CR: { name: "Costa Rica", currency: "CRC", idLabel: "Cédula jurídica", authority: "Ministerio de Trabajo y Seguridad Social (MTSS)", data: "Ley 8968 (protección de datos personales)",
    contracts: { indefinite: "Por tiempo indefinido", fixed: "Plazo fijo", project: "Por obra determinada" } },
  PA: { name: "Panamá", currency: "USD", idLabel: "RUC", authority: "Ministerio de Trabajo y Desarrollo Laboral (MITRADEL)", data: "Ley 81 de 2019 (protección de datos personales)",
    contracts: { indefinite: "Por tiempo indefinido", fixed: "Por tiempo definido", project: "Para obra determinada" } },
  GT: { name: "Guatemala", currency: "GTQ", idLabel: "NIT", authority: "Ministerio de Trabajo y Previsión Social", data: "normativa guatemalteca aplicable",
    contracts: { indefinite: "Por tiempo indefinido", fixed: "A plazo fijo", project: "Para obra determinada" } },
  DO: { name: "República Dominicana", currency: "DOP", idLabel: "RNC", authority: "Ministerio de Trabajo", data: "Ley 172-13 (protección de datos personales)",
    contracts: { indefinite: "Por tiempo indefinido", fixed: "Por cierto tiempo", project: "Para obra o servicio determinados" } },
  ES: { name: "España", currency: "EUR", idLabel: "CIF/NIF", authority: "Inspección de Trabajo y Seguridad Social", data: "RGPD y LOPDGDD", payTransparency: true,
    contracts: { indefinite: "Indefinido", fixed: "Temporal", discontinuous: "Fijo discontinuo", training: "Formativo (prácticas o alternancia)" } },
  PT: { name: "Portugal", currency: "EUR", idLabel: "NIPC", authority: "Autoridade para as Condições do Trabalho (ACT)", data: "RGPD", payTransparency: true,
    contracts: { indefinite: "Sem termo", fixed: "A termo certo", uncertain: "A termo incerto", training: "Estágio" } },
  BR: { name: "Brasil", currency: "BRL", idLabel: "CNPJ", authority: "Ministério do Trabalho e Emprego (MTE)", data: "LGPD (Lei 13.709/2018)",
    contracts: { indefinite: "CLT · prazo indeterminado", fixed: "CLT · prazo determinado", temporary: "Temporário", intermittent: "Intermitente", training: "Estágio", services: "PJ · prestação de serviços (não CLT)" } },
  US: { name: "Estados Unidos", currency: "USD", idLabel: "EIN", authority: "U.S. Department of Labor / EEOC", data: "leyes estatales de privacidad aplicables", payTransparency: "state",
    contracts: { indefinite: "Full-time (at-will)", parttime: "Part-time", fixed: "Contract / fixed term", temporary: "Temporary / seasonal", training: "Internship", services: "Independent contractor (1099)" } },
  XX: { name: "Otro país", currency: "USD", idLabel: "Registro de la empresa", authority: "la autoridad laboral de tu país", data: "la ley de protección de datos de tu país",
    contracts: { indefinite: "Indefinido", fixed: "Plazo fijo", project: "Por proyecto u obra", parttime: "Medio tiempo", temporary: "Temporal", training: "Prácticas", services: "Servicios independientes (no laboral)" } },
};
export const countryOf = (code) => JOB_COUNTRIES[code] || JOB_COUNTRIES.XX;
export const contractLabel = (jd) => {
  const c = countryOf(jd?.country);
  return c.contracts[jd?.contract_type] || LEGACY_CONTRACTS[jd?.contract_type] || jd?.contract_type || "";
};
// valores que existían antes del cuestionario por país (se siguen mostrando)
export const LEGACY_CONTRACTS = { "full-time": "Tiempo completo", "part-time": "Medio tiempo", contract: "Por contrato", freelance: "Freelance", internship: "Prácticas", temporary: "Temporal" };

export const SALARY_PERIODS = { hour: "por hora", day: "por día", week: "por semana", fortnight: "por quincena", month: "al mes", year: "al año", project: "por proyecto" };
export const SCHEDULES = { full: "Tiempo completo", part: "Medio tiempo", shifts: "Por turnos", weekend: "Fines de semana", flexible: "Horario flexible", night: "Nocturno" };
export const MODALITIES = { "on-site": "Presencial", hybrid: "Híbrido", remote: "Remoto" };
export const APPLY_METHODS = { chat: "Por chat de BRUNO", email: "Por correo", link: "En un enlace", whatsapp: "Por WhatsApp", inperson: "En persona" };

/* Revisión del cuestionario: requisitos que en la mayoría de países se consideran discriminatorios en una oferta de empleo,
   y datos que la ley o la buena práctica piden mostrar. Devuelve avisos (no bloquea la publicación). */
const BIASED = [
  [/\b(entre|de)\s*\d{2}\s*(y|a|-)\s*\d{2}\s*años\b|\b(menor|máximo|maximo|hasta)\s+(de\s+)?\d{2}\s*años\b|\bedad\s*(máxima|maxima|límite|limite)\b/i, "Evita pedir un rango o límite de edad: en la mayoría de países es discriminación por edad (solo la mayoría de edad es válida)."],
  [/\b(sexo|g[ée]nero)\b|\bsolo\s+(hombres|mujeres)\b|\b(señorita|caballero)s?\b|\b(masculino|femenino)\b/i, "No pidas sexo o género salvo que la ley lo permita para ese puesto: usa un lenguaje inclusivo («persona para el cargo de…»)."],
  [/\bbuena presencia\b|\b(foto|fotografía)\s+(de cuerpo|reciente|obligatoria)|\bestatura\b|\bcontextura\b|\bpeso\b/i, "«Buena presencia», foto obligatoria, estatura o peso suelen considerarse discriminatorios: describe la imagen profesional que el cargo requiere."],
  [/\b(solter[oa]s?|casad[oa]s?|estado civil|sin hijos|sin cargas familiares|embaraz)/i, "No pidas estado civil, hijos ni embarazo: están protegidos en casi todas las leyes laborales."],
  [/\b(religi[óo]n|cat[óo]lic[oa]|cristian[oa]|partido pol[íi]tico|afiliaci[óo]n sindical)\b/i, "Religión, opinión política o afiliación sindical no pueden ser requisitos."],
  [/\b(nacionalidad|nativ[oa]s?\b|solo (colombianos|mexicanos|argentinos|venezolanos|peruanos|chilenos))/i, "Pide el permiso o autorización para trabajar que exige la ley, no una nacionalidad u origen."],
  [/\b(pago|pagar|costo|cuota|inscripci[óo]n)\b.*\b(candidat|postul|proceso|entrevista|curso)/i, "Nunca cobres al candidato por postular, entrevistas o cursos: es una señal de estafa y en muchos países es ilegal."],
];
export function reviewJob(jd = {}, type = "oferta_trabajo") {
  const tips = [];
  const text = [...(jd.requirements || []), ...(jd.benefits || []), jd.experience_required, jd.description, jd.position].filter(Boolean).join("\n");
  BIASED.forEach(([re, msg]) => { if (re.test(text)) tips.push({ level: "warn", msg }); });
  if (type !== "solicitud_servicio") {
    const c = countryOf(jd.country);
    if (!jd.country) tips.push({ level: "info", msg: "Elige el país del empleo: así usamos los nombres legales de contrato y los avisos de ese país." });
    if (!jd.company_name) tips.push({ level: "info", msg: "Escribe el nombre del empleador: la oferta debe decir quién contrata." });
    if (!jd.contract_type) tips.push({ level: "info", msg: "Indica el tipo de contrato." });
    if (!jd.salary_min && !jd.salary_max && jd.salary_type !== "agreement") tips.push({ level: c.payTransparency ? "warn" : "info", msg: c.payTransparency === true ? "En la UE la transparencia salarial exige informar el salario o rango antes de la entrevista: agrégalo." : c.payTransparency === "state" ? "Varios estados (p. ej. California, Colorado, Nueva York, Washington, Illinois) exigen publicar el rango salarial." : "Publicar el salario o un rango genera más confianza y postulaciones." });
    if (jd.contract_type === "services") tips.push({ level: "info", msg: "Un contrato de servicios no es laboral: no fijes horario ni subordinación, o podría considerarse una relación laboral encubierta." });
  }
  return tips;
}
