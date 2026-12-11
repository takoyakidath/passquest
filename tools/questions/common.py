def ab(*rows, keys='ab'):
    return ['　'.join(f'{k}：{v}' for k, v in zip(keys, r)) for r in rows]
