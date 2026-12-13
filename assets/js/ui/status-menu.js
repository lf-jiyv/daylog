/* ==========================================================================
   ui/status-menu.js
   首页未完成任务的状态调整：待开始 / 阻塞 / 未完成 / 已取消。
   流程中、暂停、进行中、已完成走各自的流程，不在这里直接改。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var OPTIONS = [
    { status: 'todo', label: '待开始', hint: '放回未开始，不计入进行中' },
    { status: 'blocked', label: '阻塞', hint: '等待外部条件，不再计时' },
    { status: 'incomplete', label: '未完成', hint: '先记为未完成，稍后继续' },
    { status: 'canceled', label: '已取消', hint: '不计入任务量和完成率' }
  ];

  function open(task) {
    if (!task) return;
    var meta = DayLog.schema.statusMeta(task.status);

    var html =
      '<div class="status-menu">' +
      '<p class="status-menu__eyebrow">调整任务状态</p>' +
      '<p class="status-menu__task">' +
      e(DayLog.format.taskLabel(task)) +
      '</p>' +
      '<p class="status-menu__current">当前：' +
      e(meta.label) +
      '</p>' +
      '<div class="status-menu__list">' +
      OPTIONS.map(function (option) {
        var optionMeta = DayLog.schema.statusMeta(option.status);
        return (
          '<button type="button" class="status-option' +
          (task.status === option.status ? ' is-active' : '') +
          '" data-set-status="' +
          option.status +
          '">' +
          '<span class="status-option__label">' +
          e(optionMeta.label) +
          '</span>' +
          '<span class="status-option__hint">' +
          e(option.hint) +
          '</span>' +
          '</button>'
        );
      }).join('') +
      '</div>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '</div>' +
      '</div>';

    DayLog.modal.open({
      label: '调整任务状态',
      className: 'panel--status-menu',
      html: html,
      onMount: function (panel, close) {
        function apply(status, label) {
          DayLog.store.setStatus(task.id, status);
          close();
          DayLog.toast.show('已改为「' + label + '」');
        }

        Array.prototype.forEach.call(
          panel.querySelectorAll('[data-set-status]'),
          function (button) {
            button.addEventListener('click', function () {
              var status = button.getAttribute('data-set-status');
              var option = OPTIONS.filter(function (item) {
                return item.status === status;
              })[0];
              if (!option) return;
              if (task.status === status) {
                close();
                return;
              }
              if (status === 'canceled') {
                close();
                DayLog.modal.confirm({
                  message: '取消任务「' + task.title + '」？取消后不计入任务量和完成率。',
                  confirmLabel: '取消任务',
                  onConfirm: function () {
                    DayLog.store.setStatus(task.id, status);
                    DayLog.toast.show('任务已取消');
                  }
                });
                return;
              }
              apply(status, option.label);
            });
          }
        );
      }
    });
  }

  DayLog.statusMenu = { open: open };
})(window.DayLog = window.DayLog || {});
