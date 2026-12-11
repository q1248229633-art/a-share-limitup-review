# -*- coding: utf-8 -*-
"""v2.1 七段交付：A股涨停复盘。
用法: python build_report.py --date 2026-12-08 --data-dir <dir> --config <config.json> --output <out.md>"""
import json, os, collections, argparse

ap = argparse.ArgumentParser()
ap.add_argument('--date', required=True)
ap.add_argument('--data-dir', required=True)
ap.add_argument('--config', required=True)
ap.add_argument('--output', default='')
args = ap.parse_args()
P = args.data_dir.rstrip('/\\') + '/'
DATE = args.date
DC = DATE.replace('-', '')
cfg = json.load(open(args.config, encoding='utf-8-sig'))
PREV = cfg.get('prev_date', '')

def load(f, default=None):
    try:
        return json.load(open(P + f, encoding='utf-8-sig'))
    except Exception:
        return default if default is not None else {}

def load_dated(prefix, suffix, default=None):
    """兼容 8 位与 4 位日期命名（如 pipeline_funds_20261208.json / pipeline_funds_1208.json）"""
    for d in (DC, DC[4:]):
        fn = prefix + d + suffix + '.json'
        if os.path.exists(P + fn):
            return load(fn)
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
tech = load_dated('tech_', '', {})
tc = load_dated('tech_calc_', '', {})
deep_list = load_dated('deep_tech_', '', [])
if not deep_list:
    deep_list = load('deep_tech_list.json', [])
nd = load_dated('next_day_', '', [])
# §5 复核标的 = 上一交易日涨停池；当日快照存的是「本日池在次日」的表现，
# 故本报告的复核数据取自「上一交易日日期」命名的文件
if not nd and PREV:
    nd = load('next_day_' + PREV.replace('-', '') + '.json', []) or load('next_day_' + PREV.replace('-', '')[4:] + '.json', [])
_zt08_raw = load_dated('zt_', '', {})
zt08 = (_zt08_raw.get('data', {}).get('pool') or _zt08_raw.get('pool') or [])
zt07 = {}
_prev = PREV.replace('-', '') if PREV else '20261207'
for _d in (_prev, _prev[4:]):
    if _d and os.path.exists(P + 'zt_' + _d + '.json'):
        _z = load('zt_' + _d + '.json', {})
        zt07 = (_z.get('data', {}).get('pool') or _z.get('pool') or [])
        break

b07 = {}
# §5 复核标的优先使用上一交易日 iFinD 主口径池（与全文家数口径一致），
# 东财涨停池缺 ST 等标的，只作为兜底。
_prev_pool_fn = 'pipeline_pool_' + (_prev if _prev else '') + '.json'
if _prev and os.path.exists(P + _prev_pool_fn):
    for x in load(_prev_pool_fn, []):
        c0 = x.get('code', '')
        if len(c0) == 6:
            b07[c0] = {'c': c0, 'n': x.get('name', c0), 'lbc': x.get('lbc') or '未核实'}
if not b07:
    for x in zt07:
        if x['c'] not in b07 or x['fund'] > b07[x['c']]['fund']:
            b07[x['c']] = x
# 上一交易日涨停池文件缺失时（如历史回补），直接用复核数据本身作为池
if not b07 and nd:
    for r in nd:
        c = str(r.get('证券代码', ''))[:6]
        if len(c) == 6:
            b07[c] = {'c': c, 'n': r.get('证券简称', c), 'lbc': '未核实'}
codes = {x['code'] for x in pool}
info = {x['code']: x for x in pool}
name = {x['code']: x['name'] for x in pool}
zdp = {x['c']: x.get('zdp') for x in zt08}
D = cfg.get('fund_dates') or ['2026-12-04', '2026-12-07', '2026-12-08']
CLS = cfg.get('links', {}).get('cls', '')
STCN = cfg.get('links', {}).get('stcn', '')
CLS_L = ('[财联社复盘｜' + DATE + '](' + CLS + ')') if CLS else '来源：财联社（无公网链接）'
STCN_L = ('[证券时报·资金监测｜' + DATE + '](' + STCN + ')') if STCN else '来源：证券时报（无公网链接）'

def funds_of(c):
    ff = funds.get(c, {}).get('fflow', [])
    m = []
    for d in D:
        v = None
        for line in ff:
            p = line.split(',')
            if p[0] == d:
                v = float(p[1])
        m.append(v)
    return m

