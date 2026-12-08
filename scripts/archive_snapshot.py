# -*- coding: utf-8 -*-
"""涨停复盘网页快照归档器。

把当日生成的 data.js 归档为 data/daily/<date>.js，并维护 data/manifest.js 索引；
自动淘汰超出保留窗口（默认 15 个交易日）的旧快照。

用法:
  python archive_snapshot.py --date 2026-12-08 --data-dir <复盘数据目录> \
      --report <成品报告.md> --config <config.json> --web-dir <web目录> --keep 15
"""
import argparse, json, os, shutil, sys, datetime, glob

ap = argparse.ArgumentParser()
ap.add_argument('--date', required=True, help='YYYY-MM-DD')
ap.add_argument('--data-dir', required=True)
ap.add_argument('--report', required=True)
ap.add_argument('--config', required=True)
ap.add_argument('--web-dir', required=True)
ap.add_argument('--keep', type=int, default=15, help='保留最近 N 个交易日快照')
ap.add_argument('--skip-build', action='store_true', help='跳过数据生成，仅归档已有快照（用于测试/补档）')
ap.add_argument('--dry-run', action='store_true')
args = ap.parse_args()

WEB = args.web_dir.rstrip('/\\')
DAILY = os.path.join(WEB, 'data', 'daily')
MANIFEST = os.path.join(WEB, 'data', 'manifest.js')
DATE = args.date
DC = DATE.replace('-', '')

os.makedirs(DAILY, exist_ok=True)

# 1. 生成当日快照数据
build_script = os.path.join(WEB, 'build_web_data.py')
if not os.path.exists(build_script):
    build_script = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'build_web_data.py')
if args.skip_build:
    print('跳过数据生成（--skip-build）')
elif os.path.exists(build_script):
    import subprocess
    r = subprocess.run([sys.executable, build_script,
                        '--date', DATE, '--data-dir', args.data_dir,
                        '--report', args.report, '--config', args.config,
                        '--output', os.path.join(DAILY, DATE + '.js'),
                        '--mode', 'registry'],
                       capture_output=True, text=True)
    if r.returncode:
        print('生成快照失败:', r.stderr[-600:]); sys.exit(1)
    print(r.stdout.strip())
else:
    print('找不到 build_web_data.py:', build_script); sys.exit(1)

snap_file = os.path.join(DAILY, DATE + '.js')
if not os.path.exists(snap_file):
    print('快照未生成:', snap_file); sys.exit(1)

# 2. 收集已有快照：以 daily 目录实际文件为准，manifest 仅作补充
#    （manifest 可能丢失或被重置，磁盘是唯一事实来源，避免产生孤儿文件）
days = {}
for fn in glob.glob(os.path.join(DAILY, '*.js')):
    base = os.path.basename(fn)[:-3]
    if len(base) == 10 and base[4] == '-' and base[7] == '-':
        days[base] = {'date': base, 'file': 'data/daily/' + base + '.js'}

if os.path.exists(MANIFEST):
    txt = open(MANIFEST, encoding='utf-8').read()
    try:
        entries = json.loads(txt.split('=', 1)[1].strip().rstrip(';')).get('days', [])
    except Exception:
        entries = []
    for e in entries:
        d0 = e.get('date')
        if d0 and d0 not in days:
            days[d0] = {'date': d0, 'file': e.get('file') or ('data/daily/' + d0 + '.js')}

# 3. 合并当日（去重，按日期倒序）
days[DATE] = {'date': DATE, 'file': 'data/daily/' + DATE + '.js'}
ordered = sorted(days.values(), key=lambda x: x['date'], reverse=True)

# 4. 滚动淘汰：只保留最近 keep 个交易日
removed = []
if len(ordered) > args.keep:
    for old in ordered[args.keep:]:
        f = os.path.join(WEB, old['file'].replace('/', os.sep))
        if os.path.exists(f):
            if not args.dry_run:
                os.remove(f)
            removed.append(old['date'])
    ordered = ordered[:args.keep]

# 5. 写 manifest
payload = {
    'updatedAt': datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
    'keep': args.keep,
    'latest': ordered[0]['date'] if ordered else DATE,
    'days': [{'date': e['date'], 'file': e['file']} for e in ordered],
}
body = 'window.REVIEW_MANIFEST = ' + json.dumps(payload, ensure_ascii=False, indent=2) + ';\n'
tmp = MANIFEST + '.tmp'
open(tmp, 'w', encoding='utf-8').write(body)
if not args.dry_run:
    os.replace(tmp, MANIFEST)

print('归档完成:', DATE)
print('  当前保留', len(ordered), '个交易日快照:', ', '.join(e['date'] for e in ordered))
if removed:
    print('  已淘汰:', ', '.join(removed))
