/* ==========================================================================
   ui/tag-picker.js
   新建任务前先选择标签；标签决定随后出现的填写项。
   批量创建也从这个窗口进入。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function open(options) {
    var opts = options || {};
    var tags = DayLog.store.getTags();
    var html =
      '<div class="tag-picker">' +
      '<p class="tag-picker__hint">' +
      (tags.length
        ? '先选择任务标签，再填写该标签要求的字段。'
        : '还没有标签；可以直接创建任务，也可以批量创建。') +
      '</p>' +
      '<div class="tag-picker__list">' +
      (tags.length
        ? tags
            .map(function (tag) {
              return (
                '<button type="button" class="tag-picker__item" data-tag-id="' +
                e(tag.id) +
                '" title="' +
                e(tag.name) +
                '">' +
                '<span class="tag-picker__name">' +
                e(tag.name) +
                '</span>' +
                '</button>'
              );
            })
            .join('')
        : '<p class="tag-picker__empty">没有标签时，任务会归到「未分类」。</p>') +
      '</div>' +
      '<div class="tag-picker__actions">' +
      '<div class="tag-picker__actions-main">' +
      '<button type="button" class="button button--small" data-tag-batch>批量创建</button>' +
      '<button type="button" class="button button--quiet button--small" data-tag-none>不使用标签</button>' +
      '</div>' +
      '<button type="button" class="button button--quiet button--small" data-tag-manage>管理标签</button>' +
      '</div>' +
      '</div>';

    DayLog.modal.open({
      label: '选择任务标签',
      className: 'panel--tag-picker',
      html: html,
      onMount: function (panel, close) {
        panel.addEventListener('click', function (event) {
          var option = event.target.closest('[data-tag-id]');
          if (option) {
            var tag = DayLog.store.getTag(option.getAttribute('data-tag-id'));
            var selectedAt = DayLog.schema.nowISO();
            close();
            if (tag) DayLog.taskForm.open(null, { tag: tag, createdAt: selectedAt, prefill: opts.prefill || {} });
            return;
          }
          if (event.target.closest('[data-tag-batch]')) {
            close();
            if (DayLog.taskBatch) DayLog.taskBatch.open();
            return;
          }
          if (event.target.closest('[data-tag-none]')) {
            var noTagAt = DayLog.schema.nowISO();
            close();
            DayLog.taskForm.open(null, { tag: null, createdAt: noTagAt, prefill: opts.prefill || {} });
            return;
          }
          if (event.target.closest('[data-tag-manage]')) {
            close();
            DayLog.router.go('tags');
          }
        });
      }
    });
  }

  DayLog.tagPicker = { open: open };
})(window.DayLog = window.DayLog || {});
