"""Run from the repository root with blender -b -t 2 --python tools/bake-enemy-poses.py."""
from math import cos, pi, sin, sqrt
from pathlib import Path
import sys
import struct

import bpy
import numpy as np
from mathutils import Matrix, Vector

SOURCE = Path("character-references/models/rigged")
OUTPUT = Path("assets/enemies")
HEIGHTS = {"bandit": 52, "scout": 40, "guard": 64, "thief": 48, "warden": 74, "archer": 46, "rider": 66}
FRAMES = 16
WIDTH = 1024


def vectors(items, property_name, size):
    result = np.empty(len(items) * size, np.float32)
    items.foreach_get(property_name, result)
    return result.reshape(-1, size)


def facing(vectors):
    # glTF's +Z front becomes Blender -Y. The game uses +X front and +Z right.
    return vectors[:, [1, 2, 0]] * np.array([-1, 1, -1], dtype=np.float32)


def sample_colors(mesh, pixels):
    # Retain the UV seams when they are present in the imported mesh.
    ys, xs = pixels.shape[:2]
    uv = vectors(mesh.uv_layers.active.data, "uv", 2)
    x = (uv[:, 0] * xs).astype(int) % xs
    y = (uv[:, 1] * ys).astype(int) % ys
    ids = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get("vertex_index", ids)
    colors = np.zeros((len(mesh.vertices), 3), np.float32)
    np.add.at(colors, ids, pixels[y, x, :3])
    return colors / np.maximum(1, np.bincount(ids, minlength=len(colors)))[:, None]


def cluster(rest, triangles, target):
    size = .009
    while True:
        cells = np.floor(rest / size).astype(np.int32)
        _, ids = np.unique(cells, axis=0, return_inverse=True)
        faces = ids[triangles]
        ordered = np.sort(faces, axis=1)
        valid = (ordered[:, 0] != ordered[:, 1]) & (ordered[:, 1] != ordered[:, 2])
        _, keep = np.unique(ordered[valid], axis=0, return_index=True)
        faces = faces[valid][keep]
        if len(faces) <= target:
            break
        size *= 1.08

    used, faces = np.unique(faces, return_inverse=True)
    counts = np.bincount(ids)

    def average(values):
        sums = np.stack([np.bincount(ids, weights=channel) for channel in values.T], axis=1)
        return (sums[used] / counts[used, None]).astype(np.float32)

    return average, faces.ravel()


def local(x, y, z):
    return Vector((-z, -x, y))


def rotate_bone(bone, rotation):
    matrix = bone.matrix.copy()
    head = matrix.translation.copy()
    matrix = rotation.to_4x4() @ matrix
    matrix.translation = head
    bone.matrix = matrix
    bpy.context.view_layer.update()


def aim_bone(bone, child, point):
    direction = child.head - bone.head
    rotate_bone(bone, direction.rotation_difference(point - bone.head).to_matrix())


def aim_arm(arm, chain, target, pole):
    upper, lower, wrist = (arm.pose.bones[f"bone_{i}"] for i in chain)
    a, b = (lower.head - upper.head).length, (wrist.head - lower.head).length
    direction = (target - upper.head).normalized()
    reach = min((target - upper.head).length, a + b - .001)
    along = (reach**2 + a**2 - b**2) / (2 * reach)
    bend = (pole - direction * pole.dot(direction)).normalized()
    elbow = upper.head + direction * along + bend * sqrt(max(0, a**2 - along**2))
    aim_bone(upper, lower, elbow)
    aim_bone(lower, wrist, target)


def archer_pose(arm, draw, recoil=False):
    # Keep the shoulder line and the bow grip fixed through the foot cycle.
    for bone in arm.pose.bones:
        if int(bone.name.split("_")[1]) < 29:
            bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    aim_arm(arm, (7, 8, 9), local(.175, .203, -.087), local(0, -1, -.4))
    aim_arm(arm, (14, 15, 16),
            local(.078 - .116 * draw - (.045 if recoil else 0), .212, -.054 if not recoil else .01),
            local(-.7, .1, 1))


RIDER_YAW = 1.05
RIDER_FORWARD = local(cos(RIDER_YAW), 0, sin(RIDER_YAW))
RIDER_SIDE = local(-sin(RIDER_YAW), 0, cos(RIDER_YAW))


def rider_pose(arm, phase, moving):
    # Two offset hoof pairs, with the fore knees and hind hocks folding in
    # opposite directions. The source has a shared spine for mount and tack.
    for bone in arm.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    for upper, lower, hoof, offset, front in (
        (10, 12, 13, pi, True), (15, 17, 18, pi + .64, True),
        (23, 25, 26, .73, False), (28, 30, 31, 0, False),
    ):
        swing = phase + offset
        fold = max(0, cos(swing))
        for index, angle in (
            (upper, .66 * sin(swing)),
            (lower, (-.98 if front else .88) * fold),
            (hoof, (.26 if front else -.31) * fold),
        ):
            rotate_bone(arm.pose.bones[f"bone_{index}"], Matrix.Rotation(angle * moving, 3, RIDER_SIDE))
    rotate_bone(arm.pose.bones["bone_6"], Matrix.Rotation(.08 * cos(phase) * moving, 3, RIDER_SIDE))
    rotate_bone(arm.pose.bones["bone_33"], Matrix.Rotation(.12 * sin(phase - .55) * moving, 3, RIDER_FORWARD))


