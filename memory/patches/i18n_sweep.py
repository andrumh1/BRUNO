"""Barrido de textos de interfaz sin traducir en src/**/*.jsx|js → los envuelve en __t("...") y lista las claves nuevas.
Uso: python3 i18n_sweep.py [--apply] [--limit N] [paths...]
Cubre: nodos de texto JSX, atributos (placeholder/title/aria-label/label/alt/...), toasts (brunoToast.x / toast.x) y window.confirm/alert.
No toca: strings con ${}, {}, URLs, clases, identificadores, SOLO MAYÚSCULAS, ni archivos de i18n/ui.
"""
import json, os, re, sys, glob

ROOT = "/app/frontend/src"
SKIP_DIRS = ("/components/ui/", "/i18n/", "/lib/", "/hooks/", "/native/", "/contexts/")
ATTRS = ("placeholder", "title", "aria-label", "label", "alt", "description", "hint", "subtitle", "emptyText", "confirmText", "cancelText", "helper", "tooltip", "caption", "sublabel", "heading", "cta", "ariaLabel", "okText", "emptyLabel")
LETTER = re.compile(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]")
LOWER = re.compile(r"[a-záéíóúüñ]")
IDENT = re.compile(r"^[\w./:@#%&?=+\-\s]*$")  # sin espacios reales con letras minúsculas → se evalúa aparte
URLISH = re.compile(r"https?://|^/|\.(png|jpg|svg|webp|mp4|json)$|^@|^#\w+$|^\$|\{|\}|`|^[\d\s.,:%/€$+\-·—–()]+$|&quot;|&amp;|@\w+\.\w+")
CODE = re.compile(r"&&|\|\||===|==|!=|\?\s*$|^\s*:|[;=\[\]]|\.\w+\(|\bnull\b|\btrue\b|\bfalse\b|\w\.\w+\b(?!\.)|^\(|\)\s*\?|=>|^\)")
SPANISH_HINT = re.compile(r"[áéíóúñ¿¡]|\b(el|la|los|las|de|del|un|una|y|o|tu|tus|su|sus|para|con|sin|por|que|en|al|se|no|sí|más|ya|aquí|ahora|hoy|este|esta|esto|nuevo|nueva|ver|crear|guardar|cancelar|cerrar|abrir|buscar|enviar|compartir|seguir|cargando|publicar|editar|eliminar|borrar|añadir|agregar|elegir|activar|iniciar|sesión|cuenta|correo|contraseña|tarjeta|tarjetas|perfil|mensaje|mensajes|notificaciones|ajustes|configuración)\b", re.I)


def ok_text(s: str) -> bool:
    s = s.strip()
    if len(s) < 2 or len(s) > 220 or not LETTER.search(s) or not LOWER.search(s):
        return False
    if URLISH.search(s) or CODE.search(s):
        return False
    if re.fullmatch(r"[\w.-]+", s) and not SPANISH_HINT.search(s):  # identificador o palabra suelta en inglés (e.g. className)
        return False
    if not SPANISH_HINT.search(s) and " " not in s:  # palabra única sin pinta de español (e.g. "px", "flex")
        return False
    return True