def shape(m):
    if any(x is None for x in m): return '数据未核实'
    if all(x > 0 for x in m): return '连续吸筹'
    if m[1] < -1e8 and m[2] > 2e8: return '洗盘反包'
    if m[0] < -1e7 and m[1] > 1e8 and m[2] > 1e8: return '洗盘反包'
    if m[0] <= 0 and m[1] <= 0 and m[2] > 0: return '事件脉冲'
    if m[2] < 0: return '板弱资金'
    return '其他/单日流入'

def quality(c):
    s = seals.get(c, {})
    if not s.get('minutes'): return '缺分钟，仅炸板/收盘封单近似'
    if s['first_seal_min'] <= 2 and s['open_minutes'] == 0: return '一字/早封未开'
    r = s['seal_ratio_pct']
    if r >= 95: return '优'
    if r >= 80: return '中'
    return '差'

def grade(c):
    """内部强弱分级：分钟序列不可得时，用东财首封/炸板次数近似，仅用于 §6/§7 逻辑。"""
    s = seals.get(c, {}); i = info.get(c, {})
    if s.get('minutes'):
        q = quality(c)
        return '优' if q in ('优', '一字/早封未开') else ('差' if q == '差' else '中')
    z = i.get('zbc') or 0; f = str(i.get('fbt') or '').zfill(6)
    if z == 0 and f <= '100000': return '优'
    if z >= 5 or f >= '140000': return '差'
    return '中'

def ann_of(c):
    key = annsum.get(c, {}).get('key', [])
    if key:
        a = key[0]
        return '[' + a['title'][:18] + '｜' + a['date'] + '](' + a['url'] + ')'
    return '无'

def _build_themes():
    out = []
    rows = cfg.get('theme_rows', [])
    for k, nms in cfg.get('theme_map', {}).items():
        row = next((r for r in rows if r[0].replace(' ', '') == k.replace(' ', '')), None)
        drive = row[3] if row and len(row) > 3 else '来源：iFinD（无公网链接）'
        risk = row[5] if row and len(row) > 5 else '无板块合力，题材联想'
        out.append((k, nms, drive, risk))
    return out

THEMES = _build_themes()
_OLD_THEMES = [
    ('机器人/物理AI', ['华辰装备','祥明智能','兆丰股份','海天瑞声','北特科技','创益通','襄阳轴承','景业智能','上海艾录','爱乐达','金帝股份','龙溪股份','威星智能','宁波东力','华翔股份','恒而达','夏厦精密','新坐标','天元智能','长虹美菱'], 'DeepSeek具身智能岗位+人形机器人量产预期（'+CLS_L+'）', '板块套牢盘压制，多数无个股公告'),
    ('国产算力/芯片', ['瑞芯微','奥普光电','航天电子','航天发展','联芸科技','华微电子','士兰微','欧菲光','东方中科','博通集成','国光电器','常山北明','拓维信息'], 'DeepSeek开源昇腾推理代码、MiniMax M4适配950DT（'+CLS_L+'）', '中位股批量补跌，龙头与中军分化'),
    ('贵金属/资源', ['中国铀业','招金黄金','四川黄金','深中华A','西部材料','深圳新星','鑫科材料','天顺风能','金辰股份','兰石重装','黑牡丹','胜通能源'], '央行连续25个月增持黄金、金价反弹（'+CLS_L+'）', '跟随金价修复，非业绩驱动'),
    ('水产/前期反核', ['好当家','獐子岛','百洋股份','东方海洋','红太阳','黑芝麻','北纬科技','克来机电'], '前期人气股超跌反核与高低切（'+CLS_L+'）', '无产业催化，纯情绪'),
    ('大消费/零售', ['会稽山','西安饮食','中央商场','上海九百','哈药股份','北大医药','合肥城建'], '前日消费抱团余温，白酒/银行/家电领跌（'+CLS_L+'）', '白酒/云计算资金净流出超10亿'),
    ('量子/网安', ['电科网安','华立股份','长虹美菱','捷荣技术'], 'IBM启动PQC迁移系列活动（'+CLS_L+'）', '缺大市值容量票，持续性受人气股影响'),
]

def theme_of(c):
    for tname, nms, drive, risk in THEMES:
        if name[c] in nms: return tname, drive, risk
    return info[c].get('hybk') or '其他', '第三方题材标注，无明确可点击催化（来源：iFinD/东财公开接口，无公网链接）', '无板块合力，题材联想'

