# BRUNO · Avatar inicial low-poly facetado (referencia avatar.png).
# Piezas separadas con el pivote donde la app las anima (cadera, hombro), para que la app siga
# cambiando colores, ropa y accesorios igual que hoy. Exporta avatar_parts.glb y un render.
import bpy, bmesh, os, math, time, random
from mathutils import Vector, Matrix

ROOT = r"C:\Users\braya\Desktop\BRUNO\2026\BRUNO APP\BLENDER"
OUT = os.path.join(ROOT, "export")
REN = os.path.join(ROOT, "renders")
HDR = os.path.join(ROOT, "materials", "BRUNO-Materiales-1K", "environment", "Royal-Esplanade-1K.hdr")
LOG = os.path.join(ROOT, "log.txt")
CFG = globals().get("BRUNO_CFG", {})
def log(m):
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(time.strftime("%H:%M:%S ") + m + "\n")
random.seed(7)

sc = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
    for x in list(coll):
        coll.remove(x)

# app (x, y, z) -> blender (x, -z, y)
def A(x, y, z):
    return Vector((x, -z, y))

MATS = {}
def mat(name, color, rough=0.7, sheen=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    if sheen:
        b.inputs["Sheen Weight"].default_value = sheen
    MATS[name] = m
    return m

def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)

M_CLOTH = mat("cloth", srgb('#E8731F'), 0.85, 0.4)
M_RIB = mat("rib", srgb('#C8621A'), 0.9, 0.3)
M_SKIN = mat("skin", srgb('#E9B48A'), 0.55)
M_PANTS = mat("pants", srgb('#333333'), 0.85, 0.2)
M_SHOE = mat("shoe", srgb('#2E2E2E'), 0.6)
M_SOLE = mat("sole", srgb('#F1ECE4'), 0.6)
M_HAIR = mat("hair", srgb('#3A2A20'), 0.65)

def box_uv(bm, scale=2.0):
    uv = bm.loops.layers.uv.new("UVMap")
    bm.normal_update()
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = ((c.x, c.y) if ax == 2 else (c.x, c.z) if ax == 1 else (c.y, c.z))
            l[uv].uv = (l[uv].uv[0] * scale, l[uv].uv[1] * scale)

def new_obj(name, bm, m, flat=True):
    if not bm.loops.layers.uv:
        box_uv(bm)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = not flat
    return ob

def loft(name, rings, m, sides=8, cap_top=True, cap_bot=True, jitter=0.0, flat=True):
    """rings: lista de (y, hx, hz, cx, cz, n) → sección superelipse con semiejes hx/hz."""
    bm = bmesh.new()
    loops = []
    for y, hx, hz, cx, cz, n in rings:
        lp = []
        for k in range(sides):
            a = (k / sides) * math.tau + math.pi / sides
            ca, sa = math.cos(a), math.sin(a)
            px = hx * math.copysign(abs(ca) ** (2 / n), ca)
            pz = hz * math.copysign(abs(sa) ** (2 / n), sa)
            j = 1 + (random.uniform(-jitter, jitter) if jitter else 0)
            lp.append(bm.verts.new(A(cx + px * j, y, cz + pz * j)))
        loops.append(lp)
    for a, b in zip(loops, loops[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    if cap_bot:
        bm.faces.new(list(reversed(loops[0])))
    if cap_top:
        bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_obj(name, bm, m, flat)

def blob(name, center, radii, m, subdiv=2, jitter=0.0, flat=True, squash=None):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co
        if squash:
            x, y, z = squash(x, y, z)
        j = 1 + (random.uniform(-jitter, jitter) if jitter else 0)
        v.co = Vector((x * radii[0] * j, y * radii[2] * j, z * radii[1] * j)) + center
    return new_obj(name, bm, m, flat)

def rbox(name, size, center, m, bevel=0.03):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[2], v.co.z * size[1])) + center
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect='EDGES')
    return new_obj(name, bm, m)

parts = {}
def keep(ob, group):
    ob["bruno_part"] = group
    parts[ob.name] = ob
    return ob

