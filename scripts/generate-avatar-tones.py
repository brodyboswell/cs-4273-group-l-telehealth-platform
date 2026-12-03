"""Generate the skin-tone avatar set in public/avatars/.

For every avatar style (the original 15 plus the diverse hairstyles defined
below) this writes one SVG per skin tone, named <style>-<tone>.svg, where the
tones t1-t6 run from light to very deep. Only the skin parts (face, ears,
neck, freckles, mouth line) are recoloured; hair, shirts and eyes stay as
drawn. The original files such as male-1.svg are left in place so sessions
saved before skin tones still show their avatar.

Usage (from the repo root):
    python scripts/generate-avatar-tones.py public/avatars public/avatars

Keep TONES in sync with SKIN_TONES in lib/chat/clientProfile.ts.
"""
import re, sys, os
OUT = sys.argv[1]
SRC = sys.argv[2]

TONES = {  # base, shadow (neck/freckles), lip
 "t1": ("#F1CBAA", "#DDAE8A", "#9A6A52"),
 "t2": ("#E6B994", "#D5A27E", "#865D45"),
 "t3": ("#CF9A72", "#B9825C", "#7A4A34"),
 "t4": ("#A86F4C", "#93603F", "#5E3726"),
 "t5": ("#7D4E35", "#6A412C", "#43261A"),
 "t6": ("#664332", "#553627", "#2E1A12"),
}
SHIRT = "M24 160v-10a40 40 0 0 1 40-40h32a40 40 0 0 1 40 40v10Z"
NECK = '<path d="M68 96h24v21a12 12 0 0 1-24 0Z" fill="{shadow}"/>'
EARS = '<circle cx="46" cy="74" r="7" fill="{skin}"/><circle cx="114" cy="74" r="7" fill="{skin}"/>'
FACE = '<path d="M47 55a33 33 0 0 1 66 0v27a33 33 0 0 1-66 0Z" fill="{skin}"/>'
EYES = '<circle cx="63" cy="76" r="2.5" fill="#34483F"/><circle cx="97" cy="76" r="2.5" fill="#34483F"/>'
MOUTH = '<path d="M73 96q7 6 14 0" stroke="{lip}" stroke-width="3" stroke-linecap="round"/>'
COLLAR = '<path d="m61 115 19 14 19-14" stroke="{collar}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'

def brows(color):
    return f'<path d="M58 65h10M92 65h10" stroke="{color}" stroke-width="3" stroke-linecap="round"/>'

def svg(bg, body):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none">\n'
            f'  <rect width="160" height="160" fill="{bg}"/>\n' + "\n".join("  " + b for b in body) + "\n</svg>\n")

def base(bg, shirt, collar, hair_back, hair_front, brow, extra_after_face=(), ears=True, neck=True):
    body = []
    body += hair_back
    body.append(f'<path d="{SHIRT}" fill="{shirt}"/>')
    if neck: body.append(NECK)
    if ears: body.append(EARS)
    body.append(FACE)
    body += hair_front
    body += list(extra_after_face)
    body.append(brows(brow))
    body.append(EYES)
    body.append(MOUTH)
    body.append(COLLAR.format(collar=collar))
    return svg(bg, body)

NEW = {}
# Short coily hair (boy)
NEW["male-coily"] = base("#E9E1EA", "#C97C63", "#F0C8B8",
    hair_back=['<path d="M42 66c-6-30 10-50 38-50s44 20 38 50c-2-6-5-10-9-12-6-14-17-20-29-20s-23 6-29 20c-4 2-7 6-9 12Z" fill="#1E1A18"/>'],
    hair_front=['<path d="M45 60c-2-27 14-43 35-43s37 16 35 43c-7-9-19-14-35-14s-28 5-35 14Z" fill="#1E1A18"/>',
                '<g fill="#3A302B"><circle cx="58" cy="30" r="2"/><circle cx="70" cy="24" r="2"/><circle cx="84" cy="23" r="2"/><circle cx="97" cy="27" r="2"/><circle cx="106" cy="35" r="2"/><circle cx="52" cy="40" r="2"/><circle cx="64" cy="34" r="1.8"/><circle cx="90" cy="32" r="1.8"/></g>'],
    brow="#1E1A18")
