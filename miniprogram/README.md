# 涨停复盘 · 微信小程序

原生微信小程序，承载七段 v2.1 复盘报告。与网页版共享同一套每日快照。

## 页面结构

| 页面 | 覆盖章节 | 说明 |
| --- | --- | --- |
| `pages/index/index` | 首页 | 当日盘面概览 + 历史快照列表 + 入口 |
| `pages/daily/daily` | §1 §2 | 市场结构与盘面概览、主线表、分页入口 |
| `pages/pool/pool` | §3 | 涨停池全表，支持搜索与筛选（连板/深度/ST） |
| `pages/picks/picks` | §7 | 优选三只：入选理由、风险、操作建议、核对清单 |
| `pages/tech/tech` | §6 | 技术形态深度，折叠卡片承载五段结构与次日建议 |
| `pages/lhb/lhb` | §4 | 涨停池龙虎榜，买卖席位结构 |
| `pages/review/review` | §5 | 上一交易日涨停池次日收盘复核 |
| `pages/stock/stock` | 个股详情 | 关键数据、催化与证伪、技术小节 |

底部 tabBar：速览 / 涨停池 / 优选 / 复核。

## 交易日时间轴

`components/date-strip` 是横向滚动的交易日选择器，对应网页版的时间轴。切换后写入 `wx.setStorageSync('review_date')`，各页面 `onShow` 时读取并刷新；tabBar 页面用 `redirectTo` 重载当前页保持状态。

## 数据流

快照由网页版归档脚本产出，小程序通过同步脚本转换：

```
a-share-limitup-review/web/data/manifest.js      （源）
        ↓ scripts/sync-snapshots.py
data/index.js  →  data/daily/<日期>.js             （小程序本地模块）
```

每次网页版归档新交易日后重跑：

```bash
python scripts/sync-snapshots.py \
  --web-dir "C:/Users/Administrator/.workbuddy/skills/a-share-limitup-review/web"
```

数据打包在本地，**不依赖网络、不调用任何行情接口**，因此小程序打开速度与接口配额都无关。

## 本地校验

```bash
python scripts/check-local.py
```

覆盖：JSON 合法性、页面四件套、组件注册、tabBar 图标与页面指向、浏览器 API 泄漏、require 路径、WXML 事件绑定与实现对应、快照字段完整性与日期一致性。

## 打开方式

微信开发者工具「导入项目」选择本目录（`appid` 为 `touristappid`，即体验号模式，无需自备 AppID）。
在 WorkBuddy 内已生成应用卡，点击即可预览。

## 免责

以上为公开信息整理与情景推演，不构成投资建议；市场有风险，决策自负。
