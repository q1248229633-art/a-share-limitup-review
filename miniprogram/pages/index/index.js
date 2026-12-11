var store = require('../../utils/store.js');
var fmt = require('../../utils/format.js');
var dates = require('../../utils/dates.js');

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
        var currentDate = dates.resolveDate({ query: query });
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

    onShow: function () {
        var date = dates.resolveDate({});
        if (date !== this.data.currentDate) {
            this.onLoad({ date: date });
        } else {
            this.setData({ strip: dates.stripData(this.data.currentDate) });
        }
    },

    onDateChange: function (event) {
        dates.switchDate(event.detail.date, { reload: true });
    },

    goDaily: function (event) {
        var date = event.currentTarget.dataset.date || this.data.currentDate;
        wx.navigateTo({ url: '/pages/daily/daily?date=' + date });
    },

    goTech: function () {
        wx.navigateTo({ url: '/pages/tech/tech?date=' + this.data.currentDate });
    },

    goLhb: function () {
        wx.navigateTo({ url: '/pages/lhb/lhb?date=' + this.data.currentDate });
    },

    copyLink: fmt.copyLink
});
