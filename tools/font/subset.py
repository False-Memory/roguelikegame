"""Makes the game's font cuts: Noto Sans SC (body text, godot/fonts/noto_sans_sc_game.ttf) and Noto Serif SC
(headings, godot/fonts/noto_serif_sc_game.ttf), both SIL Open Font License 1.1, cut down to the characters the Godot
build uses, so the browser download stays small.

Run from the repository root with Python and fontTools (already on the owner's PC):
    python tools/font/subset.py <path to NotoSansSC[wght].ttf>
    python tools/font/subset.py <path to NotoSerifSC[wght].ttf> godot/fonts/noto_serif_sc_game.ttf 500
(arguments: the full font, then optionally where to write the cut and the weight). The full fonts come from
https://github.com/google/fonts/tree/main/ofl/notosanssc and .../ofl/notoserifsc (not kept in git). Characters:
printable ASCII, every other character in godot/**/*.gd and godot/data/**/*.json, and EXTRA below. Run it again
after adding text with new characters; the view suite's font test fails until then.
"""
import glob
import io
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

EXTRA = '生死与共■□◆◇●○★☆…·—–“”‘’×÷±°'
WEIGHT = 600  # close to the default UI font (Open Sans SemiBold)
OUT = 'godot/fonts/noto_sans_sc_game.ttf'


def characters(root):
    chars = set(chr(c) for c in range(0x20, 0x7f))
    for pat in ('godot/**/*.gd', 'godot/data/**/*.json'):
        for f in glob.glob(os.path.join(root, pat), recursive=True):
            chars.update(ch for ch in io.open(f, encoding='utf-8').read() if ord(ch) > 0x7e)
    chars.update(EXTRA)
    return chars


def main():
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else OUT
    weight = int(sys.argv[3]) if len(sys.argv) > 3 else WEIGHT
    chars = characters('.')
    font = TTFont(src)
    font = instancer.instantiateVariableFont(font, {'wght': weight})
    opts = subset.Options()
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    s = subset.Subsetter(opts)
    s.populate(text=''.join(sorted(chars)))
    s.subset(font)
    font.save(out)
    print('%d characters, %d bytes -> %s' % (len(chars), os.path.getsize(out), out))


if __name__ == '__main__':
    main()
