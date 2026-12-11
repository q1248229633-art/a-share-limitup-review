// 本地快照数据层。新增交易日后运行 scripts/sync-snapshots.py 即可。
//
// 性能：db.get(date) 为惰性加载——首次取用某一天时才解析那一天的快照模块；
// db.summary(date) 只读轻量摘要，完全不触碰正文，适合首页时间轴等只需要数字的场景。
var db = require('../data/index.js');

function days() {
  return db.days.slice().reverse();
}

function get(date) {
  return db.get(date);
}

function summary(date) {
  return db.summary(date);
}

function latest() {
  return db.get(db.latest);
}

module.exports = {
  days: days,
  get: get,
  summary: summary,
  latest: latest,
  updatedAt: db.updatedAt
};
