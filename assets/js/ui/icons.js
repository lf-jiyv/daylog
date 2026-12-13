/* ==========================================================================
   ui/icons.js
   全部图标自绘为内联 SVG，使用 currentColor 继承主题色，不使用 emoji / 图标库。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var ATTRS =
    'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';

  var PATHS = {
    droplet:
      '<path d="M12 3.2c3.2 3.5 5.3 6.2 5.3 8.8a5.3 5.3 0 0 1-10.6 0c0-2.6 2.1-5.3 5.3-8.8Z"/>',
    sun:
      '<circle cx="12" cy="12" r="3.6"/>' +
      '<path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5l1.5 1.5M17 17l1.5 1.5M18.5 5.5 17 7M7 17l-1.5 1.5"/>',
    leaf:
      '<path d="M19.5 4.5C13 4.2 6.2 7 5.2 13.2c-.5 3.3 1.7 5.8 4.7 5.8 5.8 0 8.7-6.3 9.6-14.5Z"/>' +
      '<path d="M4.8 19.2c2.4-4.5 5.7-7.4 10.2-9.3"/>',
    moon: '<path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2Z"/>',
    calendar:
      '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/>' +
      '<path d="M7.5 3.5V6M16.5 3.5V6M3.5 9.5h17"/>',
    list:
      '<path d="M8 6.5h11M8 12h11M8 17.5h11"/>' +
      '<circle cx="4.6" cy="6.5" r="1"/><circle cx="4.6" cy="12" r="1"/><circle cx="4.6" cy="17.5" r="1"/>',
    chart:
      '<path d="M4 19.5V4.5M4 19.5h16"/>' +
      '<path d="M7.5 15.5v-4M11.5 15.5v-7M15.5 15.5v-2.5M19 15.5v-9"/>',
    box:
      '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/>' +
      '<path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
    tag:
      '<path d="M4 4h7l9 9-7 7-9-9V4Z"/>' +
      '<circle cx="8" cy="8" r="1.4"/>',
    folder:
      '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.5Z"/>',
    file:
      '<path d="M6 3.5h7l5 5v12H6V3.5Z"/><path d="M13 3.5v5h5"/>',
    link:
      '<path d="M9.5 14.5 14.5 9.5"/><path d="M11 6.5 12.5 5a3.5 3.5 0 0 1 5 5L16 11.5"/><path d="M13 17.5 11.5 19a3.5 3.5 0 0 1-5-5L8 12.5"/>',
    star:
      '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.2 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.2 5.9-.9L12 3.5Z"/>',
    archive:
      '<path d="M4 4.5h16v4H4v-4Z"/><path d="M5 8.5v11h14v-11M9 12h6"/>',
    log:
      '<path d="M5 4.5h14v15H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    grip:
      '<circle cx="9" cy="6" r="1.1"/><circle cx="15" cy="6" r="1.1"/><circle cx="9" cy="12" r="1.1"/><circle cx="15" cy="12" r="1.1"/><circle cx="9" cy="18" r="1.1"/><circle cx="15" cy="18" r="1.1"/>',
    settings:
      '<circle cx="12" cy="12" r="3"/>' +
      '<path d="M19.2 12c0-.4 0-.8-.1-1.2l2-1.5-2-3.4-2.4 1a7.4 7.4 0 0 0-2-1.2L14.4 3h-4l-.4 2.7a7.4 7.4 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.5a7.2 7.2 0 0 0 0 2.4l-2 1.5 2 3.4 2.4-1a7.4 7.4 0 0 0 2 1.2l.4 2.7h4l.4-2.7a7.4 7.4 0 0 0 2-1.2l2.4 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z"/>',
    download:
      '<path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4 19.5h16"/>',
    upload:
      '<path d="M12 20.5v-11M7.5 14l4.5-4.5 4.5 4.5M4 4.5h16"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
    play: '<path d="M8 5.5v13l11-6.5-11-6.5Z"/>',
    pause: '<path d="M9 5v14M15 5v14"/>',
    edit: '<path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m13.5 6.5 3 3"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
    flag: '<path d="M6 21V4"/><path d="M6 4h8l2 2h3v7h-3l-2-2H6"/>',
    chevronLeft: '<path d="m14.5 6-5.5 6 5.5 6"/>',
    chevronRight: '<path d="m9.5 6 5.5 6-5.5 6"/>',
    chevronUp: '<path d="m6 14.5 6-5.5 6 5.5"/>',
    chevronDown: '<path d="m6 9.5 6 5.5 6-5.5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
    arrowRight: '<path d="M4 12h16M14.5 6.5 20 12l-5.5 5.5"/>',
    arrowLeft: '<path d="M20 12H4M9.5 6.5 4 12l5.5 5.5"/>'
  };

  /**
   * 返回 SVG 字符串。
   * @param {string} name
   * @param {string} [className]
   */
  function icon(name, className) {
    var path = PATHS[name];
    if (!path) return '';
    return '<svg class="icon ' + (className || '') + '" ' + ATTRS + '>' + path + '</svg>';
  }

  /**
   * 把 [data-icon] 元素替换为对应的 SVG。
   * 按钮等元素上的 aria-label 不会被覆盖。
   */
  function render(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll('[data-icon]');
    Array.prototype.forEach.call(nodes, function (node) {
      var name = node.getAttribute('data-icon');
      if (!PATHS[name] || node.getAttribute('data-icon-ready') === '1') return;
      node.insertAdjacentHTML('afterbegin', icon(name));
      node.setAttribute('data-icon-ready', '1');
    });
  }

  DayLog.icons = { map: PATHS, get: icon, render: render };
})(window.DayLog = window.DayLog || {});
