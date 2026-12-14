#!/usr/bin/env python3
"""Aplica una entrega de BRUNO sobre /app SIN pisar cambios propios de Emergent.

Uso (desde la carpeta descomprimida del zip, la que contiene backend/ y frontend/):
    python3 tools/emergent_merge.py --target /app            # solo revisa y muestra el informe (no cambia nada)
    python3 tools/emergent_merge.py --target /app --apply    # aplica lo seguro y deja los conflictos aparte

Cómo decide, archivo por archivo (compara el hash git de cada archivo):
  NUEVO       no existe en /app                       → se copia.
  IGUAL       /app ya tiene exactamente esta versión  → no se toca.
  SEGURO      /app tiene una versión que salió de BRUNO (está en el historial de entregas) → se reemplaza.
  CONFLICTO   /app tiene una versión que NO salió de BRUNO (la cambió Emergent u otra persona)
              → NO se toca; la versión nueva queda en /app/_bruno_incoming/<ruta> para fusionarla a mano,
                conservando los arreglos propios de /app y agregando lo nuevo.
Nunca borra nada. Nunca toca .env, secretos, .git, memory/, test_reports/ ni .emergent/.
"""
import argparse, hashlib, json, os, shutil, sys

SKIP_PREFIX = (".git/", "memory/", "test_reports/", ".emergent/", "_bruno_incoming/")


def blob_sha(path):
    if os.path.islink(path):  # git guarda los enlaces simbólicos como el texto de su destino
        data = os.readlink(path).encode()
    else:
        with open(path, "rb") as f:
            data = f.read()
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def skip(rel):
    base = os.path.basename(rel)
    return rel.startswith(SKIP_PREFIX) or (base.startswith(".env") and not base.endswith(".example"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--target", default="/app")
    ap.add_argument("--apply", action="store_true")
    a = ap.parse_args()
    src = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    man = json.load(open(os.path.join(src, "tools", "emergent_manifest.json")))
    known, head = man["known"], man["head_files"]
    res = {"NUEVO": [], "IGUAL": [], "SEGURO": [], "CONFLICTO": [], "OMITIDO": []}
    for rel, sha in sorted(head.items()):
        if skip(rel):
            res["OMITIDO"].append(rel); continue
        s, d = os.path.join(src, rel), os.path.join(a.target, rel)
        if not os.path.exists(s):
            continue
        if not os.path.lexists(d):
            kind = "NUEVO"
        else:
            cur = blob_sha(d)
            kind = "IGUAL" if cur == sha else "SEGURO" if cur in known.get(rel, []) else "CONFLICTO"
        res[kind].append(rel)
        if a.apply and kind in ("NUEVO", "SEGURO"):
            os.makedirs(os.path.dirname(d), exist_ok=True)
            if os.path.islink(d):
                os.unlink(d)  # no escribir a través de un enlace simbólico
            shutil.copy2(s, d)
        elif a.apply and kind == "CONFLICTO":
            inc = os.path.join(a.target, "_bruno_incoming", rel)
            os.makedirs(os.path.dirname(inc), exist_ok=True); shutil.copy2(s, inc)
    extra = []
    for root, dirs, files in os.walk(a.target):
        dirs[:] = [x for x in dirs if x not in (".git", "node_modules", "_bruno_incoming", "build", "__pycache__", ".venv", "venv")]
        for f in files:
            rel = os.path.relpath(os.path.join(root, f), a.target).replace(os.sep, "/")
            if rel not in head and not skip(rel):
                extra.append(rel)
    print(f"Entrega BRUNO {man['head']} → {a.target} ({'APLICADO' if a.apply else 'solo revisión, nada cambiado'})")
    for k in ("NUEVO", "SEGURO", "IGUAL", "CONFLICTO", "OMITIDO"):
        print(f"  {k:9} {len(res[k])}")
    print(f"  SOLO EN /app (se conservan, no se borran): {len(extra)}")
    if res["CONFLICTO"]:
        print("\nCONFLICTOS (cambiados en /app fuera de BRUNO; fusionar a mano"
              + (", la versión nueva está en _bruno_incoming/" if a.apply else "") + "):")
        for r in res["CONFLICTO"]:
            print("  -", r)
    if extra:
        print("\nSOLO EN /app (primeros 60):")
        for r in extra[:60]:
            print("  -", r)
    json.dump({**res, "solo_en_app": extra}, open(os.path.join(a.target if a.apply else src, "bruno_merge_report.json"), "w"), indent=1)
    return 0


if __name__ == "__main__":
    sys.exit(main())
