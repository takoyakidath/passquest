import json, re, sys, unicodedata, difflib
import os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, f'{HERE}/new_questions')
from blocks import blocks, EXAMS
from fixfig import F
import importlib
NEW = set()
for m in ['r08', 'r07', 'r06', 'r05', 'r04', 'r03', 'r02', 'r01']:
    M = importlib.import_module(m); NEW |= {(M.EXAM, n) for n in M.Q}
inv = {v: k for k, v in EXAMS.items()}
B = {c: blocks(c) for c in EXAMS}
DIG = set('0123456789')
def nz(s): return unicodedata.normalize('NFKC', s)
def fix(text, ref):
    sm = difflib.SequenceMatcher(None, text, ref, autojunk=False)
    out = []; changes = []
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        a, b = text[i1:i2], ref[j1:j2]
        if op == 'replace' and a and b and set(a) <= DIG and set(b) <= DIG and len(a) == len(b):
            # 前後が数字の文脈（同じ数の一部）であることを確かめる
            out.append(b); changes.append((a, b))
        else:
            out.append(a)
    return ''.join(out), changes
def run(QJ, apply=False, skip=frozenset()):
    qs = json.load(open(QJ))
    log = []
    for q in qs:
        key = (q['exam'], q['no'])
        if key in F or key in NEW or key in skip: continue
        b = B[inv[q['exam']]][q['no']]
        ref = nz(''.join(l['t'] for l in b['lines'] if 'までは' not in l['t']))
        ref = re.sub(r'\s+', '', ref)
        newq, ch = fix(q['question'], ref)
        cc = []
        for c in q['choices']:
            nc, ch2 = fix(c, ref); cc.append(nc); ch += ch2
        if ch:
            log.append((f"{q['exam']}-{q['no']}", ch))
            if apply: q['question'] = newq; q['choices'] = cc
    if apply: open(QJ, 'w').write(json.dumps(qs, ensure_ascii=False, indent=1) + '\n')
    return log
if __name__ == '__main__':
    log = run(os.path.join(os.path.dirname(os.path.dirname(HERE)), 'questions.json'), apply='--apply' in sys.argv)
    print(len(log))
    for k, ch in log: print(k, ch)
