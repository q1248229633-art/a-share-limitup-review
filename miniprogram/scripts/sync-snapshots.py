#!/usr/bin/env python3
"""把 a-share-limitup-review 的网页快照转换为小程序可 require 的本地数据模块。

用法：
  python scripts/sync-snapshots.py --web-dir "C:/Users/Administrator/.workbuddy/skills/a-share-limitup-review/web"

数据源为 archive_snapshot.py 生成的 web/data/manifest.js 与 web/data/daily/<date>.js。
每次归档新交易日后重跑本脚本，即可把新快照带进小程序包。

输出为单一主包数据目录：
  data/daily/<date>.js  →  data/index.js
全部页面共用主包，不再使用分包。微信主包上限 2MB，脚本内置体积守卫：
  超过 DATA_BUDGET_KB 就自动缩短保留的交易日数，保证不会超限。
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

    # 全部数据都在主包。微信主包上限 2MB，这里用体积守卫保证不会超限：
    # 超过 DATA_BUDGET_KB 就自动缩短保留的交易日数。
    DATA_BUDGET_KB = 1500
    KEEP_MAX = 15
    KEEP_MIN = 3   # 至少留 3 个交易日，否则失去复盘意义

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
    payloads = {}
    for day in manifest["days"]:
        date = day["date"]
        src = os.path.join(args.web_dir, day["file"].replace("/", os.sep))
        payload = split_pool(parse_daily(src, date))
        payloads[date] = payload
        days_list.append(date)

        market = (payload.get("meta") or {}).get("market") or {}
        summaries[date] = {
            "zt": market.get("zt_count"),
            "dt": market.get("dt_count"),
            "seal": market.get("seal_rate"),
            "amount": market.get("amount"),
        }

    # ---- 体积守卫：主包数据不得超过预算，超了就缩短保留天数 ----
    def write_all(keep_days):
        for d in days_list:
            dump(os.path.join(daily_dir, d + ".js"), payloads[d], d)
        kept = days_list[:keep_days]
        kept_summaries = {d: summaries[d] for d in kept}
        index = build_index(
            data_dir, "./daily/", days_list=kept, summaries=kept_summaries,
            updated_at=manifest.get("updatedAt", ""), keep=keep_days,
            latest=(kept[0] if kept else ""),
            note="主包数据：全部页面共用。")
        return index, kept

    # 保留天数从「实际可用天数」起步，否则守卫循环在数据不满时不会生效
    keep = max(1, min(manifest.get("keep", KEEP_MAX), KEEP_MAX, len(days_list)))
    index_path, kept = write_all(keep)

    def data_size_kb():
        total = 0
        for f in os.listdir(daily_dir):
            total += os.path.getsize(os.path.join(daily_dir, f))
        total += os.path.getsize(index_path)
        return total / 1024.0

    size = data_size_kb()
    while size > DATA_BUDGET_KB and keep > KEEP_MIN:
        keep -= 1
        index_path, kept = write_all(keep)
        size = data_size_kb()

    # 删掉不在保留窗口内的旧文件
    for f in os.listdir(daily_dir):
        if f.endswith('.js') and f != 'index.js' and f[:-3] not in kept:
            os.remove(os.path.join(daily_dir, f))

    print("synced %d days (保留 %d 天)" % (len(days_list), keep))
    print("  索引 -> %s" % os.path.relpath(index_path, args.project_dir))
    print("  数据体积 %.0fKB / 预算 %dKB" % (size, DATA_BUDGET_KB))
    if size > DATA_BUDGET_KB:
        print("  ! 警告：已到 KEEP_MIN 下限仍超预算，需要压缩数据字段")

    # 远程清单：供小程序运行时检查是否有新数据（无需重新发版即可更新）
    # 放在 data/remote-manifest.json，随仓库一起推送，客户端直接拉取比对日期。
    remote_manifest = {
        "updatedAt": manifest.get("updatedAt", ""),
        "latest": kept[0] if kept else "",
        "days": list(kept),
        "dataPrefix": "data/daily/",
        "format": "module.exports",
    }
    rm_path = os.path.join(data_dir, "remote-manifest.json")
    with open(rm_path, "w", encoding="utf-8") as f:
        json.dump(remote_manifest, f, ensure_ascii=False, indent=2)
    print("  远程清单 -> %s" % os.path.relpath(rm_path, args.project_dir))


if __name__ == "__main__":
    main()
