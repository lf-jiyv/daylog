/* ==========================================================================
   ui/product-categories.js
   产品分类的独立下拉菜单维护：可新增、改名、删除。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function rowHTML(name, oldName) {
    return (
      '<div class="product-category-row" data-category-row data-old="' +
      e(oldName || '') +
      '">' +
      '<input class="input" data-category-name type="text" maxlength="30" ' +
      'placeholder="分类名称" value="' +
      e(name || '') +
      '" />' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-remove-category ' +
      'data-icon="trash" aria-label="删除分类" title="删除分类"></button>' +
      '</div>'
    );
  }

  function open(options) {
    var opts = options || {};
    var original = DayLog.store.getProductCategories();

    var html =
      '<form class="product-category-manager" novalidate>' +
      '<p class="product-category-manager__hint">修改分类名称会同步更新已使用该分类的产品；删除分类会清空这些产品的分类。</p>' +
      '<div class="product-category-rows" data-category-rows>' +
      original.map(function (name) {
        return rowHTML(name, name);
      }).join('') +
      '</div>' +
      '<button type="button" class="button button--quiet button--small" data-add-category ' +
      'data-icon="plus">添加分类</button>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '<button type="submit" class="button">保存分类</button>' +
      '</div>' +
      '</form>';

    DayLog.modal.open({
      label: '管理产品分类',
      className: 'panel--product-categories',
      stack: true,
      html: html,
      onMount: function (panel, close) {
        var rows = panel.querySelector('[data-category-rows]');
        DayLog.icons.render(panel);

        panel.querySelector('[data-add-category]').addEventListener('click', function () {
          rows.insertAdjacentHTML('beforeend', rowHTML('', ''));
          DayLog.icons.render(rows);
          var last = rows.lastElementChild;
          if (last) last.querySelector('[data-category-name]').focus();
        });

        rows.addEventListener('click', function (event) {
          var remove = event.target.closest('[data-remove-category]');
          if (!remove) return;
          var row = remove.closest('[data-category-row]');
          if (row) row.remove();
        });

        panel.querySelector('form').addEventListener('submit', function (event) {
          event.preventDefault();
          var names = [];
          var seen = Object.create(null);
          var renames = Object.create(null);
          var removed = Object.create(null);
          var present = Object.create(null);

          Array.prototype.forEach.call(rows.querySelectorAll('[data-category-row]'), function (row) {
            var name = row.querySelector('[data-category-name]').value.replace(/^\s+|\s+$/g, '');
            if (!name || seen[name]) return;
            seen[name] = true;
            names.push(name);
            var oldName = row.getAttribute('data-old');
            if (oldName) {
              present[oldName] = true;
              if (oldName !== name) renames[oldName] = name;
            }
          });

          original.forEach(function (name) {
            if (!present[name]) removed[name] = true;
          });

          DayLog.store.saveProductCategories(names, renames, removed);
          close();
          DayLog.toast.show('产品分类已更新');
          if (typeof opts.onSaved === 'function') {
            opts.onSaved({ list: names, renames: renames, removed: removed });
          }
        });
      }
    });
  }

  DayLog.productCategories = { open: open };
})(window.DayLog = window.DayLog || {});
