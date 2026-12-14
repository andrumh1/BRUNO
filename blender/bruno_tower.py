# BRUNO · Torre del B-Mall en Blender
# Construye la torre con medidas iguales a la app (W 46, D 30, piso 8 m), aplica los
# materiales BRUNO-1K, hornea la luz (lightmaps) y exporta módulos .glb livianos.
# Todo se guarda en BRUNO APP/BLENDER. No toca nada fuera de esa carpeta.
import bpy, bmesh, os, json, math, time, traceback
from mathutils import Vector

ROOT = r"C:\Users\braya\Desktop\BRUNO\2026\BRUNO APP\BLENDER"
MATDIR = os.path.join(ROOT, "materials", "BRUNO-Materiales-1K")
OUT_GLB = os.path.join(ROOT, "export")
OUT_LM = os.path.join(ROOT, "export", "lightmaps")
OUT_RENDER = os.path.join(ROOT, "renders")
for d in (OUT_GLB, OUT_LM, OUT_RENDER):
    os.makedirs(d, exist_ok=True)
LOG = os.path.join(ROOT, "log.txt")
CFG = globals().get("BRUNO_CFG", {})
DO_BAKE = CFG.get("bake", True)
DO_RENDER = CFG.get("render", True)
SAMPLES = CFG.get("samples", 96)
LM_FLOOR = CFG.get("lm", 1024)

def log(msg):
    line = time.strftime("%H:%M:%S ") + msg
    print(line)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(line + "\n")

# ---------------- medidas (iguales a engine.js / architecture.js) ----------------
W, D, FH, N = 46.0, 30.0, 8.0, 5
T, RAD = 1.25, 7.0
PL = dict(w=W + 9, d=D + 9, r=RAD + 4.5, h=2.8)
POOLS = [(-W / 2 + 6 + i * (W - 12) / 5, -D / 2 + 6 + j * (D - 12) / 2) for i in range(6) for j in range(3)]
COLS = [(cx, cz) for cx in (-W / 2 + 9, 0, W / 2 - 9) for cz in (-D / 2 + 1.5, D / 2 - 1.5)]
# app (x, z) -> blender (x, -z)
def P(x, z, y=0.0):
    return Vector((x, -z, y))

def rounded_rect(w, d, r, seg=14):
    pts = []
    cs = [(w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, math.pi / 2), (-w / 2 + r, -d / 2 + r, math.pi), (w / 2 - r, -d / 2 + r, 3 * math.pi / 2)]
    for cx, cz, a0 in cs:
        for k in range(seg + 1):
            a = a0 + (k / seg) * math.pi / 2
            pts.append((cx + math.cos(a) * r, cz + math.sin(a) * r))
    return pts

def spaced(pts, step):
    out, acc = [], 0.0
    closed = pts + [pts[0]]
    for a, b in zip(closed, closed[1:]):
        L = math.dist(a, b)
        t = 0.0
        while acc + (L - t) >= step:
            t += step - acc
            acc = 0.0
            f = t / L
            out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
        acc += L - t
    return out

# ---------------- escena limpia ----------------
def reset():
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.lights, bpy.data.cameras, bpy.data.materials, bpy.data.images, bpy.data.worlds):
        for x in list(coll):
            coll.remove(x)
    MATS.clear()
    sc.unit_settings.system = 'METRIC'
    sc.render.engine = 'CYCLES'
    try:
        sc.cycles.device = 'CPU'
    except Exception:
        pass
    sc.cycles.samples = SAMPLES
    sc.view_settings.view_transform = 'AgX'
    return sc

# ---------------- materiales ----------------
CATALOG = {}
try:
    with open(os.path.join(MATDIR, "materials.json"), encoding="utf-8") as f:
        for m in json.load(f)["materials"]:
            CATALOG[m["id"]] = m
except Exception as e:
    log("materials.json no encontrado: %s" % e)

