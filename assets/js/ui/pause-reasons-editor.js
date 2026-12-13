/* ==========================================================================
   ui/pause-reasons-editor.js
   暂停原因选项编辑：入口在填写暂停原因的窗口，不再占用设置窗口。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function rowHTML(reason) {
    var data = reason || { code: '', label: '' };
    return (
      '<div class="settings-reason-row" data-reason-row>' +
      '<input class="input" data-reason-label type="text" maxlength="20" ' +
      'data-reason-code="' +
      e(data.code) +
      '" value="' +
      e(data.label) +
      '" placeholder="暂停原因" />' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger" ' +
      'data-remove-reason data-icon="trash" aria-label="删除原因" title="删除"></button>' +
      '</div>'
    );
  }

  function open(options) {
    var opts = options || {};
    var reasons = DayLog.store.getPauseReasons();
    var html =
      '<form class="pause-reasons-editor" novalidate>' +
      '<p class="settings-card__hint">取消暂停时显示的快捷选项；可增删改名，至少保留一个。</p>' +
      '<div class="settings-reasons" data-reason-list>' +
      reasons.map(rowHTML).join('') +
      '</div>' +
      '<div class="settings-actions">' +
      '<button type="button" class="button button--quiet button--small" data-add-reason data-icon="plus">添加选项</button>' +
      '<span class="settings-actions__spacer"></span>' +
      '<button type="button" class="button button--quiet button--small" data-modal-close>取消</button>' +
      '<button type="submit" class="button button--small">保存</button>' +
      '</div>' +
      '</form>';

    DayLog.modal.open({
      label: '暂停原因设置',
      className: 'panel--pause-reasons',
      stack: opts.stack !== false,
      html: html,
      onMount: function (panel, close) {
        var form = panel.querySelector('form');
        var list = panel.querySelector('[data-reason-list]');
        DayLog.icons.render(panel);

        function collect() {
          var result = [];
          Array.prototype.forEach.call(list.querySelectorAll('[data-reason-row]'), function (row) {
            var field = row.querySelector('[data-reason-label]');
            if (!field) return;
            var label = field.value.replace(/^\s+|\s+$/g, '');
            if (!label) return;
            result.push({
              code: field.getAttribute('data-reason-code') || '',
              label: label
            });
          });
          return result;
        }

        panel.addEventListener('click', function (event) {
          var add = event.target.closest('[data-add-reason]');
          if (add) {
            list.insertAdjacentHTML('beforeend', rowHTML(null));
            DayLog.icons.render(list);
            var input = list.querySelector('[data-reason-row]:last-child [data-reason-label]');
            if (input) input.focus();
            return;
          }
          var remove = event.target.closest('[data-remove-reason]');
          if (remove) {
            var rows = list.querySelectorAll('[data-reason-row]');
            if (rows.length <= 1) {
              DayLog.toast.show('至少保留一个暂停原因', 'bad');
              return;
            }
            var row = remove.closest('[data-reason-row]');
            if (row) row.remove();
          }
        });

        form.addEventListener('submit', function (event) {
          event.preventDefault();
          var next = collect();
          if (!next.length) {
            DayLog.toast.show('至少填写一个暂停原因', 'bad');
            return;
          }
          DayLog.store.savePauseReasons(next);
          DayLog.toast.show('暂停原因已保存');
          close();
          if (typeof opts.onSaved === 'function') opts.onSaved();
        });
      }
    });
  }

  DayLog.pauseReasonsEditor = { open: open };
})(window.DayLog = window.DayLog || {});
