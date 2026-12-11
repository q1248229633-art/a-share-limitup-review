// 本地快照数据层。新增交易日后运行 scripts/sync-snapshots.py 即可。
//
// 性能：db.get(date) 为惰性加载——首次取用某一天时才解析那一天的快照模块；
// db.summary(date) 只读轻量摘要，完全不触碰正文，适合首页时间轴等只需要数字的场景。
//
// 数据来源有两层：
//   1) 运行时缓存（utils/remote.js 下载的新交易日数据）—— 优先级最高，
//      这样新复盘归档后无需重新发版即可看到；
//   2) 包内数据（data/daily/*.js）—— 兜底，保证离线可用。
var db = require('../data/index.js');
var remote = require('./remote.js');

// 交易日列表，由新到旧。
// data/index.js 里的 days 数组本身就是新→旧（由 sync-snapshots.py 按 manifest 顺序生成），
// 这里不要再 reverse，否则会反转两次变成旧→新，导致首页 latestDate 指向最旧的一天。
function days() {
  var list = db.days.slice();
  // 合并缓存里的新交易日，保持新→旧
  try {
    var cached = wx.getStorageSync('zt_remote_manifest');
    if (cached && cached.days) {
      cached.days.forEach(function (d) {
        if (list.indexOf(d) < 0) list.unshift(d);
      });
    }
  } catch (e) { }
  return list;
}

function get(date) {
  var cached = remote.getCached(date);
  if (cached) return cached;
  return db.get(date);
}

function summary(date) {
  var cached = remote.getCached(date);
  if (cached && cached.meta && cached.meta.market) {
    var m = cached.meta.market;
    return { zt: m.zt_count, dt: m.dt_count, seal: m.seal_rate, amount: m.amount };
  }
  return db.summary(date);
}

function latest() {
  return get(days()[0]);
}

module.exports = {
  days: days,
  get: get,
  summary: summary,
  latest: latest,
  updatedAt: db.updatedAt
};
