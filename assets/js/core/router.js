/* ==========================================================================
   core/router.js
   hash 路由：#/today、#/calendar、#/records。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var routes = {};
  var currentView = null;
  var currentRoute = null;

  function parse() {
    var raw = (window.location.hash || '').replace(/^#\/?/, '');
    var parts = raw.split('?');
    var name = parts[0] || 'today';
    var params = {};
    var query = parts[1] || '';

    query.split('&').forEach(function (pair) {
      if (!pair) return;
      var index = pair.indexOf('=');
      var key = index === -1 ? pair : pair.slice(0, index);
      var value = index === -1 ? '' : pair.slice(index + 1);
      try {
        params[decodeURIComponent(key)] = decodeURIComponent(value);
      } catch (error) {
        params[key] = value;
      }
    });

    if (!routes[name]) name = 'today';
    return { name: name, params: params };
  }

  function render(scrollTop) {
    var route = parse();
    var view = routes[route.name] || routes.today;
    var host = document.getElementById('view-root');
    if (!host || !view) return;

    if (currentView && typeof currentView.destroy === 'function') {
      currentView.destroy();
    }

    /* 每次渲染都换一个新的根节点，避免旧视图的 root 级监听器累积。 */
    var root = host.cloneNode(false);
    host.parentNode.replaceChild(root, host);

    currentView = view;
    currentRoute = route;
    root.innerHTML = view.render(route.params);
    DayLog.icons.render(root);

    if (typeof view.mount === 'function') {
      view.mount(root, route.params);
    }

    document.title = (view.title || '日迹') + ' · 日迹';
    if (scrollTop) {
      window.scrollTo(0, 0);
    }
    DayLog.bus.emit('route:change', route);
  }

  function go(name, params) {
    var query = '';
    if (params) {
      var pairs = [];
      Object.keys(params).forEach(function (key) {
        if (params[key] === undefined || params[key] === null || params[key] === '') return;
        pairs.push(encodeURIComponent(key) + '=' + encodeURIComponent(params[key]));
      });
      if (pairs.length) query = '?' + pairs.join('&');
    }
    var next = '#/' + name + query;
    if (window.location.hash === next) {
      render(false);
    } else {
      window.location.hash = next;
    }
  }

  function start(map) {
    routes = map;
    window.addEventListener('hashchange', function () {
      render(true);
    });
    render(false);
  }

  function refresh() {
    render(false);
  }

  function current() {
    return currentRoute;
  }

  DayLog.router = {
    start: start,
    go: go,
    refresh: refresh,
    current: current
  };
})(window.DayLog = window.DayLog || {});
