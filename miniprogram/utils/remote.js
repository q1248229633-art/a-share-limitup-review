// 远程数据更新：让新交易日的复盘无需重新发版即可出现在小程序里。
//
// 原理：
//   小程序包内的数据是「打包那一刻」的快照。新复盘归档后，如果只用打包方式，
//   必须重新上传发版才能看到。改为运行时拉取后：
//     启动 → 拉远程清单 → 比对本地已有日期 → 下载缺失的每日数据 → 写入本地缓存
//     页面读数据时优先用缓存，没有才回退到包内数据。
//
// 数据源优先级：
//   1) WorkBuddy 云数据库（主通道）——小程序被第三方平台托管，微信后台无法配置
//      request 合法域名，直连自建域名在真机会被拦截；云服务走平台通道，无需白名单。
//     表：zt_manifest(id=1: latest, days) / zt_snapshots(trade_date, payload)
//   2) HTTP 镜像（兜底）：自建服务器 + GitHub Raw + jsDelivr，开发者工具可用。
//
// 任一通道失败都静默降级，继续使用包内数据，保证离线可用。

var config = require('./config.js');
var cloud = require('./cloud.js');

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

// 依次尝试多个 HTTP 源，任一成功即返回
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

// 云数据库单行查询。失败/不可用一律 resolve(null)，由调用方降级。
function cloudGet(table, columns, field, value) {
  try {
    var client = cloud.getCloud();
    if (!client || !client.database) return Promise.resolve(null);
    var query = client.database.from(table).select(columns);
    if (field) query = query.eq(field, value);
    return query.maybeSingle().then(function (res) {
      if (!res || res.error) return null;
      return res.data || null;
    }).catch(function () { return null; });
  } catch (e) {
    return Promise.resolve(null);
  }
}

// 通过 HTTP 镜像检查更新（兜底通道，逻辑与原实现一致）
function checkUpdateHttp(known, onDone) {
  requestWithFallback(config.manifestUrls(), function (err, manifest) {
    if (err || !manifest || !manifest.days || !manifest.days.length) {
      if (typeof onDone === 'function') onDone(null);
      return;
    }
    try { wx.setStorageSync(MANIFEST_CACHE, manifest); } catch (e) { }
    var missing = manifest.days.filter(function (d) { return !known[d]; });
    if (!missing.length) {
      if (typeof onDone === 'function') onDone({ updated: false, dates: [], latest: manifest.latest });
      return;
    }
    var done = 0;
    var got = [];
    var failed = 0;
    missing.forEach(function (date) {
      requestWithFallback(config.dailyUrls(date), function (err2, text) {
        var payload = err2 ? null : (typeof text === 'string' ? parseModule(text) : text);
        if (payload && setCached(date, payload)) {
          got.push(date);
        } else {
          failed++;
        }
        done++;
        if (done === missing.length) {
          finish(got, failed, manifest.latest);
        }
      });
    });
    function finish(got, failed, latest) {
      try { wx.setStorageSync(STATE_KEY, { latest: latest, at: Date.now() }); } catch (e) { }
      if (typeof onDone === 'function') {
        onDone({ updated: got.length > 0, dates: got, failed: failed, latest: latest });
      }
    }
  });
}

// 通过云数据库的每日数据拉取（缺失日期逐个查）
function fetchMissingCloud(missing, latest, onDone) {
  var done = 0;
  var got = [];
  var failed = 0;
  missing.forEach(function (date) {
    cloudGet('zt_snapshots', 'trade_date,payload', 'trade_date', date).then(function (row) {
      var payload = row && row.payload;
      if (payload && setCached(date, payload)) got.push(date);
      else failed++;
      done++;
      if (done === missing.length) {
        try { wx.setStorageSync(STATE_KEY, { latest: latest, at: Date.now() }); } catch (e) { }
        if (typeof onDone === 'function') {
          onDone({ updated: got.length > 0, dates: got, failed: failed, latest: latest });
        }
      }
    });
  });
}

// 检查远程是否有本地没有的交易日，有则下载并缓存。
// 返回 {updated: true, dates: [...]} 表示确实更新了。
function checkUpdate(knownDates, onDone) {
  var known = {};
  (knownDates || []).forEach(function (d) { known[d] = true; });

  // 主通道：云数据库
  cloudGet('zt_manifest', 'latest,days', 'id', 1).then(function (m) {
    if (m && m.days && m.days.length) {
      var manifest = { latest: m.latest, days: m.days, updatedAt: m.updated_at || '' };
      try { wx.setStorageSync(MANIFEST_CACHE, manifest); } catch (e) { }
      var missing = manifest.days.filter(function (d) { return !known[d]; });
      if (!missing.length) {
        if (typeof onDone === 'function') onDone({ updated: false, dates: [], latest: manifest.latest });
        return;
      }
      fetchMissingCloud(missing, manifest.latest, onDone);
      return;
    }
    // 云数据库不可用 → 兜底 HTTP
    checkUpdateHttp(known, onDone);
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
  manifestUrls: config.manifestUrls
};
