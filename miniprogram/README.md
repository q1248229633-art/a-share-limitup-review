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
| `pages/tech/tech` | §6 | 技术形态深度，折叠卡片承载五段结构与次日建议 |
| `pages/stock/stock` | 个股详情 | 关键数据、催化与证伪、技术小节 |

底部 tabBar：速览 / 涨停池 / 优选 / 复核。

## 体积控制

主包上限 2MB。15 个交易日的快照全放主包约 1.5MB，安全。

`scripts/sync-snapshots.py` 内置**体积守卫**：数据超过 `DATA_BUDGET_KB = 1500`
就自动缩短保留的交易日数（最少 `KEEP_MIN = 3` 天），保证主包永远不会超限，
不需要人工干预。

> 曾尝试用分包把主包压到 774KB，但分包页路由注册会失败（报「未找到页面」，
> 根因是 `lazyCodeLoading` 与分包共存）。**已撤回分包，全部页面在主包。**
> 详见《小程序项目档案》「关键约定三：不要引入分包」。

## 数据自动更新（自建服务器方案）

服务器部署的完整步骤见 **[scripts/server/README.md](scripts/server/README.md)**。

小程序代码包一旦发布就是固定的，光靠打包无法做到"新复盘自动出现"。本项目用**运行时远程更新**解决：

```
小程序启动 → 拉 data/remote-manifest.json → 比对本地日期
           → 下载缺失日期的 .js → 写入本地缓存 → 提示用户查看
```

- **缓存优先**：`store.get(date)` 先读缓存，没有才回退包内数据
- **离线可用**：网络失败静默降级，继续用包内数据，不影响任何功能
- **双源回退**：`raw.githubusercontent.com` 与 `cdn.jsdelivr.net`，任一通即可
- **不 eval**：每日数据是 `module.exports = {...}` 格式，客户端切片后 `JSON.parse`

> 正式发布需在微信后台把用到的域名加入 **request 合法域名** 白名单。
> 开发者工具可在「详情 → 本地设置 → 不校验合法域名」勾选后直接调试。
>
> **推荐：把数据托管到自己的腾讯云服务器**（域名需已 ICP 备案 + HTTPS）。
> GitHub 镜像作为兜底保留。数据源地址统一在 `utils/config.js` 配置：
>
> ```js
> var SERVER_BASE = 'https://data.example.com/data/';   // 自建服务器优先
> ```
>
> 日常发布只需一条命令：
>
> ```bash
> python scripts/deploy-data.py --host user@1.2.3.4 --remote-root /var/www/zt-review/data
> ```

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
a-share-limitup-review/web/data/manifest.js     （源）
        ↓ scripts/sync-snapshots.py
data/daily/<日期>.js  →  data/index.js
meta / pool / detail / themes / lhb / prev / tech / picks
```

两个索引模块结构相同：惰性 `require`（函数体内 require）+ 运行时缓存，`get(date)` 取正文，`summary(date)` 只取轻量摘要不触发正文解析。

每次网页版归档新交易日后重跑：

```bash
python scripts/sync-snapshots.py \
  --web-dir "C:/Users/Administrator/.workbuddy/skills/a-share-limitup-review/web"
```

## 性能设计

| 手段 | 效果 |
| --- | --- |
| 快照惰性 require | 启动只解析索引，切换到某天才加载那一天 |
| 列表分页 | 首屏 20 项，上拉增量；`utils/list.js` |
| 正文按需渲染 | 技术卡折叠时只带标题，展开才装载正文，收起清空 |
| pool/detail 拆分 | 列表页不带催化/证伪长文本 |
| 体积守卫 | 数据超预算自动缩短保留天数，永不超 2MB |

首屏 setData 全部 < 8KB（微信建议单次 < 256KB）。

## 本地校验

```bash
python scripts/check-local.py
```

覆盖：JSON 合法性、页面四件套、组件注册、tabBar 图标与页面指向、浏览器 API 泄漏、require 路径、WXML 事件绑定与实现对应、快照字段完整性与日期一致性、`routes.js` 与 `app.json` 一致性。

## 打开方式

微信开发者工具「导入项目」选择本目录（`appid` 为 `touristappid`，体验号模式，无需自备 AppID）。
在 WorkBuddy 内已生成应用卡，点击即可预览。

## 免责

以上为公开信息整理与情景推演，不构成投资建议；市场有风险，决策自负。
