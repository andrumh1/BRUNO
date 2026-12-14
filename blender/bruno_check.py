# BRUNO · prueba de entorno de Blender (no modifica nada fuera de BRUNO APP/BLENDER)
import bpy, sys, os, json, zipfile, platform
ROOT = r"C:\Users\braya\Desktop\BRUNO\2026\BRUNO APP"
OUT = os.path.join(ROOT, "BLENDER")
os.makedirs(OUT, exist_ok=True)
info = {"blender": bpy.app.version_string, "python": sys.version, "platform": platform.platform()}
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    devs = []
    for t in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
        try:
            prefs.compute_device_type = t
            prefs.get_devices()
            devs += [(t, d.name, d.type) for d in prefs.devices if d.type != "CPU"]
        except Exception:
            pass
    info["gpu_devices"] = devs
    info["cpu_count"] = os.cpu_count()
except Exception as e:
    info["gpu_error"] = str(e)
mat_dir = os.path.join(OUT, "materials")
src = os.path.join(ROOT, "REFERENCIAS Y MATERIALES", "materials.zip")
if os.path.exists(src) and not os.path.isdir(mat_dir):
    with zipfile.ZipFile(src) as z:
        z.extractall(mat_dir)
listing = []
for dp, dn, fn in os.walk(mat_dir):
    for f in fn:
        listing.append(os.path.relpath(os.path.join(dp, f), mat_dir).replace("\\", "/"))
info["materials_files"] = len(listing)
info["materials_sample"] = sorted(listing)[:400]
with open(os.path.join(OUT, "check.json"), "w", encoding="utf-8") as f:
    json.dump(info, f, indent=1)
print("BRUNO CHECK OK ->", os.path.join(OUT, "check.json"))
