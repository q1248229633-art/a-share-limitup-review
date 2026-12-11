// 交易日横向选择器（对应网页版时间轴）。纯展示 + 事件上报，不含业务逻辑。
Component({
  properties: {
    days: { type: Array, value: [] },   // [{date, weekday, active}]
    current: { type: String, value: '' }
  },
  methods: {
    onPick: function (event) {
      var date = event.currentTarget.dataset.date;
      if (!date || date === this.data.current) return;
      this.triggerEvent('change', { date: date });
    }
  }
});