MATS = {}
def mat(name, pack=None, color=(0.9, 0.88, 0.85), rough=0.5, metal=0.0, emit=None, emit_str=0.0, transmission=0.0, alpha=1.0, normal=1.0, tint=None):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bs = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bs.outputs[0], out.inputs[0])
    bs.inputs["Base Color"].default_value = (*color, 1)
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    if transmission:
        bs.inputs["Transmission Weight"].default_value = transmission
        bs.inputs["IOR"].default_value = 1.45
    if alpha < 1:
        bs.inputs["Alpha"].default_value = alpha
    if emit:
        bs.inputs["Emission Color"].default_value = (*emit, 1)
        bs.inputs["Emission Strength"].default_value = emit_str
    entry = CATALOG.get(pack) if pack else None
    if entry:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        uvn = nt.nodes.new("ShaderNodeUVMap")
        uvn.uv_map = "UVMap"
        mp = nt.nodes.new("ShaderNodeMapping")
        tm = entry.get("tileMeters", [1, 1])
        mp.inputs["Scale"].default_value = (1 / tm[0], 1 / tm[1], 1)
        nt.links.new(uvn.outputs[0], mp.inputs[0])
        def img(key, noncolor):
            rel = entry["maps"].get(key)
            if not rel:
                return None
            pth = os.path.join(MATDIR, rel.replace("/", os.sep))
            if not os.path.exists(pth):
                return None
            n = nt.nodes.new("ShaderNodeTexImage")
            n.image = bpy.data.images.load(pth, check_existing=True)
            if noncolor:
                n.image.colorspace_settings.name = "Non-Color"
            nt.links.new(mp.outputs[0], n.inputs[0])
            return n
        bc = img("baseColor", False)
        if bc:
            if tint:
                mix = nt.nodes.new("ShaderNodeMix")
                mix.data_type = 'RGBA'
                mix.blend_type = 'MULTIPLY'
                mix.inputs[0].default_value = 1.0
                nt.links.new(bc.outputs[0], mix.inputs[6])
                mix.inputs[7].default_value = (*tint, 1)
                nt.links.new(mix.outputs[2], bs.inputs["Base Color"])
            else:
                nt.links.new(bc.outputs[0], bs.inputs["Base Color"])
        rg = img("roughness", True)
        if rg:
            nt.links.new(rg.outputs[0], bs.inputs["Roughness"])
        nm = img("normal", True)
        if nm:
            nmn = nt.nodes.new("ShaderNodeNormalMap")
            nmn.inputs["Strength"].default_value = normal
            nt.links.new(nm.outputs[0], nmn.inputs["Color"])
            nt.links.new(nmn.outputs[0], bs.inputs["Normal"])
    m["bruno_pack"] = pack or ""
    MATS[name] = m
    return m

def build_materials():
    mat("floor", "01-ivory-travertine-tile", rough=0.35)
    mat("ceiling", "02-ivory-travertine-solid", rough=0.8, tint=(1.0, 0.98, 0.95), normal=0.3)
    mat("steel", "19-brushed-steel", color=(0.95, 0.94, 0.93), rough=0.32, metal=0.55)
    mat("stone", "02-ivory-travertine-solid", rough=0.6)
    mat("wall", "02-ivory-travertine-solid", rough=0.65, normal=0.5)
    mat("glass", None, color=(0.93, 0.96, 0.97), rough=0.04, transmission=1.0)
    mat("emit_warm", None, color=(1, 0.8, 0.55), emit=(1.0, 0.78, 0.52), emit_str=18)
    mat("emit_cabin", None, color=(1, 0.6, 0.25), emit=(1.0, 0.55, 0.18), emit_str=10)
    mat("emit_shaft", None, color=(1, 0.7, 0.4), emit=(1.0, 0.68, 0.38), emit_str=4)
    mat("pot", "02-ivory-travertine-solid", color=(0.95, 0.93, 0.9), rough=0.5, normal=0.4)
    mat("leaf", None, color=(0.18, 0.42, 0.14), rough=0.6)
    mat("soil", None, color=(0.12, 0.09, 0.07), rough=0.9)

