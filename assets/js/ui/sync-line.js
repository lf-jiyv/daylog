/* ==========================================================================
   ui/sync-line.js
   顶部同步细线。任何「翻页 / 开窗 / 记账 / 改预算」类状态变化调用一次 pulse。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var timer = null;
  var frame = 0;
  var lastPulse = 0;

  function pulse() {
    var line = document.getElementById('sync-line');
    if (!line) return;

    var now = Date.now();
    if (now - lastPulse < 220) return;
    lastPulse = now;

    line.classList.remove('is-active');
    window.cancelAnimationFrame(frame);
    frame = window.requestAnimationFrame(function () {
      line.classList.add('is-active');
    });

    window.clearTimeout(timer);
    timer = window.setTimeout(function () {
      line.classList.remove('is-active');
    }, 700);
  }

  DayLog.syncLine = { pulse: pulse };
})(window.DayLog = window.DayLog || {});
