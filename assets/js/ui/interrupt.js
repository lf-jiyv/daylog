/* ==========================================================================
   ui/interrupt.js
   新任务插队时，请用户补充前一任务的暂停原因。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var REASONS = [
    { code: 'high', label: '高优先' },
    { code: 'switch', label: '换脑子' },
    { code: 'hard', label: '疑难问题' }
  ];

  function open(previousId, nextId, options) {
    var previous = DayLog.store.getTask(previousId);
    var next = DayLog.store.getTask(nextId);
    if (!previous) return;
    var opts = options || {};

    var html =
      '<div class="interrupt-dialog">' +
      '<p class="interrupt-dialog__hint">填写完成后，「' +
      DayLog.format.escapeHTML(previous.title) +
      '」暂停，「' +
      DayLog.format.escapeHTML(next ? next.title : '新任务') +
      '」开始。填写前两者都不变。</p>' +
      '<p class="interrupt-dialog__label">插队原因</p>' +
      '<div class="interrupt-reasons">' +
      REASONS.map(function (reason, index) {
        return (
          '<label class="interrupt-reason">' +
          '<input type="radio" name="interrupt-reason" value="' +
          reason.code +
          '"' +
          (index === 0 ? ' checked' : '') +
          ' />' +
          '<span>' +
          reason.label +
          '</span>' +
          '</label>'
        );
      }).join('') +
      '</div>' +
      '<label class="field"><span>详细原因（选填）</span>' +
      '<textarea class="input textarea" data-interrupt-detail rows="3" maxlength="300" ' +
      'placeholder="为什么先处理这个任务？"></textarea></label>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-interrupt-skip>暂不填写</button>' +
      '<button type="button" class="button" data-interrupt-save>记录原因</button>' +
      '</div>' +
      '</div>';

    DayLog.modal.open({
      label: '记录插队原因',
      className: 'panel--interrupt',
      html: html,
      onMount: function (panel, close) {
        function record(code, label) {
          var detail = panel.querySelector('[data-interrupt-detail]').value.replace(/^\s+|\s+$/g, '');
          var reason = {
            code: code,
            label: label,
            detail: detail,
            nextTaskId: next ? next.id : '',
            nextTaskTitle: next ? next.title : ''
          };
          close();
          if (typeof opts.onDone === 'function') {
            opts.onDone(reason);
          } else {
            DayLog.store.recordInterruption(previous.id, reason);
            DayLog.toast.show('插队原因已记录');
          }
        }

        panel.querySelector('[data-interrupt-save]').addEventListener('click', function () {
          var checked = panel.querySelector('[name="interrupt-reason"]:checked');
          if (!checked) {
            DayLog.toast.show('请选择一个插队原因', 'bad');
            return;
          }
          var reason = null;
          REASONS.forEach(function (entry) {
            if (entry.code === checked.value) reason = entry;
          });
          record(reason.code, reason.label);
        });

        panel.querySelector('[data-interrupt-skip]').addEventListener('click', function () {
          record('unspecified', '未填写');
        });
      }
    });
  }

  DayLog.interrupt = { open: open };
})(window.DayLog = window.DayLog || {});
