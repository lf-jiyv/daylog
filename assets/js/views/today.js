/* ==========================================================================
   views/today.js
   今日总览：当前任务计时、今日指标、任务清单。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var views = (DayLog.views = DayLog.views || {});
  var taskFilters = [];
  var homeFilterOpen = false;

  function currentWorkStatus() {
    return DayLog.store.getDayStatus().status;
  }

  function canControlTask() {
    return currentWorkStatus() === 'compile';
  }

  function canReviewTask() {
    return currentWorkStatus() === 'idle';
  }
  var STATUS_BY_LABEL = { 编制: 'compile', 开会: 'meeting', 现场: 'site', 空闲: 'idle', 休息: 'rest' };

  function compileMinutesToday() {
    var today = DayLog.format.dateKey(new Date());
    var now = Date.now();
    var session = DayLog.store.getDaySession(today);
    var dayLogs = DayLog.store.getWorkLogs().filter(function (log) {
      return log.date === today;
    }).sort(function (a, b) {
      return DayLog.workLog.atMs(a.at) - DayLog.workLog.atMs(b.at);
    });
    var logs = dayLogs.filter(function (log) {
      return log.type === 'workStatus';
    });
    var start = session && session.onlineAt ? DayLog.workLog.atMs(session.onlineAt) : 0;
    if (!start) {
      dayLogs.forEach(function (log) {
        var time = DayLog.workLog.atMs(log.at);
        if (time && (!start || time < start)) start = time;
      });
    }
    if (!start) return 0;
    var end = session && session.offlineAt ? DayLog.workLog.atMs(session.offlineAt) : now;
    if (!end || end <= start) return 0;
    var state = 'compile';
    var before = logs.filter(function (log) {
      return DayLog.workLog.atMs(log.at) <= start;
    });
    if (before.length) {
      var match = /→\s*(编制|开会|现场|空闲|休息)/.exec(before[before.length - 1].text || '');
      if (match) state = STATUS_BY_LABEL[match[1]] || 'compile';
    }
    var cursor = start;
    var total = 0;
    logs.forEach(function (log) {
      var time = DayLog.workLog.atMs(log.at);
      if (time <= start || time >= end) return;
      if (state === 'compile') total += time - cursor;
      var to = /→\s*(编制|开会|现场|空闲|休息)/.exec(log.text || '');
      state = to ? STATUS_BY_LABEL[to[1]] || state : state;
      cursor = time;
    });
    if (state === 'compile') total += end - cursor;
    return Math.max(0, Math.round(total / 60000));
  }

  function headerOverview() {
    var today = DayLog.format.dateKey(new Date());
    var all = DayLog.store.getTasks();
    var remaining = all.filter(function (task) {
      return task.status === 'doing' || task.status === 'paused' || task.status === 'todo';
    }).length;
    var inprocess = all.filter(function (task) {
      return task.status === 'inprocess';
    }).length;
    var completedToday = Object.create(null);
    DayLog.store.getWorkLogs().forEach(function (log) {
      if (log.type === 'completed' && log.date === today && log.taskId) {
        completedToday[log.taskId] = true;
      }
    });
    return {
      remaining: remaining,
      inprocess: inprocess,
      compileMinutes: compileMinutesToday(),
      completed: Object.keys(completedToday).length
    };
  }

  function actualSeconds(task) {
    return DayLog.schema.actualSeconds(task);
  }

  function newTaskShortcut() {
    return (DayLog.store.getKeymap().newTask || ['Alt+`'])[0] || 'Alt+`';
  }

  function taskStats(tasks) {
    var live = tasks.filter(function (task) {
      return task.status !== 'canceled';
    });
    var done = live.filter(function (task) {
      return task.status === 'done';
    });
    var seconds = live.reduce(function (sum, task) {
      return sum + actualSeconds(task);
    }, 0);
    return {
      count: live.length,
      done: done.length,
      minutes: Math.round(seconds / 60),
      rate: live.length ? Math.round((done.length / live.length) * 100) : 0
    };
  }

  /** 所有未完成任务：不限日期，供首页任务列表使用。 */
  function openTasks() {
    return DayLog.store
      .getTasks()
      .filter(function (task) {
        return task.status !== 'done' && task.status !== 'canceled';
      })
      .sort(function (a, b) {
        if (!!b.runningSince !== !!a.runningSince) return b.runningSince ? 1 : -1;
        var orderA = DayLog.schema.statusMeta(a.status).order;
        var orderB = DayLog.schema.statusMeta(b.status).order;
        if (orderA !== orderB) return orderA - orderB;
        if (a.date !== b.date) return String(a.date).localeCompare(String(b.date));
        return String(b.updatedAt).localeCompare(String(a.updatedAt));
      });
  }

  function statusFilterOptions() {
    return Object.keys(DayLog.schema.STATUS)
      .filter(function (key) {
        return key !== 'done' && key !== 'canceled';
      })
      .map(function (key) {
        return { value: key, label: DayLog.schema.STATUS[key].label };
      });
  }

  function visibleOpenTasks(tasks) {
    if (!taskFilters.length) return tasks;
    return tasks.filter(function (task) {
      return taskFilters.indexOf(task.status) > -1;
    });
  }

  function statusPill(task) {
    var meta = DayLog.schema.statusMeta(task.status);
    var label = meta.label;
    return (
      '<span class="status-pill status-pill--' +
      meta.tone +
      '">' +
      '<span class="status-dot status-dot--' +
      task.status +
      '"></span>' +
      e(label) +
      '</span>'
    );
  }

  function contextLine(task) {
    var parts = [];
    var today = DayLog.format.dateKey(new Date());
    if (task.number) parts.push('#' + task.number);
    if (task.date !== today) parts.push('来自 ' + DayLog.format.dateLabel(task.date));
    if (task.startedAt) parts.push('开始于 ' + DayLog.format.timeLabel(task.startedAt));
    return parts.join(' · ');
  }

  function workflowProgress(task) {
    return DayLog.schema.progress(task);
  }

  function segmentState(task, segment) {
    var closeType = segment.closeLog ? segment.closeLog.type : '';
    if (segment.live) return { label: '任务中', tone: 'live' };
    if (task && task.status === 'paused') return { label: '暂停中', tone: 'paused' };
    if (closeType === 'paused') return { label: '已暂停', tone: 'muted' };
    if (closeType === 'completed' || (task && task.status === 'done')) {
      return { label: '已完成', tone: 'done' };
    }
    if (closeType === 'interrupted') return { label: '已插队', tone: 'muted' };
    if (task && task.status === 'inprocess') return { label: '流程中', tone: 'muted' };
    return { label: '已记录', tone: 'muted' };
  }

  /** 首页不展开单任务日志，只给当天工作流一个入口和最近几段。 */
  function todayFlowHTML() {
    var today = DayLog.format.dateKey(new Date());
    var built = DayLog.workLog.buildDay(
      DayLog.store.getWorkLogs(),
      today,
      Date.now()
    );
    var stats = DayLog.workLog.statsOf(built);
    var segments = built.segments.slice().reverse();

    return (
      '<div class="focus-flow">' +
      '<div class="focus-flow__head">' +
      '<span>今日工作流</span>' +
      '<span class="focus-flow__actions">' +
      '<span class="focus-flow__count">' +
      stats.segments +
      ' 段 · ' +
      DayLog.format.duration(stats.minutes) +
      '</span>' +
      '<button type="button" class="button button--quiet button--small" ' +
      'data-action="open-day-log" data-date="' +
      e(today) +
      '">全部日志</button>' +
      '</span>' +
      '</div>' +
      (segments.length
        ? '<ol class="focus-flow__list">' +
          segments
            .map(function (segment) {
              var task = segment.taskId ? DayLog.store.getTask(segment.taskId) : null;
              var tag = task ? task.tagName || task.category || '' : '';
              var state = segmentState(task, segment);
              var range =
                DayLog.format.timeLabel(segment.startAt) +
                '–' +
                (segment.endAt ? DayLog.format.timeLabel(segment.endAt) : '现在');
              var title = task
                ? [
                    DayLog.format.taskHeading(task),
                    state.label,
                    range,
                    DayLog.format.duration(Math.round(segment.seconds / 60))
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : '已删除任务的记录';
              return (
                '<li class="focus-flow__item' +
                (segment.live ? ' is-live' : '') +
                '">' +
                '<button type="button" class="focus-flow__button" data-action="task-logs" data-id="' +
                e(segment.taskId || '') +
                '" title="' +
                e(title) +
                '">' +
                '<span class="focus-flow__time">' +
                e(range) +
                '</span>' +
                '<span class="focus-flow__main">' +
                '<span class="focus-flow__state focus-flow__state--' +
                e(state.tone) +
                '">' +
                e(state.label) +
                '</span>' +
                (tag ? '<span class="focus-flow__tag">#' + e(tag) + '</span>' : '') +
                '</span>' +
                '<span class="focus-flow__dur data-num"' +
                (segment.live ? ' data-live-flow="' + e(segment.startAt) + '"' : '') +
                '>' +
                e(DayLog.format.duration(Math.round(segment.seconds / 60))) +
                '</span>' +
                '</button>' +
                '</li>'
              );
            })
            .join('') +
          '</ol>'
        : '<p class="focus-flow__empty">今天还没有工作段，开始一条任务就会记在这里。</p>') +
      '</div>'
    );
  }

  function focusHTML(task, hasTasks) {
    if (!task) {
      var title = '当前空闲';
      var text = hasTasks
        ? '不会自动开始下一条任务。切换编制并选择任务，或添加新任务。'
        : '不会自动开始任务。添加一条任务，开始记录今天。';
      var todayKey = DayLog.format.dateKey(new Date());
      var todayBuilt = DayLog.workLog.buildDay(
        DayLog.store.getWorkLogs(),
        todayKey,
        Date.now()
      );
      var todayStats = DayLog.workLog.statsOf(todayBuilt);
      var flowLine = todayStats.segments
        ? '<p class="focus-empty__flow">今天已记录 ' +
          todayStats.segments +
          ' 段 · ' +
          DayLog.format.duration(todayStats.minutes) +
          ' <button type="button" class="button button--quiet button--small" ' +
          'data-action="open-day-log" data-date="' +
          e(todayKey) +
          '">工作日志</button></p>'
        : '';
      return (
        '<section class="focus-card card focus-card--empty focus-card--idle" aria-label="当前任务空闲">' +
        '<div class="focus-empty">' +
        '<div class="empty__mark" aria-hidden="true"></div>' +
        '<h2 class="focus-empty__title">' +
        title +
        '</h2>' +
        '<p class="focus-empty__text">' +
        text +
        '</p>' +
        '<button type="button" class="button" data-add-task data-icon="plus" ' +
        'aria-keyshortcuts="' +
        e(newTaskShortcut()) +
        '">添加任务</button>' +
        flowLine +
        '</div>' +
        '</section>'
      );
    }

    var running = !!task.runningSince;
    var percent = workflowProgress(task);
    var seconds = actualSeconds(task);
    var workflow = task.workflow || [];
    var step = Math.min(
      Math.max(0, Number(task.workflowStep) || 0),
      Math.max(0, workflow.length - 1)
    );
    var isLastStep = !workflow.length || step >= workflow.length - 1;

    var workflowHTML = workflow.length
      ? '<div class="focus-workflow">' +
        '<div class="focus-workflow__head">' +
        '<span>工作流</span>' +
        '<span>' +
        percent +
        '%</span>' +
        '</div>' +
        '<div class="focus-workflow__steps">' +
        workflow
          .map(function (item, index) {
            return (
              '<span class="workflow-step' +
              (index < step || task.status === 'done' ? ' is-done' : '') +
              (index === step && task.status !== 'done' ? ' is-current' : '') +
              '">' +
              e(item) +
              '</span>'
            );
          })
          .join('') +
        '</div>' +
        '</div>'
      : '<p class="focus-workflow__empty">该标签未配置工作流。</p>';

    var actionsHTML =
      '<div class="focus-card__actions">' +
      '<button type="button" class="icon-btn" data-action="finish-task" data-id="' +
      e(task.id) +
      '" data-icon="check" aria-label="' +
      (isLastStep ? '完成整个工作流' : '完成当前步骤') +
      '" title="' +
      (isLastStep ? '完成整个工作流' : '完成当前步骤') +
      '"></button>' +
      '<button type="button" class="icon-btn" data-action="task-logs" data-id="' +
      e(task.id) +
      '" data-icon="log" aria-label="任务日志" title="任务日志"></button>' +
      '<button type="button" class="icon-btn" data-action="edit-task" data-id="' +
      e(task.id) +
      '" data-icon="edit" aria-label="编辑任务" title="编辑"></button>' +
      '<span class="focus-card__state">' +
      (running ? '计时中' : '右侧继续') +
      '</span>' +
      '</div>';

    return (
      '<section class="focus-card card" aria-label="当前任务">' +
      '<div class="focus-card__top">' +
      statusPill(task) +
      '<span class="tag tag--quiet">' +
      e(task.category) +
      '</span>' +
      (task.tagName ? '<span class="tag">#' + e(task.tagName) + '</span>' : '') +
      '</div>' +
      '<h2 class="focus-card__title">' +
      e(DayLog.format.taskHeading(task)) +
      '</h2>' +
      (contextLine(task)
        ? '<p class="focus-card__context">' + e(contextLine(task)) + '</p>'
        : '') +
      '<div class="focus-timer-label">总用时</div>' +
      '<div class="focus-card__timer data-num" data-live-timer="' +
      e(task.id) +
      '">' +
      DayLog.format.clock(seconds) +
      '</div>' +
      '<div class="focus-section-label">当前任务</div>' +
      '<div class="focus-overview">' +
      '<div><span>创建时间</span><strong>' +
      e(DayLog.format.dateTimeLabel(task.createdAt)) +
      '</strong></div>' +
      '<div><span>当前进度</span><strong>' +
      percent +
      '%</strong></div>' +
      '<div><span>当前步骤</span><strong>' +
      e(DayLog.schema.workflowLabel(task)) +
      '</strong></div>' +
      '</div>' +
      actionsHTML +
      '<div class="progress" role="progressbar" aria-label="工作流进度" aria-valuemin="0" ' +
      'aria-valuemax="100" aria-valuenow="' +
      percent +
      '">' +
      '<span class="progress__fill" style="width:' +
      percent +
      '%"></span>' +
      '</div>' +
      workflowHTML +
      todayFlowHTML() +
      '</section>'
    );
  }

  function taskRow(task, today) {
    var meta = DayLog.schema.statusMeta(task.status);
    var running = !!task.runningSince;
    var done = task.status === 'done';
    var canceled = task.status === 'canceled';
    var inprocess = task.status === 'inprocess';
    var workflow = task.workflow || [];
    var stepIndex = Math.min(
      Math.max(0, Number(task.workflowStep) || 0),
      Math.max(0, workflow.length - 1)
    );
    var auditDue =
      Number(task.auditStep) >= 0 && stepIndex === Number(task.auditStep);
    var control = canControlTask();
    var review = canReviewTask();
    var seconds = actualSeconds(task);
    var timeText = DayLog.format.clock(seconds);
    var heading = DayLog.format.taskHeading(task);
    var subline = DayLog.format.taskSubline(task);
    var mainTag = task.tagName || task.category;
    var typeHTML = '';
    if (mainTag && mainTag !== '未分类') {
      typeHTML += '<span class="tag">' + e(mainTag) + '</span>';
    }
    if (inprocess) {
      typeHTML += '<span class="tag tag--quiet">流程中</span>';
    } else if (auditDue) {
      typeHTML += '<span class="tag tag--quiet">待审核</span>';
    }

    return (
      '<article class="task-row" data-id="' +
      e(task.id) +
      '">' +
      '<button type="button" class="task-row__status" data-action="task-status" data-id="' +
      e(task.id) +
      '" title="' +
      (control && !running ? '调整状态：' + e(meta.label) : '仅编制且未计时时可调整状态') +
      '" aria-label="调整状态"' +
      (control && !running ? '' : ' disabled') +
      '>' +
      '<span class="status-dot status-dot--' +
      task.status +
      '"></span>' +
      '</button>' +
      '<div class="task-row__main">' +
      '<div class="task-row__title">' +
      e(heading) +
      '</div>' +
      '<div class="task-row__meta">' +
      typeHTML +
      (subline ? '<span class="task-row__sub">' + e(subline) + '</span>' : '') +
      '</div>' +
      '</div>' +
      '<span class="task-row__state task-row__state--' +
      meta.tone +
      '">' +
      e(meta.label) +
      '</span>' +
      '<button type="button" class="task-row__time" data-action="task-logs" data-id="' +
      e(task.id) +
      '" data-live-task="' +
      e(task.id) +
      '" aria-label="查看任务日志" title="查看日志">' +
      timeText +
      '</button>' +
      '<div class="task-row__actions">' +
      (!done && !canceled && !inprocess && !auditDue && !running && control
        ? '<button type="button" class="icon-btn icon-btn--sm" data-action="toggle-task" data-id="' +
          e(task.id) +
          '" data-icon="' +
          (running ? 'pause' : 'play') +
          '" aria-label="' +
          (running ? '暂停任务' : '开始任务') +
          '" title="' +
          (running ? '暂停' : '开始') +
          '"></button>'
        : '') +
      ((inprocess || auditDue) && review
        ? '<button type="button" class="icon-btn icon-btn--sm icon-btn--accent" data-action="review-task" data-id="' +
          e(task.id) +
          '" data-icon="check" aria-label="完成审核" title="完成审核"></button>'
        : '') +
      '<button type="button" class="icon-btn icon-btn--sm" data-action="edit-task" data-id="' +
      e(task.id) +
      '" data-icon="edit" aria-label="编辑任务" title="编辑"></button>' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete-task" data-id="' +
      e(task.id) +
      '" data-icon="trash" aria-label="删除任务" title="删除"></button>' +
      '</div>' +
      '</article>'
    );
  }

  function headHTML(today, overview, summary) {
    var date = DayLog.format.parseDateKey(today);
    var year = date ? date.getFullYear() : '';
    var monthDay = date
      ? date.getMonth() + 1 + ' 月 ' + date.getDate() + ' 日'
      : DayLog.format.dateLabel(today);

    return (
      '<header class="today-head card">' +
      '<div class="today-head__date">' +
      '<p class="today-head__eyebrow">' +
      '<span>' +
      year +
      ' 年</span>' +
      '<span class="today-head__weekday">' +
      e(DayLog.format.weekday(today)) +
      '</span>' +
      '</p>' +
      '<h1 class="today-head__title" id="today-title">' +
      e(monthDay) +
      '</h1>' +
      '<p class="today-head__summary">' +
      e(summary) +
      '</p>' +
      '</div>' +
      '<div class="today-head__stats" aria-label="今日概览">' +
      '<div class="today-stat">' +
      '<span class="today-stat__label">剩余任务</span>' +
      '<span class="today-stat__value data-num">' +
      overview.remaining +
      '</span>' +
      '<span class="today-stat__unit">件</span>' +
      '</div>' +
      '<div class="today-stat">' +
      '<span class="today-stat__label">流程中任务</span>' +
      '<span class="today-stat__value data-num">' +
      overview.inprocess +
      '</span>' +
      '<span class="today-stat__unit">件</span>' +
      '</div>' +
      '<div class="today-stat">' +
      '<span class="today-stat__label">编制用时</span>' +
      '<span class="today-stat__value data-num" data-live-compile>' +
      DayLog.format.hours(overview.compileMinutes).toFixed(1) +
      '</span>' +
      '<span class="today-stat__unit">小时</span>' +
      '</div>' +
      '<div class="today-stat">' +
      '<span class="today-stat__label">今日完成</span>' +
      '<span class="today-stat__value data-num">' +
      overview.completed +
      '</span>' +
      '<span class="today-stat__unit">件</span>' +
      '</div>' +
      '</div>' +
      '</header>'
    );
  }

  function render() {
    var today = DayLog.format.dateKey(new Date());
    var tasks = DayLog.store.getTasksByDate(today);
    var active = DayLog.store.getRunningTask();
    var open = openTasks();
    var visibleOpen = visibleOpenTasks(open);
    var stats = taskStats(tasks);
    var doing = tasks.filter(function (task) {
      return task.status === 'doing';
    }).length;
    var paused = tasks.filter(function (task) {
      return task.status === 'paused';
    }).length;
    var pending = tasks.filter(function (task) {
      return task.status === 'todo' || task.status === 'blocked' || task.status === 'incomplete';
    }).length;
    var inprocess = tasks.filter(function (task) {
      return task.status === 'inprocess';
    }).length;
    var summary = tasks.length
      ? '进行中 ' +
        doing +
        ' · 暂停 ' +
        paused +
        ' · 流程中 ' +
        inprocess +
        ' · 待开始 ' +
        pending +
        ' · 已完成 ' +
        stats.done
      : open.length
        ? '今天还没有记录 · 另有 ' + open.length + ' 条未完成任务'
        : '今天还没有记录，添加第一条任务开始。';

    return (
      '<section class="view view--today" aria-labelledby="today-title">' +
      headHTML(today, headerOverview(), summary) +
      '<div class="view__body view__body--today">' +
      '<div class="today-layout">' +
      focusHTML(active, open.length > 0) +
      '<section class="task-card card" aria-labelledby="task-list-title">' +
      '<header class="task-card__head">' +
      '<div class="task-card__heading">' +
      '<h2 class="task-card__title" id="task-list-title">未完成任务</h2>' +
      '<p class="task-card__sub">全部日期 · 点左侧状态圆点可调整状态</p>' +
      '</div>' +
      '<div class="task-card__tools">' +
      DayLog.multiFilter.render({
        name: 'home-status',
        allLabel: '全部状态',
        options: statusFilterOptions(),
        selected: taskFilters,
        open: homeFilterOpen
      }) +
      '<span class="task-card__count">' +
      visibleOpen.length +
      ' 条</span>' +
      '</div>' +
      '</header>' +
      (visibleOpen.length
        ? '<div class="task-list">' +
          visibleOpen
            .map(function (task) {
              return taskRow(task, today);
            })
            .join('') +
          '</div>'
        : '<div class="empty empty--list">' +
          '<div class="empty__mark" aria-hidden="true"></div>' +
          '<p class="empty__text">' +
          (open.length
            ? '当前筛选下没有任务。'
            : '没有未完成任务。<br />按 ' + e(newTaskShortcut()) + ' 添加一条。') +
          '</p>' +
          '</div>') +
      '</section>' +
      '<aside class="today-side">' +
      DayLog.shortcuts.renderBar() +
      '</aside>' +
      '</div>' +
      '</div>' +
      '</section>'
    );
  }

  function updateLive() {
    var active = DayLog.store.getActiveTask();
    if (active && active.status === 'doing' && active.runningSince) {
      var seconds = actualSeconds(active);
      var timer = document.querySelector('[data-live-timer]');
      if (timer) timer.textContent = DayLog.format.clock(seconds);
    }

    var compile = document.querySelector('[data-live-compile]');
    if (compile) {
      compile.textContent = DayLog.format.hours(compileMinutesToday()).toFixed(1);
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-live-task]'), function (node) {
      var task = DayLog.store.getTask(node.getAttribute('data-live-task'));
      if (task) node.textContent = DayLog.format.clock(actualSeconds(task));
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-live-flow]'), function (node) {
      var start = node.getAttribute('data-live-flow');
      var seconds = Math.max(0, Math.floor((Date.now() - DayLog.workLog.atMs(start)) / 1000));
      node.textContent = DayLog.format.duration(Math.round(seconds / 60));
    });
  }

  function mount(root) {
    root.addEventListener('change', function (event) {
      var box = event.target.closest('[data-multi-filter="home-status"] input[type="checkbox"]');
      if (!box) return;
      var details = box.closest('details');
      homeFilterOpen = !!(details && details.open);
      var value = box.value;
      var index = taskFilters.indexOf(value);
      if (box.checked && index === -1) taskFilters.push(value);
      if (!box.checked && index > -1) taskFilters.splice(index, 1);
      DayLog.router.refresh();
    });

    root.addEventListener('click', function (event) {
      var clear = event.target.closest('[data-multi-filter="home-status"] [data-multi-clear]');
      if (!clear) return;
      event.preventDefault();
      taskFilters = [];
      homeFilterOpen = true;
      DayLog.router.refresh();
    });

    root.addEventListener(
      'toggle',
      function (event) {
        var details = event.target.closest
          ? event.target.closest('[data-multi-filter="home-status"]')
          : null;
        if (details) homeFilterOpen = details.open;
      },
      true
    );

    root.addEventListener('click', function (event) {
      var button = event.target.closest('[data-action]');
      if (!button || !root.contains(button)) return;
      var action = button.getAttribute('data-action');
      var id = button.getAttribute('data-id');
      var task = id ? DayLog.store.getTask(id) : null;

      if (action === 'toggle-task' && task) {
        if (task.status === 'paused') {
          DayLog.taskActions.resume(task);
        } else if (!task.runningSince) {
          DayLog.taskActions.start(task);
        }
      } else if (action === 'review-task' && task) {
        DayLog.stepComplete.open(task);
      } else if (action === 'finish-task' && task) {
        DayLog.stepComplete.open(task);
      } else if (action === 'task-status' && task) {
        DayLog.statusMenu.open(task);
      } else if (action === 'task-logs' && task) {
        Array.prototype.forEach.call(root.querySelectorAll('.is-log-selected'), function (row) {
          row.classList.remove('is-log-selected');
        });
        var logRow = button.closest('.task-row') || button.closest('.focus-flow__item');
        if (logRow) logRow.classList.add('is-log-selected');
        DayLog.logViewer.open(task);
      } else if (action === 'open-day-log') {
        var date = button.getAttribute('data-date') || DayLog.format.dateKey(new Date());
        DayLog.router.go('logs', { date: date, month: date.slice(0, 7) });
      } else if (action === 'edit-task' && task) {
        DayLog.taskForm.openEdit(task);
      } else if (action === 'delete-task' && task) {
        DayLog.modal.confirm({
          message: '删除「' + task.title + '」？任务和它在工作日志中的记录都会从本机移除。',
          confirmLabel: '删除',
          onConfirm: function () {
            DayLog.store.deleteTask(id);
            DayLog.toast.show('已删除');
          }
        });
      }
    });

    this._offTick = DayLog.bus.on('tick', updateLive);
    DayLog.shortcuts.bind(root);
  }

  function destroy() {
    if (this._offTick) {
      this._offTick();
      this._offTick = null;
    }
  }

  views.today = {
    title: '今天',
    render: render,
    mount: mount,
    destroy: destroy
  };
})(window.DayLog = window.DayLog || {});
