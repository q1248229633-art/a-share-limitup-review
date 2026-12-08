# -*- coding: utf-8 -*-
"""把复盘数据汇总为前端 data.js。用法: python build_web_data.py --date 2026-12-08 --data-dir <zt_report目录> --report <报告.md> --config <config.json>"""
import argparse, json, os, re, collections

ap = argparse.ArgumentParser()
ap.add_argument('--date', required=True)
ap.add_argument('--data-dir', required=True)
ap.add_argument('--report', required=True)
ap.add_argument('--config', required=True)
ap.add_argument('--output', default='')
ap.add_argument('--mode', choices=['single', 'registry'], default='single',
                help='single=单日独立文件；registry=写入全局快照仓库（多日回溯用）')
args = ap.parse_args()

P = args.data_dir.rstrip('/\\') + '/'
DC = args.date.replace('-', '')
cfg = json.load(open(args.config, encoding='utf-8-sig'))
report = open(args.report, encoding='utf-8').read()

def load(fn, default=None):
    try: return json.load(open(P + fn, encoding='utf-8-sig'))
    except Exception: return default if default is not None else {}

def load_dated(prefix, suffix, default=None):
    for d in (DC, DC[4:]):
        fn = prefix + d + suffix + '.json'
        if os.path.exists(P + fn): return load(fn)
    return default if default is not None else {}

pool = load_dated('pipeline_pool_', '', [])
if not pool:
    pool = load('pipeline_pool.json', [])
funds = load_dated('pipeline_funds_', '', {})
seals = load_dated('pipeline_seal_', '', {})
lhb = load_dated('t', '_lhb', [])
buyl = load_dated('t', '_seats_buy', [])
selll = load_dated('t', '_seats_sell', [])
annsum = load('pipeline_ann_summary.json', {})
meta = load('pipeline_meta.json', {})
tech_calc = load_dated('tech_calc_', '', {})
zt08 = load_dated('zt_', '', {}).get('pool', [])
nd = load_dated('next_day_', '', [])
deep_list = load('deep_tech_list.json', [])
D = cfg.get('fund_dates', [])

info = {x['code']: x for x in pool}
name = {x['code']: x['name'] for x in pool}
zdp = {x['c']: x.get('zdp') for x in zt08}
DEEP = {x['code'] for x in deep_list}

def funds_of(c):
    ff = funds.get(c, {}).get('fflow', [])
    out = []
    for d in D:
        v = None
        for line in ff:
            p = line.split(',')
            if p[0] == d: v = float(p[1])
        out.append(v)
    return out

def shape(m):
    if any(x is None for x in m): return '数据未核实'
    if all(x > 0 for x in m): return '连续吸筹'
    if m[1] < -1e8 and m[2] > 2e8: return '洗盘反包'
    if m[0] <= 0 and m[1] <= 0 and m[2] > 0: return '事件脉冲'
    if m[2] < 0: return '板弱资金'
    return '其他/单日流入'

def quality(c):
    s = seals.get(c, {})
    if not s.get('minutes'): return '缺分钟'
    if s['first_seal_min'] <= 2 and s['open_minutes'] == 0: return '一字/早封未开'
    r = s['seal_ratio_pct']
    return '优' if r >= 95 else ('中' if r >= 80 else '差')

def ann_of(c):
    key = annsum.get(c, {}).get('key', [])
    if key: return {'title': key[0]['title'][:24], 'url': key[0]['url'], 'date': key[0]['date']}
    return None

def conf_of(c, lbc):
    key = annsum.get(c, {}).get('key', [])
    bad = any(any(k in x['title'] for k in ['异常波动', '风险提示', '澄清']) for x in key)
    return 'C' if (c in meta.get('no_ann', []) or bad or lbc >= 2) else 'B'

theme_map = cfg.get('theme_map', {})
theme_desc = {r[0]: (r[3], r[5]) for r in cfg.get('theme_rows', []) if len(r) >= 6}
def theme_of(c):
    for k, nms in theme_map.items():
        if name[c] in nms: return k
    return info[c].get('hybk') or '其他'

def theme_desc_of(c, tname):
    normalized = tname.replace(' / ', '/').replace(' ', '')
    for k, v in theme_desc.items():
        if k.replace(' / ', '/').replace(' ', '') == normalized:
            return v
    return ('来源：iFinD（无公网链接）', '无板块合力，题材联想')

rows = []
for c in {x['code'] for x in pool}:
    i = info[c]; m = funds_of(c); se = seals.get(c, {})
    cum = sum(v for v in m if v is not None) if all(v is not None for v in m) else None
    kt = tech_calc.get(c, {})
    ft = str(i.get('fbt') or '').zfill(6)
    tname = theme_of(c)
    drive, risk = theme_desc_of(c, tname)
    rows.append({
        'code': c, 'name': i['name'], 'board': i.get('lbc') or 1,
        'theme': tname, 'drive': drive, 'risk': risk, 'px': round((i.get('p') or 0)/1000, 2),
        'zdp': round(zdp[c], 2) if c in zdp and zdp[c] is not None else None,
        'hs': round(i.get('hs') or 0, 2), 'sealAmt': round((i.get('fund') or 0)/1e4),
        'floatCap': round((i.get('ltsz') or 0)/1e8, 2),
        'f3': [round(v/1e8, 2) if v is not None else None for v in m],
        'cum': round(cum/1e8, 2) if cum is not None else None,
        'chg5': kt.get('chg5'),
        'shape': shape(m),
        'first': (ft[:2] + ':' + ft[2:4]) if i.get('fbt') else '—',
        'openMin': se.get('open_minutes', '—'), 'zbc': i.get('zbc') or 0,
        'sealed': bool(se.get('sealed_at_close')), 'quality': quality(c),
        'ann': ann_of(c), 'conf': conf_of(c, i.get('lbc') or 1),
        'deep': c in DEEP,
    })
