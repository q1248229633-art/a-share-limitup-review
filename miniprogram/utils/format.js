// 文本渲染辅助：把复盘报告里的 Markdown 链接拆成可点击片段，并去掉加粗标记。
function segments(md) {
  if (!md) return [];
  var source = String(md);
  var out = [];
  var re = /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g;
  var last = 0;
  var match;
  function pushText(raw) {
    if (!raw) return;
    out.push({ type: 'text', text: raw.replace(/\*\*/g, '') });
  }
  while ((match = re.exec(source)) !== null) {
    pushText(source.slice(last, match.index));
    out.push({ type: 'link', text: match[1], url: match[2] });
    last = match.index + match[0].length;
  }
  pushText(source.slice(last));
  return out;
}

// 点击链接 → 复制到剪贴板。
//
// 两个坑：
// 1. WXML 的 bindtap 传进来的是 event 对象，不是 URL 字符串，
//    直接当 data 传给 setClipboardData 会因类型不符而失败（官方要求 string）。
//    这里兼容两种传参：event 对象取 dataset.url，字符串直接用。
// 2. 某些预览容器（如应用卡预览）裁剪了部分 wx API，
//    setClipboardData 可能不存在，需做能力检测并降级为弹窗展示全文。
function copyLink(arg) {
  var url = '';
  if (typeof arg === 'string') {
    url = arg;
  } else if (arg && arg.currentTarget && arg.currentTarget.dataset) {
    url = arg.currentTarget.dataset.url || '';
  }
  if (!url) return;

  // 降级：API 缺失时直接展示链接全文，用户可长按复制
  if (typeof wx.setClipboardData !== 'function') {
    showUrlModal(url);
    return;
  }

  wx.setClipboardData({
    data: String(url),
    success: function () {
      // 微信自带「内容已复制」toast，此处补充引导
      if (typeof wx.showToast === 'function') {
        setTimeout(function () {
          wx.showToast({ title: '请到浏览器打开该链接', icon: 'none', duration: 1800 });
        }, 1600);
      }
    },
    fail: function () {
      showUrlModal(url);
    }
  });
}

function showUrlModal(url) {
  if (typeof wx.showModal !== 'function') return;
  wx.showModal({
    title: '复制链接',
    content: url,
    confirmText: '知道了',
    showCancel: false
  });
}

// 复制任意文本（用于「复制本页全部外链」这类聚合操作）
function copyText(text, hint) {
  if (!text) return;
  if (typeof wx.setClipboardData !== 'function') {
    if (typeof wx.showModal === 'function') {
      wx.showModal({ title: '内容', content: String(text), confirmText: '知道了', showCancel: false });
    }
    return;
  }
  wx.setClipboardData({
    data: String(text),
    success: function () {
      if (typeof wx.showToast === 'function' && hint) {
        setTimeout(function () {
          wx.showToast({ title: hint, icon: 'none', duration: 1800 });
        }, 1600);
      }
    },
    fail: function () {
      if (typeof wx.showModal === 'function') {
        wx.showModal({ title: '内容', content: String(text), confirmText: '知道了', showCancel: false });
      }
    }
  });
}

// 收集一组 segments 里所有外链，返回「标题 + URL」的文本清单
function collectLinks(groups) {
  var out = [];
  (groups || []).forEach(function (segs) {
    (segs || []).forEach(function (s) {
      if (s && s.type === 'link' && s.url) out.push({ text: s.text, url: s.url });
    });
  });
  // 去重（同一 URL 可能出现多次）
  var seen = {};
  var uniq = [];
  out.forEach(function (l) {
    if (seen[l.url]) return;
    seen[l.url] = true;
    uniq.push(l);
  });
  return uniq;
}

function linksToText(links) {
  return (links || []).map(function (l) { return l.text + '  ' + l.url; }).join('\n');
}

function yiwan(value) {
  if (value === null || value === undefined || value === '') return '未核实';
  var n = Number(value);
  if (isNaN(n)) return String(value);
  return (n / 10000).toFixed(2) + ' 亿';
}

function num(value, digits) {
  if (value === null || value === undefined || value === '') return '未核实';
  var n = Number(value);
  if (isNaN(n)) return String(value);
  return n.toFixed(digits === undefined ? 2 : digits);
}

module.exports = {
  segments: segments,
  copyLink: copyLink,
  copyText: copyText,
  collectLinks: collectLinks,
  linksToText: linksToText,
  yiwan: yiwan,
  num: num
};
