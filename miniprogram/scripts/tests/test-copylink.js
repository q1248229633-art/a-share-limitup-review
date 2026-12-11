// 验证链接复制：传参兼容 + API 缺失降级
const path = require('path');
const ROOT = require('path').resolve(__dirname, '..', '..');

let fail = 0;
function check(label, cond, extra) {
  console.log((cond ? '✓ ' : '✗ ') + label + (extra ? '  ' + extra : ''));
  if (!cond) fail++;
}

// ===== 场景 1：正常环境（API 齐全）=====
let copied = null;
let toasts = [];
let modals = [];
global.wx = {
  setClipboardData: (o) => { copied = o.data; if (o.success) o.success({}); },
  showToast: (o) => toasts.push(o),
  showModal: (o) => modals.push(o)
};
delete require.cache[require.resolve(path.join(ROOT, 'utils/format.js'))];
let fmt = require(path.join(ROOT, 'utils/format.js'));

console.log('--- 场景1：正常环境 ---');
// 1a. WXML 传 event 对象（真实路径）
fmt.copyLink({ currentTarget: { dataset: { url: 'https://finance.example.com/a' } } });
check('event 对象传参 → 取到 dataset.url', copied === 'https://finance.example.com/a', 'copied=' + copied);
check('data 参数为 string 类型', typeof copied === 'string');
// 1b. 直接传字符串
copied = null;
fmt.copyLink('https://direct.example.com/b');
check('字符串传参 → 直接使用', copied === 'https://direct.example.com/b');
// 1c. 空值
copied = 'SHOULD_NOT_CHANGE';
fmt.copyLink('');
fmt.copyLink(null);
fmt.copyLink({ currentTarget: { dataset: {} } });
check('空值不触发复制', copied === 'SHOULD_NOT_CHANGE');

// ===== 场景 2：API 缺失（预览容器裁剪）=====
console.log('\n--- 场景2：setClipboardData 不存在 ---');
delete require.cache[require.resolve(path.join(ROOT, 'utils/format.js'))];
global.wx = {
  showToast: (o) => toasts.push(o),
  showModal: (o) => modals.push(o)
};
modals = [];
fmt = require(path.join(ROOT, 'utils/format.js'));
let threw = null;
try {
  fmt.copyLink({ currentTarget: { dataset: { url: 'https://news.example.com/c' } } });
} catch (e) { threw = e; }
check('API 缺失时不抛错', threw === null, threw ? threw.message : '');
check('降级为弹窗展示全文', modals.length === 1 && modals[0].content === 'https://news.example.com/c',
      modals.length ? 'content=' + modals[0].content : '未弹窗');

// ===== 场景 3：setClipboardData 存在但调用失败 =====
console.log('\n--- 场景3：复制失败降级 ---');
delete require.cache[require.resolve(path.join(ROOT, 'utils/format.js'))];
global.wx = {
  setClipboardData: (o) => { if (o.fail) o.fail({ errMsg: 'fail' }); },
  showToast: (o) => toasts.push(o),
  showModal: (o) => modals.push(o)
};
modals = [];
fmt = require(path.join(ROOT, 'utils/format.js'));
threw = null;
try {
  fmt.copyLink({ currentTarget: { dataset: { url: 'https://fail.example.com/d' } } });
} catch (e) { threw = e; }
check('复制失败不抛错', threw === null, threw ? threw.message : '');
check('失败后弹窗兜底', modals.length === 1 && modals[0].content === 'https://fail.example.com/d');

// ===== 场景 4：页面引用式赋值仍可用 ======
console.log('\n--- 场景4：页面 copyLink: fmt.copyLink 引用式赋值 ---');
delete require.cache[require.resolve(path.join(ROOT, 'utils/format.js'))];
global.wx = {
  setClipboardData: (o) => { copied = o.data; if (o.success) o.success({}); },
  showToast: (o) => toasts.push(o),
  showModal: (o) => modals.push(o)
};
fmt = require(path.join(ROOT, 'utils/format.js'));
copied = null;
const pageLike = { copyLink: fmt.copyLink };   // 与页面里写法一致
pageLike.copyLink({ currentTarget: { dataset: { url: 'https://page.example.com/e' } } });
check('引用式赋值可正常复制', copied === 'https://page.example.com/e', 'copied=' + copied);


console.log('\n' + (fail === 0 ? 'ALL PASS' : 'FAIL: ' + fail));
process.exit(fail ? 1 : 0);
