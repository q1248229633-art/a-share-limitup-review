// 本地快照数据层。新增交易日后运行 scripts/sync-snapshots.py 即可。
var db = require('../data/index.js');

function days() {
  return db.days.slice().reverse();
}

function get(date) {
  return db.get(date);
}

function latest() {
  return db.get(db.latest);
}

module.exports = { days: days, get: get, latest: latest, updatedAt: db.updatedAt };