rows.sort(key=lambda r: (-r['board'], -(r['cum'] if r['cum'] is not None else -1e18)))

# 龙虎榜
lhbn = collections.defaultdict(lambda: {'buy': 0, 'sell': 0, 'net': 0})
for r in lhb:
    if r.get('SECURITY_CODE') in info: lhbn[r['SECURITY_CODE']]['net'] += (r.get('BILLBOARD_NET_AMT') or 0)
for r in buyl:
    if r.get('SECURITY_CODE') in info: lhbn[r['SECURITY_CODE']]['buy'] += (r.get('BUY') or 0)
for r in selll:
    if r.get('SECURITY_CODE') in info: lhbn[r['SECURITY_CODE']]['sell'] += (r.get('SELL') or 0)
seat_b = collections.defaultdict(list); seat_s = collections.defaultdict(list)
for r in buyl:
    if r.get('SECURITY_CODE') in info: seat_b[r['SECURITY_CODE']].append(r.get('OPERATEDEPT_NAME', ''))
for r in selll:
    if r.get('SECURITY_CODE') in info: seat_s[r['SECURITY_CODE']].append(r.get('OPERATEDEPT_NAME', ''))
def stype(nm):
    if '机构专用' in nm: return '机构'
    if '股通' in nm: return '陆股通'
    if any(k in nm for k in ['开源证券西安', '国泰海通', '华鑫证券', '国盛证券', '中泰证券', '东方财富', '银河证券', '中信证券']): return '游资'
    return '其他'
def struct(lst):
    c = collections.Counter(stype(x) for x in lst)
    return '、'.join(k + '×' + str(v) for k, v in c.most_common())
lhb_rows = []
for c in sorted(lhbn, key=lambda x: -lhbn[x]['net']):
    v = lhbn[c]
    inst_sell = any('机构专用' in nm or '股通' in nm for nm in seat_s[c])
    note = '机构派发、游资接力' if inst_sell else ('封单≠增量资金' if (info[c].get('fund') or 0) > 5e7 and abs(v['net']) < (info[c].get('fund') or 0)*0.3 else '—')
    lhb_rows.append({'code': c, 'name': name[c], 'buy': round(v['buy']/1e4), 'sell': round(v['sell']/1e4),
                     'net': round(v['net']/1e4), 'buyStruct': struct(seat_b[c]), 'sellStruct': struct(seat_s[c]),
                     'note': note + '；封成' + quality(c)})

# 上一交易日复核
ndmap = {r['证券代码'][:6]: r for r in nd}
prev_rows = []
for c, r in ndmap.items():
    try: chg = float(r['涨跌幅'])
    except Exception: continue
    state = '连板' if chg >= 9.8 else ('跌超5%' if chg <= -5 else '断板')
    prev_rows.append({'code': c, 'name': r.get('证券简称', name.get(c, c)), 'chg': round(chg, 2), 'state': state})

# §6 技术小节
s6 = report.split('# 6. 技术形态深度')[-1].split('# 7. 优选三只')[0]
tech_rows = []
for part in re.split(r'(?=^#### )', s6, flags=re.M)[1:]:
    lines = part.split('\n')
    head = re.match(r'#### (.+?)（(\d{6})）· (\d+) 板', lines[0])
    if not head: continue
    sections = []
    cur = None
    for line in lines[1:]:
        if line.startswith('| 代码 | 板型 |'): break
        m = re.match(r'^\d+\. \*\*(.+?)\*\*', line)
        if m:
            cur = {'title': m.group(1), 'text': line.split('**', 2)[-1].strip()}
            sections.append(cur)
        elif line.startswith('   ') and cur:
            cur['text'] += '\n' + line.strip()
    tech_rows.append({'code': head.group(2), 'name': head.group(1), 'board': int(head.group(3)), 'sections': sections})

payload = {
    'meta': {'date': args.date, 'prevDate': cfg.get('prev_date', ''),
             'market': cfg.get('market', {}), 'links': cfg.get('links', {})},
    'themes': cfg.get('theme_rows', []),
    'pool': rows, 'lhb': lhb_rows, 'prev': prev_rows, 'tech': tech_rows,
    'picks': cfg.get('section7', {}).get('picks', []),
    'pickMeta': {'rules': cfg.get('section7', {}).get('rules', ''),
                 'intro': cfg.get('section7', {}).get('intro', ''),
                 'summary': cfg.get('section7', {}).get('summary', '')},
}
out = args.output or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data.js')
blob = json.dumps(payload, ensure_ascii=False, indent=2)
if args.mode == 'registry':
    # 多日快照：挂到全局仓库，网页按需加载并合并
    body = ('window.REVIEW_STORE = window.REVIEW_STORE || {};\n'
            'window.REVIEW_STORE[' + json.dumps(args.date) + '] = ' + blob + ';\n')
else:
    body = 'window.REVIEW_DATA = ' + blob + ';\n'
with open(out, 'w', encoding='utf-8') as f:
    f.write(body)
print('SAVED', out, 'pool=', len(rows), 'lhb=', len(lhb_rows), 'prev=', len(prev_rows), 'tech=', len(tech_rows))
