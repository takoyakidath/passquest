import json, sys, importlib, os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, f'{HERE}/new_questions')
from fields import field
from fixfig import F
from fixtext import T, R
ROOT = os.path.dirname(os.path.dirname(HERE))
QJ = f'{ROOT}/questions.json'
qs = json.load(open(f'{HERE}/data/base.json'))
names = json.load(open(f'{HERE}/data/figures.json'))
off = json.load(open(f'{HERE}/data/official.json'))
ORDER = ['令和2年度', '令和3年度', '令和4年度', '令和5年度', '令和6年度', '令和7年度', '令和8年度', '令和元年度秋期']
used = set()
def fig(exam, no):
    n = names[f'{exam}-{no}']; used.add(n['src'])
    return {'src': n['src'], 'w': n['w'], 'h': n['h']}
def mk(exam, no, q, c, s=None, img=False, ans=None):
    o = {'exam': exam, 'no': no, 'field': field(exam, no), 'question': q}
    if s: o['supplement'] = s
    o['choices'] = c
    o['answer'] = ans if ans is not None else 'アイウエ'.index(off[exam][str(no)])
    o['has_figure'] = bool(img)
    if img: o['figure'] = fig(exam, no)
    return o
out = []
RENUM = {('令和元年度秋期', 19): 10}   # 番号の読み違い
DROP = {('令和元年度秋期', 10)}        # 実際は問100（新しく書き起こした方を使う）
for q in qs:
    key = (q['exam'], q['no'])
    if key in DROP: continue
    if key in RENUM:
        q = dict(q, no=RENUM[key]); q['answer'] = 'アイウエ'.index(off[q['exam']][str(q['no'])]); key = (q['exam'], q['no'])
    q = dict(q); q['field'] = field(*key); q['has_figure'] = False; q.pop('figure', None)
    if key in T:
        for old, new in T[key]['q']:
            assert old in q['question'], (key, old)
            q['question'] = q['question'].replace(old, new)
        if T[key]['c']: q['choices'] = T[key]['c']
    for where, old, new in R.get(key, []):
        if where == 'q':
            assert old in q['question'], (key, old); q['question'] = q['question'].replace(old, new)
        else:
            cs = list(q['choices']); assert old in cs[where], (key, old); cs[where] = cs[where].replace(old, new); q['choices'] = cs
    if key in F:
        x = F[key]
        q = mk(q['exam'], q['no'], x['q'], x['c'], s=x['s'] or q.get('supplement'), img=x['img'], ans=q['answer'])
    out.append(q)
for m in ['r08', 'r07', 'r06', 'r05', 'r04', 'r03', 'r02', 'r01']:
    M = importlib.import_module(m)
    for no, x in M.Q.items():
        img = x.get('img', False)
        s = x.get('s')
        if (M.EXAM, no) == ('令和3年度', 70): s = None
        out.append(mk(M.EXAM, no, x['q'], x['c'], s=s, img=img))
out.sort(key=lambda q: (ORDER.index(q['exam']), q['no']))
keys = [(q['exam'], q['no']) for q in out]
assert len(keys) == len(set(keys)) == 800, len(keys)
for q in out:
    assert q['answer'] == 'アイウエ'.index(off[q['exam']][str(q['no'])]), (q['exam'], q['no'])
    assert len(q['choices']) == 4
open(QJ, 'w').write(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
import digitfix
log = digitfix.run(QJ, apply=True, skip=set(T))
print('digitfix', log)
# 使わない画像を消す
for fn in os.listdir(f'{ROOT}/public/figures'):
    if fn not in used: os.remove(f'{ROOT}/public/figures/{fn}')
print('questions', len(out), 'figures', len(used), 'has_figure', sum(q['has_figure'] for q in out))
