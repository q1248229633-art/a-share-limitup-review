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

// 点击外链 → 复制到剪贴板。
//
// 两个坑（都已按官方文档核实）：
// 1. WXML 的 bindtap 传进来的是 event 对象，不是 URL 字符串。
//    setClipboardData 的 data 参数官方要求必须是 string，直接把 event 传进去会类型不符。
//    这里兼容两种传参：event 对象取 dataset.url，字符串直接用。
// 2. 部分预览容器裁剪了 wx API，setClipboardData 可能不存在，
//    因此做能力检测并降级为弹窗展示链接全文（用户可长按复制）。
function copyLink(arg) {
  var url = '';
  if (typeof arg === 'string') {
    url = arg;
  } else if (arg && arg.currentTarget && arg.currentTarget.dataset) {
    url = arg.currentTarget.dataset.url || '';
  }
  if (!url) return;

  if (typeof wx.setClipboardData !== 'function') {
    showUrlModal(url);
    return;
  }

  wx.setClipboardData({
    data: String(url),
    success: function () {
      if (typeof wx.showToast === 'function') {
        setTimeout(function () {
          wx.showToast({ title: '已复制，请在浏览器中打开', icon: 'none', duration: 1800 });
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

module.exports = { segments: segments, copyLink: copyLink, yiwan: yiwan, num: num };
