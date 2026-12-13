/* ==========================================================================
   views/logs.js
   工作日志：按天阅读个人工作流。
   一天由若干「工作段」组成；每段只处理一个任务，步骤日志/手动日志挂在段内。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var views = (DayLog.views = DayLog.views || {});
  var sortOrder = 'desc';

  function dateTimeSecondsInput(value) {
    var date = value ? new Date(value) : null;
    if (!date || isNaN(date.getTime())) return '';
    return (
      DayLog.format.dateKey(date) +
      'T' +
      DayLog.format.pad2(date.getHours()) +
      ':' +
      DayLog.format.pad2(date.getMinutes()) +
      ':' +
      DayLog.format.pad2(date.getSeconds())
    );
  }

  function combineTime(date, time) {
    var day = DayLog.format.parseDateKey(date);
    var match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(time || ''));
    if (!day || !match) return '';
    day.setHours(Number(match[1]), Number(match[2]), Number(match[3] || 0), 0);
    return day.toISOString();
  }

  function todayKey() {
    return DayLog.format.dateKey(new Date());
  }

  function monthOf(date) {
    return String(date || '').slice(0, 7);
  }

  function validMonth(value) {
    var text = String(value || '');
    if (!/^\d{4}-\d{2}$/.test(text)) return false;
    var month = Number(text.slice(5));
    return month >= 1 && month <= 12;
  }

  function selectedDateFor(params, days) {
    var p = params || {};
    var today = todayKey();
    if (p.month && validMonth(p.month)) {
      if (p.date && monthOf(p.date) === p.month && DayLog.format.parseDateKey(p.date)) {
        return p.date;
      }
      var inMonth = days.filter(function (day) {
        return monthOf(day.date) === p.month;
      });
      return inMonth.length ? inMonth[0].date : '';
    }
    if (p.date && DayLog.format.parseDateKey(p.date)) return p.date;
    if (findDay(days, today)) return today;
    return days.length ? days[0].date : '';
  }

  function findDay(days, date) {
    return days.some(function (day) {
      return day.date === date;
    });
  }

  function monthOptions(months, selected) {
    var list = [];
    months.forEach(function (month) {
      list.push(
        '<option value="' +
          e(month) +
          '"' +
          (month === selected ? ' selected' : '') +
          '>' +
          e(DayLog.format.monthLabel(month)) +
          '</option>'
      );
    });
    return list.join('');
  }

  function fieldsHTML(log) {
    var parts = [];
    if (log.items && log.items.length) {
      log.items.forEach(function (item) {
        var values = (item.fieldDefs || [])
          .map(function (field) {
            var value = item.fields ? item.fields[field.key] : '';
            if (value == null || value === '') return '';
            if (field.type === 'datetime') value = DayLog.format.dateTimeLabel(value);
            return e(field.label) + '：' + e(String(value));
          })
          .filter(Boolean);
        if (!values.length) return;
        parts.push(
          '<span class="log-field"><b>' +
            e(item.name) +
            '</b>' +
            values.join(' · ') +
            '</span>'
        );
      });
    } else if (log.fieldDefs && log.fieldDefs.length) {
      var legacy = log.fieldDefs
        .map(function (field) {
          var value = log.fields ? log.fields[field.key] : '';
          if (value == null || value === '') return '';
          if (field.type === 'datetime') value = DayLog.format.dateTimeLabel(value);
          return e(field.label) + '：' + e(String(value));
        })
        .filter(Boolean);
      if (legacy.length) {
        parts.push('<span class="log-field">' + legacy.join(' · ') + '</span>');
      }
    }
    return parts.length ? '<div class="log-fields">' + parts.join('') + '</div>' : '';
  }

  /* 段内仍隐藏开始、创建、编辑等重复事件；状态等未挂段落的记录并入主时间线。 */
  function isQuiet(log) {
    return (
      log.type === 'created' ||
      log.type === 'created' ||
      log.type === 'started' ||
      log.type === 'resumed' ||
      log.type === 'status' ||
      log.type === 'edited' ||
      log.type === 'completed'
    );
  }

  function logPriority(log) {
    if (!log) return 4;
    if (log.type === 'workStatus' || log.type === 'online' || log.type === 'offline') return 0;
    if (
      log.type === 'started' ||
      log.type === 'resumed' ||
      log.type === 'paused' ||
      log.type === 'completed' ||
      log.type === 'interrupted'
    ) {
      return 1;
    }
    if (log.type === 'step' || log.type === 'status') return 2;
    return 3;
  }

  function compareFlow(a, b) {
    var time = DayLog.workLog.atMs(a.at) - DayLog.workLog.atMs(b.at);
    if (time) return sortOrder === 'asc' ? time : -time;
    return a.priority - b.priority;
  }

  function entryHTML(log, label) {
    var text = log.text || (label === '结束暂停' ? '恢复任务计时' : '');
    var fields = fieldsHTML(log);
    if (!text && !fields) return '';
    return (
      '<div class="log-entry' +
      (isQuiet(log) && label !== '结束暂停' ? ' log-entry--quiet' : '') +
      (label === '结束暂停' ? ' log-entry--resume' : '') +
      '" data-log-entry="' +
      e(log.id) +
      '" data-edit-log-entry title="点击编辑这条日志">' +
      '<time class="log-entry__time">' +
      e(DayLog.format.timeLabel(log.at)) +
      '</time>' +
      '<div class="log-entry__body">' +
      '<span class="log-entry__type">' +
      e(label || DayLog.workLog.typeLabel(log.type)) +
      '</span>' +
      (text ? '<p class="log-entry__text">' + e(text) + '</p>' : '') +
      fields +
      '</div>' +
      '</div>'
    );
  }

  function segmentEntriesHTML(segment) {
    var list = segment.entries
      .filter(function (log) {
        return !isQuiet(log);
      })
      .map(function (log) {
        return { log: log, label: '' };
      });

    /* 继续任务的日志是下一段的开始；在日志页补成「结束暂停」记录。 */
    if (segment.startLog && segment.startLog.type === 'resumed') {
      list.push({ log: segment.startLog, label: '结束暂停' });
    }

    list.sort(function (a, b) {
      var time = DayLog.workLog.atMs(a.log.at) - DayLog.workLog.atMs(b.log.at);
      if (time) return sortOrder === 'asc' ? time : -time;
      return logPriority(a.log) - logPriority(b.log);
    });

    return list
      .map(function (item) {
        return entryHTML(item.log, item.label);
      })
      .filter(Boolean)
      .join('');
  }

  function segmentHTML(segment) {
    var task = segment.taskId ? DayLog.store.getTask(segment.taskId) : null;
    var close = segment.closeLog;
    var stateLabel = segment.live
      ? '进行中'
      : close && close.type === 'completed'
        ? '完成'
        : close && close.type === 'interrupted'
          ? '插队暂停'
          : close &&
              close.type === 'status' &&
              close.text &&
              close.text.indexOf('进入审核') > -1
            ? '已提交'
            : close && (close.type === 'status' || close.type === 'edited')
              ? '结束'
              : '暂停';
    var stateClass = segment.live
      ? 'is-live'
      : close && close.type === 'completed'
        ? 'is-done'
        : 'is-paused';
    var label = task
      ? DayLog.format.taskLabel(task)
      : '任务已删除 · ' + (segment.taskId || '');
    var tagBits = [];
    if (task && task.tagName) tagBits.push('#' + task.tagName);
    if (task && task.category && !task.tagName) tagBits.push(task.category);

    var entries = segmentEntriesHTML(segment);
    var segDate =
      segment.startLog && segment.startLog.date
        ? segment.startLog.date
        : DayLog.format.dateKey(new Date(segment.startAt));
    var startId =
      segment.startLog && !segment.startLog.context ? segment.startLog.id : '';
    var endId = segment.closeLog ? segment.closeLog.id : '';

    return (
      '<article class="log-seg ' +
      stateClass +
      '" data-task-id="' +
      e(segment.taskId || '') +
      '" data-start-at="' +
      e(segment.startAt) +
      '" data-end-at="' +
      e(segment.endAt || '') +
      '" data-seg-start-id="' +
      e(startId) +
      '" data-seg-end-id="' +
      e(endId) +
      '" data-seg-date="' +
      e(segDate) +
      '"' +
      (segment.live
        ? ' data-live-seg data-start="' + e(segment.startAt) + '" data-seg-live="1"'
        : '') +
      '>' +
      '<div class="log-seg__rail">' +
      '<time class="log-seg__start">' +
      e(DayLog.format.timeLabel(segment.startAt)) +
      '</time>' +
      '<span class="log-seg__dur" data-seg-dur>' +
      e(DayLog.format.duration(Math.round(segment.seconds / 60))) +
      '</span>' +
      '<time class="log-seg__end" data-seg-end>' +
      (segment.endAt ? e(DayLog.format.timeLabel(segment.endAt)) : '现在') +
      '</time>' +
      '</div>' +
      '<div class="log-seg__card">' +
      '<header class="log-seg__head">' +
      '<button type="button" class="log-seg__task" data-open-task="' +
      e(segment.taskId || '') +
      '" title="查看这个任务引用的日志">' +
      e(label) +
      '</button>' +
      '<span class="log-seg__side">' +
      '<span class="log-seg__state">' +
      e(stateLabel) +
      '</span>' +
      (task
        ? '<button type="button" class="icon-btn icon-btn--sm log-seg__edit" ' +
          'data-edit-segment-time data-icon="edit" aria-label="修改这段的起止时间" ' +
          'title="修改起止时间"></button>'
        : '') +
      '</span>' +
      '</header>' +
      (tagBits.length
        ? '<p class="log-seg__meta">' + e(tagBits.join(' · ')) + '</p>'
        : '') +
      (entries
        ? '<div class="log-seg__entries">' + entries + '</div>'
        : '') +
      '</div>' +
      '</article>'
    );
  }

  function extraHTML(log) {
    var task = log.taskId ? DayLog.store.getTask(log.taskId) : null;
    var label = task
      ? DayLog.format.taskHeading(task)
      : log.taskId
        ? '已删除任务'
        : '未关联任务';
    var text = log.text || '';
    var fields = fieldsHTML(log);
    if (!text && !fields) return '';
    return (
      '<div class="log-extra" data-edit-log-entry="' +
      e(log.id) +
      '" title="点击编辑这条日志">' +
      '<time>' +
      e(DayLog.format.timeLabel(log.at)) +
      '</time>' +
      '<div class="log-extra__head">' +
      (task
        ? '<button type="button" class="log-extra__task" data-open-task="' +
          e(task.id) +
          '" title="查看该任务引用的日志">' +
          e(label) +
          '</button>'
        : '<span class="log-extra__task">' + e(label) + '</span>') +
      '<span class="log-extra__type">' +
      e(DayLog.workLog.typeLabel(log.type)) +
      '</span>' +
      '</div>' +
      '<div class="log-extra__body">' +
      (text ? '<p>' + e(text) + '</p>' : '') +
      fields +
      '</div>' +
      '</div>'
    );
  }

  function dayBodyHTML(built) {
    if (!built.segments.length && !built.extras.length) {
      return (
        '<div class="empty empty--log">' +
        '<div class="empty__mark" aria-hidden="true"></div>' +
        '<p class="empty__text">这一天还没有工作记录。</p>' +
        '</div>'
      );
    }
    var items = [];
    built.segments.forEach(function (segment) {
      items.push({
        kind: 'segment',
        at: segment.startAt,
        priority: logPriority(segment.startLog),
        segment: segment
      });
    });
    built.extras.forEach(function (log) {
      items.push({ kind: 'extra', at: log.at, priority: logPriority(log), log: log });
    });
    items.sort(compareFlow);
    return (
      '<div class="log-timeline log-timeline--merged">' +
      items
        .map(function (item) {
          return item.kind === 'segment' ? segmentHTML(item.segment) : extraHTML(item.log);
        })
        .filter(Boolean)
        .join('') +
      '</div>'
    );
  }

  function openLogEditor(logId) {
    var log = logId ? DayLog.store.getWorkLog(logId) : null;
    if (!log) {
      DayLog.toast.show('这条记录没有可编辑的日志数据', 'bad');
      return;
    }
    var task = log.taskId ? DayLog.store.getTask(log.taskId) : null;
    var html =
      '<form class="log-entry-edit" novalidate>' +
      '<div class="log-entry-edit__meta">' +
      '<span class="tag tag--quiet">' +
      e(DayLog.workLog.typeLabel(log.type)) +
      '</span>' +
      '<span>' +
      e(task ? DayLog.format.taskLabel(task) : '未关联任务') +
      '</span>' +
      '</div>' +
      '<label class="field"><span>时间</span>' +
      '<input class="input" type="datetime-local" step="1" data-entry-time value="' +
      e(dateTimeSecondsInput(log.at)) +
      '" required /></label>' +
      '<label class="field"><span>日志内容</span>' +
      '<textarea class="input textarea" data-entry-text rows="4" maxlength="500">' +
      e(log.text || '') +
      '</textarea></label>' +
      '<p class="log-entry-edit__hint">左侧时间与右侧内容会同步写回整体工作日志；开始/结束时间变化会重算工作段。</p>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '<button type="submit" class="button">保存这条日志</button>' +
      '</div>' +
      '</form>';

    DayLog.modal.open({
      label: '编辑日志',
      className: 'panel--log-entry',
      html: html,
      onMount: function (panel) {
        var form = panel.querySelector('form');
        var timeInput = panel.querySelector('[data-entry-time]');
        var textInput = panel.querySelector('[data-entry-text]');
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          var value = timeInput.value;
          var date = value ? new Date(value) : null;
          if (!date || isNaN(date.getTime())) {
            DayLog.toast.show('请选择有效时间', 'bad');
            timeInput.focus();
            return;
          }
          var saved = DayLog.store.updateWorkLogEntry(log.id, {
            at: date.toISOString(),
            text: textInput.value
          });
          if (!saved) {
            DayLog.toast.show('日志没有保存，请重试', 'bad');
            return;
          }
          DayLog.modal.close();
          DayLog.router.refresh();
          DayLog.toast.show('日志已更新');
        });
      }
    });
  }

  function openTimeEditor(article) {
    if (!article) return;
    var taskId = article.getAttribute('data-task-id');
    var task = taskId ? DayLog.store.getTask(taskId) : null;
    if (!task) {
      DayLog.toast.show('任务已删除，不能修改时间', 'bad');
      return;
    }
    var startAt = article.getAttribute('data-start-at') || '';
    var endAt = article.getAttribute('data-end-at') || '';
    var startLogId = article.getAttribute('data-seg-start-id') || '';
    var endLogId = article.getAttribute('data-seg-end-id') || '';
    var date = article.getAttribute('data-seg-date') || DayLog.format.dateKey(new Date());
    var live = article.hasAttribute('data-seg-live');

    var html =
      '<form class="log-time-edit" novalidate>' +
      '<p class="log-time-edit__task">' +
      e(DayLog.format.taskLabel(task)) +
      '</p>' +
      '<div class="form-grid">' +
      '<label class="field"><span>开始时间</span>' +
      '<input class="input" type="time" step="60" data-time-start value="' +
      e(DayLog.format.timeLabel(startAt)) +
      '" required /></label>' +
      '<label class="field"><span>结束时间</span>' +
      '<input class="input" type="time" step="60" data-time-end value="' +
      e(DayLog.format.timeLabel(endAt)) +
      '" placeholder="' +
      (live ? '现在' : '') +
      '" /></label>' +
      '</div>' +
      '<p class="log-time-edit__hint">' +
      (live
        ? '留空结束时间可继续计时；填写后会按该时间结束这段并暂停任务。'
        : '修改后会同步到工作日志，并重新计算这段时长。') +
      '</p>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '<button type="submit" class="button">保存时间</button>' +
      '</div>' +
      '</form>';

    DayLog.modal.open({
      label: '修改工作段时间',
      className: 'panel--log-time',
      html: html,
      onMount: function (panel, close) {
        var form = panel.querySelector('form');
        var startInput = panel.querySelector('[data-time-start]');
        var endInput = panel.querySelector('[data-time-end]');

        form.addEventListener('submit', function (event) {
          event.preventDefault();
          var start = startInput.value;
          var end = endInput.value;
          if (!start) {
            DayLog.toast.show('请填写开始时间', 'bad');
            startInput.focus();
            return;
          }
          if (!end && !live) {
            DayLog.toast.show('请填写结束时间', 'bad');
            endInput.focus();
            return;
          }
          var nextStart = combineTime(date, start);
          var nextEnd = end ? combineTime(date, end) : '';
          if (!nextStart || (end && !nextEnd)) {
            DayLog.toast.show('时间格式不正确', 'bad');
            return;
          }
          if (nextEnd && DayLog.workLog.atMs(nextEnd) <= DayLog.workLog.atMs(nextStart)) {
            DayLog.toast.show('结束时间需要晚于开始时间', 'bad');
            endInput.focus();
            return;
          }
          var saved = DayLog.store.saveSegmentTimes(taskId, {
            startLogId: startLogId,
            endLogId: endLogId,
            oldStartAt: startAt,
            oldEndAt: endAt,
            startAt: nextStart,
            endAt: nextEnd
          });
          if (!saved) {
            DayLog.toast.show('时间没有保存，请检查后重试', 'bad');
            return;
          }
          close();
          DayLog.router.refresh();
          DayLog.toast.show('时间已更新');
        });
      }
    });
  }

  function render(params) {
    var p = params || {};
    var days = DayLog.store.getWorkLogDates();
    var all = DayLog.store.getWorkLogs();
    var selected = selectedDateFor(p, days);
    var month = p.month && validMonth(p.month)
      ? p.month
      : selected
        ? monthOf(selected)
        : monthOf(todayKey());

    var months = [];
    days.forEach(function (day) {
      var key = monthOf(day.date);
      if (months.indexOf(key) === -1) months.push(key);
    });
    if (month && months.indexOf(month) === -1) months.push(month);
    months.sort().reverse();

    var monthDays = days.filter(function (day) {
      return !month || monthOf(day.date) === month;
    });

    var built = selected
      ? DayLog.workLog.buildDay(all, selected, Date.now())
      : { date: '', segments: [], extras: [], tasks: 0, entries: [] };
    var stats = DayLog.workLog.statsOf(built);
    var isToday = selected === todayKey();
    var logCount = all.length;

    var dayList = monthDays.length
      ? monthDays
          .map(function (day) {
            var date = DayLog.format.parseDateKey(day.date);
            return (
              '<button type="button" class="log-day-item' +
              (day.date === selected ? ' is-active' : '') +
              '" data-log-date="' +
              e(day.date) +
              '">' +
              '<span class="log-day-item__num data-num">' +
              (date ? DayLog.format.pad2(date.getDate()) : '—') +
              '</span>' +
              '<span class="log-day-item__meta">' +
              '<span>' +
              e(DayLog.format.weekday(day.date)) +
              '</span>' +
              '<span>' +
              (day.segments
                ? day.segments + ' 段 · ' + day.count + ' 条'
                : day.count + ' 条记录') +
              '</span>' +
              '</span>' +
              '</button>'
            );
          })
          .join('')
      : '<p class="log-days__empty">这个月还没有记录。</p>';

    return (
      '<section class="view view--logs" aria-labelledby="logs-title">' +
      '<header class="view__head">' +
      '<div>' +
      '<p class="view__eyebrow">每日工作流</p>' +
      '<h1 class="view__title" id="logs-title">工作日志</h1>' +
      '<p class="view__sub">' +
      days.length +
      ' 天 · ' +
      logCount +
      ' 条记录 · 任务日志从整体日志引用' +
      '</p>' +
      '</div>' +
      '<div class="log-tools">' +
      '<select class="input log-month" data-log-month aria-label="月份">' +
      monthOptions(months, month) +
      '</select>' +
      '<button type="button" class="button button--quiet button--small" data-log-sort ' +
      'aria-pressed="' +
      (sortOrder === 'asc' ? 'true' : 'false') +
      '" title="切换日志时间顺序">' +
      (sortOrder === 'asc' ? '正序 ↑' : '倒序 ↓') +
      '</button>' +
      '<button type="button" class="button button--quiet button--small" data-log-today>今天</button>' +
      '</div>' +
      '</header>' +
      '<div class="view__body">' +
      '<div class="log-layout">' +
      '<aside class="log-days card" aria-label="日期">' +
      '<div class="log-days__head">' +
      '<span>日期</span>' +
      '<span class="log-days__count">' +
      monthDays.length +
      ' 天</span>' +
      '</div>' +
      '<div class="log-days__list">' +
      dayList +
      '</div>' +
      '</aside>' +
      '<section class="log-day card" aria-label="当天工作流">' +
      (selected
        ? '<header class="log-day__head">' +
          '<div>' +
          '<p class="log-day__date data-num">' +
          e(DayLog.format.dateLabel(selected)) +
          '</p>' +
          '<p class="log-day__stats">' +
          stats.segments +
          ' 段工作 · ' +
          stats.tasks +
          ' 个任务 · ' +
          DayLog.format.duration(stats.minutes) +
          '</p>' +
          '</div>' +
          (isToday ? '<span class="tag">今天</span>' : '') +
          '</header>' +
          '<div class="log-day__body">' +
          (built.segments.length || built.extras.length
            ? dayBodyHTML(built)
            : '<div class="empty empty--log">' +
              '<div class="empty__mark" aria-hidden="true"></div>' +
              '<p class="empty__text">这一天还没有工作记录。</p>' +
              '</div>') +
          '</div>'
        : '<div class="empty empty--log">' +
          '<div class="empty__mark" aria-hidden="true"></div>' +
          '<p class="empty__text">还没有工作日志。<br />创建任务并开始计时后，这里会按天记录工作流。</p>' +
          '<button type="button" class="button" data-add-task>添加任务</button>' +
          '</div>') +
      '</section>' +
      '</div>' +
      '</div>' +
      '</section>'
    );
  }

  function updateLive(root) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-live-seg]'), function (node) {
      var start = node.getAttribute('data-start');
      var seconds = Math.max(0, Math.floor((Date.now() - DayLog.workLog.atMs(start)) / 1000));
      var duration = node.querySelector('[data-seg-dur]');
      if (duration) duration.textContent = DayLog.format.duration(Math.round(seconds / 60));
      var end = node.querySelector('[data-seg-end]');
      if (end) end.textContent = '现在';
    });
  }

  function mount(root) {
    root.addEventListener('change', function (event) {
      var select = event.target.closest('[data-log-month]');
      if (!select) return;
      var value = select.value;
      DayLog.router.go('logs', value ? { month: value } : {});
    });

    root.addEventListener('click', function (event) {
      var sortButton = event.target.closest('[data-log-sort]');
      if (sortButton) {
        sortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
        DayLog.router.refresh();
        return;
      }

      var today = event.target.closest('[data-log-today]');
      if (today) {
        var key = todayKey();
        DayLog.router.go('logs', { date: key, month: monthOf(key) });
        return;
      }

      var dayButton = event.target.closest('[data-log-date]');
      if (dayButton) {
        var date = dayButton.getAttribute('data-log-date');
        DayLog.router.go('logs', { date: date, month: monthOf(date) });
        return;
      }

      var taskButton = event.target.closest('[data-open-task]');
      if (taskButton) {
        var task = DayLog.store.getTask(taskButton.getAttribute('data-open-task'));
        if (task) DayLog.logViewer.open(task);
        return;
      }

      var logEntry = event.target.closest('[data-edit-log-entry]');
      if (logEntry) {
        openLogEditor(logEntry.getAttribute('data-edit-log-entry') || logEntry.getAttribute('data-log-entry'));
        return;
      }

      var editButton = event.target.closest('[data-edit-segment-time]');
      if (editButton) {
        openTimeEditor(editButton.closest('.log-seg'));
        return;
      }

    });

    updateLive(root);
    if (this._offTick) this._offTick();
    this._offTick = DayLog.bus.on('tick', function () {
      updateLive(root);
    });
  }

  function destroy() {
    if (this._offTick) {
      this._offTick();
      this._offTick = null;
    }
  }

  views.logs = {
    title: '工作日志',
    render: render,
    mount: mount,
    destroy: destroy
  };
})(window.DayLog = window.DayLog || {});
