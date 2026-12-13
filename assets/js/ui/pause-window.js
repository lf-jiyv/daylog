/* ==========================================================================
   ui/pause-window.js
   统一暂停界面：暂停倒计时、原因、备注和「继续」在同一个窗口完成。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function statusPrefill() {
    var status = DayLog.store.getDayStatus().status;
    var map = {
      meeting: { code: 'meeting', label: '会议' },
      site: { code: 'site', label: '现场' },
      idle: { code: 'idle', label: '空闲' },
      rest: { code: 'rest', label: '休息' }
    };
    return map[status] || null;
  }

  function open(task) {
    if (!task) return;
    var info = DayLog.store.getPauseInfo(task.id);
    if (!info || task.status !== 'paused') return;

    var prefill = statusPrefill();
    var reasons = DayLog.store.getPauseReasons().slice();
    var selectedCode =
      info.log && info.log.reasonCode && info.log.reasonCode !== 'pending'
        ? info.log.reasonCode
        : prefill
          ? (reasons.filter(function (reason) {
              return reason.code === prefill.code;
            })[0] || reasons.filter(function (reason) {
              return reason.label === prefill.label;
            })[0] || {}).code || ''
          : '';
    var detail = info.log && info.log.detail ? info.log.detail : '';

    var html =
      '<div class="pause-window pause-window--unified">' +
      '<div class="pause-window__top">' +
      '<p class="pause-window__eyebrow">已暂停</p>' +
      '<button type="button" class="icon-btn icon-btn--sm" data-edit-pause-reasons ' +
      'data-icon="settings" aria-label="编辑暂停原因选项" title="编辑暂停原因选项"></button>' +
      '</div>' +
      '<div class="pause-window__timer data-num" data-pause-timer>00:00:00</div>' +
      '<p class="pause-window__hint">填写暂停原因和备注后，点「继续」结束暂停。</p>' +
      '<div class="pause-window__reasons" data-pause-reasons>' +
      reasons
        .map(function (reason) {
          return (
            '<label class="pause-window__reason">' +
            '<input type="radio" name="pause-window-reason" value="' +
            e(reason.code) +
            '"' +
            (reason.code === selectedCode ? ' checked' : '') +
            ' />' +
            '<span>' +
            e(reason.label) +
            '</span>' +
            '</label>'
          );
        })
        .join('') +
      '</div>' +
      '<label class="field"><span>备注（必填）</span>' +
      '<textarea class="input textarea" data-pause-detail rows="2" maxlength="200" ' +
      'placeholder="例如：临时被叫去开会">' +
      e(detail) +
      '</textarea></label>' +
      '<button type="button" class="button pause-window__resume" data-pause-resume ' +
      'data-icon="play">继续</button>' +
      '</div>';

    DayLog.modal.open({
      label: '已暂停',
      className: 'panel--pause',
      closeOnScrim: false,
      onClose: function () {
        document.body.classList.remove('is-pause-open');
        window.setTimeout(function () {
          if (DayLog.dayStatusBar) DayLog.dayStatusBar.refresh();
        }, 0);
      },
      html: html,
      onMount: function (panel, close) {
        document.body.classList.add('is-pause-open');
        var timer = panel.querySelector('[data-pause-timer]');
        var detailInput = panel.querySelector('[data-pause-detail]');
        DayLog.icons.render(panel);

        function tick() {
          if (!panel.isConnected) {
            window.clearInterval(timerId);
            return;
          }
          var current = DayLog.store.getTask(task.id);
          if (!current || current.status !== 'paused') {
            window.clearInterval(timerId);
            close();
            return;
          }
          var start = DayLog.workLog.atMs(info.since);
          var seconds = Math.max(0, Math.floor((Date.now() - start) / 1000));
          if (timer) timer.textContent = DayLog.format.clock(seconds);
        }

        var timerId = window.setInterval(tick, 1000);
        tick();

        function renderReasons(selected) {
          var container = panel.querySelector('[data-pause-reasons]');
          if (!container) return;
          container.innerHTML = reasons
            .map(function (reason) {
              return (
                '<label class="pause-window__reason">' +
                '<input type="radio" name="pause-window-reason" value="' +
                e(reason.code) +
                '"' +
                (reason.code === selected ? ' checked' : '') +
                ' />' +
                '<span>' +
                e(reason.label) +
                '</span>' +
                '</label>'
              );
            })
            .join('');
        }

        var editReasons = panel.querySelector('[data-edit-pause-reasons]');
        if (editReasons) {
          editReasons.addEventListener('click', function () {
            DayLog.pauseReasonsEditor.open({
              stack: true,
              onSaved: function () {
                reasons = DayLog.store.getPauseReasons().slice();
                var checked = panel.querySelector('[name="pause-window-reason"]:checked');
                var next = checked ? checked.value : '';
                if (next && !reasons.some(function (reason) { return reason.code === next; })) {
                  next = '';
                }
                renderReasons(next);
              }
            });
          });
        }

        var resumeButton = panel.querySelector('[data-pause-resume]');
        if (resumeButton) {
          resumeButton.addEventListener('click', function () {
            var checked = panel.querySelector('[name="pause-window-reason"]:checked');
            var text = detailInput.value.replace(/^\s+|\s+$/g, '');
            if (!checked) {
              DayLog.toast.show('请选择暂停原因', 'bad');
              return;
            }
            if (!text) {
              DayLog.toast.show('请填写暂停备注', 'bad');
              detailInput.focus();
              return;
            }
            var reason = reasons.filter(function (item) {
              return item.code === checked.value;
            })[0] || { code: 'other', label: '其他' };
            DayLog.store.recordPauseReason(task.id, {
              code: reason.code,
              label: reason.label,
              detail: text
            });
            close();
            DayLog.taskActions.start(DayLog.store.getTask(task.id), { setCompile: true });
          });
        }
      }
    });
  }

  DayLog.pauseWindow = { open: open };
})(window.DayLog = window.DayLog || {});
