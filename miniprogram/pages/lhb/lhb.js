var store = require('../../utils/store.js');
var fmt = require('../../utils/format.js');
var dates = require('../../utils/dates.js');
var listUtil = require('../../utils/list.js');

Page({
    data: {
        date: '',
        strip: [],
        rows: [],
        visible: [],
        total: 0,
        hasMore: false,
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
        var rows = (snap.lhb || []).map(function (r) {
            var net = r.net;
            return {
                code: r.code,
                name: r.name,
                buy: fmt.num(r.buy, 0),
                sell: fmt.num(r.sell, 0),
                net: net === null || net === undefined ? '未核实' : fmt.num(net, 0),
                netClass: net === null || net === undefined ? '' : (net >= 0 ? 'up' : 'down'),
                buyStruct: r.buyStruct || '—',
                sellStruct: r.sellStruct || '—',
                note: r.note || '—'
            };
        });
        this.list = listUtil.createList({ pageSize: 20 });
        this.list.reset(rows);
        this.setData({
            date: date,
            strip: dates.stripData(date),
            viewState: 'ready'
        });
        this.setData({
            visible: this.list.visible,
            total: this.list.total(),
            hasMore: this.list.hasMore()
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

    onReachBottom: function () {
        if (!this.list || !this.list.hasMore()) return;
        this.list.more();
        this.setData({
            visible: this.list.visible,
            hasMore: this.list.hasMore()
        });
    },

    copyLink: fmt.copyLink
});
