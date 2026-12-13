/* ==========================================================================
   stats/duration.js
   统计图表专用时长格式：统一使用 h / min，不再显示「小时 / 分」。
   ========================================================================== */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DayLogStatsDuration = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function format(minutes) {
    var total = Math.max(0, Math.round(Number(minutes) || 0));
    var hours = Math.floor(total / 60);
    var rest = total % 60;
    if (hours && rest) return hours + 'h ' + rest + 'min';
    if (hours) return hours + 'h';
    return rest + 'min';
  }

  function compact(minutes) {
    var total = Math.max(0, Math.round(Number(minutes) || 0));
    var hours = Math.floor(total / 60);
    var rest = total % 60;
    if (hours && rest) return hours + 'h' + rest + 'min';
    if (hours) return hours + 'h';
    return rest + 'min';
  }

  function fromSeconds(seconds) {
    return format((Number(seconds) || 0) / 60);
  }

  return {
    format: format,
    compact: compact,
    fromSeconds: fromSeconds
  };
});
