"""Give the Godot fight's baked foes normals that point out of the body.

Run from the repository root with: python tools/fix-enemy-normals.py
It reads each baked file in assets/enemies/ (as tools/bake-enemy-poses.py wrote it) and writes the fixed copy to
godot/art/enemies/ under the same name, so running it again gives the same files. Needs numpy and scipy.

tools/bake-enemy-poses.py merges nearby vertices into clusters and averages their normals. A cluster often holds
the front and the back face of the source model's thin parts, and the merged mesh has hundreds of edges shared by
more than two triangles, so its triangles face both ways and many vertex normals point into the body: lit, the
foes look like crumpled paper, and the dark outline (pushed out along the normals) shows through the body.

What it does, on the standing pose:
- marks which cells of a grid around the model are outside it (the cells the surface does not wall off);
- turns each triangle to face the side that is outside (a step off its centre along its normal lands outside,
  the step the other way does not, at a few step lengths). A triangle the test cannot settle (a thin part, open on
  both sides) keeps the facing its original vertex normals give it;
- recomputes each pose's normals from those triangles (smooth, area-weighted), and turns round, in every pose,
  the normal of any vertex whose normal still steps into the body.
The file layout does not change.
"""
from pathlib import Path
import struct
import sys

import numpy as np
from scipy import ndimage

HEADER = "<4s6I"
SOURCE = Path("assets/enemies")
OUTPUT = Path("godot/art/enemies")
CELLS = 72  # grid cells along the model's longest side
STEPS = (1.0, 1.5, 2.0, 3.0)  # step lengths in cells for a triangle's test
VERTEX_STEP = 2.0


def outside_grid(pos, faces):
    """A grid of the cells outside the model, its corner and its cell size."""
    lo, hi = pos.min(axis=0), pos.max(axis=0)
    cell = (hi - lo).max() / CELLS
    lo = lo - 3 * cell
    wall = np.zeros(np.ceil((hi - lo) / cell).astype(int) + 4, bool)
    a, b, c = pos[faces[:, 0]], pos[faces[:, 1]], pos[faces[:, 2]]
    n = 24
    for i in range(n + 1):
        for j in range(n + 1 - i):
            q = a + (b - a) * (i / n) + (c - a) * (j / n)
            k = ((q - lo) / cell).astype(int)
            wall[k[:, 0], k[:, 1], k[:, 2]] = True
    parts, _ = ndimage.label(~wall)
    return parts == parts[0, 0, 0], lo, cell


def is_outside(grid, q):
    outside, lo, cell = grid
    k = np.clip(((q - lo) / cell).astype(int), 0, np.array(outside.shape) - 1)
    return outside[k[:, 0], k[:, 1], k[:, 2]]


def face_normals(pos, faces):
    a, b, c = pos[faces[:, 0]], pos[faces[:, 1]], pos[faces[:, 2]]
    return np.cross(b - a, c - a)


def orient(pos, normal, faces, grid):
    cross = face_normals(pos, faces)
    unit = cross / np.maximum(np.linalg.norm(cross, axis=1, keepdims=True), 1e-12)
    centre = pos[faces].mean(axis=1)
    cell = grid[2]
    score = np.zeros(len(faces))
    for d in STEPS:
        ahead = is_outside(grid, centre + unit * d * cell)
        behind = is_outside(grid, centre - unit * d * cell)
        score += (ahead & ~behind).astype(float) - (behind & ~ahead).astype(float)
    vote = (unit * normal[faces].sum(axis=1)).sum(axis=1)
    flip = (score < 0) | ((score == 0) & (vote < 0))
    faces = faces.copy()
    faces[flip] = faces[flip][:, [0, 2, 1]]
    return faces, float((score == 0).mean())


def smooth_normals(pos, faces):
    cross = face_normals(pos, faces)
    n = np.zeros_like(pos)
    for k in range(3):
        np.add.at(n, faces[:, k], cross)
    size = np.linalg.norm(n, axis=1, keepdims=True)
    # A vertex no triangle uses keeps an upward normal.
    return np.where(size > 1e-12, n / np.maximum(size, 1e-12), np.array([0.0, 1.0, 0.0]))


def fix(source, target):
    data = bytearray(source.read_bytes())
    magic, count, indices, frames, idle, width, rows = struct.unpack_from(HEADER, data, 0)
    if magic != b"EF01":
        raise SystemExit(f"{source}: not an EF01 file")
    at_idx = struct.calcsize(HEADER)
    faces = np.frombuffer(bytes(data[at_idx:at_idx + 2 * indices]), "<u2").astype(np.int64).reshape(-1, 3)
    at_atlas = at_idx + 2 * indices + 3 * count
    atlas = np.frombuffer(bytes(data[at_atlas:]), "<f2").reshape(-1, 4).copy()
    rest = atlas[idle * count * 2:(idle + 1) * count * 2:2, :3].astype(np.float64)
    rest_normal = atlas[idle * count * 2 + 1:(idle + 1) * count * 2:2, :3].astype(np.float64)
    grid = outside_grid(rest, faces)
    faces, unsure = orient(rest, rest_normal, faces, grid)
    n = smooth_normals(rest, faces)
    step = VERTEX_STEP * grid[2]
    turn = is_outside(grid, rest - n * step) & ~is_outside(grid, rest + n * step)
    sign = np.where(turn, -1.0, 1.0)[:, None]
    for f in range(frames):
        at = f * count * 2
        pos = atlas[at:at + count * 2:2, :3].astype(np.float64)
        atlas[at + 1:at + count * 2:2, :3] = (smooth_normals(pos, faces) * sign).astype("<f2")
    data[at_idx:at_idx + 2 * indices] = faces.astype("<u2").tobytes()
    data[at_atlas:] = atlas.tobytes()
    target.write_bytes(bytes(data))
    print(f"{target}: {len(faces)} triangles ({unsure:.0%} left to their old facing), {int(turn.sum())} normals "
          f"turned, {frames} poses")


def main():
    names = sys.argv[1:] or sorted(p.name for p in SOURCE.glob("*.ef"))
    for name in names:
        fix(SOURCE / name, OUTPUT / name)


if __name__ == "__main__":
    main()