# Locs (boy)
NEW["male-locs"] = base("#DFE8E3", "#6F8FA8", "#C3D2DE",
    hair_back=['<g fill="#2B2420"><rect x="34" y="44" width="10" height="54" rx="5"/><rect x="116" y="44" width="10" height="54" rx="5"/><rect x="40" y="52" width="9" height="50" rx="4.5"/><rect x="111" y="52" width="9" height="50" rx="4.5"/></g>',
               '<path d="M40 60c-4-28 14-44 40-44s44 16 40 44c-6-10-14-16-22-18H62c-8 2-16 8-22 18Z" fill="#2B2420"/>'],
    hair_front=['<path d="M45 60c-2-27 14-43 35-43s37 16 35 43c-6-6-12-10-18-11l-17 6-17-6c-6 1-12 5-18 11Z" fill="#2B2420"/>',
                '<path d="M60 22v14M72 18v14M88 18v14M100 22v14" stroke="#4A3A32" stroke-width="2" stroke-linecap="round"/>'],
    brow="#2B2420")
# Big afro (girl)
NEW["female-afro"] = base("#F3EBD3", "#8C6A8E", "#CDB8CE",
    hair_back=['<circle cx="80" cy="58" r="50" fill="#231E1B"/>',
               '<g fill="#3A302B"><circle cx="44" cy="36" r="2"/><circle cx="58" cy="20" r="2"/><circle cx="80" cy="14" r="2"/><circle cx="102" cy="20" r="2"/><circle cx="116" cy="36" r="2"/><circle cx="124" cy="58" r="2"/><circle cx="36" cy="58" r="2"/></g>'],
    hair_front=['<path d="M45 60c-2-27 14-43 35-43s37 16 35 43c-7-9-19-14-35-14s-28 5-35 14Z" fill="#231E1B"/>'],
    brow="#231E1B")
# Box braids (girl)
NEW["female-braids"] = base("#E1E7EE", "#4E6A5C", "#A9BFB2",
    hair_back=['<g fill="#1E1A18"><rect x="36" y="50" width="11" height="70" rx="5.5"/><rect x="113" y="50" width="11" height="70" rx="5.5"/><rect x="42" y="56" width="10" height="66" rx="5"/><rect x="108" y="56" width="10" height="66" rx="5"/></g>',
               '<path d="M40 62c-4-30 14-46 40-46s44 16 40 46c-6-12-16-20-40-20s-34 8-40 20Z" fill="#1E1A18"/>'],
    hair_front=['<path d="M45 60c-2-27 14-43 35-43s37 16 35 43c-7-9-19-14-35-14s-28 5-35 14Z" fill="#1E1A18"/>',
                '<path d="M80 22v14M66 24l4 12M94 24l-4 12" stroke="#3A302B" stroke-width="2" stroke-linecap="round"/>',
                '<g stroke="#3A302B" stroke-width="1.6" stroke-linecap="round"><path d="M37 70h9M37 82h9M37 94h9M37 106h9M114 70h9M114 82h9M114 94h9M114 106h9"/></g>',
                '<g fill="#D2A852"><rect x="36" y="114" width="11" height="4" rx="2"/><rect x="113" y="114" width="11" height="4" rx="2"/></g>'],
    brow="#1E1A18")
# Hijab (girl)
NEW["female-hijab"] = base("#E9E1EA", "#718C7B", "#B8CCBF",
    hair_back=['<path d="M30 160v-12c0-14 6-26 14-34-8-12-12-26-10-42 2-32 22-52 46-52s44 20 46 52c2 16-2 30-10 42 8 8 14 20 14 34v12Z" fill="#6F8FA8"/>'],
    hair_front=['<path d="M44 62c-2-28 14-45 36-45s38 17 36 45c-7-10-19-15-36-15s-29 5-36 15Z" fill="#6F8FA8"/>',
                '<path d="M50 55c8-6 18-8 30-8s22 2 30 8" stroke="#5B7A93" stroke-width="2.5" stroke-linecap="round"/>'],
    brow="#3A2A20", ears=False, neck=False)
