/* ==========================================================================
   ui/task-picker.js
   切换为编制前，从首页未完成任务中选择一个作为进行中任务。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function candidates() {
    return DayLog.store.getTasks().filter(function (task) {
      if (task.runningSince && task.status !== 'paused') return false;
      return ['todo', 'paused'].indexOf(task.status) > -1;
    }).sort(function (a, b) {
      var orderA = DayLog.schema.statusMeta(a.status).order;
      var orderB = DayLog.schema.statusMeta(b.status).order;
      if (orderA !== orderB) return orderA - orderB;
      return String(b.updatedAt).localeCompare(String(a.updatedAt));
    });
  }

  function rowHTML(task) {
    var meta = DayLog.schema.statusMeta(task.status);
    return (
      '<button type="button" class="task-pick-row" data-pick-task="' +
      e(task.id) +
      '" data-search="' +
      e(
        [task.number, task.title, task.drawing, task.code, task.tagName, task.category]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
      ) +
      '">' +
      '<span class="task-pick-row__main">' +
      '<span class="task-pick-row__title">' +
      e(DayLog.format.taskHeading(task)) +
      '</span>' +
      '<span class="task-pick-row__meta">' +
      e([task.number ? '#' + task.number : '', task.tagName || task.category || ''].filter(Boolean).join(' · ')) +
      '</span>' +
      '</span>' +
      '<span class="status-pill status-pill--' +
      meta.tone +
      '">' +
      e(meta.label) +
      '</span>' +
      '</button>'
    );
  }

  function open(onPick) {
    var tasks = candidates();
    if (!tasks.length) {
      DayLog.toast.show('没有可用任务，无法切换到编制', 'bad');
      return false;
    }
    var html =
      '<div class="task-picker">' +
      '<p class="task-picker__hint">切换到编制前，先指定一个进行中任务；可选「暂停中」和「待开始」。</p>' +
      '<label class="search-field task-picker__search">' +
      '<span data-icon="search" aria-hidden="true"></span>' +
      '<span class="sr-only">搜索任务</span>' +
      '<input type="search" data-task-pick-search placeholder="搜索任务、图号或代码" autocomplete="off" />' +
      '</label>' +
      '<div class="task-picker__list" data-task-pick-list>' +
      tasks.map(rowHTML).join('') +
      '</div>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '</div>' +
      '</div>';

    DayLog.modal.open({
      label: '选择进行中任务',
      className: 'panel--task-picker',
      html: html,
      onMount: function (panel, close) {
        DayLog.icons.render(panel);
        var search = panel.querySelector('[data-task-pick-search]');
        var list = panel.querySelector('[data-task-pick-list]');
        if (search) {
          search.addEventListener('input', function () {
            var query = search.value.replace(/^\s+|\s+$/g, '').toLowerCase();
            Array.prototype.forEach.call(list.querySelectorAll('[data-pick-task]'), function (row) {
              var haystack = row.getAttribute('data-search') || '';
              row.hidden = !!query && haystack.indexOf(query) === -1;
            });
          });
        }
        list.addEventListener('click', function (event) {
          var button = event.target.closest('[data-pick-task]');
          if (!button) return;
          var task = DayLog.store.getTask(button.getAttribute('data-pick-task'));
          if (!task) return;
          close();
          if (typeof onPick === 'function') onPick(task);
        });
      }
    });
    return true;
  }

  DayLog.taskPicker = { open: open, candidates: candidates };
})(window.DayLog = window.DayLog || {});
