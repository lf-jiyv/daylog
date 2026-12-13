/* ==========================================================================
   views/stats.js
   统计页：按组件注册表渲染多个独立图表；日期状态按图表拆分，
   切换日期只重绘当前图表，避免整页重建。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var views = (DayLog.views = DayLog.views || {});

  var STATUS_DEFS = [
    { id: 'compile', label: '编制' },
    { id: 'site', label: '现场' },
    { id: 'meeting', label: '开会' },
    { id: 'idle', label: '空闲' },
    { id: 'rest', label: '休息' }
  ];

  var STATUS_BY_LABEL = Object.create(null);
  STATUS_DEFS.forEach(function (item) {
    STATUS_BY_LABEL[item.label] = item.id;
  });

  var lastCharts = [];

  function todayKey() {
    return DayLog.format.dateKey(new Date());
  }

  function atMs(value) {
    if (!value) return 0;
    var text = String(value);
    var date = new Date(text.indexOf(' ') > -1 ? text.replace(' ', 'T') : text);
    return isNaN(date.getTime()) ? 0 : date.getTime();
  }

  function timeLabel(ms) {
    return DayLog.format.timeLabel(new Date(ms));
  }

  function normalizeDate(params) {
    var today = todayKey();
    var key = params && params.date ? String(params.date) : today;
    if (!DayLog.format.parseDateKey(key)) return today;
    return key > today ? today : key;
  }

  var dayEntryCache = Object.create(null);
  var allWorkLogs = [];

  function dayStartMs(date) {
    var parsed = DayLog.format.parseDateKey(date);
    return parsed ? parsed.getTime() : 0;
  }

  function dayEndMs(date) {
    var start = dayStartMs(date);
    return start ? start + 86400000 : 0;
  }

  function selectedNowMs(date) {
    return date === todayKey() ? Date.now() : Math.max(0, dayEndMs(date) - 1);
  }

  function taskTag(task) {
    if (!task) return '未分类';
    return task.tagName || task.category || '未分类';
  }

  function workEntriesForDay(date) {
    if (dayEntryCache[date]) return dayEntryCache[date];
    var built = DayLog.workLog.buildDay(
      allWorkLogs.length ? allWorkLogs : DayLog.store.getWorkLogs(),
      date,
      Date.now()
    );
    var entries = [];
    (built.segments || []).forEach(function (segment) {
      var seconds = Math.max(0, Number(segment.seconds) || 0);
      var timestamp = atMs(segment.startAt);
      if (seconds <= 0 || !timestamp) return;
      var task = DayLog.store.getTask(segment.taskId);
      var tag = taskTag(task);
      entries.push({
        id: segment.taskId + '@' + segment.startAt,
        timestamp: timestamp,
        amount: seconds / 60,
        direction: '支出',
        category: tag,
        tags: [tag],
        note: task ? task.title || task.number || '任务' : '已删除任务',
        isTransfer: false
      });
    });
    dayEntryCache[date] = entries;
    return entries;
  }

  function buildWorkEntries(fromDate, toDate) {
    var entries = [];
    var cursor = fromDate;
    var guard = 0;
    while (cursor && cursor <= toDate && guard < 400) {
      entries = entries.concat(workEntriesForDay(cursor));
      cursor = DayLog.format.addDays(cursor, 1);
      guard += 1;
    }
    return entries;
  }

  function taskEntriesUntil(date) {
    return DayLog.store
      .getTasks()
      .filter(function (task) {
        return task.date && task.date <= date && task.status !== 'canceled';
      })
      .map(function (task) {
        var day = DayLog.format.parseDateKey(task.date);
        return {
          id: task.id,
          timestamp: day ? day.getTime() + 12 * 3600000 : 0,
          amount: 1,
          direction: '支出',
          category: taskTag(task),
          tags: [taskTag(task)],
          note: task.title || task.number || '任务',
          isTransfer: false
        };
      })
      .filter(function (entry) {
        return entry.timestamp > 0;
      });
  }

  function parseStatusTransition(text) {
    var value = String(text || '');
    var toMatch = /→\s*(编制|开会|现场|空闲|休息)/.exec(value);
    var fromMatch = /(编制|开会|现场|空闲|休息)\s*→/.exec(value);
    return {
      from: fromMatch ? STATUS_BY_LABEL[fromMatch[1]] || '' : '',
      to: toMatch ? STATUS_BY_LABEL[toMatch[1]] || '' : ''
    };
  }

  function buildRange(date, session, entries, nowMs) {
    var dayStart = DayLog.format.parseDateKey(date);
    if (!dayStart) return null;
    var startOfDay = dayStart.getTime();
    var endOfDay = startOfDay + 86400000 - 1000;
    var isToday = date === todayKey();
    var startMs = session && session.onlineAt ? atMs(session.onlineAt) : 0;
    var endMs = session && session.offlineAt ? atMs(session.offlineAt) : 0;
    var inferred = false;

    if (!startMs) {
      entries.forEach(function (log) {
        var time = atMs(log.at);
        if (time && (!startMs || time < startMs)) startMs = time;
      });
      inferred = !!startMs;
    }
    if (!startMs) return null;

    if (!endMs) {
      if (session && session.status === 'online') {
        endMs = isToday ? nowMs : Math.min(nowMs, endOfDay);
      } else {
        entries.forEach(function (log) {
          var time = atMs(log.at);
          if (time && time > endMs) endMs = time;
        });
      }
    }
    if (!endMs) endMs = startMs;

    startMs = Math.max(startOfDay, Math.min(endOfDay, startMs));
    endMs = Math.max(startOfDay, Math.min(endOfDay, endMs));
    if (endMs <= startMs) {
      if (startMs >= endOfDay) startMs = Math.max(startOfDay, endOfDay - 60000);
      endMs = Math.min(endOfDay, startMs + 60000);
    }

    var live = !!(session && session.status === 'online' && isToday);
    var note = '';
    if (inferred) {
      note = '当天没有上线打卡记录，时间范围按首末日志推断。';
    } else if (session && session.status === 'abnormal') {
      note = '当天为异常下线，终点按最后一条日志记录。';
    } else if (live) {
      note = '今天仍在进行中，终点随当前时间延伸。';
    }

    return {
      startMs: startMs,
      endMs: endMs,
      startLabel: timeLabel(startMs),
      endLabel: timeLabel(endMs),
      startCaption: inferred ? '首条日志' : '上线',
      endCaption: live ? '现在' : inferred ? '末条日志' : '下线',
      minutes: Math.max(0, Math.round((endMs - startMs) / 60000)),
      live: live,
      inferred: inferred,
      note: note
    };
  }

  function buildTaskSegments(day, range, nowMs) {
    var list = [];
    (day.segments || []).forEach(function (segment) {
      var start = atMs(segment.startAt);
      var end = segment.endAt ? atMs(segment.endAt) : segment.live ? nowMs : start;
      start = Math.max(start, range.startMs);
      end = Math.min(end, range.endMs);
      if (end > start) {
        list.push({ taskId: segment.taskId, startMs: start, endMs: end });
      }
    });
    return list;
  }

  function buildTaskMap(tasks) {
    var map = Object.create(null);
    tasks.forEach(function (task) {
      map[task.id] = {
        number: task.number || '',
        title: task.title || task.drawing || '未命名任务',
        status: task.status || ''
      };
    });
    return map;
  }

  function latestTaskLog(entries, taskId, start, end) {
    var latest = null;
    entries.forEach(function (log) {
      if (log.taskId !== taskId) return;
      var time = atMs(log.at);
      if (time < start || time > end) return;
      if (!latest || time >= atMs(latest.at)) latest = log;
    });
    if (!latest) return '';
    if (latest.type === 'started' || latest.type === 'resumed') return '';
    return String(latest.text || '').slice(0, 80);
  }

  function latestLogText(entries, start, end) {
    var latest = null;
    entries.forEach(function (log) {
      if (log.type === 'workStatus') return;
      var time = atMs(log.at);
      if (time < start || time > end) return;
      if (!latest || time >= atMs(latest.at)) latest = log;
    });
    return latest ? String(latest.text || '').slice(0, 90) : '';
  }

  function tasksInRange(taskSegments, entries, taskMap, start, end) {
    var secondsById = Object.create(null);
    taskSegments.forEach(function (segment) {
      var from = Math.max(start, segment.startMs);
      var to = Math.min(end, segment.endMs);
      if (to <= from) return;
      secondsById[segment.taskId] =
        (secondsById[segment.taskId] || 0) + (to - from);
    });

    return Object.keys(secondsById)
      .map(function (taskId) {
        var info = taskMap[taskId] || {
          number: '',
          title: '已删除任务'
        };
        return {
          number: info.number,
          title: info.title,
          minutes: Math.max(1, Math.round(secondsById[taskId] / 60000)),
          text: latestTaskLog(entries, taskId, start, end)
        };
      })
      .sort(function (a, b) {
        return b.minutes - a.minutes;
      });
  }

  function buildStateSegments(range, day, taskSegments, taskMap) {
    var statusLogs = [];
    var hasStatusLogs = false;

    (day.entries || []).forEach(function (log) {
      if (log.type !== 'workStatus') return;
      var transition = parseStatusTransition(log.text);
      if (!transition.to) return;
      hasStatusLogs = true;
      statusLogs.push({
        at: atMs(log.at),
        from: transition.from,
        to: transition.to
      });
    });
    statusLogs.sort(function (a, b) {
      return a.at - b.at;
    });

    var before = statusLogs.filter(function (log) {
      return log.at <= range.startMs;
    });
    var state = 'compile';
    if (before.length) {
      state = before[before.length - 1].to;
    } else if (statusLogs.length && statusLogs[0].at > range.startMs) {
      state = statusLogs[0].from || 'compile';
    }

    var transitions = statusLogs.filter(function (log) {
      return log.at > range.startMs && log.at < range.endMs;
    });

    var result = [];
    function push(start, end, status) {
      if (end <= start) return;
      var previous = result[result.length - 1];
      if (
        previous &&
        previous.status === status &&
        previous.endMs === start
      ) {
        previous.endMs = end;
        return;
      }
      result.push({ startMs: start, endMs: end, status: status });
    }

    var cursor = range.startMs;
    transitions.forEach(function (log) {
      push(cursor, log.at, state);
      state = log.to;
      cursor = log.at;
    });
    push(cursor, range.endMs, state);

    result.forEach(function (segment) {
      var tasks = tasksInRange(
        taskSegments,
        day.entries || [],
        taskMap,
        segment.startMs,
        segment.endMs
      );
      segment.tasks = tasks;
      segment.latestText = latestLogText(
        day.entries || [],
        segment.startMs,
        segment.endMs
      );
      segment.minutes = Math.max(
        1,
        Math.round((segment.endMs - segment.startMs) / 60000)
      );
      segment.startLabel = timeLabel(segment.startMs);
      segment.endLabel = timeLabel(segment.endMs);
    });

    return { segments: result, hasStatusLogs: hasStatusLogs };
  }

  function effectiveOffWorkTimes(schedule) {
    var list = [];
    var source = [schedule.workEnd].concat(schedule.offWorkTimes || []);
    source.forEach(function (item) {
      var value = String(item || '');
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return;
      if (list.indexOf(value) === -1) list.push(value);
    });
    list.sort(function (a, b) {
      return (
        DayLog.format.timeToMinutes(a) - DayLog.format.timeToMinutes(b)
      );
    });
    return list.slice(0, 8);
  }

  function buildData(date) {
    var nowMs = Date.now();
    var today = todayKey();
    var session = DayLog.store.getDaySession(date);
    var schedule = DayLog.store.getWorkSchedule();
    var built = DayLog.workLog.buildDay(
      allWorkLogs.length ? allWorkLogs : DayLog.store.getWorkLogs(),
      date,
      nowMs
    );
    var range = buildRange(date, session, built.entries || [], nowMs);
    var tasks = DayLog.store.getTasks();
    var taskMap = buildTaskMap(tasks);
    var base = {
      date: date,
      today: today,
      isToday: date === today,
      session: session
        ? {
            onlineAt: session.onlineAt || '',
            offlineAt: session.offlineAt || '',
            status: session.status || ''
          }
        : null,
      schedule: {
        workStart: schedule.workStart,
        workEnd: schedule.workEnd
      },
      offWorkTimes: effectiveOffWorkTimes(schedule),
      range: range,
      segments: [],
      empty: false,
      emptyTitle: '当天还没有工作记录',
      emptyText: '上线打卡或写入任务日志后，这里会显示当天的时间线。'
    };

    if (!range) return base;

    var taskSegments = buildTaskSegments(built, range, nowMs);
    var state = buildStateSegments(range, built, taskSegments, taskMap);

    if (!state.hasStatusLogs) {
      range.note =
        (range.note ? range.note + ' ' : '') +
        '当天没有状态变更日志，整段按「编制」显示。';
    }

    return Object.assign(base, {
      segments: state.segments
    });
  }

  function goDate(date) {
    var today = todayKey();
    var key = String(date || '');
    if (!DayLog.format.parseDateKey(key) || key > today) key = today;
    DayLog.router.go('stats', key === today ? null : { date: key });
  }

  function openStatsSettings() {
    if (DayLog.settingsWindow) DayLog.settingsWindow.open('stats');
  }

  function buildContext(date) {
    var data = buildData(date);
    data.hideDateNav = true;
    return {
      data: data,
      format: {
        time: DayLog.format.timeLabel,
        duration: DayLog.format.duration
      },
      actions: {
        goDate: goDate,
        openSettings: openStatsSettings
      }
    };
  }

  function statsConfig() {
    return DayLog.store.getStatsConfig();
  }

  function componentFor(item) {
    if (!item) return null;
    if (item.global && DayLog[item.global]) return DayLog[item.global];
    if (item.global && window[item.global]) return window[item.global];
    return null;
  }

  function volumeContext(date) {
    return {
      data: {
        date: date,
        entries: taskEntriesUntil(date),
        nowMs: selectedNowMs(date)
      },
      format: { duration: DayLog.format.duration },
      actions: { goDate: goDate }
    };
  }

  function durationContext(date) {
    var config = statsConfig();
    var range = Math.max(7, Math.min(90, Number(config.durationRange) || 30));
    var limit = Math.max(0, Math.min(20, Number(config.durationLimit) || 0));
    var entries = buildWorkEntries(
      DayLog.format.addDays(date, -Math.max(90, range)),
      date
    );
    return {
      data: {
        date: date,
        entries: entries,
        nowMs: selectedNowMs(date),
        toMs: dayEndMs(date),
        range: range,
        limit: limit
      },
      format: { duration: DayLog.format.duration },
      actions: { goDate: goDate }
    };
  }

  function goalContext(date) {
    var config = statsConfig();
    var weeklyHours = Math.max(1, Math.min(168, Number(config.weeklyGoalHours) || 40));
    var monthlyHours = Math.max(
      1,
      Math.min(744, Number(config.monthlyGoalHours) || 176)
    );
    return {
      data: {
        date: date,
        entries: buildWorkEntries(DayLog.format.addDays(date, -45), date),
        nowMs: selectedNowMs(date),
        weeklyMinutes: Math.round(weeklyHours * 60),
        monthlyMinutes: Math.round(monthlyHours * 60)
      },
      format: { duration: DayLog.format.duration },
      actions: { goDate: goDate }
    };
  }

  function heatContext(date) {
    var floor = DayLog.format.addDays(date, -365);
    var earliest = date;
    DayLog.store.getWorkLogDates().forEach(function (item) {
      if (item.date && item.date < earliest) earliest = item.date;
    });
    if (earliest < floor) earliest = floor;
    if (earliest > date) earliest = date;
    return {
      data: {
        date: date,
        entries: buildWorkEntries(earliest, date),
        nowMs: selectedNowMs(date),
        month: date.slice(0, 7)
      },
      format: { duration: DayLog.format.duration },
      actions: { goDate: goDate }
    };
  }

  function taskAuditInfo(task, taskLogs) {
    var logs = (taskLogs || DayLog.store.getTaskWorkLogs(task.id))
      .slice()
      .sort(function (a, b) {
        return atMs(a.at) - atMs(b.at);
      });
    var auditName =
      Number(task.auditStep) >= 0
        ? (task.workflow || [])[Number(task.auditStep)] || '审核'
        : '审核';
    var start = null;
    var end = null;
    logs.forEach(function (log) {
      var text = String(log.text || '');
      if (log.type === 'status' && text.indexOf('进入审核流程') > -1) {
        start = log;
      }
      if (
        log.type === 'step' &&
        text.indexOf('完成「' + auditName + '」') > -1 &&
        start
      ) {
        end = log;
      }
    });
    if (!start) {
      return { seconds: 0, pending: false };
    }
    if (end) {
      return {
        seconds: Math.max(0, (atMs(end.at) - atMs(start.at)) / 1000),
        pending: false
      };
    }
    var workflow = task.workflow || [];
    var index = Math.min(
      Math.max(0, Number(task.workflowStep) || 0),
      Math.max(0, workflow.length - 1)
    );
    return {
      seconds: 0,
      pending:
        task.status === 'inprocess' &&
        Number(task.auditStep) >= 0 &&
        index === Number(task.auditStep)
    };
  }

  function weekStartKey(date) {
    var parsed = DayLog.format.parseDateKey(date);
    if (!parsed) return date;
    var day = parsed.getDay();
    var offset = day === 0 ? -6 : 1 - day;
    parsed.setDate(parsed.getDate() + offset);
    return DayLog.format.dateKey(parsed);
  }

  function taskBarsContext(date) {
    var config = statsConfig();
    var typeMap = Object.create(null);
    var periodMap = Object.create(null);
    var logsByTask = Object.create(null);
    DayLog.store.getWorkLogs().forEach(function (log) {
      if (!log || !log.taskId) return;
      if (!logsByTask[log.taskId]) logsByTask[log.taskId] = [];
      logsByTask[log.taskId].push(log);
    });
    var rows = DayLog.store
      .getTasks()
      .filter(function (task) {
        return task.date && task.status !== 'canceled';
      })
      .map(function (task) {
        var type = taskTag(task);
        var audit = taskAuditInfo(task, logsByTask[task.id] || []);
        var periodKey = weekStartKey(task.date);
        var periodEnd = DayLog.format.addDays(periodKey, 6);
        var periodLabel =
          periodKey.slice(5).replace('-', '/') +
          '–' +
          periodEnd.slice(5).replace('-', '/');
        typeMap[type] = (typeMap[type] || 0) + 1;
        periodMap[periodKey] = periodMap[periodKey] || {
          key: periodKey,
          label: periodLabel,
          count: 0
        };
        periodMap[periodKey].count += 1;
        var workMinutes = Math.round(DayLog.schema.actualSeconds(task) / 60);
        var auditMinutes = Math.round(audit.seconds / 60);
        return {
          id: task.id,
          number: task.number || '',
          title: task.title || task.drawing || '未命名任务',
          type: type,
          date: task.date,
          periodKey: periodKey,
          workMinutes: workMinutes,
          auditMinutes: auditMinutes,
          auditPending: audit.pending,
          totalMinutes: workMinutes + auditMinutes
        };
      })
      .sort(function (a, b) {
        return b.totalMinutes - a.totalMinutes;
      });
    var types = Object.keys(typeMap)
      .map(function (key) {
        return { value: key, label: key, count: typeMap[key] };
      })
      .sort(function (a, b) {
        return a.label.localeCompare(b.label);
      });
    var periods = Object.keys(periodMap)
      .map(function (key) {
        return periodMap[key];
      })
      .sort(function (a, b) {
        return b.key.localeCompare(a.key);
      });
    return {
      data: {
        date: date,
        rows: rows,
        types: types,
        periods: periods,
        pageSize: config.taskBarPageSize,
        emptyText: '还没有可统计的任务。'
      },
      format: { duration: DayLog.format.duration },
      actions: { goDate: goDate }
    };
  }

  function chartContext(id, date) {
    if (id === 'daily-progress') return buildContext(date);
    if (id === 'task-volume') return volumeContext(date);
    if (id === 'task-duration') return durationContext(date);
    if (id === 'work-goal') return goalContext(date);
    if (id === 'work-heat') return heatContext(date);
    if (id === 'task-bars') return taskBarsContext(date);
    return buildContext(date);
  }

  function needsChartDate(id) {
    return (
      id === 'daily-progress' ||
      id === 'task-volume' ||
      id === 'task-duration' ||
      id === 'work-goal' ||
      id === 'work-heat'
    );
  }

  function fallbackHTML() {
    return (
      '<div class="stats-single"><div class="empty empty--stats">' +
      '<div class="empty__mark" aria-hidden="true"></div>' +
      '<p class="empty__text">统计组件没有加载成功。<br />请刷新页面后重试。</p>' +
      '</div></div>'
    );
  }

  function disabledHTML() {
    return (
      '<div class="stats-single"><div class="empty empty--stats">' +
      '<div class="empty__mark" aria-hidden="true"></div>' +
      '<p class="empty__text">还没有启用统计图表。<br />到设置 → 统计图表中开启需要的图表。</p>' +
      '<button type="button" class="button button--small" data-open-stats-settings>打开设置</button>' +
      '</div></div>'
    );
  }

  var gridObserver = null;
  var gridResizeHandler = null;
  var chartDates = Object.create(null);

  function syncGrid(root) {
    var grid = root.querySelector('[data-stats-grid]');
    if (!grid) return;

    function apply() {
      var width = grid.clientWidth;
      if (!width) return;
      var cols = window.innerWidth <= 620 ? 1 : window.innerWidth <= 1100 ? 2 : 3;
      var gap = 16;
      var cell = (width - (cols - 1) * gap) / cols;
      grid.style.setProperty('--stats-cols', String(cols));
      grid.style.setProperty('--stats-cell', Math.max(220, cell) + 'px');
      Array.prototype.forEach.call(
        grid.querySelectorAll('[data-stats-chart]'),
        function (item) {
          var w = Number(item.getAttribute('data-w')) || 1;
          var h = Number(item.getAttribute('data-h')) || 1;
          item.style.gridColumn = 'span ' + Math.min(w, cols);
          item.style.gridRow = 'span ' + Math.max(1, Math.round(h * 2));
        }
      );
    }

    apply();
    if (typeof ResizeObserver !== 'undefined') {
      gridObserver = new ResizeObserver(apply);
      gridObserver.observe(grid);
    }
    gridResizeHandler = apply;
    window.addEventListener('resize', apply);
  }

  function attachChartDate(container, chart) {
    if (!container || !needsChartDate(chart.item.id)) return;
    var head =
      container.querySelector('.xbk-card__header') ||
      container.querySelector('.dp-card .stats-card__head') ||
      container.querySelector('.stats-card__head');
    if (!head) return;
    var actions = head.querySelector('.xbk-card__actions') || head;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'stats-chart-date';
    button.setAttribute('data-chart-date', chart.item.id);
    button.setAttribute('aria-label', '切换日期，当前 ' + chart.date);
    button.title = '切换日期';
    button.textContent = chart.date;
    actions.appendChild(button);
    button.addEventListener('click', function () {
      if (!DayLog.datePicker) return;
      DayLog.datePicker.open(button, {
        value: chart.date,
        max: todayKey(),
        onSelect: function (nextDate) {
          refreshChart(button.closest('[data-stats-chart]'), chart, nextDate);
        }
      });
    });
  }

  function refreshChart(container, chart, date) {
    if (!container || !chart) return;
    var body = container.querySelector('[data-chart-body]');
    if (!body) return;
    chart.date = date;
    chart.context = chartContext(chart.item.id, date);
    chartDates[chart.item.id] = date;
    body.innerHTML = chart.component.render(chart.context);
    if (typeof chart.component.mount === 'function') {
      chart.component.mount(container, chart.context);
    }
    attachChartDate(container, chart);
    DayLog.syncLine.pulse();
  }

  function render(params) {
    dayEntryCache = Object.create(null);
    allWorkLogs = DayLog.store.getWorkLogs();
    var initialDate = normalizeDate(params);
    var routed = params && params.date ? initialDate : '';
    var enabled = DayLog.store.getStatsComponents();
    var config = statsConfig();
    var sizes = config.chartSizes || {};
    var charts = [];
    (DayLog.statsComponents || []).forEach(function (item) {
      if (enabled.indexOf(item.id) === -1) return;
      var component = componentFor(item);
      if (!component) return;
      var date = routed || chartDates[item.id] || initialDate;
      if (!DayLog.format.parseDateKey(date) || date > todayKey()) date = todayKey();
      chartDates[item.id] = date;
      var deferred =
        item.id === 'task-volume' ||
        item.id === 'task-duration' ||
        item.id === 'work-goal' ||
        item.id === 'work-heat';
      var context = deferred ? null : chartContext(item.id, date);
      var size = sizes[item.id] || { w: item.defaultW || 1, h: item.defaultH || 1 };
      if (item.id === 'daily-progress') {
        var empty = !!(context && context.data && context.data.empty);
        size = {
          w: size.w || 3,
          h: empty ? 0.5 : Number(size.h) || 1
        };
      }
      charts.push({
        item: item,
        component: component,
        date: date,
        context: context,
        size: size
      });
    });
    var body = '';
    if (charts.length) {
      body =
        '<div class="stats-stack" data-stats-grid>' +
        charts
          .map(function (chart) {
            var width = Math.max(1, Math.min(3, Math.round(Number(chart.size.w) || 1)));
            var height = Math.max(0.5, Math.min(3, Number(chart.size.h) || 1));
            return (
              '<div class="stats-single" data-stats-chart="' +
              chart.item.id +
              '" data-w="' +
              width +
              '" data-h="' +
              height +
              '" style="grid-column:span ' +
              width +
              ';grid-row:span ' +
              Math.max(1, Math.round(height * 2)) +
              '">' +
              '<div class="stats-chart-body" data-chart-body="' +
              chart.item.id +
              '">' +
              chart.component.render(chart.context) +
              '</div>' +
              '</div>'
            );
          })
          .join('') +
        '</div>';
    } else {
      body = disabledHTML();
    }

    lastCharts = charts;
    return (
      '<section class="view view--stats" aria-labelledby="stats-title">' +
      '<header class="view__head"><div>' +
      '<p class="view__eyebrow">数据可视化</p>' +
      '<h1 class="view__title" id="stats-title">统计</h1>' +
      '</div></header>' +
      '<div class="view__body">' +
      body +
      '</div></section>'
    );
  }

  var mountFrame = 0;

  function mount(root) {
    var index = 0;

    function mountNext() {
      mountFrame = 0;
      var chart = lastCharts[index];
      index += 1;
      if (!chart) return;
      var container = root.querySelector(
        '[data-stats-chart="' + chart.item.id + '"]'
      );
      if (container) {
        if (!chart.context) chart.context = chartContext(chart.item.id, chart.date);
        if (typeof chart.component.mount === 'function') {
          chart.component.mount(container, chart.context);
        }
        attachChartDate(container, chart);
      }
      if (index < lastCharts.length) {
        /* 一次只挂一个图表，把长任务拆到多帧，避免进入统计页时整页卡住。 */
        mountFrame = window.requestAnimationFrame(mountNext);
      }
    }

    mountNext();

    Array.prototype.forEach.call(
      root.querySelectorAll('[data-open-stats-settings]'),
      function (button) {
        button.addEventListener('click', function (event) {
          event.preventDefault();
          openStatsSettings();
        });
      }
    );

    syncGrid(root);
  }

  function destroy() {
    if (mountFrame) {
      window.cancelAnimationFrame(mountFrame);
      mountFrame = 0;
    }
    lastCharts.forEach(function (chart) {
      if (typeof chart.component.destroy === 'function') chart.component.destroy();
    });
    lastCharts = [];
    if (gridObserver) {
      gridObserver.disconnect();
      gridObserver = null;
    }
    if (gridResizeHandler) {
      window.removeEventListener('resize', gridResizeHandler);
      gridResizeHandler = null;
    }
  }

  views.stats = {
    title: '统计',
    render: render,
    mount: mount,
    destroy: destroy
  };
})(window.DayLog = window.DayLog || {});
