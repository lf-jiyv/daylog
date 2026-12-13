/* ==========================================================================
   ui/toast.js
   轻提示：只用文字，不打断操作。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var timer = null;

  function show(message, tone) {
    var layer = document.getElementById('toast-layer');
    if (!layer || !message) return;

    /* 同一句话只保留一条，避免拖动等连续操作把提示堆满屏幕。 */
    Array.prototype.forEach.call(layer.children, function (child) {
      if (child.getAttribute('data-toast-message') === message) {
        layer.removeChild(child);
      }
    });

    var node = document.createElement('div');
    node.className = 'toast' + (tone === 'bad' ? ' toast--bad' : '');
    node.setAttribute('data-toast-message', message);
    node.textContent = message;
    layer.appendChild(node);

    while (layer.children.length > 3) {
      layer.removeChild(layer.firstElementChild);
    }

    window.setTimeout(function () {
      node.classList.add('is-leaving');
      window.setTimeout(function () {
        if (node.parentNode) node.parentNode.removeChild(node);
      }, 220);
    }, 2600);

    window.clearTimeout(timer);
    timer = window.setTimeout(function () {
      while (layer.children.length > 3) {
        layer.removeChild(layer.firstElementChild);
      }
    }, 300);
  }

  DayLog.toast = { show: show };
})(window.DayLog = window.DayLog || {});
