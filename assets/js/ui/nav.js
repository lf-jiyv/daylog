/* ==========================================================================
   ui/nav.js
   侧边栏 tab 的顺序与显隐。设置窗口修改后立即应用，滚轮只使用可见 tab。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var ROUTES = [
    { name: 'today', label: '今天', icon: 'sun' },
    { name: 'products', label: '产品', icon: 'box' },
    { name: 'tags', label: '标签', icon: 'tag' },
    { name: 'stats', label: '统计', icon: 'chart' },
    { name: 'logs', label: '日志', icon: 'log' },
    { name: 'records', label: '明细', icon: 'list' },
    { name: 'devlog', label: '开发日志', icon: 'file' }
  ];

  function all() {
    return ROUTES.map(function (item) {
      return { name: item.name, label: item.label, icon: item.icon };
    });
  }

  function byName(name) {
    return ROUTES.filter(function (item) {
      return item.name === name;
    })[0] || null;
  }

  function apply() {
    var nav = document.querySelector('.rail__nav');
    if (!nav) return;
    var config = DayLog.store.getNavSettings();
    var hidden = Object.create(null);
    config.hidden.forEach(function (name) {
      hidden[name] = true;
    });
    config.order.forEach(function (name) {
      var button = nav.querySelector('[data-route="' + name + '"]');
      if (!button) return;
      button.hidden = !!hidden[name];
      nav.appendChild(button);
    });
    DayLog.icons.render(nav);
  }

  function routes() {
    var config = DayLog.store.getNavSettings();
    var hidden = Object.create(null);
    config.hidden.forEach(function (name) {
      hidden[name] = true;
    });
    return config.order.filter(function (name) {
      return !hidden[name];
    });
  }

  DayLog.nav = {
    all: all,
    byName: byName,
    apply: apply,
    routes: routes
  };
})(window.DayLog = window.DayLog || {});