# ---------------- utilidades de malla ----------------
def obj_from_bm(name, bm, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for m in mats:
        me.materials.append(MATS[m])
    return ob

def uv_meters(ob):
    """UV en metros por proyección de caja (igual que la app: repetición = 1 / tamaño)."""
    me = ob.data
    for l in list(me.uv_layers):
        me.uv_layers.remove(l)
    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            c = ob.matrix_world @ l.vert.co
            if ax == 2:
                l[uv].uv = (c.x, c.y)
            elif ax == 1:
                l[uv].uv = (c.x, c.z)
            else:
                l[uv].uv = (c.y, c.z)
    bm.to_mesh(me)
    bm.free()

def prism(points, z0, h, bevel=0.0, mats=("floor", "steel", "ceiling"), name="prism"):
    bm = bmesh.new()
    vs = [bm.verts.new((x, -z, z0)) for x, z in points]
    f = bm.faces.new(vs)
    if f.normal.z < 0:
        f.normal_flip()
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    top = [v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=top, vec=(0, 0, h))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0:
        ring = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        bmesh.ops.bevel(bm, geom=ring, offset=bevel, segments=2, affect='EDGES', profile=0.5)
    for fc in bm.faces:
        nz = fc.normal.z
        fc.material_index = 0 if nz > 0.95 else (2 if nz < -0.95 else 1)
    return obj_from_bm(name, bm, mats)

def box(name, size, loc, m):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
        v.co += Vector(loc)
    return obj_from_bm(name, bm, [m])

def cylinder(name, r, h, loc, m, seg=16, r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    for v in bm.verts:
        v.co.z += h / 2
        v.co += Vector(loc)
    ob = obj_from_bm(name, bm, [m])
    for p in ob.data.polygons:
        p.use_smooth = abs(p.normal.z) < 0.5
    return ob

def tube_along(name, pts2d, y, radius, m, closed=True):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 3
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts2d) - 1)
    for i, (x, z) in enumerate(pts2d):
        sp.points[i].co = (x, -z, y, 1)
    sp.use_cyclic_u = closed
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(MATS[m])
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.convert(target='MESH')
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob

def band(name, pts2d, y0, h, thick, m):
    bm = bmesh.new()
    lo = [bm.verts.new((x, -z, y0)) for x, z in pts2d]
    hi = [bm.verts.new((x, -z, y0 + h)) for x, z in pts2d]
    n = len(pts2d)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    ob = obj_from_bm(name, bm, [m])
    sol = ob.modifiers.new("solid", 'SOLIDIFY')
    sol.thickness = thick
    apply_mods(ob)
    return ob

def apply_mods(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    for md in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=md.name)

def join(objs, name):
    objs = [o for o in objs if o]
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob

def plant(name, x, z, y, sc=1.0):
    parts = [cylinder(name + "_pot", 0.75 * sc, 1.3 * sc, P(x, z, y), "pot", seg=20, r2=0.62 * sc)]
    parts.append(cylinder(name + "_soil", 0.66 * sc, 0.05, P(x, z, y + 1.22 * sc), "soil", seg=16))
    bm = bmesh.new()
    blades = 16
    for k in range(blades):
        a = k / blades * math.tau + (k % 3) * 0.3
        L = (1.5 + (k * 37 % 10) / 12) * sc
        lean = 0.35 + (k % 4) * 0.12
        prev = None
        for s in range(6):
            t = s / 5
            w = 0.16 * sc * math.sin(math.pi * min(0.98, t * 0.9 + 0.05))
            r = math.sin(t * lean * 2.2) * L * 0.55
            hgt = math.sin(t * math.pi / 2) * L
            cx, cz = x + math.cos(a) * r, z + math.sin(a) * r
            px, pz = -math.sin(a) * w, math.cos(a) * w
            v1 = bm.verts.new((cx + px, -(cz + pz), y + 1.25 * sc + hgt))
            v2 = bm.verts.new((cx - px, -(cz - pz), y + 1.25 * sc + hgt))
            if prev:
                bm.faces.new((prev[0], prev[1], v2, v1))
            prev = (v1, v2)
    leaves = obj_from_bm(name + "_leaves", bm, ["leaf"])
    leaves.modifiers.new("s", 'SOLIDIFY').thickness = 0.01
    apply_mods(leaves)
    parts.append(leaves)
    return parts

