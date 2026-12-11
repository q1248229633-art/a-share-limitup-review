#!/usr/bin/env python3
"""为新交易日生成云数据库导入参数（供 db_exec_sql 使用）。

用法：
  python scripts/make-cloud-import.py --date 2026-12-12 \
      --web-dir <skill>/web --out scripts/cloud_import_<date>.json

输出 JSON 含两条 db_exec_sql 调用（一次只执行一条）：
  {
    "snapshot": {"sql": "...", "parameters": ["<date>", <payload对象>]},
    "manifest": {"sql": "...", "parameters": ["<latest>", [days...]]}
  }

调用方把 sql 与 parameters 原样传给 workbuddy_cloudservice_db_exec_sql：
  mode=write, applicationId=<本应用>, sql=..., parameters=...
"""
import argparse
import json
import os
import re
import sys

KEEP = 5


def extract_payload(path):
    with open(path, encoding='utf-8') as f:
        text = f.read()
    # 小程序格式：// snapshot ...\nmodule.exports = {...};
    marker = 'module.exports ='
    i = text.find(marker)
    if i >= 0:
        body = text[i + len(marker):].strip().rstrip().rstrip(';').strip()
        return json.loads(body)
    # web 格式：window.REVIEW_STORE["<date>"] = {...};
    m = re.search(r'window\.REVIEW_STORE\["[^\"]+"\]\s*=\s*', text)
    if m:
        body = text[m.end():].strip().rstrip().rstrip(';').strip()
        return json.loads(body)
    raise ValueError('无法识别快照格式（既非 module.exports 也非 REVIEW_STORE）: ' + path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--date', required=True)
    ap.add_argument('--web-dir', required=True, help='skill/web 目录，读取 data/daily/<date>.js')
    ap.add_argument('--manifest', help='web/data/remote-manifest.json；不传则从历史天数推断')
    ap.add_argument('--out', required=True)
    args = ap.parse_args()

    daily = os.path.join(args.web_dir, 'data', 'daily', args.date + '.js')
    payload = extract_payload(daily)
    if not isinstance(payload, dict) or 'meta' not in payload:
        raise ValueError('快照结构异常，缺少 meta: ' + daily)

    # 现有天数：manifest 优先；否则扫目录
    days = []
    manifest_path = args.manifest or os.path.join(args.web_dir, 'data', 'remote-manifest.json')
    if os.path.exists(manifest_path):
        with open(manifest_path, encoding='utf-8') as f:
            m = json.load(f)
        days = [d for d in m.get('days', []) if re.match(r'^\d{4}-\d{2}-\d{2}$', d)]
    if not days:
        ddir = os.path.join(args.web_dir, 'data', 'daily')
        days = sorted((f[:-3] for f in os.listdir(ddir)
                       if re.match(r'^\d{4}-\d{2}-\d{2}\.js$', f)), reverse=True)

    days = [d for d in days if d != args.date]
    days.insert(0, args.date)
    days = days[:KEEP]

    result = {
        'snapshot': {
            'sql': ('INSERT INTO zt_snapshots (trade_date, payload) VALUES ($1, $2::jsonb) '
                    'ON CONFLICT (trade_date) DO UPDATE SET payload = EXCLUDED.payload, updated_at = now()'),
            'parameters': [args.date, payload],
        },
        'manifest': {
            'sql': ('UPDATE zt_manifest SET latest = $1, days = $2::text[], updated_at = now() WHERE id = 1'),
            'parameters': [args.date, days],
        },
    }
    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, separators=(',', ':'))
    print('OK: ' + args.out)
    print('  date=' + args.date + '  payload_bytes=' +
          str(len(json.dumps(payload, ensure_ascii=False).encode('utf-8'))))
    print('  days=' + ','.join(days))


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print('FAIL: ' + str(e), file=sys.stderr)
        sys.exit(1)
