/* ==========================================================================
   stats/sample-duration.js
   统计组件样板：不依赖 DayLog，只使用 context 提供的数据与格式化函数。
   可复制到其他项目，通过 DayLogStatsSample.render(context) 直接调用。
   ========================================================================== */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DayLogStatsSample = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * 标准组件接口 v1：
   * - id / title / description
   * - render(context) -> HTML string
   * - mount(root, context) 可选；destroy() 可选
   *
   * context.data.daily: [{ date, label, minutes }]
   * context.format.duration(minutes): string
   */
  return {
    id: 'sample-duration',
    title: '样板：每日时长',
    description: '展示 context.data.daily 的通用柱状图组件',
    render: function (context) {
      var data = (context && context.data) || {};
      var daily = Array.isArray(data.daily) ? data.daily : [];
      var format = (context && context.format) || {};
      var duration =
        typeof format.duration === 'function'
          ? format.duration
          : function (minutes) {
              return String(minutes || 0) + ' min';
            };
      var max = daily.reduce(function (top, item) {
        return Math.max(top, Number(item.minutes) || 0);
      }, 0);
      var bars = daily
        .map(function (item) {
          var minutes = Math.max(0, Number(item.minutes) || 0);
          var width = max ? Math.max(2, Math.round((minutes / max) * 100)) : 0;
          return (
            '<div class="sample-duration__row">' +
            '<span class="sample-duration__label">' +
            escapeHTML(item.label || item.date || '') +
            '</span>' +
            '<span class="sample-duration__track"><span class="sample-duration__fill" style="width:' +
            width +
            '%"></span></span>' +
            '<span class="sample-duration__value">' +
            escapeHTML(duration(minutes)) +
            '</span>' +
            '</div>'
          );
        })
        .join('');
      return (
        '<article class="stats-card card sample-duration">' +
        '<header class="stats-card__head"><div>' +
        '<h2>样板：每日时长</h2>' +
        '<p>独立文件组件，可复制到其他项目直接调用</p>' +
        '</div><span class="tag tag--quiet">sample</span></header>' +
        '<div class="sample-duration__bars">' +
        (bars || '<p class="stats-empty">context.data.daily 为空。</p>') +
        '</div>' +
        '</article>'
      );
    }
  };
});
