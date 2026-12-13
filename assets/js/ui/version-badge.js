/* ==========================================================================
   ui/version-badge.js
   右下角版本号 + 循环提示。提示开关和切换间隔来自设置窗口。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var dock = null;
  var label = null;
  var tip = null;
  var timer = null;
  var index = 0;
  var signature = '';

  function tips() {
    var list = DayLog.store.getVersionBadgeSettings().tips || [];
    if (!DayLog.store.getShiftWheelSwitch()) {
      list = list.filter(function (item) {
        return !/^Shift\s*\+\s*滚轮/.test(item);
      });
    }
    return list;
  }

  function showTip() {
    if (!tip) return;
    var list = tips();
    if (!list.length) {
      tip.hidden = true;
      tip.textContent = '';
      tip.removeAttribute('title');
      return;
    }
    tip.hidden = false;
    var text = list[index % list.length];
    tip.textContent = text;
    tip.setAttribute('title', text);
  }

  function stop() {
    if (timer) {
      window.clearInterval(timer);
      timer = null;
    }
  }

  function apply() {
    if (!dock) return;
    var settings = DayLog.store.getVersionBadgeSettings();
    var enabled = settings.enabled !== false;
    dock.hidden = !enabled;
    if (!enabled) {
      stop();
      signature = 'off';
      return;
    }

    var nextSignature =
      String(settings.intervalMs) +
      '|' +
      String(DayLog.store.getShiftWheelSwitch()) +
      '|' +
      settings.tips.join('\u0001');
    if (nextSignature === signature) return;
    signature = nextSignature;
    index = 0;
    stop();
    showTip();
    if (!tips().length) return;
    timer = window.setInterval(function () {
      index += 1;
      showTip();
    }, settings.intervalMs);
  }

  function init() {
    dock = document.querySelector('[data-version-dock]');
    if (!dock) return;
    label = dock.querySelector('[data-version-label]');
    tip = dock.querySelector('[data-version-tip]');
    if (label) label.textContent = 'v' + DayLog.version;
    signature = '';
    apply();
  }

  DayLog.versionBadge = {
    init: init,
    refresh: apply
  };
})(window.DayLog = window.DayLog || {});
