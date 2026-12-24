"""Builds docs/reviews/2026-12-23-weapon-visuals from the frames of weapon_reel.gd and weapon_reel_html.cjs.

python3 godot/tools/weapon_reel_page.py <html frames> <before frames> <now frames>
Each scene becomes one clip of two or three pictures side by side (needs ffmpeg and Pillow), and the page lists them.
"""
import html
import json
import pathlib
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageChops, ImageStat

SRC, OLD, NEW = (pathlib.Path(p) for p in sys.argv[1:4])
OUT = pathlib.Path("docs/reviews/2026-12-23-weapon-visuals")
(OUT / "clips").mkdir(parents=True, exist_ok=True)
SCENES = json.load(open("godot/tools/weapon_reel.json"))
W, H = 480, 270
heroes = json.load(open("godot/tools/weapon_reel_notes.json"))
NOTES, HEROES = heroes["notes"], heroes["heroes"]


def frames(d):
    return sorted(d.glob("*.jpg"))


def changed(s):
    """The mean difference between before and now, over the frames both have (the fight is the same in both)."""
    a, b = frames(OLD / s["id"]), frames(NEW / s["id"])
    if not a or not b:
        return None
    most = 0.0
    for i in range(5, min(len(a), len(b)), 6):
        d = ImageChops.difference(Image.open(a[i]).convert("L"), Image.open(b[i]).convert("L"))
        most = max(most, sum(ImageStat.Stat(d.point(lambda v: 255 if v > 24 else 0)).mean) / 2.55)
    return most


def clip(s):
    dirs = [d / s["id"] for d in ((OLD, NEW) if s.get("new") else (SRC, OLD, NEW))]
    for d in dirs:
        if not frames(d):
            raise SystemExit(f"no frames in {d}")
    n = min(len(frames(d)) for d in dirs)
    args = ["ffmpeg", "-v", "error", "-y"]
    for d in dirs:
        args += ["-framerate", "30", "-i", str(d / "%04d.jpg")]
    cut = "".join(f"[{i}]crop=720:405,scale={W}:{H},pad={W + 4}:{H}:0:0:0x0d1516[p{i}];" for i in range(len(dirs)))
    graph = cut + "".join(f"[p{i}]" for i in range(len(dirs))) + f"hstack=inputs={len(dirs)}[v]"
    out = OUT / "clips" / s["id"]
    subprocess.run(args + ["-filter_complex", graph, "-map", "[v]", "-frames:v", str(n), "-c:v", "libx264", "-preset", "veryslow",
                           "-crf", "34", "-pix_fmt", "yuv420p", "-movflags", "+faststart", f"{out}.mp4"], check=True)
    at = max(1, round(n * NOTES.get(s["id"], {}).get("poster", 0.5)))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{out}.mp4", "-vf", f"select=eq(n\\,{at})", "-frames:v", "1",
                    "-q:v", "60", f"{out}.webp"], check=True)
    return n / 30


KIND = {"restored": "Was missing, restored", "upgraded": "Was plainer, now as the original", "same": "Not changed",
        "fixed": "Was unseen in a union, fixed", "drawn": "Newly drawn"}


def esc(t):
    return html.escape(t, quote=True)


def card(s, length, diff):
    i, n = s["id"], NOTES[s["id"]]
    panes = ["Godot before", "Godot now"] if s.get("new") else ["Browser game", "Godot before", "Godot now"]
    where = "Left: Godot before. Right: Godot now. The browser game has no such weapon." if s.get("new") else \
        "Left: browser game. Middle: Godot before. Right: Godot now."
    heads = "".join(f"<li>{p}</li>" for p in panes)
    return f"""<article class="card" id="{i}" data-kind="{n['kind']}" aria-labelledby="{i}-t">
<h3 id="{i}-t">{esc(s['title'])}</h3>
<p class="kind {n['kind']}">{KIND[n['kind']]}</p>
<p>{esc(n['text'])}</p>
<ol class="panes n{len(panes)}">{heads}</ol>
<video controls muted loop playsinline preload="none" width="{(W + 4) * len(panes)}" height="{H}" poster="clips/{i}.webp"
 src="clips/{i}.mp4" aria-label="{esc(s['title'])}, {length:.0f} seconds, no sound. {where}"></video>
<div class="tools"><button type="button" data-step="-1">Back one frame</button><button type="button" data-step="1">Forward one frame</button></div>
<fieldset><legend>Your verdict on {esc(s['title'])}</legend>
<label><input type="radio" name="v-{i}" value="good"> Good</label>
<label><input type="radio" name="v-{i}" value="change"> Needs a change</label>
<label class="note">Note <input type="text" name="n-{i}" autocomplete="off"></label></fieldset>
</article>"""


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as pool:
        lengths = list(pool.map(clip, SCENES))
        diffs = list(pool.map(changed, SCENES))
    for s, d in zip(SCENES, diffs):
        kind = NOTES[s["id"]]["kind"]
        print(f"{s['id']:18} {kind:9} {d:6.2f}% of the picture differs at most" + ("  <-- CHECK" if kind != "same" and d < 0.12 else ""))
    groups = [(f"{h}", [k for k, s in enumerate(SCENES) if not s.get("new") and s["id"].replace("-awake", "") in heroes["of"][h]]) for h in HEROES]
    groups.append(("Weapons any hero may take", [k for k, s in enumerate(SCENES) if not s.get("new") and not any(s["id"].replace("-awake", "") in v for v in heroes["of"].values())]))
    groups.append(("The newer weapons and their unions", [k for k, s in enumerate(SCENES) if s.get("new")]))
    nav, body = "", ""
    for g, ks in groups:
        a = g.lower().replace(" ", "-")
        nav += f'<li><a href="#{a}">{esc(g)}</a></li>'
        body += f'<section aria-labelledby="{a}"><h2 id="{a}" tabindex="-1">{esc(g)}</h2>\n' + "\n".join(card(SCENES[k], lengths[k], diffs[k]) for k in ks) + "</section>\n"
    counts = {k: sum(1 for s in SCENES if NOTES[s["id"]]["kind"] == k) for k in KIND}
    page = (pathlib.Path("godot/tools/weapon_reel_page.html").read_text()
            .replace("@NAV@", nav).replace("@BODY@", body).replace("@TOTAL@", str(len(SCENES)))
            .replace("@FILTERS@", "".join(f'<label><input type="checkbox" name="kind" value="{k}" checked> {KIND[k]} ({counts[k]})</label>' for k in KIND)))
    (OUT / "index.html").write_text(page)
    print("clips", sum(f.stat().st_size for f in (OUT / "clips").iterdir()) // 1024, "KB")
