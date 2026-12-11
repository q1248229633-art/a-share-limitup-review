var store = require('../../utils/store.js');
var fmt = require('../../utils/format.js');
var dates = require('../../utils/dates.js');

Page({
    data: {
        date: '',
        strip: [],
        linkCount: 0,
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
        var rulesSegs = fmt.segments(meta.rules);
        var introSegs = fmt.segments(meta.intro);
        var summarySegs = fmt.segments(meta.summary);
        var linkGroups = [rulesSegs, introSegs, summarySegs];
        picks.forEach(function (p) {
            linkGroups.push(p.whySegs, p.operationSegs);
            (p.riskSegs || []).forEach(function (g) { linkGroups.push(g); });
        });
        var allLinks = fmt.collectLinks(linkGroups);

        this.setData({
            date: date,
            strip: dates.stripData(date),
            rulesSegs: rulesSegs,
            introSegs: introSegs,
            picks: picks,
            summarySegs: summarySegs,
            linkCount: allLinks.length,
            viewState: 'ready'
        });
    },

    // 一键复制本页全部外链
    copyAllLinks: function () {
        var groups = [this.data.rulesSegs, this.data.introSegs, this.data.summarySegs];
        (this.data.picks || []).forEach(function (p) {
            groups.push(p.whySegs, p.operationSegs);
            (p.riskSegs || []).forEach(function (g) { groups.push(g); });
        });
        var links = fmt.collectLinks(groups);
        if (!links.length) {
            wx.showToast({ title: '本页没有外链', icon: 'none' });
            return;
        }
        fmt.copyText(fmt.linksToText(links), '已复制 ' + links.length + ' 条链接');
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
        wx.navigateTo({ url: '/pkg-analysis/pages/stock/stock?code=' + code + '&date=' + this.data.date });
    }
});