# ---------------- piernas (relativas a la cadera: y=0 es el pivote) ----------------
keep(loft("AV_Leg", [(0.02, 0.2, 0.19, 0, 0, 2.4), (-0.25, 0.19, 0.18, 0, 0.01, 2.3), (-0.5, 0.16, 0.16, 0, 0.02, 2.2),
                     (-0.72, 0.15, 0.15, 0, 0.0, 2.2), (-0.92, 0.15, 0.16, 0, 0.0, 2.2)], M_PANTS, sides=9, jitter=0.025), "leg")
# zapatilla: cuerpo redondeado + suela blanca
shoe = loft("AV_Shoe", [(-0.9, 0.125, 0.13, 0, 0.0, 2.6), (-0.96, 0.135, 0.22, 0, 0.07, 3.0), (-1.02, 0.135, 0.27, 0, 0.09, 3.0), (-1.06, 0.13, 0.27, 0, 0.09, 3.0)],
            M_SHOE, sides=12, jitter=0.01)
keep(shoe, "leg")
keep(loft("AV_Sole", [(-1.06, 0.14, 0.28, 0, 0.09, 3.2), (-1.12, 0.14, 0.285, 0, 0.09, 3.2)], M_SOLE, sides=14), "leg")

# ---------------- tronco (coordenadas del grupo «upper» de la app) ----------------
keep(loft("AV_Torso", [(0.93, 0.41, 0.25, 0, 0, 2.6), (1.12, 0.43, 0.27, 0, 0.01, 2.6), (1.38, 0.45, 0.28, 0, 0.0, 2.7),
                       (1.6, 0.46, 0.28, 0, -0.01, 2.8), (1.74, 0.43, 0.26, 0, -0.02, 2.5), (1.83, 0.33, 0.21, 0, -0.03, 2.2), (1.9, 0.18, 0.15, 0, -0.02, 2.0)],
              M_CLOTH, sides=14, jitter=0.01), "upper")
keep(loft("AV_Hem", [(0.86, 0.405, 0.248, 0, 0, 2.6), (0.95, 0.42, 0.258, 0, 0, 2.6)], M_RIB, sides=14), "upper")
# capucha caída sobre la espalda (rollo grueso alrededor del cuello)
bm = bmesh.new()
segs, rs = 18, 6
rings = []
for i in range(segs + 1):
    t = i / segs
    a = math.pi * 0.08 + t * math.pi * 1.84  # abierta al frente
    cx, cz = math.sin(a) * 0.27, -math.cos(a) * 0.2 - 0.02
    yy = 1.86 + 0.09 * math.cos(a) ** 2 * (1 if math.cos(a) < 0 else 0.2)
    thick = 0.075 + 0.06 * max(0.0, -math.cos(a))
    ring = []
    for k in range(rs):
        b = k / rs * math.tau
        nx, nz = math.sin(a), -math.cos(a)
        off = Vector((nx * math.cos(b) * thick, math.sin(b) * thick * 1.2, nz * math.cos(b) * thick))
        ring.append(bm.verts.new(A(cx + off.x, yy + off.y, cz + off.z)))
    rings.append(ring)
for r1, r2 in zip(rings, rings[1:]):
    for k in range(rs):
        bm.faces.new((r1[k], r1[(k + 1) % rs], r2[(k + 1) % rs], r2[k]))
