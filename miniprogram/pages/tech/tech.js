var store = require('../../utils/store.js');
var fmt = require('../../utils/format.js');
var dates = require('../../utils/dates.js');

Page({
    data: {
        date: '',
        strip: [],
        cards: [],
        openIndex: -1,
        viewState: 'loading'
    },

    onLoad: function (query) {
        var date = dates.resolveDate({ query: query });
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
                sections: (t.sections || []).map(function (s) {
                    return { title: s.title, segs: fmt.segments(s.text) };
                })
            };
        });
        this.setData({
            date: date,
            strip: dates.stripData(date),
            cards: cards,
            viewState: 'ready'
        });
    },

    onShow: function () {
        var date = dates.resolveDate({});
        if (date && date !== this.data.date) {
            this.onLoad({ date: date });
        } else {
            this.setData({ strip: dates.stripData(this.data.date) });
        }
    },

    toggle: function (event) {
        var idx = Number(event.currentTarget.dataset.index);
        this.setData({ openIndex: this.data.openIndex === idx ? -1 : idx });
    },

    onDateChange: function (event) {
        dates.switchDate(event.detail.date, { reload: true });
    },

    copyLink: fmt.copyLink,

    goStock: function (event) {
        var code = event.currentTarget.dataset.code;
        if (!code) return;
        wx.navigateTo({ url: '/pages/stock/stock?code=' + code + '&date=' + this.data.date });
    }
});