def model_space(points, kind):
    points = facing(points)
    if kind == "rider":
        c, s = cos(RIDER_YAW), sin(RIDER_YAW)
        x, z = points[:, 0].copy(), points[:, 2].copy()
        points[:, 0], points[:, 2] = c*x + s*z, -s*x + c*z
    return points


def bake(kind, obj, arm, height, target, pixels, filename):
    mesh = obj.data
    mesh.calc_loop_triangles()
    triangles = np.empty(len(mesh.loop_triangles) * 3, np.int32)
    mesh.loop_triangles.foreach_get("vertices", triangles)
    rest = model_space(vectors(mesh.vertices, "co", 3), kind)
    average, indices = cluster(rest, triangles.reshape(-1, 3), target)
    colors = average(sample_colors(mesh, pixels))

    scene = bpy.context.scene
    samples = []
    lift = np.zeros(FRAMES + 1, dtype=np.float32)

    def sample():
        posed = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        pos = average(model_space(vectors(posed.vertices, "co", 3), kind))
        normal = average(model_space(vectors(posed.vertices, "normal", 3), kind))
        normal /= np.maximum(1e-6, np.linalg.norm(normal, axis=1, keepdims=True))
        samples.append((pos, normal))

    if kind == "rider":
        for i in range(FRAMES):
            rider_pose(arm, i * 2*pi / FRAMES, 1)
            sample()
        rider_pose(arm, 0, 0)
        idle = len(samples)
        sample()
        ground = samples[idle][0][:, 1].min()
        for i, (pos, _) in enumerate(samples[:FRAMES]):
            # Lift the entire horse and rider at suspension, preserving their tack.
            lift[i] = ground - pos[:, 1].min() + .048 * max(0, sin(i * 2*pi / FRAMES + .25))
            pos[:, 1] += lift[i]
    else:
        first, last = arm.animation_data.action.frame_range
        for frame in np.linspace(first, last, FRAMES, endpoint=False):
            scene.frame_set(int(frame), subframe=float(frame % 1))
            if kind == "archer":
                archer_pose(arm, 0)
            sample()
        # Use the compact passing pose as the stationary anchor.
        feet = average(rest)[:, 1] < rest[:, 1].min() + .12
        idle = min(range(FRAMES), key=lambda i: np.ptp(samples[i][0][feet, 0]))
        ground = min(pos[:, 1].min() for pos, _ in samples)
        if kind == "archer":
            frame = first + (last - first) * idle / FRAMES
            scene.frame_set(int(frame), subframe=float(frame % 1))
            for draw, recoil in ((.5, False), (1, False), (1, True)):
                archer_pose(arm, draw, recoil)
                sample()

    scale = height / (.898 if kind == "archer" else np.ptp(rest[:, 1]))
    # Bow dimensions in the runtime share this fixed zero with the hand targets.
    if kind == "archer":
        ground = -.445
    if kind in ("archer", "rider"):
        # A cluster can contain front and back surface triangles from the GLB.
        # Orient its surviving face to agree with the sampled vertex normals.
        faces = indices.reshape(-1, 3)
        pos, normal = samples[idle]
        a, b, c = pos[faces].transpose(1, 0, 2)
        direction = np.cross(b - a, c - a)
        flipped = (direction * normal[faces].mean(axis=1)).sum(axis=1) < 0
        faces[flipped] = faces[flipped][:, [0, 2, 1]]
    count = len(colors)
    rows = (2 * count * len(samples) + WIDTH - 1) // WIDTH
    atlas = np.zeros((rows * WIDTH, 4), dtype="<f2")
    for i, (pos, normal) in enumerate(samples):
        offset = i * count * 2
        pos[:, 1] -= ground
        atlas[offset:offset + count * 2:2, :3] = pos * scale
        atlas[offset + 1:offset + count * 2:2, :3] = normal
        if kind == "rider":
            atlas[offset, 3] = lift[i] * scale

    with filename.open("wb") as out:
        out.write(struct.pack("<4s6I", b"EF01", count, len(indices), len(samples), idle, WIDTH, rows))
        out.write(indices.astype("<u2").tobytes())
        out.write(np.rint(colors.clip(0, 1) * 255).astype("u1").tobytes())
        out.write(atlas.tobytes())


OUTPUT.mkdir(parents=True, exist_ok=True)
requested = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else HEIGHTS
for kind in requested:
    height = HEIGHTS[kind]
    clip = "rigged" if kind == "rider" else "run_b"
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE / f"grunt-{kind}-pixal-{clip}.glb"))
    obj = next(o for o in bpy.context.scene.objects if o.type == "MESH")
    arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    shader = next(n for n in obj.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    image = shader.inputs["Base Color"].links[0].from_node.image
    pixels = np.empty(len(image.pixels), dtype=np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(image.size[1], image.size[0], 4)
    for lod, triangles in (("hi", 1200), ("lo", 560)):
        bake(kind, obj, arm, height, triangles, pixels, OUTPUT / f"{kind}-{lod}.ef")