# ---------------- módulos ----------------
def build_floor(name):
    parts = []
    slab = prism(rounded_rect(W, D, RAD, 14), -T, T, bevel=0.07, name=name + "_slab")
    parts.append(slab)
    rail = rounded_rect(W - 0.7, D - 0.7, RAD - 0.35, 14)
    parts.append(band(name + "_glass", rail, 0.05, 1.07, 0.03, "glass"))
    parts.append(tube_along(name + "_toprail", rail, 1.16, 0.075, "steel"))
    parts.append(tube_along(name + "_lowrail", rail, 0.1, 0.045, "steel"))
    for i, (x, z) in enumerate(spaced(rail, 2.8)):
        parts.append(cylinder("%s_post%d" % (name, i), 0.05, 1.12, P(x, z, 0.02), "steel", seg=8))
    wallH = FH - T - 0.05
    ww = W - RAD * 2 + 4
    parts.append(box(name + "_wall", (ww, 0.35, wallH), P(0, -D / 2 + 1.2, wallH / 2), "wall"))
    # zócalo y cornisa de acero en la pared, y bañadores de luz arriba
    parts.append(box(name + "_wallbase", (ww, 0.42, 0.18), P(0, -D / 2 + 1.25, 0.09), "steel"))
    for i in range(10):
        x = -ww / 2 + (i + 0.5) * ww / 10
        parts.append(box("%s_wash%d" % (name, i), (0.5, 0.06, 0.05), P(x, -D / 2 + 1.42, wallH - 0.25), "emit_warm"))
    # luminarias empotradas en el cielo raso (bajo la losa)
    for i, (x, z) in enumerate(POOLS):
        parts.append(cylinder("%s_fix%d" % (name, i), 0.24, 0.03, P(x, z, -T - 0.025), "emit_warm", seg=16))
    for i, (x, z) in enumerate(COLS):
        parts.append(cylinder("%s_col%d" % (name, i), 0.26, FH - T, P(x, z, 0), "steel", seg=20))
    ob = join(parts, name)
    return ob

def build_base(name):
    parts = []
    top = -T - 0.12
    plinth = prism(rounded_rect(PL["w"], PL["d"], PL["r"], 16), top - PL["h"], PL["h"], bevel=0.09, mats=("stone", "steel", "stone"), name=name + "_plinth")
    parts.append(plinth)
    # puntos de luz en la cara del zócalo y en su borde
    ring = rounded_rect(PL["w"] + 0.02, PL["d"] + 0.02, PL["r"] + 0.01, 16)
    for i, (x, z) in enumerate(spaced(ring, 4.2)):
        l = math.hypot(x, z) or 1
        ob = cylinder("%s_led%d" % (name, i), 0.13, 0.06, (0, 0, 0), "emit_warm", seg=12)
        ob.rotation_euler = (math.pi / 2, 0, math.atan2(-z, x) + math.pi / 2)
        ob.location = P(x + x / l * 0.08, z + z / l * 0.08, top - PL["h"] * 0.55)
        apply_transform(ob)
        parts.append(ob)
    edge = rounded_rect(PL["w"] - 1.6, PL["d"] - 1.6, PL["r"] - 0.8, 16)
    for i, (x, z) in enumerate(spaced(edge, 5.5)):
        parts.append(cylinder("%s_edge%d" % (name, i), 0.12, 0.03, P(x, z, top), "emit_warm", seg=12))
    steps, sh = 6, PL["h"] / 6
    for k in range(steps):
        zz = PL["d"] / 2 + 0.4 + k * 0.8
        hgt = (steps - k) * sh
        parts.append(box("%s_step%d" % (name, k), (10, 0.8, hgt), P(0, zz, top - PL["h"] + hgt / 2), "stone"))
        parts.append(box("%s_nose%d" % (name, k), (9.6, 0.06, 0.04), P(0, zz + 0.37, top - PL["h"] + hgt + 0.02), "emit_warm"))
    # barandas de la escalera
    for sx in (-5.2, 5.2):
        parts.append(box("%s_cheek%d" % (name, int(sx)), (0.4, 4.8, 0.9), P(sx, PL["d"] / 2 + 2.4, top - PL["h"] * 0.55), "steel"))
    parts += plant(name + "_p1", -6.8, PL["d"] / 2 - 1.4, top, 1.6)
    parts += plant(name + "_p2", 6.8, PL["d"] / 2 - 1.4, top, 1.6)
    parts += plant(name + "_p3", -PL["w"] / 2 + 2.4, PL["d"] / 2 - 2.6, top, 1.4)
    parts += plant(name + "_p4", PL["w"] / 2 - 2.4, -PL["d"] / 2 + 2.6, top, 1.4)
    return join(parts, name)

def apply_transform(ob):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

