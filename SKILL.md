---
name: a-share-limitup-review
description: A股每日涨停复盘报告生成器（七段 v2.1）。当用户要求涨停复盘、涨停股分析、涨停池资金/封板/龙虎榜梳理、连板梯队与技术形态深度、次日操作建议、优选三只，或提到"按七段/精简提示词生成今日复盘"时触发。产出单份 Markdown，主口径为同花顺 iFinD，含全池主表、技术深度与条件化操作建议；强调数据诚实、证据可点、无收益承诺。
agent_created: true
---

# A股涨停复盘（七段 v2.1）

## Overview

把交易日收盘后的涨停池、资金流、封板结构、龙虎榜、公告与日线技术数据，汇总成一份固定七段的 Markdown 复盘稿。核心纪律：主口径统一用 iFinD；不编造、不承诺收益、不写精确情景概率；催化与证伪必须带可点击证据；§6 给可执行但可证伪的次日观察建议，§7 只选三只并写清前提与失效条件。

## When to use

- "帮我做今天/某日的涨停复盘"
- "按七段提示词生成今日复盘" / "按 v2.1 结构重做"
- "涨停股资金/封板/龙虎/技术形态深度分析"
- "从涨停池里挑三只给次日操作建议"

不要在盘中触发收盘复盘；若未收盘，整表标「待收盘补录」，禁止用盘中快照冒充收盘结论。

## Prerequisites

1. 已配置 `ifind-finance-data` skill 且其 `config/mcp_config.json` 含有效授权；本 skill 的取数脚本通过该 skill 的 `scripts/call-node.js` 调用 iFinD。
2. 工作目录可写，用于存放中间 JSON 与最终 Markdown。
3. 东方财富公开接口作补充（封单/换手/炸板/龙虎席位），但连接不稳定；失败时按数据契约标「未核实」，不要用编造值填充。

## Workflow

### Step 1 — 锁定交易日

把输入日期规范为 `YYYY-MM-DD`；判断是否为交易日（周末/节假日跳过）。全文只出现该交易日口径。

### Step 2 — 准备数据文件

在工作目录按 `references/data-contract.md` 准备下列 JSON（文件名固定）：

| 文件 | 内容 | 主要来源 |
| --- | --- | --- |
| `pipeline_pool.json` | 涨停池全名单（code/name/lbc/fund/hs/fbt/zbc/p/ltsz/hybk） | iFinD 选股 + 东财涨停池 |
| `pipeline_funds_<date>.json` | 每只 T-2/T-1/T 主力净流入 | iFinD 多主体查询 |
| `pipeline_seal_<date>.json` | 首封分钟、开板分钟、封板率、收盘是否封住 | iFinD 1 分钟行情 |
| `t<date>_lhb.json` / `t<date>_seats_buy.json` / `t<date>_seats_sell.json` | 龙虎榜与买卖席位 | 东财 datacenter |
| `pipeline_ann_summary.json` / `pipeline_meta.json` | 公告窗口摘要、无公告清单 | 东财公告接口 |
| `next_day_<date>.json` | 上一交易日涨停池在今日的收盘表现 | iFinD 收盘快照 |
| `deep_tech_list.json` | §6 深度技术标的清单 | 按 Step 4 规则生成 |

具体接口、字段顺序、单位换算与失败兜底见 `references/data-contract.md`。

### Step 3 — 自算技术指标（关键）

**不要直接用 iFinD 的 MA5/MA10/MA20/MA60 返回值**：其多表返回时表头统一为「MA简单移动平均」且顺序不稳定，直接按查询顺序对应周期会生成错误均线（例如 MA5 低于 MA10 的荒谬值）。

正确做法：

```bash
# 1) iFinD 批量抓收盘价（每批 2 只、分两段，单次最多 100 行）
node scripts/fetch_klines.js --data-dir <工作目录> --ifind-root <ifind-finance-data skill 路径>

# 2) 自算均线/高低点/区间涨幅（自动剔除周末重复值）
python scripts/calc_tech.py --data-dir <工作目录>
```

