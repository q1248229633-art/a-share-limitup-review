# 数据契约与取数方法

本文约定工作目录中的中间 JSON。`<date>` 一律为不带连字符的 `YYYYMMDD`（如 `20261208`）；报告正文用 `YYYY-MM-DD`。

## 1. 文件清单

| 文件 | 结构 | 说明 |
| --- | --- | --- |
| `pipeline_pool.json` | list[dict] | 主口径涨停池。字段：`code`,`name`,`secid`,`in_ifind`,`in_em`,`lbc`,`fund`,`amount`,`hs`,`hybk`,`fbt`,`lbt`,`zbc`,`p`,`ltsz` |
| `zt_<date>.json` | dict | 东财涨停池原始：`{tc, qdate, pool:[{c,n,p,zdp,amount,ltsz,hs,lbc,fbt,lbt,fund,zbc,hybk,zttj}]}`。注意 `qdate` 可能不是实际数据日期，以行情日期为准 |
| `pipeline_funds_<date>.json` | dict[code] | `{name, fflow:[ "YYYY-MM-DD,主力净流入,小单,中单,大单,超大单,...", ... ], kline:[]}`。取每行第 2 个字段（索引 1）为主力净流入，单位元 |
| `pipeline_seal_<date>.json` | dict[code] | `{name, minutes, first_seal_min, sealed_minutes, open_minutes, seal_ratio_pct, sealed_at_close, sealed_turnover}` |
| `t<date>_lhb.json` | list[dict] | 龙虎榜汇总：`SECURITY_CODE`,`BILLBOARD_NET_AMT` 等 |
| `t<date>_seats_buy.json` / `t<date>_seats_sell.json` | list[dict] | 买卖前五席位：`SECURITY_CODE`,`BUY`/`SELL`,`OPERATEDEPT_NAME` |
| `pipeline_ann_summary.json` | dict[code] | `{key:[{title,date,url}], ...}`；公告窗口约 T-10～T+1 |
| `pipeline_meta.json` | dict | `{no_ann:[code], only_ifind:[code], only_em:[code]}` |
| `next_day_<date>.json` | list[dict] | 上一交易日涨停池今日收盘：`证券代码`,`证券简称`,`最新价`,`涨跌幅`,`成交额`,`换手率` |
| `deep_tech_list.json` | list[dict] | `[{code,name}, ...]`，§6 深度技术名单 |
| `kline_close_<date>.json` | dict[code][YYYYMMDD] | iFinD 日线收盘价，脚本产出 |
| `tech_calc_<date>.json` | dict[code] | 自算指标：`n,ma5,ma10,ma20,ma60,hi20,lo20,hi60,lo60,chg5,chg10,chg20,chg60,last,prev,new20,new60` |
| `tech_<date>.json` | dict[code] | iFinD 技术字段：OHLC、`MA简单移动平均`、量比、换手率、KDJ、MACD-DIFF/DEA/MACD、创历史新高、区间最长涨停天数。**仅作形态辅助，MA 周期不可信** |

## 2. 主要接口

### 2.1 iFinD（通过 `ifind-finance-data` skill）

调用入口：`node <ifind-skill>/scripts/call-node.js`，服务 `stock`，工具示例：

- 涨停选股：`search_stocks`（一次最多列 100 只明细，但 `selectedSecuritiesCount` 为真实家数；必须分板块/ST 分批查询再合并）
- 行情/指数/技术：`get_stock_performance`
- 分钟封板：`stock_highfreq_quotes(data_mode='highfreq', interval=1, indicators='收盘价,成交额')`，返回 10 只 ×241 分钟长表，可逐分钟比对涨停价算封板率/开板分钟
- 日线收盘价：`get_stock_performance`，查询写法「A、B 2026-08-20至2026-12-08每个交易日的收盘价」

并发限制：免费版约 2 次/秒；脚本串行并在每次调用后 `sleep(800)`。曾触发 429 额度提示，批量任务分批执行。

### 2.2 东方财富公开接口（补充）

- 涨停池：`push2ex.eastmoney.com/getTopicZTPool`，按代码去重
- 资金流：`push2his.eastmoney.com/api/qt/stock/fflow/daykline/get`
- 龙虎榜：`RPT_DAILYBILLBOARD_DETAILSNEW`、`RPT_BILLBOARD_DAILYDETAILSBUY/SELL`
- 公告：`np-anotice-stock.eastmoney.com/api/security/ann`
- 两融：`RPTA_WEB_RZRQ_GGMX`
- 分钟趋势：`push2his.eastmoney.com/api/qt/stock/trends2`

东财连接不稳定，Python `requests`/`urllib` 与 PowerShell `Invoke-WebRequest` 均可能返回 `Remote end closed connection without response`。失败时按契约标「未核实」，不要重试风暴。

## 3. 单位换算

- iFinD 资金查询不同批次可能混用「亿元」与「万元」，按表头换算，并与东财 `PRIME_INFLOW` 交叉校验（比值 0.2~5 视为同量级）。
- `pipeline_funds` 的 `fflow` 灰度值为**元**，展示时除以 `1e8` 得亿元。
- 东财 `p` 为价格 ×1000；`ltsz` 为元；`fund` 为元。
- 均线/高低点由自算脚本统一为元；区间涨幅为百分数。

## 4. 交易日与日期

- 取数跳过周末与非交易日；「近 3 个交易日」按真实交易日序列，不是自然日。
- iFinD 日线接口会在周末返回重复前值，计算均线前必须过滤 `weekday()<5`。
- `next_day_<date>.json` 必须是收盘后快照；未收盘整表标「待收盘补录」。

## 5. 生成 DEEP_TECH 的规则

按优先级去重合并：

1. 当日所有连板股（`lbc>=2`）
2. §3 封成质量「差」或开板分钟最长的前 5 只
3. §2 每条主线龙头/中军（每主线 ≤2 只）
4. 用户点名代码

典型规模 25–30 只。名单外个股不得出现在 §6 小节。

## 6. 配置 `config.json`

`build_report.py` 需要一份当日配置，字段示例：

```json
{
  "date": "2026-12-08",
  "market": {
    "zt_count": 110,
    "dt_count": 10,
    "broken_count": 25,
    "seal_rate": "81%",
    "amount": "1.56 万亿，缩量 166 亿",
    "indices": "3639.59 (+1.08%) / 10768.18 (+1.59%) / 2335.84 (+1.51%)",
    "ladder": "最高 4 板 1 只；3 板 3 只；2 板 9 只；首板 95 只",
    "promotion": "40%",
    "updown": "超 5200 只上涨",
    "structure_judgement": "……（1–2 句可证伪判断）",
    "footnote": "……（口径冲突、ST、缺口说明）"
  },
  "links": {
    "cls": "https://www.cls.cn/detail/2556317",
    "stcn": "https://stcn.com/article/detail/4371815.html"
  },
  "theme_rows": [
    ["机器人 / 物理AI", 16, "海天瑞声、新坐标、祥明智能", "驱动（含链接）", "C", "证伪"]
  ],
  "theme_map": {
    "机器人/物理AI": ["海天瑞声", "新坐标"]
  },
  "section7": {
    "intro": "评选规则说明与取舍",
    "picks": [
      {
        "code": "603112", "name": "华翔股份",
        "why": "……", "risks": ["……", "……"],
        "operation": "……", "checklist": ["……", "……"]
      }
    ],
    "summary": "今日总评"
  }
}
```

主线归属、驱动、证伪与三只优选必须由执行 Agent 基于当日数据判断后写入配置，脚本只负责组装与算术。
