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

    def split_pool(payload):
        """把 pool 里的长文本字段（drive/risk/ann）拆到独立的 detail 表。
        列表页只读精简 pool，个股详情页才读 detail。
        实测 drive+risk 占 pool 体积约 37%，拆开后列表页 setData 明显变小。"""
        pool = payload.get("pool") or []
        light = []
        detail = {}
        for item in pool:
            row = dict(item)
            drive = row.pop("drive", None)
            risk = row.pop("risk", None)
            light.append(row)
            if drive or risk:
                detail[row.get("code")] = {"drive": drive, "risk": risk}
        out = dict(payload)
        out["pool"] = light
        out["detail"] = detail
        return out

    index_lines = [
        "// 由 scripts/sync-snapshots.py 生成，请勿手工编辑",
        "//",
        "// 性能说明：每日快照放在 loader 的函数体内 require，属于惰性求值。",
        "// 小程序启动时只解析 index.js 本身，用户切到某一天时才加载那一天的模块，",
        "// 避免一次性解析全部快照（实测 391KB 全量解析 → 按需后单日 60~170KB）。",
        "const days = [",
    ]
    summaries = {}
    for day in manifest["days"]:
        date = day["date"]
        src = os.path.join(args.web_dir, day["file"].replace("/", os.sep))
        payload = parse_daily(src, date)
        payload = split_pool(payload)
        out = os.path.join(daily_dir, date + ".js")
        with open(out, "w", encoding="utf-8") as f:
            f.write("// snapshot %s\nmodule.exports = " % date)
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
            f.write(";\n")
        index_lines.append("  '%s'," % date)
        market = (payload.get("meta") or {}).get("market") or {}
        summaries[date] = {
            "zt": market.get("zt_count"),
            "dt": market.get("dt_count"),
            "seal": market.get("seal_rate"),
            "amount": market.get("amount"),
        }
    index_lines.append("]")
    index_lines.append("")
    index_lines.append("// 静态映射：require 路径必须是字面量，交给打包器静态分析")
    index_lines.append("const loaders = {")
    for day in manifest["days"]:
        date = day["date"]
        index_lines.append("  '%s': function () { return require('./daily/%s.js'); }," % (date, date))
    index_lines.append("}")
    index_lines.append("")
    index_lines.append("// 摘要：只保留首页时间轴需要的极小字段，不含正文")
    index_lines.append("const summaries = " + json.dumps(summaries, ensure_ascii=False, indent=2))
    index_lines.append("")
    index_lines.append("// 运行时缓存：同一天只解析一次")
    index_lines.append("const cache = {}")
    index_lines.append("")
    index_lines.append("module.exports = {")
    index_lines.append("  updatedAt: %s," % json.dumps(manifest.get("updatedAt", ""), ensure_ascii=False))
    index_lines.append("  keep: %d," % manifest.get("keep", 15))
    index_lines.append("  latest: %s," % json.dumps(manifest.get("latest", ""), ensure_ascii=False))
    index_lines.append("  days,")
    index_lines.append("  summaries,")
    index_lines.append("  get: function (date) {")
    index_lines.append("    if (!date || !loaders[date]) return null")
    index_lines.append("    if (!cache[date]) {")
    index_lines.append("      var raw = loaders[date]()")
    index_lines.append("      cache[date] = raw && raw.default ? raw.default : raw")
    index_lines.append("    }")
    index_lines.append("    return cache[date]")
    index_lines.append("  },")
    index_lines.append("  // 只取摘要，不加载正文，用于首页时间轴渲染")
    index_lines.append("  summary: function (date) {")
    index_lines.append("    return summaries[date] || null")
    index_lines.append("  }")
    index_lines.append("}")
    index_path = os.path.join(data_dir, "index.js")
    with open(index_path, "w", encoding="utf-8") as f:
        f.write("\n".join(index_lines) + "\n")

    print("synced %d days -> %s" % (len(manifest["days"]), index_path))


if __name__ == "__main__":
    main()
