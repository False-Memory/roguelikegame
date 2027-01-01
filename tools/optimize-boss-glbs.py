#!/usr/bin/env python3
"""Optimizes embedded textures in assets/bosses/models/*.glb using Godot 4.8's built-in WebP encoder:
- Boss props (prop-*.glb): converts lossless 1024x1024 PNGs -> 512x512 lossy WebP (q=0.84) with EXT_texture_webp.
- Boss bodies (boss-*.glb): caps 2048x2048 WebPs -> 1024x1024 lossy WebP (q=0.84) for 4x lower VRAM & decode cost.

Zero external installs required: uses Python 3 + headless Godot 4.8 (res://tools/reencode_img.gd).
Rebuilds each GLB binary buffer cleanly with 4-byte alignment and updates extensionsUsed/textures for EXT_texture_webp.
"""

import json
import os
import shutil
import struct
import subprocess
import sys
import tempfile

GLB_MAGIC = 0x46546C67
CHUNK_JSON = 0x4E4F534A
CHUNK_BIN = 0x004E4942


def read_glb(path: str) -> tuple[dict, bytes]:
    with open(path, "rb") as f:
        data = f.read()
    magic, version, length = struct.unpack_from("<III", data, 0)
    assert magic == GLB_MAGIC and version == 2, f"Not a valid GLB v2: {path}"
    jlen, jtype = struct.unpack_from("<II", data, 12)
    assert jtype == CHUNK_JSON
    gltf = json.loads(data[20 : 20 + jlen].decode("utf-8"))
    b_off = 20 + jlen
    blen, btype = struct.unpack_from("<II", data, b_off)
    assert btype == CHUNK_BIN
    bin_data = data[b_off + 8 : b_off + 8 + blen]
    return gltf, bin_data


def write_glb(path: str, gltf: dict, bin_data: bytes) -> None:
    jbytes = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    jpad = (-len(jbytes)) & 3
    jbytes += b" " * jpad
    bpad = (-len(bin_data)) & 3
    bbytes = bin_data + (b"\x00" * bpad)
    total = 12 + 8 + len(jbytes) + 8 + len(bbytes)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", GLB_MAGIC, 2, total))
        f.write(struct.pack("<II", len(jbytes), CHUNK_JSON))
        f.write(jbytes)
        f.write(struct.pack("<II", len(bbytes), CHUNK_BIN))
        f.write(bbytes)


def pad4(buf: bytearray) -> None:
    rem = (-len(buf)) & 3
    if rem:
        buf.extend(b"\x00" * rem)


