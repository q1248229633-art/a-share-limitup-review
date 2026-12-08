const fs = require('fs');
const path = require('path');
const { call } = require(process.argv[2]);
const P = process.argv[3];
const PREV_DATE = process.argv[4];   // 上一交易日（如 2026-12-04）
const NEXT_DATE = process.argv[5];   // 本交易日（如 2026-12-07）
const OUT = process.argv[6];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function askRaw(tool, q) {
    try {
        const r = await call('stock', tool, { query: q });
        let t = r.data.result.content[0].text;
        // MCP 返回的 text 是 JSON 字符串，表格在 data.answer 里
        try {
            const o = JSON.parse(t);
            if (o && o.data && o.data.answer) t = o.data.answer;
        } catch (e) { }
        return String(t);
    } catch (e) { console.error('ASKERR', e.message); return ''; }
}
const ask = q => askRaw('get_stock_performance', q);

(async () => {
    // 1. 上一交易日涨停池
    const txt = await askRaw('search_stocks', PREV_DATE + '涨停的股票');
    const rows = txt.split('\n').filter(l => /^\|\s*\d{6}\.[A-Z]{2}\s*\|/.test(l))
        .map(l => l.split('|').slice(1, -1).map(s => s.trim()));
    console.log('上一交易日涨停池', rows.length, '只');
    await sleep(900);

    // 2. 取这些票在 PREV_DATE 与 NEXT_DATE 的收盘价（分批，避免多主体查询截断）
    const price = {};
    const BATCH = 8;
    for (let i = 0; i < rows.length; i += BATCH) {
        const chunk = rows.slice(i, i + BATCH);
        const names = chunk.map(r => r[1]).join('、');
        const txt2 = await ask(names + '在' + PREV_DATE + '和' + NEXT_DATE + '的收盘价');
        for (const l of txt2.split('\n')) {
            if (!l.startsWith('|')) continue;
            const c = l.split('|').slice(1, -1).map(s => s.trim());
            if (c.length < 4 || !/^\d{6}\./.test(c[0] || '')) continue;
            const code = c[0].slice(0, 6), d = (c[2] || '').replace(/-/g, ''), px = parseFloat(c[3]);
            if (!isNaN(px) && d) { price[code] = price[code] || {}; price[code][d] = px; }
        }
        console.log('  价格批次', Math.floor(i / BATCH) + 1, '累计覆盖', Object.keys(price).length, '只');
        await sleep(900);
    }

    const pd = PREV_DATE.replace(/-/g, ''), nd = NEXT_DATE.replace(/-/g, '');
    const out = [];
    for (const r of rows) {
        const code = r[0].slice(0, 6);
        const p0 = (price[code] || {})[pd], p1 = (price[code] || {})[nd];
        if (p0 == null || p1 == null) continue;
        const chg = (p1 / p0 - 1) * 100;
        out.push({ '证券代码': r[0], '证券简称': r[1], 'time': NEXT_DATE + ' 15:00:00',
                   '最新价': p1, '涨跌幅': chg, '成交额': '', '换手率': '' });
    }
    fs.writeFileSync(OUT, JSON.stringify(out, null, 2), 'utf8');
    console.log('SAVED', OUT, 'rows=', out.length);
    const up = out.filter(x => x['涨跌幅'] >= 9.8).length;
    console.log('其中涨停', up, '只，样本', out.slice(0, 3));
})();