def conf_of(c, lbc):
    key = annsum.get(c, {}).get('key', [])
    bad = any(any(k in x['title'] for k in ['异常波动','风险提示','澄清']) for x in key)
    if c in meta.get('no_ann', []) or bad or lbc >= 2: return 'C'
    return 'B'

DEEP = {x['code'] for x in deep_list}
rows = []
for c in codes:
    m = funds_of(c)
    cum = sum(x for x in m if x is not None) if all(x is not None for x in m) else None
    rows.append({'c': c, 'm': m, 'cum': cum, 'lbc': info[c].get('lbc') or 0,
                 'fund': info[c].get('fund') or 0, 'px': (info[c].get('p') or 0)/1000})
rows.sort(key=lambda r: (-r['lbc'], -(r['cum'] if r['cum'] is not None else -1e18)))

# 龙虎榜结构
lhbn = collections.defaultdict(lambda: {'buy':0,'sell':0,'net':0})
for r in lhb:
    c = r.get('SECURITY_CODE')
    if c in codes: lhbn[c]['net'] += (r.get('BILLBOARD_NET_AMT') or 0)
for r in buyl:
    c = r.get('SECURITY_CODE')
    if c in codes: lhbn[c]['buy'] += (r.get('BUY') or 0)
for r in selll:
    c = r.get('SECURITY_CODE')
    if c in codes: lhbn[c]['sell'] += (r.get('SELL') or 0)
seat_b = collections.defaultdict(list); seat_s = collections.defaultdict(list)
for r in buyl:
    if r.get('SECURITY_CODE') in codes: seat_b[r['SECURITY_CODE']].append((r.get('BUY') or 0, r.get('OPERATEDEPT_NAME','')))
for r in selll:
    if r.get('SECURITY_CODE') in codes: seat_s[r['SECURITY_CODE']].append((r.get('SELL') or 0, r.get('OPERATEDEPT_NAME','')))
def stype(nm):
    if '机构专用' in nm: return '机构'
    if '股通' in nm: return '陆股通'
    if any(k in nm for k in ['开源证券西安','国泰海通','华鑫证券','国盛证券','中泰证券','东方财富','银河证券','中信证券']): return '游资'
    return '其他'
def structs(lst):
    c = collections.Counter(stype(nm) for _, nm in lst)
    return '、'.join(k + '×' + str(v) for k, v in c.most_common())
def inst_sell(c):
    """机构/陆股通净派发才标派发；两侧均有时按净额与最小金额门槛判断。"""
    ib = sum(v for v, nm in seat_b[c] if '机构专用' in nm)
    iss = sum(v for v, nm in seat_s[c] if '机构专用' in nm)
    if iss > 1e7 and iss > ib * 1.2:
        return True
    sb = sum(v for v, nm in seat_b[c] if '股通' in nm)
    ss = sum(v for v, nm in seat_s[c] if '股通' in nm)
    return ss > 1e7 and ss > sb * 1.2

L = []
a = L.append

# ============ §1 ============
m = cfg.get('market', {})
a('# 1. 市场结构与盘面概览 · ' + DATE)
a('')
a('**结构判断**：' + str(m.get('structure_judgement', '未核实')))
a('')
a('| 指标 | 数值 | 来源 |')
a('| --- | --- | --- |')
a('| 涨停家数（主口径） | ' + str(m.get('zt_count', '未核实')) + ' | iFinD 智能选股 |')
a('| 跌停家数 | ' + str(m.get('dt_count', '未核实')) + ' | iFinD 智能选股 |')
a('| 炸板家数 / 封板率 | ' + str(m.get('broken_count', '未核实')) + ' 家 / ' + str(m.get('seal_rate', '未核实')) + ' | ' + CLS_L + '（公开复盘口径） |')
a('| 两市成交额及增减 | ' + str(m.get('amount', '未核实')) + ' | ' + CLS_L + ' |')
a('| 上证 / 深成 / 创业板指 | ' + str(m.get('indices', '未核实')) + ' | 来源：iFinD（无公网链接） |')
a('| 连板高度与只数 | ' + str(m.get('ladder', '未核实')) + ' | 东方财富涨停股池（lbc 字段） |')
a('| 连板晋级率 | ' + str(m.get('promotion', '未核实')) + ' | ' + CLS_L + ' |')
a('| 上涨/下跌家数 | ' + str(m.get('updown', '未核实')) + ' | 来源：iFinD（无公网链接） |')
a('')
a('脚注：' + str(m.get('footnote', '口径差异与数据缺口见当日配置。')))
a('')

