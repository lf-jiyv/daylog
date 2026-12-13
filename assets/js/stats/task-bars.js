/* ==========================================================================
   stats/task-bars.js
   任务用时条形图：每条任务的用时 + 审核用时。
   支持任务类型多选、日期段多选、分页与每页条数。独立 UMD 组件。
   ========================================================================== */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DayLogStatsTaskBars = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var active = null;

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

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

  function optionsHTML(kind, options) {
    return options
      .map(function (item) {
        var value = kind === 'periods' ? item.key : item.value;
        return (
          '<label class="task-bars-option">' +
          '<input type="checkbox" data-task-filter="' +
          kind +
          '" value="' +
          escapeHTML(value) +
          '" />' +
          '<span>' +
          escapeHTML(item.label) +
          '</span>' +
          '<em>' +
          Number(item.count || 0) +
          '</em>' +
          '</label>'
        );
      })
      .join('');
  }

  function filterHTML(kind, label, options) {
    if (!options.length) return '';
    return (
      '<details class="task-bars-filter" data-task-filter-box="' +
      kind +
      '">' +
      '<summary><span data-task-filter-summary="' +
      kind +
      '">' +
      label +
      '：全部</span><span class="task-bars-caret" aria-hidden="true">▾</span></summary>' +
      '<div class="task-bars-menu">' +
      '<button type="button" class="task-bars-clear" data-task-clear="' +
      kind +
      '">全部（不筛选）</button>' +
      '<div class="task-bars-options">' +
      optionsHTML(kind, options) +
      '</div></div></details>'
    );
  }

  function todayKey() {
    var d = new Date();
    var pad = function (value) { return String(value).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function dateRangeHTML() {
    return (
      '<div class="task-bars-dates" data-task-dates>' +
      '<span class="task-bars-dates__label">日期段</span>' +
      '<button type="button" class="task-bars-date" data-task-date="start" ' +
      'aria-label="选择开始日期">开始日期</button>' +
      '<span class="task-bars-dates__sep">—</span>' +
      '<button type="button" class="task-bars-date" data-task-date="end" ' +
      'aria-label="选择结束日期"></button>' +
      '<button type="button" class="task-bars-date-clear" data-task-date-clear ' +
      'aria-label="清除日期筛选" title="清除日期筛选">×</button>' +
      '</div>'
    );
  }

  function render(context) {
    var data = (context && context.data) || {};
    var rows = Array.isArray(data.rows) ? data.rows : [];
    var pageSize = Number(data.pageSize) || 10;
    return (
      '<article class="stats-card card task-bars-card" data-task-bars-root>' +
      '<header class="stats-card__head task-bars-head"><div>' +
      '<h2>任务用时</h2>' +
      '<p>用时与审核用时 · 共 ' +
      rows.length +
      ' 条任务</p>' +
      '</div><div class="task-bars-legend">' +
      '<span><i class="task-bars-dot task-bars-dot--work"></i>用时</span>' +
      '<span><i class="task-bars-dot task-bars-dot--audit"></i>审核</span>' +
      '</div></header>' +
      '<div class="task-bars-filters">' +
      '<div class="task-bars-filter-group">' +
      filterHTML('types', '任务类型', data.types || []) +
      dateRangeHTML() +
      '</div>' +
      '<label class="task-bars-page-size">每页 <select data-task-page-size>' +
      [5, 10, 20, 50]
        .map(function (value) {
          return (
            '<option value="' +
            value +
            '"' +
            (value === pageSize ? ' selected' : '') +
            '>' +
            value +
            '</option>'
          );
        })
        .join('') +
      '</select> 条</label>' +
      '</div>' +
      '<div class="task-bars-list" data-task-bars-list></div>' +
      '<div class="task-bars-foot">' +
      '<span class="task-bars-count" data-task-count></span>' +
      '<div class="task-bars-pager">' +
      '<button type="button" class="button button--quiet button--small" data-task-prev>上一页</button>' +
      '<span class="task-bars-page" data-task-page>1 / 1</span>' +
      '<button type="button" class="button button--quiet button--small" data-task-next>下一页</button>' +
      '</div></div>' +
      '</article>'
    );
  }

  function mount(root, context) {
    destroy();
    var card = root && root.querySelector
      ? root.querySelector('[data-task-bars-root]')
      : null;
    if (!card) return;
    var data = (context && context.data) || {};
    var allRows = Array.isArray(data.rows) ? data.rows : [];
    var list = card.querySelector('[data-task-bars-list]');
    var count = card.querySelector('[data-task-count]');
    var pageLabel = card.querySelector('[data-task-page]');
    var prev = card.querySelector('[data-task-prev]');
    var next = card.querySelector('[data-task-next]');
    var sizeSelect = card.querySelector('[data-task-page-size]');
    var state = {
      types: [],
      startDate: '',
      endDate: todayKey(),
      page: 1,
      pageSize: Number(data.pageSize) || 10
    };

    function selectionFor(kind) {
      return kind === 'types' ? state.types : [];
    }

    function filteredRows() {
      return allRows.filter(function (row) {
        if (state.types.length && state.types.indexOf(row.type) === -1) return false;
        if (state.startDate && state.endDate) {
          if (row.date < state.startDate || row.date > state.endDate) return false;
        }
        return true;
      });
    }

    function updateDateButtons() {
      var startButton = card.querySelector('[data-task-date="start"]');
      var endButton = card.querySelector('[data-task-date="end"]');
      if (startButton) {
        startButton.textContent = state.startDate || '开始日期';
        startButton.classList.toggle('is-set', !!state.startDate);
      }
      if (endButton) {
        endButton.textContent = state.endDate || '结束日期';
        endButton.classList.toggle('is-set', !!state.endDate);
      }
    }

    function updateSummaries() {
      var node = card.querySelector('[data-task-filter-summary="types"]');
      if (!node) return;
      node.textContent =
        '任务类型：' +
        (state.types.length ? '已选 ' + state.types.length + ' 项' : '全部');
    }

    function rowHTML(row, max) {
      var width = max > 0 ? (row.totalMinutes / max) * 100 : 0;
      var workPct = row.totalMinutes > 0 ? (row.workMinutes / row.totalMinutes) * 100 : 0;
      var auditPct = row.totalMinutes > 0 ? (row.auditMinutes / row.totalMinutes) * 100 : 0;
      return (
        '<div class="task-bar-row">' +
        '<div class="task-bar-head">' +
        '<span class="task-bar-no">' +
        escapeHTML(row.number || '—') +
        '</span>' +
        '<span class="task-bar-title" title="' +
        escapeHTML(row.title) +
        '">' +
        escapeHTML(row.title) +
        '</span>' +
        '<span class="task-bar-type">' +
        escapeHTML(row.type) +
        '</span>' +
        '<span class="task-bar-date">' +
        escapeHTML(row.date) +
        '</span>' +
        '</div>' +
        '<div class="task-bar-line">' +
        '<div class="task-bar-track"><div class="task-bar-total" style="width:' +
        width.toFixed(2) +
        '%">' +
        '<span class="task-bar-work" style="width:' +
        workPct.toFixed(2) +
        '%"></span>' +
        '<span class="task-bar-audit" style="width:' +
        auditPct.toFixed(2) +
        '%"></span>' +
        '</div></div>' +
        '<div class="task-bar-meta">' +
        '<span>用时 <b>' +
        escapeHTML(durationText(row.workMinutes)) +
        '</b></span>' +
        '<span>审核 <b>' +
        (row.auditPending
          ? '待审核'
          : escapeHTML(durationText(row.auditMinutes))) +
        '</b></span>' +
        '</div></div></div>'
      );
    }

    function paint() {
      var rows = filteredRows();
      var max = rows.reduce(function (top, row) {
        return Math.max(top, row.totalMinutes);
      }, 1);
      var pages = Math.max(1, Math.ceil(rows.length / state.pageSize));
      state.page = Math.max(1, Math.min(pages, state.page));
      var start = (state.page - 1) * state.pageSize;
      var slice = rows.slice(start, start + state.pageSize);
      if (list) {
        list.innerHTML = slice.length
          ? slice
              .map(function (row) {
                return rowHTML(row, max);
              })
              .join('')
          : '<div class="task-bars-empty">' +
            escapeHTML(data.emptyText || '没有匹配的任务。') +
            '</div>';
      }
      updateDateButtons();
      if (count) {
        count.textContent =
          '共 ' +
          rows.length +
          ' 条' +
          (rows.length ? ' · 当前第 ' + (start + 1) + '–' + (start + slice.length) + ' 条' : '');
      }
      if (pageLabel) pageLabel.textContent = state.page + ' / ' + pages;
      if (prev) prev.disabled = state.page <= 1;
      if (next) next.disabled = state.page >= pages;
      updateSummaries();
    }

    card.addEventListener('change', function (event) {
      var filter = event.target.closest('[data-task-filter]');
      if (filter) {
        var kind = filter.getAttribute('data-task-filter');
        var value = filter.value;
        var listValues = selectionFor(kind);
        if (filter.checked) {
          if (listValues.indexOf(value) === -1) listValues.push(value);
        } else {
          var index = listValues.indexOf(value);
          if (index > -1) listValues.splice(index, 1);
        }
        state.page = 1;
        paint();
        return;
      }
      if (event.target === sizeSelect) {
        state.pageSize = Number(sizeSelect.value) || 10;
        state.page = 1;
        paint();
      }
    });

    card.addEventListener('click', function (event) {
      var dateClear = event.target.closest('[data-task-date-clear]');
      if (dateClear) {
        state.startDate = '';
        state.endDate = todayKey();
        state.page = 1;
        paint();
        return;
      }
      var dateButton = event.target.closest('[data-task-date]');
      if (dateButton) {
        if (!window.DayLog || !window.DayLog.datePicker) return;
        var which = dateButton.getAttribute('data-task-date');
        window.DayLog.datePicker.open(dateButton, {
          value:
            which === 'start'
              ? state.startDate || state.endDate || todayKey()
              : state.endDate || todayKey(),
          max: todayKey(),
          onSelect: function (value) {
            if (which === 'start') {
              state.startDate = value;
              if (!state.endDate || state.startDate > state.endDate) {
                state.endDate = state.startDate;
              }
            } else {
              state.endDate = value;
              if (state.startDate && state.endDate < state.startDate) {
                state.startDate = state.endDate;
              }
            }
            state.page = 1;
            paint();
          }
        });
        return;
      }
      var clear = event.target.closest('[data-task-clear]');
      if (clear) {
        var kind = clear.getAttribute('data-task-clear');
        var listValues = selectionFor(kind);
        listValues.length = 0;
        Array.prototype.forEach.call(
          card.querySelectorAll('[data-task-filter="' + kind + '"]'),
          function (box) {
            box.checked = false;
          }
        );
        state.page = 1;
        paint();
        return;
      }
      if (event.target.closest('[data-task-prev]')) {
        state.page -= 1;
        paint();
        return;
      }
      if (event.target.closest('[data-task-next]')) {
        state.page += 1;
        paint();
      }
    });

    paint();
    active = {
      destroy: function () {
        active = null;
      }
    };
  }

  function destroy() {
    if (!active) return;
    active.destroy();
    active = null;
  }

  return {
    id: 'task-bars',
    title: '任务用时',
    description: '每条任务的用时与审核用时，支持类型/日期筛选和分页',
    render: render,
    mount: mount,
    destroy: destroy
  };
});
