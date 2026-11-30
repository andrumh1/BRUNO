"""Envuelve en __t() los literales de texto en constantes (arrays/objetos) de archivos concretos: valores `: "Texto"` y elementos `"Texto",`.
Uso: python3 i18n_const_sweep.py <archivo relativo a src> ...   (añade claves nuevas a i18n_missing.json)"""
import json, re, sys, os
ROOT = "/app/frontend/src"
LETTER = re.compile(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]")
SPANISH = re.compile(r"[áéíóúñ¿¡]|\b(el|la|los|las|de|del|un|una|y|o|tu|tus|su|sus|para|con|sin|por|que|en|al|se|no|sí|más|ya|aquí|ahora|hoy|este|esta|esto|nuevo|nueva|ver|crear|guardar|cancelar|cerrar|abrir|buscar|enviar|compartir|seguir|cargando|publicar|editar|eliminar|borrar|añadir|agregar|elegir|activar|iniciar|sesión|cuenta|correo|contraseña|tarjeta|tarjetas|perfil|mensaje|mensajes|notificaciones|ajustes|configuración|todo|todos|básico|ilimitad[oa]s?|soporte|gratis|mes|año|personalizad[oa]s?)\b", re.I)
BAD_KEYS = {"id", "key", "icon", "path", "to", "href", "className", "class", "color", "bg", "type", "kind", "value", "name", "field", "route", "match", "src", "url", "image", "img", "variant", "size", "font", "preset", "slug", "code", "country", "currency", "locale", "lang", "testid", "testId", "data-testid", "status", "mode", "tab", "step", "role", "action", "method", "format", "emoji", "ext", "mime"}


def ok(s):
    s = s.strip()
    if len(s) < 3 or len(s) > 400 or not LETTER.search(s) or "${" in s or "{" in s or s.startswith(("/", "http", "#", "@", "data:")) or "@" in s and "." in s:
        return False
    if not SPANISH.search(s) and " " not in s:
        return False
    if re.fullmatch(r"[\w./:-]+", s) and " " not in s:
        return False
    return True


def sweep(path):
    full = os.path.join(ROOT, path); src = open(full, encoding="utf-8").read(); found = []
    # ya envuelto: __t("...") → saltar
    def val(m):
        key, q, s = m.group(1), m.group(2), m.group(3)
        if key in BAD_KEYS or not ok(s):
            return m.group(0)
        found.append(s); return f'{key}: __t({json.dumps(s, ensure_ascii=False)})'
    src = re.sub(r'(?<!__t\()\b([A-Za-z_]\w*)\s*:\s*(["\'])((?:(?!\2)[^\\\n])+)\2', val, src)
    def item(m):
        pre, q, s, post = m.group(1), m.group(2), m.group(3), m.group(4)
        if not ok(s):
            return m.group(0)
        found.append(s); return f'{pre}__t({json.dumps(s, ensure_ascii=False)}){post}'
    src = re.sub(r'(\[\s*|,\s*\n?\s*)(["\'])((?:(?!\2)[^\\\n])+)\2(\s*(?:,|\]))', item, src)
    if found:
        if 't as __t' not in src:
            m = re.search(r"^import .*?;\s*$", src, re.M); imp = 'import { t as __t } from "@/contexts/LanguageContext";'
            src = (src[: m.end()] + "\n" + imp + src[m.end():]) if m else imp + "\n" + src
        open(full, "w", encoding="utf-8").write(src)
    return found


en = json.load(open(os.path.join(ROOT, "i18n", "en.json")))
missing = set(json.load(open("/app/memory/patches/i18n_missing.json"))) if os.path.exists("/app/memory/patches/i18n_missing.json") else set()
missing = {m for m in missing if m not in en}
for p in sys.argv[1:]:
    got = sweep(p); print(p, len(got)); missing |= {g for g in got if g not in en}
json.dump(sorted(missing), open("/app/memory/patches/i18n_missing.json", "w"), ensure_ascii=False, indent=1)
print("missing total:", len(missing))
