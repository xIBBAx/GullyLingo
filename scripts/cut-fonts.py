"""Cut the Anek files this app ships from the official variable masters.
python scripts/cut-fonts.py <folder with src-<script>.ttf> [street]   (needs fonttools and brotli)
With "street" it cuts only the big words that are written into the street.
Masters: https://github.com/google/fonts/tree/main/ofl  (aneklatin, anekdevanagari, ...)
"""
import re
import sys
from io import BytesIO
from pathlib import Path
from unicodedata import normalize

from fontTools import subset
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables import otTables
from fontTools.varLib import instancer

LATIN = "U+0020-007E,U+00A0-017F,U+02BC,U+02C6,U+02DC,U+1E00-1E99,U+2010-2015,U+2018-201F,U+2022,U+2026,U+2030,U+2032,U+2033,U+2039,U+203A,U+20B9,U+2192,U+2212,U+00D7"
SCRIPTS = {"devanagari": "0900-097F,1CD0-1CFF,A8E0-A8FF", "bangla": "0980-09FF", "gurmukhi": "0A00-0A7F", "gujarati": "0A80-0AFF",
           "odia": "0B00-0B7F", "tamil": "0B80-0BFF", "telugu": "0C00-0C7F", "kannada": "0C80-0CFF", "malayalam": "0D00-0D7F"}


def signs():
    # The word for tea in ten scripts, from the file the language picker reads.
    text = Path("src/tea-signs.js").read_text(encoding="utf-8")
    return dict(re.findall(r"(\w\w): '([^']+)'", text))


def street(masters, out):
    # Sums, city names and a thank you, for the pen. One small file to a script.
    text = Path("src/street-words.js").read_text(encoding="utf-8")
    words = " ".join(re.findall(r"\w+: '([^']+)'", text))
    letters = {ord(letter) for form in ("NFC", "NFD") for letter in normalize(form, words) if letter > "\u0900"}
    cut(masters / "src-latin.ttf", out / "street-latin.woff2", "0030-0039,20B9", wdth=125, wght=700)
    for script, ranges in SCRIPTS.items():
        first, last = (int(end, 16) for end in ranges.split(",")[0].split("-"))
        mine = sorted(letter for letter in letters if first <= letter <= last)
        cut(masters / f"src-{script}.ttf", out / f"street-{script}.woff2", ",".join(f"{c:04X}" for c in mine), wdth=125, wght=700)


def cut(source, target, ranges, **axes):
    # Subset first, then fix the axes. The other way round leaves lazy tables half read.
    font = TTFont(source)
    options = subset.Options(layout_features=["*"], name_IDs=[0, 1, 2, 13, 14], notdef_outline=True)
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=subset.parse_unicodes(ranges))
    cutter.subset(font)
    held = BytesIO()
    font.save(held)
    font = instancer.instantiateVariableFont(TTFont(held), axes, optimize=True)
    if "GDEF" not in font:
        # The subsetter drops this table when nothing in it is left to say. Browsers
        # then guess which letters are marks, skip a joining rule and the Kannada
        # sign falls apart. Every glyph in these small files is a letter.
        font["GDEF"] = newTable("GDEF")
        font["GDEF"].table = otTables.GDEF()
        font["GDEF"].table.Version = 0x00010000
        for name in ("AttachList", "LigCaretList", "MarkAttachClassDef"):
            setattr(font["GDEF"].table, name, None)
        font["GDEF"].table.GlyphClassDef = otTables.GlyphClassDef()
        font["GDEF"].table.GlyphClassDef.classDefs = {name: 1 for name in font.getGlyphOrder()}
    font.flavor = "woff2"
    font.save(target)
    print(target.name.ljust(26), target.stat().st_size // 1024, "KB")


def main():
    masters, out = Path(sys.argv[1]), Path("src/fonts")
    out.mkdir(exist_ok=True)
    street(masters, out)
    if sys.argv[2:] == ["street"]:
        return
    cut(masters / "src-latin.ttf", out / "anek-text.woff2", LATIN, wdth=100, wght=(400, 700))
    cut(masters / "src-latin.ttf", out / "anek-spoken.woff2", LATIN, wdth=84, wght=450)
    cut(masters / "src-latin.ttf", out / "anek-title.woff2", LATIN, wdth=125, wght=300)
    for script, ranges in SCRIPTS.items():
        cut(masters / f"src-{script}.ttf", out / f"anek-{script}.woff2", ranges + ",200C,200D,25CC,0964,0965", wdth=100, wght=400)
    # Ten shop signs, wide and bold. Each file holds one word.
    words = signs()
    for script, codes in {"devanagari": "hi mr", "bangla": "bn", "gurmukhi": "pa", "gujarati": "gu", "odia": "od",
                          "tamil": "ta", "telugu": "te", "kannada": "kn", "malayalam": "ml"}.items():
        # Browsers split some vowels in two before they shape a word. Without the
        # two halves the Kannada sign comes apart, so keep both spellings.
        letters = {ord(letter) for code in codes.split() for form in ("NFC", "NFD") for letter in normalize(form, words[code])}
        cut(masters / f"src-{script}.ttf", out / f"sign-{script}.woff2", ",".join(f"{c:04X}" for c in sorted(letters)), wdth=125, wght=700)


if __name__ == "__main__":
    main()
