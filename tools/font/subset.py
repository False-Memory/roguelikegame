"""Makes godot/fonts/noto_sans_sc_game.ttf: Noto Sans SC (SIL Open Font License 1.1) cut down to the characters
the Godot build uses, so the browser download stays small.

Run from the repository root with Python and fontTools (already on the owner's PC):
    python tools/font/subset.py <path to NotoSansSC[wght].ttf>
The full font comes from https://github.com/google/fonts/tree/main/ofl/notosanssc (not kept in git). Characters:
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
    chars = characters('.')
    font = TTFont(src)
    font = instancer.instantiateVariableFont(font, {'wght': WEIGHT})
    opts = subset.Options()
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    s = subset.Subsetter(opts)
    s.populate(text=''.join(sorted(chars)))
    s.subset(font)
    font.save(OUT)
    print('%d characters, %d bytes -> %s' % (len(chars), os.path.getsize(OUT), OUT))


if __name__ == '__main__':
    main()
