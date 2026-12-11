// 云端读取链路探针：用真实 SDK + 真实 endpoint 验证云数据库可匿名读。
// 仅用于本地/自动化验证，不进小程序包。用法：node scripts/cloud-probe.js
const sdk = require('@tencent-ai/workbuddy-cloud-sdk/miniprogram');

const ENDPOINT = 'https://mp-api.app.workbuddy.host';
const PUBLISHABLE_KEY = 'wbpk_b14dV5qvenNHEvShtGGfAN_nGDTY5qiGBrpAT4aLE3yf3CF7qzAfnRZ';

// 用 Node fetch 模拟 wx.request，其余能力用最小内存实现
global.wx = {
  request(o) {
    const headers = Object.assign({}, o.header || {});
    fetch(o.url, { method: o.method || 'GET', headers, body: o.data ? JSON.stringify(o.data) : undefined })
      .then(async (res) => {
        let data = await res.text();
        try { data = JSON.parse(data); } catch (e) { /* keep raw */ }
        o.success && o.success({ statusCode: res.status, data, header: Object.fromEntries(res.headers.entries()) });
      })
      .catch((e) => o.fail && o.fail({ errMsg: String(e && e.message || e) }));
  },
  getStorageSync: (k) => global.__mem[k],
  setStorageSync: (k, v) => { global.__mem[k] = v; },
  removeStorageSync: (k) => { delete global.__mem[k]; },
  getAccountInfoSync: () => ({ miniProgram: { appId: 'wx40db5badc6a5ee03', envVersion: 'develop' } }),
  getRandomValues: (arr) => { require('crypto').randomFillSync(arr); return arr; },
};
global.__mem = {};

(async () => {
  let fail = 0;
  function check(label, cond, extra) {
    console.log((cond ? '✓ ' : '✗ ') + label + (extra ? '  ' + extra : ''));
    if (!cond) fail++;
  }

  const cloud = sdk.createMiniProgramWorkBuddyCloud({
    endpoint: ENDPOINT,
    publishableKey: PUBLISHABLE_KEY,
    wx: global.wx,
  });
  check('SDK 初始化成功', !!cloud && !!cloud.database);

  try {
    const r1 = await cloud.database.from('zt_manifest').select('id,latest,days').eq('id', 1).maybeSingle();
    check('读取 zt_manifest 无错误', !r1.error, r1.error ? JSON.stringify(r1.error) : '');
    check('manifest.latest 正确', r1.data && r1.data.latest === '2026-12-11', r1.data && r1.data.latest);
    check('manifest.days 有 5 天', r1.data && Array.isArray(r1.data.days) && r1.data.days.length === 5, r1.data && JSON.stringify(r1.data.days));

    // 用一张已知存在的表验证读通断：manifest 已能读，这里验证 snapshots 表可查询。
    // 不依赖固定行——任何返回（含空行）都证明表存在且 RLS 允许匿名读。
    const r2 = await cloud.database.from('zt_snapshots').select('trade_date').limit(1);
    check('查询 zt_snapshots 无错误', !r2.error, r2.error ? JSON.stringify(r2.error) : '');
    check('zt_snapshots 可匿名读（返回数组）', Array.isArray(r2.data),
      r2.data ? JSON.stringify(r2.data) : 'null');
  } catch (e) {
    check('云端查询未抛异常', false, e && e.stack || String(e));
  }

  console.log('\n' + (fail === 0 ? 'CLOUD PROBE PASS' : 'CLOUD PROBE FAIL: ' + fail));
  process.exit(fail ? 1 : 0);
})();
