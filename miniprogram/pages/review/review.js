var store = require('../../utils/store.js');
var fmt = require('../../utils/format.js');
var dates = require('../../utils/dates.js');
var listUtil = require('../../utils/list.js');

Page({
    data: {
        date: '',
        strip: [],
        visible: [],
        total: 0,
        hasMore: false,
        summary: { up: 0, down: 0, limitUp: 0, avg: '—', median: '—' },
        filter: 'all',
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
        var prev = snap.prev || [];
        var rows = prev.map(function (r) {
            var chg = r.chg;
            var cls = chg === null || chg === undefined ? '' : (chg >= 9.8 ? 'up' : (chg <= -5 ? 'down' : ''));
            return {
                code: r.code,
                name: r.name,
                chg: chg === null || chg === undefined ? '未核实' : fmt.num(chg) + '%',
                chgValue: chg || 0,
                chgClass: cls,
                state: r.state || '—',
                stateClass: r.state === '连板' ? 'up' : (r.state === '跌超5%' ? 'down' : '')
            };
        }).sort(function (a, b) { return b.chgValue - a.chgValue; });

        // 汇总统计
        var values = prev.map(function (r) { return r.chg; })
            .filter(function (v) { return v !== null && v !== undefined; });
        var up = 0, down = 0, limitUp = 0;
        values.forEach(function (v) {
            if (v > 0) up++;
            if (v < 0) down++;
            if (v >= 9.8) limitUp++;
        });
        var sorted = values.slice().sort(function (a, b) { return a - b; });
        var median = sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null;
        var avg = values.length ? values.reduce(function (a, b) { return a + b; }, 0) / values.length : null;

        this.list = listUtil.createList({ pageSize: 20 });
        this.list.reset(rows);
        this.setData({
            date: date,
            strip: dates.stripData(date),
            summary: {
                up: up, down: down, limitUp: limitUp,
                total: values.length,
                avg: avg === null ? '—' : fmt.num(avg) + '%',
                median: median === null ? '—' : fmt.num(median) + '%'
            },
            viewState: 'ready'
        });
        this.apply();
    },

    // 交易日切换：原地重载（复核是 tabBar 页）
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

    apply: function () {
        var filter = this.data.filter;
        this.list.refilter(function (r) {
            if (filter === 'limitup') return r.state === '连板';
            if (filter === 'down') return r.state === '跌超5%';
            return true;
        });
        if (this.list.rendered === 0) this.list.more();
        this.setData({
            visible: this.list.visible,
            total: this.list.total(),
            hasMore: this.list.hasMore()
        });
    },

    onReachBottom: function () {
        if (!this.list || !this.list.hasMore()) return;
        this.list.more();
        this.setData({
            visible: this.list.visible,
            hasMore: this.list.hasMore()
        });
    },

    onFilter: function (event) {
        this.setData({ filter: event.currentTarget.dataset.filter });
        this.apply();
    },

    onDateChange: function (event) {
        dates.switchDate(event.detail.date);
    },

    copyLink: fmt.copyLink
});
