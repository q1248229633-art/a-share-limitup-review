# A股涨停复盘 · 七段 v2.1 Skill

把交易日收盘后的涨停池、资金流、封板结构、龙虎榜、公告与日线技术数据，汇总成一份固定七段的 Markdown 复盘稿。面向 WorkBuddy Agent 使用，也可作为独立脚本流水线参考。

核心纪律：**主口径统一 iFinD；不编造、不承诺收益、不写精确情景概率；证据必须可点击；§6 给可执行但可证伪的次日观察，§7 只选三只并写清前提与失效条件。**

## 小程序版

`miniprogram/` 是原生微信小程序，与网页版共享同一套每日快照（数据打包在本地，打开不调用任何行情接口）：

- 8 个页面覆盖七段全部内容：速览 / 当日速览 / 涨停池 / 优选 / 技术深度 / 龙虎榜 / 次日复核 / 个股详情
- 底部 tabBar：速览 · 涨停池 · 优选 · 复核
- `components/date-strip` 横向交易日时间轴，对应网页版时间轴
- `scripts/sync-snapshots.py` 把网页版快照转成本地模块；`scripts/check-local.py` 做静态校验

详见 `miniprogram/README.md`。

## 网页版

`web/` 提供把七段报告转成可筛选、可下钻的响应式单页阅读器（纯静态，无构建、无后端）：

- `web/index.html` — 七段锚点导航 + 交易日时间轴
- `web/styles.css` — 设计 token、移动优先响应式、深浅色主题
- `web/app.js` — 全池搜索/筛选/排序、个股详情抽屉、技术卡折叠、时间轴切换、主题切换
- `web/data/manifest.js` — 快照索引（列出可用交易日）
- `web/data/daily/<日期>.js` — 每个交易日一份完整快照
- `web/DESIGN.md` — 设计系统与 WCAG 2.2 AA 检查清单

直接用浏览器打开 `web/index.html` 即可预览。

### 快照归档与 15 日滚动窗口

数据每天取一次、落盘成快照，网页只读快照，**因此 iFinD 调用量恒定为每天一次**。

```bash
# 生成当日快照 + 更新索引 + 自动淘汰超出 15 个交易日的旧快照
python scripts/archive_snapshot.py --date 2026-12-08 \
  --data-dir <复盘数据目录> \
  --report examples/2026-12-08/涨停复盘_七段v21_2026-12-08.md \
  --config examples/2026-12-08/config.json \
  --web-dir web --keep 15
```

规则：

- 快照存为 `.js`（非 `.json`）——纯静态站以 `file://` 打开时 `fetch` 本地文件会被浏览器拦截，动态插入 `<script>` 标签则可正常加载。
- 快照挂到 `window.REVIEW_STORE[日期]`，前端按需加载，切换日期不重复请求数据源。
- 淘汰以 **daily 目录的实际文件**为准，manifest 仅作索引；manifest 丢失或重置不会产生孤儿文件。
- 保留窗口按**交易日**计：每日归档时插入新的一天，自动删除最旧的一天。

## 示例

`examples/2026-12-08/` 是一份完整实盘样例：

- `config.json` — 当日配置（市场概览、媒体链接、主线表、优选三只）
- `涨停复盘_七段v21_2026-12-08.md` — 成品报告（791 行，110 只全池 + 28 只技术深度 + 3 只优选）

## 安装

```bash
# 复制到用户级 skill 目录
cp -r a-share-limitup-review ~/.workbuddy/skills/
```

依赖：

1. WorkBuddy 的 `ifind-finance-data` skill，且其 `config/mcp_config.json` 已配置有效授权（令牌不要提交到仓库）。
2. Python 3、Node.js。
3. 东方财富公开接口作补充；连接不稳定时按契约标「未核实」。

## 使用

触发语示例：「帮我做今天的涨停复盘」「按七段提示词生成今日复盘」「从涨停池挑三只给次日操作建议」。

手工流水线：

```bash
# 1. 抓深度标的日线收盘价（iFinD，每批 2 只分两段，单次上限 100 行）
node scripts/fetch_klines.js --date 20261208 --data-dir <dir> --ifind-root ~/.workbuddy/skills/ifind-finance-data

# 2. 自算 MA5/10/20/60、阶段高低点、区间涨幅（自动剔除周末重复值）
python scripts/calc_tech.py --date 20261208 --data-dir <dir>

# 3. 按当日数据填写 config.json（格式见 examples/2026-12-08/config.json）

# 4. 生成报告
python scripts/build_report.py --date 2026-12-08 --data-dir <dir> --config config.json --output report.md

# 5. 发稿前自检
python scripts/validate_report.py --file report.md
```

## 输出结构

| 章节 | 内容 |
| --- | --- |
| §1 | 市场结构与盘面概览（可证伪结构判断 + 盘面表 + 口径脚注） |
| §2 | 主线表（家数、代表股、驱动、确认度、证伪） |
| §3 | 涨停池总表（全池资金/封板/深度摘要合并为一张主表） |
| §4 | 涨停池内龙虎榜（席位结构折叠、机构派发识别） |
| §5 | 上一交易日涨停池次日收盘复核 |
| §6 | 技术形态深度（DEEP_TECH 28 只左右，每只 15–25 行，含五要素可执行建议） |
| §7 | 优选三只（入选理由、风险、操作条件、核对清单、总评） |

## 目录

```
a-share-limitup-review/
├── SKILL.md                     # 触发条件、工作流、口径与合规红线
├── references/
│   ├── prompt-v21.md            # 七段 v2.1 完整提示词与自检清单
│   ├── data-contract.md         # JSON 契约、接口、单位换算、config 格式
│   └── pitfalls.md              # 已验证接口陷阱与处理方式
├── scripts/
│   ├── fetch_klines.js          # iFinD 批量日线收盘价
│   ├── fetch_tech_fields.js     # iFinD 批量技术字段（按列名匹配表头）
│   ├── fetch_prev_pool_review.js# 取上一交易日涨停池在今日的收盘表现
│   ├── calc_tech.py             # 自算技术指标
│   ├── build_report.py          # 七段报告组装器
│   ├── validate_report.py       # 发稿前结构合规自检
│   ├── build_deep_list.py       # 生成 DEEP_TECH 名单
│   ├── archive_snapshot.py      # 快照归档 + 15 日滚动淘汰
│   ├── backfill_snapshot.py     # 旧格式历史数据适配为 pipeline 格式
│   └── backfill_from_old_report.py # 从旧版报告提取 config
├── web/                         # 网页版阅读器（静态站）
│   ├── index.html / styles.css / app.js
│   ├── data/manifest.js         # 快照索引
│   ├── data/daily/<日期>.js     # 每日快照
│   ├── build_web_data.py        # 网页数据生成脚本
│   └── DESIGN.md                # 设计系统与无障碍清单
└── examples/
    ├── 2026-12-08/              # 实盘配置与成品报告
    └── 2026-12-07/              # 历史回补版本
```

## 为什么自算均线

iFinD 查询 MA5/MA10/MA20/MA60 时返回多张表，表头统一为「MA简单移动平均」且顺序不稳定，按查询顺序对应周期会生成错值（曾出现 MA5 低于 MA10）。因此改为抓取日线收盘价自行计算，并过滤接口夹带的周末重复值。详见 `references/pitfalls.md`。

## 免责声明

以上为公开信息整理与情景推演，不构成投资建议；市场有风险，决策自负。

## License

MIT
