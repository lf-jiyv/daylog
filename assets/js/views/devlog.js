/* ==========================================================================
   views/devlog.js
   开发日志：按版本倒序展示当前开发摘要。版本号入口，不参与侧边栏 tab。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var views = (DayLog.views = DayLog.views || {});

  function entryHTML(entry) {
    var current = entry.version === DayLog.version;
    return (
      '<article class="devlog-card card' +
      (current ? ' is-current' : '') +
      '">' +
      '<header class="devlog-card__head">' +
      '<div class="devlog-card__version">' +
      '<span class="devlog-card__v">v' +
      e(entry.version) +
      '</span>' +
      (current ? '<span class="tag tag--quiet">当前版本</span>' : '') +
      '</div>' +
      '<span class="devlog-card__date">' +
      e(entry.date) +
      '</span>' +
      '</header>' +
      '<h2 class="devlog-card__title">' +
      e(entry.title) +
      '</h2>' +
      '<ul class="devlog-card__list">' +
      entry.items
        .map(function (item) {
          return '<li>' + e(item) + '</li>';
        })
        .join('') +
      '</ul>' +
      '</article>'
    );
  }

  function render() {
    var entries = (DayLog.devlog && DayLog.devlog.entries) || [];
    return (
      '<section class="view view--devlog" aria-labelledby="devlog-title">' +
      '<header class="view__head">' +
      '<div>' +
      '<p class="view__eyebrow">版本轨迹</p>' +
      '<h1 class="view__title" id="devlog-title">开发日志</h1>' +
      '<p class="view__sub">当前 v' +
      e(DayLog.version) +
      ' · 按版本倒序，记录这一版为什么改。</p>' +
      '</div>' +
      '<button type="button" class="button button--quiet" data-route="today">返回今天</button>' +
      '</header>' +
      '<div class="view__body">' +
      '<div class="devlog-list">' +
      entries.map(entryHTML).join('') +
      '</div>' +
      '</div>' +
      '</section>'
    );
  }

  views.devlog = {
    title: '开发日志',
    render: render
  };
})(window.DayLog = window.DayLog || {});
