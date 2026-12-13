/* ==========================================================================
   ui/task-group.js
   关联任务组的建立/编辑：指定主任务编号和备注，自动生成组代码。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function open(groupId) {
    var group = DayLog.store.getTaskGroup(groupId);
    if (!group) return;
    var members = DayLog.store.getTasks().filter(function (task) {
      return task.groupId === group.id;
    }).sort(function (a, b) {
      return String(a.number).localeCompare(String(b.number));
    });
    var options = members
      .map(function (task) {
        return (
          '<option value="' + e(task.number) + '"' +
          (task.number === group.mainNumber ? ' selected' : '') +
          '>#' + e(task.number) + ' · ' + e(DayLog.format.taskHeading(task)) + '</option>'
        );
      })
      .join('');
    var html =
      '<form class="task-group-form" novalidate>' +
      '<p class="settings-card__hint">这些任务已互相关联。指定主任务后，组代码格式为「主任务编号 + -000」。</p>' +
      '<div class="task-group-members">' +
      members.map(function (task) {
        return '<span class="tag tag--quiet">#' + e(task.number) + '</span>';
      }).join('') +
      '</div>' +
      '<label class="field"><span>主任务编号</span><select class="input" name="groupMain">' +
      options +
      '</select></label>' +
      '<label class="field"><span>备注（选填）</span><textarea class="input textarea" name="groupNote" rows="3" maxlength="300">' +
      e(group.note || '') +
      '</textarea></label>' +
      '<label class="field"><span>任务组代码</span><input class="input" data-group-code value="' +
      e(group.code) +
      '" readonly /></label>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>稍后</button>' +
      '<button type="submit" class="button">保存任务组</button>' +
      '</div>' +
      '</form>';

    DayLog.modal.open({
      label: '任务组',
      className: 'panel--task-group',
      html: html,
      onMount: function (panel, close) {
        var form = panel.querySelector('form');
        var main = form.querySelector('[name="groupMain"]');
        var code = form.querySelector('[data-group-code]');
        function paint() {
          code.value = main.value + '-000';
        }
        main.addEventListener('change', paint);
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          DayLog.store.updateTaskGroup(group.id, {
            mainNumber: main.value,
            note: form.querySelector('[name="groupNote"]').value
          });
          close();
          DayLog.toast.show('任务组已保存');
        });
      }
    });
  }

  DayLog.taskGroup = { open: open };
})(window.DayLog = window.DayLog || {});
