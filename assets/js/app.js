/* ==========================================================================
   app.js
   启动顺序：主题 -> 数据 -> 路由 -> 全局交互 -> 每秒计时。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  function updateNav(route) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-route]'), function (button) {
      var active = button.getAttribute('data-route') === route.name;
      if (active) {
        button.setAttribute('aria-current', 'page');
      } else {
        button.removeAttribute('aria-current');
      }
    });
  }

  function syncShortcutHints() {
    var binding = (DayLog.store.getKeymap().newTask || ['Alt+`'])[0] || 'Alt+`';
    var add = document.querySelector('.rail__add');
    if (!add) return;
    add.setAttribute('aria-keyshortcuts', binding);
    add.setAttribute('aria-label', '添加任务（' + binding + '）');
    add.setAttribute('title', '添加任务（' + binding + '）');
  }

  function bindGlobalClicks() {
    document.addEventListener('click', function (event) {
      var devlog = event.target.closest('[data-open-devlog]');
      if (devlog) {
        event.preventDefault();
        DayLog.router.go('devlog');
        return;
      }

      var settings = event.target.closest('[data-open-settings]');
      if (settings) {
        event.preventDefault();
        DayLog.settingsWindow.open();
        return;
      }

      var nav = event.target.closest('[data-route]');
      if (nav) {
        event.preventDefault();
        DayLog.router.go(nav.getAttribute('data-route'));
        return;
      }

      var add = event.target.closest('[data-add-task]');
      if (add) {
        event.preventDefault();
        DayLog.taskForm.openNew();
      }
    });
  }

  function bindShortcuts() {
    document.addEventListener('keydown', function (event) {
      if (DayLog.keymap.isRecording()) return;
      if (event.repeat) return;

      if (DayLog.modal.isOpen()) {
        if (
          !event.defaultPrevented &&
          DayLog.keymap.matches('confirmModal', event)
        ) {
          var panels = document.querySelectorAll('#modal-root .scrim .panel');
          var panel = panels[panels.length - 1];
          if (!panel) return;
          var form = panel.querySelector('form');
          if (form) {
            event.preventDefault();
            form.requestSubmit();
            return;
          }
          var confirmButton = panel.querySelector('[data-confirm]');
          if (confirmButton) {
            event.preventDefault();
            confirmButton.click();
          }
        }
        return;
      }

      if (DayLog.keymap.isTypingTarget(document.activeElement)) return;

      if (DayLog.keymap.matches('pauseResume', event)) {
        event.preventDefault();
        var active = DayLog.store.getActiveTask();
        if (!active) return;
        if (active.runningSince) {
          DayLog.dayStatusBar.armPause();
        } else if (active.status === 'paused') {
          DayLog.taskActions.resume(active);
        }
        return;
      }

      if (DayLog.keymap.matches('completeStep', event)) {
        event.preventDefault();
        var current = DayLog.store.getActiveTask();
        if (current) DayLog.stepComplete.open(current);
        return;
      }

      if (DayLog.keymap.matches('newTask', event)) {
        event.preventDefault();
        DayLog.taskForm.openNew();
      }
    });
  }

  var wheelDelta = 0;
  var wheelAt = 0;

  function isWheelContent(target) {
    if (!target || !target.closest) target = document.body;
    return !!target.closest(
      '.card, .panel, .view__head, .toast-layer, button, input, select, textarea, a, [data-no-tab-switch]'
    );
  }

  /** 只允许在窗口左右两侧切换；中部卡片缝隙不再触发。 */
  function inSideWheelZone(event) {
    var width = window.innerWidth;
    var band = Math.min(300, Math.max(120, width * 0.2));
    return event.clientX <= band || event.clientX >= width - band;
  }

  function isWheelTypingTarget(target) {
    if (!target || !target.closest) return false;
    return !!target.closest('input, textarea, select, [contenteditable="true"]');
  }

  function bindWheelNavigation() {
    window.addEventListener(
      'wheel',
      function (event) {
        if (event.ctrlKey) return;
        if (document.body.classList.contains('is-tag-dragging')) return;
        if (DayLog.modal.isOpen()) return;

        var shiftMode =
          event.shiftKey && DayLog.store.getShiftWheelSwitch() === true;
        if (!shiftMode && !inSideWheelZone(event)) {
          wheelDelta = 0;
          return;
        }
        if (isWheelContent(event.target)) {
          if (!shiftMode || isWheelTypingTarget(event.target)) {
            wheelDelta = 0;
            return;
          }
        }

        /* 鼠标在左右侧空白处，或按住 Shift 时：不滚动页面，改为切换侧边栏 tab。 */
        event.preventDefault();
        var route = DayLog.router.current();
        var tabs = DayLog.nav.routes();
        if (!route || tabs.indexOf(route.name) === -1) return;

        var delta =
          event.deltaY *
          (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
        var now = Date.now();
        if (now - wheelAt < 450) return;
        wheelDelta += delta;
        if (Math.abs(wheelDelta) < 60) return;

        var index = tabs.indexOf(route.name);
        var nextIndex = (index + (wheelDelta > 0 ? 1 : -1) + tabs.length) % tabs.length;
        wheelDelta = 0;
        wheelAt = now;
        DayLog.router.go(tabs[nextIndex]);
        DayLog.syncLine.pulse();
      },
      { passive: false }
    );
  }

  function init() {
    DayLog.theme.init();
    DayLog.icons.render(document);

    window.addEventListener('error', function (event) {
      if (window.console && console.error) console.error('[DayLog]', event.error || event.message);
      DayLog.toast.show('界面出现异常，已跳过本次操作', 'bad');
    });
    window.addEventListener('unhandledrejection', function (event) {
      if (window.console && console.error) console.error('[DayLog]', event.reason);
      DayLog.toast.show('界面出现异常，已跳过本次操作', 'bad');
    });

    var refreshFrame = 0;
    var pendingViewRefresh = false;

    function scheduleViewRefresh() {
      if (DayLog.modal.isOpen()) {
        pendingViewRefresh = true;
        return;
      }
      if (refreshFrame) return;
      refreshFrame = window.requestAnimationFrame(function () {
        refreshFrame = 0;
        if (DayLog.modal.isOpen()) {
          pendingViewRefresh = true;
          return;
        }
        try {
          DayLog.router.refresh();
        } catch (error) {
          if (window.console && console.error) console.error('[DayLog] refresh failed:', error);
          DayLog.toast.show('页面刷新失败，请切换一次标签页', 'bad');
        }
        DayLog.syncLine.pulse();
      });
    }

    DayLog.bus.on('store:error', function (payload) {
      DayLog.toast.show(payload.message || '数据保存失败。', 'bad');
    });

    DayLog.store.load();
    DayLog.theme.applyBackground(DayLog.store.getBackgroundSettings());
    DayLog.store.migrateTaskLogsToWorkLogs();
    DayLog.store.backfillWorkLogsFromTasks();
    DayLog.store.ensureSingleRunningTask();
    DayLog.store.normalizeTagWorkflows();
    DayLog.store.ensureAuditWorkflowForTasks();
    DayLog.store.backfillTaskNumbers();
    DayLog.store.ensureProductsFromTasks();
    var seededTags = DayLog.store.seedTagsFromCategories(false);
    DayLog.nav.apply();
    syncShortcutHints();
    if (DayLog.dayStatusBar) DayLog.dayStatusBar.init();
    if (DayLog.daySession) DayLog.daySession.init();
    if (DayLog.versionBadge) DayLog.versionBadge.init();

    DayLog.router.start({
      today: DayLog.views.today,
      products: DayLog.views.products,
      tags: DayLog.views.tags,
      calendar: DayLog.views.calendar,
      logs: DayLog.views.logs,
      stats: DayLog.views.stats,
      records: DayLog.views.records,
      devlog: DayLog.views.devlog
    });
    updateNav(DayLog.router.current() || { name: 'today' });

    DayLog.bus.on('store:change', function () {
      DayLog.nav.apply();
      syncShortcutHints();
      if (DayLog.versionBadge) DayLog.versionBadge.refresh();
      if (DayLog.daySession) DayLog.daySession.refresh();
      /* 弹窗内的写入先留在内存，关闭后再刷新原页面，避免弹窗下方整页重建。 */
      scheduleViewRefresh();
    });
    DayLog.bus.on('modal:closed', function () {
      if (!pendingViewRefresh) return;
      pendingViewRefresh = false;
      scheduleViewRefresh();
    });
    DayLog.bus.on('route:change', function (route) {
      updateNav(route);
      DayLog.syncLine.pulse();
    });

    bindGlobalClicks();
    bindShortcuts();
    bindWheelNavigation();

    if (seededTags) {
      DayLog.toast.show('已从现有任务类型整理出 ' + seededTags + ' 个标签');
    }

    window.setInterval(function () {
      if (DayLog.store.hasRunning()) {
        DayLog.bus.emit('tick', Date.now());
      }
    }, 1000);

    window.requestAnimationFrame(function () {
      document.documentElement.classList.add('is-ready');
    });

    DayLog.bus.emit('app:ready', {});
  }

  DayLog.ready(init);
})(window.DayLog = window.DayLog || {});
