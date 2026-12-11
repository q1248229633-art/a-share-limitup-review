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

function copyLink(url) {
  if (!url) return;
  wx.setClipboardData({
    data: url,
    success: function () {
      wx.showToast({ title: '链接已复制，请在浏览器打开', icon: 'none' });
    }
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
