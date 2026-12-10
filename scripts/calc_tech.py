#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""自算 MA / 阶段高低点 / 区间涨幅。用法: python calc_tech.py --date 20261208 --data-dir <dir>"""
import argparse, json, datetime, os

ap = argparse.ArgumentParser()
ap.add_argument('--date', required=True)
ap.add_argument('--data-dir', default='.')
args = ap.parse_args()

src = os.path.join(args.data_dir, 'kline_close_' + args.date + '.json')
dst = os.path.join(args.data_dir, 'tech_calc_' + args.date + '.json')
data = json.load(open(src, encoding='utf-8-sig'))
out = {}

for code, points in data.items():
    # iFinD 会在周末返回重复前值，必须剔除
    days = sorted(d for d in points if datetime.datetime.strptime(d, '%Y%m%d').weekday() < 5)
    v = [points[d] for d in days]
    n = len(v)
    ma = lambda p: round(sum(v[-p:]) / p, 2) if n >= p else None
    hi = lambda p: round(max(v[-p:]), 2) if n >= p else None
    lo = lambda p: round(min(v[-p:]), 2) if n >= p else None
    chg = lambda p: round((v[-1] / v[-1 - p] - 1) * 100, 2) if n > p else None
    out[code] = {
        'n': n,
        'ma5': ma(5), 'ma10': ma(10), 'ma20': ma(20), 'ma60': ma(60),
        'hi20': hi(20), 'lo20': lo(20), 'hi60': hi(60), 'lo60': lo(60),
        'chg3': chg(3), 'chg5': chg(5), 'chg10': chg(10), 'chg20': chg(20), 'chg60': chg(60),
        'last': v[-1] if v else None, 'prev': v[-2] if n >= 2 else None,
        'new20': bool(ma(20) and v[-1] >= hi(20)),
        'new60': bool(ma(60) and v[-1] >= hi(60)),
    }

with open(dst, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
print('SAVED', dst, 'codes=', len(out))