# ============ §2 ============
a('# 2. 主线表 · ' + DATE)
a('')
a('| 主线 | 家数 | 代表股(≤3) | 驱动一句话 | 确认度众数 | 关键证伪一句 |')
a('| --- | ---: | --- | --- | :---: | --- |')
THEME_ROWS = [tuple(r) for r in cfg.get('theme_rows', [])]
for r in THEME_ROWS:
    a('| ' + ' | '.join(str(x) for x in r) + ' |')
a('')
a('> 家数为「媒体复盘概念名单 ∩ iFinD 主口径涨停池」计数，非 iFinD 结构化题材字段。硬降级：无窗口公告→不得 A；异动/风险提示/「无未披重大事项」→一律 C。')
a('')

# ============ §3 ============
a('# 3. 涨停池总表（资金 · 封板 · 深度摘要）· ' + DATE)
a('')
a('### 3.1 主表（全池 ' + str(len(pool)) + ' 只，按连板降序、同板按 3 日累计降序）')
a('')
a('| 代码 | 名称 | 板 | 板块 | 收盘 | 涨幅% | 换手% | 封单(万) | 流通市值(亿) | T-2 | T-1 | T | 3日累计 | 3日涨幅% | 资金形态 | 首封 | 开板分钟 | 炸板次数 | 收盘封住 | 封成质量 | 公告 | 催化一句+链接 | 证伪一句 | 确认度 |')
a('| --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: | ---: | --- | --- | --- | --- | --- | --- |')
for r in rows:
    c = r['c']; i = info[c]; se = seals.get(c, {})
    tname, drive, risk = theme_of(c)
    cat = ann_of(c)
    conf = conf_of(c, r['lbc'])
    ft = str(i.get('fbt') or '').zfill(6)
    ft = ft[:2] + ':' + ft[2:4] if i.get('fbt') else '—'
    pxl = ('%.2f' % r['px']) if r['px'] else '未核实'
    z = zdp.get(c)
    zl = ('%.2f' % z) if z is not None else '未核实'
    fm = lambda v: '未核实' if v is None else ('%+.2f' % (v/1e8))
    cumt = '未核实' if r['cum'] is None else ('%+.2f' % (r['cum']/1e8))
    c3 = tc.get(c, {}).get('chg3', tc.get(c, {}).get('chg5'))
    c3l = ('%+.2f' % c3) if c3 is not None else '未核实'
    deep_flag = c in DEEP
    drive_s = drive if deep_flag else '—'
    risk_s = risk if deep_flag else '—'
    a('| ' + ' | '.join([
        c, name[c], str(r['lbc'] or '首板'), tname, pxl, zl,
        ('%.2f' % (i.get('hs') or 0)), ('{:,.0f}'.format((i.get('fund') or 0)/1e4)),
        ('%.2f' % ((i.get('ltsz') or 0)/1e8)),
        *[fm(x) for x in r['m']], cumt, c3l, shape(r['m']), ft,
        str(se.get('open_minutes','—')), str(i.get('zbc') or 0),
        ('是' if se.get('sealed_at_close') else ('—' if not se else '否')),
        quality(c), cat, drive_s, risk_s, conf
    ]) + ' |')
a('')
a('> 深度摘要仅覆盖 DEEP 子集（连板+各主线代表+开板分钟前 5），其余催化/证伪填「—」。收盘/换手/封单/流通市值/炸板来自东方财富涨停股池；资金来自 iFinD 主力净流入；首封/开板分钟/封板率/收盘封住由本日 iFinD 1 分钟收盘价序列实测（T-1 不可得）；3 日涨幅为 DEEP 子集按 iFinD 日线收盘价自算（T 对 T-3，剔除周末），其余标未核实。ST 触及源内涨停价入池，东财无对应行情的字段标未核实。')
a('')
a('### 3.2 表下短摘要')
a('')
valid = [r for r in rows if r['cum'] is not None]
vs = sorted(valid, key=lambda r: -r['cum'])
pos = sum(r['cum'] for r in valid if r['cum'] > 0)
top5 = sum(r['cum'] for r in vs[:5])
cnt = collections.Counter(shape(r['m']) for r in rows)
weak = [r['c'] for r in rows if shape(r['m']) == '板弱资金']
a('1. **资金一句**：TOP5 3 日累计净流入 ' + ('%.2f' % (top5/1e8)) + ' 亿，占全部正值 ' + ('%.1f' % (top5/pos*100)) + '%（' + '、'.join(name[r['c']] + ' ' + ('%+.2f' % (r['cum']/1e8)) for r in vs[:5]) + '）；连续吸筹 ' + str(cnt.get('连续吸筹',0)) + ' 只、事件脉冲 ' + str(cnt.get('事件脉冲',0)) + ' 只、板弱资金 ' + str(cnt.get('板弱资金',0)) + ' 只（' + ('、'.join(weak[:8]) or '无') + '，次日持续性通常较弱）。涨停股当日净流入多为正属常态，不推断全场强势。')
worstq = [c + ' ' + name[c] for c in codes if grade(c) == '差']
early = [c + ' ' + name[c] for c in codes
         if isinstance(seals.get(c, {}).get('first_seal_min'), (int, float))
         and seals[c]['first_seal_min'] <= 2 and seals[c].get('open_minutes') == 0]
