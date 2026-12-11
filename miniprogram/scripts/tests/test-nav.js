// 验证跳转预检：路由已注册 → 正常跳转；未注册 → 拦截并提示，不静默失败
const path = require('path');
const ROOT = require('path').resolve(__dirname, '..', '..');

let fail = 0;
function check(label, cond, extra) {
  console.log((cond ? '✓ ' : '✗ ') + label + (extra ? '  ' + extra : ''));
  if (!cond) fail++;
}

let navigated = [];
let toasts = [];
let errors = [];
global.wx = {
  navigateTo: (o) => { navigated.push(o.url); if (o.fail) o.fail({ errMsg: 'fail' }); },
  showToast: (o) => toasts.push(o),
  console: console
};
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); };

const nav = require(path.join(ROOT, 'utils/nav.js'));
const routes = require(path.join(ROOT, 'utils/routes.js'));

console.log('--- 路由清单 ---');
console.log('  共', routes.ALL_ROUTES.length, '条:', routes.ALL_ROUTES.join(' | '));

console.log('\n--- 已注册路由 ---');
navigated = [];
nav.go('/pages/stock/stock', { date: '2026-12-10', code: '002268' });
check('详情页跳转已发出', navigated.length === 1, navigated[0] || '无');
check('URL 带正确参数', navigated[0] === '/pages/stock/stock?date=2026-12-10&code=002268', navigated[0]);
check('详情页在清单内', routes.has('/pages/stock/stock'));

navigated = [];
nav.go('/pages/lhb/lhb', { date: '2026-12-10' });
check('主包页跳转已发出', navigated.length === 1, navigated[0] || '无');

console.log('\n--- 未注册路由（应拦截）---');
navigated = []; toasts = []; errors = [];
nav.go('/pages/not-exist/not-exist', { a: 1 });
check('未注册页不发起跳转', navigated.length === 0, 'navigated=' + navigated.length);
check('给出用户可读提示', toasts.length === 1 && toasts[0].title.indexOf('未注册') >= 0,
      toasts.length ? toasts[0].title : '无');
check('控制台有诊断日志', errors.length >= 1);

console.log('\n--- 参数处理 ---');
navigated = [];
nav.go('/pages/lhb/lhb', { date: '', code: null, x: 'a b' });
check('跳过空值参数', navigated[0] === '/pages/lhb/lhb?x=a%20b', navigated[0]);

console.log('\n--- navigateTo 失败的兜底 ---');
navigated = []; toasts = []; errors = [];
nav.go('/pages/lhb/lhb', { date: '2026-12-10' });
check('失败时给出提示', toasts.length >= 1, toasts.length ? toasts[0].title : '无');
check('失败时有诊断日志', errors.length >= 1);

console.error = origErr;
console.log('\n' + (fail === 0 ? 'ALL PASS' : 'FAIL: ' + fail));
process.exit(fail ? 1 : 0);
