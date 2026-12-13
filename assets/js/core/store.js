/* ==========================================================================
   core/store.js
   唯一数据源：localStorage + 内存状态。所有写操作都会触发 store:change。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var STORAGE_KEY = 'daylog.state.v1';
  var VERSION = 1;
  var MAX_JSON_CHARS = 4.5 * 1024 * 1024;
  var NAV_ROUTES = ['today', 'products', 'tags', 'stats', 'logs', 'records', 'devlog'];
  var KEYMAP_ACTIONS = ['newTask', 'pauseResume', 'completeStep', 'confirmModal'];

  function defaultKeymap() {
    return {
      newTask: ['Alt+`', 'Shift+Space', 'N'],
      pauseResume: ['Space+`'],
      completeStep: ['Ctrl+`'],
      confirmModal: ['Ctrl+Enter']
    };
  }

  function defaultChartSizes() {
    var sizes = {};
    (DayLog.statsComponents || []).forEach(function (item) {
      sizes[item.id] = {
        w: Math.max(1, Math.min(3, Number(item.defaultW) || 1)),
        h: Math.max(0.5, Math.min(3, Number(item.defaultH) || 1))
      };
    });
    return sizes;
  }

  function defaultStatsConfig() {
    return {
      volumeDays: 14,
      durationRange: 30,
      durationLimit: 10,
      weeklyGoalHours: 40,
      monthlyGoalHours: 176,
      taskBarPageSize: 10,
      chartSizes: defaultChartSizes(),
      chartSizesVersion: 3
    };
  }

  var state = {
    version: VERSION,
    tasks: [],
    tags: [],
    shortcuts: [],
    products: [],
    worklogs: [],
    taskGroups: [],
    daySessions: [],
    dayStatus: { date: '', status: 'compile', manual: false, restSuppressedFor: '', restHandledFor: '' },
    settings: {
      dailyGoalMinutes: 480,
      categories: [],
      productCategories: [],
      pauseReasons: defaultPauseReasons(),
      navOrder: NAV_ROUTES.slice(),
      navHidden: [],
      keymap: defaultKeymap(),
      shiftWheelSwitch: true,
      background: { mode: 'theme', color: '#f3f0e8', image: '' },
      statsComponents: defaultStatsComponents(),
      statsConfig: defaultStatsConfig(),
      statsComponentsVersion: 4,
      daySessionFlags: { promptedDate: '', offlineRemindedDate: '' },
      workSchedule: {
        periods: [{ start: '08:00', end: '17:00' }],
        workStart: '08:00',
        workEnd: '17:00',
        restStart: '12:00',
        restEnd: '13:00',
        offWorkTimes: []
      },
      versionBadge: {
        enabled: true,
        intervalMs: 6000,
        tips: defaultVersionTips()
      },
      tagsSeeded: false,
      tagWorkflowVersion: 0
    }
  };

  function defaultState() {
    return {
      version: VERSION,
      tasks: [],
      tags: [],
      shortcuts: [],
      products: [],
      worklogs: [],
      taskGroups: [],
      daySessions: [],
      settings: {
        dailyGoalMinutes: 480,
        categories: [],
        productCategories: [],
        pauseReasons: defaultPauseReasons(),
        navOrder: NAV_ROUTES.slice(),
        navHidden: [],
        keymap: defaultKeymap(),
        shiftWheelSwitch: true,
        background: { mode: 'theme', color: '#f3f0e8', image: '' },
        statsComponents: defaultStatsComponents(),
        statsConfig: defaultStatsConfig(),
        statsComponentsVersion: 4,
        daySessionFlags: { promptedDate: '', offlineRemindedDate: '' },
        workSchedule: {
          periods: [{ start: '08:00', end: '17:00' }],
          workStart: '08:00',
          workEnd: '17:00',
          restStart: '12:00',
          restEnd: '13:00',
          offWorkTimes: []
        },
        versionBadge: {
          enabled: true,
          intervalMs: 6000,
          tips: defaultVersionTips()
        },
        tagsSeeded: false,
        tagWorkflowVersion: 0
      }
    };
  }

  function defaultVersionTips() {
    return [
      '标签可单独开启审核',
      '暂停继续前记得记录原因',
      '设置窗口不会切换当前页面',
      '今日工作流显示状态与用时',
      '滚轮只在页面左右侧切换 tab',
      'Shift + 滚轮可切换 tab',
      '导出支持 CSV / TXT',
      '任务日志最新在最上方'
    ];
  }

  function defaultPauseReasons() {
    return [
      { code: 'rest', label: '休息' },
      { code: 'meeting', label: '会议' },
      { code: 'errand', label: '临时事务' },
      { code: 'wait', label: '等待资料' },
      { code: 'other', label: '其他' }
    ];
  }

  function emitChange(reason) {
    DayLog.bus.emit('store:change', { reason: reason, tasks: state.tasks });
  }

  var pendingSaveReason = null;
  var saveTimer = null;

  function persistNow() {
    if (!pendingSaveReason) return false;
    var reason = pendingSaveReason;
    pendingSaveReason = null;
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }

    var serialized;
    try {
      serialized = JSON.stringify(state);
    } catch (error) {
      DayLog.bus.emit('store:error', { message: '数据无法序列化，未保存。' });
      return false;
    }

    if (serialized.length > MAX_JSON_CHARS) {
      DayLog.bus.emit('store:error', {
        message: '本地数据接近浏览器容量上限，请先导出备份并清理旧记录。'
      });
      return false;
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    } catch (error) {
      DayLog.bus.emit('store:error', {
        message: '本地存储写入失败，可能是隐私模式或容量已满。'
      });
      return false;
    }

    emitChange(reason || 'save');
    return true;
  }

  /**
   * 写操作先更新内存，再合并到一次持久化。
   * localStorage 在 VDI / 漫游配置上可能很慢，避免每个动作都同步序列化。
   */
  function save(reason) {
    pendingSaveReason = reason || 'save';
    if (saveTimer) return true;
    saveTimer = window.setTimeout(function () {
      saveTimer = null;
      persistNow();
    }, 80);
    return true;
  }

  function flushSave() {
    if (!pendingSaveReason) return true;
    return persistNow();
  }

  window.addEventListener('pagehide', flushSave);
  window.addEventListener('beforeunload', flushSave);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushSave();
  });

  function load() {
    var raw;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      raw = null;
    }

    if (!raw) {
      state = defaultState();
      return state;
    }

    try {
      var parsed = JSON.parse(raw);
      state = defaultState();
      if (parsed && Array.isArray(parsed.tasks)) {
        state.tasks = parsed.tasks
          .map(DayLog.schema.normalizeTask)
          .filter(function (task) {
            return task && task.date && task.title;
          });
      }
      if (parsed && Array.isArray(parsed.tags)) {
        state.tags = parsed.tags
          .map(DayLog.schema.normalizeTag)
          .filter(function (tag) {
            return tag && tag.name;
          });
      }
      if (parsed && Array.isArray(parsed.shortcuts)) {
        state.shortcuts = parsed.shortcuts
          .map(normalizeShortcut)
          .filter(function (item) {
            return item && item.url;
          });
      }
      if (parsed && Array.isArray(parsed.products)) {
        state.products = parsed.products
          .map(DayLog.schema.normalizeProduct)
          .filter(function (product) {
            return product && (product.drawing || product.code);
          });
      }
      if (parsed && Array.isArray(parsed.worklogs)) {
        state.worklogs = DayLog.schema
          .normalizeWorkLogs(parsed.worklogs)
          .filter(function (log) {
            return log && log.at;
          });
        sortWorkLogs();
      }
      if (parsed && Array.isArray(parsed.taskGroups)) {
        state.taskGroups = parsed.taskGroups
          .map(normalizeTaskGroup)
          .filter(Boolean);
        state.taskGroups.forEach(function (group) {
          state.tasks.forEach(function (task) {
            if (task.groupId === group.id) assignGroup(task, group);
          });
        });
      }
      if (parsed && Array.isArray(parsed.daySessions)) {
        state.daySessions = parsed.daySessions.map(normalizeDaySession).filter(Boolean);
      }
      if (parsed && parsed.dayStatus && typeof parsed.dayStatus === 'object') {
        state.dayStatus = normalizeDayStatus(parsed.dayStatus);
      }
      if (parsed && parsed.settings) {
        state.settings.dailyGoalMinutes =
          DayLog.schema.clampInt(parsed.settings.dailyGoalMinutes, 480, 60, 1440);
        if (Array.isArray(parsed.settings.categories)) {
          state.settings.categories = parsed.settings.categories
            .map(function (item) {
              return String(item || '').replace(/^\s+|\s+$/g, '');
            })
            .filter(Boolean);
        }
        if (Array.isArray(parsed.settings.productCategories)) {
          state.settings.productCategories = parsed.settings.productCategories
            .map(function (item) {
              return String(item || '').replace(/^\s+|\s+$/g, '');
            })
            .filter(Boolean);
        }
        if (Array.isArray(parsed.settings.pauseReasons)) {
          state.settings.pauseReasons = normalizePauseReasons(
            parsed.settings.pauseReasons
          );
        }
        state.settings.navOrder = normalizeNavOrder(parsed.settings.navOrder);
        state.settings.navHidden = normalizeNavHidden(parsed.settings.navHidden);
        state.settings.keymap = normalizeKeymap(parsed.settings.keymap);
        state.settings.statsComponents = normalizeStatsComponents(parsed.settings.statsComponents);
        var statsVersion = Number(parsed.settings.statsComponentsVersion) || 1;
        if (statsVersion < 2) {
          ['task-volume', 'task-duration'].forEach(function (id) {
            if (state.settings.statsComponents.indexOf(id) === -1) {
              state.settings.statsComponents.push(id);
            }
          });
        }
        if (statsVersion < 3) {
          ['work-goal', 'work-heat'].forEach(function (id) {
            if (state.settings.statsComponents.indexOf(id) === -1) {
              state.settings.statsComponents.push(id);
            }
          });
        }
        if (statsVersion < 4) {
          if (state.settings.statsComponents.indexOf('task-bars') === -1) {
            state.settings.statsComponents.push('task-bars');
          }
        }
        state.settings.statsComponentsVersion = 4;
        state.settings.statsConfig = normalizeStatsConfig(parsed.settings.statsConfig);
        state.settings.shiftWheelSwitch = parsed.settings.shiftWheelSwitch !== false;
        state.settings.background = normalizeBackground(parsed.settings.background);
        state.settings.versionBadge = normalizeVersionBadge(parsed.settings.versionBadge);
        if (parsed.settings.daySessionFlags && typeof parsed.settings.daySessionFlags === 'object') {
          state.settings.daySessionFlags = {
            promptedDate: String(parsed.settings.daySessionFlags.promptedDate || ''),
            offlineRemindedDate: String(parsed.settings.daySessionFlags.offlineRemindedDate || '')
          };
        }
        state.settings.workSchedule = normalizeWorkSchedule(parsed.settings.workSchedule);
        state.settings.tagsSeeded = !!parsed.settings.tagsSeeded;
        state.settings.tagWorkflowVersion = Number(parsed.settings.tagWorkflowVersion) || 0;
      }
    } catch (error) {
      state = defaultState();
      DayLog.bus.emit('store:error', { message: '本地数据读取失败，已从空数据开始。' });
    }

    return state;
  }

  function getTasks() {
    return state.tasks.slice();
  }

  function getTask(id) {
    for (var i = 0; i < state.tasks.length; i += 1) {
      if (state.tasks[i].id === id) return state.tasks[i];
    }
    return null;
  }

  function normalizeBackground(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    /* 0.39.0 的 custom 是自定义颜色；0.40.0 起拆成“纯色”和“自定义图片”。 */
    var mode = source.mode === 'custom' ? 'color' : String(source.mode || 'theme');
    if (['theme', 'color', 'image'].indexOf(mode) === -1) mode = 'theme';
    var color = String(source.color || '').trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) color = '#f3f0e8';
    var image = String(source.image || '').trim();
    if (!/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(image) || image.length > 2600000) {
      image = '';
    }
    if (mode === 'image' && !image) mode = 'theme';
    return { mode: mode, color: color, image: image };
  }

  function normalizeWorkSchedule(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    function clock(value, fallback) {
      var text = String(value || '').replace(/^\s+|\s+$/g, '');
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? text : fallback;
    }
    function offWorkTimes(value) {
      var list = Array.isArray(value)
        ? value
        : String(value || '').split(/[,，、\s]+/);
      var result = [];
      list.forEach(function (item) {
        var text = String(item || '').replace(/^\s+|\s+$/g, '');
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) return;
        if (result.indexOf(text) === -1) result.push(text);
      });
      result.sort(function (a, b) {
        return a.localeCompare(b);
      });
      return result.slice(0, 6);
    }
    function periods(value, legacyStart, legacyEnd) {
      var list = Array.isArray(value) ? value : [];
      var result = [];
      list.forEach(function (item) {
        var start = clock(item && item.start, '');
        var end = clock(item && item.end, '');
        if (!start || !end || end <= start) return;
        result.push({ start: start, end: end });
      });
      if (!result.length) {
        result.push({
          start: clock(legacyStart, '08:00'),
          end: clock(legacyEnd, '17:00')
        });
      }
      result.sort(function (a, b) {
        return a.start.localeCompare(b.start);
      });
      return result.slice(0, 6);
    }
    var list = periods(source.periods, source.workStart, source.workEnd);
    return {
      periods: list,
      workStart: list[0].start,
      workEnd: list[list.length - 1].end,
      restStart: clock(source.restStart, '12:00'),
      restEnd: clock(source.restEnd, '13:00'),
      offWorkTimes: offWorkTimes(source.offWorkTimes)
    };
  }

  function normalizeDayStatus(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    var status = ['compile', 'meeting', 'site', 'idle', 'rest'].indexOf(source.status) > -1
      ? source.status
      : 'compile';
    return {
      date: String(source.date || ''),
      status: status,
      manual: !!source.manual,
      restSuppressedFor: String(source.restSuppressedFor || ''),
      restHandledFor: String(source.restHandledFor || '')
    };
  }

  function getDayStatus() {
    return normalizeDayStatus(state.dayStatus);
  }

  function setDayStatus(status, options) {
    var opts = options || {};
    var normalized = normalizeDayStatus({ status: status });
    var next = normalized.status;
    var current = getDayStatus();
    var date = DayLog.format.dateKey(new Date());
    var nextRestHandledFor =
      opts.restHandledFor == null
        ? current.restHandledFor
        : String(opts.restHandledFor);
    var changed =
      current.status !== next ||
      current.date !== date ||
      current.restHandledFor !== nextRestHandledFor;
    state.dayStatus = {
      date: date,
      status: next,
      manual: opts.manual !== false,
      restSuppressedFor:
        opts.restSuppressedFor == null
          ? current.restSuppressedFor
          : String(opts.restSuppressedFor),
      restHandledFor: nextRestHandledFor
    };
    if (changed) {
      if (opts.log !== false) {
        var labels = {
          compile: '编制', meeting: '开会', site: '现场', idle: '空闲', rest: '休息'
        };
        var log = DayLog.schema.createWorkLog(null, 'workStatus',
          '工作状态：' + (labels[current.status] || current.status) + ' → ' + (labels[next] || next),
          { at: DayLog.schema.nowISO(), date: date }
        );
        state.worklogs.push(log);
        sortWorkLogs();
      }
      save('day-status');
    }
    return state.dayStatus;
  }

  function getWorkSchedule() {
    return normalizeWorkSchedule(state.settings.workSchedule);
  }

  function saveWorkSchedule(patch) {
    var current = getWorkSchedule();
    var next = Object.assign({}, current, patch || {});
    var data = patch || {};
    if (!data.periods && (data.workStart || data.workEnd)) {
      var periods = current.periods.map(function (item) {
        return { start: item.start, end: item.end };
      });
      if (data.workStart) periods[0].start = String(data.workStart);
      if (data.workEnd) periods[periods.length - 1].end = String(data.workEnd);
      next.periods = periods;
    }
    state.settings.workSchedule = normalizeWorkSchedule(next);
    save('work-schedule');
    return getWorkSchedule();
  }

  function normalizeDaySession(raw) {
    if (!raw || !raw.date) return null;
    return {
      date: String(raw.date),
      onlineAt: raw.onlineAt || '',
      offlineAt: raw.offlineAt || '',
      status: raw.status === 'offline' || raw.status === 'abnormal' ? raw.status : 'online',
      onlineLogId: raw.onlineLogId || '',
      offlineLogId: raw.offlineLogId || ''
    };
  }

  function getDaySession(date) {
    var key = date || DayLog.format.dateKey(new Date());
    for (var i = 0; i < state.daySessions.length; i += 1) {
      if (state.daySessions[i].date === key) return state.daySessions[i];
    }
    return null;
  }

  function addSessionLog(type, text, at, date) {
    var log = DayLog.schema.createWorkLog(null, type, text, { at: at, date: date });
    state.worklogs.push(log);
    sortWorkLogs();
    return log;
  }

  function startDaySession(at) {
    var date = DayLog.format.dateKey(new Date());
    var now = at || DayLog.schema.nowISO();
    var session = getDaySession(date);
    if (session && session.status === 'online') return session;
    if (!session) {
      session = { date: date, onlineAt: now, offlineAt: '', status: 'online', onlineLogId: '', offlineLogId: '' };
      state.daySessions.push(session);
    }
    session.onlineAt = now;
    session.offlineAt = '';
    session.status = 'online';
    var log = addSessionLog('online', '上线打卡：开始今天的工作', now, date);
    session.onlineLogId = log.id;
    save('day-session-start');
    return session;
  }

  function endDaySession(status, note) {
    var date = DayLog.format.dateKey(new Date());
    var session = getDaySession(date);
    if (!session || session.status !== 'online') return null;
    var now = DayLog.schema.nowISO();
    var abnormal = status === 'abnormal';
    var log = addSessionLog(
      'offline',
      abnormal ? '异常下线：上次未正常下线' : '下线打卡：结束今天的工作' + (note ? ' · ' + note : ''),
      now,
      date
    );
    session.status = abnormal ? 'abnormal' : 'offline';
    session.offlineAt = now;
    session.offlineLogId = log.id;
    save('day-session-end');
    return session;
  }

  function finalizeStaleDaySessions(today) {
    var key = today || DayLog.format.dateKey(new Date());
    var changed = 0;
    state.daySessions.forEach(function (session) {
      if (session.status !== 'online' || session.date >= key) return;
      var lastAt = session.onlineAt;
      state.worklogs.forEach(function (log) {
        if (log.date === session.date && log.taskId && atMillis(log.at) > atMillis(lastAt)) {
          lastAt = log.at;
        }
      });
      var log = addSessionLog('offline', '异常下线：上次未正常下线（恢复时记录）', lastAt, session.date);
      session.status = 'abnormal';
      session.offlineAt = lastAt;
      session.offlineLogId = log.id;
      changed += 1;
    });
    if (changed) save('day-session-finalize');
    return changed;
  }

  function getDaySessionFlags() {
    return {
      promptedDate: state.settings.daySessionFlags.promptedDate,
      offlineRemindedDate: state.settings.daySessionFlags.offlineRemindedDate
    };
  }

  function saveDaySessionFlags(patch) {
    var source = patch || {};
    state.settings.daySessionFlags = {
      promptedDate:
        source.promptedDate == null
          ? state.settings.daySessionFlags.promptedDate
          : String(source.promptedDate),
      offlineRemindedDate:
        source.offlineRemindedDate == null
          ? state.settings.daySessionFlags.offlineRemindedDate
          : String(source.offlineRemindedDate)
    };
    save('day-session-flags');
    return getDaySessionFlags();
  }

  function normalizeTaskGroup(raw) {
    if (!raw || !raw.code) return null;
    var numbers = DayLog.schema.normalizeRelatedNumbers(raw.taskNumbers);
    if (numbers.length < 2) return null;
    return {
      id: raw.id || 'group_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      code: String(raw.mainNumber || numbers[0]) + '-000',
      mainNumber: String(raw.mainNumber || numbers[0]),
      note: String(raw.note || ''),
      taskNumbers: numbers,
      createdAt: raw.createdAt || DayLog.schema.nowISO(),
      updatedAt: raw.updatedAt || DayLog.schema.nowISO()
    };
  }

  function findTaskByNumber(number) {
    var key = String(number || '').replace(/^\s+|\s+$/g, '');
    if (!key) return null;
    for (var i = 0; i < state.tasks.length; i += 1) {
      if (String(state.tasks[i].number || '') === key) return state.tasks[i];
    }
    return null;
  }

  function relatedComponent(start) {
    var result = [];
    var visited = Object.create(null);
    var queue = [start];
    while (queue.length) {
      var task = queue.shift();
      if (!task || visited[task.id]) continue;
      visited[task.id] = true;
      result.push(task);
      (task.relatedNumbers || []).forEach(function (number) {
        var next = findTaskByNumber(number);
        if (next && !visited[next.id]) queue.push(next);
      });
    }
    return result;
  }

  function getRelatedTasks(taskId) {
    var task = getTask(taskId);
    if (!task) return [];
    return relatedComponent(task).filter(function (item) {
      return item.id !== task.id;
    });
  }

  function getTaskGroup(id) {
    for (var i = 0; i < state.taskGroups.length; i += 1) {
      if (state.taskGroups[i].id === id) return state.taskGroups[i];
    }
    return null;
  }

  function getTaskGroups() {
    return state.taskGroups.slice();
  }

  function groupCodeFor(mainNumber) {
    return String(mainNumber) + '-000';
  }

  function assignGroup(task, group) {
    task.groupId = group ? group.id : '';
    task.groupCode = group ? group.code : '';
    task.groupMainNumber = group ? group.mainNumber : '';
  }

  function ensureTaskGroup(taskId) {
    var task = getTask(taskId);
    if (!task) return null;
    var component = relatedComponent(task);
    if (component.length < 2) return null;

    var existing = null;
    component.forEach(function (item) {
      if (existing || !item.groupId) return;
      existing = getTaskGroup(item.groupId);
    });

    if (existing) {
      component.forEach(function (item) {
        assignGroup(item, existing);
      });
      existing.taskNumbers = component.map(function (item) {
        return item.number;
      });
      existing.updatedAt = DayLog.schema.nowISO();
      save('task-group-join');
      return { group: existing, created: false };
    }

    var main = task.number || component[0].number;
    var group = normalizeTaskGroup({
      code: groupCodeFor(main),
      mainNumber: main,
      note: '',
      taskNumbers: component.map(function (item) {
        return item.number;
      })
    });
    state.taskGroups.push(group);
    component.forEach(function (item) {
      assignGroup(item, group);
    });
    save('task-group-create');
    return { group: group, created: true };
  }

  function refreshTaskGroups() {
    var next = [];
    state.taskGroups.forEach(function (group) {
      var members = state.tasks.filter(function (task) {
        return task.groupId === group.id;
      });
      if (members.length < 2) {
        state.tasks.forEach(function (task) {
          if (task.groupId === group.id) assignGroup(task, null);
        });
        return;
      }
      if (group.taskNumbers.indexOf(group.mainNumber) === -1) {
        group.mainNumber = members[0].number;
        group.code = groupCodeFor(group.mainNumber);
      }
      group.taskNumbers = members.map(function (task) {
        return task.number;
      });
      members.forEach(function (task) {
        assignGroup(task, group);
      });
      next.push(group);
    });
    state.taskGroups = next;
  }

  function setTaskRelations(taskId, numbers) {
    var task = getTask(taskId);
    if (!task || !task.number) return null;
    var next = DayLog.schema.normalizeRelatedNumbers(numbers).filter(function (number) {
      return number !== task.number && !!findTaskByNumber(number);
    });
    var previous = (task.relatedNumbers || []).slice();
    task.relatedNumbers = next;
    task.updatedAt = DayLog.schema.nowISO();

    state.tasks.forEach(function (other) {
      if (!other.number || other.id === task.id) return;
      var shouldLink = next.indexOf(other.number) > -1;
      var hasLink = (other.relatedNumbers || []).indexOf(task.number) > -1;
      if (shouldLink && !hasLink) {
        other.relatedNumbers = (other.relatedNumbers || []).concat([task.number]);
      } else if (!shouldLink && hasLink) {
        other.relatedNumbers = (other.relatedNumbers || []).filter(function (number) {
          return number !== task.number;
        });
      }
    });
    (previous || []).forEach(function (number) {
      var old = findTaskByNumber(number);
      if (old && next.indexOf(number) === -1) {
        old.relatedNumbers = (old.relatedNumbers || []).filter(function (value) {
          return value !== task.number;
        });
      }
    });
    save('task-relations');
    refreshTaskGroups();
    if (next.length) return ensureTaskGroup(task.id);
    return null;
  }

  function updateTaskGroup(groupId, patch) {
    var group = getTaskGroup(groupId);
    if (!group) return null;
    var data = patch || {};
    if (data.mainNumber && group.taskNumbers.indexOf(String(data.mainNumber)) > -1) {
      group.mainNumber = String(data.mainNumber);
    }
    if (typeof data.note === 'string') group.note = data.note.replace(/^\s+|\s+$/g, '');
    group.code = groupCodeFor(group.mainNumber);
    group.updatedAt = DayLog.schema.nowISO();
    state.tasks.forEach(function (task) {
      if (task.groupId === group.id) assignGroup(task, group);
    });
    save('task-group-update');
    return group;
  }

  function atMillis(value) {
    if (!value) return 0;
    var text = String(value);
    var date = new Date(text.indexOf(' ') > -1 ? text.replace(' ', 'T') : text);
    return isNaN(date.getTime()) ? 0 : date.getTime();
  }

  /*
   * 只按时间排序，时间相同时保持写入顺序。
   * 任务切换时「暂停旧任务」和「开始新任务」可能是同一毫秒，
   * 写入顺序就是真实顺序，不能再按类型或 id 打乱。
   */
  function compareWorkLogs(a, b) {
    return atMillis(a.at) - atMillis(b.at);
  }

  function sortWorkLogs() {
    state.worklogs.sort(compareWorkLogs);
  }

  function getWorkLogs() {
    return state.worklogs.slice().sort(compareWorkLogs);
  }

  function getWorkLog(id) {
    for (var i = 0; i < state.worklogs.length; i += 1) {
      if (state.worklogs[i].id === id) return state.worklogs[i];
    }
    return null;
  }

  function getWorkLogsByDate(date) {
    return getWorkLogs().filter(function (log) {
      return log.date === date;
    });
  }

  function getTaskWorkLogs(taskId) {
    return getWorkLogs().filter(function (log) {
      return log.taskId === taskId;
    });
  }

  function getWorkLogDates() {
    var map = Object.create(null);
    state.worklogs.forEach(function (log) {
      if (!map[log.date]) {
        map[log.date] = { date: log.date, count: 0, segments: 0, seconds: 0 };
      }
      map[log.date].count += 1;
      if (log.type === 'started' || log.type === 'resumed') {
        map[log.date].segments += 1;
      }
      map[log.date].seconds += Math.max(0, Number(log.seconds) || 0);
    });

    /* 正在计时的任务，今天即使还没有事件也要出现在日期列表里。 */
    var running = getRunningTask();
    if (running && running.runningSince) {
      var today = DayLog.format.dateKey(new Date());
      var hasStartToday = state.worklogs.some(function (log) {
        return (
          log.taskId === running.id &&
          log.date === today &&
          (log.type === 'started' || log.type === 'resumed')
        );
      });
      if (!map[today]) {
        map[today] = { date: today, count: 0, segments: 1, seconds: 0 };
      } else if (!hasStartToday) {
        map[today].segments += 1;
      }
    }

    return Object.keys(map)
      .sort()
      .reverse()
      .map(function (date) {
        return map[date];
      });
  }

  function getTasksByDate(date) {
    return state.tasks
      .filter(function (task) {
        return task.date === date;
      })
      .sort(function (a, b) {
        var orderA = DayLog.schema.statusMeta(a.status).order;
        var orderB = DayLog.schema.statusMeta(b.status).order;
        if (orderA !== orderB) return orderA - orderB;
        return String(b.updatedAt).localeCompare(String(a.updatedAt));
      });
  }

  function getActiveTask() {
    var active = state.tasks.filter(function (task) {
      return task.status === 'doing' || task.status === 'paused';
    });
    if (!active.length) return null;
    active.sort(function (a, b) {
      if (!!b.runningSince !== !!a.runningSince) return b.runningSince ? 1 : -1;
      return String(b.updatedAt).localeCompare(String(a.updatedAt));
    });
    return active[0];
  }

  function getRunningTask() {
    for (var i = 0; i < state.tasks.length; i += 1) {
      if (DayLog.schema.isRunning(state.tasks[i])) return state.tasks[i];
    }
    return null;
  }

  function hasRunning() {
    return !!getRunningTask();
  }

  function addTask(input) {
    var task = DayLog.schema.createTask(input);
    if (!task.number) task.number = nextTaskNumber(task.date);
    addWorkLog(
      task,
      'created',
      '任务创建' + (task.tagName ? '（标签：' + task.tagName + '）' : ''),
      { at: task.createdAt }
    );
    state.tasks.push(task);
    save('add');
    return task;
  }

  function numberPrefix(date) {
    var key = DayLog.format.parseDateKey(date)
      ? date
      : DayLog.format.dateKey(new Date());
    return key.replace(/-/g, '').slice(2);
  }

  function nextTaskNumber(date) {
    var prefix = numberPrefix(date);
    var max = 0;
    state.tasks.forEach(function (task) {
      if (!task.number || task.number.indexOf(prefix) !== 0) return;
      var seq = Number(task.number.slice(prefix.length));
      if (seq > max) max = seq;
    });
    return prefix + String(max + 1).padStart(2, '0');
  }

  function backfillTaskNumbers() {
    var used = Object.create(null);
    var changed = false;
    var ordered = state.tasks.slice().sort(function (a, b) {
      var ad = String(a.date || '');
      var bd = String(b.date || '');
      if (ad !== bd) return ad.localeCompare(bd);
      var at = String(a.createdAt || '');
      var bt = String(b.createdAt || '');
      if (at !== bt) return at.localeCompare(bt);
      return String(a.id).localeCompare(String(b.id));
    });

    ordered.forEach(function (task) {
      if (!task.number) return;
      if (used[task.number]) {
        task.number = '';
        changed = true;
      } else {
        used[task.number] = true;
      }
    });

    ordered.forEach(function (task) {
      if (task.number) return;
      var prefix = numberPrefix(task.date);
      var seq = 1;
      while (used[prefix + String(seq).padStart(2, '0')]) seq += 1;
      task.number = prefix + String(seq).padStart(2, '0');
      used[task.number] = true;
      changed = true;
    });

    if (changed) save('task-numbers');
  }

  function dedupeKey(task) {
    return [
      task.date,
      task.title,
      task.drawing || '',
      task.startedAt || '',
      task.completedAt || '',
      task.accumulatedSeconds || 0
    ].join('|');
  }

  function importTasks(inputTasks) {
    var list = Array.isArray(inputTasks) ? inputTasks : [];
    var seen = Object.create(null);
    state.tasks.forEach(function (task) {
      seen[dedupeKey(task)] = true;
    });

    var added = 0;
    var skipped = 0;

    list.forEach(function (raw) {
      var task = DayLog.schema.normalizeTask(raw);
      if (!task.date || !task.title) {
        skipped += 1;
        return;
      }
      var key = dedupeKey(task);
      if (seen[key]) {
        skipped += 1;
        return;
      }
      seen[key] = true;
      state.tasks.push(task);
      added += 1;
    });

    if (added > 0) {
      save('import');
      backfillTaskNumbers();
      ensureAuditWorkflowForTasks();
      backfillWorkLogsFromTasks();
      ensureProductsFromTasks();
    }
    return { added: added, skipped: skipped, total: list.length };
  }

  function updateTask(id, patch) {
    var task = getTask(id);
    if (!task) return null;
    var data = patch || {};
    var now = DayLog.schema.nowISO();

    if (typeof data.title === 'string') task.title = data.title.replace(/^\s+|\s+$/g, '');
    if (typeof data.drawing === 'string') task.drawing = data.drawing.replace(/^\s+|\s+$/g, '');
    if (typeof data.code === 'string') task.code = data.code.replace(/^\s+|\s+$/g, '');
    if (typeof data.category === 'string') {
      task.category = data.category.replace(/^\s+|\s+$/g, '') || '未分类';
    }
    if (DayLog.format.parseDateKey(data.date)) task.date = data.date;
    if (data.estimateMinutes != null) {
      task.estimateMinutes = DayLog.schema.clampInt(data.estimateMinutes, task.estimateMinutes, 0, 1440);
    }
    if (typeof data.note === 'string') task.note = data.note.replace(/\s+$/g, '');
    if (typeof data.tagId === 'string') task.tagId = data.tagId.replace(/^\s+|\s+$/g, '');
    if (typeof data.tagName === 'string') task.tagName = data.tagName.replace(/^\s+|\s+$/g, '');
    if (typeof data.subTagId === 'string') task.subTagId = data.subTagId.replace(/^\s+|\s+$/g, '');
    if (typeof data.subTagName === 'string') task.subTagName = data.subTagName.replace(/^\s+|\s+$/g, '');
    if (data.fields && typeof data.fields === 'object') {
      task.fields = JSON.parse(JSON.stringify(data.fields));
    }
    if (Array.isArray(data.fieldDefs)) {
      task.fieldDefs = DayLog.schema.normalizeFieldDefs(data.fieldDefs);
    }
    if (!task.title) task.title = DayLog.schema.composeTitle(task);
    task.updatedAt = now;
    addWorkLog(task, 'edited', '更新任务信息', { at: now });

    save('update');
    return task;
  }

  function deleteTask(id) {
    var index = -1;
    for (var i = 0; i < state.tasks.length; i += 1) {
      if (state.tasks[i].id === id) {
        index = i;
        break;
      }
    }
    if (index === -1) return false;
    var removed = state.tasks[index];
    state.tasks.splice(index, 1);
    /* 工作日志是唯一日志源：删除任务时一并删除它引用的记录。 */
    state.worklogs = state.worklogs.filter(function (log) {
      return log.taskId !== id;
    });
    state.tasks.forEach(function (task) {
      task.relatedNumbers = (task.relatedNumbers || []).filter(function (number) {
        return number !== removed.number;
      });
    });
    refreshTaskGroups();
    save('delete');
    return true;
  }

  /** 所有任务日志都写入整体工作日志，任务本身不再保存 logs。 */
  function addWorkLog(task, type, text, extra) {
    var log = DayLog.schema.createWorkLog(task, type, text, extra);
    state.worklogs.push(log);
    if (task) task.logsInitialized = true;
    return log;
  }

  function workLogISO(value) {
    if (!value) return '';
    var text = String(value);
    var date = new Date(text.indexOf(' ') > -1 ? text.replace(' ', 'T') : text);
    return isNaN(date.getTime()) ? '' : date.toISOString();
  }

  function setLogTime(log, atISO) {
    var old = log.at;
    log.at = atISO;
    log.date = DayLog.format.dateKey(new Date(atISO));
    return old;
  }

  /**
   * 日志页修改工作段的起止时间。
   * - 已有开始/结束日志时直接改时间；
   * - 缺少结束日志时补一条结束记录；
   * - 任务仍在计时且补了结束时间时，同步把任务停在那个时间点。
   */
  function saveSegmentTimes(taskId, data) {
    var task = getTask(taskId);
    if (!task) return false;
    var opts = data || {};
    var startAt = workLogISO(opts.startAt);
    var endAt = workLogISO(opts.endAt);
    if (!startAt) return false;
    if (endAt && atMillis(endAt) <= atMillis(startAt)) return false;

    var startLog = opts.startLogId ? getWorkLog(opts.startLogId) : null;
    var endLog = opts.endLogId ? getWorkLog(opts.endLogId) : null;
    var oldStart = startLog ? startLog.at : '';
    var wasRunning = !!task.runningSince;
    var seconds = endAt
      ? Math.max(0, Math.floor((atMillis(endAt) - atMillis(startAt)) / 1000))
      : 0;
    var oldStartAt = workLogISO(opts.oldStartAt) || oldStart;
    var oldEndAt =
      workLogISO(opts.oldEndAt) || (endLog ? workLogISO(endLog.at) : '');
    var oldSeconds =
      oldStartAt && oldEndAt
        ? Math.max(0, Math.floor((atMillis(oldEndAt) - atMillis(oldStartAt)) / 1000))
        : 0;
    var deltaSeconds = endAt ? seconds - oldSeconds : 0;

    if (startLog) {
      setLogTime(startLog, startAt);
    } else {
      addWorkLog(task, wasRunning || task.startedAt ? 'resumed' : 'started', '补记开始时间', {
        at: startAt,
        seconds: 0
      });
    }

    if (
      task.runningSince &&
      (!oldStart || atMillis(task.runningSince) === atMillis(oldStart))
    ) {
      task.runningSince = startAt;
    }
    if (
      task.startedAt &&
      oldStart &&
      atMillis(task.startedAt) === atMillis(oldStart)
    ) {
      task.startedAt = startAt;
    }

    if (endLog && endAt) {
      var oldEnd = setLogTime(endLog, endAt);
      endLog.seconds = seconds;
      if (task.pausedAt && atMillis(task.pausedAt) === atMillis(oldEnd)) {
        task.pausedAt = endAt;
      }
      if (task.completedAt && atMillis(task.completedAt) === atMillis(oldEnd)) {
        task.completedAt = endAt;
      }
    } else if (endAt) {
      if (wasRunning) {
        addWorkLog(task, 'paused', '补记暂停', {
          at: endAt,
          seconds: seconds,
          stop: true,
          reasonCode: 'pending'
        });
        task.runningSince = null;
        task.status = 'paused';
        task.pausedAt = endAt;
        task.pauseReasonCode = 'pending';
        task.pauseReasonLabel = '';
        task.pauseReasonDetail = '';
      } else {
        addWorkLog(task, 'edited', '补记结束时间', {
          at: endAt,
          seconds: seconds,
          stop: true
        });
      }
    }

    if (endAt && (endLog || opts.oldEndAt || wasRunning)) {
      task.accumulatedSeconds = Math.max(
        0,
        (Number(task.accumulatedSeconds) || 0) + deltaSeconds
      );
    }

    task.updatedAt = DayLog.schema.nowISO();
    sortWorkLogs();
    save('segment-time');
    return true;
  }

  function taskBoundaryBefore(taskId, atISO) {
    var list = getTaskWorkLogs(taskId);
    var found = null;
    list.forEach(function (log) {
      if (atMillis(log.at) >= atMillis(atISO)) return;
      if (!DayLog.workLog.isStart(log.type) && !DayLog.workLog.endsSegment(log)) return;
      if (!found || atMillis(log.at) > atMillis(found.at)) found = log;
    });
    return found;
  }

  function taskBoundaryAfter(taskId, atISO) {
    var list = getTaskWorkLogs(taskId);
    var found = null;
    list.forEach(function (log) {
      if (atMillis(log.at) <= atMillis(atISO)) return;
      if (!DayLog.workLog.isStart(log.type) && !DayLog.workLog.endsSegment(log)) return;
      if (!found || atMillis(log.at) < atMillis(found.at)) found = log;
    });
    return found;
  }

  /**
   * 日志页点开单条日志后的保存：时间和文本都可改。
   * 开始/结束日志改时间时，重算相邻工作段并调整任务累计用时。
   */
  function updateWorkLogEntry(logId, patch) {
    var log = getWorkLog(logId);
    if (!log) return false;
    var data = patch || {};
    var nextAt = workLogISO(data.at);
    if (!nextAt) return false;
    var oldAt = log.at;
    var task = log.taskId ? getTask(log.taskId) : null;
    var started = task && DayLog.workLog.isStart(log.type);
    var ended = task && DayLog.workLog.endsSegment(log);
    var deltaSeconds = 0;
    var nextEnd = null;

    if (started) {
      nextEnd = taskBoundaryAfter(task.id, oldAt);
      if (nextEnd && !DayLog.workLog.isStart(nextEnd.type)) {
        var oldDuration = Math.max(
          0,
          Math.floor((atMillis(nextEnd.at) - atMillis(oldAt)) / 1000)
        );
        var newDuration = Math.max(
          0,
          Math.floor((atMillis(nextEnd.at) - atMillis(nextAt)) / 1000)
        );
        deltaSeconds = newDuration - oldDuration;
        nextEnd.seconds = newDuration;
      }
      if (task.runningSince && atMillis(task.runningSince) === atMillis(oldAt)) {
        task.runningSince = nextAt;
      }
      if (task.startedAt && atMillis(task.startedAt) === atMillis(oldAt)) {
        task.startedAt = nextAt;
      }
    } else if (ended) {
      var before = taskBoundaryBefore(task.id, oldAt);
      if (before) {
        var previousDuration = Math.max(
          0,
          Math.floor((atMillis(oldAt) - atMillis(before.at)) / 1000)
        );
        var changedDuration = Math.max(
          0,
          Math.floor((atMillis(nextAt) - atMillis(before.at)) / 1000)
        );
        deltaSeconds = changedDuration - previousDuration;
        log.seconds = changedDuration;
      }
      if (task.pausedAt && atMillis(task.pausedAt) === atMillis(oldAt)) {
        task.pausedAt = nextAt;
      }
      if (task.completedAt && atMillis(task.completedAt) === atMillis(oldAt)) {
        task.completedAt = nextAt;
      }
    }

    if (
      log.type === 'created' &&
      task &&
      task.createdAt &&
      atMillis(task.createdAt) === atMillis(oldAt)
    ) {
      task.createdAt = nextAt;
    }

    setLogTime(log, nextAt);
    if (data.text != null) log.text = String(data.text);

    if (task) {
      if (started && !(task.runningSince && atMillis(task.runningSince) === atMillis(nextAt))) {
        /* 当前正在计时的那一段不进入累计；历史段才调整。 */
        if (nextEnd && deltaSeconds) {
          task.accumulatedSeconds = Math.max(
            0,
            (Number(task.accumulatedSeconds) || 0) + deltaSeconds
          );
        }
      } else if (ended && deltaSeconds) {
        task.accumulatedSeconds = Math.max(
          0,
          (Number(task.accumulatedSeconds) || 0) + deltaSeconds
        );
      }
      task.updatedAt = DayLog.schema.nowISO();
    }

    sortWorkLogs();
    save('worklog-edit');
    return true;
  }

  /** 当前计时段的秒数：从 runningSince 到指定时刻。 */
  function runningSeconds(task, atISO) {
    if (!task || !task.runningSince) return 0;
    var start = atMillis(task.runningSince);
    var end = atMillis(atISO || DayLog.schema.nowISO());
    if (!start || !end || end < start) return 0;
    return Math.floor((end - start) / 1000);
  }

  function pauseForSwitch(previous, nextTask, interruptPrompt, now) {
    var seconds = runningSeconds(previous, now);
    if (previous.runningSince) {
      previous.accumulatedSeconds = DayLog.schema.actualSeconds(previous);
    }
    previous.runningSince = null;
    previous.status = 'paused';
    previous.pausedAt = now;
    previous.pauseReasonCode = 'pending';
    previous.pauseReasonLabel = '';
    previous.pauseReasonDetail = '';
    previous.updatedAt = now;

    if (interruptPrompt && nextTask) {
      addWorkLog(
        previous,
        'interrupted',
        '被「' + nextTask.title + '」插队，暂停，等待填写原因',
        {
          at: now,
          seconds: seconds,
          reasonCode: 'pending',
          nextTaskId: nextTask.id,
          nextTaskTitle: nextTask.title
        }
      );
    } else {
      addWorkLog(
        previous,
        'paused',
        nextTask ? '暂停：切换至「' + nextTask.title + '」' : '暂停',
        { at: now, seconds: seconds, stop: true, reasonCode: 'pending' }
      );
    }
  }

  function startTask(id, options) {
    var task = getTask(id);
    if (!task) return false;
    if (DayLog.schema.isRunning(task)) return true;

    var opts = options || {};
    var now = DayLog.schema.nowISO();

    /* 审核步骤不参与计时：任务保持流程中。 */
    var currentIndex = task.workflow
      ? Math.min(
          Math.max(0, Number(task.workflowStep) || 0),
          task.workflow.length - 1
        )
      : -1;
    if (
      task.workflow &&
      Number(task.auditStep) >= 0 &&
      currentIndex === Number(task.auditStep)
    ) {
      var auditRunning = !!task.runningSince;
      var alreadyInprocess = task.status === 'inprocess';
      var auditSeconds = runningSeconds(task, now);
      task.accumulatedSeconds = DayLog.schema.actualSeconds(task);
      task.runningSince = null;
      task.status = 'inprocess';
      task.pausedAt = null;
      task.pauseReasonCode = '';
      task.pauseReasonLabel = '';
      task.pauseReasonDetail = '';
      task.completedAt = null;
      task.updatedAt = now;
      if (auditRunning || !alreadyInprocess) {
        addWorkLog(task, 'status', '进入审核流程，状态：流程中', {
          at: now,
          seconds: auditSeconds,
          stop: true
        });
      }
      save('audit-stage');
      return false;
    }
    /* 同一时间段只允许一个任务进行：所有仍在计时的任务先暂停。 */
    var runningOthers = state.tasks.filter(function (item) {
      return item.id !== id && DayLog.schema.isRunning(item);
    });
    runningOthers.forEach(function (item, index) {
      pauseForSwitch(
        item,
        opts.nextTask || task,
        !!opts.interruptPrompt && index === 0,
        now
      );
    });

    var wasStarted = !!task.startedAt;
    task.status = 'doing';
    task.updatedAt = now;
    task.completedAt = null;
    task.pausedAt = null;
    task.pauseReasonCode = '';
    task.pauseReasonLabel = '';
    task.pauseReasonDetail = '';
    if (!task.startedAt) task.startedAt = now;
    task.runningSince = now;
    addWorkLog(task, wasStarted ? 'resumed' : 'started', wasStarted ? '继续任务' : '开始任务', {
      at: now,
      seconds: 0
    });

    save('start');
    return true;
  }

  function pauseTask(id) {
    var task = getTask(id);
    if (!task) return false;
    if (task.status === 'paused' && !task.runningSince) return true;
    var now = DayLog.schema.nowISO();
    var seconds = runningSeconds(task, now);
    if (task.runningSince) {
      task.accumulatedSeconds = DayLog.schema.actualSeconds(task);
    }
    task.runningSince = null;
    task.status = 'paused';
    task.completedAt = null;
    task.pausedAt = now;
    task.pauseReasonCode = 'pending';
    task.pauseReasonLabel = '';
    task.pauseReasonDetail = '';
    task.updatedAt = now;
    addWorkLog(task, 'paused', '暂停任务', {
      at: now,
      seconds: seconds,
      stop: true,
      reasonCode: 'pending'
    });
    save('pause');
    return true;
  }

  function finishTask(id) {
    var task = getTask(id);
    if (!task) return false;
    if (task.status === 'done') return true;
    var now = DayLog.schema.nowISO();
    var seconds = runningSeconds(task, now);
    task.accumulatedSeconds = DayLog.schema.actualSeconds(task);
    task.runningSince = null;
    task.status = 'done';
    task.workflowStep = Math.max(0, (task.workflow || []).length - 1);
    task.completedAt = now;
    task.pausedAt = null;
    task.pauseReasonCode = '';
    task.pauseReasonLabel = '';
    task.pauseReasonDetail = '';
    task.updatedAt = now;
    addWorkLog(task, 'completed', '完成任务', { at: now, seconds: seconds });
    save('finish');
    return true;
  }

  function setStatus(id, status) {
    if (!DayLog.schema.STATUS[status]) return false;
    if (status === 'doing') return startTask(id);
    if (status === 'paused') return pauseTask(id);
    if (status === 'done') return finishTask(id);

    var task = getTask(id);
    if (!task) return false;
    var now = DayLog.schema.nowISO();
    var seconds = runningSeconds(task, now);
    var wasRunning = !!task.runningSince;
    if (task.runningSince) {
      task.accumulatedSeconds = DayLog.schema.actualSeconds(task);
      task.runningSince = null;
    }
    var before = task.status;
    task.status = status;
    task.completedAt = null;
    task.pausedAt = null;
    task.pauseReasonCode = '';
    task.pauseReasonLabel = '';
    task.pauseReasonDetail = '';
    task.updatedAt = now;
    addWorkLog(
      task,
      'status',
      '状态：' + DayLog.schema.statusMeta(before).label + ' → ' + DayLog.schema.statusMeta(status).label,
      { at: now, seconds: seconds, stop: wasRunning }
    );
    save('status');
    return true;
  }

  function setWorkflowStep(id, step) {
    var task = getTask(id);
    if (!task || !task.workflow || !task.workflow.length) return false;
    var next = Math.min(
      Math.max(0, Math.floor(Number(step) || 0)),
      task.workflow.length - 1
    );
    var before = task.workflowStep;
    if (before === next) return true;
    task.workflowStep = next;
    task.updatedAt = DayLog.schema.nowISO();
    addWorkLog(
      task,
      'progress',
      '进度：' + task.workflow[before] + ' → ' + task.workflow[next],
      { at: task.updatedAt }
    );
    save('progress');
    return true;
  }

  function completeWorkflowStep(taskId, input) {
    var task = getTask(taskId);
    if (!task) return null;
    var data = input || {};
    var now = DayLog.schema.nowISO();
    var workflow = task.workflow || [];
    var last = Math.max(0, workflow.length - 1);
    var currentIndex = Math.min(
      Math.max(0, Number(task.workflowStep) || 0),
      last
    );
    var currentStep = workflow[currentIndex] || '当前步骤';
    var nextStep = currentIndex < last ? workflow[currentIndex + 1] : '';
    var detail = String(data.detail || '').replace(/^\s+|\s+$/g, '');
    var fields = data.fields && typeof data.fields === 'object' ? data.fields : {};
    var fieldDefs = Array.isArray(data.fieldDefs)
      ? DayLog.schema.normalizeFieldDefs(data.fieldDefs)
      : task.fieldDefs || [];
    var items = DayLog.schema.normalizeLogItems(data.items);
    if (!items.length) {
      items = [{
        id: 'legacy',
        name: currentStep + '日志',
        fields: fields,
        fieldDefs: fieldDefs
      }];
    }

    var text = nextStep
      ? '完成「' + currentStep + '」→「' + nextStep + '」'
      : '完成「' + currentStep + '」';
    if (detail) text += ' · ' + detail;

    addWorkLog(task, 'step', text, {
      at: now,
      fields: fields,
      fieldDefs: fieldDefs,
      items: items
    });

    task.updatedAt = now;

    if (nextStep) {
      task.workflowStep = currentIndex + 1;

      /* 下一步是审核步骤：任务变为「流程中」，计时停止。 */
      if (Number(task.auditStep) === currentIndex + 1) {
        var wasRunning = !!task.runningSince;
        var stopSeconds = runningSeconds(task, now);
        task.accumulatedSeconds = DayLog.schema.actualSeconds(task);
        task.runningSince = null;
        task.status = 'inprocess';
        task.pausedAt = null;
        task.pauseReasonCode = '';
        task.pauseReasonLabel = '';
        task.pauseReasonDetail = '';
        task.completedAt = null;
        task.updatedAt = now;
        addWorkLog(task, 'status', '进入审核流程，状态：流程中', {
          at: now,
          seconds: stopSeconds,
          stop: wasRunning
        });
        save('workflow-review');
        return {
          finished: false,
          inprocess: true,
          task: task,
          step: currentStep,
          nextStep: nextStep
        };
      }

      /* 逐步骤审核：审核完成且后面还有步骤时，恢复计时继续。 */
      if (Number(task.auditStep) === currentIndex) {
        task.status = 'doing';
        task.runningSince = now;
        task.pausedAt = null;
        task.completedAt = null;
        addWorkLog(task, 'started', '审核完成，继续任务', { at: now });
      }
      save('workflow-step');
      return {
        finished: false,
        task: task,
        step: currentStep,
        nextStep: nextStep
      };
    }

    var finishSeconds = runningSeconds(task, now);
    task.accumulatedSeconds = DayLog.schema.actualSeconds(task);
    task.runningSince = null;
    task.status = 'done';
    task.workflowStep = last;
    task.completedAt = now;
    task.pausedAt = null;
    task.pauseReasonCode = '';
    task.pauseReasonLabel = '';
    task.pauseReasonDetail = '';
    addWorkLog(task, 'completed', '完成整个工作流', {
      at: now,
      seconds: finishSeconds
    });
    save('workflow-finish');
    return {
      finished: true,
      task: task,
      step: currentStep,
      nextStep: ''
    };
  }

  /** 从任务日志窗口新增一条记录：写入今天整体工作日志。 */
  function addTaskLog(taskId, input) {
    var task = getTask(taskId);
    if (!task) return null;
    var data = input || {};
    var fields = data.fields && typeof data.fields === 'object' ? data.fields : {};
    var fieldDefs = Array.isArray(data.fieldDefs)
      ? DayLog.schema.normalizeFieldDefs(data.fieldDefs)
      : task.fieldDefs || [];
    var items = DayLog.schema.normalizeLogItems(data.items);
    var text = String(data.text || '').replace(/^\s+|\s+$/g, '') || '填写日志';
    var at = data.at || DayLog.schema.nowISO();
    var log = addWorkLog(task, 'entry', text, {
      at: at,
      fields: fields,
      fieldDefs: fieldDefs,
      items: items
    });
    task.updatedAt = log.at;
    save('log-entry');
    return log;
  }

  /**
   * 保存任务窗口里的日志。
   * 任务窗口只是整体工作日志的一个任务视图：这里改动的是工作日志中的同一条记录，
   * 不是任务的副本。属于该任务但已被删除的记录会从工作日志中移除。
   */
  function saveTaskWorkLogs(taskId, logs) {
    var task = getTask(taskId);
    if (!task) return null;
    var normalized = DayLog.schema.normalizeWorkLogs(logs);
    var byId = Object.create(null);
    normalized.forEach(function (log) {
      log.taskId = taskId;
      byId[log.id] = log;
    });

    /*
     * 原地替换该任务的记录，保留它们在整体日志中的位置。
     * 时间相同的「暂停旧任务 / 开始新任务」不能因为编辑日志而被重排。
     */
    var next = [];
    state.worklogs.forEach(function (log) {
      if (log.taskId !== taskId) {
        next.push(log);
        return;
      }
      if (byId[log.id]) {
        next.push(byId[log.id]);
        delete byId[log.id];
      }
    });
    normalized.forEach(function (log) {
      if (byId[log.id]) {
        next.push(log);
        delete byId[log.id];
      }
    });
    state.worklogs = next;
    sortWorkLogs();
    task.logsInitialized = true;
    task.updatedAt = DayLog.schema.nowISO();
    save('worklogs-update');
    return task;
  }

  function recordInterruption(taskId, reason) {
    var task = getTask(taskId);
    if (!task) return false;
    var code = reason && reason.code ? reason.code : 'unspecified';
    var label = reason && reason.label ? reason.label : '未填写';
    var detail = reason && reason.detail ? String(reason.detail) : '';
    var target = null;
    for (var i = state.worklogs.length - 1; i >= 0; i -= 1) {
      var log = state.worklogs[i];
      if (
        log.taskId === taskId &&
        log.type === 'interrupted' &&
        log.reasonCode === 'pending' &&
        (!reason || !reason.nextTaskId || log.nextTaskId === reason.nextTaskId)
      ) {
        target = log;
        break;
      }
    }
    if (!target) {
      target = DayLog.schema.createWorkLog(task, 'interrupted', '', {
        at: DayLog.schema.nowISO(),
        nextTaskId: reason && reason.nextTaskId,
        nextTaskTitle: reason && reason.nextTaskTitle
      });
      state.worklogs.push(target);
    }
    target.reasonCode = code;
    target.reasonLabel = label;
    target.detail = detail;
    target.text =
      '插队原因：' +
      label +
      (detail ? '（' + detail + '）' : '') +
      (target.nextTaskTitle ? ' · 被「' + target.nextTaskTitle + '」插队' : '');
    task.pauseReasonCode = code;
    task.pauseReasonLabel = label;
    task.pauseReasonDetail = detail;
    task.logsInitialized = true;
    task.updatedAt = DayLog.schema.nowISO();
    save('interrupt-reason');
    return true;
  }

  function latestPauseLog(taskId) {
    for (var i = state.worklogs.length - 1; i >= 0; i -= 1) {
      var log = state.worklogs[i];
      if (
        log.taskId === taskId &&
        (log.type === 'paused' || log.type === 'interrupted')
      ) {
        return log;
      }
    }
    return null;
  }

  /** 暂停窗口/恢复流程使用：暂停起点、最近暂停记录、是否还缺原因。 */
  function getPauseInfo(taskId) {
    var task = getTask(taskId);
    if (!task) return null;
    var log = latestPauseLog(taskId);
    var since =
      task.pausedAt ||
      (log && log.at) ||
      task.updatedAt ||
      DayLog.schema.nowISO();
    return {
      task: task,
      log: log,
      since: since,
      pending:
        task.status === 'paused' &&
        (!log ||
          !log.reasonLabel ||
          log.reasonLabel === '未填写' ||
          (log.type === 'paused' && !log.detail))
    };
  }

  function pauseReasonPending(taskId) {
    var info = getPauseInfo(taskId);
    return !!(info && info.pending);
  }

  /** 取消暂停前填写原因：写回最近一条暂停记录。 */
  function recordPauseReason(taskId, reason) {
    var task = getTask(taskId);
    if (!task) return false;
    var code = reason && reason.code ? reason.code : 'unspecified';
    var label = reason && reason.label ? reason.label : '未填写';
    var detail = reason && reason.detail ? String(reason.detail) : '';
    var target = latestPauseLog(taskId);
    if (!target) {
      target = addWorkLog(task, 'paused', '暂停任务', {
        at: task.pausedAt || DayLog.schema.nowISO(),
        seconds: 0,
        stop: true,
        reasonCode: 'pending'
      });
    }
    target.reasonCode = code;
    target.reasonLabel = label;
    target.detail = detail;
    target.text =
      '暂停原因：' + label + (detail ? '（' + detail + '）' : '');
    task.pauseReasonCode = code;
    task.pauseReasonLabel = label;
    task.pauseReasonDetail = detail;
    task.updatedAt = DayLog.schema.nowISO();
    save('pause-reason');
    return true;
  }

  /**
   * 旧版本把日志存在 task.logs；首次升级时全部并入整体工作日志。
   * 使用「任务 + 原日志 id」生成稳定 id，重复执行不会重复写入。
   */
  function migrateTaskLogsToWorkLogs() {
    var changed = false;
    var ids = Object.create(null);
    state.worklogs.forEach(function (log) {
      ids[log.id] = true;
    });

    state.tasks.forEach(function (task) {
      if (!Array.isArray(task.logs) || !task.logs.length) return;
      task.logs.forEach(function (raw, index) {
        if (!raw || !raw.at) return;
        var stableId =
          'w_' +
          String(task.id) +
          '_' +
          String(index) +
          '_' +
          String(raw.id || raw.at + '_' + (raw.type || 'note'));
        if (ids[stableId]) return;
        var log = DayLog.schema.createWorkLog(task, raw.type || 'note', raw.text || '', {
          id: stableId,
          at: raw.at,
          date: raw.date,
          step: raw.step,
          reasonCode: raw.reasonCode,
          reasonLabel: raw.reasonLabel,
          detail: raw.detail,
          nextTaskId: raw.nextTaskId,
          nextTaskTitle: raw.nextTaskTitle,
          seconds: raw.seconds,
          stop: raw.stop,
          fields: raw.fields,
          fieldDefs: raw.fieldDefs,
          items: raw.items
        });
        state.worklogs.push(log);
        ids[log.id] = true;
        changed = true;
      });
      task.logs = [];
      task.logsInitialized = true;
      changed = true;
    });

    if (changed) {
      sortWorkLogs();
      save('log-migrate');
    }
    return changed;
  }

  /**
   * 给没有日志的历史任务补工作段。
   * 旧 CSV 只有开始/完成时间和累计用时；没有这些记录时，工作日志页会看不到历史。
   */
  function backfillWorkLogsFromTasks() {
    var existing = Object.create(null);
    state.worklogs.forEach(function (log) {
      if (log.taskId) existing[log.taskId] = true;
    });

    var changed = false;
    state.tasks.forEach(function (task) {
      if (task.logsInitialized) return;
      if (existing[task.id]) {
        task.logsInitialized = true;
        changed = true;
        return;
      }
      var seconds = Math.max(0, Math.floor(Number(task.accumulatedSeconds) || 0));
      var startedAt = task.startedAt || '';
      var endAt = task.completedAt || '';
      if (!startedAt && task.status === 'doing') {
        startedAt = task.runningSince || '';
      }
      if (!endAt && task.status !== 'doing') {
        if (startedAt) {
          endAt = seconds
            ? new Date(atMillis(startedAt) + seconds * 1000).toISOString()
            : startedAt;
        } else {
          endAt = task.updatedAt || startedAt;
        }
      }
      if (!startedAt && endAt && seconds) {
        startedAt = new Date(atMillis(endAt) - seconds * 1000).toISOString();
      }
      if (!startedAt) {
        task.logsInitialized = true;
        changed = true;
        return;
      }

      /* 导入任务的 createdAt 往往是导入时间，创建日志应落在实际开始那天。 */
      var created = task.createdAt || startedAt;
      if (startedAt && atMillis(created) > atMillis(startedAt)) {
        created = startedAt;
      }
      addWorkLog(
        task,
        'created',
        '任务创建' + (task.tagName ? '（标签：' + task.tagName + '）' : ''),
        { at: created }
      );
      if (startedAt) {
        addWorkLog(task, 'started', '开始任务', { at: startedAt, seconds: 0 });
        if (endAt) {
          var closeType =
            task.status === 'done'
              ? 'completed'
              : task.status === 'inprocess'
                ? 'status'
                : 'paused';
          var closeText =
            task.status === 'done'
              ? '完成任务'
              : task.status === 'inprocess'
                ? '进入审核流程，状态：流程中'
                : '暂停任务';
          addWorkLog(task, closeType, closeText, {
            at: endAt,
            seconds:
              seconds ||
              Math.max(0, Math.floor((atMillis(endAt) - atMillis(startedAt)) / 1000)),
            stop: closeType === 'status'
          });
        }
      }
      existing[task.id] = true;
      changed = true;
    });

    if (changed) {
      sortWorkLogs();
      save('log-backfill');
    }
    return changed;
  }

  /** 兜底：如果历史数据里同时有多个任务在计时，只保留最近开始的一个。 */
  function ensureSingleRunningTask() {
    var running = state.tasks.filter(function (task) {
      return DayLog.schema.isRunning(task);
    });
    if (running.length < 2) return 0;

    running.sort(function (a, b) {
      return atMillis(b.runningSince) - atMillis(a.runningSince);
    });

    var now = DayLog.schema.nowISO();
    running.slice(1).forEach(function (task) {
      var seconds = runningSeconds(task, now);
      task.accumulatedSeconds = DayLog.schema.actualSeconds(task);
      task.runningSince = null;
      task.status = 'paused';
      task.pausedAt = now;
      task.pauseReasonCode = 'system';
      task.pauseReasonLabel = '系统校正';
      task.pauseReasonDetail = '';
      task.updatedAt = now;
      addWorkLog(task, 'paused', '暂停：同一时间只允许一个任务进行', {
        at: now,
        seconds: seconds,
        stop: true,
        reasonCode: 'system',
        reasonLabel: '系统校正'
      });
    });
    save('single-running');
    return running.length - 1;
  }

  function getTags() {
    return state.tags.slice();
  }

  function getTag(id) {
    for (var i = 0; i < state.tags.length; i += 1) {
      if (state.tags[i].id === id) return state.tags[i];
    }
    return null;
  }

  function addTag(input) {
    var tag = DayLog.schema.createTag(input);
    state.tags.push(tag);
    save('tag-add');
    return tag;
  }

  function updateTag(id, patch) {
    var tag = getTag(id);
    if (!tag) return null;
    var data = patch || {};
    var now = DayLog.schema.nowISO();
    var oldName = tag.name;
    if (typeof data.name === 'string') {
      tag.name = data.name.replace(/^\s+|\s+$/g, '') || tag.name;
    }
    if (typeof data.submitLabel === 'string' && data.submitLabel.trim()) {
      var nextSubmit = data.submitLabel.trim();
      if (nextSubmit === '创建' || nextSubmit === DayLog.schema.AUDIT_STEP) {
        nextSubmit = '提交';
      }
      tag.submitLabel = nextSubmit;
    }
    if (typeof data.auditEnabled === 'boolean') {
      tag.auditEnabled = data.auditEnabled;
    }
    if (Array.isArray(data.steps)) {
      DayLog.schema.applyTagSteps(
        tag,
        data.steps,
        data.auditEnabled === true
      );
    }
    if (data.workflow != null) {
      tag.workflow = DayLog.schema.ensureTagWorkflow(
        data.workflow,
        tag.submitLabel,
        tag.auditEnabled !== false
      );
    }
    if (Array.isArray(data.stepLogs)) {
      tag.stepLogs = DayLog.schema.ensureStepLogs(
        DayLog.schema.normalizeStepLogs(data.stepLogs),
        tag.workflow,
        data.fields || tag.fields
      );
    }
    if (Array.isArray(data.fields)) {
      tag.fields = DayLog.schema.normalizeFieldDefs(data.fields);
    }
    tag.updatedAt = now;

    /* 审核步骤是普通步骤上的标记：同步未结束任务的审核步骤索引。 */
    var tagAuditStep = (tag.steps || []).filter(function (step) {
      return step.auditEnabled;
    })[0];
    state.tasks.forEach(function (task) {
      if (task.tagId !== tag.id) return;
      if (
        task.status === 'done' ||
        task.status === 'canceled' ||
        task.status === 'inprocess'
      ) {
        return;
      }
      if (tagAuditStep) {
        var index = (task.workflow || []).indexOf(tagAuditStep.name);
        if (index > -1) task.auditStep = index;
      } else {
        task.auditStep = -1;
      }
    });

    if (tag.name !== oldName) {
      state.tasks.forEach(function (task) {
        if (task.tagId === tag.id) task.tagName = tag.name;
      });
    }
    save('tag-update');
    return tag;
  }

  function deleteTag(id) {
    var before = state.tags.length;
    state.tags = state.tags.filter(function (tag) {
      return tag.id !== id;
    });
    if (state.tags.length === before) return false;
    /* 删除模板不删除任务；任务保留 tagName / fieldDefs 快照。 */
    save('tag-delete');
    return true;
  }

  function moveTag(id, targetId) {
    if (!id || !targetId || id === targetId) return false;
    var from = -1;
    var to = -1;
    for (var i = 0; i < state.tags.length; i += 1) {
      if (state.tags[i].id === id) from = i;
      if (state.tags[i].id === targetId) to = i;
    }
    if (from === -1 || to === -1) return false;
    var item = state.tags.splice(from, 1)[0];
    to = -1;
    for (var j = 0; j < state.tags.length; j += 1) {
      if (state.tags[j].id === targetId) {
        to = j;
        break;
      }
    }
    state.tags.splice(to === -1 ? state.tags.length : to, 0, item);
    save('tags-order');
    return true;
  }

  /**
   * 0.16.0 起所有标签在提交之后固定增加「审核」。
   * 保留已有中间步骤；只补审核端点和审核日志项。
   */
  function normalizeTagWorkflows() {
    if (state.settings.tagWorkflowVersion >= 3) return 0;
    if (!state.tags.length) {
      state.settings.tagWorkflowVersion = 3;
      return 0;
    }

    state.tags = state.tags.map(function (tag) {
      var submitLabel = String(tag.submitLabel || '提交').replace(/^\s+|\s+$/g, '') || '提交';
      if (submitLabel === '创建' || submitLabel === DayLog.schema.AUDIT_STEP) {
        submitLabel = '提交';
      }
      var auditEnabled;
      if (typeof tag.auditEnabled === 'boolean') {
        auditEnabled = tag.auditEnabled;
      } else {
        var legacyWorkflow = DayLog.schema.normalizeWorkflow(tag.workflow);
        auditEnabled =
          legacyWorkflow.length > 0 &&
          legacyWorkflow[legacyWorkflow.length - 1] === DayLog.schema.AUDIT_STEP;
      }
      var workflow = DayLog.schema.ensureTagWorkflow(
        tag.workflow,
        submitLabel,
        auditEnabled
      );
      var stepLogs = DayLog.schema.ensureStepLogs(
        DayLog.schema.normalizeStepLogs(tag.stepLogs),
        workflow,
        tag.fields
      );
      var next = DayLog.schema.createTag({
        id: tag.id,
        name: tag.name,
        createdAt: tag.createdAt,
        workflow: workflow,
        submitLabel: submitLabel,
        auditEnabled: auditEnabled,
        fields: tag.fields,
        stepLogs: stepLogs
      });
      next.updatedAt = tag.updatedAt || next.updatedAt;
      return next;
    });
    state.settings.tagWorkflowVersion = 3;
    save('tag-workflow-audit');
    return state.tags.length;
  }

  /** 加载/导入后按各标签的审核步骤同步任务的审核步骤索引。 */
  function ensureAuditWorkflowForTasks() {
    var changed = 0;
    state.tasks.forEach(function (task) {
      if (
        task.status === 'done' ||
        task.status === 'canceled' ||
        task.status === 'inprocess'
      ) {
        return;
      }
      var tag = task.tagId ? getTag(task.tagId) : null;
      if (!tag || !Array.isArray(tag.steps)) return;
      var auditStep = tag.steps.filter(function (step) {
        return step.auditEnabled;
      })[0];
      var next = -1;
      if (auditStep && Array.isArray(task.workflow)) {
        var index = task.workflow.indexOf(auditStep.name);
        if (index > -1) next = index;
      }
      if (Number(task.auditStep) !== next) {
        task.auditStep = next;
        changed += 1;
      }
    });
    if (changed) save('task-audit-step');
    return changed;
  }

  function countTasksByTag(id) {
    return state.tasks.filter(function (task) {
      return task.tagId === id;
    }).length;
  }

  function normalizeShortcut(raw) {
    var data = raw || {};
    var url = String(data.url || '').replace(/^\s+|\s+$/g, '');
    if (!url) return null;
    var now = DayLog.schema.nowISO();
    return {
      id: String(data.id || 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6)),
      name: String(data.name || '').replace(/^\s+|\s+$/g, '') || url,
      url: url,
      icon: String(data.icon || 'folder').replace(/^\s+|\s+$/g, '') || 'folder',
      openCount: Math.max(0, Math.floor(Number(data.openCount) || 0)),
      createdAt: data.createdAt || now,
      updatedAt: data.updatedAt || now
    };
  }

  function getShortcuts() {
    return state.shortcuts.slice();
  }

  function setShortcuts(list) {
    var old = Object.create(null);
    state.shortcuts.forEach(function (item) {
      old[item.id] = item;
    });
    state.shortcuts = (Array.isArray(list) ? list : [])
      .map(function (raw) {
        var item = normalizeShortcut(raw);
        if (!item) return null;
        if (old[item.id]) item.openCount = old[item.id].openCount;
        return item;
      })
      .filter(Boolean);
    save('shortcuts');
    return state.shortcuts;
  }

  function recordShortcutOpen(id) {
    for (var i = 0; i < state.shortcuts.length; i += 1) {
      if (state.shortcuts[i].id === id) {
        state.shortcuts[i].openCount += 1;
        state.shortcuts[i].updatedAt = DayLog.schema.nowISO();
        save('shortcut-open');
        return true;
      }
    }
    return false;
  }

  function getProducts() {
    return state.products.slice();
  }

  function getProduct(id) {
    for (var i = 0; i < state.products.length; i += 1) {
      if (state.products[i].id === id) return state.products[i];
    }
    return null;
  }

  function findProduct(value) {
    var query = String(value || '').replace(/^\s+|\s+$/g, '').toLowerCase();
    if (!query) return null;
    for (var i = 0; i < state.products.length; i += 1) {
      var product = state.products[i];
      if (
        String(product.drawing || '').toLowerCase() === query ||
        String(product.code || '').toLowerCase() === query
      ) {
        return product;
      }
    }
    return null;
  }

  function addProductLog(product, text) {
    product.logs.push(DayLog.schema.createLog('product', text));
  }

  function addProduct(input) {
    var product = DayLog.schema.createProduct(input);
    if (!product.drawing && !product.code) return null;
    var existing = findProduct(product.drawing) || findProduct(product.code);
    if (existing) {
      return updateProduct(existing.id, input);
    }
    addProductLog(product, '产品建立');
    state.products.push(product);
    save('product-add');
    return product;
  }

  function updateProduct(id, input) {
    var product = getProduct(id);
    if (!product) return null;
    var data = input || {};
    var now = DayLog.schema.nowISO();
    if (data.drawing != null) product.drawing = String(data.drawing).replace(/^\s+|\s+$/g, '');
    if (data.code != null) product.code = String(data.code).replace(/^\s+|\s+$/g, '');
    if (data.name != null) product.name = String(data.name).replace(/^\s+|\s+$/g, '');
    if (data.model != null) product.model = String(data.model).replace(/^\s+|\s+$/g, '');
    if (data.category != null) product.category = String(data.category).replace(/^\s+|\s+$/g, '');
    product.updatedAt = now;
    addProductLog(
      product,
      '更新产品信息' +
        (product.drawing ? ' · ' + product.drawing : product.code ? ' · ' + product.code : '')
    );
    save('product-update');
    return product;
  }

  function ensureProductsFromTasks() {
    var changed = false;
    state.tasks.forEach(function (task) {
      if (!task.drawing && !task.code) return;
      var product = findProduct(task.drawing) || findProduct(task.code);
      if (!product) {
        product = DayLog.schema.createProduct({
          drawing: task.drawing,
          code: task.code,
          createdAt: task.createdAt
        });
        addProductLog(product, '由历史任务自动建立');
        state.products.push(product);
        changed = true;
        return;
      }
      if (!product.drawing && task.drawing) {
        product.drawing = task.drawing;
        changed = true;
      }
      if (!product.code && task.code) {
        product.code = task.code;
        changed = true;
      }
    });
    if (changed) save('products-seed');
  }

  function ensureProductForTask(task, logTask) {
    if (!task || (!task.drawing && !task.code)) return null;
    var product = findProduct(task.drawing) || findProduct(task.code);
    if (!product) {
      product = DayLog.schema.createProduct({
        drawing: task.drawing,
        code: task.code,
        createdAt: task.createdAt
      });
      addProductLog(product, '由任务「' + task.title + '」自动建立');
      state.products.push(product);
      save('product-ensure');
      return product;
    }
    var changed = false;
    if (!product.drawing && task.drawing) {
      product.drawing = task.drawing;
      changed = true;
    }
    if (!product.code && task.code) {
      product.code = task.code;
      changed = true;
    }
    if (logTask) {
      addProductLog(product, '关联任务「' + task.title + '」');
      changed = true;
    }
    if (changed) {
      product.updatedAt = DayLog.schema.nowISO();
      save('product-link');
    }
    return product;
  }

  function splitCategory(value) {
    return String(value == null ? '' : value)
      .split(/[,，、;；]/)
      .map(function (item) {
        return item.replace(/^\s+|\s+$/g, '');
      })
      .filter(function (item) {
        return item && item !== '未分类';
      });
  }

  /**
   * 把现有任务类型整理成标签模板。
   * 首次升级会自动执行；之后可通过标签页按钮补新增类型。
   */
  function seedTagsFromCategories(force) {
    if (state.settings.tagsSeeded && !force) return 0;
    if (!state.tasks.length && !state.settings.categories.length && !force) return 0;

    var weights = Object.create(null);
    var order = [];

    function add(name, weight) {
      var value = String(name || '').replace(/^\s+|\s+$/g, '');
      if (!value || value === '未分类') return;
      if (!weights[value]) {
        weights[value] = 0;
        order.push(value);
      }
      weights[value] += weight;
    }

    DayLog.schema.DEFAULT_CATEGORIES.forEach(function (name) {
      add(name, 0);
    });
    (state.settings.categories || []).forEach(function (name) {
      add(name, 0);
    });
    state.tasks.forEach(function (task) {
      splitCategory(task.category).forEach(function (name) {
        add(name, 1);
      });
    });

    var orderIndex = Object.create(null);
    order.forEach(function (name, index) {
      orderIndex[name] = index;
    });
    var names = order.slice().sort(function (a, b) {
      if (weights[b] !== weights[a]) return weights[b] - weights[a];
      return orderIndex[a] - orderIndex[b];
    });

    var existing = Object.create(null);
    state.tags.forEach(function (tag) {
      existing[tag.name] = true;
    });

    var created = 0;
    names.forEach(function (name) {
      if (existing[name]) return;
      state.tags.push(
        DayLog.schema.createTag({
          name: name,
          fields: DayLog.schema.defaultTagFields()
        })
      );
      existing[name] = true;
      created += 1;
    });

    state.settings.tagsSeeded = true;
    save('tag-seed');
    return created;
  }

  function getCategories() {
    var seen = Object.create(null);
    var list = [];
    (state.settings.categories || [])
      .concat(DayLog.schema.DEFAULT_CATEGORIES)
      .concat(
        state.tasks.map(function (task) {
          return task.category;
        })
      )
      .forEach(function (item) {
        var value = String(item || '').replace(/^\s+|\s+$/g, '');
        if (value && !seen[value]) {
          seen[value] = true;
          list.push(value);
        }
      });
    return list;
  }

  function normalizePauseReasons(list) {
    var result = [];
    var used = Object.create(null);
    (Array.isArray(list) ? list : []).forEach(function (item) {
      var source = item && typeof item === 'object' ? item : { label: item };
      var label = String(source.label || '').replace(/^\s+|\s+$/g, '');
      if (!label) return;
      var code = String(source.code || '').replace(/^\s+|\s+$/g, '');
      if (!code || used[code]) {
        code = 'pr_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
      }
      used[code] = true;
      result.push({ code: code, label: label });
    });
    return result.length ? result : defaultPauseReasons();
  }

  function getPauseReasons() {
    return state.settings.pauseReasons.map(function (item) {
      return { code: item.code, label: item.label };
    });
  }

  function savePauseReasons(list) {
    state.settings.pauseReasons = normalizePauseReasons(list);
    save('pause-reasons');
    return getPauseReasons();
  }

  function normalizeNavOrder(list) {
    var order = [];
    var seen = Object.create(null);
    (Array.isArray(list) ? list : []).forEach(function (name) {
      if (NAV_ROUTES.indexOf(name) === -1 || seen[name]) return;
      seen[name] = true;
      order.push(name);
    });
    NAV_ROUTES.forEach(function (name) {
      if (seen[name]) return;
      seen[name] = true;
      order.push(name);
    });
    return order;
  }

  function normalizeNavHidden(list) {
    var hidden = [];
    (Array.isArray(list) ? list : []).forEach(function (name) {
      if (NAV_ROUTES.indexOf(name) === -1 || hidden.indexOf(name) > -1) return;
      hidden.push(name);
    });
    return hidden;
  }

  function normalizeBindingList(value) {
    var list = Array.isArray(value) ? value : value == null ? [] : [value];
    var result = [];
    list.forEach(function (item) {
      var key = String(item || '').replace(/^\s+|\s+$/g, '');
      if (!key || result.indexOf(key) > -1) return;
      result.push(key);
    });
    return result.slice(0, 3);
  }

  function normalizeKeymap(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    var defaults = defaultKeymap();
    var map = {};
    KEYMAP_ACTIONS.forEach(function (action) {
      var list = normalizeBindingList(source[action]);
      if (!list.length) list = defaults[action].slice();
      map[action] = list;
    });
    /* 0.20 的 newTaskAlt 合并成 newTask 的副快捷键。 */
    if (source.newTaskAlt) {
      normalizeBindingList(source.newTaskAlt).forEach(function (key) {
        if (map.newTask.indexOf(key) === -1 && map.newTask.length < 3) map.newTask.push(key);
      });
    }
    return map;
  }

  function normalizeChartSizes(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    var sizes = {};
    (DayLog.statsComponents || []).forEach(function (item) {
      var size = source[item.id] || {};
      var width = Math.round(Number(size.w) || item.defaultW || 1);
      var height = Number(size.h) || item.defaultH || 1;
      height = Math.round(height * 2) / 2;
      sizes[item.id] = {
        w: Math.max(1, Math.min(3, width)),
        h: Math.max(0.5, Math.min(3, height))
      };
    });
    return sizes;
  }

  function normalizeStatsConfig(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    var chartSizes = normalizeChartSizes(source.chartSizes);
    var chartSizesVersion = Math.max(1, Number(source.chartSizesVersion) || 1);
    if (
      chartSizesVersion < 3 &&
      chartSizes['daily-progress'] &&
      chartSizes['daily-progress'].h === 0.5
    ) {
      chartSizes['daily-progress'].h = 1;
    }
    var range = Math.round(Number(source.durationRange) || 30);
    if ([7, 30, 90].indexOf(range) === -1) range = 30;
    var limit =
      source.durationLimit == null ? 10 : Math.round(Number(source.durationLimit) || 0);
    var pageSize = Math.round(Number(source.taskBarPageSize) || 10);
    if ([5, 10, 20, 50].indexOf(pageSize) === -1) pageSize = 10;
    return {
      volumeDays: Math.max(7, Math.min(30, Math.round(Number(source.volumeDays) || 14))),
      durationRange: range,
      durationLimit: Math.max(0, Math.min(20, limit)),
      weeklyGoalHours: Math.max(1, Math.min(168, Math.round(Number(source.weeklyGoalHours) || 40))),
      monthlyGoalHours: Math.max(1, Math.min(744, Math.round(Number(source.monthlyGoalHours) || 176))),
      taskBarPageSize: pageSize,
      chartSizes: chartSizes,
      chartSizesVersion: 3
    };
  }

  function getStatsConfig() {
    return normalizeStatsConfig(state.settings.statsConfig);
  }

  function saveStatsConfig(patch) {
    state.settings.statsConfig = normalizeStatsConfig(
      Object.assign({}, getStatsConfig(), patch || {})
    );
    save('stats-config');
    return getStatsConfig();
  }

  function defaultStatsComponents() {
    return (DayLog.statsComponents || []).map(function (item) {
      return item.id;
    });
  }

  function normalizeStatsComponents(list) {
    var known = defaultStatsComponents();
    if (!Array.isArray(list)) return known;
    var result = [];
    list.forEach(function (id) {
      if (known.indexOf(id) === -1 || result.indexOf(id) > -1) return;
      result.push(id);
    });
    /* 旧版本的图表 id 已被清理：若一个都不匹配，回退到当前默认组件。 */
    if (!result.length && list.length) return known;
    return result;
  }

  function getStatsComponents() {
    return state.settings.statsComponents.slice();
  }

  function saveStatsComponents(list) {
    state.settings.statsComponents = normalizeStatsComponents(list);
    save('stats-components');
    return getStatsComponents();
  }

  function normalizeVersionTips(list) {
    if (!Array.isArray(list)) return defaultVersionTips();
    var result = [];
    var seen = Object.create(null);
    list.forEach(function (item) {
      var text = String(item == null ? '' : item)
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^\s+|\s+$/g, '')
        .slice(0, 160);
      if (!text || seen[text]) return;
      seen[text] = true;
      result.push(text);
    });
    return result.slice(0, 20);
  }

  function normalizeVersionBadge(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    var interval = Number(source.intervalMs);
    if (!isFinite(interval)) interval = 6000;
    interval = Math.max(3000, Math.min(60000, Math.round(interval)));
    return {
      enabled: source.enabled !== false,
      intervalMs: interval,
      tips: normalizeVersionTips(source.tips)
    };
  }

  function getNavSettings() {
    return {
      order: state.settings.navOrder.slice(),
      hidden: state.settings.navHidden.slice()
    };
  }

  function saveNavSettings(order, hidden) {
    state.settings.navOrder = normalizeNavOrder(order);
    state.settings.navHidden = normalizeNavHidden(hidden);
    save('nav-settings');
    return getNavSettings();
  }

  function getKeymap() {
    var map = {};
    KEYMAP_ACTIONS.forEach(function (action) {
      map[action] = (state.settings.keymap[action] || []).slice();
    });
    return map;
  }

  function setKeyBinding(action, index, keys) {
    if (KEYMAP_ACTIONS.indexOf(action) === -1) return false;
    var slot = Number(index) || 0;
    if (slot < 0 || slot > 2) return false;
    var key = String(keys == null ? '' : keys).replace(/^\s+|\s+$/g, '');
    var list = (state.settings.keymap[action] || []).slice();
    if (!key) {
      if (slot === 0) return false;
      list.splice(slot, 1);
    } else {
      if (list.indexOf(key) > -1) return false;
      list[slot] = key;
      if (slot > 0) list = list.filter(Boolean);
    }
    state.settings.keymap[action] = normalizeBindingList(list);
    save('keymap');
    return true;
  }

  function resetKeymap() {
    state.settings.keymap = defaultKeymap();
    save('keymap-reset');
    return getKeymap();
  }

  function getShiftWheelSwitch() {
    return state.settings.shiftWheelSwitch !== false;
  }

  function setShiftWheelSwitch(value) {
    state.settings.shiftWheelSwitch = !!value;
    save('shift-wheel');
    return state.settings.shiftWheelSwitch;
  }

  function getBackgroundSettings() {
    return normalizeBackground(state.settings.background);
  }

  function saveBackgroundSettings(patch) {
    var current = getBackgroundSettings();
    var source = patch || {};
    state.settings.background = normalizeBackground({
      mode: source.mode == null ? current.mode : source.mode,
      color: source.color == null ? current.color : source.color,
      image: source.image == null ? current.image : source.image
    });
    save('background');
    return getBackgroundSettings();
  }

  function getVersionBadgeSettings() {
    return {
      enabled: state.settings.versionBadge.enabled !== false,
      intervalMs: state.settings.versionBadge.intervalMs,
      tips: state.settings.versionBadge.tips.slice()
    };
  }

  function saveVersionBadgeSettings(patch) {
    var source = patch || {};
    var next = {
      enabled:
        typeof source.enabled === 'boolean'
          ? source.enabled
          : state.settings.versionBadge.enabled !== false,
      intervalMs:
        source.intervalMs == null
          ? state.settings.versionBadge.intervalMs
          : source.intervalMs,
      tips:
        source.tips == null
          ? state.settings.versionBadge.tips
          : source.tips
    };
    state.settings.versionBadge = normalizeVersionBadge(next);
    save('version-badge');
    return getVersionBadgeSettings();
  }

  function getProductCategories() {
    var seen = Object.create(null);
    var list = [];
    (state.settings.productCategories || [])
      .concat(
        state.products.reduce(function (all, product) {
          return all.concat(splitCategory(product.category));
        }, [])
      )
      .forEach(function (item) {
        var value = String(item || '').replace(/^\s+|\s+$/g, '');
        if (value && !seen[value]) {
          seen[value] = true;
          list.push(value);
        }
      });
    return list;
  }

  function saveProductCategories(nextList, renames, removed) {
    var seen = Object.create(null);
    var cleaned = [];
    (Array.isArray(nextList) ? nextList : []).forEach(function (item) {
      var value = String(item || '').replace(/^\s+|\s+$/g, '');
      if (!value || seen[value]) return;
      seen[value] = true;
      cleaned.push(value);
    });

    var renameMap = renames || {};
    var removedMap = removed || {};
    state.products.forEach(function (product) {
      if (!product.category) return;
      var next = splitCategory(product.category).map(function (name) {
        if (renameMap[name]) return renameMap[name];
        if (removedMap[name]) return '';
        return name;
      }).filter(Boolean);
      product.category = next.join('，');
    });

    state.settings.productCategories = cleaned;
    save('product-categories');
    return cleaned;
  }

  function getDailyGoalMinutes() {
    return state.settings.dailyGoalMinutes || 480;
  }

  function exportState() {
    return JSON.parse(JSON.stringify(state));
  }

  DayLog.store = {
    storageKey: STORAGE_KEY,
    load: load,
    save: save,
    flushSave: flushSave,
    getTasks: getTasks,
    getTask: getTask,
    findTaskByNumber: findTaskByNumber,
    getRelatedTasks: getRelatedTasks,
    getTaskGroups: getTaskGroups,
    getDaySession: getDaySession,
    getDayStatus: getDayStatus,
    setDayStatus: setDayStatus,
    getWorkSchedule: getWorkSchedule,
    saveWorkSchedule: saveWorkSchedule,
    startDaySession: startDaySession,
    endDaySession: endDaySession,
    finalizeStaleDaySessions: finalizeStaleDaySessions,
    getDaySessionFlags: getDaySessionFlags,
    saveDaySessionFlags: saveDaySessionFlags,
    getTaskGroup: getTaskGroup,
    setTaskRelations: setTaskRelations,
    ensureTaskGroup: ensureTaskGroup,
    updateTaskGroup: updateTaskGroup,
    getTasksByDate: getTasksByDate,
    getActiveTask: getActiveTask,
    getRunningTask: getRunningTask,
    hasRunning: hasRunning,
    getWorkLogs: getWorkLogs,
    getWorkLog: getWorkLog,
    getWorkLogsByDate: getWorkLogsByDate,
    getTaskWorkLogs: getTaskWorkLogs,
    getWorkLogDates: getWorkLogDates,
    addTask: addTask,
    importTasks: importTasks,
    backfillTaskNumbers: backfillTaskNumbers,
    nextTaskNumber: nextTaskNumber,
    updateTask: updateTask,
    deleteTask: deleteTask,
    startTask: startTask,
    pauseTask: pauseTask,
    finishTask: finishTask,
    setStatus: setStatus,
    setWorkflowStep: setWorkflowStep,
    completeWorkflowStep: completeWorkflowStep,
    addTaskLog: addTaskLog,
    saveTaskWorkLogs: saveTaskWorkLogs,
    saveSegmentTimes: saveSegmentTimes,
    updateWorkLogEntry: updateWorkLogEntry,
    getPauseInfo: getPauseInfo,
    pauseReasonPending: pauseReasonPending,
    recordPauseReason: recordPauseReason,
    migrateTaskLogsToWorkLogs: migrateTaskLogsToWorkLogs,
    backfillWorkLogsFromTasks: backfillWorkLogsFromTasks,
    ensureAuditWorkflowForTasks: ensureAuditWorkflowForTasks,
    ensureSingleRunningTask: ensureSingleRunningTask,
    recordInterruption: recordInterruption,
    getTags: getTags,
    getTag: getTag,
    addTag: addTag,
    updateTag: updateTag,
    deleteTag: deleteTag,
    moveTag: moveTag,
    normalizeTagWorkflows: normalizeTagWorkflows,
    countTasksByTag: countTasksByTag,
    seedTagsFromCategories: seedTagsFromCategories,
    getShortcuts: getShortcuts,
    setShortcuts: setShortcuts,
    recordShortcutOpen: recordShortcutOpen,
    getProducts: getProducts,
    getProduct: getProduct,
    findProduct: findProduct,
    addProduct: addProduct,
    updateProduct: updateProduct,
    ensureProductsFromTasks: ensureProductsFromTasks,
    ensureProductForTask: ensureProductForTask,
    getCategories: getCategories,
    getPauseReasons: getPauseReasons,
    savePauseReasons: savePauseReasons,
    getNavSettings: getNavSettings,
    saveNavSettings: saveNavSettings,
    getKeymap: getKeymap,
    setKeyBinding: setKeyBinding,
    resetKeymap: resetKeymap,
    getStatsComponents: getStatsComponents,
    saveStatsComponents: saveStatsComponents,
    getStatsConfig: getStatsConfig,
    saveStatsConfig: saveStatsConfig,
    getShiftWheelSwitch: getShiftWheelSwitch,
    setShiftWheelSwitch: setShiftWheelSwitch,
    getBackgroundSettings: getBackgroundSettings,
    saveBackgroundSettings: saveBackgroundSettings,
    getVersionBadgeSettings: getVersionBadgeSettings,
    saveVersionBadgeSettings: saveVersionBadgeSettings,
    getProductCategories: getProductCategories,
    saveProductCategories: saveProductCategories,
    getDailyGoalMinutes: getDailyGoalMinutes,
    exportState: exportState
  };
})(window.DayLog = window.DayLog || {});
