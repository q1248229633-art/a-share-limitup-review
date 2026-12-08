#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""发稿前结构合规自检。用法: python validate_report.py --file <report.md>"""
import argparse, re, sys

ap = argparse.ArgumentParser()
ap.add_argument('--file', required=True)
args = ap.parse_args()
txt = open(args.file, encoding='utf-8').read()
errors = []
warns = []

h1 = [x for x in txt.split('\n') if x.startswith('# ')]
expected = ['1. 市场结构与盘面概览', '2. 主线表', '3. 涨停池总表',
            '4. 涨停池龙虎榜', '5. 上一交易日涨停池', '6. 技术形态深度', '7. 优选三只与操作建议']
if len(h1) != 7:
    errors.append('一级章节数应为 7，实际 ' + str(len(h1)))
for i, (got, exp) in enumerate(zip(h1, expected), 1):
    if exp not in got:
        errors.append('第 ' + str(i) + ' 个一级标题不符: ' + got[:60])

for shell in ['数据骨架', '每日速览', '按需深度']:
    if shell in txt and ('# ' + shell) in txt:
        errors.append('出现废弃章节壳: ' + shell)
if 'L1' in txt and 'L4' in txt and 'L1→L4' in txt:
    errors.append('残留 L1–L4 长文')

s6 = txt.split('# 6. 技术形态深度')[-1].split('# 7. 优选三只')[0]
sections = re.split(r'(?=^#### )', s6, flags=re.M)[1:]
tech_ok = 0
for sec in sections:
    sec = sec.split('| 代码 | 板型 |')[0]  # 节末对比表不计入小节行数
    lines = [x for x in sec.split('\n') if x.strip()]
    title = lines[0] if lines else ''
    n = len(lines)
    if not 15 <= n <= 30:
        warns.append(title[:30] + ' 行数 ' + str(n) + '（期望 15–25，含节末表时可能略超）')
    for need in ['位置与空间', 'K 线与均线解读', '量价与板型', '风险形态', '次日操作建议']:
        if need not in sec: errors.append(title[:30] + ' 缺少小节: ' + need)
    for need in ['竞价/开盘', '偏多情景', '偏谨慎情景', '失效/风险参考', '仓位态度']:
        if need not in sec: errors.append(title[:30] + ' 缺少建议要素: ' + need)
    tech_ok += 1
if tech_ok == 0:
    errors.append('§6 无技术小节')

s7 = txt.split('# 7. 优选三只')[-1]
picks = len(re.findall(r'^#### 优选 \d+：', s7, flags=re.M))
if picks != 3:
    errors.append('§7 优选数量应为 3，实际 ' + str(picks))

links = re.findall(r'\]\(([^)]+)\)', txt)
bad = [x for x in links if not x.startswith('https://')]
if bad: errors.append('存在非 https 链接 ' + str(len(bad)) + ' 个: ' + str(bad[:3]))
for word in ['必涨', '主升浪', '保证收益', '稳赚', '不给买卖指令']:
    if word in txt: errors.append('出现禁止用语: ' + word)
for pat in [r'\d+%概率', r'概率\d+%', r'胜率\d+%']:
    if re.search(pat, txt): errors.append('出现精确概率表述: ' + pat)

if not txt.rstrip().endswith('市场有风险，决策自负。'):
    errors.append('文末固定免责缺失')

print('章节', len(h1), '技术小节', tech_ok, '优选', picks, '链接', len(links), '总行', txt.count('\n') + 1)
for w in warns[:10]: print('WARN', w)
for e in errors: print('ERROR', e)
print('PASS' if not errors else 'FAIL(' + str(len(errors)) + ')')
sys.exit(1 if errors else 0)
