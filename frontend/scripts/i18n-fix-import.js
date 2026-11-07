// Recoloca la línea `import { t } from "@/contexts/LanguageContext";` tras el último import completo (soporta imports multilínea).
const fs = require('fs');
const LINE = 'import { t } from "@/contexts/LanguageContext";';
for (const f of process.argv.slice(2)) {
  let lines = fs.readFileSync(f, 'utf8').split('\n');
  const idx = lines.indexOf(LINE);
  if (idx < 0) continue;
  lines.splice(idx, 1);
  let inImport = false, lastEnd = -1;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!inImport && /^import\s/.test(l)) inImport = true;
    if (inImport && (/\bfrom\s+["'][^"']+["'];?\s*$/.test(l) || /^import\s+["'][^"']+["'];?\s*$/.test(l))) { lastEnd = i; inImport = false; }
  }
  lines.splice(lastEnd + 1, 0, LINE);
  fs.writeFileSync(f, lines.join('\n'));
}
