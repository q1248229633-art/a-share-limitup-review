var store = require('../../utils/store.js');
var fmt = require('../../utils/format.js');
var dates = require('../../utils/dates.js');
var nav = require('../../utils/nav.js');

Page({
    data: {
        date: '',
        strip: [],
        market: null,
        structureSegs: [],
        footnoteSegs: [],
        themes: [],
        viewState: 'loading'
    },

    onLoad: function (query) {
        var date = dates.resolveDate({ query: query });
        this.loadDate(date);
    },

    loadDate: function (date) {
        var snap = date ? store.get(date) : null;
        if (!snap) {
            this.setData({ viewState: 'empty' });
            return;
        }
        var themes = (snap.themes || []).map(function (row) {
            return {
                name: row[0],
                count: row[1],
                leaders: row[2],
                catalystSegs: fmt.segments(row[3]),
                conf: row[4],
                riskSegs: fmt.segments(row[5])
            };
        });
        this.setData({
            date: date,
            strip: dates.stripData(date),
            market: snap.meta.market,
            structureSegs: fmt.segments(snap.meta.market.structure_judgement),
            footnoteSegs: fmt.segments(snap.meta.market.footnote),
            themes: themes,
            viewState: 'ready'
        });
    },

    // 交易日切换：原地重载，不做跳转
    reloadDate: function (date) {
        this.loadDate(date);
    },

    onShow: function () {
        var date = dates.resolveDate({});
        if (date && date !== this.data.date) {
            this.loadDate(date);
        } else {
            this.setData({ strip: dates.stripData(this.data.date) });
        }
    },

    onDateChange: function (event) {
        dates.switchDate(event.detail.date);
    },

    goPool: function () {
        wx.switchTab({ url: '/pages/pool/pool' });
    },

    goTech: function () {
        nav.go('/pkg-analysis/pages/tech/tech', { date: this.data.date });
    },

    goLhb: function () {
        nav.go('/pages/lhb/lhb', { date: this.data.date });
    },

    goReview: function () {
        wx.switchTab({ url: '/pages/review/review' });
    },

    goPicks: function () {
        wx.switchTab({ url: '/pages/picks/picks' });
    },

    copyLink: fmt.copyLink
});