late = [c + ' ' + name[c] for c in codes if str(info[c].get('fbt') or '').zfill(6) >= '140000']
a('2. **封板一句**：iFinD 分钟实测早封未开（首封不晚于 09:32 且零开板）' + str(len(early)) + ' 只（' + '、'.join(early[:6]) + '）；封成质量「差（封板率<80%）」' + str(len(worstq)) + ' 只（' + '、'.join(worstq[:6]) + '）；尾盘板集群 ' + str(len(late)) + ' 只（' + '、'.join(late[:5]) + '），偏消息驱动，次日高开兑现压力。公开复盘口径封板率 ' + str(m.get('seal_rate', '未核实')) + '，与分钟实测口径不强行统一，部分个股开板久，不写「全天强势」。')
nb = sum(1 for c in codes if c in meta.get('no_ann', []))
nc = sum(1 for c in codes if conf_of(c, info[c].get('lbc') or 0) == 'C')
a('3. **深度覆盖一句**：确认度 A 0 只、B ' + str(len(codes)-nc) + ' 只、C ' + str(nc) + ' 只；窗口期无公司公告 ' + str(nb) + ' 只（不得为 A）；深度技术小节覆盖 ' + str(len(deep_list)) + ' 只。')
a('')

# ============ §4 ============
a('# 4. 涨停池龙虎榜 · ' + DATE)
a('')
a('| 代码 | 名称 | 买额(万) | 卖额(万) | 净额(万) | 买方结构 | 卖方结构 | 要点一句 |')
a('| --- | --- | ---: | ---: | ---: | --- | --- | --- |')
for c in sorted(lhbn, key=lambda x: -lhbn[x]['net']):
    v = lhbn[c]; q = grade(c)
    note = '机构派发、游资接力' if inst_sell(c) else ('封单≠增量资金' if (info[c].get('fund') or 0) > 5e7 and abs(v['net']) < (info[c].get('fund') or 0)*0.3 else '—')
    note += '；封成质量' + q
    a('| ' + ' | '.join([c, name[c], '{:,.0f}'.format(v['buy']/1e4), '{:,.0f}'.format(v['sell']/1e4), '{:+,.0f}'.format(v['net']/1e4), structs(seat_b[c]), structs(seat_s[c]), note]) + ' |')
a('')
a('> 仅统计当日涨停池内上榜标的（' + str(len(lhbn)) + ' 只）；同一标的同时上日榜与三日榜时金额合并，仅作方向参考。两融 T 日数据未发布，不展开。')
a('')

# ============ §5 ============
ndmap = {r['证券代码'][:6]: r for r in nd}
a('# 5. 上一交易日涨停池 · 次日收盘复核 · ' + DATE)
a('')
a('T-1 = ' + PREV + ' 涨停池去重 ' + str(len([1 for c in b07 if c in ndmap])) + ' 只；T = ' + DATE + ' 收盘（iFinD 收盘后快照，非盘中）。')
a('')
a('| 代码 | 名称 | 昨连板 | 今日收盘涨跌% | 是否连板/开板 | 备注 |')
a('| --- | --- | ---: | ---: | --- | --- |')
ndmap = {r['证券代码'][:6]: r for r in nd}
for c in sorted(b07):
    r = ndmap.get(c)
    if not r: continue
    chg = float(r['涨跌幅'])
    still = c in codes
    state = '连板（仍涨停）' if still else ('跌超5%' if chg <= -5 else '断板')
    note = '晋级成功' if still else ('高开回落' if chg > 0 else '资金兑现')
    a('| ' + ' | '.join([c, b07[c]['n'], str(b07[c].get('lbc', '未核实')), ('%+.2f' % chg), state, note]) + ' |')
