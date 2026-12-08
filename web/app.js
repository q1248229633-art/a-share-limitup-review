/* A股涨停复盘网页版 · 渲染与交互 */
(function () {
  'use strict';
  const D = window.REVIEW_DATA;
  if (!D) { document.body.innerHTML = '<p style="padding:32px">数据未加载，请先运行 build_web_data.py 生成 data.js。</p>'; return; }

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (v, d) => (v == null || v === '—' || v === '') ? '未核实' : Number(v).toFixed(d == null ? 2 : d);
  const signed = (v, d) => (v == null) ? '未核实' : (Number(v) >= 0 ? '+' : '') + Number(v).toFixed(d == null ? 2 : d);
  const trendClass = (v) => v == null ? 'muted' : (Number(v) > 0 ? 'up' : (Number(v) < 0 ? 'down' : 'muted'));
  const arrow = (v) => v == null ? '' : (Number(v) > 0 ? '↑' : (Number(v) < 0 ? '↓' : '→'));

  // 把 [标题](url) 转成可点击链接，其余按纯文本转义
  function mdLinks(text) {
    if (!text) return '—';
    const re = /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g;
    let out = '', last = 0, m;
    while ((m = re.exec(String(text))) !== null) {
      out += esc(String(text).slice(last, m.index));
      out += '<a href="' + esc(m[2]) + '" target="_blank" rel="noopener noreferrer">' + esc(m[1]) + '</a>';
      last = re.lastIndex;
    }
    out += esc(String(text).slice(last));
    return out;
  }

  /* ---------- 主题 ---------- */
  const saved = localStorage.getItem('review-theme');
  if (saved === 'dark' || saved === 'light') document.documentElement.dataset.theme = saved;
  $('#theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('review-theme', next);
  });

  /* ---------- 顶栏 ---------- */
  const topbar = $('#topbar');
  window.addEventListener('scroll', () => topbar.classList.toggle('scrolled', window.scrollY > 8), { passive: true });
  const sections = $$('main section[id]');
  const navLinks = $$('.nav a');
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id));
    });
  }, { rootMargin: '-100px 0px -70% 0px' });
  sections.forEach(s => io.observe(s));

  /* ---------- §1 ---------- */
  $('#brand-date').textContent = D.meta.date + ' · 七段 v2.1';
  const M = D.meta.market || {};
  $('#structure-banner').innerHTML = mdLinks(M.structure_judgement || '未核实');
  const metrics = [
    ['涨停家数（主口径）', M.zt_count, ''],
    ['跌停家数', M.dt_count, ''],
    ['炸板 / 封板率', (M.broken_count || '—') + ' 家 / ' + (M.seal_rate || '—'), 'warn'],
    ['两市成交额及增减', M.amount, ''],
    ['上证 / 深成 / 创业板指', M.indices, ''],
    ['连板高度与只数', M.ladder, ''],
    ['连板晋级率', M.promotion, ''],
    ['上涨 / 下跌家数', M.updown, ''],
  ];
  $('#metric-grid').innerHTML = metrics.map(([label, value, cls]) =>
    '<article class="metric-card"><p class="metric-label">' + esc(label) + '</p>' +
    '<p class="metric-value ' + cls + '">' + esc(value == null ? '未核实' : value) + '</p>' +
    '<p class="metric-source">公开数据整理</p></article>').join('');
  $('#footnotes').innerHTML = esc(M.footnote || '口径差异与数据缺口见当日配置。');

  /* ---------- 通用表格 ---------- */
  function renderTable(tableId, cols, rows, rowFn) {
    const table = $(tableId);
    $('thead', table).innerHTML = '<tr>' + cols.map(c =>
      '<th scope="col" class="' + (c.num ? 'num' : '') + '">' + esc(c.label) + '</th>').join('') + '</tr>';
    $('tbody', table).innerHTML = rows.length
      ? rows.map(r => '<tr' + (rowFn && rowFn.attr ? ' ' + rowFn.attr(r) : '') + '>' +
          cols.map(c => '<td class="' + (c.num ? 'num' : '') + '">' + c.cell(r) + '</td>').join('') + '</tr>').join('')
      : '<tr><td class="empty" colspan="' + cols.length + '">暂无数据</td></tr>';
  }

  /* ---------- §2 主线 ---------- */
  renderTable('#theme-table', [
    { label: '主线', cell: r => '<strong>' + esc(r[0]) + '</strong>' },
    { label: '家数', num: true, cell: r => esc(r[1]) },
    { label: '代表股', cell: r => esc(r[2]) },
    { label: '驱动', cell: r => mdLinks(r[3]) },
    { label: '确认度', cell: r => '<span class="badge badge-' + String(r[4]).toLowerCase() + '">' + esc(r[4]) + '</span>' },
    { label: '关键证伪', cell: r => esc(r[5]) },
  ], D.themes || []);

  /* ---------- §3 涨停池 ---------- */
  const pool = D.pool || [];
  const filters = { board: 'all', shape: 'all', conf: 'all', q: '' };

  function initChips(containerId, key, options) {
    const box = $(containerId);
    options.forEach(([value, label]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = label;
      b.setAttribute('aria-pressed', value === 'all' ? 'true' : 'false');
      b.addEventListener('click', () => {
        filters[key] = value;
        $$('.chip', box).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        renderPool();
      });
      box.appendChild(b);
    });
  }
  initChips('#board-filters', 'board', [['all', '全部'], ['1', '首板'], ['2', '2板'], ['3', '3板+']]);
  initChips('#shape-filters', 'shape', [['all', '全部'], ['连续吸筹', '连续吸筹'], ['洗盘反包', '洗盘反包'], ['事件脉冲', '事件脉冲'], ['板弱资金', '板弱资金']]);
  initChips('#conf-filters', 'conf', [['all', '全部'], ['B', 'B'], ['C', 'C']]);

  let sortKey = 'board', sortDir = -1;
  $('#pool-search').addEventListener('input', e => { filters.q = e.target.value.trim().toLowerCase(); renderPool(); });

  function boardLabel(b) { return b >= 2 ? b + '板' : '首板'; }
  function filteredPool() {
    return pool.filter(r => {
      if (filters.board === '1' && r.board !== 1) return false;
      if (filters.board === '2' && r.board !== 2) return false;
      if (filters.board === '3' && r.board < 3) return false;
      if (filters.shape !== 'all' && r.shape !== filters.shape) return false;
      if (filters.conf !== 'all' && r.conf !== filters.conf) return false;
      if (filters.q) {
        const hay = (r.code + ' ' + r.name + ' ' + r.theme).toLowerCase();
        if (hay.indexOf(filters.q) < 0) return false;
      }
      return true;
    }).sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'string') return av.localeCompare(bv, 'zh-CN') * sortDir;
      return (av - bv) * sortDir;
    });
  }

  const poolCols = [
    { key: 'code', label: '代码', cell: r => '<span class="tech-code">' + esc(r.code) + '</span>' },
    { key: 'name', label: '名称', cell: r => '<strong>' + esc(r.name) + '</strong>' },
    { key: 'board', label: '板', cell: r => '<span class="badge badge-board">' + boardLabel(r.board) + '</span>' },
    { key: 'theme', label: '板块', cell: r => esc(r.theme) },
    { key: 'px', label: '收盘', num: true, cell: r => fmt(r.px) },
    { key: 'zdp', label: '涨幅%', num: true, cell: r => '<span class="' + trendClass(r.zdp) + '">' + signed(r.zdp) + '</span>' },
    { key: 'hs', label: '换手%', num: true, cell: r => fmt(r.hs) },
    { key: 'sealAmt', label: '封单(万)', num: true, cell: r => r.sealAmt ? r.sealAmt.toLocaleString('zh-CN') : '未核实' },
    { key: 'floatCap', label: '流通市值(亿)', num: true, cell: r => fmt(r.floatCap) },
    { key: 'f0', label: 'T-2', num: true, cell: r => '<span class="' + trendClass(r.f3[0]) + '">' + signed(r.f3[0]) + '</span>' },
    { key: 'f1', label: 'T-1', num: true, cell: r => '<span class="' + trendClass(r.f3[1]) + '">' + signed(r.f3[1]) + '</span>' },
    { key: 'f2', label: 'T', num: true, cell: r => '<span class="' + trendClass(r.f3[2]) + '">' + signed(r.f3[2]) + '</span>' },
    { key: 'cum', label: '3日累计', num: true, cell: r => '<strong class="' + trendClass(r.cum) + '">' + signed(r.cum) + '</strong>' },
    { key: 'chg5', label: '3日涨幅%', num: true, cell: r => fmt(r.chg5, 1) },
    { key: 'shape', label: '资金形态', cell: r => '<span class="badge badge-shape">' + esc(r.shape) + '</span>' },
    { key: 'first', label: '首封', cell: r => esc(r.first) },
    { key: 'openMin', label: '开板分钟', num: true, cell: r => esc(r.openMin) },
    { key: 'zbc', label: '炸板次数', num: true, cell: r => esc(r.zbc) },
    { key: 'sealed', label: '收盘封住', cell: r => r.sealed ? '是' : '—' },
    { key: 'quality', label: '封成质量', cell: r => '<span class="badge badge-quality">' + esc(r.quality) + '</span>' },
    { key: 'ann', label: '公告', cell: r => r.ann ? '<a href="' + esc(r.ann.url) + '" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">' + esc(r.ann.title) + '</a>' : '无' },
    { key: 'conf', label: '确认度', cell: r => '<span class="badge badge-' + r.conf.toLowerCase() + '">' + r.conf + '</span>' },
  ];

  function renderPool() {
    const list = filteredPool();
    $('#pool-count').textContent = '显示 ' + list.length + ' / ' + pool.length + ' 只';
    renderTable('#pool-table', poolCols, list, {
      attr: r => 'class="row-click" data-code="' + esc(r.code) + '" tabindex="0" role="button" aria-label="查看 ' + esc(r.name) + ' 详情"'
    });
    $$('#pool-table tbody tr[data-code]').forEach(tr => {
      const open = () => openDrawer(tr.getAttribute('data-code'), tr);
      tr.addEventListener('click', open);
      tr.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    });
  }
  $$('#pool-table thead th').forEach(() => {}); // 表头在 renderTable 重建，排序绑定在下方统一处理
  $('#pool-table').addEventListener('click', e => {
    const th = e.target.closest('thead th');
    if (!th) return;
    const cols = ['code','name','board','theme','px','zdp','hs','sealAmt','floatCap','f0','f1','f2','cum','chg5','shape','first','openMin','zbc','sealed','quality','ann','conf'];
    const idx = $$('#pool-table thead th').indexOf(th);
    const key = cols[idx];
    if (!key) return;
    const mapKey = { f0: 'f3', f1: 'f3', f2: 'f3' }[key] || key;
    if (sortKey === mapKey || (key.startsWith('f') && sortKey === 'f3')) sortDir = -sortDir;
    else { sortKey = mapKey; sortDir = key === 'code' || key === 'name' || key === 'theme' ? 1 : -1; }
    renderPool();
  });
  renderPool();

  /* ---------- 抽屉 ---------- */
  const drawer = $('#drawer'), backdrop = $('#drawer-backdrop');
  let lastFocus = null;
  function openDrawer(code, trigger) {
    const r = pool.find(x => x.code === code);
    if (!r) return;
    lastFocus = trigger || document.activeElement;
    $('#drawer-code').textContent = r.code + ' · ' + boardLabel(r.board);
    $('#drawer-title').textContent = r.name;
    const items = [
      ['所属板块', r.theme], ['收盘价', fmt(r.px)], ['涨幅', signed(r.zdp) + '%'],
      ['换手率', fmt(r.hs) + '%'], ['封单', r.sealAmt ? r.sealAmt.toLocaleString('zh-CN') + '万' : '未核实'],
      ['流通市值', fmt(r.floatCap) + '亿'], ['T-2 主力', signed(r.f3[0]) + '亿'],
      ['T-1 主力', signed(r.f3[1]) + '亿'], ['T 主力', signed(r.f3[2]) + '亿'],
      ['3 日累计', signed(r.cum) + '亿'], ['资金形态', r.shape], ['首封', r.first],
      ['开板分钟', r.openMin], ['炸板次数', r.zbc], ['封成质量', r.quality], ['确认度', r.conf],
    ];
    $('#drawer-body').innerHTML =
      '<div class="detail-block"><h3>关键数据</h3><dl class="detail-grid">' +
      items.map(([k, v]) => '<div class="detail-item"><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') +
      '</dl></div>' +
      '<div class="detail-block"><h3>公告</h3><p class="detail-text">' +
      (r.ann ? '<a href="' + esc(r.ann.url) + '" target="_blank" rel="noopener noreferrer">' + esc(r.ann.title) + '｜' + esc(r.ann.date) + '</a>' : '窗口期无公司公告') +
      '</p></div>' +
      '<div class="detail-block"><h3>催化</h3><p class="detail-text">' +
      (r.deep ? mdLinks(r.drive) : '深度摘要仅覆盖 DEEP 子集') + '</p></div>' +
      '<div class="detail-block"><h3>证伪</h3><p class="detail-text">' +
      (r.deep ? esc(r.risk) : '深度摘要仅覆盖 DEEP 子集') + '</p></div>';
    backdrop.hidden = false; drawer.hidden = false; drawer.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => drawer.classList.add('open'));
    $('#drawer-close').focus();
  }
  function closeDrawer() {
    drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true');
    setTimeout(() => { drawer.hidden = true; backdrop.hidden = true; }, 260);
    if (lastFocus) lastFocus.focus();
  }
  $('#drawer-close').addEventListener('click', closeDrawer);
  backdrop.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !drawer.hidden) closeDrawer(); });

  /* ---------- §4 龙虎 ---------- */
  renderTable('#lhb-table', [
    { label: '代码', cell: r => '<span class="tech-code">' + esc(r.code) + '</span>' },
    { label: '名称', cell: r => '<strong>' + esc(r.name) + '</strong>' },
    { label: '买额(万)', num: true, cell: r => r.buy.toLocaleString('zh-CN') },
    { label: '卖额(万)', num: true, cell: r => r.sell.toLocaleString('zh-CN') },
    { label: '净额(万)', num: true, cell: r => '<span class="' + trendClass(r.net) + '">' + signed(r.net, 0) + '</span>' },
    { label: '买方结构', cell: r => esc(r.buyStruct) },
    { label: '卖方结构', cell: r => esc(r.sellStruct) },
    { label: '要点', cell: r => esc(r.note) },
  ], D.lhb || []);

  /* ---------- §5 复核 ---------- */
  renderTable('#prev-table', [
    { label: '代码', cell: r => '<span class="tech-code">' + esc(r.code) + '</span>' },
    { label: '名称', cell: r => esc(r.name) },
    { label: '今日涨跌%', num: true, cell: r => '<span class="' + trendClass(r.chg) + '">' + signed(r.chg) + '</span>' },
    { label: '状态', cell: r => '<span class="badge badge-' + (r.state === '连板' ? 'a' : (r.state === '跌超5%' ? 'c' : 'b')) + '">' + esc(r.state) + '</span>' },
  ], (D.prev || []).slice().sort((a, b) => b.chg - a.chg));

  /* ---------- §6 技术 ---------- */
  function renderTechText(text) {
    const lines = String(text || '').split('\n').map(x => x.trim()).filter(Boolean);
    let html = '', list = [];
    const flush = () => { if (list.length) { html += '<ul>' + list.map(x => '<li>' + esc(x.replace(/^- /, '')) + '</li>').join('') + '</ul>'; list = []; } };
    lines.forEach(line => {
      if (line.startsWith('- ')) { list.push(line); return; }
      flush(); html += '<p>' + esc(line) + '</p>';
    });
    flush();
    // 保留 **加粗** 的语义
    return html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  }
  $('#tech-grid').innerHTML = (D.tech || []).map((t, i) =>
    '<article class="tech-card" id="tech-' + i + '">' +
      '<button class="tech-head" type="button" aria-expanded="false" aria-controls="tech-body-' + i + '">' +
        '<span><span class="tech-name">' + esc(t.name) + '</span> <span class="tech-code">' + esc(t.code) + '</span> <span class="badge badge-board">' + boardLabel(t.board) + '</span></span>' +
        '<span class="tech-chevron" aria-hidden="true">⌄</span>' +
      '</button>' +
      '<div class="tech-body" id="tech-body-' + i + '"><div class="tech-inner">' +
        (t.sections || []).map(s => '<div class="tech-sec"><h4>' + esc(s.title) + '</h4>' + renderTechText(s.text) + '</div>').join('') +
      '</div></div>' +
    '</article>').join('');
  $$('.tech-head').forEach(btn => btn.addEventListener('click', () => {
    const card = btn.closest('.tech-card');
    const open = card.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
  }));

  /* ---------- §7 优选 ---------- */
  const pm = D.pickMeta || {};
  $('#pick-intro').innerHTML = mdLinks(pm.rules) + (pm.intro ? '<br><br>' + mdLinks(pm.intro) : '');
  $('#pick-grid').innerHTML = (D.picks || []).map((p, i) =>
    '<article class="pick-card"><p class="pick-rank">优选 ' + (i + 1) + '</p>' +
      '<h3>' + esc(p.name) + ' <span class="tech-code">(' + esc(p.code) + ')</span></h3>' +
      '<div class="pick-item"><h4>入选理由</h4><p>' + esc(p.why) + '</p></div>' +
      '<div class="pick-item"><h4>关键风险</h4><ul>' + (p.risks || []).map(r => '<li>' + esc(r) + '</li>').join('') + '</ul></div>' +
      '<div class="pick-item op"><h4>操作建议</h4><p>' + renderTechText(p.operation) + '</p></div>' +
      '<div class="pick-item"><h4>次日盘面核对清单</h4><ul>' + (p.checklist || []).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' +
    '</article>').join('');
  $('#pick-summary').innerHTML = mdLinks(pm.summary || '');
})();
