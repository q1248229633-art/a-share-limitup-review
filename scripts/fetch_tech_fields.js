const fs = require('fs');
const path = require('path');
const { call } = require(process.argv[2]);
const P = process.argv[3];
const DATE = process.argv[4];
const DEEP = process.argv[5] || (P + 'deep_tech_list.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const deep = JSON.parse(fs.readFileSync(DEEP, 'utf8'));
const outFile = path.join(P, 'tech_' + DATE + '.json');
let out = {};
try { out = JSON.parse(fs.readFileSync(outFile, 'utf8')); } catch (e) { out = {}; }

const FIELDS = ['开盘价（单位：元）', '最高价（单位：元）', '最低价（单位：元）', '收盘价',
    '换手率（单位：%）', '量比', 'KDJ随机指标',
    'MACD指数平滑异同平均（MACD指标选项：DIFF）', 'MACD指数平滑异同平均（MACD指标选项：DEA）',
    '区间最长涨停天数', '创历史新高'];

async function ask(q) {
    try {
        const r = await call('stock', 'get_stock_performance', { query: q });
        let t = r.data.result.content[0].text;
        try { const o = JSON.parse(t); if (o.data && o.data.answer) t = o.data.answer; } catch (e) { }
        return String(t);
    } catch (e) { console.error('ASKERR', e.message); return ''; }
}

// 按表头名逐列匹配，不依赖返回顺序
function parseByHeader(txt) {
    const lines = txt.split('\n');
    const res = {};
    for (let i = 0; i < lines.length; i++) {
        if (!lines[i].startsWith('|')) continue;
        const hdr = lines[i].split('|').slice(1, -1).map(s => s.trim());
        if (!hdr.length || hdr[0] !== '证券代码') continue;
        let j = i + 2;
        while (j < lines.length && lines[j].startsWith('|')) {
            const cells = lines[j].split('|').slice(1, -1).map(s => s.trim());
            const code = (cells[0] || '').slice(0, 6);
            if (/^\d{6}$/.test(code)) {
                const o = res[code] || {};
                hdr.forEach((h, k) => { if (h && h !== '日期' && cells[k] !== undefined && cells[k] !== '') o[h] = cells[k]; });
                res[code] = o;
            }
            j++;
        }
        i = j - 1;
    }
    return res;
}

(async () => {
    const batches = [];
    for (let i = 0; i < deep.length; i += 8) batches.push(deep.slice(i, i + 8));
    for (let k = 0; k < batches.length; k++) {
        const names = batches[k].map(x => x.name).join('、');
        const txt = await ask(names + '在' + DATE + '的' + FIELDS.join('、'));
        const res = parseByHeader(txt);
        for (const c of Object.keys(res)) out[c] = Object.assign(out[c] || {}, res[c]);
        console.log('batch ' + (k + 1) + '/' + batches.length + ' got=' + Object.keys(res).length);
        await sleep(900);
    }
    fs.writeFileSync(outFile, JSON.stringify(out, null, 2), 'utf8');
    console.log('SAVED', outFile, 'codes=', Object.keys(out).length);
    const k0 = Object.keys(out)[0];
    if (k0) console.log('sample', k0, JSON.stringify(out[k0]));
})();