bm.faces.new(rings[0]); bm.faces.new(list(reversed(rings[-1])))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
keep(new_obj("AV_Hood", bm, M_CLOTH), "upper")
# bolsillo canguro
bm = bmesh.new()
pts = [(-0.25, 1.0), (0.25, 1.0), (0.19, 1.26), (-0.19, 1.26)]
fr = [bm.verts.new(A(x, y, 0.29 - (y - 1.0) * 0.06)) for x, y in pts]
bk = [bm.verts.new(A(x, y, 0.255 - (y - 1.0) * 0.06)) for x, y in pts]
bm.faces.new(fr); bm.faces.new(list(reversed(bk)))
for i in range(4):
    j = (i + 1) % 4
    bm.faces.new((fr[i], bk[i], bk[j], fr[j]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
keep(new_obj("AV_Pocket", bm, M_RIB), "upper")
keep(loft("AV_Neck", [(1.8, 0.12, 0.12, 0, -0.01, 2), (1.98, 0.115, 0.115, 0, -0.01, 2)], M_SKIN, sides=8), "upper")

# ---------------- brazos (relativos al hombro derecho: y=0 es el pivote) ----------------
keep(loft("AV_Arm", [(0.04, 0.16, 0.17, 0.0, 0, 2.4), (-0.2, 0.15, 0.15, 0.02, 0, 2.3), (-0.45, 0.135, 0.135, 0.03, 0.02, 2.2), (-0.66, 0.125, 0.125, 0.03, 0.03, 2.2)],
              M_CLOTH, sides=9, jitter=0.02), "arm")
keep(loft("AV_Cuff", [(-0.64, 0.128, 0.128, 0.03, 0.03, 2.2), (-0.74, 0.118, 0.118, 0.03, 0.03, 2.2)], M_RIB, sides=9), "arm")
hand = blob("AV_Hand", A(0.03, -0.84, 0.03), (0.095, 0.13, 0.075), M_SKIN, subdiv=1, jitter=0.04)
thumb = blob("AV_Thumb", A(0.0, -0.8, 0.1), (0.04, 0.07, 0.04), M_SKIN, subdiv=1)
for o in bpy.context.selected_objects:
    o.select_set(False)
hand.select_set(True); thumb.select_set(True)
bpy.context.view_layer.objects.active = hand
bpy.ops.object.join()
keep(hand, "arm")

# ---------------- cabeza ----------------
def head_shape(x, y, z):
    # mandíbula más angosta abajo, frente plana
    if z < 0:
        k = 1 - 0.18 * (-z)
        x *= k; y *= 1 - 0.08 * (-z)
    if y < -0.75:  # cara (frente = -Y en Blender) un poco plana
        y = -0.75 - (-(y) - 0.75) * 0.6
    return x, y, z
keep(blob("AV_Head", A(0, 2.27, 0.0), (0.39, 0.44, 0.38), M_SKIN, subdiv=2, jitter=0.01, squash=head_shape), "upper")
keep(blob("AV_EarL", A(-0.39, 2.24, 0.0), (0.05, 0.085, 0.06), M_SKIN, subdiv=1), "upper")
keep(blob("AV_EarR", A(0.39, 2.24, 0.0), (0.05, 0.085, 0.06), M_SKIN, subdiv=1), "upper")
keep(blob("AV_Nose", A(0, 2.21, 0.36), (0.045, 0.055, 0.04), M_SKIN, subdiv=1), "upper")
# pelo: casquete facetado que cubre la parte de arriba y atrás + mechones con volumen al frente
def hair_shape(x, y, z):
    # x lado, y profundidad (−Y = frente), z arriba (esfera unitaria)
    if z < 0.05 and y < -0.2:      # frente: deja libre la cara, deja un flequillo alto
        z = 0.05 + (z - 0.05) * 0.12
    if z < -0.45:                  # nuca y patillas
        z = -0.45 + (z + 0.45) * 0.2
    if y < -0.3 and z > 0.2:       # copete: sube y se adelanta un poco
        z += 0.18 * (z - 0.2)
        y -= 0.06
    return x, y, z
keep(blob("AV_Hair", A(0, 2.36, -0.02), (0.42, 0.36, 0.42), M_HAIR, subdiv=2, jitter=0.035, squash=hair_shape), "upper")
bm = bmesh.new()
# mechones suaves del copete (gotas aplanadas, no picos)
for tx, ty, tz, sx, sy, sz in [(-0.16, 2.66, 0.18, 0.14, 0.09, 0.2), (0.02, 2.7, 0.2, 0.16, 0.1, 0.22), (0.18, 2.66, 0.16, 0.14, 0.09, 0.19), (0.0, 2.68, 0.0, 0.2, 0.1, 0.24)]:
    g2 = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
    for v in g2["verts"]:
        v.co = Vector((v.co.x * sx, v.co.y * sz, v.co.z * sy)) + A(tx, ty, tz)
keep(new_obj("AV_Tufts", bm, M_HAIR), "upper")

# ---------------- render de comparación (armado como en la app) ----------------
def staged_copy():
    """Copias colocadas como en la app para el render (las originales quedan para exportar)."""
    shown = []
    for name, ob in parts.items():
        g = ob["bruno_part"]
        places = {"leg": [A(-0.17, 1.09, 0), A(0.17, 1.09, 0)], "arm": [A(-0.52, 1.76 + 0.17, 0), A(0.52, 1.76 + 0.17, 0)], "upper": [A(0, 0.17, 0)]}[g]
        for i, p in enumerate(places):
            c = ob.copy()
            c.data = ob.data
            sc.collection.objects.link(c)
            c.location = p
            c.hide_render = False
            if g == "arm":
                c.scale.x = -1 if i == 0 else 1
                c.rotation_euler.y = (0.1 if i == 0 else -0.1)
            shown.append(c)
    return shown

for ob in parts.values():
    ob.hide_render = True
shown = staged_copy()

world = bpy.data.worlds.new("W")
sc.world = world
world.use_nodes = True
nt = world.node_tree
bg = next((n for n in nt.nodes if n.type == 'BACKGROUND'), None) or nt.nodes.new("ShaderNodeBackground")
wo = next((n for n in nt.nodes if n.type == 'OUTPUT_WORLD'), None) or nt.nodes.new("ShaderNodeOutputWorld")
if not wo.inputs[0].links:
    nt.links.new(bg.outputs[0], wo.inputs[0])
if os.path.exists(HDR):
    env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(HDR, check_existing=True)
    nt.links.new(env.outputs[0], bg.inputs[0])
bg.inputs[1].default_value = 0.9
key = bpy.data.lights.new("Key", 'AREA'); key.energy = 120; key.size = 2.5
ko = bpy.data.objects.new("Key", key); ko.location = (-2.5, -3.5, 4)
ko.rotation_euler = (Vector((0, 0, 1.6)) - ko.location).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(ko)
cam = bpy.data.cameras.new("Cam"); cam.lens = 70
co = bpy.data.objects.new("Cam", cam); co.location = (0.6, -9.5, 2.2)
co.rotation_euler = (Vector((0, 0, 1.42)) - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(co)
sc.camera = co
sc.render.engine = 'CYCLES'
sc.cycles.samples = CFG.get("samples", 64)
sc.cycles.use_denoising = True
sc.render.film_transparent = True
sc.render.resolution_x, sc.render.resolution_y = 540, 960
sc.render.filepath = os.path.join(REN, "avatar_preview.png")
bpy.ops.render.render(write_still=True)
log("avatar: render listo")
for c in shown:
    bpy.data.objects.remove(c, do_unlink=True)

# ---------------- exportar piezas ----------------
for o in bpy.context.selected_objects:
    o.select_set(False)
for ob in parts.values():
    ob.hide_render = False
    ob.select_set(True)
bpy.context.view_layer.objects.active = next(iter(parts.values()))
path = os.path.join(OUT, "avatar_parts.glb")
kw = dict(filepath=path, use_selection=True, export_format='GLB', export_yup=True, export_apply=True, export_texcoords=True,
          export_normals=True, export_materials='EXPORT', export_image_format='NONE', export_extras=True, export_cameras=False, export_lights=False)
try:
    bpy.ops.export_scene.gltf(**kw)
except TypeError:
    kw.pop("export_image_format", None)
    bpy.ops.export_scene.gltf(**kw)
tri = sum(sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in parts.values())
log("avatar: %d piezas, %d triángulos, %d bytes" % (len(parts), tri, os.path.getsize(path)))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "bruno_avatar.blend"))
