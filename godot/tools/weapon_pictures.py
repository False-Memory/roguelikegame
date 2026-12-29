"""Makes the smaller pictures of godot/art/weapons from the browser game's models (assets/weapons/*.glb).

For each model: <name>-base.webp (its colours) and, where it has one, <name>-glow.webp (what glows), 512 by 512.
It also prints the mean metalness and roughness of the painted parts, which WeaponModels holds as numbers.
Run from the repository's root: python3 godot/tools/weapon_pictures.py (needs Pillow).
"""
import io
import json
import struct

from PIL import Image, ImageStat

for name in ("flying-sword-jade", "flying-sword-sovereign", "meteor-hammer-iron", "meteor-hammer-star"):
    data = open(f"assets/weapons/{name}.glb", "rb").read()
    size = struct.unpack("<I", data[12:16])[0]
    gltf = json.loads(data[20:20 + size])
    blob = data[28 + size:]
    mat = gltf["materials"][0]

    def picture(slot):
        tex = gltf["textures"][slot["index"]]
        view = gltf["bufferViews"][gltf["images"][tex["extensions"]["EXT_texture_webp"]["source"]]["bufferView"]]
        at = view.get("byteOffset", 0)
        return Image.open(io.BytesIO(blob[at:at + view["byteLength"]])).convert("RGB")

    pbr = mat["pbrMetallicRoughness"]
    base = picture(pbr["baseColorTexture"])
    out = f"godot/art/weapons/{name}"
    base.resize((512, 512), Image.LANCZOS).save(out + "-base.webp", quality=88, method=6)
    if "emissiveTexture" in mat:
        picture(mat["emissiveTexture"]).resize((512, 512), Image.LANCZOS).save(out + "-glow.webp", quality=84, method=6)
    painted = base.convert("L").point(lambda v: 255 if v > 12 else 0)
    mean = ImageStat.Stat(picture(pbr["metallicRoughnessTexture"]), painted).mean
    print(name, "rough %.2f metal %.2f" % (mean[1] / 255 * pbr.get("roughnessFactor", 1), mean[2] / 255))
