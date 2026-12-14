# BRUNO · Pin naranja de vidrio para el mapa (render con transparencia).
# La app pone encima el ícono blanco y la etiqueta, así que el pin sale limpio.
import bpy, bmesh, os, math, time
from mathutils import Vector

ROOT = r"C:\Users\braya\Desktop\BRUNO\2026\BRUNO APP\BLENDER"
OUT = os.path.join(ROOT, "export", "pins")
os.makedirs(OUT, exist_ok=True)
HDR = os.path.join(ROOT, "materials", "BRUNO-Materiales-1K", "environment", "Royal-Esplanade-1K.hdr")
LOG = os.path.join(ROOT, "log.txt")
def log(m):
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(time.strftime("%H:%M:%S ") + m + "\n")

sc = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
sc.render.engine = 'CYCLES'
sc.cycles.samples = 160
sc.cycles.use_denoising = True
sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'

# perfil de la gota (radio, altura): punta abajo, cabeza redonda arriba
prof = []
R, HC = 1.0, 2.35
ang = math.acos(R / HC)  # tangente desde la punta al círculo de la cabeza
tx, tz = R * math.sin(ang), HC - R * math.cos(ang)
for k in range(0, 16):
    t = k / 15
    bow = 1 + 0.10 * math.sin(math.pi * t)  # leve curva convexa en el cuerpo
    prof.append((tx * t * bow, tz * t))
a0 = math.atan2(tz - HC, tx)
for k in range(1, 41):
    a = a0 + (k / 40) * (math.pi / 2 - a0)
    prof.append((max(0.0, math.cos(a) * R), HC + math.sin(a) * R))
bm = bmesh.new()
verts = [bm.verts.new((r, 0, z)) for r, z in prof]
for a, b in zip(verts, verts[1:]):
    bm.edges.new((a, b))
bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=96, use_merge=True)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
me = bpy.data.meshes.new("Pin")
bm.to_mesh(me)
bm.free()
pin = bpy.data.objects.new("Pin", me)
sc.collection.objects.link(pin)
for p in me.polygons:
    p.use_smooth = True
pin.modifiers.new("sub", 'SUBSURF').levels = 2

def principled(name, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for k, v in kw.items():
        b.inputs[k].default_value = v
    return m

orange = principled("PinOrange", **{"Base Color": (1.0, 0.16, 0.005, 1), "Roughness": 0.25, "Coat Weight": 1.0, "Coat Roughness": 0.03,
                                    "Specular IOR Level": 0.5})
me.materials.append(orange)

# base de vidrio bajo el pin (anillo brillante en el piso, como la referencia)
bpy.ops.mesh.primitive_torus_add(major_radius=0.55, minor_radius=0.06, location=(0, 0, 0.03))
ring = bpy.context.active_object
ring.data.materials.append(principled("Glass", **{"Base Color": (1, 0.85, 0.7, 1), "Roughness": 0.05, "Transmission Weight": 1.0}))
for p in ring.data.polygons:
    p.use_smooth = True

bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0))
ground = bpy.context.active_object
ground.is_shadow_catcher = True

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
bg.inputs[1].default_value = 0.7

key = bpy.data.lights.new("Key", 'AREA')
key.energy = 150
key.size = 3
ko = bpy.data.objects.new("Key", key)
ko.location = (-3, -4, 6)
ko.rotation_euler = (Vector((0, 0, 2.2)) - ko.location).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(ko)
rim = bpy.data.lights.new("Rim", 'AREA')
rim.energy = 140
rim.size = 2
rim.color = (1.0, 0.85, 0.7)
ro = bpy.data.objects.new("Rim", rim)
ro.location = (3.5, 3, 4.5)
ro.rotation_euler = (Vector((0, 0, 2.2)) - ro.location).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(ro)

cam = bpy.data.cameras.new("Cam")
cam.type = 'ORTHO'
cam.ortho_scale = 4.4
co = bpy.data.objects.new("Cam", cam)
co.location = (0, -12, 3.9)
co.rotation_euler = (Vector((0, 0, 1.75)) - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(co)
sc.camera = co
sc.render.resolution_x, sc.render.resolution_y = 288, 384
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.filepath = os.path.join(OUT, "pin_glass_orange.png")
bpy.ops.render.render(write_still=True)
log("pin naranja renderizado")
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "bruno_pins.blend"))
