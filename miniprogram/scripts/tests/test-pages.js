// 模拟小程序运行时：注入 wx API 后执行各页面 Page()，验证数据渲染
const fs = require('fs');
const path = require('path');
const ROOT = require('path').resolve(__dirname, '..', '..');

const store = {};
global.wx = {
  setStorageSync: (k, v) => { store[k] = v; },
  getStorageSync: (k) => store[k] || '',
  navigateTo: () => {}, switchTab: () => {}, redirectTo: () => {},
  showToast: () => {}, setClipboardData: () => {}
};
global.App = (o) => { if (o.onLaunch) o.onLaunch({}); };
global.Component = (o) => { global.__component = o; };
global.getApp = () => ({});

function loadPage(relPath) {
  let captured = null;
  global.Page = (o) => { captured = o; };
  const p = path.join(ROOT, relPath);
  delete require.cache[require.resolve(p)];
  require(p);
  return captured;
}

const pages = [
  ['pages/index/index.js', '速览'],
  ['pages/daily/daily.js', '当日速览'],
  ['pages/pool/pool.js', '涨停池'],
  ['pages/picks/picks.js', '优选'],
  ['pages/tech/tech.js', '技术深度'],
  ['pages/lhb/lhb.js', '龙虎榜'],
  ['pages/review/review.js', '次日复核'],
  ['pages/stock/stock.js', '个股详情']
];

let fail = 0;
for (const [file, label] of pages) {
  try {
    const page = loadPage(file);
    page.data = JSON.parse(JSON.stringify(page.data));
    const setData = (obj) => { Object.assign(page.data, obj); };
    page.setData = setData;
    const query = { date: '2026-12-09', code: '002268' };
    page.onLoad(query);
    if (page.onShow) page.onShow();
    const d = page.data;
    const state = d.viewState || 'ready';
    const details = [];
    if (d.market) details.push('市场=' + (d.market.zt_count || '?') + '/' + (d.market.dt_count || '?'));
    if (d.cards) details.push('技术卡=' + d.cards.length);
    if (d.visible) details.push('行=' + d.visible.length + (d.total ? '/' + d.total : ''));
    if (d.picks) details.push('优选=' + d.picks.length);
    if (d.all) details.push('池=' + d.all.length);
    if (d.themes) details.push('主线=' + d.themes.length);
    if (d.strip) details.push('时间轴=' + d.strip.length);
    if (d.stock) details.push('个股=' + d.stock.name);
    const ok = state === 'ready' || state === 'loading';
    console.log((ok ? '✓' : '✗') + ' ' + label.padEnd(10) + ' state=' + state + ' | ' + details.join(' '));
    if (!ok) fail++;
    // 检查是否有 undefined 泄漏到展示字段
    const json = JSON.stringify(d);
    if (json.includes('"undefined"')) { console.log('  ⚠ 数据含 undefined'); fail++; }
  } catch (e) {
    console.log('✗ ' + label + ' 抛错: ' + e.message);
    fail++;
  }
}

// 时间轴切换验证
const idx = loadPage('pages/index/index.js');
idx.data = JSON.parse(JSON.stringify(idx.data));
idx.setData = (o) => Object.assign(idx.data, o);
idx.onLoad({ date: '2026-12-07' });
console.log('\n切换到 12-07 → 当前日期:', idx.data.currentDate, '| 时间轴天数:', idx.data.strip.length, '| 标题:', idx.data.market.zt_count, '涨停');
if (idx.data.currentDate !== '2026-12-07') { console.log('✗ 日期切换失败'); fail++; }

// 组件加载
global.Component = (o) => { global.__comp = o; };
require(path.join(ROOT, 'components/date-strip/date-strip.js'));
console.log('✓ date-strip 组件加载:', Object.keys(global.__comp).join(','));

console.log('\n' + (fail === 0 ? 'ALL PASS' : 'FAIL: ' + fail));
process.exit(fail ? 1 : 0);
