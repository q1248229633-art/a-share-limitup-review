try {
  require('@tencent-ai/workbuddy-analytics').init({ applicationId: '__WORKBUDDY_APPLICATION_ID__' });
} catch (_) {}

var routes = require('./utils/routes.js');

App({
  globalData: {
    appName: '涨停复盘速览'
  },

  onLaunch: function () {
    // 分包自检：打印可用页面，便于排查「navigateTo:fail 未找到页面」。
    console.log('[ZT] 可用页面(' + routes.ALL_ROUTES.length + '): ' + routes.ALL_ROUTES.join(' | '));
  }
});
