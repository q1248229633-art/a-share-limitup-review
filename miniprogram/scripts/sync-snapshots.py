#!/usr/bin/env python3
"""把 a-share-limitup-review 的网页快照转换为小程序可 require 的本地数据模块。

用法：
  python scripts/sync-snapshots.py --web-dir "C:/Users/Administrator/.workbuddy/skills/a-share-limitup-review/web"

数据源为 archive_snapshot.py 生成的 web/data/manifest.js 与 web/data/daily/<date>.js。
每次归档新交易日后重跑本脚本，即可把新快照带进小程序包。
"""
import argparse
import json
import os
import re


def parse_window_js(path, var_name):
    text = open(path, encoding="utf-8").read()
    marker = "window.%s = " % var_name
    if marker not in text:
        raise ValueError("未找到赋值语句: %s" % marker)
    body = text.split(marker, 1)[1].strip()
    if body.endswith(";"):
        body = body[:-1]
    return json.loads(body)


def parse_daily(path, date):
    text = open(path, encoding="utf-8").read()
    marker = 'window.REVIEW_STORE["%s"] = ' % date
    if marker not in text:
        raise ValueError("未找到日期数据: %s" % marker)
    body = text.split(marker, 1)[1].strip()
    if body.endswith(";"):
        body = body[:-1]
    return json.loads(body)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--web-dir", required=True, help="a-share-limitup-review/web 目录")
    ap.add_argument("--project-dir", default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    args = ap.parse_args()

    data_dir = os.path.join(args.project_dir, "data")
    daily_dir = os.path.join(data_dir, "daily")
    os.makedirs(daily_dir, exist_ok=True)

    manifest_path = os.path.join(args.web_dir, "data", "manifest.js")
    manifest = parse_window_js(manifest_path, "REVIEW_MANIFEST")

    index_lines = ["// 由 scripts/sync-snapshots.py 生成，请勿手工编辑", "const days = ["]
    for day in manifest["days"]:
        date = day["date"]
        src = os.path.join(args.web_dir, day["file"].replace("/", os.sep))
        payload = parse_daily(src, date)
        out = os.path.join(daily_dir, date + ".js")
        with open(out, "w", encoding="utf-8") as f:
            f.write("// snapshot %s\nmodule.exports = " % date)
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
            f.write(";\n")
        index_lines.append("  '%s'," % date)
    index_lines.append("]")
    index_lines.append("")
    index_lines.append("const stores = {")
    for day in manifest["days"]:
        date = day["date"]
        index_lines.append("  '%s': require('./daily/%s.js')," % (date, date))
    index_lines.append("}")
    index_lines.append("")
    index_lines.append("module.exports = {")
    index_lines.append("  updatedAt: %s," % json.dumps(manifest.get("updatedAt", ""), ensure_ascii=False))
    index_lines.append("  keep: %d," % manifest.get("keep", 15))
    index_lines.append("  latest: %s," % json.dumps(manifest.get("latest", ""), ensure_ascii=False))
    index_lines.append("  days,")
    index_lines.append("  stores,")
    index_lines.append("  get: function (date) { return stores[date] || null }")
    index_lines.append("}")
    index_path = os.path.join(data_dir, "index.js")
    with open(index_path, "w", encoding="utf-8") as f:
        f.write("\n".join(index_lines) + "\n")

    print("synced %d days -> %s" % (len(manifest["days"]), index_path))


if __name__ == "__main__":
    main()
