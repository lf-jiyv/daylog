/* ==========================================================================
   ui/day-session.js
   每天上线/下线打卡：强提醒、日界日志、异常重启防重复触发。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var dock = null;
  var timer = null;
  var lastPromptDate = '';
  var REMIND_HOUR = 18;

  function today() {
    return DayLog.format.dateKey(new Date());
  }

  function time(iso) {
    return iso ? DayLog.format.timeLabel(iso) : '';
  }

  function session() {
    return DayLog.store.getDaySession(today());
  }

  function paint() {
    if (!dock) return;
    var current = session();
    var online = !!(current && current.status === 'online');
    dock.hidden = false;
    dock.classList.toggle('is-online', online);
    dock.classList.toggle('is-offline', !!(current && current.status !== 'online'));
    dock.innerHTML =
      '<span class="day-session__dot"></span>' +
      '<span class="day-session__text">' +
      (online
        ? '今日已上线 ' + e(time(current.onlineAt))
        : current && current.status === 'abnormal'
          ? '今日异常结束 ' + e(time(current.offlineAt))
          : current && current.status === 'offline'
            ? '今日已下线 ' + e(time(current.offlineAt))
            : '今天还未上线') +
      '</span>' +
      '<button type="button" class="day-session__action" data-day-session-action>' +
      (online ? '下线' : '上线打卡') +
      '</button>';
  }

  function openOnlinePrompt() {
    DayLog.modal.open({
      label: '上线打卡',
      className: 'panel--day-session',
      closeOnScrim: false,
      html:
        '<div class="day-session-prompt">' +
        '<p class="day-session-prompt__eyebrow">' + e(today()) + '</p>' +
        '<h2>开始今天的工作</h2>' +
        '<p>上线会写入今天的整体工作日志，作为当天日志的起点。</p>' +
        '<div class="form-actions">' +
        '<button type="button" class="button button--quiet" data-modal-close>稍后</button>' +
        '<button type="button" class="button" data-day-online>上线打卡</button>' +
        '</div></div>',
      onMount: function (panel, close) {
        panel.querySelector('[data-day-online]').addEventListener('click', function () {
          DayLog.store.startDaySession();
          DayLog.store.saveDaySessionFlags({ promptedDate: today() });
          close();
          paint();
          DayLog.toast.show('已上线，开始今天的日志');
        });
      }
    });
  }

  function openOfflinePrompt() {
    DayLog.modal.open({
      label: '下线提醒',
      className: 'panel--day-session',
      closeOnScrim: false,
      html:
        '<div class="day-session-prompt day-session-prompt--warn">' +
        '<p class="day-session-prompt__eyebrow">每日收尾</p>' +
        '<h2>该下线了</h2>' +
        '<p>今天的任务记录还在继续。下线会写入当天日志的终点，避免忘记收尾。</p>' +
        '<div class="form-actions">' +
        '<button type="button" class="button button--quiet" data-modal-close>稍后</button>' +
        '<button type="button" class="button" data-day-offline>下线打卡</button>' +
        '</div></div>',
      onMount: function (panel, close) {
        panel.querySelector('[data-day-offline]').addEventListener('click', function () {
          DayLog.store.endDaySession('offline', '');
          close();
          paint();
          DayLog.toast.show('已下线，今天的日志已收尾');
        });
      }
    });
  }

  function maybeRemind() {
    var current = session();
    if (!current || current.status !== 'online') return;
    var now = new Date();
    if (now.getHours() < REMIND_HOUR) return;
    var flags = DayLog.store.getDaySessionFlags();
    if (flags.offlineRemindedDate === today()) return;
    DayLog.store.saveDaySessionFlags({ offlineRemindedDate: today() });
    openOfflinePrompt();
  }

  function start() {
    var current = session();
    if (current && current.status === 'online') {
      paint();
      maybeRemind();
      return;
    }
    DayLog.store.startDaySession();
    paint();
    DayLog.toast.show('已上线，开始今天的日志');
  }

  function bind() {
    document.addEventListener('click', function (event) {
      var action = event.target.closest('[data-day-session-action]');
      if (!action) return;
      var current = session();
      if (current && current.status === 'online') {
        DayLog.modal.confirm({
          message: '确认下线并结束今天的日志？',
          confirmLabel: '下线打卡',
          onConfirm: function () {
            DayLog.store.endDaySession('offline', '');
            paint();
            DayLog.toast.show('已下线，今天的日志已收尾');
          }
        });
      } else {
        start();
      }
    });

    window.addEventListener('beforeunload', function (event) {
      var current = session();
      if (!current || current.status !== 'online') return;
      event.preventDefault();
      event.returnValue = '';
    });
  }

  function init() {
    dock = document.createElement('div');
    dock.className = 'day-session';
    dock.hidden = true;
    document.body.appendChild(dock);
    bind();

    DayLog.store.finalizeStaleDaySessions(today());
    var current = session();
    var flags = DayLog.store.getDaySessionFlags();
    if (!current && flags.promptedDate !== today()) {
      DayLog.store.saveDaySessionFlags({ promptedDate: today() });
      window.setTimeout(openOnlinePrompt, 260);
    }
    paint();
    maybeRemind();
    window.clearInterval(timer);
    timer = window.setInterval(maybeRemind, 60000);
  }

  DayLog.daySession = { init: init, refresh: paint };
})(window.DayLog = window.DayLog || {});
