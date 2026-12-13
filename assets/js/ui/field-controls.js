/* ==========================================================================
   ui/field-controls.js
   表单字段控件：自定义下拉多选。
   原生 multiple select 在设置窗口里容易被裁切，也无法做到收起时单行高度；
   这里用「按钮 + 固定定位浮层」实现，收起时只显示已选数量。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var activeWrapper = null;
  var menu = null;

  function parseValues(value) {
    if (Array.isArray(value)) return value.slice();
    return DayLog.schema.prefillValues(value);
  }

  function optionsOf(wrapper) {
    var encoded = wrapper.getAttribute('data-ms-options') || '';
    try {
      var list = JSON.parse(decodeURIComponent(encoded));
      return Array.isArray(list) ? list : [];
    } catch (error) {
      return [];
    }
  }

  function valuesOf(wrapper) {
    var input = wrapper.querySelector('[data-ms-value]');
    return parseValues(input ? input.value : '');
  }

  function labelText(values) {
    return values.length ? '已选择 ' + values.length + ' 项' : '请选择';
  }

  function sync(wrapper) {
    var values = valuesOf(wrapper);
    var label = wrapper.querySelector('[data-ms-label]');
    if (label) label.textContent = labelText(values);
    wrapper.setAttribute('data-ms-count', String(values.length));
  }

  function multiselectHTML(field, common, value) {
    var values = parseValues(value);
    var options = Array.isArray(field.options) ? field.options : [];
    return (
      '<div class="ms-control" data-ms-control data-ms-options="' +
      e(encodeURIComponent(JSON.stringify(options))) +
      '">' +
      '<button type="button" class="input ms-control__toggle" data-ms-toggle ' +
      'aria-haspopup="listbox" aria-expanded="false">' +
      '<span class="ms-control__label" data-ms-label>' +
      e(labelText(values)) +
      '</span>' +
      '<span class="ms-control__caret" aria-hidden="true">▾</span>' +
      '</button>' +
      '<input type="hidden" ' +
      common +
      ' data-ms-value value="' +
      e(values.join('、')) +
      '" />' +
      '</div>'
    );
  }

  function closeMenu() {
    if (menu && menu.parentNode) menu.parentNode.removeChild(menu);
    menu = null;
    if (activeWrapper) {
      var toggle = activeWrapper.querySelector('[data-ms-toggle]');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }
    activeWrapper = null;
  }

  function position(wrapper) {
    if (!menu) return;
    var toggle = wrapper.querySelector('[data-ms-toggle]');
    if (!toggle) return;
    var anchor = toggle.getBoundingClientRect();
    var width = Math.max(180, Math.min(320, anchor.width));
    menu.style.width = width + 'px';
    var height = Math.min(menu.offsetHeight || 220, 260);
    var spaceBelow = window.innerHeight - anchor.bottom - 10;
    var spaceAbove = anchor.top - 10;
    var top = anchor.bottom + 6;
    if (height > spaceBelow && spaceAbove > spaceBelow) {
      top = Math.max(8, anchor.top - height - 6);
    }
    var left = Math.min(
      Math.max(8, anchor.left),
      Math.max(8, window.innerWidth - width - 8)
    );
    menu.style.left = Math.round(left) + 'px';
    menu.style.top = Math.round(top) + 'px';
    menu.style.maxHeight = Math.min(260, Math.max(120, top < anchor.top ? spaceAbove : spaceBelow)) + 'px';
  }

  function openMenu(wrapper) {
    closeMenu();
    var values = valuesOf(wrapper);
    var options = optionsOf(wrapper);
    menu = document.createElement('div');
    menu.className = 'ms-menu';
    menu.setAttribute('data-ms-menu', '');
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-multiselectable', 'true');
    menu.innerHTML = options.length
      ? options
          .map(function (option, index) {
            return (
              '<label class="ms-menu__option">' +
              '<input type="checkbox" value="' +
              e(option) +
              '"' +
              (values.indexOf(option) > -1 ? ' checked' : '') +
              ' />' +
              '<span>' +
              e(option) +
              '</span>' +
              '</label>'
            );
          })
          .join('')
      : '<p class="ms-menu__empty">先在标签设置里填写具体参数</p>';
    document.body.appendChild(menu);
    activeWrapper = wrapper;
    var toggle = wrapper.querySelector('[data-ms-toggle]');
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
    position(wrapper);

    menu.addEventListener('change', function (event) {
      var box = event.target.closest('input[type="checkbox"]');
      if (!box || !activeWrapper) return;
      var next = valuesOf(activeWrapper);
      var index = next.indexOf(box.value);
      if (box.checked && index === -1) next.push(box.value);
      if (!box.checked && index > -1) next.splice(index, 1);
      var input = activeWrapper.querySelector('[data-ms-value]');
      if (input) input.value = next.join('、');
      sync(activeWrapper);
      position(activeWrapper);
    });
  }

  function isInside(node, selector) {
    return !!(node && node.closest && node.closest(selector));
  }

  document.addEventListener('click', function (event) {
    var toggle = event.target.closest('[data-ms-toggle]');
    if (toggle) {
      event.preventDefault();
      var wrapper = toggle.closest('[data-ms-control]');
      if (activeWrapper === wrapper && menu) {
        closeMenu();
      } else if (wrapper) {
        openMenu(wrapper);
      }
      return;
    }
    if (menu && menu.contains(event.target)) return;
    if (activeWrapper && activeWrapper.contains(event.target)) return;
    if (menu) closeMenu();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && menu) {
      event.preventDefault();
      closeMenu();
    }
  });

  window.addEventListener('resize', function () {
    if (activeWrapper) position(activeWrapper);
  });

  window.addEventListener(
    'scroll',
    function (event) {
      if (!menu) return;
      if (menu.contains(event.target)) return;
      closeMenu();
    },
    true
  );

  if (DayLog.bus && typeof DayLog.bus.on === 'function') {
    DayLog.bus.on('modal:closed', closeMenu);
  }

  DayLog.fieldControls = {
    multiselectHTML: multiselectHTML,
    parseValues: parseValues,
    sync: sync,
    closeMenu: closeMenu
  };
})(window.DayLog = window.DayLog || {});
