# Liệt kê mọi SpriteRenderer trong 1 scene Unity của ripper kèm file PNG thật trong Texture2D.
# Dùng: python -I ripper-sprites.py "<ripper>/Assets/_GAME/Levels/.../LevelNNN.unity" > srs.txt
# Mỗi dòng: (đường dẫn GameObject, file sprite .asset, file PNG trong Texture2D, localPosition, localScale)
# Chạy ~1-2 phút vì phải đọc hết .meta trong Sprite/ và Texture2D/.
import glob
import os
import re
import sys

if len(sys.argv) < 2:
    sys.exit('Thiếu đường dẫn file .unity')
scene = sys.argv[1]
assets = scene.replace('\\', '/')
assets = assets[:assets.index('/Assets/') + len('/Assets')]

txt = open(scene, encoding='utf8', errors='ignore').read()
docs = re.split(r'\n--- !u!(\d+) &(-?\d+)[^\n]*\n', txt)
objs = {docs[i + 1]: (docs[i], docs[i + 2]) for i in range(1, len(docs) - 1, 3)}

go, tr, srs = {}, {}, []
for fid, (t, b) in objs.items():
    if t == '1':
        m = re.search(r'm_Name: (.*)', b)
        go[fid] = m.group(1).strip() if m else '?'
    elif t == '212':
        g = re.search(r'm_GameObject: \{fileID: (-?\d+)', b).group(1)
        s = re.search(r'm_Sprite: \{fileID: (-?\d+), guid: (\w+)', b)
        srs.append((g, s.group(2) if s else None))
    elif t == '4':
        g = re.search(r'm_GameObject: \{fileID: (-?\d+)', b).group(1)
        p = re.search(r'm_LocalPosition: \{x: ([-\d.e]+), y: ([-\d.e]+)', b)
        sc = re.search(r'm_LocalScale: \{x: ([-\d.e]+), y: ([-\d.e]+)', b)
        fa = re.search(r'm_Father: \{fileID: (-?\d+)', b)
        tr[g] = (p.groups() if p else None, sc.groups() if sc else None, fa.group(1) if fa else '0', fid)

gmap = {}
for d in ['Sprite', 'Texture2D']:
    for m in glob.glob(assets + '/' + d + '/*.meta'):
        try:
            g = re.search(r'guid: (\w+)', open(m, encoding='utf8', errors='ignore').read()).group(1)
            gmap[g] = m[:-5]
        except Exception:
            pass

trfid = {v[3]: k for k, v in tr.items()}


def path_of(g):
    names, cur, n = [], g, 0
    while cur and n < 14:
        names.append(go.get(cur, '?'))
        t = tr.get(cur)
        if not t or t[2] == '0':
            break
        cur = trfid.get(t[2])
        n += 1
    return '/'.join(reversed(names))


out = []
for g, guid in srs:
    f = gmap.get(guid, '?')
    tex = None
    if f.endswith('.asset'):
        mm = re.search(r'texture: \{fileID: \d+, guid: (\w+)', open(f, encoding='utf8', errors='ignore').read())
        if mm:
            tex = gmap.get(mm.group(1))
    t = tr.get(g, (None, None))
    out.append((path_of(g), os.path.basename(f), os.path.basename(tex) if tex else '', t[0], t[1]))
for o in sorted(out):
    print(o)
