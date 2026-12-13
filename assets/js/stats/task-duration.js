/* ==========================================================================
   stats/task-duration.js
   标签用时占比：适配参考图表库 XBKCharts.category（环形 + 明细 + 区间切换）。
   独立 UMD 组件，只消费 context.data；图表库由 index.html 单独加载。
   ========================================================================== */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DayLogStatsTaskDuration = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var instance = null;

  /* 环形图中心空间小，用紧凑 h/min。 */
  function compactDuration(minutes) {
    if (window.DayLogStatsDuration) {
      return window.DayLogStatsDuration.compact(minutes);
    }
    var total = Math.max(0, Math.round(Number(minutes) || 0));
    var hours = Math.floor(total / 60);
    var rest = total % 60;
    if (hours && rest) return hours + 'h' + rest + 'min';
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
    return '<div class="stats-xbk" data-xbk-mount="task-duration"></div>';
  }

  function mount(root, context) {
    destroy();
    var host =
      root && root.querySelector
        ? root.querySelector('[data-xbk-mount="task-duration"]')
        : null;
    if (!host) return;

    var lib = window.XBKCharts && window.XBKCharts.category;
    if (!lib) {
      fallback(host, '参考图表库没有加载成功，请刷新页面。');
      return;
    }

    var data = (context && context.data) || {};
    try {
      instance = lib.create(host, {
        theme: 'inherit',
        height: 330,
        title: '标签用时占比',
        emptyText: '所选范围内还没有任务用时',
        range: Number(data.range) || 30,
        ranges: [7, 30, 90],
        limit: Math.max(0, Number(data.limit) || 0),
        otherLabel: '其他',
        colors: [
          'var(--accent)',
          'var(--primary)',
          'var(--accent-3)',
          'var(--mean)',
          'var(--accent-2)',
          'var(--primary-2)',
          'var(--handwritten)',
          'var(--text-muted)'
        ],
        format: {
          value: function (value) {
            return compactDuration(value);
          },
          percent: function (value) {
            return Math.round(Number(value) || 0) + '%';
          }
        },
        layout: {
          showTitle: true,
          showSub: true,
          showControls: true,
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
        now: data.nowMs || Date.now(),
        to: data.toMs
      });
    } catch (error) {
      if (window.console && console.error) {
        console.error('[task-duration] chart failed:', error);
      }
      fallback(host, '标签用时图表渲染失败，请刷新页面。');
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
    id: 'task-duration',
    title: '标签用时占比',
    description: '按标签统计任务用时，环形图 + 明细',
    render: render,
    mount: mount,
    destroy: destroy
  };
});