a('')

# ============ §6 ============
a('# 6. 技术形态深度 · ' + DATE)
a('')
a('DEEP_TECH 自动生成：连板股 ∪ 封成质量差/开板分钟最长前 5 ∪ 各主线龙头中军（每主线 ≤2），共 ' + str(len(deep_list)) + ' 只。均线为 iFinD 日线收盘价自算（剔除周末口径）；形态与建议均可用次日盘面证伪。')
a('')

def num(v, dec=2, suf=''):
    if isinstance(v, str):
        try:
            v = float(v)
        except Exception:
            return '未核实'
    return (('%.' + str(dec) + 'f') % v) + suf if isinstance(v, (int, float)) else '未核实'

def board_type(c, se, i):
    om = se.get('open_minutes', 0)
    om = om if isinstance(om, (int, float)) else 0
    fsm = se.get('first_seal_min', 99)
    fsm = fsm if isinstance(fsm, (int, float)) else 99
    if fsm <= 2 and om == 0: return '一字/秒板'
    if (i.get('fbt') or 0) >= 140000: return '尾盘板'
    if (i.get('zbc') or 0) >= 2: return '多次开板再封'
    if (i.get('zbc') or 0) >= 1 or om >= 5: return '换手板'
    return '早封未开'

def ma_state(t):
    if not all(t.get(k) is not None for k in ['ma5','ma10','ma20','ma60']): return '部分均线数据不足，多头排列待核实'
    if t['ma5'] > t['ma10'] > t['ma20'] > t['ma60']: return 'MA5>10>20>60 标准多头排列'
    if t['ma5'] > t['ma10'] and t['ma5'] > t['ma20']: return '短均线上穿、长均线仍待修复，均线缠绕偏多'
    if t['ma5'] < t['ma20'] and t['ma10'] < t['ma20']: return '短均线仍在长均线下方，反弹属修复而非趋势'
    return '均线缠绕，方向待选择'

def kline_text(c, t, tr):
    op = tr.get('开盘价（单位：元）'); cl = tr.get('收盘价')
    hi = tr.get('最高价（单位：元）'); lo = tr.get('最低价（单位：元）')
    if not all([op, cl, hi, lo]): return 'K 线明细未核实，不做形态推断。'
    try:
        o, c2, h, l = map(float, [op, cl, hi, lo])
        body = '光头光脚涨停' if h == c2 and o == l else ('收盘封于最高、下影较长' if h == c2 and l < o else ('长上影后回封' if h > c2 else '实体涨停、上下影均短'))
        kd = tr.get('KDJ随机指标'); dif = tr.get('MACD指数平滑异同平均（MACD指标选项：DIFF）')
        ind = ''
        if kd and dif:
            k = float(kd); d = float(dif)
            ind = '；KDJ-K ' + ('%.1f' % k) + ' 与 MACD-DIFF ' + ('%+.3f' % d) + ( ' 同步偏强，指标支持趋势延续' if k > 60 and d > 0 else (' 背离需警惕，指标不支持追高' if k > 80 and d < 0 else ' 中性，指标不构成独立买点'))
        chg5 = t.get('chg5')
        combo = '；近 5 日累计 ' + num(chg5, 1, '%') + ('，沿短均线连续上行' if chg5 and chg5 > 25 else '，属温和推升') if chg5 is not None else ''
        return body + '；' + ma_state(t) + combo + ind + '。'
    except Exception:
        return 'K 线数值解析失败，标未核实。'

def space_text(c, t):
    cl = t.get('last')
    if cl is None: return '价格数据未核实，空间判断留空。'
    parts = ['收盘 ' + num(cl) + ' 元']
    for k, lab in [('ma5','MA5'),('ma10','MA10'),('ma20','MA20'),('ma60','MA60')]:
        v = t.get(k)
        parts.append((lab + ' ' + (num(v) if v is not None else '未核实')) + (' 上方' if v is not None and cl > v else (' 下方' if v is not None else '')))
    p = '，'.join(parts) + '。'
    if t.get('hi20') is not None:
        gap = (cl/t['hi20']-1)*100
        p += '距 20 日收盘高点 ' + num(t['hi20']) + ' 元 ' + ('%+.1f%%' % gap) + ('，创阶段新高' if t.get('new20') else '，尚未突破前高')
    if t.get('hi60') is not None:
        gap6 = (cl/t['hi60']-1)*100
        p += '；距 60 日高点 ' + num(t['hi60']) + ' 元 ' + ('%+.1f%%' % gap6)
    else:
        p += '；60 日高点数据不足，未核实'
    if t.get('new60'): p += '。空间判断：创 60 日新高，上方无近端套牢盘，但需防高位换手放大。'
    elif t.get('new20'): p += '。空间判断：突破 20 日平台、60 日仍有空间，属趋势中继。'
    else: p += '。空间判断：仍处区间内，前高附近存在解套压力。'
    return p

