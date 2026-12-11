// 运行时配置：数据源地址。
//
// 为什么要配置化：小程序发布后代码包就固定了，数据更新依赖远程拉取。
// 数据源可能随部署环境变化（自建服务器 / GitHub 镜像），这里集中管理，
// 改地址只需动这一个文件，重新发版一次即可。
//
// 注意：正式发布的小程序需要在微信后台把用到的域名加入「request 合法域名」白名单，
// 且必须是 HTTPS、域名需已备案。开发者工具可在「详情 → 本地设置 → 不校验合法域名」调试。

// 自建服务器（腾讯云）作为首选源，填好地址后置顶即可。
// 已部署到自有域名，HTTPS + 备案齐全，作为首选数据源。
// 真机上切勿填 127.0.0.1 / localhost（会指向手机自身）。
var SERVER_BASE = 'https://www.haostock.online/zt-review/data/';

// WorkBuddy 云服务：小程序被第三方平台托管，微信后台无法配置 request 合法域名，
// 因此外链抓取在真机上会被拦截。云服务走平台自己的通道，不需要域名白名单。
// 以下为 publicConfig 中可安全下发到前端的公开值（publishableKey 本身无权限）。
var CLOUD_CONFIG = {
  endpoint: 'https://mp-api.app.workbuddy.host',
  publishableKey: 'wbpk_b14dV5qvenNHEvShtGGfAN_nGDTY5qiGBrpAT4aLE3yf3CF7qzAfnRZ',
  workBuddyOAuthClientId: 'cb_jq6QyEPkOkJXPcpz0JxS_wbapp_b14dV5qvenNHEvShtGGfAN'
};

// 公共镜像源，作为兜底（任一可用即可）。
var MIRROR_BASES = [
  'https://raw.githubusercontent.com/q1248229633-art/a-share-limitup-review/main/miniprogram/data/',
  'https://cdn.jsdelivr.net/gh/q1248229633-art/a-share-limitup-review@main/miniprogram/data/'
];

function trimSlash(s) {
  return String(s || '').replace(/\/+$/, '');
}

// 所有可用的数据根地址（服务器优先）
function bases() {
  var list = [];
  if (SERVER_BASE) list.push(trimSlash(SERVER_BASE) + '/');
  MIRROR_BASES.forEach(function (b) { list.push(trimSlash(b) + '/'); });
  return list;
}

function manifestUrls() {
  return bases().map(function (b) { return b + 'remote-manifest.json'; });
}

function dailyUrls(date) {
  return bases().map(function (b) { return b + 'daily/' + date + '.js'; });
}

module.exports = {
  SERVER_BASE: SERVER_BASE,
  MIRROR_BASES: MIRROR_BASES,
  CLOUD_CONFIG: CLOUD_CONFIG,
  bases: bases,
  manifestUrls: manifestUrls,
  dailyUrls: dailyUrls
};
