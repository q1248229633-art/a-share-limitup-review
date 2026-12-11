var store = require('../../utils/analysisStore.js');
var fmt = require('../../../utils/format.js');
var dates = require('../../../utils/dates.js');
var nav = require('../../../utils/nav.js');
var listUtil = require('../../../utils/list.js');

Page({
    data: {
        date: '',
        strip: [],
        cards: [],
        total: 0,
        hasMore: false,
        openIndex: -1,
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
        var cards = (snap.tech || []).map(function (t, idx) {
            return {
                idx: idx,
                name: t.name,
                code: t.code,
                board: t.board,
                boardText: t.board >= 2 ? t.board + ' 板' : '首板',
                // 正文按需渲染：折叠态只带标题，展开时再把 segs 填进来，
                // 避免一次性把全部技术小节文本 setData 出去
                sectionTitles: (t.sections || []).map(function (s) { return s.title; }),
                sections: []
            };
        });
        this.rawTech = snap.tech || [];
        this.list = listUtil.createList({ pageSize: 10 });
        this.list.reset(cards);
        this.setData({
            date: date,
            strip: dates.stripData(date),
            cards: this.list.visible,
            total: this.list.total(),
            hasMore: this.list.hasMore(),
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

    toggle: function (event) {
        var idx = Number(event.currentTarget.dataset.index);
        var opening = this.data.openIndex !== idx;
        var cards = this.list.visible.slice();

        if (opening) {
            // 展开时才装载该卡的正文
            var raw = (this.rawTech || []).filter(function (t) {
                return cards.some(function (c) { return c.idx === idx && c.code === t.code; });
            })[0];
            if (raw) {
                for (var i = 0; i < cards.length; i++) {
                    if (cards[i].idx === idx) {
                        cards[i].sections = (raw.sections || []).map(function (s) {
                            return { title: s.title, segs: fmt.segments(s.text) };
                        });
                        break;
                    }
                }
            }
        } else {
            // 收起时清空正文，避免常驻 data
            for (var j = 0; j < cards.length; j++) {
                if (cards[j].idx === idx) { cards[j].sections = []; break; }
            }
        }
        this.list.visible = cards;
        this.setData({
            cards: cards,
            openIndex: opening ? idx : -1
        });
    },

    // 触底加载更多技术卡
    onReachBottom: function () {
        if (!this.list || !this.list.hasMore()) return;
        this.list.more();
        this.setData({
            cards: this.list.visible,
            hasMore: this.list.hasMore()
        });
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
