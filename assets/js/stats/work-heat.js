/* ==========================================================================
   stats/work-heat.js
   工作热力：适配参考图表库 XBKCharts.heat（自然月日历 + 月份切换）。
   独立 UMD 组件，只消费 context.data；图表库由 index.html 单独加载。
   ========================================================================== */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DayLogStatsWorkHeat = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var instance = null;

  function durationText(minutes) {
    if (window.DayLogStatsDuration) {
      return window.DayLogStatsDuration.format(minutes);
    }
    var total = Math.max(0, Math.round(Number(minutes) || 0));
    var hours = Math.floor(total / 60);
    var rest = total % 60;
    if (hours && rest) return hours + 'h ' + rest + 'min';
    if (hours) return hours + 'h';
    return rest + 'min';
  }

  function fallback(host, message) {
    if (!host) return;
    host.innerHTML =
      '<article class="stats-card card"><p class="stats-empty">' +
      message +
      '</p></article>';
  }

  function render() {
    return '<div class="stats-xbk" data-xbk-mount="work-heat"></div>';
  }

  function mount(root, context) {
    destroy();
    var host =
      root && root.querySelector
        ? root.querySelector('[data-xbk-mount="work-heat"]')
        : null;
    if (!host) return;

    var lib = window.XBKCharts && window.XBKCharts.heat;
    if (!lib) {
      fallback(host, '参考图表库没有加载成功，请刷新页面。');
      return;
    }

    var data = (context && context.data) || {};
    try {
      instance = lib.create(host, {
        theme: 'inherit',
        height: 380,
        title: '工作热力',
        emptyText: '这个月还没有工作记录',
        month: data.month || null,
        monthsLimit: 12,
        weekStartsOn: 1,
        showStats: true,
        stats: ['days', 'streak', 'peak'],
        labels: {
          days: '工作天数',
          streak: '连续工作',
          peak: '最高单日',
          day: '天',
          noData: '—'
        },
        format: {
          value: function (value) {
            return durationText(value);
          }
        },
        layout: {
          showTitle: true,
          showSub: true,
          showControls: true,
          showCorners: false
        },
        behavior: {
          tooltip: true,
          animation: true,
          responsive: true,
          persist: false,
          click: true
        },
        data: { entries: data.entries || [] },
        now: data.nowMs || Date.now()
      });
    } catch (error) {
      if (window.console && console.error) {
        console.error('[work-heat] chart failed:', error);
      }
      fallback(host, '工作热力图表渲染失败，请刷新页面。');
    }
  }

  function destroy() {
    if (!instance) return;
    try {
      instance.destroy();
    } catch (error) {
      /* ignore */
    }
    instance = null;
  }

  return {
    id: 'work-heat',
    title: '工作热力',
    description: '按月查看每天的工作时长、工作天数与连续天数',
    render: render,
    mount: mount,
    destroy: destroy
  };
});
