var store = require('../../utils/store.js');
var fmt = require('../../utils/format.js');
var dates = require('../../utils/dates.js');

Page({
    data: {
        date: '',
        strip: [],
        linkCount: 0,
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
        var structureSegs = fmt.segments(snap.meta.market.structure_judgement);
        var footnoteSegs = fmt.segments(snap.meta.market.footnote);
        // 收集本页全部外链，供「一键复制全部链接」使用
        var linkGroups = [structureSegs, footnoteSegs];
        themes.forEach(function (t) {
            linkGroups.push(t.catalystSegs, t.riskSegs);
        });
        var allLinks = fmt.collectLinks(linkGroups);

        this.setData({
            date: date,
            strip: dates.stripData(date),
            market: snap.meta.market,
            structureSegs: structureSegs,
            footnoteSegs: footnoteSegs,
            themes: themes,
            linkCount: allLinks.length,
            viewState: 'ready'
        });
    },

    // 一键复制本页全部外链（小程序内无法直接打开外部网页，见 README 说明）
    copyAllLinks: function () {
        var groups = [this.data.structureSegs, this.data.footnoteSegs];
        (this.data.themes || []).forEach(function (t) {
            groups.push(t.catalystSegs, t.riskSegs);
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

    goPool: function () {
        wx.switchTab({ url: '/pages/pool/pool' });
    },

    goTech: function () {
        wx.navigateTo({ url: '/pkg-analysis/pages/tech/tech?date=' + this.data.date });
    },

    goLhb: function () {
        wx.navigateTo({ url: '/pages/lhb/lhb?date=' + this.data.date });
    },

    goReview: function () {
        wx.switchTab({ url: '/pages/review/review' });
    },

    goPicks: function () {
        wx.switchTab({ url: '/pages/picks/picks' });
    },

    copyLink: fmt.copyLink
});
