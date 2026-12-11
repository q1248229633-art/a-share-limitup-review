// 交易日工具：列表构造、日期解析、日期切换。
//
// 跳转限制（微信硬规则）：
//   - tabBar 页面不能用 redirectTo / navigateTo 跳转，只能 switchTab；
//   - switchTab 不支持携带 query 参数。
// 因此切换日期的策略是「原地重载」：先把日期写入 storage，再让当前页面
// 自己实现 reloadDate(date) 重新取数；非 tabBar 页面才用 redirectTo 带参数。
var store = require('./store.js');

var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

// 与 app.json 的 tabBar.list 保持一致
var TAB_PAGES = [
  'pages/index/index',
  'pages/pool/pool',
  'pages/picks/picks',
  'pages/review/review'
];

function weekday(date) {
  var d = new Date(date + 'T00:00:00');
  var w = d.getDay();
  return isNaN(w) ? '' : WEEK[w];
}

// 时间轴数据：倒序（最新在前）
function stripData(current) {
  return store.days().map(function (date) {
    return {
      date: date,
      short: date.slice(5),
      weekday: weekday(date)
    };
  });
}

// 解析并兜底日期：优先 URL 参数，其次本地存储，最后最新交易日
function resolveDate(options) {
  var opts = options || {};
  var q = opts.query || {};
  var stored = '';
  try { stored = wx.getStorageSync('review_date') || ''; } catch (e) { stored = ''; }
  var days = store.days();
  var fallback = days.length ? days[0] : '';
  var candidate = q.date || stored || fallback;
  if (!store.get(candidate)) {
    candidate = fallback;
  }
  if (candidate) {
    try { wx.setStorageSync('review_date', candidate); } catch (e) { }
  }
  return candidate;
}

function currentRoute() {
  var pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  if (!pages.length) return '';
  return pages[pages.length - 1].route || '';
}

function isTabPage(route) {
  return TAB_PAGES.indexOf(route) >= 0;
}

// 切换交易日：存本地 → 当前页原地重载（tabBar 页绝不走 redirectTo）
function switchDate(date, opts) {
  if (!date || !store.get(date)) return;
  try { wx.setStorageSync('review_date', date); } catch (e) { }

  var options = opts || {};
  var route = currentRoute();

  // 首选：让当前页自己处理（最稳，tabBar 与非 tabBar 通用）
  var pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  var current = pages.length ? pages[pages.length - 1] : null;
  if (current && typeof current.reloadDate === 'function') {
    current.reloadDate(date);
    return;
  }

  // 兜底：非 tabBar 页用 redirectTo 带 query 重载
  if (!isTabPage(route)) {
    var url = options.url || ('/' + route);
    wx.redirectTo({ url: url + (url.indexOf('?') > 0 ? '&' : '?') + 'date=' + date });
    return;
  }

  // tabBar 页且页面未实现 reloadDate：switchTab 回自己（靠 storage 传日期）
  wx.switchTab({ url: '/' + route });
}

module.exports = {
  weekday: weekday,
  stripData: stripData,
  resolveDate: resolveDate,
  switchDate: switchDate,
  isTabPage: isTabPage,
  TAB_PAGES: TAB_PAGES
};
