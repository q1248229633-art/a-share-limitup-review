// 交易日工具：列表构造、日期透传、页面跳转。
var store = require('./store.js');

var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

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

// 切换交易日：存本地 + 按需跳转/重载
function switchDate(date, opts) {
  if (!date || !store.get(date)) return;
  try { wx.setStorageSync('review_date', date); } catch (e) { }
  var options = opts || {};
  var pages = getCurrentPages();
  var current = pages.length ? pages[pages.length - 1].route : '';
  if (options.reload) {
    if (current) {
      wx.redirectTo({ url: '/' + current + (current.indexOf('?') > 0 ? '&' : '?') + 'date=' + date });
    }
    return;
  }
  if (options.url) {
    wx.redirectTo({ url: options.url + (options.url.indexOf('?') > 0 ? '&' : '?') + 'date=' + date });
  }
}

module.exports = { weekday: weekday, stripData: stripData, resolveDate: resolveDate, switchDate: switchDate };
