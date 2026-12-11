// 运行时配置：数据源地址。
//
// 为什么要配置化：小程序发布后代码包就固定了，数据更新依赖远程拉取。
// 数据源可能随部署环境变化（自建服务器 / GitHub 镜像），这里集中管理，
// 改地址只需动这一个文件，重新发版一次即可。
//
// 注意：正式发布的小程序需要在微信后台把用到的域名加入「request 合法域名」白名单，
// 且必须是 HTTPS、域名需已备案。开发者工具可在「详情 → 本地设置 → 不校验合法域名」调试。

// 自建服务器（腾讯云）作为首选源，填好地址后置顶即可。
// 例：'https://your-domain.com/zt-review/data/'
// 留空表示暂不启用自建源，直接走下面的公共镜像（两个镜像均已验证可用）。
// 部署好服务器后再填这里；真机上切勿填 127.0.0.1 / localhost（会指向手机自身）。
var SERVER_BASE = '';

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
  bases: bases,
  manifestUrls: manifestUrls,
  dailyUrls: dailyUrls
};
