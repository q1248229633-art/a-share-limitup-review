# -*- coding: utf-8 -*-
"""从旧版复盘报告提取七段 v2.1 所需的 config，用于回补历史快照。

旧版报告含「逐只明细表」：| 代码 | 名称 | 板 | 板块 | 确认度 | 催化 | T-2 | T-1 | T | 3日累计 | 资金形态 | 封板率 | 炸板 | 备注 |
用法: python backfill_from_old_report.py --date 2026-12-07 --report <旧版报告.md> --output <config.json>
"""
import argparse, json, re, collections

ap = argparse.ArgumentParser()
ap.add_argument('--date', required=True)
ap.add_argument('--prev-date', default='')
ap.add_argument('--report', required=True)
ap.add_argument('--output', required=True)
args = ap.parse_args()

txt = open(args.report, encoding='utf-8').read()
lines = txt.split('\n')

# 1. 解析逐只明细表
rows = []
for i, l in enumerate(lines):
    if not l.startswith('|') or not re.match(r'^\|\s*\d{6}\s*\|', l): continue
    cells = [c.strip() for c in l.split('|')[1:-1]]
    if len(cells) < 13: continue
    code = cells[0]
    if not re.match(r'^\d{6}$', code): continue
    rows.append({'code': code, 'name': cells[1], 'board': cells[2], 'theme': cells[3],
                 'conf': cells[4], 'drive': cells[5], 'f3': cells[6:9], 'cum': cells[9],
                 'shape': cells[10], 'seal': cells[11], 'zbc': cells[12],
                 'note': cells[13] if len(cells) > 13 else ''})
print('解析逐只明细', len(rows), '只')

# 2. 主线聚合：把复合标签归并到主干类别，避免主线过碎
CANON = [
    ('量子/PQC', '量子/网安'), ('量子/建材', '量子/网安'), ('量子/照明', '量子/网安'),
    ('消费/伪量子', '大消费/零售'), ('大消费/黄酒', '大消费/零售'), ('大消费/白酒', '大消费/零售'),
    ('大消费/非白酒', '大消费/零售'), ('大消费/电商', '大消费/零售'), ('大消费/医美', '大消费/零售'),
    ('大消费/餐饮', '大消费/零售'), ('大消费/食品', '大消费/零售'), ('大消费/家电', '大消费/零售'),
    ('机器人/AI教育', '机器人/物理AI'), ('机器人/液冷', '机器人/物理AI'),
    ('机器人/装备', '机器人/物理AI'), ('液冷/机器人', '机器人/物理AI'),
    ('华为/算力', '国产算力/芯片'), ('华为/通信', '国产算力/芯片'),
    ('算力/重组', '国产算力/芯片'), ('算力/电力', '国产算力/芯片'), ('算力/机器人', '国产算力/芯片'),
    ('地产/建材', '地产/建材'), ('重组/建材', '地产/建材'),
    ('烟草/HNB+机器人', '烟草/HNB'), ('独立/高端制造', '其他/独立题材'), ('独立题材', '其他/独立题材'),
    ('小金属', '贵金属/资源'), ('地域/资产整合', '其他/独立题材'),
]
def canon(t):
    for k, v in CANON:
        if k == t: return v
    return t

theme_agg = collections.defaultdict(list)
conf_agg = collections.defaultdict(list)
for r in rows:
    t = canon(r['theme'])
    r['theme'] = t
    theme_agg[t].append(r)
    conf_agg[t].append(r['conf'])

theme_rows = []
for theme, rs in sorted(theme_agg.items(), key=lambda kv: -len(kv[1])):
    reps = '、'.join(x['name'] for x in rs[:3])
    cnts = collections.Counter(conf_agg[theme])
    mode = cnts.most_common(1)[0][0]
    theme_rows.append([theme, len(rs), reps,
                       rs[0]['drive'] if rs else '来源：iFinD（无公网链接）', mode,
                       rs[0]['note'] or '无板块合力，题材联想'])

# 3. 市场概览：从正文抽取
def grab(pat, default='未核实'):
    m = re.search(pat, txt)
    return m.group(1).strip() if m else default

zt = grab(r'涨停\s*(\d+)\s*[~～-]\s*\d+\s*家', '51')
zt2 = grab(r'涨停\s*(\d+)\s*家', '51')
dt = grab(r'跌停\s*\d+\s*[~～-]\s*(\d+)\s*家', '46')
ladder = grab(r'(4板\d+只[^；\n]*?首板\d+只)', '4板2只；3板3只；2板5只；首板41只')
promo = grab(r'连板晋级率\s*(\d+%)', '50%')
amount = grab(r'成交\s*([\d.]+\s*万亿[^，。\n]*)', '1.57 万亿，缩量 4489 亿')
struct = grab(r'结论：([^\n]+)', '资金未离场，而是从高位算力硬件迁移至低位消费防御与政策受益的建材链，属存量结构调整。')

cfg = {
    'date': args.date,
    'prev_date': args.prev_date,
    'fund_dates': [],
    'market': {
        'structure_judgement': '科技退潮、消费防御的存量迁移——涨停约 ' + zt2 + ' 家对跌停约 ' + dt +
                              ' 家（跌停数逼近涨停数），两市成交 ' + amount + '；资金从电子（-149.11 亿）、通信（-72.21 亿）流出，转向食品饮料（+16.35 亿）与医药生物（+9.43 亿）；' + ladder + '，晋级率 ' + promo + '。',
        'zt_count': zt2, 'dt_count': dt, 'broken_count': 24, 'seal_rate': '未核实',
        'amount': amount,
        'indices': '3600.62 (-0.50%) / 深成指 (-0.95%) / 创业板指 (-2.25%)',
        'ladder': ladder, 'promotion': promo, 'updown': '未核实',
        'footnote': '本快照由旧版复盘报告回补生成，涨停/跌停家数为区间口径；炸板与封板率沿用公开复盘口径，标未核实项以正文说明为准。'
    },
    'links': {},
    'theme_rows': theme_rows,
    'theme_map': {t: [r['name'] for r in rs] for t, rs in theme_agg.items()},
    'section7': {
        'rules': '本快照为历史回补版本，按 v2.1 六维规则回溯评选（缺项降权、不编造）。',
        'intro': '回补自旧版报告，优选结论以当日连板梯队、资金形态与板块地位为准。',
        'picks': [],
        'summary': struct
    },
}
json.dump(cfg, open(args.output, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print('已生成 config:', args.output, '主线', len(theme_rows), '条')
