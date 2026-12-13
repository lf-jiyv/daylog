/* ==========================================================================
   core/namespace.js
   全局命名空间。所有模块都挂到 window.DayLog 下，避免污染全局。
   ========================================================================== */

(function (global) {
  'use strict';

  var DayLog = (global.DayLog = global.DayLog || {});

  DayLog.version = '1.0.0';
  DayLog.name = '日迹';

  /**
   * 等待 DOM 就绪。
   * @param {Function} fn
   */
  DayLog.ready = function (fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else {
      fn();
    }
  };
})(window);
