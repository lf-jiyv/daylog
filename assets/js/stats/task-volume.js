/* ==========================================================================
   stats/task-volume.js
   任务量：适配参考图表库 XBKCharts.dailyWeek，支持近 7 / 30 天切换。
   独立 UMD 组件，只消费 context.data；图表库由 index.html 单独加载。
   ========================================================================== */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DayLogStatsTaskVolume = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var instance = null;
  var hostRef = null;
  var range = 7;

  function fallback(host, message) {
    if (!host) return;
    host.innerHTML =
      '<article class="stats-card card"><p class="stats-empty">' +
      message +
      '</p></article>';
  }

  function labelsFor(days) {
    return {
      week: days === 30 ? '近 30 天' : '近 7 天',
      prev: days === 30 ? '前 30 天' : '前 7 天',
      avg: '同星期均值',
      total: '合计'
    };
  }

  function render() {
    return '<div class="stats-xbk" data-xbk-mount="task-volume"></div>';
  }

  function addRangeControls() {
    if (!hostRef) return;
    var actions = hostRef.querySelector('.xbk-card__actions');
    if (!actions || actions.querySelector('[data-task-range]')) return;
    actions.innerHTML =
      '<div class="stats-range-switch" role="group" aria-label="任务量统计区间">' +
      '<button type="button" class="stats-range-btn" data-task-range="7">7天</button>' +
      '<button type="button" class="stats-range-btn" data-task-range="30">30天</button>' +
      '</div>';
    Array.prototype.forEach.call(
      actions.querySelectorAll('[data-task-range]'),
      function (button) {
        button.addEventListener('click', function () {
          var next = Number(button.getAttribute('data-task-range')) || 7;
          if (next === range) return;
          range = next;
          if (instance) {
            instance.setOptions({ days: range, labels: labelsFor(range) });
          }
          Array.prototype.forEach.call(
            actions.querySelectorAll('[data-task-range]'),
            function (item) {
              item.classList.toggle(
                'is-active',
                Number(item.getAttribute('data-task-range')) === range
              );
            }
          );
        });
      }
    );
    Array.prototype.forEach.call(
      actions.querySelectorAll('[data-task-range]'),
      function (button) {
        button.classList.toggle(
          'is-active',
          Number(button.getAttribute('data-task-range')) === range
        );
      }
    );
  }

  function mount(root, context) {
    destroy();
    var host =
      root && root.querySelector
        ? root.querySelector('[data-xbk-mount="task-volume"]')
        : null;
    if (!host) return;
    hostRef = host;

    var lib = window.XBKCharts && window.XBKCharts.dailyWeek;
    if (!lib) {
      fallback(host, '参考图表库没有加载成功，请刷新页面。');
      return;
    }

    var data = (context && context.data) || {};
    if (Number(data.days) === 30) range = 30;
    try {
      instance = lib.create(host, {
        theme: 'inherit',
        height: 280,
        title: '任务量',
        emptyText: '所选日期之前还没有任务',
        days: range,
        labels: labelsFor(range),
        format: {
          value: function (value) {
            return Math.round(Number(value) || 0) + ' 件';
          }
        },
        layout: {
          showTitle: true,
          showSub: true,
          showLegend: true,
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
      addRangeControls();
    } catch (error) {
      if (window.console && console.error) {
        console.error('[task-volume] chart failed:', error);
      }
      fallback(host, '任务量图表渲染失败，请刷新页面。');
    }
  }

  function destroy() {
    if (instance) {
      try {
        instance.destroy();
      } catch (error) {
        /* ignore */
      }
      instance = null;
    }
    hostRef = null;
  }

  return {
    id: 'task-volume',
    title: '任务量',
    description: '近 7 / 30 天的每日任务数量',
    render: render,
    mount: mount,
    destroy: destroy
  };
});
