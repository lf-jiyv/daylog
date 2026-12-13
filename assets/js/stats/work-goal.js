/* ==========================================================================
   stats/work-goal.js
   工时目标：适配参考图表库 XBKCharts.budget（本周 / 本月目标进度）。
   独立 UMD 组件，只消费 context.data；图表库由 index.html 单独加载。
   ========================================================================== */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DayLogStatsWorkGoal = factory();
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
    return '<div class="stats-xbk" data-xbk-mount="work-goal"></div>';
  }

  function mount(root, context) {
    destroy();
    var host =
      root && root.querySelector
        ? root.querySelector('[data-xbk-mount="work-goal"]')
        : null;
    if (!host) return;

    var lib = window.XBKCharts && window.XBKCharts.budget;
    if (!lib) {
      fallback(host, '参考图表库没有加载成功，请刷新页面。');
      return;
    }

    var data = (context && context.data) || {};
    try {
      instance = lib.create(host, {
        theme: 'inherit',
        height: 270,
        title: '工时目标',
        emptyText: '还没有设置工时目标',
        budgets: {
          weekly: Number(data.weeklyMinutes) || 0,
          monthly: Number(data.monthlyMinutes) || 0
        },
        scopes: [
          { key: 'week', label: '本周' },
          { key: 'month', label: '本月' }
        ],
        labels: {
          noteOver: '本月已超出目标 ',
          noteSlow: '本月进度慢于时间 ',
          noteFast: '本月进度快于时间 ',
          noteOnTime: '本月与时间进度一致',
          forecast: '预计达到 ',
          perDay: '每天 ',
          remain: '剩余 ',
          noBudget: '未设置目标'
        },
        format: {
          value: function (value) {
            return durationText(value);
          },
          percent: function (value) {
            return Math.round(Number(value) || 0) + '%';
          }
        },
        layout: {
          showTitle: true,
          showSub: true,
          showCorners: false
        },
        behavior: {
          tooltip: false,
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
        console.error('[work-goal] chart failed:', error);
      }
      fallback(host, '工时目标图表渲染失败，请刷新页面。');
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
    id: 'work-goal',
    title: '工时目标',
    description: '本周 / 本月工时目标进度与预测',
    render: render,
    mount: mount,
    destroy: destroy
  };
});
