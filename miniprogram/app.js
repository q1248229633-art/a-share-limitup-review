try {
  require('@tencent-ai/workbuddy-analytics').init({ applicationId: '__WORKBUDDY_APPLICATION_ID__' });
} catch (_) {}

var routes = require('./utils/routes.js');
var store = require('./utils/store.js');
var remote = require('./utils/remote.js');

App({
  globalData: {
    appName: '涨停复盘速览',
    // 本次启动是否拉到了新数据（首页据此提示刷新）
    hasUpdate: false,
    updatedDates: []
  },

  onLaunch: function () {
    // 页面自检：打印可用页面，便于排查「navigateTo:fail 未找到页面」。
    console.log('[ZT] 可用页面(' + routes.ALL_ROUTES.length + '): ' + routes.ALL_ROUTES.join(' | '));

    // 后台检查远程是否有新交易日。失败静默降级，继续用包内数据。
    // 结果写入 globalData，首页 onShow 时读取。
    var self = this;
    remote.checkUpdate(store.days(), function (res) {
      if (!res) return;
      if (res.updated) {
        self.globalData.hasUpdate = true;
        self.globalData.updatedDates = res.dates || [];
        console.log('[ZT] 拉到新数据:', (res.dates || []).join(', '));
      } else {
        console.log('[ZT] 远程检查完成，无新数据');
      }
    });
  }
});