TW, TD = 3.2, 3.6
X0, Z0 = W / 2 + 2.1, 3.0
def build_elev_seg(name):
    """Un tramo de la torre del ascensor de un piso de alto. Origen = base del tramo."""
    parts = []
    for sx, sz in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        parts.append(box("%s_post%d%d" % (name, sx, sz), (0.24, 0.24, FH), P(sx * TW / 2, sz * TD / 2, FH / 2), "steel"))
    parts.append(box(name + "_shell", (TW, TD, FH), P(0, 0, FH / 2), "glass"))
    for k, (sx, sz, w, d) in enumerate(((0, TD / 2 + 0.05, TW, 0.08), (0, -TD / 2 - 0.05, TW, 0.08), (TW / 2 + 0.05, 0, 0.08, TD))):
        parts.append(box("%s_bar%d" % (name, k), (w, d, 0.1), P(sx, sz, T + 0.02), "emit_warm"))
    parts.append(box(name + "_bridge", (1.6, 2.6, 0.3), P(-TW / 2 - 0.55, 0, T - 0.15), "steel"))
    parts.append(box(name + "_cab", (TW * 0.78, TD * 0.6, 1.5), P(0, TD * 0.12, T + 1.2), "emit_cabin"))
    for k, rot in enumerate((0, math.pi / 2)):
        ob = box("%s_core%d" % (name, k), (TW * 0.9, 0.02, FH), (0, 0, FH / 2), "emit_shaft")
        ob.rotation_euler.z = rot
        apply_transform(ob)
        parts.append(ob)
    return join(parts, name)

def build_elev_cap(name):
    parts = []
    h = 4.5
    for sx, sz in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        parts.append(box("%s_post%d%d" % (name, sx, sz), (0.24, 0.24, h), P(sx * TW / 2, sz * TD / 2, h / 2), "steel"))
    parts.append(box(name + "_shell", (TW, TD, h), P(0, 0, h / 2), "glass"))
    parts.append(box(name + "_cap", (TW + 0.5, TD + 0.5, 0.45), P(0, 0, h + 0.22), "steel"))
    return join(parts, name)

def build_roof(name):
    slab = prism(rounded_rect(W, D, RAD, 14), -T, T, bevel=0.07, mats=("stone", "steel", "ceiling"), name=name + "_slab")
    parts = [slab]
    for i, (x, z) in enumerate(POOLS):
        parts.append(cylinder("%s_fix%d" % (name, i), 0.24, 0.03, P(x, z, -T - 0.025), "emit_warm", seg=16))
    return join(parts, name)

# ---------------- luces para hornear / renderizar ----------------
def lights():
    sc = bpy.context.scene
    world = bpy.data.worlds.new("World")
    sc.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = next((n for n in nt.nodes if n.type == 'BACKGROUND'), None)
    if bg is None:
        bg = nt.nodes.new("ShaderNodeBackground")
    wo = next((n for n in nt.nodes if n.type == 'OUTPUT_WORLD'), None) or nt.nodes.new("ShaderNodeOutputWorld")
    if not wo.inputs[0].links:
        nt.links.new(bg.outputs[0], wo.inputs[0])
    hdr = os.path.join(MATDIR, "environment", "Royal-Esplanade-1K.hdr")
    if os.path.exists(hdr):
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(hdr, check_existing=True)
        nt.links.new(env.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = CFG.get('world', 0.28)
    sun = bpy.data.lights.new("Sun", 'SUN')
    sun.energy = CFG.get('sun', 0.9)
    sun.angle = math.radians(8)
    sun.color = (1.0, 0.95, 0.88)
    so = bpy.data.objects.new("Sun", sun)
    so.rotation_euler = (math.radians(52), 0, math.radians(-35))
    sc.collection.objects.link(so)
    # luz cálida de cada luminaria del cielo raso
    for fi in range(N):
        for (x, z) in POOLS:
            L = bpy.data.lights.new("Spot", 'SPOT')
            L.energy = CFG.get('spot', 900)
            L.spot_size = math.radians(120)
            L.spot_blend = 0.8
            L.shadow_soft_size = 0.25
            L.color = (1.0, 0.8, 0.58)
            o = bpy.data.objects.new("Spot", L)
            o.location = P(x, z, (fi + 1) * FH - T - 0.08)
            sc.collection.objects.link(o)
        # bañadores sobre la pared del fondo (abanicos de luz como en la referencia)
        ww = W - RAD * 2 + 4
        for i in range(10):
            x = -ww / 2 + (i + 0.5) * ww / 10
            L = bpy.data.lights.new("Wash", 'SPOT')
            L.energy = CFG.get('wash', 140)
            L.spot_size = math.radians(70)
            L.spot_blend = 0.6
            L.shadow_soft_size = 0.05
            L.color = (1.0, 0.78, 0.52)
            o = bpy.data.objects.new("Wash", L)
            o.location = P(x, -D / 2 + 1.75, fi * FH + FH - T - 0.35)
            o.rotation_euler = (math.radians(12), 0, 0)
            sc.collection.objects.link(o)

# ---------------- horneado ----------------
NO_LM = {"glass", "emit_warm", "emit_cabin", "emit_shaft"}
def lightmap_uv(ob, margin=0.003):
    """UV de luz solo para las superficies que reciben luz (vidrio y luces quedan fuera: más resolución)."""
    me = ob.data
    if "Lightmap" not in me.uv_layers:
        me.uv_layers.new(name="Lightmap")
    me.uv_layers.active = me.uv_layers["Lightmap"]
    skip = {i for i, s in enumerate(ob.material_slots) if s.material and s.material.name in NO_LM}
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(me)
    for f in bm.faces:
        f.select_set(f.material_index not in skip)
    bm.select_flush_mode()
    bmesh.update_edit_mesh(me)
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin, area_weight=0.0, correct_aspect=True, scale_to_bounds=True)
    bm = bmesh.from_edit_mesh(me)
    uv = bm.loops.layers.uv["Lightmap"]
    for f in bm.faces:
        if f.material_index in skip:
            for l in f.loops:
                l[uv].uv = (0.999, 0.999)
    bmesh.update_edit_mesh(me)
    bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers.active = me.uv_layers["UVMap"]
    me.uv_layers["UVMap"].active_render = True

