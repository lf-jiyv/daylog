/* ==========================================================================
   views/calendar.js
   月历 + 任务量/工时热力。点击某天查看当天记录。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var views = (DayLog.views = DayLog.views || {});
  var WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

  function actualSeconds(task) {
    return DayLog.schema.actualSeconds(task);
  }

  function monthKey(cursor) {
    return cursor.year + '-' + DayLog.format.pad2(cursor.month);
  }

  function tasksInMonth(cursor) {
    var prefix = monthKey(cursor) + '-';
    return DayLog.store.getTasks().filter(function (task) {
      return task.date.indexOf(prefix) === 0 && task.status !== 'canceled';
    });
  }

  function monthStats(cursor) {
    var tasks = tasksInMonth(cursor);
    var seconds = tasks.reduce(function (sum, task) {
      return sum + actualSeconds(task);
    }, 0);
    var days = Object.create(null);
    tasks.forEach(function (task) {
      days[task.date] = true;
    });
    return {
      tasks: tasks.length,
      minutes: Math.round(seconds / 60),
      days: Object.keys(days).length
    };
  }

  function heatLevel(seconds) {
    if (!seconds) return 0;
    var goal = DayLog.store.getDailyGoalMinutes() * 60;
    var ratio = seconds / goal;
    if (ratio < 0.25) return 1;
    if (ratio < 0.5) return 2;
    if (ratio < 1) return 3;
    return 4;
  }

  function dayHTML(date, dayNumber, tasks, today, currentMonth) {
    if (!date) {
      return '<span class="calendar-day calendar-day--blank" aria-hidden="true"></span>';
    }
    var seconds = tasks.reduce(function (sum, task) {
      return sum + actualSeconds(task);
    }, 0);
    var minutes = Math.round(seconds / 60);
    var level = heatLevel(seconds);
    var classes = [
      'calendar-day',
      'heat-' + level,
      date === today ? 'is-today' : '',
      tasks.length ? 'has-tasks' : '',
      !currentMonth ? 'is-outside' : ''
    ]
      .filter(Boolean)
      .join(' ');

    return (
      '<button type="button" class="' +
      classes +
      '" data-date="' +
      e(date) +
      '" aria-label="' +
      e(
        DayLog.format.dateLabel(date) +
          '，' +
          tasks.length +
          ' 条任务，' +
          minutes +
          ' 分钟'
      ) +
      '">' +
      '<span class="calendar-day__num">' +
      dayNumber +
      '</span>' +
      (minutes
        ? '<span class="calendar-day__min data-num">' + minutes + '</span>'
        : '') +
      '</button>'
    );
  }

  function buildGrid(cursor, today) {
    var first = new Date(cursor.year, cursor.month - 1, 1);
    var offset = (first.getDay() + 6) % 7;
    var days = new Date(cursor.year, cursor.month, 0).getDate();
    var tasksByDate = Object.create(null);

    tasksInMonth(cursor).forEach(function (task) {
      if (!tasksByDate[task.date]) tasksByDate[task.date] = [];
      tasksByDate[task.date].push(task);
    });

    var cells = [];
    var totalCells = Math.ceil((offset + days) / 7) * 7;
    for (var i = 0; i < totalCells; i += 1) {
      var dayNumber = i - offset + 1;
      if (dayNumber < 1 || dayNumber > days) {
        cells.push('<span class="calendar-day calendar-day--blank" aria-hidden="true"></span>');
        continue;
      }
      var date = monthKey(cursor) + '-' + DayLog.format.pad2(dayNumber);
      cells.push(dayHTML(date, dayNumber, tasksByDate[date] || [], today, true));
    }
    return cells.join('');
  }

  function dayPanelHTML(date) {
    var tasks = DayLog.store
      .getTasks()
      .filter(function (task) {
        return task.date === date;
      })
      .sort(function (a, b) {
        return String(a.createdAt).localeCompare(String(b.createdAt));
      });
    var seconds = tasks.reduce(function (sum, task) {
      return sum + actualSeconds(task);
    }, 0);

    return (
      '<div class="day-panel">' +
      '<p class="day-panel__date data-num">' +
      e(DayLog.format.dateLabel(date)) +
      '</p>' +
      '<p class="day-panel__stats">' +
      tasks.length +
      ' 条任务 · ' +
      DayLog.format.duration(Math.round(seconds / 60)) +
      '</p>' +
      (tasks.length
        ? '<div class="day-panel__list">' +
          tasks
            .map(function (task) {
              var meta = DayLog.schema.statusMeta(task.status);
              return (
                '<div class="day-task">' +
                '<span class="status-dot status-dot--' +
                task.status +
                '" title="' +
                e(meta.label) +
                '"></span>' +
                '<div class="day-task__main">' +
                '<div class="day-task__title">' +
                e(task.title) +
                '</div>' +
                '<div class="day-task__meta">' +
                e(task.category) +
                (task.tagName ? ' · #' + e(task.tagName) : '') +
                (task.drawing ? ' · ' + e(task.drawing) : '') +
                ' · ' +
                e(meta.label) +
                (DayLog.schema.fieldSummary(task, 60)
                  ? ' · ' + e(DayLog.schema.fieldSummary(task, 60))
                  : '') +
                '</div>' +
                '</div>' +
                '<span class="day-task__time data-num">' +
                DayLog.format.clock(actualSeconds(task)) +
                '</span>' +
                '</div>'
              );
            })
            .join('') +
          '</div>'
        : '<div class="empty empty--day">' +
          '<div class="empty__mark" aria-hidden="true"></div>' +
          '<p class="empty__text">这一天没有任务记录。</p>' +
          '</div>') +
      '<p class="day-panel__hint">按 Esc 关闭</p>' +
      '</div>'
    );
  }

  function render() {
    var now = new Date();
    if (!this._cursor) {
      this._cursor = { year: now.getFullYear(), month: now.getMonth() + 1 };
    }
    var cursor = this._cursor;
    var today = DayLog.format.dateKey(now);
    var stats = monthStats(cursor);
    var isCurrentMonth =
      cursor.year === now.getFullYear() && cursor.month === now.getMonth() + 1;

    return (
      '<section class="view view--calendar" aria-labelledby="calendar-title">' +
      '<header class="view__head">' +
      '<div>' +
      '<p class="view__eyebrow">月度任务分布</p>' +
      '<h1 class="view__title" id="calendar-title">日历</h1>' +
      '<p class="view__sub">' +
      stats.tasks +
      ' 条任务 · ' +
      DayLog.format.duration(stats.minutes) +
      ' · 记录 ' +
      stats.days +
      ' 天' +
      '</p>' +
      '</div>' +
      '<div class="calendar-toolbar">' +
      (isCurrentMonth
        ? ''
        : '<button type="button" class="button button--quiet button--small" data-this-month>本月</button>') +
      '<button type="button" class="icon-btn" data-calendar-nav="-1" data-icon="chevronLeft" ' +
      'aria-label="上个月" title="上个月"></button>' +
      '<span class="calendar-toolbar__label">' +
      cursor.year +
      ' 年 ' +
      cursor.month +
      ' 月</span>' +
      '<button type="button" class="icon-btn" data-calendar-nav="1" data-icon="chevronRight" ' +
      'aria-label="下个月" title="下个月"></button>' +
      '</div>' +
      '</header>' +
      '<div class="view__body">' +
      '<section class="calendar-card card" aria-label="月历">' +
      '<div class="calendar-weekdays" aria-hidden="true">' +
      WEEKDAYS.map(function (day) {
        return '<span>' + day + '</span>';
      }).join('') +
      '</div>' +
      '<div class="calendar-grid">' +
      buildGrid(cursor, today) +
      '</div>' +
      '<div class="calendar-legend">' +
      '<span>少</span>' +
      '<i class="legend-swatch heat-0"></i>' +
      '<i class="legend-swatch heat-1"></i>' +
      '<i class="legend-swatch heat-2"></i>' +
      '<i class="legend-swatch heat-3"></i>' +
      '<i class="legend-swatch heat-4"></i>' +
      '<span>多</span>' +
      '<span class="calendar-legend__unit">颜色按当日任务用时 / 8 小时目标</span>' +
      '</div>' +
      '</section>' +
      '</div>' +
      '</section>'
    );
  }

  function mount(root) {
    var view = this;
    root.addEventListener('click', function (event) {
      var nav = event.target.closest('[data-calendar-nav]');
      if (nav) {
        var delta = Number(nav.getAttribute('data-calendar-nav'));
        var cursor = view._cursor;
        var date = new Date(cursor.year, cursor.month - 1 + delta, 1);
        view._cursor = { year: date.getFullYear(), month: date.getMonth() + 1 };
        DayLog.syncLine.pulse();
        DayLog.router.refresh();
        return;
      }

      if (event.target.closest('[data-this-month]')) {
        var now = new Date();
        view._cursor = { year: now.getFullYear(), month: now.getMonth() + 1 };
        DayLog.syncLine.pulse();
        DayLog.router.refresh();
        return;
      }

      var day = event.target.closest('[data-date]');
      if (day) {
        var dateKey = day.getAttribute('data-date');
        DayLog.modal.open({
          label: DayLog.format.dateLabel(dateKey),
          className: 'panel--day',
          html: dayPanelHTML(dateKey)
        });
      }
    });
  }

  views.calendar = {
    title: '日历',
    render: render,
    mount: mount
  };
})(window.DayLog = window.DayLog || {});
