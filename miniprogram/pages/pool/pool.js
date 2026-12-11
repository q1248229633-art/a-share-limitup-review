var store = require('../../utils/store.js');
var fmt = require('../../utils/format.js');
var dates = require('../../utils/dates.js');
var nav = require('../../utils/nav.js');
var listUtil = require('../../utils/list.js');

Page({
    data: {
        date: '',
        strip: [],
        keyword: '',
        filter: 'all',
        visible: [],
        total: 0,
        hasMore: false,
        viewState: 'loading'
    },

    onLoad: function (query) {
        var date = dates.resolveDate({ query: query });
        var filter = query.deep === '1' ? 'deep' : 'all';
        this.loadDate(date, filter);
    },

    // 按指定交易日装载。切换日期会丢弃原有筛选，回到「全部」。
    loadDate: function (date, filter) {
        var snap = date ? store.get(date) : null;
        if (!snap) {
            this.setData({ viewState: 'empty' });
            return;
        }
        // 只取列表页要用的字段，丢弃快照里用不到的键，减少 setData 体积
        var all = snap.pool.map(function (p) {
            return {
                code: p.code,
                name: p.name,
                board: p.board,
                theme: p.theme || '—',
                px: fmt.num(p.px),
                zdp: p.zdp === null || p.zdp === undefined ? '未核实' : fmt.num(p.zdp) + '%',
                hs: fmt.num(p.hs, 1) + '%',
                seal: p.sealAmt === null || p.sealAmt === undefined ? '未核实' : fmt.num(p.sealAmt, 0) + '万',
                cap: p.floatCap === null || p.floatCap === undefined ? '未核实' : fmt.num(p.floatCap) + '亿',
                cum: p.cum === null || p.cum === undefined ? '未核实' : fmt.num(p.cum) + '亿',
                shape: p.shape || '—',
                first: p.first || '—',
                zbc: p.zbc === null || p.zbc === undefined ? '未核实' : String(p.zbc),
                quality: p.quality || '—',
                conf: p.conf || '—',
                deep: !!p.deep,
                st: p.name.indexOf('ST') >= 0
            };
        });
        this.list = listUtil.createList({ pageSize: 20 });
        this.list.reset(all);
        this.setData({ date: date, strip: dates.stripData(date), filter: filter || 'all', viewState: 'ready' });
        this.apply();
    },

    // 交易日切换：原地重载（涨停池是 tabBar 页，不能 redirectTo）
    reloadDate: function (date) {
        this.loadDate(date, 'all');
    },

    onShow: function () {
        var date = dates.resolveDate({});
        if (date && date !== this.data.date) {
            this.loadDate(date, 'all');
        } else {
            this.setData({ strip: dates.stripData(this.data.date) });
        }
    },

    onDateChange: function (event) {
        dates.switchDate(event.detail.date);
    },

    apply: function () {
        var kw = (this.data.keyword || '').trim().toLowerCase();
        var filter = this.data.filter;
        var self = this;
        this.list.refilter(function (p) {
            if (filter === 'lianban' && !(p.board >= 2)) return false;
            if (filter === 'deep' && !p.deep) return false;
            if (filter === 'st' && !p.st) return false;
            if (!kw) return true;
            return (p.code + p.name + p.theme).toLowerCase().indexOf(kw) >= 0;
        });
        if (this.list.rendered === 0) this.list.more();
        this.setData({
            visible: this.list.visible,
            total: this.list.total(),
            hasMore: this.list.hasMore()
        });
    },

    // 触底加载更多
    onReachBottom: function () {
        if (!this.list || !this.list.hasMore()) return;
        this.list.more();
        this.setData({
            visible: this.list.visible,
            hasMore: this.list.hasMore()
        });
    },

    onKeyword: function (event) {
        this.setData({ keyword: event.detail.value });
        this.apply();
    },

    onFilter: function (event) {
        this.setData({ filter: event.currentTarget.dataset.filter });
        this.apply();
    },

    goStock: function (event) {
        var code = event.currentTarget.dataset.code;
        nav.go('/pkg-analysis/pages/stock/stock', { date: this.data.date, code: code });
    }
});
