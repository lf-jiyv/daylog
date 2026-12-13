/* ==========================================================================
   core/worklog.js
   工作日志的读取口径：按天聚合成「个人工作段」。

   工作日志是唯一日志源。一个工作段 = 一次开始/继续 → 暂停/完成之间
   连续处理同一个任务的时间；步骤日志、手动日志都挂在这个段里。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var TYPE_LABELS = {
    created: '创建',
    started: '开始',
    resumed: '结束暂停',
    online: '上线',
    offline: '下线',
    workStatus: '状态',
    paused: '暂停',
    progress: '进度',
    step: '步骤',
    entry: '日志',
    completed: '完成',
    interrupted: '插队',
    status: '状态',
    edited: '编辑',
    note: '记录'
  };

  var START_TYPES = { started: true, resumed: true };
  var END_TYPES = { paused: true, completed: true, interrupted: true };

  function atMs(value) {
    if (!value) return 0;
    var text = String(value);
    var date = new Date(text.indexOf(' ') > -1 ? text.replace(' ', 'T') : text);
    return isNaN(date.getTime()) ? 0 : date.getTime();
  }

  /* 时间相同保持写入顺序：切换任务时暂停与开始可能在同一毫秒。 */
  function sortLogs(list) {
    return (Array.isArray(list) ? list : []).slice().sort(function (a, b) {
      return atMs(a.at) - atMs(b.at);
    });
  }

  function isStart(type) {
    return !!START_TYPES[type];
  }

  function isEnd(type) {
    return !!END_TYPES[type];
  }

  /** 暂停/完成/插队都会结束工作段；状态改为阻塞/取消等也会带 stop 结束。 */
  function endsSegment(log) {
    return !!(log && (isEnd(log.type) || log.stop));
  }

  function typeLabel(type) {
    return TYPE_LABELS[type] || type || '记录';
  }

  function dateOf(log) {
    if (log && log.date) return log.date;
    var ms = atMs(log && log.at);
    return ms ? DayLog.format.dateKey(new Date(ms)) : '';
  }

  function pushExtra(extras, log) {
    if (!log) return;
    extras.push(log);
  }

  function closeSegment(segment, atISO) {
    segment.endAt = atISO;
    segment.live = false;
    var seconds = Math.floor((atMs(atISO) - atMs(segment.startAt)) / 1000);
    segment.seconds = Math.max(0, seconds || 0);
  }

  function buildSegments(entries, nowMs, options) {
    var opts = options || {};
    var liveAllowed = opts.liveAllowed !== false;
    var maxEndMs = typeof opts.maxEndMs === 'number' ? opts.maxEndMs : 0;
    var sorted = sortLogs(entries);
    var segments = [];
    var extras = [];
    var open = null;

    sorted.forEach(function (log) {
      if (isStart(log.type)) {
        if (open) closeSegment(open, log.at);
        if (open) segments.push(open);
        open = {
          taskId: log.taskId,
          startAt: log.at,
          endAt: null,
          startLog: log,
          closeLog: null,
          entries: [],
          live: false,
          seconds: 0
        };
        /* 开始前几分钟内属于同一任务的创建/日志项，并入这一工作段。 */
        for (var i = extras.length - 1; i >= 0; i -= 1) {
          var extra = extras[i];
          if (
            extra.taskId === log.taskId &&
            atMs(log.at) - atMs(extra.at) <= 10 * 60 * 1000
          ) {
            open.entries.unshift(extras.splice(i, 1)[0]);
          }
        }
        return;
      }

      if (open && open.taskId === log.taskId) {
        open.entries.push(log);
        if (endsSegment(log)) {
          open.closeLog = log;
          closeSegment(open, log.at);
          segments.push(open);
          open = null;
        }
        return;
      }

      pushExtra(extras, log);
    });

    if (open) {
      var task = DayLog.store ? DayLog.store.getTask(open.taskId) : null;
      var running = !!(liveAllowed && task && task.runningSince);
      if (running) {
        open.live = true;
        var now = typeof nowMs === 'number' ? nowMs : Date.now();
        open.seconds = Math.max(0, Math.floor((now - atMs(open.startAt)) / 1000));
      } else {
        /*
         * 没有结束日志且任务当前不在计时（历史数据、状态被改、跨天等）：
         * 在最后一条记录或当天结束处收口，不能把旧段显示成「进行中」。
         */
        var lastAt =
          open.entries.length > 0
            ? open.entries[open.entries.length - 1].at
            : open.startAt;
        var endMs = Math.max(atMs(open.startAt), atMs(lastAt));
        if (maxEndMs && endMs > maxEndMs) endMs = maxEndMs;
        closeSegment(open, new Date(endMs).toISOString());
      }
      segments.push(open);
    }

    return { segments: segments, extras: extras };
  }

  /**
   * 构建某一天的工作流。
   * 跨天任务：如果当天只有结束/步骤记录，回溯前一天最后一次开始，
   * 并把段起点裁剪到当天 00:00，保证一天的总时长不串到前一天。
   */
  function buildDay(all, date, nowMs) {
    var list = Array.isArray(all) ? all : [];
    var dayStart = DayLog.format.parseDateKey(date)
      ? DayLog.format.parseDateKey(date).getTime()
      : 0;
    var day = list.filter(function (log) {
      return dateOf(log) === date;
    });

    var taskIds = Object.create(null);
    day.forEach(function (log) {
      if (log.taskId) taskIds[log.taskId] = true;
    });

    var isToday = date === DayLog.format.dateKey(new Date());

    /* 仍在计时的任务：即使今天还没有事件，也要显示当前工作段。 */
    if (DayLog.store && isToday) {
      var runningTask = DayLog.store.getRunningTask();
      if (runningTask) taskIds[runningTask.id] = true;
    }

    var context = [];
    Object.keys(taskIds).forEach(function (taskId) {
      var hasStart = day.some(function (log) {
        return log.taskId === taskId && isStart(log.type);
      });
      if (hasStart) return;

      var hasEnd = day.some(function (log) {
        return log.taskId === taskId && endsSegment(log);
      });
      var task = DayLog.store ? DayLog.store.getTask(taskId) : null;
      var stillRunning = !!(isToday && task && task.runningSince);
      if (!hasEnd && !stillRunning) return;

      /* 今天开始但缺少开始日志（旧数据）：从当前 runningSince 补一段。 */
      if (stillRunning && atMs(task.runningSince) >= dayStart) {
        context.push({
          id: 'ctx_' + taskId + '_' + date + '_run',
          at: task.runningSince,
          date: date,
          taskId: taskId,
          type: 'started',
          text: '',
          seconds: 0,
          context: true
        });
        return;
      }

      var before = null;
      list.forEach(function (log) {
        if (log.taskId !== taskId || !isStart(log.type)) return;
        var time = atMs(log.at);
        if (time < dayStart && (!before || time > atMs(before.at))) {
          before = log;
        }
      });
      if (!before && !stillRunning) return;
      context.push({
        id: 'ctx_' + taskId + '_' + date,
        at: new Date(dayStart).toISOString(),
        date: date,
        taskId: taskId,
        type: 'started',
        text: '',
        seconds: 0,
        context: true
      });
    });

    var built = buildSegments(context.concat(day), nowMs, {
      liveAllowed: isToday,
      maxEndMs: isToday
        ? typeof nowMs === 'number'
          ? nowMs
          : Date.now()
        : dayStart + 86400000 - 1000
    });
    var taskMap = Object.create(null);
    built.segments.forEach(function (segment) {
      taskMap[segment.taskId] = true;
    });

    return {
      date: date,
      entries: day,
      segments: built.segments,
      extras: built.extras,
      tasks: Object.keys(taskMap).length
    };
  }

  function statsOf(built) {
    var seconds = 0;
    (built.segments || []).forEach(function (segment) {
      seconds += Math.max(0, Number(segment.seconds) || 0);
    });
    return {
      seconds: seconds,
      minutes: Math.round(seconds / 60),
      segments: (built.segments || []).length,
      tasks: built.tasks || 0
    };
  }

  function segmentRange(segment, liveSuffix) {
    var start = DayLog.format.timeLabel(segment.startAt);
    var end = segment.endAt
      ? DayLog.format.timeLabel(segment.endAt)
      : liveSuffix || '现在';
    return start + '–' + end;
  }

  DayLog.workLog = {
    TYPE_LABELS: TYPE_LABELS,
    atMs: atMs,
    sortLogs: sortLogs,
    isStart: isStart,
    isEnd: isEnd,
    endsSegment: endsSegment,
    typeLabel: typeLabel,
    dateOf: dateOf,
    buildDay: buildDay,
    buildSegments: buildSegments,
    statsOf: statsOf,
    segmentRange: segmentRange
  };
})(window.DayLog = window.DayLog || {});
