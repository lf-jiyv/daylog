/* ==========================================================================
   ui/multi-filter.js
   可勾选多项的筛选下拉：状态、类别、月份共用。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function normalize(selected) {
    if (Array.isArray(selected)) return selected.slice();
    if (!selected || selected === 'all') return [];
    return [selected];
  }

  function summaryText(allLabel, options, selected) {
    if (!selected.length) return allLabel;
    if (selected.length === 1) {
      var match = options.filter(function (item) {
        return item.value === selected[0];
      })[0];
      return match ? match.label : allLabel;
    }
    return '已选 ' + selected.length + ' 项';
  }

  function render(config) {
    var cfg = config || {};
    var selected = normalize(cfg.selected);
    var options = cfg.options || [];
    var open = !!cfg.open;
    return (
      '<details class="multi-filter" data-multi-filter="' +
      e(cfg.name || '') +
      '"' +
      (open ? ' open' : '') +
      '>' +
      '<summary class="multi-filter__summary">' +
      '<span data-multi-summary>' +
      e(summaryText(cfg.allLabel || '全部', options, selected)) +
      '</span>' +
      '<span class="multi-filter__caret" aria-hidden="true">▾</span>' +
      '</summary>' +
      '<div class="multi-filter__menu">' +
      '<button type="button" class="multi-filter__clear" data-multi-clear>全部（不筛选）</button>' +
      '<div class="multi-filter__options">' +
      options
        .map(function (item) {
          return (
            '<label class="multi-filter__option">' +
            '<input type="checkbox" value="' +
            e(item.value) +
            '"' +
            (selected.indexOf(item.value) > -1 ? ' checked' : '') +
            ' />' +
            '<span>' +
            e(item.label) +
            '</span>' +
            '</label>'
          );
        })
        .join('') +
      '</div>' +
      '</div>' +
      '</details>'
    );
  }

  DayLog.multiFilter = {
    render: render,
    normalize: normalize
  };
})(window.DayLog = window.DayLog || {});
