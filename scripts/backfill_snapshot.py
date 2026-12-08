# -*- coding: utf-8 -*-
"""把旧版（东财原始格式）的历史复盘数据适配为 pipeline 格式，用于回补历史快照。

用法: python backfill_snapshot.py --date 2026-12-07 --data-dir <目录>
"""
import argparse, json, os, collections

ap = argparse.ArgumentParser()
ap.add_argument('--date', required=True)
ap.add_argument('--next-date', default='', help='次日交易日，用于回填次日复核')
ap.add_argument('--data-dir', required=True)
args = ap.parse_args()
P = args.data_dir.rstrip('/\\') + '/'
DC = args.date.replace('-', '')

def load(fn, default=None):
    try: return json.load(open(P + fn, encoding='utf-8-sig'))
    except Exception: return default if default is not None else {}

# 涨停池：旧版 zt_<date>.json 根节点下 data.pool
zt = load('zt_' + DC + '.json', {})
pool_old = (zt.get('data') or {}).get('pool') or zt.get('pool') or []
# 东财同代码可能重复（不同市场标记），按 fund 取大者去重
best = {}
for x in pool_old:
    c = x['c']
    if c not in best or (x.get('fund') or 0) > (best[c].get('fund') or 0):
        best[c] = x

fund_matrix = load('fund_matrix.json', {})
seal = load('seal_structure.json', {})
fundflow = load('fundflow_3days.json', {})
lhb3 = load('lhb_3days.json', {})
seats3 = load('seats_3days.json', {})

pool, funds, seals = [], {}, {}
for c, x in best.items():
    lbc = x.get('lbc') or 1
    pool.append({
        'code': c, 'name': x['n'], 'secid': ('1.' if c.startswith('6') else '0.') + c,
        'in_ifind': True, 'in_em': True, 'lbc': lbc,
        'fund': x.get('fund') or 0, 'amount': x.get('amount') or 0,
        'hs': x.get('hs') or 0, 'hybk': x.get('hybk') or '其他',
        'fbt': x.get('fbt') or 0, 'lbt': x.get('lbt') or 0, 'zbc': x.get('zbc') or 0,
        'p': x.get('p') or 0, 'ltsz': x.get('ltsz') or 0,
    })
    fm = fund_matrix.get(c, {})
    if fm:
        funds[c] = {'name': x['n'], 'fflow': [], 'kline': []}
        for d, v in sorted(fm.get('d3', {}).items()):
            funds[c]['fflow'].append('%s,%r,0,0,0,0,0,0,0,0,0' % (d, v.get('main', 0)))
    if c in seal:
        s = seal[c]
        seals[c] = {'name': s.get('name', x['n']), 'minutes': s.get('minutes'),
                    'first_seal_min': s.get('first_seal_min'), 'sealed_minutes': s.get('sealed_minutes'),
                    'open_minutes': s.get('open_minutes'), 'seal_ratio_pct': s.get('seal_ratio_pct'),
                    'sealed_at_close': s.get('sealed_at_close'), 'sealed_turnover': s.get('sealed_turnover')}

json.dump(pool, open(P + 'pipeline_pool_' + DC + '.json', 'w', encoding='utf-8'), ensure_ascii=False)
json.dump(funds, open(P + 'pipeline_funds_' + DC + '.json', 'w', encoding='utf-8'), ensure_ascii=False)
json.dump(seals, open(P + 'pipeline_seal_' + DC + '.json', 'w', encoding='utf-8'), ensure_ascii=False)

# 龙虎榜：lhb_3days.json 按 TRADE_DATE 分组；seats_3days.json 按 日期_BUY / 日期_SELL
lhb_day = lhb3.get(args.date, [])
json.dump(lhb_day, open(P + 't' + DC + '_lhb.json', 'w', encoding='utf-8'), ensure_ascii=False)
json.dump(seats3.get(args.date + '_BUY', []), open(P + 't' + DC + '_seats_buy.json', 'w', encoding='utf-8'), ensure_ascii=False)
json.dump(seats3.get(args.date + '_SELL', []), open(P + 't' + DC + '_seats_sell.json', 'w', encoding='utf-8'), ensure_ascii=False)

# 次日复核：命名约定 next_day_<T>.json = 「T-1 日涨停池在 T 日的收盘表现」
# 因此本日(T)报告的 §5 数据应存为 next_day_<T>.json，来源是次日那天的收盘快照
next_date = args.next_date
nd_file = None
for cand in ('next_day_' + next_date.replace('-', '') + '.json',
             'next_day_' + next_date.replace('-', '')[4:] + '.json'):
    if os.path.exists(P + cand):
        nd_file = cand; break
if nd_file:
    nd = load(nd_file, [])
    codes = {x['code'] for x in pool}
    hit = [r for r in nd if r.get('证券代码', '')[:6] in codes]
    out = []
    for r in hit:
        try: chg = float(r['涨跌幅'])
        except Exception: continue
        out.append({'证券代码': r['证券代码'], '证券简称': r.get('证券简称', ''),
                    'time': r.get('time', ''), '最新价': r.get('最新价', ''),
                    '涨跌幅': chg, '成交额': r.get('成交额', ''), '换手率': r.get('换手率', '')})
    json.dump(out, open(P + 'next_day_' + DC + '.json', 'w', encoding='utf-8'), ensure_ascii=False)
    print('  次日复核', len(out), '只')
else:
    print('  次日复核数据缺失（无 next_day_%s）' % next_date)

print('回补适配', args.date, '→ pool', len(pool), 'funds', len(funds), 'seals', len(seals), 'lhb', len(lhb_day))
