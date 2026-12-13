/* ==========================================================================
   ui/task-actions.js
   任务启停统一入口：
   - 只有编制工作状态可以开始/暂停任务；
   - 插队时先完成插队窗口，再暂停旧任务、开始新任务。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  function workStatus() {
    return DayLog.store.getDayStatus().status;
  }

  function enterCompile() {
    var compilePatch = { manual: true, log: true };
    if (
      DayLog.dayStatusBar &&
      DayLog.dayStatusBar.restActive() &&
      DayLog.dayStatusBar.restKey
    ) {
      compilePatch.restSuppressedFor = DayLog.dayStatusBar.restKey();
    }
    DayLog.store.setDayStatus('compile', compilePatch);
  }

  function start(task, options) {
    if (!task || !DayLog.store.getTask(task.id)) return false;
    var opts = options || {};
    if (opts.setCompile) enterCompile();
    if (workStatus() !== 'compile') {
      DayLog.toast.show('请先从右侧切换到编制并指定任务', 'bad');
      return false;
    }

    var previous = DayLog.store.getRunningTask();
    if (previous && previous.id !== task.id) {
      DayLog.interrupt.open(previous.id, task.id, {
        onDone: function (reason) {
          var switched = DayLog.store.startTask(task.id, {
            interruptPrompt: true,
            nextTask: task
          });
          if (!switched) {
            DayLog.toast.show('该任务在审核流程中，请直接完成审核', 'bad');
            return;
          }
          DayLog.store.recordInterruption(previous.id, reason);
          if (DayLog.dayStatusBar) DayLog.dayStatusBar.unlock();
          DayLog.toast.show('已切换当前任务');
        }
      });
      return false;
    }

    var started = DayLog.store.startTask(task.id);
    if (!started) {
      DayLog.toast.show('该任务在审核流程中，请直接完成审核', 'bad');
      return false;
    }
    if (DayLog.dayStatusBar) DayLog.dayStatusBar.unlock();
    if (!opts.silent) DayLog.toast.show('开始计时');
    return true;
  }

  function resume(task, options) {
    if (!task) return false;
    var opts = options || {};
    if (task.status !== 'paused') {
      return start(task, opts);
    }
    if (opts.setCompile) enterCompile();
    if (workStatus() !== 'compile') {
      DayLog.toast.show('请先从右侧切换到编制并指定任务', 'bad');
      return false;
    }

    var info = DayLog.store.getPauseInfo(task.id);
    if (info && !info.pending) {
      return start(task, opts);
    }

    if (DayLog.pauseWindow) {
      DayLog.pauseWindow.open(task);
      return false;
    }

    DayLog.pauseReason.open(task, function (reason) {
      DayLog.store.recordPauseReason(task.id, reason);
      start(DayLog.store.getTask(task.id), opts);
    });
    return false;
  }

  DayLog.taskActions = {
    start: start,
    resume: resume
  };
})(window.DayLog = window.DayLog || {});
