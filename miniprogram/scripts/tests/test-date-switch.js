// 验证交易日切换：任何页面都不得触发 redirectTo/navigateTo（tabBar 页会直接报错）
const fs = require('fs');
const path = require('path');
const ROOT = require('path').resolve(__dirname, '..', '..');

const calls = [];
const storage = {};
let currentPage = null;

global.wx = {
  setStorageSync: (k, v) => { storage[k] = v; },
  getStorageSync: (k) => storage[k] || '',
  navigateTo: (o) => calls.push(['navigateTo', o.url]),
  redirectTo: (o) => calls.push(['redirectTo', o.url]),
  switchTab: (o) => calls.push(['switchTab', o.url]),
  showToast: () => {}, setClipboardData: () => {}
};
global.App = (o) => {};
global.Component = (o) => {};
global.Page = (o) => { global.__page = o; };
global.getCurrentPages = () => (currentPage ? [currentPage] : []);

function loadPage(relPath) {
  delete require.cache[require.resolve(path.join(ROOT, relPath))];
  require(path.join(ROOT, relPath));
  return global.__page;
}

const PAGES = [
  ['pages/index/index.js', '速览', true],
  ['pages/daily/daily.js', '当日速览', false],
  ['pages/pool/pool.js', '涨停池', true],
  ['pages/picks/picks.js', '优选', true],
  ['pages/tech/tech.js', '技术深度', false],
  ['pages/lhb/lhb.js', '龙虎榜', false],
  ['pages/review/review.js', '复核', true],
];

let fail = 0;
console.log('页面'.padEnd(11), '路由', ' 切换后当前日期   触发跳转');
console.log('-'.repeat(64));

for (const [file, label, isTab] of PAGES) {
  calls.length = 0;
  const page = loadPage(file);
  page.data = JSON.parse(JSON.stringify(page.data));
  page.setData = (o) => Object.assign(page.data, o);

  // 模拟微信：把当前页挂到路由栈，route 需与 app.json 一致
  const route = file.replace(/\.js$/, '');
  currentPage = page;
  currentPage.route = route;

  page.onLoad({ date: '2026-12-10' });
  if (page.onShow) page.onShow();

  const before = page.data.date || page.data.currentDate;
  calls.length = 0;
  page.onDateChange({ detail: { date: '2026-12-07' } });

  const after = page.data.date || page.data.currentDate;
  const jumped = calls.length > 0;
  const bad = jumped && calls.some(c => c[0] === 'redirectTo' || c[0] === 'navigateTo');
  const ok = after === '2026-12-07' && !bad;
  if (!ok) fail++;

  console.log(label.padEnd(11),
    (isTab ? 'tabBar' : '普通  '),
    '  ' + before + ' → ' + after,
    '   ' + (jumped ? calls.map(c => c[0] + '(' + c[1] + ')').join(' ') : '无跳转'),
    bad ? '  ✗ 非法跳转' : (ok ? '  ✓' : '  ✗ 日期未更新'));
}

console.log('\nstorage.review_date =', storage['review_date']);
console.log(fail === 0 ? '\nALL PASS：全部页面原地重载，无非法跳转' : '\nFAIL: ' + fail);
process.exit(fail ? 1 : 0);
