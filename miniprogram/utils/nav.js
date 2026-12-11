// 页面跳转封装：跳转前校验目标路由是否已注册，避免只报「未找到页面」这种无信息量的错。
var routes = require('./routes.js');

function go(path, query, onFail) {
  var url = path;
  if (query) {
    var qs = [];
    for (var k in query) {
      if (!Object.prototype.hasOwnProperty.call(query, k)) continue;
      if (query[k] === null || query[k] === undefined || query[k] === '') continue;
      qs.push(k + '=' + encodeURIComponent(query[k]));
    }
    if (qs.length) url += (url.indexOf('?') > 0 ? '&' : '?') + qs.join('&');
  }

  if (!routes.has(path)) {
    if (typeof wx.showToast === 'function') {
      wx.showToast({ title: '页面未注册：' + path, icon: 'none', duration: 2500 });
    }
    console.error('[ZT] 目标页面未注册:', path, '可用:', routes.ALL_ROUTES.join('|'));
    if (typeof onFail === 'function') onFail();
    return;
  }

  wx.navigateTo({
    url: url,
    fail: function (err) {
      console.error('[ZT] navigateTo 失败:', path, err && err.errMsg);
      if (typeof wx.showToast === 'function') {
        wx.showToast({ title: '打开失败，请重试', icon: 'none' });
      }
      if (typeof onFail === 'function') onFail();
    }
  });
}

module.exports = { go: go };
