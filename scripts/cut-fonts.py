"""Cut the Anek files this app ships from the official variable masters.
python scripts/cut-fonts.py <folder with src-<script>.ttf>   (needs fonttools and brotli)
Masters: https://github.com/google/fonts/tree/main/ofl  (aneklatin, anekdevanagari, ...)
"""
import sys
from io import BytesIO
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

LATIN = "U+0020-007E,U+00A0-017F,U+02BC,U+02C6,U+02DC,U+1E00-1E99,U+2010-2015,U+2018-201F,U+2022,U+2026,U+2030,U+2032,U+2033,U+2039,U+203A,U+20B9,U+2192,U+2212,U+00D7"
SCRIPTS = {"devanagari": "0900-097F,1CD0-1CFF,A8E0-A8FF", "bangla": "0980-09FF", "gurmukhi": "0A00-0A7F", "gujarati": "0A80-0AFF",
           "odia": "0B00-0B7F", "tamil": "0B80-0BFF", "telugu": "0C00-0C7F", "kannada": "0C80-0CFF", "malayalam": "0D00-0D7F"}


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
    font.flavor = "woff2"
    font.save(target)
    print(target.name.ljust(26), target.stat().st_size // 1024, "KB")


def main():
    masters, out = Path(sys.argv[1]), Path("src/fonts")
    out.mkdir(exist_ok=True)
    cut(masters / "src-latin.ttf", out / "anek-text.woff2", LATIN, wdth=100, wght=(400, 700))
    cut(masters / "src-latin.ttf", out / "anek-spoken.woff2", LATIN, wdth=84, wght=450)
    cut(masters / "src-latin.ttf", out / "anek-title.woff2", LATIN, wdth=125, wght=300)
    for script, ranges in SCRIPTS.items():
        cut(masters / f"src-{script}.ttf", out / f"anek-{script}.woff2", ranges + ",200C,200D,25CC,0964,0965", wdth=100, wght=400)


if __name__ == "__main__":
    main()
