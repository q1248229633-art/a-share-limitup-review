// WorkBuddy 云服务客户端（全局只初始化一次）。
//
// 小程序通过第三方平台托管，微信后台「服务器域名」不可配置，wx.request 直连
// 自建域名在真机会被拦截。云服务走平台自己的数据通道，绕开合法域名白名单。
//
// 初始化必须带 endpoint + publishableKey（来自 publicConfig），并包装诊断 wx。
var sdk = require('@tencent-ai/workbuddy-cloud-sdk/miniprogram');
var diag = require('./workbuddy-cloud-diagnostics');
var config = require('./config.js');

var client = null;

function getCloud() {
  if (client) return client;
  var cfg = config.CLOUD_CONFIG;
  if (!cfg || !cfg.endpoint || !cfg.publishableKey) return null;
  try {
    client = sdk.createMiniProgramWorkBuddyCloud({
      endpoint: cfg.endpoint,
      publishableKey: cfg.publishableKey,
      workBuddyOAuthClientId: cfg.workBuddyOAuthClientId,
      wx: diag.createDiagnosticWx(wx)
    });
  } catch (e) {
    client = null;
  }
  return client;
}

module.exports = {
  getCloud: getCloud
};
