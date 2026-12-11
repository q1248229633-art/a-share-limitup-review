// 页面路由清单（app.json 的镜像副本）。
//
// 用途：小程序运行时无法 require app.json，因此这里单独维护一份，
// 用于启动自检（打印实际可用页面）与跳转前的可用性判断。
// scripts/check-local.py 会校验本文件与 app.json 严格一致，改动请同步两处。
var MAIN_PAGES = [
  'pages/index/index',
  'pages/daily/daily',
  'pages/pool/pool',
  'pages/picks/picks',
  'pages/lhb/lhb',
  'pages/review/review'
];

var SUB_PACKAGES = [
  {
    root: 'pkg-analysis',
    name: 'analysis',
    pages: [
      'pages/tech/tech',
      'pages/stock/stock'
    ]
  }
];

// 展平后的完整路由，统一带前导斜杠，与小程序内部路由写法一致
var ALL_ROUTES = MAIN_PAGES.map(function (p) { return '/' + p; });
SUB_PACKAGES.forEach(function (sub) {
  sub.pages.forEach(function (p) {
    ALL_ROUTES.push('/' + sub.root + '/' + p);
  });
});

function has(route) {
  return ALL_ROUTES.indexOf(route) >= 0;
}

module.exports = {
  MAIN_PAGES: MAIN_PAGES,
  SUB_PACKAGES: SUB_PACKAGES,
  ALL_ROUTES: ALL_ROUTES,
  has: has
};
