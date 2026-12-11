// 验证云端优先的远程更新链路：
//   云数据库清单 → 比对本地 → 下载缺失日期 payload（JSONB，无需解析模块）→ 缓存
//   云数据库不可用时静默降级到 HTTP 镜像。
// 用假的 cloud 客户端注入 cloud.js，避免真实网络。
const path = require('path');
const ROOT = require('path').resolve(__dirname, '..', '..');

let fail = 0;
function check(label, cond, extra) {
  console.log((cond ? '✓ ' : '✗ ') + label + (extra ? '  ' + extra : ''));
  if (!cond) fail++;
}

const DAY = '2026-12-12';
const fakeSnap = {
  meta: { date: DAY, market: { zt_count: 42, dt_count: 7, seal_rate: '70%', amount: '1.1 万亿' } },
  pool: [{ code: '000001', name: '测试股', board: 2 }],
  tech: [], lhb: [], prev: [], themes: [], picks: [], pickMeta: {}, detail: {}
};

// ---- 模拟 wx ----
const storage = {};
global.wx = {
  getStorageSync: (k) => storage[k] !== undefined ? storage[k] : '',
  setStorageSync: (k, v) => { storage[k] = v; },
  request: (o) => o.fail({ errMsg: 'HTTP should not be used in cloud mode' })
};
global.getApp = () => ({ globalData: {} });

// ---- 注入假 cloud 客户端 ----
const cloudPath = path.join(ROOT, 'utils', 'cloud.js');
const remotePath = path.join(ROOT, 'utils', 'remote.js');
const storePath = path.join(ROOT, 'utils', 'store.js');

let cloudManifest = { latest: DAY, days: [DAY, '2026-12-11'], updated_at: '2026-12-12 17:00:00' };
let cloudSnaps = {}; cloudSnaps[DAY] = fakeSnap;
let cloudAvailable = true;

const fakeCloud = {
  database: {
    from(table) {
      return {
        select() { return this; },
        eq(field, value) { this._field = field; this._value = value; return this; },
        maybeSingle() {
          if (!cloudAvailable) return Promise.resolve({ data: null, error: new Error('cloud off') });
          if (table === 'zt_manifest') return Promise.resolve({ data: cloudManifest, error: null });
          if (table === 'zt_snapshots') {
            const row = cloudSnaps[this._value] ? { trade_date: this._value, payload: cloudSnaps[this._value] } : null;
            return Promise.resolve({ data: row, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        }
      };
    }
  }
};
require.cache[cloudPath] = { id: cloudPath, filename: cloudPath, loaded: true, exports: { getCloud: () => cloudAvailable ? fakeCloud : null } };
delete require.cache[remotePath];
delete require.cache[storePath];

const remote = require(remotePath);
const store = require(storePath);

console.log('--- 1. 云端清单 → 下载缺失日期 ---');
const localDays = store.days();
console.log('  本地已有:', localDays.length, '天，最新', localDays[0]);

remote.checkUpdate(localDays, function (res) {
  try {
    check('检查完成', !!res);
    check('识别新交易日', res && res.updated === true, res ? JSON.stringify(res.dates) : '');
    check('payload 已缓存', !!storage['zt_snap_' + DAY]);
    check('store.get 取到云端数据', store.get(DAY) && store.get(DAY).meta.date === DAY);
    const merged = store.days();
    check('新交易日并入列表且置顶', merged[0] === DAY, merged.slice(0, 3).join(' '));

    console.log('\n--- 2. 无缺失日期 ---');
    remote.checkUpdate(store.days(), function (r2) {
      check('无更新时返回 updated=false', r2 && r2.updated === false, JSON.stringify(r2));

      console.log('\n--- 3. 云端不可用时降级 ---');
      cloudAvailable = false;
      // HTTP 全部失败 → 返回 null，不抛错
      remote.checkUpdate(localDays, function (r3) {
        check('云不可用且 HTTP 失败返回 null', r3 === null, JSON.stringify(r3));
        check('包内数据仍可读', !!store.get('2026-12-11'));

        console.log('\n' + (fail === 0 ? 'ALL PASS' : 'FAIL: ' + fail));
        process.exit(fail ? 1 : 0);
      });
    });
  } catch (e) {
    console.log('EXCEPTION', e && e.stack || e);
    process.exit(1);
  }
});
