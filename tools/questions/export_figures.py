import json, sys, os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from blocks import EXAMS
# 問題ごとの切り抜き範囲 [ページ番号(0始まり), x0, y0, x1, y1]（200dpi のページ画像の座標）
c = json.load(open(f'{HERE}/data/crops.json'))
inv = {v: k for k, v in EXAMS.items()}
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'public', 'figures')
os.makedirs(OUT, exist_ok=True)
names = {}
tot = 0
for key, crops in c.items():
    if not crops: continue
    exam, no = key.rsplit('-', 1)
    code = inv[exam][4:]  # r08
    parts = [Image.open(f'{HERE}/work/pages/{inv[exam]}-{pg+1:02d}.png').convert('L').crop((x0, y0, x1, y1)) for pg, x0, y0, x1, y1 in crops]
    W = max(p.width for p in parts); H = sum(p.height for p in parts)
    im = Image.new('L', (W, H), 255); y = 0
    for p in parts: im.paste(p, (0, y)); y += p.height
    # 地色を白に寄せて軽くする
    im = im.point(lambda v: 255 if v > 215 else v)
    name = f'{code}-{int(no)}.webp'
    im.save(f'{OUT}/{name}', 'WEBP', quality=72, method=6)
    names[key] = dict(src=name, w=W, h=H)
    tot += os.path.getsize(f'{OUT}/{name}')
json.dump(names, open(f'{HERE}/data/figures.json', 'w'), ensure_ascii=False, indent=0)
print(len(names), tot // 1024, 'KB')
