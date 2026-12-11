var store = require('../../utils/analysisStore.js');   // 分包数据：tech / detail
var core = require('../../../utils/store.js');          // 主包数据：pool / lhb（分包可 require 主包）
var fmt = require('../../../utils/format.js');
var dates = require('../../../utils/dates.js');
var nav = require('../../../utils/nav.js');

Page({
    data: {
        date: '',
        code: '',
        stock: null,
        metrics: [],
        driveSegs: [],
        riskSegs: [],
        ann: null,
        lhb: null,
        techSections: [],
        viewState: 'loading'
    },

    onLoad: function (query) {
        var date = dates.resolveDate({ query: query });
        var snap = date ? store.get(date) : null;        // 分包：tech / detail
        var base = date ? core.get(date) : null;          // 主包：pool / lhb
        if (!snap || !base) {
            this.setData({ viewState: 'empty' });
            return;
        }
        var code = query.code;
        var stock = null;
        for (var i = 0; i < base.pool.length; i++) {
            if (base.pool[i].code === code) { stock = base.pool[i]; break; }
        }
        if (!stock) {
            this.setData({ viewState: 'empty' });
            return;
        }
        var tech = null;
        for (var j = 0; j < (snap.tech || []).length; j++) {
            if (snap.tech[j].code === code) { tech = snap.tech[j]; break; }
        }
        var lhb = null;
        for (var k = 0; k < base.lhb.length; k++) {
            if (base.lhb[k].code === code) { lhb = base.lhb[k]; break; }
        }
        var f3 = stock.f3 || [];
        var metrics = [
            { label: '收盘价', value: fmt.num(stock.px) },
            { label: '涨幅', value: stock.zdp === null || stock.zdp === undefined ? '未核实' : fmt.num(stock.zdp) + '%' },
            { label: '换手率', value: fmt.num(stock.hs, 1) + '%' },
            { label: '封单', value: stock.sealAmt === null || stock.sealAmt === undefined ? '未核实' : fmt.num(stock.sealAmt, 0) + '万' },
            { label: '流通市值', value: stock.floatCap === null || stock.floatCap === undefined ? '未核实' : fmt.num(stock.floatCap) + '亿' },
            { label: '3日累计', value: stock.cum === null || stock.cum === undefined ? '未核实' : fmt.num(stock.cum) + '亿' },
            { label: '3日主力', value: f3.length ? f3.map(function (v) { return fmt.num(v) + '亿'; }).join(' / ') : '未核实' },
            { label: '资金形态', value: stock.shape || '—' },
            { label: '首封', value: stock.first || '未核实' },
            { label: '开板分钟', value: stock.openMin || '未核实' },
            { label: '炸板次数', value: stock.zbc === null || stock.zbc === undefined ? '未核实' : String(stock.zbc) },
            { label: '收盘封住', value: stock.sealed ? '是' : '否' },
            { label: '封成质量', value: stock.quality || '—' },
            { label: '确认度', value: stock.conf || '—' },
            { label: '5日涨幅', value: stock.chg5 === null || stock.chg5 === undefined ? '未核实' : fmt.num(stock.chg5, 1) + '%' }
        ];
        var techSections = tech ? (tech.sections || []).map(function (sec) {
            return { title: sec.title, segs: fmt.segments(sec.text) };
        }) : [];
        var lhbView = null;
        if (lhb) {
            lhbView = {
                buy: fmt.yiwan(lhb.buy),
                sell: fmt.yiwan(lhb.sell),
                net: fmt.yiwan(lhb.net),
                buyStruct: lhb.buyStruct || '—',
                sellStruct: lhb.sellStruct || '—',
                note: lhb.note || '—'
            };
        }
        // 驱动与证伪已从 pool 拆到 detail 表，列表页不再携带这些长文本
        var detail = (snap.detail || {})[code] || {};
        this.setData({
            date: date,
            code: code,
            stock: stock,
            metrics: metrics,
            driveSegs: fmt.segments(detail.drive),
            riskSegs: fmt.segments(detail.risk),
            ann: stock.ann || null,
            lhb: lhbView,
            techSections: techSections,
            viewState: 'ready'
        });
    },

    copyLink: fmt.copyLink
});
