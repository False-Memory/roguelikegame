"""Give the Godot fight's baked foes (godot/art/enemies/*.ef) normals that point out of the body.

Run from the repository root with: python tools/fix-enemy-normals.py [files...] (all of godot/art/enemies by default).

tools/bake-enemy-poses.py merges nearby vertices into clusters and averages their normals. A cluster often holds
the front and the back face of the source model's thin parts, so about two thirds of the triangles end up with
vertex normals that point opposite ways: lit, the foes look like crumpled paper, and the dark outline (pushed out
along the normals) shows through the body as dark triangles. This turns every triangle to agree with its
neighbours, turns each connected piece to face out of the body, and recomputes each pose's normals from the
posed triangles (smooth, area-weighted). The file layout does not change. Running it twice gives the same file.
"""
from collections import defaultdict, deque
from pathlib import Path
import struct
import sys

import numpy as np

HEADER = "<4s6I"


def orient(pos, faces):
    """Faces wound the same way across shared edges, each connected piece facing away from the body."""
    faces = faces.copy()
    edges = defaultdict(list)
    for t, (a, b, c) in enumerate(faces):
        for u, v in ((a, b), (b, c), (c, a)):
            edges[(min(u, v), max(u, v))].append(t)
    done = np.zeros(len(faces), bool)
    pieces = []
    centre = pos.mean(axis=0)
    for start in range(len(faces)):
        if done[start]:
            continue
        done[start] = True
        # The first triangle of a piece is wound out from the body before its neighbours follow it, so the result
        # does not depend on how the file wound it (a piece that cannot be wound one way all round still ends the
        # same on a second run).
        a, b, c = pos[faces[start]]
        out = (a + b + c) / 3.0 - centre
        out[1] = 0.0
        if np.dot(np.cross(b - a, c - a), out) < 0.0:
            faces[start] = faces[start][[0, 2, 1]]
        piece, todo = [start], deque([start])
        while todo:
            t = todo.popleft()
            a, b, c = faces[t]
            for u, v in ((a, b), (b, c), (c, a)):
                for o in edges[(min(u, v), max(u, v))]:
                    if done[o]:
                        continue
                    oa, ob, oc = faces[o]
                    # A neighbour wound the same way walks the shared edge the other way (v to u).
                    if (u, v) in ((oa, ob), (ob, oc), (oc, oa)):
                        faces[o] = (oa, oc, ob)
                    done[o] = True
                    piece.append(o)
                    todo.append(o)
        pieces.append(piece)
    # Out of the body: away from the body's upright axis at the triangle's height, weighted by area.
    for piece in pieces:
        f = faces[piece]
        a, b, c = pos[f[:, 0]], pos[f[:, 1]], pos[f[:, 2]]
        cross = np.cross(b - a, c - a)
        out = (a + b + c) / 3.0 - centre
        out[:, 1] = 0.0
        if (cross * out).sum() < 0.0:
            faces[piece] = f[:, [0, 2, 1]]
    return faces, len(pieces)


def normals(pos, faces):
    a, b, c = pos[faces[:, 0]], pos[faces[:, 1]], pos[faces[:, 2]]
    cross = np.cross(b - a, c - a)
    n = np.zeros_like(pos)
    for k in range(3):
        np.add.at(n, faces[:, k], cross)
    size = np.linalg.norm(n, axis=1, keepdims=True)
    # A vertex no triangle uses keeps an upward normal.
    n = np.where(size > 1e-12, n / np.maximum(size, 1e-12), np.array([0.0, 1.0, 0.0]))
    return n


def fix(path):
    data = bytearray(path.read_bytes())
    magic, count, indices, frames, idle, width, rows = struct.unpack_from(HEADER, data, 0)
    if magic != b"EF01":
        raise SystemExit(f"{path}: not an EF01 file")
    at_idx = struct.calcsize(HEADER)
    faces = np.frombuffer(bytes(data[at_idx:at_idx + 2 * indices]), "<u2").astype(np.int64).reshape(-1, 3)
    at_atlas = at_idx + 2 * indices + 3 * count
    atlas = np.frombuffer(bytes(data[at_atlas:]), "<f2").reshape(-1, 4).copy()
    rest = atlas[idle * count * 2:(idle + 1) * count * 2:2, :3].astype(np.float64)
    faces, pieces = orient(rest, faces)
    for f in range(frames):
        at = f * count * 2
        pos = atlas[at:at + count * 2:2, :3].astype(np.float64)
        atlas[at + 1:at + count * 2:2, :3] = normals(pos, faces).astype("<f2")
    data[at_idx:at_idx + 2 * indices] = faces.astype("<u2").tobytes()
    data[at_atlas:] = atlas.tobytes()
    path.write_bytes(bytes(data))
    print(f"{path}: {len(faces)} triangles in {pieces} pieces, {frames} poses")


def main():
    files = [Path(p) for p in sys.argv[1:]] or sorted(Path("godot/art/enemies").glob("*.ef"))
    for path in files:
        fix(path)


if __name__ == "__main__":
    main()
