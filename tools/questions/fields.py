B = {'令和8年度': (34, 54), '令和4年度': (35, 54)}
def field(exam, no):
    s, m = B.get(exam, (35, 55))
    return 'ストラテジ系' if no <= s else 'マネジメント系' if no <= m else 'テクノロジ系'