def vol_text(c, se, i, t, tr):
    vr = tr.get('量比'); hs = tr.get('换手率（单位：%）')
    bt = board_type(c, se, i)
    p = '量比 ' + (num(vr) if vr else '未核实') + '、换手 ' + (num(hs) if hs else '未核实') + '%'
    amt = tr.get('成交量（单位：亿）'); au = '亿'
    if not amt:
        amt = tr.get('成交量（单位：万）'); au = '万'
    if amt: p += '、成交 ' + str(amt) + au + '元'
    if vr:
        try: p += '，' + ('显著放量（量比>1.5）' if float(vr) > 1.5 else ('缩量（量比<1）' if float(vr) < 1 else '量能温和'))
        except Exception: pass
    fbt = str(i.get('fbt') or '').zfill(6) if i.get('fbt') else ''
    fbt_s = (fbt[:2] + ':' + fbt[2:4]) if fbt else '未核实'
    om = se.get('open_minutes', '未核实')
    om_s = (str(om) + ' 分钟') if isinstance(om, (int, float)) else '未核实'
    p += '；板型为' + bt + '。首封 ' + fbt_s + '，开板分钟' + om_s + '、炸板 ' + str(i.get('zbc') or 0) + ' 次'
    q = grade(c)
    basis = '按 iFinD 分钟实测' if se.get('minutes') else '按东财首封/炸板近似'
    if q == '优': p += '，' + basis + '封成质量优，次日溢价依赖竞价承接而非盘中回封。'
    elif q == '中': p += '，' + basis + '封成质量中，次日需观察是否弱转强。'
    else: p += '，' + basis + '封成质量差，次日高开兑现压力偏大。'
    return p.rstrip('。') + '。'

def risk_text(c, t, tr, i):
    risks = []
    chg60 = t.get('chg60')
    if chg60 is not None and chg60 > 45: risks.append('60 日累计涨幅 ' + num(chg60,1,'%') + '，高位获利盘密集')
    hi = tr.get('最高价（单位：元）'); cl = tr.get('收盘价')
    if hi and cl and float(hi) > float(cl)*1.02: risks.append('当日留长上影，说明封板前抛压不轻')
    if (i.get('zbc') or 0) >= 3: risks.append('炸板 ' + str(i['zbc']) + ' 次，封板一致性不足')
    if inst_sell(c): risks.append('龙虎席位出现机构/陆股通卖出，存在派发迹象')
    if (i.get('fbt') or 0) >= 140000: risks.append('尾盘首封，次日竞价兑现概率高于早封板')
    if not risks: return '未见经典见顶形态；仍需提防连板后换手骤升带来的分歧，以及主线退潮时的补跌。'
    return '；'.join(risks) + '。以上为可观察风险，非确定性结论。'