def bake(ob, size):
    img = bpy.data.images.new(ob.name + "_light", size, size, float_buffer=True)
    for slot in ob.material_slots:
        m = slot.material
        nt = m.node_tree
        n = nt.nodes.get("BAKE") or nt.nodes.new("ShaderNodeTexImage")
        n.name = "BAKE"
        n.image = img
        uvn = nt.nodes.get("BAKE_UV") or nt.nodes.new("ShaderNodeUVMap")
        uvn.name = "BAKE_UV"
        uvn.uv_map = "Lightmap"
        if not n.inputs[0].links:
            nt.links.new(uvn.outputs[0], n.inputs[0])
        for x in nt.nodes:
            x.select = False
        n.select = True
        nt.nodes.active = n
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    sc = bpy.context.scene
    sc.render.bake.margin = 6
    sc.render.bake.use_selected_to_active = False
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, uv_layer="Lightmap", margin=6)
    # normaliza a 0..1 (guardando la escala) y guarda PNG lineal
    import numpy as np
    px = np.empty(size * size * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    rgb = px.reshape(-1, 4)[:, :3]
    lum = rgb.max(axis=1)
    hi = float(np.percentile(lum[lum > 1e-4], 99.5)) if (lum > 1e-4).any() else 1.0
    hi = max(hi, 1e-3)
    out = px.reshape(-1, 4).copy()
    out[:, :3] = np.clip(rgb / hi, 0, 1)
    out[:, 3] = 1
    o8 = bpy.data.images.new(ob.name + "_lm8", size, size, float_buffer=False)
    o8.colorspace_settings.name = "Non-Color"
    o8.pixels.foreach_set(out.ravel())
    path = os.path.join(OUT_LM, ob.name + "_light.png")
    o8.filepath_raw = path
    o8.file_format = 'PNG'
    o8.save()
    for slot in ob.material_slots:
        nt = slot.material.node_tree
        for k in ("BAKE", "BAKE_UV"):
            if nt.nodes.get(k):
                nt.nodes.remove(nt.nodes[k])
    return hi

# ---------------- exportar ----------------
def export(ob, at_origin=True):
    saved = ob.location.copy()
    if at_origin:
        ob.location = (0, 0, 0)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    path = os.path.join(OUT_GLB, ob.name + ".glb")
    kw = dict(filepath=path, use_selection=True, export_format='GLB', export_yup=True, export_apply=True,
              export_texcoords=True, export_normals=True, export_materials='EXPORT', export_image_format='NONE',
              export_cameras=False, export_lights=False, export_extras=True)
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError:
        kw.pop("export_image_format", None)
        bpy.ops.export_scene.gltf(**kw)
    ob.location = saved
    return os.path.getsize(path)

def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)

