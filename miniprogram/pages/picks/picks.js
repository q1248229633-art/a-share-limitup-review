var store = require('../../utils/store.js');
var fmt = require('../../utils/format.js');
var dates = require('../../utils/dates.js');
var nav = require('../../utils/nav.js');

Page({
    data: {
        date: '',
        strip: [],
        rulesSegs: [],
        introSegs: [],
        picks: [],
        summarySegs: [],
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
        var meta = snap.pickMeta || {};
        var picks = (snap.picks || []).map(function (p, idx) {
            return {
                rank: idx + 1,
                name: p.name,
                code: p.code,
                whySegs: fmt.segments(p.why),
                riskSegs: (p.risks || []).map(function (r) { return fmt.segments(r); }),
                operationSegs: fmt.segments(p.operation),
                checklist: p.checklist || []
            };
        });
        this.setData({
            date: date,
            strip: dates.stripData(date),
            rulesSegs: fmt.segments(meta.rules),
            introSegs: fmt.segments(meta.intro),
            picks: picks,
            summarySegs: fmt.segments(meta.summary),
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

    copyLink: fmt.copyLink,

    goStock: function (event) {
        var code = event.currentTarget.dataset.code;
        if (!code) return;
        nav.go('/pkg-analysis/pages/stock/stock', { code: code, date: this.data.date });
    }
});