def advice_text(c, t, se, i):
    ma5 = t.get('ma5'); ma10 = t.get('ma10')
    q = grade(c); bt = board_type(c, se, i)
    strong = q == '优' and shape(funds_of(c)) in ('连续吸筹','洗盘反包')
    weak = q == '差' or shape(funds_of(c)) == '板弱资金' or (i.get('fbt') or 0) >= 140000
    lines = []
    lv = num(ma5) if ma5 is not None else 'MA5（未核实）'
    lines.append('- 竞价/开盘：观察竞价涨幅与量能，重点看是否高开 3% 以上且开盘 15 分钟内不破昨日收盘价；若一字或秒板打开，记录首次开板时点。')
    if strong:
        lines.append('- 偏多情景：若高开后回踩 ' + lv + ' 一线企稳、分时黄线不破且板块中军同步走强，可视为弱转强确认，考虑回封接力。')
    else:
        lines.append('- 偏多情景：仅在放量回封、且封单金额不低于今日收盘封单的假设下观察接力；无回封则不参与。')
    if weak:
        lines.append('- 偏谨慎情景：高开超过 5% 但量能不足、或开盘后 30 分钟内炸板不回封，只观察不追，持仓者可考虑冲高减仓。')
    else:
        lines.append('- 偏谨慎情景：平开或低开且板块无联动时只观察不追；连板后首小时换手骤升而价格不创新高，考虑降低仓位。')
    lines.append('- 失效/风险参考：跌破 ' + lv + ' 且 30 分钟不能收回，或开板后长时间不回封、价格低于昨收，视为形态失效。')
    if strong and not weak:
        lines.append('- 仓位态度：标准仓位参与回封确认，不在竞价盲目追高；趋势未破前以持有观望为主。')
    elif weak:
        lines.append('- 仓位态度：只适合小仓试错或空仓观察，不建议追高。')
    else:
        lines.append('- 仓位态度：轻仓观察，等待弱转强信号明确后再决定是否加仓。')
    return '\n   '.join(lines)

strength_rows = []
for x in deep_list:
    c = x['code']; t = tc.get(c, {}); tr = tech.get(c, {}); se = seals.get(c, {}); i = info.get(c, {})
    lbc = i.get('lbc') or 1
    bt = board_type(c, se, i)
    a('#### ' + name[c] + '（' + c + '）· ' + str(lbc) + ' 板')
    a('')
    a('1. **位置与空间**  \n   ' + space_text(c, t))
    a('2. **K 线与均线解读**  \n   ' + kline_text(c, t, tr))
    a('3. **量价与板型**  \n   ' + vol_text(c, se, i, t, tr))
    a('4. **风险形态**  \n   ' + risk_text(c, t, tr, i))
    a('5. **次日操作建议**  \n   ' + advice_text(c, t, se, i))
    a('')
    strong = (t.get('new60') or t.get('new20')) and grade(c) == '优' and shape(funds_of(c)) in ('连续吸筹','洗盘反包')
    weak = grade(c) == '差' or shape(funds_of(c)) == '板弱资金' or bt == '尾盘板'
    st = '强' if strong and not weak else ('弱' if weak else '中')
    att = '可跟' if st == '强' and c in lhbn else ('回避' if st == '弱' else '观察')
    strength_rows.append((c, name[c], bt, st, att))
a('| 代码 | 板型 | 技术强弱 | 次日态度 |')
a('| --- | --- | :---: | :---: |')
for r in strength_rows:
    a('| ' + ' | '.join(r[:2]) + ' | ' + r[2] + ' | ' + r[3] + ' | ' + r[4] + ' |')
a('')

# ============ §7 ============
s7 = cfg.get('section7', {})
a('# 7. 优选三只与操作建议 · ' + DATE)
a('')
a(s7.get('rules', '评选规则见当日配置。'))
a('')
a(s7.get('intro', ''))
a('')
for k, pick in enumerate(s7.get('picks', []), 1):
    a('#### 优选 ' + str(k) + '：' + pick.get('name', '') + '（' + pick.get('code', '') + '）')
    a('')
    a('| 项 | 内容 |')
    a('| --- | --- |')
    a('| 入选理由 | ' + pick.get('why', '') + ' |')
    a('| 关键风险 | ' + ' '.join(pick.get('risks', [])) + ' |')
    a('| 操作建议 | ' + pick.get('operation', '') + ' |')
    a('| 次日盘面核对清单 | ' + '；'.join(pick.get('checklist', [])) + '。 |')
    a('')
a('**总评**：' + s7.get('summary', '未核实。'))
a('')
a('以上为基于公开数据的情景推演与操作备忘，不构成投资建议。')
a('')
a('以上为公开信息整理与情景推演，不构成投资建议；市场有风险，决策自负。')

txt = '\n'.join(L)
tmp = P + 'v21_ascii.md'
open(tmp, 'w', encoding='utf-8').write(txt)
out = args.output or (P + '涨停复盘_七段v21_' + DATE + '.md')
try:
    os.replace(tmp, out); final = out
except Exception:
    final = tmp
assert os.path.exists(final)
print('OUT', final, 'bytes', os.path.getsize(final), 'lines', txt.count('\n')+1)
print('H1', [l for l in txt.split('\n') if l.startswith('# ')])
print('主表行', len(rows), '龙虎', len(lhbn), '复核', len([1 for c in b07 if c in ndmap]), '技术', len(deep_list))
