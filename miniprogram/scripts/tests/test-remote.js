// 验证远程更新链路：
//   启动 → 拉清单 → 比对本地 → 下载缺失日期 → 写缓存 → store 优先读缓存
// 用本地 HTTP 服务模拟远程服务器，测完即删。
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = require('path').resolve(__dirname, '..', '..');

let fail = 0;
function check(label, cond, extra) {
  console.log((cond ? '✓ ' : '✗ ') + label + (extra ? '  ' + extra : ''));
  if (!cond) fail++;
}

// ---- 起一个本地服务，模拟远程 GitHub ----
const DAY = '2026-12-12';
const fakeSnap = {
  meta: { date: DAY, market: { zt_count: 42, dt_count: 7, seal_rate: '70%', amount: '1.1 万亿' } },
  pool: [{ code: '000001', name: '测试股', board: 2 }],
  tech: [], lhb: [], prev: [], themes: [], picks: [], pickMeta: {}, detail: {}
};
const fakeManifest = { updatedAt: '2026-12-12 17:00:00', latest: DAY, days: [DAY, '2026-12-11'] };

const server = http.createServer((req, res) => {
  if (req.url.indexOf('remote-manifest.json') >= 0) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(fakeManifest));
  } else if (req.url.indexOf(DAY + '.js') >= 0) {
    res.writeHead(200, { 'Content-Type': 'application/javascript' });
    res.end('// snapshot ' + DAY + '\nmodule.exports = ' + JSON.stringify(fakeSnap) + ';\n');
  } else {
    res.writeHead(404); res.end('not found');
  }
});

server.listen(0, '127.0.0.1', () => {
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port + '/';

  // ---- 模拟小程序 wx 环境 ----
  const storage = {};
  const requested = [];
  global.wx = {
    request: (o) => {
      requested.push(o.url);
      const u = o.url.replace(base, '');
      if (u.indexOf('remote-manifest.json') >= 0) {
        o.success({ statusCode: 200, data: fakeManifest });
      } else if (u.indexOf(DAY + '.js') >= 0) {
        o.success({ statusCode: 200, data: '// snapshot ' + DAY + '\nmodule.exports = ' + JSON.stringify(fakeSnap) + ';\n' });
      } else {
        o.fail({ errMsg: 'fail' });
      }
    },
    setStorageSync: (k, v) => { storage[k] = v; },
    getStorageSync: (k) => storage[k] || '',
    showToast: () => {}, showModal: () => {}
  };
  global.getApp = () => ({ globalData: {} });

  // 把远程地址指向本地测试服务
  // 把数据源指向本地测试服务：改 utils/config.js 的 SERVER_BASE
  const cfgPath = path.join(ROOT, 'utils', 'config.js');
  const remotePath = path.join(ROOT, 'utils', 'remote.js');
  const cfgOrig = fs.readFileSync(cfgPath, 'utf8');
  const patched = cfgOrig.replace(
    /var SERVER_BASE = '[^']*';/,
    "var SERVER_BASE = '" + base + "';");
  fs.writeFileSync(cfgPath, patched, 'utf8');
  delete require.cache[require.resolve(remotePath)];
  delete require.cache[require.resolve(path.join(ROOT, 'utils', 'store.js'))];

  const remote = require(remotePath);
  const store = require(path.join(ROOT, 'utils', 'store.js'));

  console.log('--- 1. 拉清单并下载缺失日期 ---');
  const localDays = store.days();
  console.log('  本地已有:', localDays.length, '天，最新', localDays[0]);

  remote.checkUpdate(localDays, function (res) {
    try {
      check('检查完成', !!res);
      check('识别出新交易日 ' + DAY, res && res.updated === true, res ? ('dates=' + JSON.stringify(res.dates)) : '');
      check('已请求远程清单', requested.some(u => u.indexOf('remote-manifest') >= 0));
      check('已请求缺失日期的数据', requested.some(u => u.indexOf(DAY + '.js') >= 0));
      check('数据已写入缓存', !!storage['zt_snap_' + DAY]);

      console.log('\n--- 2. store 优先读缓存 ---');
      const got = store.get(DAY);
      check('store.get 取到远程数据', got && got.meta.date === DAY, got ? got.meta.date : 'null');
      check('包内日期仍可读', !!store.get('2026-12-11'));

      console.log('\n--- 3. 日期列表合并新交易日 ---');
      const merged = store.days();
      check('新交易日已并入列表', merged.indexOf(DAY) >= 0, merged.slice(0, 3).join(' '));
      check('列表仍为新→旧', merged[0] === DAY, 'first=' + merged[0]);

      console.log('\n--- 4. 降级：网络不可用 ---');
      global.wx.request = (o) => o.fail({ errMsg: 'network error' });
      delete require.cache[require.resolve(remotePath)];
      const remote2 = require(remotePath);
      remote2.checkUpdate(store.days(), function (r2) {
        check('网络失败时不抛错，返回 null', r2 === null, 'r2=' + JSON.stringify(r2));
        check('网络失败后 store 仍可用', !!store.get('2026-12-11'));
      });

      console.log('\n--- 4b. 数据源配置 ---');
      const cfg = require(path.join(ROOT, 'utils', 'config.js'));
      check('config 导出 manifestUrls', Array.isArray(cfg.manifestUrls()) && cfg.manifestUrls().length > 0);
      check('config 导出 dailyUrls', cfg.dailyUrls('2026-12-12').some(u => u.indexOf('2026-12-12.js') >= 0));
      check('config 列出全部候选源', cfg.bases().length >= 2, cfg.bases().length + ' 个');

      console.log('\n--- 5. 解析 module.exports 格式 ---');
      const parsed = remote2.parseModule('// snapshot x\nmodule.exports = {"a":1};\n');
      check('module.exports 解析正确', parsed && parsed.a === 1);
      check('非法内容返回 null', remote2.parseModule('not json at all') === null);

      console.log('\n' + (fail === 0 ? 'ALL PASS' : 'FAIL: ' + fail));
    } finally {
      fs.writeFileSync(cfgPath, cfgOrig, 'utf8');
      delete require.cache[require.resolve(cfgPath)];
      server.close();
      process.exit(fail ? 1 : 0);
    }
  });
});
