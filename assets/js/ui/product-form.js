/* ==========================================================================
   ui/product-form.js
   产品资料窗口：图号、代码、名称、型号、产品种类（独立多选标签）。
   产品种类与任务标签无关；可在下拉列表末尾管理分类。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function splitCategories(value) {
    return String(value == null ? '' : value)
      .split(/[,，、;；]/)
      .map(function (item) {
        return item.replace(/^\s+|\s+$/g, '');
      })
      .filter(function (item) {
        return item && item !== '未分类';
      });
  }

  function menuHTML(selected) {
    var list = DayLog.store.getProductCategories();
    var seen = Object.create(null);
    selected.forEach(function (name) {
      if (list.indexOf(name) === -1) list.push(name);
    });
    return (
      list
        .map(function (name) {
          if (seen[name]) return '';
          seen[name] = true;
          return (
            '<label class="product-category-option">' +
            '<input type="checkbox" value="' +
            e(name) +
            '"' +
            (selected.indexOf(name) > -1 ? ' checked' : '') +
            ' />' +
            '<span>' +
            e(name) +
            '</span>' +
            '</label>'
          );
        })
        .join('') +
      '<button type="button" class="product-category-manage" data-manage-product-categories>管理分类…</button>'
    );
  }

  function open(options) {
    var opts = options || {};
    var product = opts.product || null;
    var defaults = opts.defaults || {};
    var data = product || opts.initialValues || defaults;
    var selected = splitCategories(data.category);
    var page = opts.page || null;

    var pageHTML = page
      ? '<div class="product-form__pager">' +
        '<button type="button" class="icon-btn icon-btn--sm" data-product-prev ' +
        (page.index <= 0 ? 'disabled ' : '') +
        'data-icon="chevronLeft" aria-label="上一件产品" title="上一件"></button>' +
        '<span class="product-form__page data-num">' +
        (page.index + 1) +
        ' / ' +
        page.total +
        '</span>' +
        '<button type="button" class="icon-btn icon-btn--sm" data-product-next ' +
        (page.index >= page.total - 1 ? 'disabled ' : '') +
        'data-icon="chevronRight" aria-label="下一件产品" title="下一件"></button>' +
        '</div>'
      : '';

    var html =
      '<form class="product-form" novalidate>' +
      pageHTML +
      '<p class="product-form__hint">产品资料均为选填；至少保留图号或代码，方便下次创建任务时自动补全。产品种类是产品自己的多选标签，和任务标签无关。</p>' +
      '<div class="form-grid">' +
      '<label class="field"><span>图号</span><input class="input" name="drawing" type="text" ' +
      'maxlength="40" placeholder="如 P-001" value="' +
      e(data.drawing || '') +
      '" /></label>' +
      '<label class="field"><span>代码</span><input class="input" name="code" type="text" ' +
      'maxlength="24" placeholder="如 10001" value="' +
      e(data.code || '') +
      '" /></label>' +
      '<label class="field"><span>名称</span><input class="input" name="name" type="text" ' +
      'maxlength="60" placeholder="产品名称" value="' +
      e(data.name || '') +
      '" /></label>' +
      '<label class="field"><span>型号</span><input class="input" name="model" type="text" ' +
      'maxlength="60" placeholder="型号" value="' +
      e(data.model || '') +
      '" /></label>' +
      '<div class="field field--wide"><span>产品种类（可多选）</span>' +
      '<details class="product-category-select" data-product-category-picker>' +
      '<summary><span data-product-category-summary>' +
      e(selected.join(' / ') || '未分类') +
      '</span></summary>' +
      '<div class="product-category-menu" data-product-category-menu>' +
      menuHTML(selected) +
      '</div></details></div>' +
      '</div>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '<button type="submit" class="button">保存产品</button>' +
      '</div>' +
      '</form>';

    var savedFlag = false;
    DayLog.modal.open({
      label: product ? '编辑产品资料' : '补充产品信息',
      className: 'panel--product',
      stack: !!opts.stack,
      html: html,
      onClose: function () {
        if (typeof opts.onClose === 'function') opts.onClose({ saved: savedFlag });
      },
      onMount: function (panel, close) {
        DayLog.icons.render(panel);
        var form = panel.querySelector('form');
        var picker = form.querySelector('[data-product-category-picker]');
        var menu = form.querySelector('[data-product-category-menu]');
        var summary = form.querySelector('[data-product-category-summary]');

        function selectedNow() {
          var list = [];
          Array.prototype.forEach.call(
            menu.querySelectorAll('input[type="checkbox"]:checked'),
            function (input) {
              list.push(input.value);
            }
          );
          return list;
        }

        function paintSummary() {
          var list = selectedNow();
          summary.textContent = list.join(' / ') || '未分类';
        }

        function collectValues() {
          return {
            drawing: form.querySelector('[name="drawing"]').value.replace(/^\s+|\s+$/g, ''),
            code: form.querySelector('[name="code"]').value.replace(/^\s+|\s+$/g, ''),
            name: form.querySelector('[name="name"]').value,
            model: form.querySelector('[name="model"]').value,
            category: selectedNow().join('，')
          };
        }

        function goPage(delta) {
          if (!page || typeof opts.onNavigate !== 'function') return;
          var target = page.index + delta;
          if (target < 0 || target >= page.total) return;
          opts.onNavigate(delta, collectValues(), close);
        }

        var prevButton = panel.querySelector('[data-product-prev]');
        var nextButton = panel.querySelector('[data-product-next]');
        if (prevButton) prevButton.addEventListener('click', function () { goPage(-1); });
        if (nextButton) nextButton.addEventListener('click', function () { goPage(1); });

        menu.addEventListener('change', paintSummary);

        function manageCategories() {
          var current = selectedNow();
          DayLog.productCategories.open({
            onSaved: function (result) {
              var next = current
                .map(function (name) {
                  if (result.renames[name]) return result.renames[name];
                  if (result.removed[name]) return '';
                  return name;
                })
                .filter(Boolean);
              selected = next;
              menu.innerHTML = menuHTML(selected);
              DayLog.icons.render(menu);
              paintSummary();
              picker.open = false;
            }
          });
        }

        menu.addEventListener('click', function (event) {
          var manage = event.target.closest('[data-manage-product-categories]');
          if (manage) {
            event.preventDefault();
            manageCategories();
          }
        });

        form.addEventListener('submit', function (event) {
          event.preventDefault();
          var input = collectValues();
          if (!input.drawing && !input.code) {
            DayLog.toast.show('图号和代码至少填写一项', 'bad');
            form.querySelector('[name="drawing"]').focus();
            return;
          }
          var saved = product
            ? DayLog.store.updateProduct(product.id, input)
            : DayLog.store.addProduct(input);
          if (!saved) {
            DayLog.toast.show('产品保存失败', 'bad');
            return;
          }
          savedFlag = true;
          close();
          DayLog.toast.show(product ? '产品资料已更新' : '产品资料已保存');
          if (typeof opts.onSaved === 'function') opts.onSaved(saved);
        });
      }
    });
  }

  DayLog.productForm = { open: open };
})(window.DayLog = window.DayLog || {});
