#!/usr/bin/env python3
"""把 a-share-limitup-review 的网页快照转换为小程序可 require 的本地数据模块。

用法：
  python scripts/sync-snapshots.py --web-dir "C:/Users/Administrator/.workbuddy/skills/a-share-limitup-review/web"

数据源为 archive_snapshot.py 生成的 web/data/manifest.js 与 web/data/daily/<date>.js。
每次归档新交易日后重跑本脚本，即可把新快照带进小程序包。

输出按包拆分（微信硬规则：主包不能 require 分包内的文件）：
  主包   data/core/<date>.js    meta / pool / prev / picks / lhb / themes
         —— 被 4 个 tabBar 页与 daily、lhb 页使用
  分包   pkg-analysis/data/<date>.js   tech / detail
         —— 只被技术深度页与个股详情页使用（这两个页面也在该分包内）
分包页面可 require 主包模块，因此拆分方向只能是「主包给分包」，不能反。
"""
import argparse
import json
import os
import re

# 分包根目录（与 app.json 的 subPackages.root 保持一致）
SUBPKG_ROOT = "pkg-analysis"

# 分包内数据文件相对分包根的目录
SUBPKG_DATA = "data"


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
    core_dir = os.path.join(data_dir, "core")
    sub_dir = os.path.join(args.project_dir, SUBPKG_ROOT, SUBPKG_DATA)
    os.makedirs(core_dir, exist_ok=True)
    os.makedirs(sub_dir, exist_ok=True)

    manifest_path = os.path.join(args.web_dir, "data", "manifest.js")
    manifest = parse_window_js(manifest_path, "REVIEW_MANIFEST")

    # 主包数据：被 tabBar 页与 daily / lhb 页使用
    CORE_KEYS = ["meta", "pool", "prev", "picks", "pickMeta", "lhb", "themes"]
    # 分包数据：只被技术深度页与个股详情页使用
    SUBPKG_KEYS = ["tech", "detail"]

    def split_pool(payload):
        """把 pool 里的长文本字段（drive/risk）拆到独立的 detail 表。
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

    def dump(path, payload, label):
        with open(path, "w", encoding="utf-8") as f:
            f.write("// snapshot %s (%s)\nmodule.exports = " % (label, label))
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
            f.write(";\n")

    def build_index(data_dir_name, load_prefix, days_list, summaries, updated_at, keep, latest, note):
        """生成索引模块：惰性 require + 运行时缓存。"""
        lines = [
            "// 由 scripts/sync-snapshots.py 生成，请勿手工编辑",
            "//",
            "// 性能说明：每日快照放在 loader 的函数体内 require，属于惰性求值。",
            "// 小程序启动时只解析 index.js 本身，用户切到某一天时才加载那一天的模块，",
            "// 避免一次性解析全部快照（实测 391KB 全量解析 → 按需后单日 60~170KB）。",
            "//",
            "// " + note,
            "const days = [",
        ]
        for date in days_list:
            lines.append("  '%s'," % date)
        lines.append("]")
        lines.append("")
        lines.append("// 静态映射：require 路径必须是字面量，交给打包器静态分析")
        lines.append("const loaders = {")
        for date in days_list:
            lines.append("  '%s': function () { return require('%s%s.js'); }," % (date, load_prefix, date))
        lines.append("}")
        lines.append("")
        lines.append("// 摘要：只保留首页时间轴需要的极小字段，不含正文")
        lines.append("const summaries = " + json.dumps(summaries, ensure_ascii=False, indent=2))
        lines.append("")
        lines.append("// 运行时缓存：同一天只解析一次")
        lines.append("const cache = {}")
        lines.append("")
        lines.append("module.exports = {")
        lines.append("  updatedAt: %s," % json.dumps(updated_at, ensure_ascii=False))
        lines.append("  keep: %d," % keep)
        lines.append("  latest: %s," % json.dumps(latest, ensure_ascii=False))
        lines.append("  days,")
        lines.append("  summaries,")
        lines.append("  get: function (date) {")
        lines.append("    if (!date || !loaders[date]) return null")
        lines.append("    if (!cache[date]) {")
        lines.append("      var raw = loaders[date]()")
        lines.append("      cache[date] = raw && raw.default ? raw.default : raw")
        lines.append("    }")
        lines.append("    return cache[date]")
        lines.append("  },")
        lines.append("  // 只取摘要，不加载正文，用于首页时间轴渲染")
        lines.append("  summary: function (date) {")
        lines.append("    return summaries[date] || null")
        lines.append("  }")
        lines.append("}")
        index_path = os.path.join(data_dir_name, "index.js")
        with open(index_path, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
        return index_path

    days_list = []
    summaries = {}
    for day in manifest["days"]:
        date = day["date"]
        days_list.append(date)
        src = os.path.join(args.web_dir, day["file"].replace("/", os.sep))
        payload = split_pool(parse_daily(src, date))

        core = {k: payload[k] for k in CORE_KEYS if k in payload}
        sub = {k: payload[k] for k in SUBPKG_KEYS if k in payload}
        dump(os.path.join(core_dir, date + ".js"), core, date)
        dump(os.path.join(sub_dir, date + ".js"), sub, date)

        market = (payload.get("meta") or {}).get("market") or {}
        summaries[date] = {
            "zt": market.get("zt_count"),
            "dt": market.get("dt_count"),
            "seal": market.get("seal_rate"),
            "amount": market.get("amount"),
        }

    common = dict(
        days_list=days_list, summaries=summaries,
        updated_at=manifest.get("updatedAt", ""),
        keep=manifest.get("keep", 15),
        latest=manifest.get("latest", ""),
    )

    core_index = build_index(
        data_dir, "./core/", note="主包数据：tabBar 页与 daily / lhb 页使用。",
        **common)
    sub_index = build_index(
        os.path.join(args.project_dir, SUBPKG_ROOT, SUBPKG_DATA), "./",
        note="分包数据：技术深度页与个股详情页使用（分包可 require 主包，反向不可）。",
        **common)

    # 清理上一轮遗留的旧目录
    legacy = os.path.join(data_dir, "daily")
    if os.path.isdir(legacy):
        for f in os.listdir(legacy):
            os.remove(os.path.join(legacy, f))
        os.rmdir(legacy)

    print("synced %d days" % len(days_list))
    print("  主包索引 -> %s" % os.path.relpath(core_index, args.project_dir))
    print("  分包索引 -> %s" % os.path.relpath(sub_index, args.project_dir))


if __name__ == "__main__":
    main()