# ---------------- render de vista previa ----------------
def render_preview(path, res=(720, 1280)):
    sc = bpy.context.scene
    cam = bpy.data.cameras.new("Cam")
    cam.lens = 40
    co = bpy.data.objects.new("Cam", cam)
    sc.collection.objects.link(co)
    h = N * FH
    target = Vector((3, 0, h * 0.40))
    co.location = target + Vector((-64, -98, 66))
    d = target - co.location
    co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.film_transparent = True
    sc.cycles.use_denoising = True
    sc.render.filepath = path
    sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)

# ---------------- principal ----------------
def main():
    t0 = time.time()
    log("== Torre B-Mall: inicio ==")
    reset()
    build_materials()
    log("materiales listos (%d con texturas del paquete)" % sum(1 for m in MATS.values() if m["bruno_pack"]))
    floors = []
    master = build_floor("BM_Floor")
    for o in (master,):
        uv_meters(o)
    for fi in range(N):
        if fi == 2:
            master.location = (0, 0, fi * FH)
            floors.append(master)
        else:
            c = master.copy()  # comparte la malla (instancia)
            c.name = "floor_%d" % fi
            bpy.context.scene.collection.objects.link(c)
            c.location = (0, 0, fi * FH)
            floors.append(c)
    base = build_base("BM_Base"); uv_meters(base)
    roof = build_roof("BM_Roof"); uv_meters(roof)
    roof.location = (0, 0, N * FH)
    seg = build_elev_seg("BM_ElevSeg"); uv_meters(seg)
    segs = []
    for i in range(N):
        s = seg if i == 2 else seg.copy()
        if s is not seg:
            s.name = "elev_%d" % i
            bpy.context.scene.collection.objects.link(s)
        s.location = P(X0, Z0, i * FH - T)
        segs.append(s)
    cap = build_elev_cap("BM_ElevCap"); uv_meters(cap)
    cap.location = P(X0, Z0, N * FH - T)
    # el vidrio no proyecta sombra al hornear (como en la app)
    lights()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "bmall_tower.blend"))
    stats = {}
    modules = [(master, LM_FLOOR), (base, LM_FLOOR), (roof, LM_FLOOR // 2), (seg, LM_FLOOR // 4), (cap, LM_FLOOR // 4)]
    for ob, size in modules:
        lightmap_uv(ob)
    log("geometría lista: " + ", ".join("%s %d tri" % (o.name, tris(o)) for o, _ in modules))
    for ob, size in modules:
        stats[ob.name] = {"tris": tris(ob), "glb_bytes": export(ob), "lightmap": ob.name + "_light.png", "lightmap_size": size}
    log("glb exportados en BLENDER/export")
    if DO_BAKE:
        bpy.context.scene.cycles.samples = SAMPLES
        for ob, size in modules:
            t = time.time()
            stats[ob.name]["lightmap_scale"] = bake(ob, size)
            log("horneado %s (%dpx) en %ds" % (ob.name, size, time.time() - t))
    with open(os.path.join(OUT_GLB, "bmall_tower.json"), "w", encoding="utf-8") as f:
        json.dump({"units": "m", "W": W, "D": D, "FH": FH, "T": T, "elevator": [X0, Z0], "modules": stats,
                   "placement": {"BM_Floor": "y = fi*FH", "BM_Base": "y = 0", "BM_Roof": "y = n*FH",
                                 "BM_ElevSeg": "(X0, i*FH - T, Z0)", "BM_ElevCap": "(X0, n*FH - T, Z0)"},
                   "lightmapUV": "uv1 (Lightmap), linear, multiply by lightmap_scale"}, f, indent=1)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "bmall_tower.blend"))
    if DO_RENDER:
        t = time.time()
        render_preview(os.path.join(OUT_RENDER, "tower_preview.png"))
        log("render de vista previa en %ds" % (time.time() - t))
    log("== listo en %ds ==" % (time.time() - t0))

try:
    main()
except Exception:
    log("ERROR\n" + traceback.format_exc())
    raise
