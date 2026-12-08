# -*- coding: utf-8 -*-
"""按规则生成 DEEP_TECH 名单（§6 深度技术标的）。

规则：① 当日所有连板股；② 封成质量「差」或开板分钟最长前 5；
      ③ 每条主线龙头/中军（每主线 ≤2）；④ 用户点名代码（--extra）。
用法: python build_deep_list.py --date 20261208 --data-dir <目录> [--extra 600000,000001]
"""
import argparse, json, os, collections

ap = argparse.ArgumentParser()
ap.add_argument('--date', required=True)
ap.add_argument('--data-dir', required=True)
ap.add_argument('--config', default='')
ap.add_argument('--extra', default='')
ap.add_argument('--output', default='')
args = ap.parse_args()
P = args.data_dir.rstrip('/\\') + '/'
DC = args.date

def load(fn, default=None):
    try: return json.load(open(P + fn, encoding='utf-8-sig'))
    except Exception: return default if default is not None else {}

def load_dated(prefix, suffix, default=None):
    for d in (DC, DC[4:]):
        fn = prefix + d + suffix + '.json'
        if os.path.exists(P + fn): return load(fn)
    return default if default is not None else {}

pool = load_dated('pipeline_pool_', '', [])
if not pool: pool = load('pipeline_pool.json', [])
seals = load_dated('pipeline_seal_', '', {})
funds = load_dated('pipeline_funds_', '', {})
cfg = json.load(open(args.config, encoding='utf-8-sig')) if args.config else {}

info = {x['code']: x for x in pool}
name = {x['code']: x['name'] for x in pool}

def quality(c):
    s = seals.get(c, {})
    if not s.get('minutes'): return '缺分钟'
    if s.get('first_seal_min', 99) <= 2 and s.get('open_minutes', 0) == 0: return '一字/早封未开'
    r = s.get('seal_ratio_pct', 0)
    return '优' if r >= 95 else ('中' if r >= 80 else '差')

deep = set()
# ① 连板股
for c, i in info.items():
    if (i.get('lbc') or 1) >= 2: deep.add(c)
# ② 封成质量差 / 开板分钟最长前 5
worst = sorted([c for c in info if quality(c) == '差'],
               key=lambda c: -(seals.get(c, {}).get('open_minutes') or 0))[:5]
deep.update(worst)
# ③ 每条主线龙头/中军（每主线 ≤2）
theme_map = cfg.get('theme_map', {})
for t, nms in theme_map.items():
    members = [n for n in nms if n in name]
    for n in members[:2]:
        deep.add(next(c for c in info if name[c] == n))
# ④ 用户点名
for c in [x.strip() for x in args.extra.split(',') if x.strip()]:
    deep.add(c)

out = [{'code': c, 'name': name.get(c, c)} for c in sorted(deep) if c in name]
dest = args.output or (P + 'deep_tech_list.json')
json.dump(out, open(dest, 'w', encoding='utf-8'), ensure_ascii=False)
print('DEEP_TECH', len(out), '只 →', dest)
print('  连板', sum(1 for c in deep if (info.get(c, {}).get('lbc') or 1) >= 2),
      '| 封成差', len(worst), '| 主线代表', len(deep))
