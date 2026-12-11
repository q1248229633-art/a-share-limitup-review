// 由 scripts/sync-snapshots.py 生成，请勿手工编辑
//
// 性能说明：每日快照放在 loader 的函数体内 require，属于惰性求值。
// 小程序启动时只解析 index.js 本身，用户切到某一天时才加载那一天的模块，
// 避免一次性解析全部快照（实测 391KB 全量解析 → 按需后单日 60~170KB）。
//
// 主包数据：全部页面共用。
const days = [
  '2026-12-11',
  '2026-12-10',
  '2026-12-09',
  '2026-12-08',
  '2026-12-07',
]

// 静态映射：require 路径必须是字面量，交给打包器静态分析
const loaders = {
  '2026-12-11': function () { return require('./daily/2026-12-11.js'); },
  '2026-12-10': function () { return require('./daily/2026-12-10.js'); },
  '2026-12-09': function () { return require('./daily/2026-12-09.js'); },
  '2026-12-08': function () { return require('./daily/2026-12-08.js'); },
  '2026-12-07': function () { return require('./daily/2026-12-07.js'); },
}

// 摘要：只保留首页时间轴需要的极小字段，不含正文
const summaries = {
  "2026-12-11": {
    "zt": 61,
    "dt": 12,
    "seal": "79%（财联社口径）",
    "amount": "1.71 万亿，放量 469 亿（iFinD 指数成交金额合计 17061.91 亿；财联社口径 1.71 万亿）"
  },
  "2026-12-10": {
    "zt": 60,
    "dt": 6,
    "seal": "66%（财联社口径）",
    "amount": "1.67 万亿，放量 2455 亿（iFinD 16672.76 亿 vs 前日 14218.22 亿）"
  },
  "2026-12-09": {
    "zt": 55,
    "dt": 11,
    "seal": "72%",
    "amount": "1.42 万亿，缩量 1359 亿（iFinD 指数成交额 14218.22 亿 vs 前日 15577.41 亿）"
  },
  "2026-12-08": {
    "zt": 110,
    "dt": 10,
    "seal": "81%",
    "amount": "1.56 万亿，缩量 166 亿"
  },
  "2026-12-07": {
    "zt": "51",
    "dt": "49",
    "seal": "未核实",
    "amount": "1.57 万亿"
  }
}

// 运行时缓存：同一天只解析一次
const cache = {}

module.exports = {
  updatedAt: "2026-12-11 17:41:08",
  keep: 5,
  latest: "2026-12-11",
  days,
  summaries,
  get: function (date) {
    if (!date || !loaders[date]) return null
    if (!cache[date]) {
      var raw = loaders[date]()
      cache[date] = raw && raw.default ? raw.default : raw
    }
    return cache[date]
  },
  // 只取摘要，不加载正文，用于首页时间轴渲染
  summary: function (date) {
    return summaries[date] || null
  }
}
