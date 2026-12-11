// 由 scripts/sync-snapshots.py 生成，请勿手工编辑
const days = [
  '2026-12-10',
  '2026-12-09',
  '2026-12-08',
  '2026-12-07',
]

const stores = {
  '2026-12-10': require('./daily/2026-12-10.js'),
  '2026-12-09': require('./daily/2026-12-09.js'),
  '2026-12-08': require('./daily/2026-12-08.js'),
  '2026-12-07': require('./daily/2026-12-07.js'),
}

module.exports = {
  updatedAt: "2026-12-10 17:43:58",
  keep: 15,
  latest: "2026-12-10",
  days,
  stores,
  get: function (date) { return stores[date] || null }
}