def main() -> int:
    if len(sys.argv) < 3:
        print("Usage: optimize-boss-glbs.py <godot_exe> <repo_root>", file=sys.stderr)
        return 2
    godot_exe = sys.argv[1]
    repo_root = os.path.abspath(sys.argv[2])
    models_dir = os.path.join(repo_root, "assets", "bosses", "models")
    godot_dir = os.path.join(repo_root, "godot")

    glb_files = sorted(f for f in os.listdir(models_dir) if f.endswith(".glb"))
    tmp_dir = tempfile.mkdtemp(prefix="sworn-glb-")
    try:
        manifest = []
        parsed = {}
        img_jobs = {}  # (fname, img_idx) -> out_webp_path

        for fname in glb_files:
            full = os.path.join(models_dir, fname)
            gltf, bin_data = read_glb(full)
            parsed[fname] = (gltf, bin_data)
            is_prop = fname.startswith("prop-")
            max_dim = 512 if is_prop else 1024
            bvs = gltf.get("bufferViews", [])
            for idx, img in enumerate(gltf.get("images", [])):
                if "bufferView" not in img:
                    continue
                bv = bvs[img["bufferView"]]
                off = bv.get("byteOffset", 0)
                length = bv["byteLength"]
                raw = bin_data[off : off + length]
                mime = img.get("mimeType", "image/png")
                in_p = os.path.join(tmp_dir, f"{fname}.{idx}.in")
                out_p = os.path.join(tmp_dir, f"{fname}.{idx}.webp")
                with open(in_p, "wb") as f:
                    f.write(raw)
                manifest.append({"in": in_p, "out": out_p, "mime": mime, "max_dim": max_dim, "quality": 0.84})
                img_jobs[(fname, idx)] = out_p

        manifest_path = os.path.join(tmp_dir, "manifest.json")
        with open(manifest_path, "w", encoding="utf-8") as f:
            json.dump(manifest, f)

        res = subprocess.run(
            [godot_exe, "--headless", "--path", godot_dir, "-s", "res://tools/reencode_img.gd", "--", manifest_path],
            capture_output=True,
            text=True,
            check=False,
        )
        sys.stdout.write(res.stdout)
        if res.stderr:
            sys.stderr.write(res.stderr)
        if res.returncode != 0:
            return res.returncode

        before_total = 0
        after_total = 0
        for fname in glb_files:
            full = os.path.join(models_dir, fname)
            before_sz = os.path.getsize(full)
            before_total += before_sz
            gltf, old_bin = parsed[fname]
            bvs = gltf.get("bufferViews", [])
            img_bv_map = {}
            for idx, img in enumerate(gltf.get("images", [])):
                if (fname, idx) in img_jobs:
                    with open(img_jobs[(fname, idx)], "rb") as f:
                        new_webp = f.read()
                    bv_i = img["bufferView"]
                    old_len = bvs[bv_i]["byteLength"]
                    # Only replace if smaller (or converting from PNG)
                    if img.get("mimeType") != "image/webp" or len(new_webp) < old_len:
                        img_bv_map[bv_i] = new_webp
                        img["mimeType"] = "image/webp"

            if not img_bv_map:
                after_total += before_sz
                continue

            # Ensure EXT_texture_webp is declared in both extensionsUsed and extensionsRequired, and omit
            # core texture.source (which glTF 2.0 reserves for PNG/JPEG fallbacks only).
            webp_img_indices = {
                idx for idx, img in enumerate(gltf.get("images", [])) if img.get("mimeType") == "image/webp"
            }
            if webp_img_indices:
                for ext_field in ("extensionsUsed", "extensionsRequired"):
                    exts = gltf.setdefault(ext_field, [])
                    if "EXT_texture_webp" not in exts:
                        exts.append("EXT_texture_webp")
                for tex in gltf.get("textures", []):
                    src = tex.get("source")
                    if src is None and "extensions" in tex and "EXT_texture_webp" in tex["extensions"]:
                        src = tex["extensions"]["EXT_texture_webp"].get("source")
                    if src in webp_img_indices:
                        tex.setdefault("extensions", {})["EXT_texture_webp"] = {"source": src}
                        tex.pop("source", None)

            # Rebuild BIN chunk cleanly preserving all non-image bufferViews byte-for-byte
            new_bin = bytearray()
            for bv_i, bv in enumerate(bvs):
                pad4(new_bin)
                new_off = len(new_bin)
                if bv_i in img_bv_map:
                    payload = img_bv_map[bv_i]
                else:
                    old_off = bv.get("byteOffset", 0)
                    payload = old_bin[old_off : old_off + bv["byteLength"]]
                new_bin.extend(payload)
                bv["byteOffset"] = new_off
                bv["byteLength"] = len(payload)
            pad4(new_bin)
            if gltf.get("buffers"):
                gltf["buffers"][0]["byteLength"] = len(new_bin)

            write_glb(full, gltf, bytes(new_bin))
            after_sz = os.path.getsize(full)
            after_total += after_sz
            print(f"  {fname:32s} {before_sz/1e6:6.2f} MB -> {after_sz/1e6:6.2f} MB ({(after_sz-before_sz)/1e6:+6.2f} MB)")

        print(
            f"TOTAL (19 boss/prop GLBs): {before_total/1e6:.2f} MB -> {after_total/1e6:.2f} MB "
            f"({(after_total - before_total)/1e6:+.2f} MB, {(1 - after_total / before_total) * 100:.1f}% saved)"
        )
        return 0
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
