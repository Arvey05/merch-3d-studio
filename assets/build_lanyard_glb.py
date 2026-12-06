import bpy
import bmesh
import math
import os
import base64
from mathutils import Vector

OUT_DIR = r"d:\[0] Orgs Works\BulSU MSC 26' 27'\MERCH\Lanyard-Mockup-Studio\assets"

WIDTH_VARIANTS = [
    ("050", 0.50),
    ("0625", 0.625),
    ("075", 0.75),
    ("100", 1.00),
]


def build_variant(tag, width_in):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    def make_material(name, base_color=(0.1, 0.1, 0.1, 1.0), metallic=0.0, roughness=0.5):
        mat = bpy.data.materials.new(name=name)
        bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.use_nodes else None
        if bsdf is None:
            mat.use_nodes = True
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = base_color
            bsdf.inputs["Metallic"].default_value = metallic
            bsdf.inputs["Roughness"].default_value = roughness
        return mat

    mat_front = make_material("Strap_Front_Mat", (0.08, 0.18, 0.35, 1.0), 0.0, 0.65)
    mat_back = make_material("Strap_Back_Mat", (0.9, 0.92, 0.95, 1.0), 0.0, 0.65)
    mat_edge = make_material("Strap_Edge_Mat", (0.04, 0.05, 0.07, 1.0), 0.0, 0.85)
    mat_dropper_front = make_material("Dropper_Front_Mat", (0.08, 0.18, 0.35, 1.0), 0.0, 0.65)
    mat_dropper_back = make_material("Dropper_Back_Mat", (0.08, 0.18, 0.35, 1.0), 0.0, 0.65)
    mat_stitch = make_material("Stitch_Mat", (0.14, 0.17, 0.22, 1.0), 0.0, 0.72)
    mat_buckle = make_material("Buckle_Mat", (0.05, 0.055, 0.065, 1.0), 0.02, 0.42)
    mat_cavity = make_material("Buckle_Cavity_Mat", (0.015, 0.017, 0.02, 1.0), 0.0, 0.9)
    mat_metal = make_material("Metal_Clasp_Mat", (0.86, 0.88, 0.91, 1.0), 0.98, 0.14)

    def set_smooth(obj):
        mesh = obj.data
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        mesh.update()

    def add_subsurf(obj, levels=2):
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = levels
        mod.render_levels = levels
        return mod

    def apply_modifiers(obj):
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        for mod in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
        obj.select_set(False)

    LENGTH_IN = 32.0
    WIDTH_IN = width_in
    THICK_IN = 0.042
    SEGMENTS = 240
    WIDTH_SUBDIV = 6

    raw_pts = []
    for i in range(SEGMENTS + 1):
        t = i / SEGMENTS
        s = (t - 0.5) * 2.0
        abs_s = abs(s)

        arch_x = 1.65 * math.sin(min(abs_s * 3.0, 1.0) * (math.pi * 0.5))
        taper = 1.0 - (abs_s ** 1.35) * 0.88
        x = math.copysign(1.0, s) * arch_x * taper if s != 0 else 0.0

        if abs_s < 0.22:
            u = abs_s / 0.22
            z = math.cos(u * math.pi * 0.5) * 1.48 - 1.48
        else:
            u = (abs_s - 0.22) / 0.78
            z = -1.48 - u * 12.6

        ripple = math.sin(t * math.pi * 3.0) * 0.025 * (1.0 - abs_s ** 4)
        overlap = -s * 0.032 * (abs_s ** 2.6)
        y = overlap + ripple
        raw_pts.append(Vector((x, y, z)))

    raw_len = sum((raw_pts[i] - raw_pts[i - 1]).length for i in range(1, len(raw_pts)))
    scale_factor = LENGTH_IN / raw_len
    pts = [p * scale_factor for p in raw_pts]

    min_z = min(p.z for p in pts)
    max_z = max(p.z for p in pts)
    mid_z = (min_z + max_z) * 0.5 - 1.2
    for p in pts:
        p.z -= mid_z

    bottom_z = min(p.z for p in pts)

    cum_len = [0.0]
    for i in range(1, len(pts)):
        cum_len.append(cum_len[-1] + (pts[i] - pts[i - 1]).length)
    total_len = cum_len[-1]

    def build_strap_mesh(name, mat, is_front=True):
        bm = bmesh.new()
        uv_layer = bm.loops.layers.uv.new("UVMap")
        rows = []
        half_w = WIDTH_IN * 0.5
        half_t = THICK_IN * 0.5

        for i in range(SEGMENTS + 1):
            t = i / SEGMENTS
            s = (t - 0.5) * 2.0
            p_prev = pts[max(0, i - 1)]
            p_next = pts[min(SEGMENTS, i + 1)]
            tangent = (p_next - p_prev).normalized()

            k = 3.3
            u_blend = math.tanh(s * k) / math.tanh(k)
            angle = u_blend * (math.pi * 0.5)
            base_side = Vector((math.sin(angle), math.cos(angle), 0.0))

            side = (base_side - tangent * base_side.dot(tangent)).normalized()
            normal = tangent.cross(side).normalized()

            p = pts[i]
            u_coord = cum_len[i] / total_len

            row_verts = []
            for j in range(WIDTH_SUBDIV + 1):
                w_frac = j / WIDTH_SUBDIV
                w_pos = (w_frac - 0.5) * 2.0
                pillow = math.sqrt(max(0.15, 1.0 - (w_pos ** 2) * 0.45))
                n_off = (half_t * pillow) if is_front else (-half_t * pillow)
                pos = p + side * (w_pos * half_w) + normal * n_off
                v = bm.verts.new(pos)
                row_verts.append((v, u_coord, w_frac))
            rows.append(row_verts)

        bm.verts.ensure_lookup_table()
        for i in range(SEGMENTS):
            for j in range(WIDTH_SUBDIV):
                v00, u00, w00 = rows[i][j]
                v01, u01, w01 = rows[i][j + 1]
                v11, u11, w11 = rows[i + 1][j + 1]
                v10, u10, w10 = rows[i + 1][j]
                if is_front:
                    face = bm.faces.new((v00, v10, v11, v01))
                    uvs = [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]
                else:
                    face = bm.faces.new((v00, v01, v11, v10))
                    uvs = [(u00, 1.0 - w00), (u01, 1.0 - w01), (u11, 1.0 - w11), (u10, 1.0 - w10)]
                for loop, uv in zip(face.loops, uvs):
                    loop[uv_layer].uv = uv

        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        obj.data.materials.append(mat)
        set_smooth(obj)
        return obj

    def build_strap_edges():
        bm = bmesh.new()
        half_w = WIDTH_IN * 0.5
        half_t = THICK_IN * 0.5 * math.sqrt(1.0 - 0.45)

        for edge_sign in (-1.0, 1.0):
            ring_prev = None
            for i in range(SEGMENTS + 1):
                t = i / SEGMENTS
                s = (t - 0.5) * 2.0
                p_prev = pts[max(0, i - 1)]
                p_next = pts[min(SEGMENTS, i + 1)]
                tangent = (p_next - p_prev).normalized()

                k = 3.3
                u_blend = math.tanh(s * k) / math.tanh(k)
                angle = u_blend * (math.pi * 0.5)
                base_side = Vector((math.sin(angle), math.cos(angle), 0.0))
                side = (base_side - tangent * base_side.dot(tangent)).normalized()
                normal = tangent.cross(side).normalized()

                p = pts[i]
                v_f = bm.verts.new(p + side * (edge_sign * half_w) + normal * half_t)
                v_m = bm.verts.new(p + side * (edge_sign * (half_w + 0.012)))
                v_b = bm.verts.new(p + side * (edge_sign * half_w) - normal * half_t)
                ring_cur = (v_f, v_m, v_b)
                if ring_prev is not None:
                    if edge_sign > 0:
                        bm.faces.new((ring_prev[0], ring_cur[0], ring_cur[1], ring_prev[1]))
                        bm.faces.new((ring_prev[1], ring_cur[1], ring_cur[2], ring_prev[2]))
                    else:
                        bm.faces.new((ring_prev[1], ring_cur[1], ring_cur[0], ring_prev[0]))
                        bm.faces.new((ring_prev[2], ring_cur[2], ring_cur[1], ring_prev[1]))
                ring_prev = ring_cur

        mesh = bpy.data.meshes.new("Strap_Edge")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new("Strap_Edge", mesh)
        scene.collection.objects.link(obj)
        obj.data.materials.append(mat_edge)
        set_smooth(obj)
        return obj

    build_strap_mesh("Strap_Front", mat_front, is_front=True)
    build_strap_mesh("Strap_Back", mat_back, is_front=False)
    build_strap_edges()

    def create_sculpted_box(name, size, loc, mat, bevel_w=0.035, subsurf_lvl=2, taper_top=1.0, taper_bot=1.0):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            t_x = taper_top if v.co.z > 0 else taper_bot
            v.co.x *= size[0] * t_x
            v.co.y *= size[1]
            v.co.z *= size[2]
        bmesh.ops.bevel(
            bm,
            geom=bm.edges[:],
            offset=bevel_w,
            segments=3,
            affect="EDGES",
            clamp_overlap=True,
        )
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.location = loc
        scene.collection.objects.link(obj)
        obj.data.materials.append(mat)
        if subsurf_lvl > 0:
            add_subsurf(obj, subsurf_lvl)
            apply_modifiers(obj)
        set_smooth(obj)
        return obj

    cur_z = bottom_z + 0.08
    sw = WIDTH_IN

    buckle_parts = [
        create_sculpted_box("Bk_Upper", (sw * 1.24, 0.28, 0.88), (0, 0, cur_z - 0.34), mat_buckle, 0.045, 2, 0.94, 1.02),
        create_sculpted_box("Bk_TopLip", (sw * 1.28, 0.31, 0.16), (0, 0, cur_z + 0.08), mat_buckle, 0.03, 1),
        create_sculpted_box("Bk_Tabs", (sw * 1.46, 0.20, 0.38), (0, 0, cur_z - 0.86), mat_buckle, 0.04, 2),
        create_sculpted_box("Bk_Center", (sw * 0.44, 0.27, 0.46), (0, 0, cur_z - 0.86), mat_buckle, 0.03, 2),
        create_sculpted_box("Bk_Lower", (sw * 1.22, 0.27, 0.64), (0, 0, cur_z - 1.26), mat_buckle, 0.045, 2, 1.02, 0.93),
        create_sculpted_box("Bk_BotLip", (sw * 1.25, 0.29, 0.15), (0, 0, cur_z - 1.55), mat_buckle, 0.03, 1),
    ]
    for r in (-1, 0, 1):
        buckle_parts.append(
            create_sculpted_box(f"Bk_Rib_{r}", (sw * 1.52, 0.17, 0.045), (0, 0, cur_z - 0.86 + r * 0.095), mat_buckle, 0.01, 1)
        )

    bpy.ops.object.select_all(action="DESELECT")
    for o in buckle_parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = buckle_parts[0]
    bpy.ops.object.join()
    bpy.context.active_object.name = "Buckle_Body"

    create_sculpted_box("Buckle_Cavity", (sw * 1.14, 0.23, 0.46), (0, 0, cur_z - 0.86), mat_cavity, 0.02, 1)

    drop_top_z = cur_z - 1.58
    drop_h = 1.48
    drop_bot_z = drop_top_z - drop_h
    drop_w = sw * 0.98
    drop_t = 0.095

    def build_dropper_face(name, mat, is_front=True):
        bm = bmesh.new()
        uv_layer = bm.loops.layers.uv.new("UVMap")
        nx, nz = 8, 16
        y_sign = -1.0 if is_front else 1.0
        grid = []
        for iz in range(nz + 1):
            vf = iz / nz
            z = drop_bot_z + vf * drop_h
            bulge = 1.0 + 0.25 * math.exp(-((vf / 0.14) ** 2))
            row = []
            for ix in range(nx + 1):
                uf = ix / nx
                x = (uf - 0.5) * drop_w
                w_pos = (uf - 0.5) * 2.0
                pillow = math.sqrt(max(0.25, 1.0 - (w_pos ** 2) * 0.35))
                y = y_sign * (drop_t * 0.5) * pillow * bulge
                v = bm.verts.new(Vector((x, y, z)))
                row.append((v, uf if is_front else (1.0 - uf), vf))
            grid.append(row)

        for iz in range(nz):
            for ix in range(nx):
                v00, u00, w00 = grid[iz][ix]
                v01, u01, w01 = grid[iz][ix + 1]
                v11, u11, w11 = grid[iz + 1][ix + 1]
                v10, u10, w10 = grid[iz + 1][ix]
                if is_front:
                    face = bm.faces.new((v00, v01, v11, v10))
                    uvs = [(u00, w00), (u01, w01), (u11, w11), (u10, w10)]
                else:
                    face = bm.faces.new((v00, v10, v11, v01))
                    uvs = [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]
                for loop, uv in zip(face.loops, uvs):
                    loop[uv_layer].uv = uv

        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        obj.data.materials.append(mat)
        set_smooth(obj)
        return obj

    build_dropper_face("Dropper_Front", mat_dropper_front, is_front=True)
    build_dropper_face("Dropper_Back", mat_dropper_back, is_front=False)

    dropper_wrap = create_sculpted_box("Dropper_Edge", (drop_w + 0.01, drop_t * 0.92, drop_h), (0, 0, (drop_top_z + drop_bot_z) * 0.5), mat_edge, 0.025, 1)
    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.072, depth=drop_w, location=(0, 0, drop_bot_z + 0.01), rotation=(0, math.pi * 0.5, 0))
    wrap_cyl = bpy.context.active_object
    wrap_cyl.data.materials.append(mat_edge)
    set_smooth(wrap_cyl)

    bpy.ops.object.select_all(action="DESELECT")
    dropper_wrap.select_set(True)
    wrap_cyl.select_set(True)
    bpy.context.view_layer.objects.active = dropper_wrap
    bpy.ops.object.join()

    stitch_top = create_sculpted_box("St_Top", (drop_w * 0.86, drop_t + 0.02, 0.032), (0, 0, drop_top_z - 0.16), mat_stitch, 0.008, 1)
    stitch_bot = create_sculpted_box("St_Bot", (drop_w * 0.86, drop_t + 0.02, 0.032), (0, 0, drop_bot_z + 0.16), mat_stitch, 0.008, 1)
    bpy.ops.object.select_all(action="DESELECT")
    stitch_top.select_set(True)
    stitch_bot.select_set(True)
    bpy.context.view_layer.objects.active = stitch_top
    bpy.ops.object.join()
    bpy.context.active_object.name = "Dropper_Stitches"

    clasp_top_z = drop_bot_z - 0.02
    metal_parts = []

    def add_tube_along_points(name, points, radii, radial_segs=20, closed=False):
        bm = bmesh.new()
        rings = []
        n = len(points)
        for i in range(n):
            p = points[i]
            if closed:
                p_prev = points[(i - 1) % n]
                p_next = points[(i + 1) % n]
            else:
                p_prev = points[max(0, i - 1)]
                p_next = points[min(n - 1, i + 1)]
            tan = (p_next - p_prev).normalized()
            up = Vector((0, 1, 0))
            if abs(tan.dot(up)) > 0.95:
                up = Vector((1, 0, 0))
            bx = tan.cross(up).normalized()
            by = bx.cross(tan).normalized()
            r = radii[i] if isinstance(radii, list) else radii
            ring = []
            for j in range(radial_segs):
                ang = (j / radial_segs) * math.pi * 2.0
                pos = p + (bx * math.cos(ang) + by * math.sin(ang)) * r
                ring.append(bm.verts.new(pos))
            rings.append(ring)

        ring_count = n if closed else (n - 1)
        for i in range(ring_count):
            r0 = rings[i]
            r1 = rings[(i + 1) % n]
            for j in range(radial_segs):
                jn = (j + 1) % radial_segs
                bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))

        if not closed:
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])

        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        obj.data.materials.append(mat_metal)
        set_smooth(obj)
        return obj

    # Scale D-ring bail width cleanly to match strap width
    bail_pts = []
    bail_steps = 40
    bail_rx_base = max(0.32, sw * 0.56)
    for i in range(bail_steps):
        a = (i / bail_steps) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        rx = bail_rx_base * (1.0 if sa > 0 else 0.78)
        rz = 0.25
        x = math.copysign(abs(ca) ** 0.72, ca) * rx
        z = clasp_top_z - 0.16 + math.copysign(abs(sa) ** 0.78, sa) * rz
        bail_pts.append(Vector((x, 0.0, z)))
    metal_parts.append(add_tube_along_points("Clasp_Bail", bail_pts, 0.064, 20, closed=True))

    swivel_z = clasp_top_z - 0.45
    profile = [
        (0.01, swivel_z + 0.09),
        (0.19, swivel_z + 0.09),
        (0.21, swivel_z + 0.05),
        (0.21, swivel_z - 0.04),
        (0.14, swivel_z - 0.08),
        (0.14, swivel_z - 0.22),
        (0.18, swivel_z - 0.26),
        (0.18, swivel_z - 0.34),
        (0.01, swivel_z - 0.36),
    ]
    bm_sw = bmesh.new()
    sw_segs = 32
    sw_rings = []
    for rad, pz in profile:
        ring = []
        for j in range(sw_segs):
            ang = (j / sw_segs) * math.pi * 2.0
            ring.append(bm_sw.verts.new(Vector((math.cos(ang) * rad, math.sin(ang) * rad, pz))))
        sw_rings.append(ring)
    for i in range(len(sw_rings) - 1):
        for j in range(sw_segs):
            jn = (j + 1) % sw_segs
            bm_sw.faces.new((sw_rings[i][j], sw_rings[i + 1][j], sw_rings[i + 1][jn], sw_rings[i][jn]))
    sw_mesh = bpy.data.meshes.new("Clasp_Swivel")
    bm_sw.to_mesh(sw_mesh)
    bm_sw.free()
    sw_obj = bpy.data.objects.new("Clasp_Swivel", sw_mesh)
    scene.collection.objects.link(sw_obj)
    sw_obj.data.materials.append(mat_metal)
    set_smooth(sw_obj)
    metal_parts.append(sw_obj)

    hook_z = swivel_z - 0.34
    hook_ctrl = [
        (0.00, hook_z + 0.02, 0.115),
        (0.14, hook_z - 0.10, 0.105),
        (0.29, hook_z - 0.32, 0.095),
        (0.34, hook_z - 0.62, 0.088),
        (0.28, hook_z - 0.90, 0.084),
        (0.12, hook_z - 1.08, 0.082),
        (-0.10, hook_z - 1.07, 0.080),
        (-0.26, hook_z - 0.90, 0.076),
        (-0.29, hook_z - 0.64, 0.072),
        (-0.21, hook_z - 0.44, 0.065),
    ]
    hook_pts = []
    hook_rads = []
    sub = 6
    for idx in range(len(hook_ctrl) - 1):
        p0 = hook_ctrl[max(0, idx - 1)]
        p1 = hook_ctrl[idx]
        p2 = hook_ctrl[idx + 1]
        p3 = hook_ctrl[min(len(hook_ctrl) - 1, idx + 2)]
        for step in range(sub):
            t = step / sub
            t2, t3 = t * t, t * t * t
            x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            r = p1[2] + (p2[2] - p1[2]) * t
            hook_pts.append(Vector((x, 0.0, z)))
            hook_rads.append(r)
    hook_pts.append(Vector((hook_ctrl[-1][0], 0.0, hook_ctrl[-1][1])))
    hook_rads.append(hook_ctrl[-1][2])
    metal_parts.append(add_tube_along_points("Clasp_Hook", hook_pts, hook_rads, 22, closed=False))

    gate_pts = [
        Vector((-0.04, 0.0, hook_z - 0.06)),
        Vector((-0.11, 0.0, hook_z - 0.24)),
        Vector((-0.19, 0.0, hook_z - 0.42)),
    ]
    metal_parts.append(add_tube_along_points("Clasp_Gate", gate_pts, [0.055, 0.052, 0.048], 16, closed=False))
    metal_parts.append(create_sculpted_box("Clasp_Trigger", (0.19, 0.10, 0.24), (-0.25, 0, hook_z - 0.30), mat_metal, 0.03, 2))

    bpy.ops.object.select_all(action="DESELECT")
    for o in metal_parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = metal_parts[0]
    bpy.ops.object.join()
    bpy.context.active_object.name = "Metal_Clasp"

    glb_path = os.path.join(OUT_DIR, f"lanyard_32x{tag}.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED {glb_path} ({os.path.getsize(glb_path)} bytes)")

    if tag == "075":
        blend_path = os.path.join(OUT_DIR, "lanyard_32x075.blend")
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)
        with open(glb_path, "rb") as f:
            b64 = base64.b64encode(f.read()).decode("ascii")
        with open(os.path.join(OUT_DIR, "lanyard_32x075.glb.js"), "w", encoding="utf-8") as f:
            f.write(f'window.EMBEDDED_LANYARD_GLB = "{b64}";\n')


for t, w in WIDTH_VARIANTS:
    build_variant(t, w)
