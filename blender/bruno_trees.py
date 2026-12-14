# BRUNO · Árbol low-poly para el mapa (copa frondosa facetada + tronco con ramas).
# Medidas iguales al árbol de la app (copa ~2 m de ancho, centro a 1.6 m). Colores por vértice:
# la parte de abajo de la copa más oscura (sombra propia) para que se vea con volumen sin luces extra.
import bpy, bmesh, os, math, random, time
from mathutils import Vector

ROOT = r"C:\Users\braya\Desktop\BRUNO\2026\BRUNO APP\BLENDER"
OUT = os.path.join(ROOT, "export")
LOG = os.path.join(ROOT, "log.txt")
def log(m):
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(time.strftime("%H:%M:%S ") + m + "\n")
random.seed(11)
sc = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

def A(x, y, z):  # app (x, y arriba, z) -> blender
    return Vector((x, -z, y))

def finish(name, bm, shade):
    col = bm.loops.layers.color.new("Col")
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co
            k = shade(c)
            l[col] = (k, k, k, 1.0)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    m = bpy.data.materials.new(name + "_m")
    me.materials.append(m)
    return ob

# copa: racimo de esferas facetadas
bm = bmesh.new()
blobs = [((0, 1.6, 0), 1.0), ((0.5, 2.05, -0.2), 0.72), ((-0.55, 1.85, 0.25), 0.66), ((0.1, 2.3, 0.35), 0.6)]
for (x, y, z), r in blobs:
    g = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    for v in g["verts"]:
        j = 1 + random.uniform(-0.09, 0.09)
        v.co = v.co * j
        v.co.z *= 0.92
        v.co += A(x, y, z)
crown = finish("TREE_CROWN", bm, lambda c: max(0.55, min(1.0, 0.55 + (c.z - 0.7) / 2.2 * 0.6)))

# tronco con dos ramas cortas
bm = bmesh.new()
def limb(p0, p1, r0, r1, seg=6):
    d = (p1 - p0)
    L = d.length
    g = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=r1, depth=L)
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized())
    for v in g["verts"]:
        v.co = rot @ (v.co + Vector((0, 0, L / 2))) + p0
limb(A(0, 0, 0), A(0, 1.35, 0), 0.17, 0.11)
limb(A(0, 0.9, 0), A(0.35, 1.45, -0.1), 0.07, 0.035, 5)
limb(A(0, 1.0, 0), A(-0.3, 1.5, 0.15), 0.065, 0.03, 5)
trunk = finish("TREE_TRUNK", bm, lambda c: 0.8 + 0.2 * min(1, c.z / 1.4))

for o in bpy.context.selected_objects:
    o.select_set(False)
crown.select_set(True); trunk.select_set(True)
bpy.context.view_layer.objects.active = crown
path = os.path.join(OUT, "tree.glb")
kw = dict(filepath=path, use_selection=True, export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False,
          export_normals=True, export_materials='EXPORT', export_image_format='NONE', export_cameras=False, export_lights=False)
try:
    kw["export_vertex_color"] = 'ACTIVE'
    bpy.ops.export_scene.gltf(**kw)
except TypeError:
    kw.pop("export_image_format", None); kw.pop("export_vertex_color", None)
    bpy.ops.export_scene.gltf(**kw)
tri = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (crown, trunk))
log("árbol: %d triángulos, %d bytes" % (tri, os.path.getsize(path)))