def sweep_file(path: str, apply: bool):
    src = open(path, encoding="utf-8").read()
    orig = src
    found = []

    # 1) nodos de texto JSX: >texto<   (no dentro de llaves; el texto no contiene <, >, {, })
    def jsx_text(m):
        pre, ws1, txt, ws2, post = m.group(1), m.group(2), m.group(3), m.group(4), m.group(5)
        core = re.sub(r"\s+", " ", txt).strip()
        if len(core) > 600 or not ok_text(core) or re.match(r"^,\s*\w+:$", core) or re.match(r"^\)", core) or core.endswith("(") or len(core) < 3:
            return m.group(0)
        found.append(core)
        lead = " " if txt[:1] in (" ", "\t") and "\n" not in ws1 else ""
        trail = " " if txt[-1:] in (" ", "\t") and "\n" not in ws2 else ""
        return f'{pre}{ws1}{lead}{{__t({json.dumps(core, ensure_ascii=False)})}}{trail}{ws2}{post}'
    src = re.sub(r"(>)([ \t\n]*)([^<>{}\n][^<>{}]*?)([ \t\n]*)(<)", lambda m: jsx_text(m) if re.search(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]", m.group(3)) else m.group(0), src)
    # 1b) texto JSX pegado a una expresión: >Texto {x}<  ·  {x} texto<  ·  {x} texto {y}  (misma línea, fuera de template literals)
    def jsx_text_expr(m):
        if src_tl_odd(m.start()):
            return m.group(0)
        pre, txt, post = m.group(1), m.group(2), m.group(3)
        core = txt.strip()
        if len(core) < 3 or not ok_text(core) or not SPANISH_HINT.search(core) or core.endswith("(") or re.match(r"^\)", core) or re.search(r'[$"]', core):
            return m.group(0)
        found.append(core)
        lead = " " if txt[:1] == " " else ""; trail = " " if txt[-1:] == " " else ""
        return f'{pre}{lead}{{__t({json.dumps(core, ensure_ascii=False)})}}{trail}{post}'
    def src_tl_odd(pos):
        return src.count("`", 0, pos) % 2 == 1
    src = re.sub(r"([>}])([^<>{}\n]*[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][^<>{}\n]*)(\{)", jsx_text_expr, src)
    src = re.sub(r"(\})([^<>{}\n]*[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][^<>{}\n]*)(<)", jsx_text_expr, src)

    # 2) atributos literales
    def attr(m):
        name, q, val = m.group(1), m.group(2), m.group(3)
        if not ok_text(val):
            return m.group(0)
        found.append(val.strip())
        return f'{name}={{__t({json.dumps(val, ensure_ascii=False)})}}'
    src = re.sub(r"\b(" + "|".join(re.escape(a) for a in ATTRS) + r')=(["\'])((?:(?!\2)[^\\\n])+)\2', attr, src)

    # 3) toasts / confirm / alert con literal directo
    def call(m):
        fn, q, val = m.group(1), m.group(2), m.group(3)
        if not ok_text(val):
            return m.group(0)
        found.append(val.strip())
        return f'{fn}(__t({json.dumps(val, ensure_ascii=False)})'
    src = re.sub(r"((?:brunoToast|toast)\.(?:success|error|info|warning|message)|window\.confirm|window\.alert)\((['\"])((?:(?!\2)[^\\\n])+)\2", call, src)

    # 4) literales en expresiones JSX: cond && "Texto" · cond ? "Texto" : "Otro"  (solo con pinta clara de español)
    def cond(m):
        op, q, val = m.group(1), m.group(2), m.group(3)
        if len(val.strip()) < 4 or not ok_text(val) or not SPANISH_HINT.search(val) or re.search(r"[-_]\w+[-_]|^\w+-\w+$|^[a-z]+:[a-z]", val) or val.strip().lower() in ("en", "es", "mensaje", "y mandatory"):
            return m.group(0)
        found.append(val.strip())
        return f'{op}__t({json.dumps(val, ensure_ascii=False)})'
    src = re.sub(r"((?:\?|:|&&)\s*)(['\"])((?:(?!\2)[^\\\n])+)\2(?=\s*[}:)])", cond, src)

    if found and apply and src != orig:
        if "__t" not in orig and 'from "@/contexts/LanguageContext"' not in orig:
            # importar tras el primer import
            m = re.search(r"^import .*?;\s*$", src, re.M)
            imp = 'import { t as __t } from "@/contexts/LanguageContext";'
            src = (src[: m.end()] + "\n" + imp + src[m.end():]) if m else imp + "\n" + src
        elif "__t" not in orig:
            src = src.replace('from "@/contexts/LanguageContext";', 'from "@/contexts/LanguageContext";\nimport { t as __t } from "@/contexts/LanguageContext";', 1)
        open(path, "w", encoding="utf-8").write(src)
    return found


def main():
    apply = "--apply" in sys.argv
    paths = [a for a in sys.argv[1:] if not a.startswith("--")]
    files = []
    for p in (paths or [ROOT]):
        files += [f for f in glob.glob(os.path.join(p, "**", "*.js*"), recursive=True) if f.endswith((".js", ".jsx")) and not any(d in f for d in SKIP_DIRS)]
    all_found = {}
    for f in sorted(set(files)):
        got = sweep_file(f, apply)
        if got:
            all_found[f.replace(ROOT + "/", "")] = got
    total = sum(len(v) for v in all_found.values())
    uniq = sorted({s for v in all_found.values() for s in v})
    en = json.load(open(os.path.join(ROOT, "i18n", "en.json")))
    missing = [s for s in uniq if s not in en]
    print(f"files: {len(all_found)} strings: {total} unique: {len(uniq)} missing in en.json: {len(missing)}")
    json.dump(missing, open("/app/memory/patches/i18n_missing.json", "w"), ensure_ascii=False, indent=1)
    if "--verbose" in sys.argv:
        for f, v in list(all_found.items())[:40]:
            print(f, "→", v[:6])


main()
