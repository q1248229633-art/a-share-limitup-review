var store = require('../../utils/store.js');
var fmt = require('../../utils/format.js');
var dates = require('../../utils/dates.js');
var nav = require('../../utils/nav.js');

Page({
    data: {
        updatedAt: '',
        days: [],
        strip: [],
        latestDate: '',
        currentDate: '',
        market: null,
        structureSegs: [],
        viewState: 'loading'
    },

    onLoad: function (query) {
        this.loadDate(dates.resolveDate({ query: query }));
    },

    // 按指定交易日装载数据。onLoad 与 reloadDate 共用，避免两套逻辑走偏。
    loadDate: function (currentDate) {
        var all = store.days();
        // 时间轴只读摘要，不加载各日正文（否则会一次性解析全部快照）
        var days = all.map(function (date) {
            var s = store.summary(date) || {};
            return {
                date: date,
                zt: s.zt === undefined || s.zt === null ? '—' : s.zt,
                dt: s.dt === undefined || s.dt === null ? '—' : s.dt,
                seal: s.seal || '—',
                amount: s.amount || '—'
            };
        });
        var snap = currentDate ? store.get(currentDate) : null;
        if (!snap) {
            this.setData({ viewState: 'empty', days: days, strip: dates.stripData('') });
            return;
        }
        this.setData({
            updatedAt: store.updatedAt,
            days: days,
            strip: dates.stripData(currentDate),
            latestDate: all.length ? all[0] : '',
            currentDate: currentDate,
            market: snap.meta.market,
            structureSegs: fmt.segments(snap.meta.market.structure_judgement),
            viewState: 'ready'
        });
    },

    // 交易日切换：原地重载，不做跳转（首页是 tabBar 页，redirectTo 会被拒绝）
    reloadDate: function (date) {
        this.loadDate(date);
    },

    onShow: function () {
        var date = dates.resolveDate({});
        if (date !== this.data.currentDate) {
            this.loadDate(date);
        } else {
            this.setData({ strip: dates.stripData(this.data.currentDate) });
        }
        this.checkRemoteUpdate();
    },

    // 启动时若拉到新交易日，提示用户切换到最新一天
    checkRemoteUpdate: function () {
        var app = null;
        try { app = typeof getApp === 'function' ? getApp() : null; } catch (e) { app = null; }
        if (!app || !app.globalData || !app.globalData.hasUpdate) return;
        var dates = app.globalData.updatedDates || [];
        app.globalData.hasUpdate = false;
        var latest = dates[0];
        if (!latest) return;
        var self = this;
        wx.showModal({
            title: '有新的复盘数据',
            content: latest + ' 的复盘已更新，是否立即查看？',
            confirmText: '查看',
            cancelText: '稍后',
            success: function (res) {
                if (!res.confirm) return;
                wx.setStorageSync('review_date', latest);
                self.loadDate(latest);
            }
        });
    },

    onDateChange: function (event) {
        dates.switchDate(event.detail.date);
    },

    goDaily: function (event) {
        var date = event.currentTarget.dataset.date || this.data.currentDate;
        nav.go('/pages/daily/daily', { date: date });
    },

    goTech: function () {
        nav.go('/pages/tech/tech', { date: this.data.currentDate });
    },

    goLhb: function () {
        nav.go('/pages/lhb/lhb', { date: this.data.currentDate });
    },

    copyLink: fmt.copyLink
});