# Locs, shoulder length (neutral)
NEW["neutral-locs"] = base("#F0E2D8", "#D2A852", "#F3E3B0",
    hair_back=['<g fill="#3A2A20"><rect x="35" y="46" width="10" height="46" rx="5"/><rect x="115" y="46" width="10" height="46" rx="5"/><rect x="42" y="50" width="9" height="40" rx="4.5"/><rect x="109" y="50" width="9" height="40" rx="4.5"/></g>',
               '<path d="M40 60c-4-28 14-44 40-44s44 16 40 44c-8-12-20-18-40-18s-32 6-40 18Z" fill="#3A2A20"/>'],
    hair_front=['<path d="M45 60c-2-27 14-43 35-43s37 16 35 43l-9-8-8 5-8-6-8 6-8-6-8 6-8-5Z" fill="#3A2A20"/>',
                '<g fill="#C97C63"><circle cx="40" cy="92" r="3"/><circle cx="120" cy="92" r="3"/></g>'],
    brow="#3A2A20")
# Coily puffs (neutral)
NEW["neutral-puffs"] = base("#DFE8E3", "#8C6A8E", "#CDB8CE",
    hair_back=['<circle cx="44" cy="34" r="17" fill="#2B2420"/><circle cx="116" cy="34" r="17" fill="#2B2420"/>',
               '<path d="M44 66c-4-28 12-44 36-44s40 16 36 44c-4-10-12-16-20-18H64c-8 2-16 8-20 18Z" fill="#2B2420"/>'],
    hair_front=['<path d="M45 60c-2-27 14-43 35-43s37 16 35 43c-7-9-19-14-35-14s-28 5-35 14Z" fill="#2B2420"/>',
                '<g fill="#C97C63"><rect x="52" y="40" width="8" height="5" rx="2.5"/><rect x="100" y="40" width="8" height="5" rx="2.5"/></g>'],
    brow="#2B2420")

def recolor(svg_text, tone):
    skin, shadow, lip = TONES[tone]
    s = svg_text
    s = re.sub(r'(<path d="M68 96h24v21a12 12 0 0 1-24 0Z" fill=")#[0-9A-Fa-f]{6}', r'\g<1>' + shadow, s)
    s = re.sub(r'(<circle cx="(?:46|114)" cy="74" r="7" fill=")#[0-9A-Fa-f]{6}', r'\g<1>' + skin, s)
    s = re.sub(r'(<path d="M47 55a33 33 0 0 1 66 0v27a33 33 0 0 1-66 0Z" fill=")#[0-9A-Fa-f]{6}', r'\g<1>' + skin, s)
    s = re.sub(r'(<g fill=")#[0-9A-Fa-f]{6}("><circle cx="58" cy="86")', r'\g<1>' + shadow + r'\2', s)
    s = re.sub(r'(<path d="M73 96q7 6 14 0" stroke=")#[0-9A-Fa-f]{6}', r'\g<1>' + lip, s)
    return s

def template(text):
    return text.replace("{skin}", "#000001").replace("{shadow}", "#000002").replace("{lip}", "#000003")

bases = {}
for f in sorted(os.listdir(SRC)):
    if re.fullmatch(r'(male|female|neutral)-[1-5]\.svg', f):
        bases[f[:-4]] = open(os.path.join(SRC, f), encoding='utf8').read().replace('\r\n', '\n')
for name, text in NEW.items():
    bases[name] = template(text)

os.makedirs(OUT, exist_ok=True)
count = 0
for name, text in bases.items():
    for tone in TONES:
        out = recolor(text, tone)
        assert "#00000" not in out, name
        open(os.path.join(OUT, f"{name}-{tone}.svg"), "w", encoding="utf8", newline="\n").write(out)
        count += 1
print(count, "files;", len(bases), "styles")
