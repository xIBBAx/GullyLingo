"""Check that no word in the app is drawn differently from the original typeface.
python scripts/check-lettering.py <folder with src-<script>.ttf>   (needs fonttools, brotli and uharfbuzz)

The shipped fonts are cut down. A careless cut can drop a joining rule and pull a
letter apart, which a reader of that script sees at once and nobody else does.
Every native word in the source is shaped with the shipped font and the master.
"""
import json, re, sys
from io import BytesIO
from pathlib import Path
import uharfbuzz as hb
from fontTools.ttLib import TTFont
MASTERS = Path(sys.argv[1])
SCRIPT={'hi':'devanagari','mr':'devanagari','ta':'tamil','kn':'kannada','te':'telugu','ml':'malayalam','bn':'bangla','gu':'gujarati','pa':'gurmukhi','od':'odia'}
RANGE={'devanagari':'ऀ-ॿ','bangla':'ঀ-৿','gurmukhi':'਀-੿','gujarati':'઀-૿','odia':'଀-୿','tamil':'஀-௿','telugu':'ఀ-౿','kannada':'ಀ-೿','malayalam':'ഀ-ൿ'}
text=''
for p in [*Path('src').rglob('*.js'),*Path('src').rglob('*.json'),*Path('src').rglob('*.tsx'),*Path('src').rglob('*.ts'),*Path('server').rglob('*.json')]:
    s=p.read_text(encoding='utf-8')
    text+=re.sub(r'\\u([0-9a-fA-F]{4})',lambda m:chr(int(m[1],16)),s)+'\n'
def load(path,var=None):
    f=TTFont(path); f.flavor=None; b=BytesIO(); f.save(b)
    font=hb.Font(hb.Face(b.getvalue()))
    if var: font.set_variations(var)
    return font
def shape(font,t,lang):
    buf=hb.Buffer(); buf.add_str(t); buf.guess_segment_properties(); buf.language={'od':'or'}.get(lang,lang); hb.shape(font,buf)
    return [(p.x_advance,p.x_offset,p.y_offset) for i,p in zip(buf.glyph_infos,buf.glyph_positions) if t[i.cluster] not in '\u200c\u200d' or p.x_advance]
bad=0
for script,r in RANGE.items():
    words=sorted(set(re.findall(f'[{r}‌‍]+',text)))
    ours=load(f'src/fonts/anek-{script}.woff2'); master=load(MASTERS / f'src-{script}.ttf',{'wdth':100,'wght':400})
    langs=[l for l,s in SCRIPT.items() if s==script]
    wrong=[]
    for w in words:
        for l in langs:
            a,b=shape(ours,w,l),shape(master,w,l)
            if len(a)!=len(b) or any(abs(x-y)>8 for p,q in zip(a,b) for x,y in zip(p,q)): wrong.append((l,w,len(a),len(b))); break
    bad+=len(wrong); print(script.ljust(11),len(words),'words',len(wrong),'differ',wrong[:4])
signs=dict(re.findall(r"(\w\w): '([^']+)'",Path('src/tea-signs.js').read_text(encoding='utf-8')))
for lang,w in signs.items():
    s=SCRIPT[lang]; a=shape(load(f'src/fonts/sign-{s}.woff2'),w,lang); b=shape(load(MASTERS / f'src-{s}.ttf',{'wdth':125,'wght':700}),w,lang)
    same=len(a)==len(b) and all(abs(x-y)<=8 for p,q in zip(a,b) for x,y in zip(p,q)); bad+=not same; print('sign',lang,w,'same' if same else 'DIFFERENT')
sys.exit(bad and f'{bad} words are drawn differently')
