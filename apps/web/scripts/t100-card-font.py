#!/usr/bin/env python3
"""The T100 card's own cut of Archivo (OFL, public/fonts/OFL-Archivo.txt; src/components/t100/t100-home.css).

The card drew its few words with the whole variable file (88 KB, every weight and width). These four hold what it is set in and
no more: `wide` (125%, 900) for the race's name and the figures, `text` (100%, 700 to 800) for the lines and the button, `label`
(84%, 700, letters and the space) for the timer's words, `plain` (100%, 400) for the date and hours of a registered rider's next
training, fetched on that card alone. Every weight the card uses needs its cut: a browser takes the nearest one the family has,
never the whole file's. Written to public/fonts/t100/<name>.<sum>.woff2, named by their content, so a
browser keeps them for a year (public/_headers). A character outside them is drawn from the whole file, which only then is fetched.

Run by hand when the card's lettering changes, then put the names it prints in t100-home.css:
  python3 -m venv /tmp/ft && /tmp/ft/bin/pip install fonttools brotli && /tmp/ft/bin/python scripts/t100-card-font.py
"""
import hashlib, io, pathlib
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

FONTS = pathlib.Path(__file__).resolve().parent.parent / 'public/fonts'
ACCENTS = [*range(0xC0, 0xC5), 0xC7, 0xC8, 0xC9, 0xCA, 0xCD, 0xCE, 0xD1, *range(0xD3, 0xD7), 0xDA, 0xDC, 0xDF, *range(0xE0, 0xE5), *range(0xE7, 0xEB), 0xED, 0xEE, 0xF1, *range(0xF3, 0xF7), 0xFA, 0xFB, 0xFC]
# the space too: a browser measures a line by the first face that holds one, and fetched the whole file for it
LETTERS = [0x20, *range(0x41, 0x5B), *range(0x61, 0x7B)] + ACCENTS
ALL = [*range(0x20, 0x7F), 0xB7, 0x2013, 0x2019] + ACCENTS
CUTS = {'wide': ({'wght': 900, 'wdth': 125}, ALL), 'text': ({'wght': (700, 800), 'wdth': 100}, ALL), 'label': ({'wght': 700, 'wdth': 84}, LETTERS), 'plain': ({'wght': 400, 'wdth': 100}, ALL)}


def ranges(codes):
    out, codes = [], sorted(set(codes))
    for c in codes:
        if out and c == out[-1][1] + 1:
            out[-1][1] = c
        else:
            out.append([c, c])
    return ', '.join(f'U+{a:04X}' if a == b else f'U+{a:04X}-{b:04X}' for a, b in out)


(FONTS / 't100').mkdir(exist_ok=True)
for name, (axes, codes) in CUTS.items():
    font = instancer.instantiateVariableFont(TTFont(FONTS / 'Archivo-var-latin.woff2', recalcTimestamp=False), axes)
    o = subset.Options(layout_features=['kern', 'liga', 'tnum', 'mark', 'mkmk', 'ccmp', 'locl'], hinting=False, notdef_outline=True)
    s = subset.Subsetter(o)
    s.populate(unicodes=codes)
    s.subset(font)
    font.flavor = 'woff2'
    buf = io.BytesIO()
    font.save(buf)
    file = f'{name}.{hashlib.sha256(buf.getvalue()).hexdigest()[:8]}.woff2'
    for old in (FONTS / 't100').glob(f'{name}.*.woff2'):
        old.unlink()
    (FONTS / 't100' / file).write_bytes(buf.getvalue())
    print(f'{file}  {len(buf.getvalue())} bytes\n  unicode-range: {ranges(codes)}')
