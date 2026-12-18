"""Add in-place full-body accents to the authored attack clips in hero GLBs."""
import argparse
import json
import math
from pathlib import Path
import struct

# Per move: sideways drive, compression, forward drive, yaw, pitch and roll.
# Travel is relative to body height. Angles are in degrees.
ACCENTS = {
    "lin-yue": [( .035,.035,.058, 28, 14,-12), (0,.048,.090, 5,20,0),
                (-.030,.026,.043,-22,-13,10), (-.050,.041,.040,-32,12,17)],
    "mei-lan": [(-.035,.020,.035,-21, 8,16), (0,.059,.051, 8,21,-4),
                ( .040,.025,.032, 24,-17,-11), (.054,.028,.030,31,9,-17)],
    "shen-wu": [( .045,.050,.047, 34, 12,-12), (-.046,.049,.039,-37,10,14),
                (0,.060,.085, 3,23,0), (.026,.037,.051,17,-15,-8)],
    "gu-feng": [(-.039,.047,.065,-26, 20,13), (0,.056,.094,5,23,0),
                (.045,.044,.059, 30,16,-15), (-.059,.042,.044,-36,13,17)],
    "su-wanqing": [(0,.028,.033, 8,16,-4), (-.046,.022,.027,-25,8,15),
                   (.014,.042,.043,13,19,-6), (.047,.029,.033,23,13,-16)],
    "lu-mo": [(.040,.036,.049, 30,13,-14), (0,.061,.051,4,25,0),
              (-.029,.028,.035,-18,-18,12), (-.050,.037,.044,-33,13,18)],
    "yan-zhaoxue": [(0,.068,.076,12,26,-6), (-.052,.066,.049,-36,17,18),
                    (.040,.046,.058,28,-16,-11), (.057,.059,.054,38,17,-19)],
}


def quaternion(yaw, pitch, roll):
    """Compose Y yaw, X pitch, then Z roll in glTF coordinates."""
    y, x, z = (math.radians(value) / 2 for value in (yaw, pitch, roll))
    sy, cy = math.sin(y), math.cos(y)
    sx, cx = math.sin(x), math.cos(x)
    sz, cz = math.sin(z), math.cos(z)
    return (cy*sx*cz + sy*cx*sz, sy*cx*cz - cy*sx*sz,
            cy*cx*sz - sy*sx*cz, cy*cx*cz + sy*sx*sz)


def accessor(doc, binary, rows, kind):
    width = len(rows[0])
    values = [value for row in rows for value in row]
    start = len(binary)
    binary.extend(struct.pack(f"<{len(values)}f", *values))
    view = len(doc["bufferViews"])
    doc["bufferViews"].append({"buffer": 0, "byteOffset": start, "byteLength": width * len(rows) * 4})
    index = len(doc["accessors"])
    doc["accessors"].append({
        "bufferView": view, "componentType": 5126, "count": len(rows), "type": kind,
        "min": [min(column) for column in zip(*rows)],
        "max": [max(column) for column in zip(*rows)],
    })
    return index


def add_attack_motion(doc, binary, accents, height):
    scene = doc["scenes"][doc.get("scene", 0)]
    node = len(doc["nodes"])
    doc["nodes"].append({"name": "AttackBody", "children": list(scene["nodes"])})
    scene["nodes"] = [node]
    for clip in doc["animations"]:
        name = clip["name"]
        if not name.startswith(("Attacking", "Running Attack")):
            continue
        number = int(name[-1]) - 1 if name[-1].isdigit() else 0
        running = name.startswith("Running")
        dx, dip, dz, yaw, pitch, roll = accents[number]
        duration = max(doc["accessors"][s["input"]]["max"][0] for s in clip["samplers"])
        hit = float(clip["extras"]["strikeTime"])
        hit = min(duration * .72, max(duration * .26, hit))
        times = [(0,), (hit*.5,), (hit*.76,), (hit,), (hit+(duration-hit)*.25,),
                 (hit+(duration-hit)*.67,), (duration,)]
        # Hold the load, drive quickly through contact, then brake and settle.
        travel = [0, -.52, -.48, 1, .66, .12, 0]
        twist = [0, -.72, -.77, 1, .83, .16, 0]
        compress = [0, .82, 1, .63, .48, .20, 0]
        power = .72 if running else 1
        translations = [(height*power*dx*t, -height*power*dip*c, height*power*dz*t)
                        for t, c in zip(travel, compress)]
        rotations = [quaternion(yaw * power * a, pitch * power * b, roll * power * a)
                     for a, b in zip(twist, travel)]
        time_accessor = accessor(doc, binary, times, "SCALAR")
        for path, rows, kind in (("translation", translations, "VEC3"), ("rotation", rotations, "VEC4")):
            sample = len(clip["samplers"])
            clip["samplers"].append({"input": time_accessor, "output": accessor(doc, binary, rows, kind)})
            clip["channels"].append({"sampler": sample, "target": {"node": node, "path": path}})


def process(source, output):
    blob = source.read_bytes()
    magic, version, total, length, token = struct.unpack_from("<4sIIII", blob)
    assert (magic, version, total, token) == (b"glTF", 2, len(blob), 0x4E4F534A)
    doc = json.loads(blob[20:20 + length])
    size, token = struct.unpack_from("<II", blob, 20 + length)
    assert token == 0x004E4942
    binary = bytearray(blob[28 + length:28 + length + size])
    bodies = [node for node in doc["nodes"] if "skin" in node and "mesh" in node]
    bounds = [doc["accessors"][p["attributes"]["POSITION"]]
              for node in bodies for p in doc["meshes"][node["mesh"]]["primitives"]]
    height = max(b["max"][1] for b in bounds) - min(b["min"][1] for b in bounds)
    assert height > .1
    add_attack_motion(doc, binary, ACCENTS[source.stem], height)
    doc["buffers"][0]["byteLength"] = len(binary)
    encoded = json.dumps(doc, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    output.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28 + len(encoded) + len(binary),
                                   len(encoded), 0x4E4F534A)
                       + encoded + struct.pack("<II", len(binary), 0x004E4942) + binary)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.source.resolve() == args.output.resolve():
        parser.error("Use separate source and output directories")
    args.output.mkdir(parents=True, exist_ok=True)
    for hero in ACCENTS:
        process(args.source / f"{hero}.glb", args.output / f"{hero}.glb")
