/* i18n BRUNO: extrae textos de interfaz escritos en el código (JSX) para el diccionario ES→EN y, con --apply,
 * los envuelve en t("…") importando t desde LanguageContext. Uso:
 *   node scripts/i18n-extract.js <archivos...>            → imprime JSON {texto: ""} con lo que falta en src/i18n/en.json
 *   node scripts/i18n-extract.js --apply <archivos...>    → reescribe los archivos (solo textos presentes en en.json)
 * Reglas: solo nodos de texto JSX puros (sin { }), y atributos label/placeholder/title/description/aria-label/subtitle
 * con texto en español (empieza por mayúscula, ¿ o ¡). Nunca toca contenido dinámico. */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dictPath = path.join(root, 'src/i18n/en.json');
const dict = fs.existsSync(dictPath) ? JSON.parse(fs.readFileSync(dictPath, 'utf8')) : {};
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const files = args.filter((a) => a !== '--apply');

const ATTRS = ['label', 'placeholder', 'title', 'description', 'aria-label', 'subtitle', 'emptyText', 'hint', 'tooltip'];
const OBJ_KEYS = ['label', 'title', 'name', 'text', 'description', 'subtitle', 'placeholder', 'hint', 'emptyTitle', 'emptyText', 'cta', 'desc', 'message'];
const TEXT_RE = />(\s*)([^<>{}]*?[A-Za-zÁÉÍÓÚÑáéíóúñü][^<>{}]*?)(\s*)</g;
const ATTR_RE = new RegExp(`\\s(${ATTRS.join('|')})="([^"{}<>]*[A-Za-zÁÉÍÓÚÑáéíóúñü][^"{}<>]*)"`, 'g');
const OBJ_RE = new RegExp(`\\b(${OBJ_KEYS.join('|')})(\\s*:\\s*)"([^"\\\\]*[A-Za-zÁÉÍÓÚÑáéíóúñü][^"\\\\]*)"`, 'g');
const CALL_RE = /\b((?:brunoToast|toast)\.(?:success|error|info|warning|message)|setError|setMsg|setMessage)\(\s*"([^"\\]*[A-Za-zÁÉÍÓÚÑáéíóúñü][^"\\]*)"/g;
const TERN_RE = /(\?\s*)"([^"\\{}]*[A-Za-zÁÉÍÓÚÑáéíóúñü][^"\\{}]*)"(\s*:\s*)"([^"\\{}]*[A-Za-zÁÉÍÓÚÑáéíóúñü][^"\\{}]*)"/g;
const PAIR_RE = /(\[\s*"[a-z_]+"\s*,\s*)"([^"\\{}]*[A-Za-zÁÉÍÓÚÑáéíóúñü][^"\\{}]*)"(\s*\])/g;
const BRACE_TEXT_RE = /(\}\s*\n\s*)([^<>{}\n]*[A-Za-zÁÉÍÓÚÑáéíóúñü][^<>{}\n]*?)(\s*\n\s*<)/g;
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const looksSpanishUI = (s) => {
  const v = norm(s);
  if (v.length < 2 || v.length > 160) return false;
  if (!/^[¿¡A-ZÁÉÍÓÚÑ]/.test(v)) return false;           // frases de interfaz empiezan en mayúscula
  if (/^[A-Z0-9_\-. ]+$/.test(v) && v.length < 4) return false; // siglas
  if (/https?:|@|\.com|\.js|px|rem|^[A-Z][a-z]+[A-Z]/.test(v)) return false; // urls, camelCase
  return true;
};

const missing = {};
for (const f of files) {
  const file = path.resolve(root, f);
  let src = fs.readFileSync(file, 'utf8');
  const found = new Set();
  for (const m of src.matchAll(TEXT_RE)) { const v = norm(m[2]); if (looksSpanishUI(v)) found.add(v); }
  for (const m of src.matchAll(ATTR_RE)) { const v = norm(m[2]); if (looksSpanishUI(v)) found.add(v); }
  for (const m of src.matchAll(OBJ_RE)) { const v = norm(m[3]); if (looksSpanishUI(v)) found.add(v); }
  for (const m of src.matchAll(CALL_RE)) { const v = norm(m[2]); if (looksSpanishUI(v)) found.add(v); }
  for (const m of src.matchAll(TERN_RE)) { for (const v of [norm(m[2]), norm(m[4])]) if (looksSpanishUI(v)) found.add(v); }
  for (const m of src.matchAll(PAIR_RE)) { const v = norm(m[2]); if (looksSpanishUI(v)) found.add(v); }
  for (const m of src.matchAll(BRACE_TEXT_RE)) { const v = norm(m[2]); if (looksSpanishUI(v)) found.add(v); }
  if (!apply) { for (const v of found) if (!(v in dict)) missing[v] = ''; continue; }

  let changed = false;
  const esc = (v) => v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  src = src.replace(TEXT_RE, (m, lead, inner, tail) => {
    const v = norm(inner);
    if (!found.has(v) || !(v in dict)) return m;
    changed = true;
    return `>${lead}{t("${esc(v)}")}${tail}<`;
  });
  src = src.replace(ATTR_RE, (m, attr, val) => {
    const v = norm(val);
    if (!found.has(v) || !(v in dict)) return m;
    changed = true;
    return ` ${attr}={t("${esc(v)}")}`;
  });
  src = src.replace(OBJ_RE, (m, key, sep, val) => {
    const v = norm(val);
    if (!found.has(v) || !(v in dict)) return m;
    changed = true;
    return `${key}${sep}t("${esc(v)}")`;
  });
  src = src.replace(CALL_RE, (m, fn, val) => {
    const v = norm(val);
    if (!found.has(v) || !(v in dict)) return m;
    changed = true;
    return `${fn}(t("${esc(v)}")`;
  });
  src = src.replace(TERN_RE, (m, q, a, colon, b) => {
    const va = norm(a), vb = norm(b);
    const wa = found.has(va) && va in dict, wb = found.has(vb) && vb in dict;
    if (!wa && !wb) return m;
    changed = true;
    return `${q}${wa ? `t("${esc(va)}")` : `"${a}"`}${colon}${wb ? `t("${esc(vb)}")` : `"${b}"`}`;
  });
  src = src.replace(PAIR_RE, (m, pre, val, post) => {
    const v = norm(val);
    if (!found.has(v) || !(v in dict)) return m;
    changed = true;
    return `${pre}t("${esc(v)}")${post}`;
  });
  src = src.replace(BRACE_TEXT_RE, (m, pre, val, post) => {
    const v = norm(val);
    if (!found.has(v) || !(v in dict)) return m;
    changed = true;
    return `${pre}{t("${esc(v)}")}${post}`;
  });
  if (changed && !/import\s*{[^}]*\bt\b[^}]*}\s*from\s*["']@\/contexts\/LanguageContext["']/.test(src)) {
    // añadir import tras la última línea import
    const lines = src.split('\n');
    let last = -1;
    for (let i = 0; i < lines.length; i++) if (/^import\s/.test(lines[i])) last = i;
    lines.splice(last + 1, 0, 'import { t } from "@/contexts/LanguageContext";');
    src = lines.join('\n');
  }
  if (changed) { fs.writeFileSync(file, src); console.log('✔', f, [...found].filter((v) => v in dict).length, 'textos'); }
}
if (!apply) process.stdout.write(JSON.stringify(missing, null, 0));
