// 列表分页渲染工具：首屏优先 + 触底增量加载。
// 目的：避免一次性 setData 上百项造成小程序首屏卡顿（setData 数据量越大，
// 视图层与逻辑层的通信开销越高，微信建议单次控制在 256KB 内并分批）。
//
// 状态分工：
//   source  原始全量数据（永不因筛选而丢失）
//   all     经筛选后的集合
//   visible 当前已渲染进视图层的部分
var PAGE_SIZE = 20;

function createList(options) {
  var opt = options || {};
  var pageSize = opt.pageSize || PAGE_SIZE;

  return {
    pageSize: pageSize,
    source: [],
    all: [],
    visible: [],
    rendered: 0,
    done: false,
    filterFn: null,

    // 装载原始数据并渲染第一页
    reset: function (source) {
      this.source = source || [];
      this.all = this.source.slice();
      this.rendered = 0;
      this.done = false;
      this.visible = [];
      this.more();
    },

    // 重新筛选（保留已渲染数量，不丢原始数据）
    refilter: function (filterFn) {
      this.filterFn = filterFn || null;
      this.all = this.filterFn ? this.source.filter(this.filterFn) : this.source.slice();
      this.rendered = Math.min(this.rendered, this.all.length);
      this.visible = this.all.slice(0, this.rendered);
      if (this.rendered < this.all.length) this.done = false;
      return this.all.length;
    },

    // 再渲染一页
    more: function () {
      if (this.done) return false;
      var next = Math.min(this.rendered + this.pageSize, this.all.length);
      this.visible = this.all.slice(0, next);
      this.rendered = next;
      this.done = next >= this.all.length;
      return true;
    },

    hasMore: function () {
      return !this.done;
    },

    total: function () {
      return this.all.length;
    }
  };
}

module.exports = { createList: createList, PAGE_SIZE: PAGE_SIZE };
