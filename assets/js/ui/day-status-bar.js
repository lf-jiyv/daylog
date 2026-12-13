/* ==========================================================================
   ui/day-status-bar.js
   右侧工作状态栏：编制 / 开会 / 现场 / 空闲 / 休息。
   左键单击只选中并高亮，按住 3 秒才切换；暂停时单击当前状态可重新呼出计时框。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var STATUSES = [
    { id: 'compile', label: '编制' },
    { id: 'meeting', label: '开会' },
    { id: 'site', label: '现场' },
    { id: 'idle', label: '空闲' },
    { id: 'rest', label: '休息' }
  ];
  var LONG_PRESS_MS = 3000;
  var root = null;
  var selectedId = '';
  var pressId = '';
  var pressTimer = null;
  var boundaryTimer = null;
  var suppressClick = false;
  var locked = false;

  function byId(id) {
    return STATUSES.filter(function (item) {
      return item.id === id;
    })[0] || STATUSES[0];
  }
  function paused() {
    var active = DayLog.store.getActiveTask();
    return !!(active && active.status === 'paused');
  }
  function running() {
    var active = DayLog.store.getActiveTask();
    return !!(active && active.runningSince);
  }
  function activeTask() {
    return DayLog.store.getActiveTask();
  }
  function selectableTasks() {
    return DayLog.store.getTasks().filter(function (task) {
      return ['todo', 'paused'].indexOf(task.status) > -1;
    });
  }
  function hasSelectableTask() {
    return selectableTasks().length > 0;
  }
  function compileAvailable() {
    return running() || hasSelectableTask();
  }
  function schedule() {
    return DayLog.store.getWorkSchedule();
  }
  function minutes(text) {
    var parts = String(text || '').split(':');
    return Number(parts[0]) * 60 + Number(parts[1] || 0);
  }
  function workPeriods() {
    var sc = schedule();
    return sc.periods && sc.periods.length
      ? sc.periods
      : [{ start: sc.workStart, end: sc.workEnd }];
  }
  function restActive() {
    var now = new Date();
    var current = now.getHours() * 60 + now.getMinutes();
    return !workPeriods().some(function (period) {
      return minutes(period.start) <= current && current < minutes(period.end);
    });
  }
  function restKey() {
    var current = new Date();
    var currentMinutes = current.getHours() * 60 + current.getMinutes();
    var lastEnd = '';
    workPeriods().forEach(function (period) {
      if (minutes(period.end) <= currentMinutes) lastEnd = period.end;
    });
    return DayLog.format.dateKey(current) + '@' + (lastEnd || 'night');
  }
  function boundaryKeyNow() {
    var now = new Date();
    return (
      DayLog.format.dateKey(now) +
      '@' +
      String(now.getHours()).padStart(2, '0') +
      ':' +
      String(now.getMinutes()).padStart(2, '0')
    );
  }
  function nextBoundary() {
    var now = new Date();
    var best = null;
    workPeriods().forEach(function (period) {
      [period.start, period.end].forEach(function (time) {
        var parts = String(time).split(':');
        var next = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          Number(parts[0]),
          Number(parts[1] || 0),
          0,
          0
        );
        if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1);
        if (!best || next.getTime() < best.getTime()) best = next;
      });
    });
    return best;
  }
  function suppressRest() {
    DayLog.store.setDayStatus('compile', {
      manual: true,
      log: true,
      restSuppressedFor: restKey()
    });
  }
  function allowed(status) {
    if (status === 'rest') return false;
    if (status === 'compile') return compileAvailable();
    return paused() || running();
  }
  function currentStatus() {
    var status = DayLog.store.getDayStatus().status;
    if (status === 'rest') return 'rest';
    if (status === 'compile' && !running()) {
      return hasSelectableTask() ? 'compile' : 'idle';
    }
    if (allowed(status)) return status;
    return 'idle';
  }
  function clearPress() {
    if (pressTimer) window.clearTimeout(pressTimer);
    pressTimer = null;
    pressId = '';
  }
  function paint() {
    if (!root) return;
    if (selectedId && !allowed(selectedId)) selectedId = '';
    var active = currentStatus();
    Array.prototype.forEach.call(root.querySelectorAll('[data-day-status]'), function (button) {
      var id = button.getAttribute('data-day-status');
      var activeItem = id === active;
      var enabled = allowed(id) || activeItem;
      button.classList.toggle('is-active', activeItem);
      button.classList.toggle('is-selected', id === selectedId);
      button.classList.toggle('is-pressing', id === pressId);
      button.classList.toggle('is-disabled', !enabled);
      button.classList.toggle('is-locked', locked && activeItem);
      button.disabled = !enabled;
      var title = byId(id).label;
      if (id === selectedId && !activeItem) title += ' · 长按 3 秒切换';
      if (activeItem) title += ' · 当前状态';
      button.title = title;
    });
  }
  function render() {
    if (!root) return;
    root.innerHTML =
      '<div class="day-status__list">' +
      STATUSES.map(function (item) {
        return (
          '<button type="button" class="day-status__item" data-day-status="' +
          item.id +
          '" title="' +
          item.label +
          '"><span class="day-status__label">' +
          item.label +
          '</span></button>'
        );
      }).join('') +
      '</div>';
    paint();
  }
  function reopenPause() {
    if (!paused() || DayLog.modal.isOpen()) return false;
    var task = activeTask();
    if (!task) return false;
    DayLog.pauseWindow.open(task);
    return true;
  }
  function selectStatus(status) {
    if (!allowed(status)) {
      if (status === 'rest') {
        DayLog.toast.show('休息由作息时间自动切换，不能手动选择', 'bad');
      } else if (status === 'compile' && !compileAvailable()) {
        DayLog.toast.show('没有可用未完成任务，无法切换到编制', 'bad');
      }
      return false;
    }
    selectedId = status;
    paint();
    return true;
  }
  function chooseCompileTask() {
    if (!hasSelectableTask()) {
      DayLog.store.setDayStatus('idle', {
        manual: false,
        log: true,
        restSuppressedFor: ''
      });
      locked = false;
      render();
      return;
    }
    DayLog.taskPicker.open(function (task) {
      locked = false;
      render();
      if (task.status === 'paused') {
        DayLog.taskActions.resume(task, { setCompile: true });
      } else {
        DayLog.taskActions.start(task, { setCompile: true });
      }
    });
  }
  function commitStatus(status) {
    if (!allowed(status)) return;
    selectedId = '';
    clearPress();
    pressId = '';
    var task = activeTask();
    var next = byId(status);

    if (status === 'compile') {
      if (running()) {
        DayLog.store.setDayStatus('compile', { manual: true, log: true });
        locked = false;
        render();
      } else {
        chooseCompileTask();
      }
      return;
    }

    if (task && task.runningSince) {
      DayLog.store.pauseTask(task.id);
      DayLog.store.setDayStatus(next.id, {
        manual: true,
        log: true,
        restSuppressedFor: ''
      });
      locked = false;
      render();
      DayLog.pauseWindow.open(DayLog.store.getTask(task.id));
      return;
    }

    if (task && task.status === 'paused') {
      DayLog.store.setDayStatus(next.id, {
        manual: true,
        log: true,
        restSuppressedFor: ''
      });
      locked = false;
      render();
    }
  }
  function openPauseStatusPicker() {
    var html =
      '<div class="pause-status-picker">' +
      '<p class="pause-status-picker__hint">先选择这次暂停的工作状态。</p>' +
      '<div class="pause-status-picker__list">' +
      ['meeting', 'site', 'idle']
        .map(function (id) {
          var item = byId(id);
          return (
            '<button type="button" class="button button--quiet" data-pause-work-status="' +
            id +
            '">' +
            item.label +
            '</button>'
          );
        })
        .join('') +
      '</div>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '</div>' +
      '</div>';
    DayLog.modal.open({
      label: '选择暂停状态',
      className: 'panel--pause-status',
      html: html,
      onMount: function (panel, close) {
        panel.addEventListener('click', function (event) {
          var button = event.target.closest('[data-pause-work-status]');
          if (!button) return;
          var status = button.getAttribute('data-pause-work-status');
          close();
          commitStatus(status);
        });
      }
    });
  }
  function armPause() {
    if (paused()) {
      reopenPause();
      return;
    }
    if (running()) {
      openPauseStatusPicker();
      return;
    }
    DayLog.toast.show('当前没有正在计时的任务', 'bad');
  }
  function allowedCycle() {
    if (paused() || running()) return ['compile', 'meeting', 'site', 'idle'];
    return ['compile'];
  }
  function stepStatus(direction) {
    var list = allowedCycle();
    if (list.length < 2) return;
    var base = selectedId || currentStatus();
    var index = list.indexOf(base);
    if (index === -1) index = 0;
    selectedId = list[(index + direction + list.length) % list.length];
    paint();
    commitStatus(selectedId);
  }
  function autoPauseForRest(boundaryKey) {
    var task = DayLog.store.getRunningTask();
    if (!task) return;
    DayLog.store.pauseTask(task.id);
    DayLog.store.recordPauseReason(task.id, {
      code: 'rest',
      label: '休息',
      detail: ''
    });
    DayLog.store.setDayStatus('rest', {
      manual: false,
      log: true,
      restSuppressedFor: '',
      restHandledFor: boundaryKey || boundaryKeyNow()
    });
    selectedId = '';
    locked = false;
    render();
    DayLog.pauseWindow.open(DayLog.store.getTask(task.id));
  }
  function restAtBoundary() {
    var current = DayLog.store.getDayStatus();
    var boundaryKey = boundaryKeyNow();
    if (current.restHandledFor === boundaryKey) return false;
    if (current.status === 'rest') {
      DayLog.store.setDayStatus('rest', {
        manual: false,
        log: false,
        restHandledFor: boundaryKey
      });
      return false;
    }
    if (DayLog.store.getRunningTask()) {
      autoPauseForRest(boundaryKey);
      return true;
    }
    selectedId = '';
    locked = false;
    DayLog.store.setDayStatus('rest', {
      manual: false,
      log: true,
      restSuppressedFor: '',
      restHandledFor: boundaryKey
    });
    render();
    return true;
  }
  function isPeriodEndNow() {
    var now = new Date();
    var current = now.getHours() * 60 + now.getMinutes();
    return workPeriods().some(function (period) {
      return minutes(period.end) === current;
    });
  }
  function restAlreadyHandledThisMinute() {
    var now = new Date();
    var today = DayLog.format.dateKey(now);
    return DayLog.store.getWorkLogs().some(function (log) {
      if (log.type !== 'workStatus' || log.date !== today) return false;
      if (!/→\s*休息/.test(log.text || '')) return false;
      var at = new Date(log.at);
      return (
        at.getFullYear() === now.getFullYear() &&
        at.getMonth() === now.getMonth() &&
        at.getDate() === now.getDate() &&
        at.getHours() === now.getHours() &&
        at.getMinutes() === now.getMinutes()
      );
    });
  }
  function maybeRestAtBoundary() {
    if (isPeriodEndNow() && !restAlreadyHandledThisMinute()) restAtBoundary();
  }
  function refreshAuto() {
    var current = DayLog.store.getDayStatus();
    var task = activeTask();

    /* 暂停取消界面打开期间，保留当前工作状态，完成/关闭后再自动校正。 */
    if (document.querySelector('.pause-window')) {
      render();
      return;
    }

    /* 休息只在下班点正点触发一次；不会因为当前时间在休息段而反复切回休息。 */
    if (current.status === 'rest') {
      locked = false;
      render();
      return;
    }

    if (!hasSelectableTask()) {
      if (current.status !== 'idle') {
        DayLog.store.setDayStatus('idle', {
          manual: false,
          log: true,
          restSuppressedFor: ''
        });
      }
      selectedId = '';
      locked = false;
      render();
      return;
    }

    if (current.status === 'compile' && !running()) {
      if (hasSelectableTask()) {
        if (!document.querySelector('.task-picker') && !DayLog.modal.isOpen()) {
          locked = false;
          render();
          chooseCompileTask();
        }
        return;
      }
      selectedId = '';
      DayLog.store.setDayStatus('idle', {
        manual: false,
        log: true,
        restSuppressedFor: ''
      });
      locked = false;
      render();
      return;
    }

    if (task && task.status === 'paused') {
      locked = false;
      render();
      return;
    }

    if (!running() && ['meeting', 'site', 'idle'].indexOf(current.status) > -1) {
      selectedId = '';
      DayLog.store.setDayStatus('idle', {
        manual: false,
        log: true,
        restSuppressedFor: ''
      });
      locked = false;
      render();
      return;
    }

    locked = false;
    paint();
  }
  function bindKeys() {
    document.addEventListener('keydown', function (event) {
      if (!event.ctrlKey || !event.shiftKey) return;
      if (DayLog.modal.isOpen() && !paused()) return;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      if (DayLog.keymap.isTypingTarget(event.target)) return;
      event.preventDefault();
      stepStatus(event.key === 'ArrowUp' ? -1 : 1);
    });
  }
  function scheduleBoundary() {
    if (boundaryTimer) window.clearTimeout(boundaryTimer);
    boundaryTimer = null;
    var next = nextBoundary();
    if (!next) return;
    var boundaryMinutes = next.getHours() * 60 + next.getMinutes();
    var isRestBoundary = workPeriods().some(function (period) {
      return minutes(period.end) === boundaryMinutes;
    });
    var ms = next.getTime() - Date.now() + 250;
    if (ms <= 0 || ms > 86400000) return;
    boundaryTimer = window.setTimeout(function () {
      boundaryTimer = null;
      if (isRestBoundary) restAtBoundary();
      refreshAuto();
      scheduleBoundary();
    }, ms);
  }
  function init() {
    root = document.createElement('aside');
    root.className = 'day-status';
    root.setAttribute('aria-label', '工作状态');
    document.body.appendChild(root);
    bindKeys();

    root.addEventListener('pointerdown', function (event) {
      var button = event.target.closest('[data-day-status]');
      if (!button || event.button !== 0) return;
      var status = button.getAttribute('data-day-status');
      if (!allowed(status)) {
        if (status === 'rest') {
          DayLog.toast.show('休息由作息时间自动切换，不能手动选择', 'bad');
        }
        return;
      }
      suppressClick = false;
      selectedId = status;
      clearPress();
      pressId = status;
      paint();
      pressTimer = window.setTimeout(function () {
        pressTimer = null;
        suppressClick = true;
        window.setTimeout(function () {
          suppressClick = false;
        }, 150);
        commitStatus(status);
      }, LONG_PRESS_MS);
    });

    function endPress() {
      if (pressTimer) {
        window.clearTimeout(pressTimer);
        pressTimer = null;
      }
      pressId = '';
      paint();
    }
    document.addEventListener('pointerup', endPress);
    document.addEventListener('pointercancel', endPress);
    root.addEventListener('pointerleave', function (event) {
      if (!pressTimer) return;
      if (event.target && event.target.closest && event.target.closest('[data-day-status]')) {
        endPress();
      }
    });

    root.addEventListener('click', function (event) {
      var button = event.target.closest('[data-day-status]');
      if (!button) return;
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      var status = button.getAttribute('data-day-status');
      if (!selectStatus(status)) return;
      if (paused() && status === currentStatus()) reopenPause();
    });

    render();
    maybeRestAtBoundary();
    refreshAuto();
    scheduleBoundary();
    window.setInterval(refreshAuto, 30000);
    DayLog.bus.on('store:change', function () {
      refreshAuto();
      scheduleBoundary();
    });
  }

  function unlock() {
    locked = false;
    paint();
  }

  DayLog.dayStatusBar = {
    init: init,
    armPause: armPause,
    refresh: refreshAuto,
    unlock: unlock,
    restKey: restKey,
    restActive: restActive,
    restAtBoundary: restAtBoundary
  };
})(window.DayLog = window.DayLog || {});
