/* ==========================================================================
   ui/pause-reason.js
   取消暂停前记录原因和备注；原因按右侧状态预填，可手动改选。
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

  function reasonsWithPrefill(reasons, prefill) {
    var list = reasons.slice();
    if (!prefill) return list;
    var has = list.some(function (reason) {
      return reason.code === prefill.code || reason.label === prefill.label;
    });
    if (!has) list.push({ code: prefill.code, label: prefill.label });
    return list;
  }

  function open(task, onDone, options) {
    if (!task) return;
    var prefill = (options && options.prefill) || statusPrefill();
    var reasons = reasonsWithPrefill(DayLog.store.getPauseReasons(), prefill);
    var selectedCode = prefill
      ? (reasons.filter(function (reason) {
          return reason.code === prefill.code;
        })[0] || reasons.filter(function (reason) {
          return reason.label === prefill.label;
        })[0] || {}).code
      : '';
    var html =
      '<form class="pause-reason" novalidate>' +
      '<div class="pause-reason__top">' +
      '<p class="pause-reason__hint">取消暂停前，记录这次为什么暂停，并补充备注。</p>' +
      '<button type="button" class="icon-btn icon-btn--sm" data-edit-pause-reasons ' +
      'data-icon="settings" aria-label="编辑暂停原因选项" title="编辑暂停原因选项"></button>' +
      '</div>' +
      '<p class="pause-reason__task">' +
      e(DayLog.format.taskLabel(task)) +
      '</p>' +
      '<div class="pause-reason__options">' +
      reasons.map(function (reason) {
        var checked = selectedCode && reason.code === selectedCode ? ' checked' : '';
        return (
          '<label class="pause-reason__option">' +
          '<input type="radio" name="pause-reason" value="' +
          e(reason.code) +
          '"' +
          checked +
          ' />' +
          '<span>' +
          e(reason.label) +
          '</span>' +
          '</label>'
        );
      }).join('') +
      '</div>' +
      '<label class="field"><span>备注（必填）</span>' +
      '<textarea class="input textarea" data-pause-detail rows="2" maxlength="200" ' +
      'placeholder="例如：临时被叫去开会"></textarea></label>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '<button type="submit" class="button">结束暂停并继续</button>' +
      '</div>' +
      '</form>';

    DayLog.modal.open({
      label: '暂停原因',
      className: 'panel--pause-reason',
      html: html,
      onMount: function (panel, close) {
        DayLog.icons.render(panel);
        var form = panel.querySelector('form');
        var detail = panel.querySelector('[data-pause-detail]');
        var editReasons = panel.querySelector('[data-edit-pause-reasons]');
        if (editReasons) {
          editReasons.addEventListener('click', function () {
            DayLog.pauseReasonsEditor.open({ stack: true });
          });
        }

        form.addEventListener('submit', function (event) {
          event.preventDefault();
          var checked = panel.querySelector('[name="pause-reason"]:checked');
          var text = detail.value.replace(/^\s+|\s+$/g, '');
          if (!checked) {
            DayLog.toast.show('请选择暂停原因', 'bad');
            (panel.querySelector('[name="pause-reason"]') || detail).focus();
            return;
          }
          if (!text) {
            DayLog.toast.show('请填写暂停备注', 'bad');
            detail.focus();
            return;
          }
          var reason = checked
            ? reasons.filter(function (item) {
                return item.code === checked.value;
              })[0]
            : { code: 'other', label: '其他' };
          close();
          if (typeof onDone === 'function') {
            onDone({
              code: reason.code,
              label: reason.label,
              detail: text
            });
          }
        });
      }
    });
  }

  DayLog.pauseReason = { open: open };
})(window.DayLog = window.DayLog || {});
