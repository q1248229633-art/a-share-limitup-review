// 分包数据层：技术深度正文与个股详情的驱动/证伪长文本。
//
// 为什么独立于主包的 utils/store.js：
//   微信规则 —— 分包可以 require 主包，但主包不能 require 分包。
//   这些长文本只被分包内的技术深度页与个股详情页使用，
//   因此必须与代码同处一个分包，由分包内的模块负责加载。
var db = require('../data/index.js');

function get(date) {
  return db.get(date);
}

function summary(date) {
  return db.summary(date);
}

module.exports = {
  get: get,
  summary: summary,
  updatedAt: db.updatedAt
};