产出 `kline_close_<date>.json` 与 `tech_calc_<date>.json`。细节与踩坑见 `references/pitfalls.md`。

### Step 4 — 生成 DEEP_TECH 名单

按优先级去重合并：① 当日所有连板股（≥2 板）；② §3 封成质量「差」或开板分钟最长前 5；③ §2 每条主线龙头/中军（每主线 ≤2）；④ 用户点名代码。通常 25–30 只。名单外个股禁止写成 §6 技术小节。

### Step 5 — 生成七段报告

```bash
python scripts/build_report.py --date 2026-12-08 --data-dir <工作目录> --config <config.json> --output <输出.md>
```

`config.json` 提供市场概览数字、媒体证据链接、主线表与 §7 优选三只的文案。脚本只负责组装与算术，不负责判断；主线/优选必须基于当日数据人工（或由执行 Agent）确认后写入配置。

七段一级标题固定、顺序固定、不得增删。完整提示词见 `references/prompt-v21.md`，发稿前逐条对照其中的自检清单。

### Step 6 — 自检与交付

```bash
python scripts/validate_report.py --file <输出.md>
```

必须满足：7 个一级章节；§3 全池行数与主口径一致；§6 每只 15–25 行且含五要素；§7 恰 3 只（或如实不足并说明）；所有链接为完整 https；无「必涨/主升浪/保证收益/精确情景概率」；文末固定免责。

## Data-source rules

- **主口径**：iFinD 智能选股/涨停状态的收盘涨停股。与东财/财联社冲突时主表仍用 iFinD，差异只在 §1 脚注列对方家数与代码。
- **ST/\***：触及源内涨停价入池并单独标注，脚注写「ST 涨跌幅限制口径待业务确认」。
- **数字诚实**：取不到标「未核实」或「不可得」；北向个股逐日净买入制度性不可得；Level-2 逐笔无授权不做。
- **证据**：催化/证伪引用的事件、新闻、公告必须可点击 `[标题｜YYYY-MM-DD](https://完整URL)`；iFinD 无公网 URL 写「来源：iFinD（无公网链接）」。
- **确认度**：A=公告/权威事件直接对应；B=板块政策且业务贴合但无个股公告；C=联想/套利/标签冲突/已被公告证伪。无窗口公告不得 A；异动/风险提示/「无未披重大事项」一律 C；第三方 AI 涨停分析不得单独支撑 A。

## Compliance red lines

禁止：保证收益、「必涨/主升浪」、精确情景概率（如 55%/30%/15%）、把第三方 AI 分析当公告、把异常波动公告当利好（仅可用于证伪）、伪造链接或数据。

§6/§7 允许写可执行观察与操作建议，但必须同时写清前提与失效条件、禁止承诺收益；§7 必须声明「基于当日公开数据的情景推演」。§1–§5 只写事实，不散落买卖指令。

文末固定：`以上为公开信息整理与情景推演，不构成投资建议；市场有风险，决策自负。`

## Resources

- `references/prompt-v21.md` — 七段 v2.1 完整提示词与发稿前自检清单。生成报告前必读。
- `references/data-contract.md` — JSON 文件契约、接口路径、字段顺序、单位换算与取数命令。
- `references/pitfalls.md` — 已验证的接口陷阱与口径冲突处理（MA 表头、100 行上限、周末重复值、东财断连、资金单位、429 限额）。
- `scripts/fetch_klines.js` — iFinD 批量抓取收盘价。
- `scripts/calc_tech.py` — 自算均线、高低点、区间涨幅。
- `scripts/build_report.py` — 七段报告组装器。
- `scripts/validate_report.py` — 发稿前结构合规自检。
- `examples/` — 2026-12-08 实盘样例（配置与成品报告），可作格式参考，但不要复制其中结论到其他交易日。
