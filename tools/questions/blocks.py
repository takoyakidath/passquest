import json, re, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
EXAMS = {'2026r08':'令和8年度','2025r07':'令和7年度','2024r06':'令和6年度','2023r05':'令和5年度','2022r04':'令和4年度','2021r03':'令和3年度','2020r02o':'令和2年度','2019r01a':'令和元年度秋期'}
HDR = re.compile(r'^.{0,2}?[問間]\s*(\d{1,3})(?!\d)\s*(.*)$')
def blocks(code):
    pages = json.load(open(f'{HERE}/data/ocr/{code}.json'))
    heads = []
    for pi, p in enumerate(pages):
        for l in p['lines']:
            m = HDR.match(l['t'])
            if m and l['x'] < 260 and 'までは' not in l['t'] and 'までは' not in l['t'][:20]:
                heads.append((pi, l['y'], int(m.group(1)), l))
    heads.sort(key=lambda h: (h[0], h[1]))
    # keep increasing sequence
    seq = []; expect = 1
    for h in heads:
        if h[2] not in (expect, expect+1, expect+2) and re.match(r'^.{0,2}?[問間]\s*' + str(expect), h[3]['t']):
            h = (h[0], h[1], expect, h[3])
        if expect <= h[2] <= expect + 2 and (not seq or (h[0], h[1]) > (seq[-1][0], seq[-1][1])):
            seq.append(h); expect = h[2] + 1
    res = {}
    for i, (pi, y, n, l) in enumerate(seq):
        end = seq[i+1] if i+1 < len(seq) else None
        segs = []
        cp, cy = pi, y - 8
        while True:
            H = pages[cp]['H']
            if end and end[0] == cp:
                segs.append((cp, cy, end[1] - 10)); break
            segs.append((cp, cy, H - 130))
            cp += 1; cy = 120
            if cp >= len(pages) or (end is None and cp > pi + 1): break
        lines = []
        for (sp, y0, y1) in segs:
            for ln in sorted(pages[sp]['lines'], key=lambda l: (l['y'], l['x'])):
                if y0 <= ln['y'] < y1:
                    lines.append(dict(ln, page=sp))
        if end is None:
            cut = next((i for i, ln in enumerate(lines) if '記述形式' in ln['t'] or '表計算ソフトの機能' in ln['t']), None)
            if cut is not None:
                c = lines[cut]; lines = lines[:cut]
                segs = [sg for sg in segs if sg[0] < c['page']] + [(c['page'], sg[1], c['y'] - 10) for sg in segs if sg[0] == c['page']]
                segs = [sg for sg in segs if sg[2] > sg[1] + 20]
        res[n] = dict(segs=segs, lines=lines, W=pages[pi]['W'])
    return res
if __name__ == '__main__':
    for c in EXAMS:
        b = blocks(c)
        print(c, len(b), [n for n in range(1,101) if n not in b], sum(len(v['segs'])>1 for v in b.values()))
