/*! XBK chart kit · heat.js — 记账热力（自然月日历矩阵 / 月份切换 / 3 项统计 / 悬浮明细）
 * =============================================================================
 * 依赖：无。单文件。命名空间：window.XBKCharts.heat
 * data：entries[] | { entries } | { chartData }
 *
 * 专有 options
 *   month: 'YYYY-MM'          默认月份（null = 最近一个月）
 *   monthsLimit: 12           下拉里最多几个月
 *   weekStartsOn: 1           1 = 周一
 *   levels: 4                 强度分几档（0 = 没花）
 *   showStats: true           右侧三项统计
 *   stats: ['days','streak','peak']   要显示哪几项
 *   emptyText: '这个月还没有支出记录'
 *   now: null
 *
 * 专有 API
 *   setMonth('2026-10') / getMonths() / getData()
 * ============================================================================= */
(function (global, factory) {
  'use strict';
  var api = factory();
  global.XBKCharts = global.XBKCharts || {};
  global.XBKCharts[api.id] = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof document !== 'undefined' && !global.__XBK_NO_AUTO__) {
    var boot = function () { api.autoMount(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /* 浏览器里 window 就是全局；Node / 测试里用 globalThis。autoMount 与持久化都要用它 */
  var global = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis) || {};
  var ID = 'heat';
  var WEEK_CN = ['一', '二', '三', '四', '五', '六', '日'];

  var THEMES = {
    ledger: { bg: '#F4EFE0', 'bg-2': '#E8DFCB', card: 'rgba(255,252,244,0.86)', 'card-solid': '#FFFCF4', 'tip-bg': 'rgba(255,252,244,0.30)', 'card-stroke': 'rgba(31,77,58,0.18)', primary: '#1F4D3A', 'primary-2': '#2D6B53', accent: '#C9A961', 'accent-2': '#C56A4F', 'accent-3': '#5A7BA8', text: '#1A2E25', 'text-muted': 'rgba(26,46,37,0.55)', handwritten: '#1F4D3A', hint: 'rgba(31,77,58,0.22)', mean: '#8C8C8C', shadow: '0 8px 32px rgba(31,77,58,0.10)', 'shadow-strong': '0 16px 48px rgba(31,77,58,0.18)', 'scroll-dash': 'rgba(31,77,58,0.26)', 'scroll-dash-strong': 'rgba(31,77,58,0.46)' },
    ocean: { bg: '#0F1F2E', 'bg-2': '#1A2D40', card: 'rgba(30,45,64,0.78)', 'card-solid': '#1E2D40', 'tip-bg': 'rgba(30,45,64,0.30)', 'card-stroke': 'rgba(124,185,232,0.20)', primary: '#7CB9E8', 'primary-2': '#A8D2F0', accent: '#E89C5C', 'accent-2': '#88C9A1', 'accent-3': '#C56A4F', text: '#E8F1F8', 'text-muted': 'rgba(232,241,248,0.55)', handwritten: '#A8D2F0', hint: 'rgba(124,185,232,0.25)', mean: '#93A6B5', shadow: '0 8px 32px rgba(0,0,0,0.32)', 'shadow-strong': '0 16px 48px rgba(0,0,0,0.5)', 'scroll-dash': 'rgba(124,185,232,0.30)', 'scroll-dash-strong': 'rgba(124,185,232,0.55)' },
    mint: { bg: '#E8F0E5', 'bg-2': '#D4E2D0', card: 'rgba(255,255,255,0.88)', 'card-solid': '#FFFFFF', 'tip-bg': 'rgba(255,255,255,0.30)', 'card-stroke': 'rgba(74,124,89,0.18)', primary: '#4A7C59', 'primary-2': '#6B9D7A', accent: '#F4A261', 'accent-2': '#E76F51', 'accent-3': '#2A9D8F', text: '#1A2E1A', 'text-muted': 'rgba(26,46,26,0.55)', handwritten: '#2A4A35', hint: 'rgba(74,124,89,0.22)', mean: '#8A9A8E', shadow: '0 8px 32px rgba(74,124,89,0.10)', 'shadow-strong': '0 16px 48px rgba(74,124,89,0.18)', 'scroll-dash': 'rgba(74,124,89,0.28)', 'scroll-dash-strong': 'rgba(74,124,89,0.50)' },
    dusk: { bg: '#F0E5DA', 'bg-2': '#E5D5C8', card: 'rgba(255,248,242,0.86)', 'card-solid': '#FFF8F2', 'tip-bg': 'rgba(255,248,242,0.30)', 'card-stroke': 'rgba(156,91,111,0.18)', primary: '#9C5B6F', 'primary-2': '#B97A8C', accent: '#D4A574', 'accent-2': '#6B8E7F', 'accent-3': '#C56A4F', text: '#3A2530', 'text-muted': 'rgba(58,37,48,0.55)', handwritten: '#6B2D44', hint: 'rgba(156,91,111,0.22)', mean: '#9C8A8E', shadow: '0 8px 32px rgba(156,91,111,0.10)', 'shadow-strong': '0 16px 48px rgba(156,91,111,0.20)', 'scroll-dash': 'rgba(156,91,111,0.28)', 'scroll-dash-strong': 'rgba(156,91,111,0.50)' }
  };

  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function deepMerge(base, patch) {
    var out = {}, k;
    for (k in base) out[k] = isObj(base[k]) ? deepMerge(base[k], {}) : base[k];
    if (!patch) return out;
    for (k in patch) { if (isObj(out[k]) && isObj(patch[k])) out[k] = deepMerge(out[k], patch[k]); else out[k] = patch[k]; }
    return out;
  }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  function round2(v) { return Math.round(num(v) * 100) / 100; }
  function dayStart(ts) { var d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function ensureStyle(id, css) {
    if (typeof document === 'undefined') return;
    var key = 'xbk-style-' + id;
    if (document.getElementById(key)) return;
    var s = document.createElement('style');
    s.id = key; s.setAttribute('data-xbk-style', id); s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }
  function applyTheme(root, theme, cssVars) {
    if (theme && theme !== 'inherit') {
      var t = typeof theme === 'string' ? THEMES[theme] : theme;
      if (t) for (var k in t) root.style.setProperty('--' + k, t[k]);
    }
    if (isObj(cssVars)) for (var v in cssVars) root.style.setProperty(v.indexOf('--') === 0 ? v : '--' + v, cssVars[v]);
  }

  var defaults = {
    id: ID,
    title: '记账热力',
    icon: '<rect x="2.2" y="2.2" width="3.4" height="3.4" rx="0.7" opacity="0.45"/><rect x="6.3" y="2.2" width="3.4" height="3.4" rx="0.7"/><rect x="10.4" y="2.2" width="3.4" height="3.4" rx="0.7" opacity="0.2"/><rect x="2.2" y="6.3" width="3.4" height="3.4" rx="0.7"/><rect x="6.3" y="6.3" width="3.4" height="3.4" rx="0.7" opacity="0.7"/><rect x="10.4" y="6.3" width="3.4" height="3.4" rx="0.7" opacity="0.45"/><rect x="2.2" y="10.4" width="3.4" height="3.4" rx="0.7" opacity="0.2"/><rect x="6.3" y="10.4" width="3.4" height="3.4" rx="0.7" opacity="0.45"/><rect x="10.4" y="10.4" width="3.4" height="3.4" rx="0.7"/>',
    subtitle: '',
    height: 360,
    theme: 'ledger',
    emptyText: '这个月还没有支出记录',
    month: null,
    monthsLimit: 12,
    weekStartsOn: 1,
    levels: 4,
    showStats: true,
    stats: ['days', 'streak', 'peak'],
    now: null,
    layout: { showTitle: true, showSub: true, showControls: true, showCorners: true },
    behavior: { tooltip: true, animation: true, responsive: true, persist: false, click: true },
    state: { key: 'xbk:heat' },
    format: {
      value: function (v) { return String(Math.round(num(v))); }
    },
    labels: { days: '记账天数', streak: '连续记账', peak: '最高支出', day: '天', noData: '—' },
    cssVars: null,
    data: null,
    view: null,
    adapters: {
      time: function (e) { return e.timestamp; },
      amount: function (e) { return e.amount; },
      direction: function (e) { return e.direction; },
      isTransfer: function (e) { return e.isTransfer === true; }
    },
    directionMap: { '支出': 'expense', '收入': 'income', 'expense': 'expense', 'income': 'income' }
  };
  function isExpense(e, opts) {
    var raw = opts.adapters.direction(e);
    return (opts.directionMap[raw] || raw) === 'expense' && !opts.adapters.isTransfer(e);
  }

  function monthsAvailable(entries, opts, now) {
    var nowD = new Date(now);
    var earliest = Infinity;
    for (var i = 0; i < entries.length; i++) {
      var t = num(opts.adapters.time(entries[i]));
      if (t && t < earliest) earliest = t;
    }
    if (!isFinite(earliest)) earliest = now;
    var ed = new Date(earliest);
    var total = (nowD.getFullYear() - ed.getFullYear()) * 12 + (nowD.getMonth() - ed.getMonth()) + 1;
    total = Math.max(1, Math.min(opts.monthsLimit, total));
    var out = [], y = nowD.getFullYear(), m = nowD.getMonth();
    for (var k = 0; k < total; k++) {
      out.push({ key: y + '-' + String(m + 1).padStart(2, '0'), label: (m + 1) + '月', full: y + ' 年 ' + (m + 1) + ' 月', year: y, month: m + 1 });
      m--; if (m < 0) { m = 11; y--; }
    }
    return out;
  }

  function buildData(entries, view, options, now) {
    var opts = deepMerge(defaults, options || {});
    now = now || opts.now || Date.now();
    entries = Array.isArray(entries) ? entries : [];
    var months = monthsAvailable(entries, opts, now);
    var want = view.month || opts.month;
    var sel = null;
    months.forEach(function (m) { if (m.key === want) sel = m; });
    if (!sel) sel = months[0];
    var y = sel.year, mo = sel.month;
    var firstTs = new Date(y, mo - 1, 1).getTime();
    var nextMonthTs = new Date(y, mo, 1).getTime();
    var daysInMonth = new Date(y, mo, 0).getDate();
    var offset = (new Date(firstTs).getDay() + 7 - (opts.weekStartsOn || 0)) % 7;
    if (!opts.weekStartsOn || opts.weekStartsOn === 1) offset = (new Date(firstTs).getDay() + 6) % 7;
    var rowCount = Math.ceil((offset + daysInMonth) / 7);
    var nowD = new Date(now);
    var isCurrent = (y === nowD.getFullYear() && mo === nowD.getMonth() + 1);
    var today = dayStart(now);
    var elapsed = isCurrent ? nowD.getDate() : daysInMonth;

    var sum = new Map(), cnt = new Map();
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i], ts = num(opts.adapters.time(e));
      if (ts < firstTs || ts >= nextMonthTs) continue;
      if (!isExpense(e, opts)) continue;
      var ds = dayStart(ts);
      sum.set(ds, round2((sum.get(ds) || 0) + num(opts.adapters.amount(e))));
      cnt.set(ds, (cnt.get(ds) || 0) + 1);
    }

    var cols = WEEK_CN.map(function (l, idx) { return { key: String(idx), label: l }; });
    var rows = [], cells = [], values = [];
    var peak = { value: 0, ts: null };
    var days = 0, total = 0;
    for (var r = 0; r < rowCount; r++) {
      var ws = new Date(y, mo - 1, 1 + r * 7 - offset);
      rows.push({ key: String(r), label: (ws.getMonth() + 1) + '/' + ws.getDate() });
      for (var c = 0; c < 7; c++) {
        var dayOfMonth = r * 7 + c - offset + 1;
        if (dayOfMonth < 1 || dayOfMonth > daysInMonth) {
          cells.push({ r: r, c: c, ts: null, value: null, count: 0, level: 0, outside: true });
          continue;
        }
        var cts = new Date(y, mo - 1, dayOfMonth).getTime();
        var future = isCurrent && cts > today;
        var value = future ? null : (sum.get(cts) || 0);
        if (!future && value > 0) { days++; total += value; values.push(value); }
        if (!future && value > peak.value) peak = { value: value, ts: cts };
        cells.push({ r: r, c: c, day: dayOfMonth, ts: cts, value: value, count: future ? 0 : (cnt.get(cts) || 0), level: 0, future: future });
      }
    }
    var max = values.length ? Math.max.apply(null, values) : 0;
    cells.forEach(function (cell) {
      if (cell.outside || cell.future || !(cell.value > 0) || max <= 0) { cell.level = 0; return; }
      cell.level = Math.min(opts.levels, Math.max(1, Math.ceil(cell.value / max * opts.levels)));
    });

    var streak = 0, run = 0;
    cells.filter(function (c) { return !c.outside; }).sort(function (a, b) { return a.ts - b.ts; }).forEach(function (cell) {
      if (cell.future) { run = 0; return; }
      if (cell.value > 0) { run++; if (run > streak) streak = run; } else run = 0;
    });

    return {
      chartId: ID, kind: 'matrix', type: 'heat', unit: 'money',
      title: opts.title,
      sub: y + ' 年 ' + mo + ' 月 · ' + days + ' 天有记录',
      emptyText: opts.emptyText,
      period: { from: firstTs, to: nextMonthTs, days: daysInMonth },
      view: { month: sel.key },
      months: months.map(function (x) { return { key: x.key, label: x.label, full: x.full, selected: x.key === sel.key }; }),
      matrix: { cols: cols, rows: rows, cells: cells },
      meta: { month: sel.key, year: y, monthNo: mo, total: round2(total), days: days, daysInMonth: daysInMonth, span: elapsed, streak: streak, max: round2(max), peak: peak, empty: days === 0 }
    };
  }

  var BASE_CSS = [
    '.xbk-card{position:relative;display:flex;flex-direction:column;box-sizing:border-box;background:var(--card);border:1px solid var(--card-stroke);border-radius:var(--xbk-r,22px);padding:18px;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:var(--shadow);overflow:hidden;font-family:var(--font-main,"Microsoft YaHei","微软雅黑",system-ui,sans-serif);color:var(--text);text-align:left}',
    '.xbk-card *,.xbk-card *::before,.xbk-card *::after{box-sizing:border-box}',
    '.xbk-card button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:0}',
    '.xbk-card__corner{position:absolute;width:14px;height:14px;border:1.5px solid var(--primary);opacity:.5;pointer-events:none;transition:opacity .3s cubic-bezier(.4,0,.2,1)}',
    '.xbk-card__corner--tl{top:10px;left:10px;border-right:0;border-bottom:0}',
    '.xbk-card__corner--br{bottom:10px;right:10px;border-left:0;border-top:0}',
    '.xbk-card:hover .xbk-card__corner{opacity:1}',
    '.xbk-card__header{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-shrink:0}',
    '.xbk-card__title{display:flex;align-items:center;gap:8px;min-width:0}',
    '.xbk-card__icon{display:inline-flex;flex-shrink:0;opacity:.9}',
    '.xbk-card__title-text{font-size:15px;font-weight:500;letter-spacing:.02em;color:var(--text-muted);white-space:nowrap}',
    '.xbk-card__sub{font-size:12px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}',
    '.xbk-card__actions{display:flex;gap:6px;flex-shrink:0;align-items:center}',
    '.xbk-card__body{position:relative;flex:1;min-height:120px}',
    '.xbk-card__legend{display:flex;flex-wrap:wrap;gap:6px 16px;flex-shrink:0;margin-top:10px;padding-top:10px;border-top:1px dashed var(--card-stroke)}',
    '.xbk-card__axis{display:flex;flex-shrink:0;justify-content:space-between;margin-top:8px}',
    '.xbk-card__axis span{font-size:10px;color:var(--text-muted);font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.xbk-num{font-family:var(--font-hand,"KaiTi","楷体",STKaiti,serif);color:var(--handwritten);line-height:1;font-feature-settings:"tnum";font-variant-numeric:tabular-nums}',
    '.xbk-ctrl{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--text-muted);background:transparent;opacity:0;touch-action:manipulation;transition:opacity .2s,background-color .2s,color .2s}',
    '.xbk-card:hover .xbk-ctrl,.xbk-ctrl:focus-visible{opacity:1}',
    '.xbk-ctrl:hover{background:var(--bg-2);color:var(--primary)}',
    '.xbk-ctrl[aria-expanded="true"]{opacity:1;background:var(--bg-2);color:var(--primary)}',
    '.xbk-ctrl--text{width:auto;min-width:28px;padding:0 7px;font-size:12.5px;font-variant-numeric:tabular-nums}',
    '.xbk-ctrl-wrap{position:relative;display:flex}',
    '.xbk-menu{position:absolute;top:calc(100% + 6px);right:0;z-index:20;display:flex;flex-direction:column;gap:1px;padding:4px;min-width:34px;background:var(--card-solid);border-radius:10px;box-shadow:var(--shadow-strong);animation:xbkPop .18s cubic-bezier(.2,.8,.2,1);transform-origin:right top}',
    '.xbk-menu[hidden]{display:none}',
    '.xbk-menu button{width:100%;height:26px;border-radius:6px;font-size:12.5px;line-height:1;color:var(--text-muted);transition:background-color .16s,color .16s}',
    '.xbk-menu button:hover{background:var(--bg-2);color:var(--primary)}',
    '.xbk-menu button[aria-selected="true"]{background:var(--primary);color:var(--bg)}',
    '@keyframes xbkPop{from{opacity:0;transform:translateX(8px) scale(.97)}to{opacity:1;transform:none}}',
    '.xbk-tip{position:absolute;z-index:5;min-width:78px;padding:5px 8px;background:var(--tip-bg);border:1px solid var(--card-stroke);border-radius:5px;box-shadow:none;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);pointer-events:none;display:flex;flex-direction:column;align-items:flex-start;gap:1px;text-align:left;transform:translate(-50%,-100%);transition:opacity .15s}',
    '.xbk-tip[hidden]{display:none}',
    '.xbk-tip__date{font-size:11px;color:var(--text-muted);white-space:nowrap;align-self:stretch;padding-bottom:1px;margin-bottom:1px;border-bottom:1px solid var(--card-stroke)}',
    '.xbk-tip__row{display:flex;align-items:center;gap:5px;font-size:10.5px;line-height:1.45;white-space:nowrap}',
    '.xbk-tip__row--muted{color:var(--text-muted)}',
    '.xbk-tip__label{color:var(--text-muted);white-space:nowrap}',
    '.xbk-tip__val{margin-left:auto;font-size:11px;color:var(--handwritten);font-variant-numeric:tabular-nums}',
    '.xbk-swatch{width:9px;height:9px;border-radius:2px;flex-shrink:0;display:inline-block;background:var(--primary)}',
    '.xbk-legend-item{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted);white-space:nowrap}',
    '.xbk-legend-item--toggle{opacity:1;padding:2px 0;transition:opacity .18s}',
    '.xbk-legend-item--toggle.is-off{opacity:.4}',
    '.xbk-legend-item--toggle.is-off .xbk-swatch{background:transparent !important;box-shadow:inset 0 0 0 1px var(--text-muted)}',
    '.xbk-empty::after{content:attr(data-empty-text);position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;color:var(--text-muted);pointer-events:none}',
    '.xbk-visually-hidden{position:absolute!important;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}'
  ].join('\n');

  var CHART_CSS = [
    '@media (hover:none){.xbk-ctrl{opacity:1}}',
    '.xbk-heat .xbk-heat__split{display:flex;align-items:center;gap:28px;width:100%;height:100%;min-height:0}',
    '.xbk-heat .xbk-heat__grid-wrap{position:relative;flex:0 0 auto;width:min(54%,340px);display:flex;flex-direction:column;gap:5px}',
    '.xbk-heat .xbk-heat__head,.xbk-heat .xbk-heat__grid{display:grid;grid-template-columns:36px repeat(7,1fr);gap:4px}',
    '.xbk-heat .xbk-heat__head-lead{display:block}',
    '.xbk-heat .xbk-heat__head-col{font-size:10px;color:var(--text-muted);text-align:center;line-height:1}',
    '.xbk-heat .xbk-heat__row-label{display:flex;align-items:center;font-size:9.5px;color:var(--text-muted);font-variant-numeric:tabular-nums}',
    '.xbk-heat .xbk-heat__cell{aspect-ratio:1;border-radius:3px;background:var(--hint);transition:transform .14s,opacity .14s}',
    '.xbk-heat .xbk-heat__cell[data-level="1"]{background:var(--primary);opacity:.26}',
    '.xbk-heat .xbk-heat__cell[data-level="2"]{background:var(--primary);opacity:.48}',
    '.xbk-heat .xbk-heat__cell[data-level="3"]{background:var(--primary);opacity:.72}',
    '.xbk-heat .xbk-heat__cell[data-level="4"]{background:var(--primary);opacity:1}',
    '.xbk-heat .xbk-heat__cell.is-outside{background:transparent;box-shadow:none}',
    '.xbk-heat .xbk-heat__cell.is-future{background:transparent;box-shadow:inset 0 0 0 1px var(--card-stroke)}',
    '.xbk-heat .xbk-heat__cell:not(.is-outside):not(.is-future):hover{transform:scale(1.14)}',
    '.xbk-heat .xbk-heat__cell:focus-visible{outline:2px solid var(--primary);outline-offset:2px}',
    '.xbk-heat .xbk-heat__side{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;justify-content:center}',
    '.xbk-heat .xbk-heat__stats{display:flex;flex-direction:column;gap:14px}',
    '.xbk-heat .xbk-heat__stat{display:flex;align-items:baseline;gap:10px;min-width:0}',
    '.xbk-heat .xbk-heat__stat-num{flex-shrink:0;min-width:56px;font-size:28px;line-height:1;color:var(--handwritten);font-variant-numeric:tabular-nums;text-align:right}',
    '.xbk-heat .xbk-heat__stat-text{display:flex;flex-direction:column;gap:1px;min-width:0}',
    '.xbk-heat .xbk-heat__stat-label{font-size:11px;color:var(--text-muted);white-space:nowrap}',
    '.xbk-heat .xbk-heat__stat-sub{font-size:10px;color:var(--text-muted);opacity:.72;font-variant-numeric:tabular-nums;white-space:nowrap}'
  ].join('\n');

  function create(host, options) {
    if (typeof host === 'string') host = document.querySelector(host);
    if (!host) throw new Error('[XBK ' + ID + '] 挂载容器不存在');
    ensureStyle('base', BASE_CSS);
    ensureStyle(ID, CHART_CSS);

    var opts = deepMerge(defaults, options || {});
    var view = deepMerge({ month: opts.month }, opts.view || {});
    var entries = [], data = null, handlers = {}, listeners = [], destroyed = false, raf = 0, instance = null;

    function loadView() {
      if (!opts.behavior.persist) return;
      try { var raw = global.localStorage && global.localStorage.getItem(opts.state.key || ('xbk:' + ID)); if (raw) view = deepMerge(view, JSON.parse(raw)); } catch (_) { /* ignore */ }
    }
    function saveView() {
      if (!opts.behavior.persist) return;
      try { global.localStorage.setItem(opts.state.key || ('xbk:' + ID), JSON.stringify(view)); } catch (_) { /* ignore */ }
    }

    var root = el('section', 'xbk-card xbk-heat');
    root.setAttribute('data-xbk-id', ID);
    root.setAttribute('role', 'figure');
    root.style.setProperty('--xbk-r', (opts.radius || 22) + 'px');
    root.style.height = num(opts.height) ? opts.height + 'px' : '';
    root.style.minHeight = num(opts.height) ? opts.height + 'px' : '';
    applyTheme(root, opts.theme, opts.cssVars);
    host.appendChild(root);
    var cornerTl = el('span', 'xbk-card__corner xbk-card__corner--tl');
    var cornerBr = el('span', 'xbk-card__corner xbk-card__corner--br');
    if (opts.layout.showCorners) { root.appendChild(cornerTl); root.appendChild(cornerBr); }

    var head = el('div', 'xbk-card__header');
    var titleBox = el('div', 'xbk-card__title');
    var iconBox = el('span', 'xbk-card__icon');
    iconBox.innerHTML = '<svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (opts.icon || '') + '</svg>';
    var titleText = el('span', 'xbk-card__title-text', opts.title);
    var subText = el('span', 'xbk-card__sub', '');
    titleBox.appendChild(iconBox); titleBox.appendChild(titleText); titleBox.appendChild(subText);
    var actions = el('div', 'xbk-card__actions');
    head.appendChild(titleBox); head.appendChild(actions);
    root.appendChild(head);

    var body = el('div', 'xbk-card__body');
    var split = el('div', 'xbk-heat__split');
    var gridWrap = el('div', 'xbk-heat__grid-wrap');
    var headRow = el('div', 'xbk-heat__head');
    var grid = el('div', 'xbk-heat__grid');
    var tip = el('div', 'xbk-tip');
    tip.hidden = true;
    gridWrap.appendChild(headRow); gridWrap.appendChild(grid); gridWrap.appendChild(tip);
    var side = el('div', 'xbk-heat__side');
    var stats = el('div', 'xbk-heat__stats');
    side.appendChild(stats);
    split.appendChild(gridWrap); split.appendChild(side);
    body.appendChild(split); root.appendChild(body);

    var menuApi = null;
    function buildControl() {
      if (!opts.layout.showControls) return;
      var w = el('div', 'xbk-ctrl-wrap');
      var btn = el('button', 'xbk-ctrl xbk-ctrl--text');
      btn.type = 'button'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
      var label = el('span', '', '本月');
      btn.appendChild(label);
      var menu = el('div', 'xbk-menu');
      menu.setAttribute('role', 'listbox'); menu.hidden = true;
      w.appendChild(btn); w.appendChild(menu); actions.appendChild(w);
      function close() { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
      menuApi = { btn: btn, menu: menu, label: label, close: close };
      btn.addEventListener('click', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true'); });
      var docDown = function (ev) { if (!ev.target || !ev.target.closest || ev.target.closest('.xbk-ctrl-wrap')) return; close(); };
      var docKey = function (ev) { if (ev.key === 'Escape') close(); };
      document.addEventListener('pointerdown', docDown); document.addEventListener('keydown', docKey);
      listeners.push([document, 'pointerdown', docDown], [document, 'keydown', docKey]);
    }
    function setMonth(key) { view.month = String(key); saveView(); render(); emit('viewchange', { month: view.month }); return instance; }
    function setView(patch) { if (patch && patch.month) return setMonth(patch.month); return instance; }
    function setData(next) { entries = (Array.isArray(next) ? next : []).filter(function (e) { return e && typeof e === 'object'; }); render(); return instance; }
    function setChartData(cd) { if (!cd || !cd.matrix) throw new Error('[XBK ' + ID + '] setChartData 需要 matrix 结构'); data = cd; paint(cd); return instance; }
    function getMonths() { return data ? data.months.slice() : []; }

    function showTip(cell, cellEl) {
      if (!opts.behavior.tooltip) return;
      var d = new Date(cell.ts);
      var label = (d.getMonth() + 1) + '/' + d.getDate();
      tip.textContent = '';
      tip.appendChild(el('span', 'xbk-tip__date', label));
      var l1 = el('div', 'xbk-tip__row');
      l1.appendChild(el('span', 'xbk-tip__label', '用时'));
      l1.appendChild(el('span', 'xbk-tip__val', opts.format.value(cell.value || 0)));
      tip.appendChild(l1);
      var l2 = el('div', 'xbk-tip__row xbk-tip__row--muted');
      l2.appendChild(el('span', 'xbk-tip__label', '段数'));
      l2.appendChild(el('span', 'xbk-tip__val', String(cell.count || 0)));
      tip.appendChild(l2);
      tip.hidden = false;
      var wrapRect = gridWrap.getBoundingClientRect ? gridWrap.getBoundingClientRect() : null;
      var rect = cellEl.getBoundingClientRect ? cellEl.getBoundingClientRect() : null;
      if (wrapRect && rect && wrapRect.width) {
        var cx = rect.left - wrapRect.left + rect.width / 2;
        var cy = rect.top - wrapRect.top;
        var below = cy < (tip.offsetHeight || 60) + 6;
        tip.style.left = Math.max(64, Math.min(wrapRect.width - 64, cx)) + 'px';
        tip.style.transform = below ? 'translate(-50%,0)' : 'translate(-50%,-100%)';
        tip.style.top = (below ? (rect.bottom - wrapRect.top + 6) : Math.max(0, cy - 6)) + 'px';
      } else {
        tip.style.left = '50%'; tip.style.top = '0'; tip.style.transform = 'translate(-50%,0)';
      }
      emit('hover', { cell: cell, data: data });
    }
    function hideTip() { tip.hidden = true; emit('leave', null); }

    function paint(d) {
      if (!d || destroyed) return;
      data = d;
      headRow.textContent = '';
      headRow.appendChild(el('span', 'xbk-heat__head-lead'));
      d.matrix.cols.forEach(function (c) { headRow.appendChild(el('span', 'xbk-heat__head-col', c.label)); });

      grid.textContent = '';
      var byRow = new Map();
      d.matrix.cells.forEach(function (c) { if (!byRow.has(c.r)) byRow.set(c.r, []); byRow.get(c.r).push(c); });
      d.matrix.rows.forEach(function (row, ri) {
        grid.appendChild(el('span', 'xbk-heat__row-label', row.label));
        (byRow.get(ri) || []).forEach(function (cell) {
          var cellEl = el('span', 'xbk-heat__cell');
          cellEl.setAttribute('data-level', String(cell.level));
          if (cell.outside) {
            cellEl.classList.add('is-outside');
            cellEl.setAttribute('aria-hidden', 'true');
            grid.appendChild(cellEl);
            return;
          }
          cellEl.setAttribute('data-ts', String(cell.ts));
          var dd = new Date(cell.ts);
          var md = (dd.getMonth() + 1) + '/' + dd.getDate();
          if (cell.future) {
            cellEl.classList.add('is-future');
            cellEl.setAttribute('aria-label', md + '：还没到');
            grid.appendChild(cellEl);
            return;
          }
          cellEl.setAttribute('role', 'img');
          cellEl.setAttribute('tabindex', '0');
          cellEl.setAttribute('aria-label', md + '：' + opts.format.value(cell.value || 0) + ' · ' + cell.count + ' 段');
          cellEl.addEventListener('pointerenter', function () { showTip(cell, cellEl); });
          cellEl.addEventListener('pointerleave', hideTip);
          cellEl.addEventListener('focus', function () { showTip(cell, cellEl); });
          cellEl.addEventListener('blur', hideTip);
          cellEl.addEventListener('click', function () { emit('click', { cell: cell, data: d }); });
          grid.appendChild(cellEl);
        });
      });

      var m = d.meta;
      stats.textContent = '';
      if (opts.showStats) {
        (opts.stats || []).forEach(function (key) {
          var stat = el('div', 'xbk-heat__stat');
          var numEl = el('span', 'xbk-num xbk-heat__stat-num');
          var text = el('span', 'xbk-heat__stat-text');
          if (key === 'days') {
            numEl.textContent = String(m.days);
            text.appendChild(el('span', 'xbk-heat__stat-label', opts.labels.days));
            text.appendChild(el('span', 'xbk-heat__stat-sub', ' / ' + m.span));
          } else if (key === 'streak') {
            numEl.textContent = String(m.streak);
            text.appendChild(el('span', 'xbk-heat__stat-label', opts.labels.streak));
            text.appendChild(el('span', 'xbk-heat__stat-sub', opts.labels.day));
          } else if (key === 'peak') {
            var pk = m.peak && m.peak.ts != null ? new Date(m.peak.ts) : null;
            numEl.textContent = pk ? opts.format.value(m.peak.value) : '0';
            text.appendChild(el('span', 'xbk-heat__stat-label', opts.labels.peak));
            text.appendChild(el('span', 'xbk-heat__stat-sub', pk ? (pk.getMonth() + 1) + '/' + pk.getDate() : opts.labels.noData));
          }
          stat.appendChild(numEl); stat.appendChild(text);
          stats.appendChild(stat);
        });
      }
      side.style.display = opts.showStats ? '' : 'none';

      subText.textContent = opts.subtitle || d.sub;
      titleText.textContent = opts.title;
      root.setAttribute('aria-label', opts.title + '：' + d.meta.year + ' 年 ' + d.meta.monthNo + ' 月，' + d.meta.days + ' 天有记录');
      if (menuApi) {
        var cur = (d.months || []).filter(function (x) { return x.selected; })[0];
        menuApi.label.textContent = cur ? cur.label : (m.monthNo + '月');
        menuApi.btn.setAttribute('aria-label', (cur ? cur.full : '月份') + '，点击展开');
        menuApi.menu.textContent = '';
        (d.months || []).forEach(function (item) {
          var it = el('button', '', item.label);
          it.type = 'button'; it.setAttribute('role', 'option'); it.setAttribute('data-month', item.key);
          it.setAttribute('aria-selected', item.selected ? 'true' : 'false');
          it.setAttribute('aria-label', item.full);
          it.addEventListener('click', function () { menuApi.close(); setMonth(item.key); });
          menuApi.menu.appendChild(it);
        });
      }
    }
    function on(name, fn) { (handlers[name] || (handlers[name] = [])).push(fn); return instance; }
    function off(name, fn) { var l = handlers[name]; if (!l) return instance; handlers[name] = fn ? l.filter(function (f) { return f !== fn; }) : []; return instance; }
    function emit(name, payload) { (handlers[name] || []).slice().forEach(function (fn) { try { fn(payload); } catch (e) { setTimeout(function () { throw e; }); } }); }
    function render() {
      if (destroyed) return;
      var d = buildData(entries, view, deepMerge(opts, {}), opts.now);
      paint(d); emit('render', d); if (d.meta.empty) emit('empty', d);
    }
    function setOptions(patch) {
      opts = deepMerge(opts, patch || {});
      applyTheme(root, opts.theme, opts.cssVars);
      root.style.height = num(opts.height) ? opts.height + 'px' : '';
      root.style.minHeight = num(opts.height) ? opts.height + 'px' : '';
      titleText.textContent = opts.title;
      iconBox.innerHTML = '<svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (opts.icon || '') + '</svg>';
      subText.style.display = opts.layout.showSub ? '' : 'none';
      render(); return instance;
    }
    var ro = null;
    function onResize() { if (destroyed) return; if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(function () { raf = 0; render(); }); }
    if (opts.behavior.responsive && typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(onResize); ro.observe(host); }
    else if (typeof window !== 'undefined') { window.addEventListener('resize', onResize); listeners.push([window, 'resize', onResize]); }
    function destroy() {
      if (destroyed) return; destroyed = true;
      if (host.__xbkInstance === instance) host.__xbkInstance = null;
      if (ro) ro.disconnect(); if (raf) cancelAnimationFrame(raf);
      listeners.forEach(function (l) { try { l[0].removeEventListener(l[1], l[2]); } catch (_) { /* ignore */ } });
      listeners = []; emit('destroy', null);
      if (root.parentNode) root.parentNode.removeChild(root);
      handlers = {};
    }

    loadView(); buildControl();
    instance = {
      id: ID, el: root, host: host, render: render, setData: setData, setChartData: setChartData,
      getData: function () { return data; }, getView: function () { return deepMerge({}, view); }, setView: setView,
      setMonth: setMonth, getMonths: getMonths, setOptions: setOptions, resize: render,
      toSVG: function () { return ''; }, destroy: destroy, on: on, off: off, emit: emit,
      getConfig: function () { return deepMerge(opts, {}); }
    };
    var d0 = opts.data;
    if (d0 && d0.chartData) setChartData(d0.chartData); else setData(Array.isArray(d0) ? d0 : (d0 && d0.entries) || []);
    return instance;
  }

  function autoMount(scope) {
    if (typeof document === 'undefined') return [];
    var root = scope || document;
    var nodes = root.querySelectorAll ? root.querySelectorAll('[data-xbk-chart="' + ID + '"]') : [];
    var out = [];
    Array.prototype.forEach.call(nodes, function (node) {
      if (node.__xbkInstance) { out.push(node.__xbkInstance); return; }
      var opts = {};
      if (node.getAttribute('data-options')) { try { opts = JSON.parse(node.getAttribute('data-options')); } catch (e) { if (global.console) console.warn('[XBK ' + ID + '] data-options 解析失败', e); } }
      if (node.hasAttribute('data-demo') && global.XBK_DEMO && global.XBK_DEMO.entries) opts.data = { entries: global.XBK_DEMO.entries };
      if (node.hasAttribute('data-height')) opts.height = Number(node.getAttribute('data-height'));
      if (node.hasAttribute('data-theme')) opts.theme = node.getAttribute('data-theme');
      node.__xbkInstance = create(node, opts);
      out.push(node.__xbkInstance);
    });
    return out;
  }

  return { id: ID, version: '1.0.0', defaults: defaults, themes: THEMES, THEMES: THEMES, create: create, autoMount: autoMount, buildData: buildData, monthsAvailable: monthsAvailable, deepMerge: deepMerge };
});
