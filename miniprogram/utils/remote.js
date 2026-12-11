// 远程数据更新：让新交易日的复盘无需重新发版即可出现在小程序里。
//
// 原理：
//   小程序包内的数据是「打包那一刻」的快照。新复盘归档后，如果只用打包方式，
//   必须重新上传发版才能看到。改为运行时拉取后：
//     启动 → 拉远程清单 → 比对本地已有日期 → 下载缺失的每日数据 → 写入本地缓存
//     页面读数据时优先用缓存，没有才回退到包内数据。
//
// 数据源（按顺序回退，任意一个通即可）：
//   https://raw.githubusercontent.com/<owner>/<repo>/main/miniprogram/data/...
//   https://cdn.jsdelivr.net/gh/<owner>/<repo>@main/miniprogram/data/...
//
// 注意：正式发布的小程序需要在微信后台把域名加入 request 合法域名白名单；
// 开发者工具可在「详情 → 本地设置 → 不校验合法域名」勾选后直接调试。
// 拉取失败一律静默降级，继续使用包内数据，保证离线可用。

var MANIFEST_URLS = [
  'https://raw.githubusercontent.com/q1248229633-art/a-share-limitup-review/main/miniprogram/data/remote-manifest.json',
  'https://cdn.jsdelivr.net/gh/q1248229633-art/a-share-limitup-review@main/miniprogram/data/remote-manifest.json'
];

var DAILY_URLS = [
  'https://raw.githubusercontent.com/q1248229633-art/a-share-limitup-review/main/miniprogram/data/daily/',
  'https://cdn.jsdelivr.net/gh/q1248229633-art/a-share-limitup-review@main/miniprogram/data/daily/'
];

var CACHE_PREFIX = 'zt_snap_';
var MANIFEST_CACHE = 'zt_remote_manifest';
var STATE_KEY = 'zt_remote_state';

// 缓存单日数据：小程序 storage 单 key 上限约 1MB，单日快照约 150KB，安全
function cacheKey(date) {
  return CACHE_PREFIX + date;
}

function getCached(date) {
  try {
    var raw = wx.getStorageSync(cacheKey(date));
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (e) {
    return null;
  }
}

function setCached(date, payload) {
  try {
    wx.setStorageSync(cacheKey(date), JSON.stringify(payload));
    return true;
  } catch (e) {
    return false;
  }
}

// 解析 module.exports = {...}; 形式的模块文件（不 eval，只做切片 + JSON.parse）
function parseModule(text) {
  if (!text) return null;
  var i = text.indexOf('=');
  if (i < 0) return null;
  var body = text.slice(i + 1).trim();
  if (body.charAt(body.length - 1) === ';') body = body.slice(0, -1);
  try {
    return JSON.parse(body);
  } catch (e) {
    return null;
  }
}

function request(url, cb) {
  if (typeof wx.request !== 'function') {
    cb(null, null);
    return;
  }
  wx.request({
    url: url,
    timeout: 12000,
    success: function (res) {
      if (res.statusCode >= 200 && res.statusCode < 300) cb(null, res.data);
      else cb(new Error('status ' + res.statusCode), null);
    },
    fail: function (err) {
      cb(err || new Error('request failed'), null);
    }
  });
}

// 依次尝试多个源，任一成功即返回
function requestWithFallback(urls, cb, index) {
  index = index || 0;
  if (index >= urls.length) {
    cb(new Error('所有数据源均不可用'), null);
    return;
  }
  request(urls[index], function (err, data) {
    if (!err && data) cb(null, data);
    else requestWithFallback(urls, cb, index + 1);
  });
}

// 检查远程是否有本地没有的交易日，有则下载并缓存。
// 返回 {updated: true, dates: [...]} 表示确实更新了。
function checkUpdate(knownDates, onDone) {
  var known = {};
  (knownDates || []).forEach(function (d) { known[d] = true; });

  requestWithFallback(MANIFEST_URLS, function (err, manifest) {
    if (err || !manifest || !manifest.days || !manifest.days.length) {
      // 网络不可用 → 静默降级
      if (typeof onDone === 'function') onDone(null);
      return;
    }
    try { wx.setStorageSync(MANIFEST_CACHE, manifest); } catch (e) { }

    var missing = manifest.days.filter(function (d) { return !known[d]; });
    if (!missing.length) {
      if (typeof onDone === 'function') onDone({ updated: false, dates: [], latest: manifest.latest });
      return;
    }

    // 逐日下载
    var done = 0;
    var got = [];
    var failed = 0;
    missing.forEach(function (date) {
      var urls = DAILY_URLS.map(function (prefix) { return prefix + date + '.js'; });
      requestWithFallback(urls, function (err2, text) {
        var payload = err2 ? null : parseModule(text);
        if (payload && setCached(date, payload)) {
          got.push(date);
        } else {
          failed++;
        }
        done++;
        if (done === missing.length) {
          var state = { latest: manifest.latest, at: Date.now() };
          try { wx.setStorageSync(STATE_KEY, state); } catch (e) { }
          if (typeof onDone === 'function') {
            onDone({ updated: got.length > 0, dates: got, failed: failed, latest: manifest.latest });
          }
        }
      });
    });
  });
}

// 供页面展示：最近一次远程更新的时间
function lastUpdate() {
  try {
    var s = wx.getStorageSync(STATE_KEY);
    return s && s.at ? s.at : 0;
  } catch (e) {
    return 0;
  }
}

module.exports = {
  checkUpdate: checkUpdate,
  getCached: getCached,
  setCached: setCached,
  parseModule: parseModule,
  lastUpdate: lastUpdate,
  MANIFEST_URLS: MANIFEST_URLS
};
