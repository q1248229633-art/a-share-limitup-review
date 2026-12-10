#!/usr/bin/env node
// 批量抓取深度标的的日线收盘价（iFinD）。
// 用法: node fetch_klines.js --date 20261208 --data-dir <dir> --ifind-root <ifind-finance-data skill dir>
const fs = require('fs');
const path = require('path');

function arg(name, def) {
    const i = process.argv.indexOf('--' + name);
    return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}
const date = arg('date', '');
const dataDir = arg('data-dir', '.');
const ifindRoot = arg('ifind-root', path.join(process.env.USERPROFILE || '', '.workbuddy', 'skills', 'ifind-finance-data'));
const callPath = path.join(ifindRoot, 'scripts', 'call-node.js');
if (!fs.existsSync(callPath)) { console.error('找不到 iFinD 调用入口:', callPath); process.exit(1); }
const { call } = require(callPath);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const deepFile = fs.existsSync(path.join(dataDir, 'deep_tech_' + date + '.json'))
    ? path.join(dataDir, 'deep_tech_' + date + '.json')
    : path.join(dataDir, 'deep_tech_list.json');
const deep = JSON.parse(fs.readFileSync(deepFile, 'utf8'));
const outFile = path.join(dataDir, 'kline_close_' + date + '.json');
let all = {};
try { all = JSON.parse(fs.readFileSync(outFile, 'utf8')); } catch (e) { all = {}; }

const batches = [];
for (let i = 0; i < deep.length; i += 2) batches.push(deep.slice(i, i + 2));
const yyyy = date.slice(0, 4), mm = date.slice(4, 6), dd = date.slice(6, 8);
const end = yyyy + '-' + mm + '-' + dd;
const year = Number(yyyy);
const seg2Start = (year - 1) + '-10-21';
const SEGS = [['2026-08-20', '2026-10-20'], [seg2Start, end]];
// 自定义区间可通过环境变量覆盖
if (process.env.KLINE_SEG1) SEGS[0] = process.env.KLINE_SEG1.split('|');
if (process.env.KLINE_SEG2) SEGS[1] = process.env.KLINE_SEG2.split('|');

function parse(txt) {
    const out = {};
    for (const line of txt.split('\n')) {
        if (!line.startsWith('|')) continue;
        const c = line.split('|').slice(1, -1).map(s => s.trim());
        if (c.length < 4 || !/^\d{6}\./.test(c[0])) continue;
        const code = c[0].slice(0, 6), d = c[2].replace(/-/g, ''), px = parseFloat(c[3]);
        if (!isNaN(px)) { if (!out[code]) out[code] = {}; out[code][d] = px; }
    }
    return out;
}
async function ask(q) {
    try {
        const r = await call('stock', 'get_stock_performance', { query: q });
        let t = r.data.result.content[0].text;
        try { const o = JSON.parse(t); if (o.data && o.data.answer) t = o.data.answer; } catch (e) { }
        return parse(t);
    } catch (e) { console.error('ASKERR', e.message); return {}; }
}
(async () => {
    for (let k = 0; k < batches.length; k++) {
        const names = batches[k].map(x => x.name).join('、');
        for (const seg of SEGS) {
            const d = await ask(names + seg[0] + '至' + seg[1] + '每个交易日的收盘价');
            for (const c of Object.keys(d)) { if (!all[c]) all[c] = {}; Object.assign(all[c], d[c]); }
            await sleep(800);
        }
        console.log('batch ' + (k + 1) + '/' + batches.length + ' ' + names);
    }
    fs.writeFileSync(outFile, JSON.stringify(all, null, 2), 'utf8');
    console.log('SAVED', outFile, 'codes=', Object.keys(all).length);
})();
