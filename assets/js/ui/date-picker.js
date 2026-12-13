/* ==========================================================================
   ui/date-picker.js
   轻量日期选择器：点击日期按钮展开一个月历，可翻月、点选日期；
   点空白处或 Esc 收起。用于统计页各图表内部，避免整页重渲染。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
  var active = null;

  function pad2(value) {
    return String(value < 10 ? '0' : '') + value;
  }

  function parseKey(key) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    if (!match) return null;
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }

  function dateKey(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function monthKey(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1);
  }

  function addMonths(date, amount) {
    var next = new Date(date.getFullYear(), date.getMonth() + amount, 1);
    return next;
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function close() {
    if (!active) return;
    if (active.node && active.node.parentNode) {
      active.node.parentNode.removeChild(active.node);
    }
    document.removeEventListener('click', active.onOutside, true);
    document.removeEventListener('keydown', active.onKey, true);
    window.removeEventListener('resize', active.onResize);
    window.removeEventListener('scroll', active.onScroll, true);
    active = null;
  }

  function position(node, anchor) {
    var rect = anchor.getBoundingClientRect();
    var width = node.offsetWidth || 240;
    var height = node.offsetHeight || 280;
    var left = Math.min(
      Math.max(8, rect.left),
      Math.max(8, window.innerWidth - width - 8)
    );
    var top = rect.bottom + 6;
    if (top + height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - height - 6);
    }
    node.style.left = Math.round(left) + 'px';
    node.style.top = Math.round(top) + 'px';
  }

  function render(state, node) {
    var view = state.view;
    var year = view.getFullYear();
    var month = view.getMonth();
    var first = new Date(year, month, 1);
    var startOffset = (first.getDay() + 6) % 7;
    var days = new Date(year, month + 1, 0).getDate();
    var prevMonth = addMonths(view, -1);
    var nextMonth = addMonths(view, 1);
    var todayKey = dateKey(new Date());
    var cells = [];
    for (var i = 0; i < startOffset; i += 1) {
      cells.push('<span class="date-picker__blank"></span>');
    }
    for (var day = 1; day <= days; day += 1) {
      var key = year + '-' + pad2(month + 1) + '-' + pad2(day);
      var disabled =
        (state.max && key > state.max) || (state.min && key < state.min);
      cells.push(
        '<button type="button" class="date-picker__day' +
          (key === state.value ? ' is-selected' : '') +
          (key === todayKey ? ' is-today' : '') +
          '" data-date="' +
          key +
          '"' +
          (disabled ? ' disabled' : '') +
          ' aria-label="' +
          key +
          '"' +
          (key === state.value ? ' aria-current="date"' : '') +
          '>' +
          day +
          '</button>'
      );
    }
    node.innerHTML =
      '<div class="date-picker__head">' +
      '<button type="button" class="date-picker__nav" data-date-prev aria-label="上个月">‹</button>' +
      '<span class="date-picker__title">' +
      year +
      ' 年 ' +
      (month + 1) +
      ' 月</span>' +
      '<button type="button" class="date-picker__nav" data-date-next aria-label="下个月">›</button>' +
      '</div>' +
      '<div class="date-picker__week">' +
      WEEKDAYS.map(function (label) {
        return '<span>' + label + '</span>';
      }).join('') +
      '</div>' +
      '<div class="date-picker__grid">' +
      cells.join('') +
      '</div>' +
      '<div class="date-picker__foot">' +
      '<button type="button" class="date-picker__today" data-date-today>今天</button>' +
      '</div>'; 
    node.querySelector('[data-date-prev]').addEventListener('click', function () {
      state.view = addMonths(state.view, -1);
      render(state, node);
    });
    node.querySelector('[data-date-next]').addEventListener('click', function () {
      state.view = addMonths(state.view, 1);
      render(state, node);
    });
    node.querySelector('[data-date-today]').addEventListener('click', function () {
      state.value = todayKey;
      if (typeof state.onSelect === 'function') state.onSelect(todayKey);
      close();
    });
    Array.prototype.forEach.call(node.querySelectorAll('[data-date]'), function (button) {
      button.addEventListener('click', function () {
        state.value = button.getAttribute('data-date');
        if (typeof state.onSelect === 'function') state.onSelect(state.value);
        close();
      });
    });
  }

  function open(anchor, options) {
    if (!anchor) return;
    if (active && active.anchor === anchor) {
      close();
      return;
    }
    close();
    var opts = options || {};
    var value = parseKey(opts.value) ? opts.value : dateKey(new Date());
    var node = document.createElement('div');
    node.className = 'date-picker';
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-label', '选择日期');
    document.body.appendChild(node);
    var state = {
      value: value,
      view: parseKey(value),
      min: opts.min || '',
      max: opts.max || '',
      onSelect: opts.onSelect
    };
    render(state, node);
    position(node, anchor);
    var onOutside = function (event) {
      if (node.contains(event.target) || anchor.contains(event.target)) return;
      close();
    };
    var onKey = function (event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    };
    var onResize = function () {
      if (active) position(node, anchor);
    };
    var onScroll = function (event) {
      if (node.contains(event.target)) return;
      close();
    };
    document.addEventListener('click', onOutside, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    active = {
      node: node,
      anchor: anchor,
      onOutside: onOutside,
      onKey: onKey,
      onResize: onResize,
      onScroll: onScroll
    };
  }

  DayLog.datePicker = {
    open: open,
    close: close,
    dateKey: dateKey,
    monthKey: monthKey
  };
})(window.DayLog = window.DayLog || {});
