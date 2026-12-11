# 涨停复盘速览 · 微信小程序

原生微信小程序，承载七段 v2.1 复盘报告。与网页版共享同一套每日快照，数据打包在本地，运行时不请求任何接口。

## 页面结构

| 页面 | 覆盖章节 | 包 | 说明 |
| --- | --- | --- | --- |
| `pages/index/index` | 首页 | 主包 | 当日盘面概览 + 历史快照列表 + 入口 |
| `pages/daily/daily` | §1 §2 | 主包 | 市场结构与盘面概览、主线表、分页入口 |
| `pages/pool/pool` | §3 | 主包 | 涨停池全表，支持搜索与筛选（连板/深度/ST） |
| `pages/picks/picks` | §7 | 主包 | 优选三只：入选理由、风险、操作建议、核对清单 |
| `pages/lhb/lhb` | §4 | 主包 | 涨停池龙虎榜，买卖席位结构 |
| `pages/review/review` | §5 | 主包 | 上一交易日涨停池次日收盘复核 |
| `pkg-analysis/pages/tech/tech` | §6 | 分包 | 技术形态深度，折叠卡片承载五段结构与次日建议 |
| `pkg-analysis/pages/stock/stock` | 个股详情 | 分包 | 关键数据、催化与证伪、技术小节 |

底部 tabBar：速览 / 涨停池 / 优选 / 复核。

## 为什么分包

主包上限 2MB。15 个交易日的快照全放主包时约 1672KB（占 82%），加上后续功能迭代必然超限。

微信硬规则：**主包不能 require 分包内的文件，但分包可以 require 主包**。所以只有「仅被分包页面使用」的数据才能移入分包：

- `tech`（技术小节正文）与 `detail`（催化/证伪长文本）只被技术深度页与个股详情页使用 → 移入 `pkg-analysis`
- `pool` / `lhb` 同时被主包页与分包页使用 → 必须留在主包

拆分后：**主包 770KB（38%）、分包 815KB（40%）**。`app.json` 已配 `preloadRule`，进入首页即预下载分包。

新增功能时的判断口径：**只要该功能会被主包页面使用，其数据就必须留在主包。** `scripts/check-local.py` 已加入「主包不得引用分包文件」的反向检查。

## 交易日时间轴

`components/date-strip` 是横向滚动的交易日选择器，对应网页版的时间轴。

切换日期**不走跳转**，而是原地重载：

```
date-strip change → dates.switchDate(date)
  → wx.setStorageSync('review_date', date)
  → 当前页 reloadDate(date) → loadDate(date) → 重新取数
```

原因：微信规定 tabBar 页面只能用 `switchTab`（且不带 query），非 tabBar 页不能用 `redirectTo` 跳到 tabBar 页。统一用跳转必然在某一类页面上报错。

**新增页面时必须实现 `reloadDate`**，否则会退回到跳转分支而报错。

## 数据流

快照由网页版归档脚本产出，小程序通过同步脚本转换并按包拆分：

```
a-share-limitup-review/web/data/manifest.js              （源）
        ↓ scripts/sync-snapshots.py
主包   data/core/<日期>.js         → data/index.js
      meta / pool / prev / picks / pickMeta / lhb / themes
分包   pkg-analysis/data/<日期>.js → pkg-analysis/data/index.js
      tech / detail
```

两个索引模块结构相同：惰性 `require`（函数体内 require）+ 运行时缓存，`get(date)` 取正文，`summary(date)` 只取轻量摘要不触发正文解析。

每次网页版归档新交易日后重跑：

```bash
python scripts/sync-snapshots.py \
  --web-dir "C:/Users/Administrator/.workbuddy/skills/a-share-limitup-review/web"
```

## 外链在小程序内如何打开

微信的平台限制（已核实官方文档）：

- `web-view` 的 `src` 仅支持关联的**公众号文章**；其它网页需在小程序管理后台配置业务域名并验证归属
- **个人类型的小程序暂不支持使用 web-view**

所以外部新闻链接无法在小程序内直接打开，唯一可行路径是**复制链接 → 到浏览器查看**。本项目的处理：

| 层 | 做法 |
| --- | --- |
| `utils/format.js` `copyLink` | 兼容 event 对象与字符串两种传参（`bindtap` 传的是 event，不是 URL）；`data` 强制转 string |
| 能力检测 | `typeof wx.setClipboardData !== 'function'` 时降级为 `wx.showModal` 展示链接全文 |
| 失败兜底 | `setClipboardData` 的 `fail` 回调同样降级为弹窗 |
| 一键复制 | daily / picks 页提供「复制本页全部外链」，把当天外链去重后拼成文本一次性复制 |

新增链接交互时请统一走 `utils/format.js`，不要在页面里直接调用 `wx.setClipboardData`。

## 性能设计

| 手段 | 效果 |
| --- | --- |
| 快照惰性 require | 启动只解析索引，切换到某天才加载那一天 |
| 列表分页 | 首屏 20 项，上拉增量；`utils/list.js` |
| 正文按需渲染 | 技术卡折叠时只带标题，展开才装载正文，收起清空 |
| pool/detail 拆分 | 列表页不带催化/证伪长文本 |
| 主包/分包拆分 | 主包体积减半 |

首屏 setData 全部 < 8KB（微信建议单次 < 256KB）。

## 本地校验

```bash
python scripts/check-local.py
```

覆盖：JSON 合法性、页面四件套、组件注册、tabBar 图标与页面指向、**分包结构与主包不得引用分包文件**、浏览器 API 泄漏、require 路径、WXML 事件绑定与实现对应、主包/分包快照字段完整性与日期一致性。

## 打开方式

微信开发者工具「导入项目」选择本目录（`appid` 为 `touristappid`，体验号模式，无需自备 AppID）。
在 WorkBuddy 内已生成应用卡，点击即可预览。

## 免责

以上为公开信息整理与情景推演，不构成投资建议；市场有风险，决策自负。
