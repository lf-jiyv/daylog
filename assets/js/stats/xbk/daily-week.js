/*! XBK chart kit · daily-week.js — 本周支出（本周 / 上周 / 同星期几历史均值）
 * =============================================================================
 * 依赖：无。单文件。命名空间：window.XBKCharts.dailyWeek
 * data：entries[] | { entries } | { chartData }
 *
 * 口径
 *   本周 = 最近 7 天（含今天），逐日支出合计
 *   上周 = 再往前 7 天
 *   均值 = 每个点取「历史上同一个星期几」的支出均值；没有记账的那天按 0 计入
 *
 * 专有 options
 *   days: 7                  只支持 7（横轴标签按天）
 *   showPrev: true
 *   showAvg: true
 *   area: true
 *   curve: 'linear' | 'smooth'
 *   showPeak: true           本周峰值点
 *   pad: 12
 *   colors: { week, prev, avg }
 *   labels: { week:'本周', prev:'上周', avg:'均值' }
 *
 * 专有 API
 *   getSummary()   { weekTotal, prevTotal, avgTotal, peak, deltaPct }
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
  var ID = 'dailyWeek';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var uid = 0;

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
  function svgEl(tag, attrs) { var n = document.createElementNS(SVG_NS, tag), k; for (k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]); return n; }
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
  function smoothPath(pts) {
    if (!pts.length) return '';
    if (pts.length === 1) return 'M' + pts[0].x.toFixed(1) + ',' + pts[0].y.toFixed(1);
    if (pts.length === 2) return 'M' + pts[0].x.toFixed(1) + ',' + pts[0].y.toFixed(1) + ' L' + pts[1].x.toFixed(1) + ',' + pts[1].y.toFixed(1);
    var T = 0.55, d = 'M' + pts[0].x.toFixed(1) + ',' + pts[0].y.toFixed(1);
    for (var k = 0; k < pts.length - 1; k++) {
      var p0 = pts[k - 1] || pts[k], p1 = pts[k], p2 = pts[k + 1], p3 = pts[k + 2] || p2;
      var c1x = p1.x + (p2.x - p0.x) / 6 * T, c2x = p2.x - (p3.x - p1.x) / 6 * T;
      var c1y = p1.y + (p2.y - p0.y) / 6 * T, c2y = p2.y - (p3.y - p1.y) / 6 * T;
      var loY = Math.min(p1.y, p2.y), hiY = Math.max(p1.y, p2.y);
      c1y = Math.min(hiY, Math.max(loY, c1y)); c2y = Math.min(hiY, Math.max(loY, c2y));
      d += ' C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ',' + c2y.toFixed(1) + ' ' + p2.x.toFixed(1) + ',' + p2.y.toFixed(1);
    }
    return d;
  }

  var defaults = {
    id: ID,
    title: '本周支出',
    icon: '<path d="M2.2 11.4 6 7.2l2.6 2.4 5-5.4"/><path d="M10.2 4.2h3.6v3.6"/>',
    subtitle: '',
    height: 240,
    theme: 'ledger',
    emptyText: '最近 7 天还没有支出',
    days: 7,
    showPrev: true,
    showAvg: true,
    area: true,
    curve: 'linear',
    showPeak: true,
    pad: 12,
    colors: { week: 'var(--primary)', prev: 'var(--accent-2)', avg: 'var(--mean)' },
    now: null,
    layout: { showTitle: true, showSub: true, showLegend: true, showCorners: true },
    behavior: { tooltip: true, animation: true, responsive: true, persist: false, click: true },
    state: { key: 'xbk:dailyWeek' },
    format: {
      value: function (v) { return String(Math.round(num(v))); },
      money: function (v) { return '¥' + num(v).toFixed(2); }
    },
    labels: { week: '本周', prev: '上周', avg: '均值', total: '本周合计' },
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

  function buildData(entries, view, options, now) {
    var opts = deepMerge(defaults, options || {});
    now = now || opts.now || Date.now();
    entries = Array.isArray(entries) ? entries : [];
    var today = dayStart(now);
    var days = Number(opts.days) === 30 ? 30 : 7;
    var dayTotals = new Map();
    var byDay = new Map();
    entries.forEach(function (e) {
      var raw = opts.adapters.direction(e);
      if ((opts.directionMap[raw] || raw) !== 'expense') return;
      if (opts.adapters.isTransfer(e)) return;
      var ts = num(opts.adapters.time(e));
      var ds = dayStart(ts);
      byDay.set(ds, round2((byDay.get(ds) || 0) + num(opts.adapters.amount(e))));
    });
    var week = [], prev = [], avg = [];
    for (var i = days - 1; i >= 0; i--) {
      var ds = today - i * 86400000;
      week.push({ from: ds, total: byDay.get(ds) || 0 });
    }
    for (var j = days * 2 - 1; j >= days; j--) {
      var ps = today - j * 86400000;
      prev.push({ from: ps, total: byDay.get(ps) || 0 });
    }
    week.forEach(function (d) {
      var dow = new Date(d.from).getDay();
      var weekStart = today - (days - 1) * 86400000;
      var sum = 0, cnt = 0;
      var keys = Array.from(byDay.keys());
      var oldest = keys.length ? Math.min.apply(null, keys) : today;
      if (oldest >= weekStart) { avg.push({ from: d.from, total: 0 }); return; }
      for (var t = oldest; t < weekStart; t += 86400000) {
        if (new Date(t).getDay() === dow) { sum += byDay.get(t) || 0; cnt++; }
      }
      avg.push({ from: d.from, total: cnt ? round2(sum / cnt) : 0 });
    });
    var series = [
      { key: 'week', label: opts.labels.week, color: opts.colors.week, dash: null, visible: true, points: week.map(function (d, i) { return { x: i, y: d.total }; }) }
    ];
    if (opts.showPrev) series.push({ key: 'prev', label: opts.labels.prev, color: opts.colors.prev, dash: '4 3', visible: true, points: prev.map(function (d, i) { return { x: i, y: d.total }; }) });
    if (opts.showAvg) series.push({ key: 'avg', label: opts.labels.avg, color: opts.colors.avg, dash: '5 4', visible: true, points: avg.map(function (d, i) { return { x: i, y: d.total }; }) });
    var vals = [];
    series.forEach(function (s) { s.points.forEach(function (p) { vals.push(p.y); }); });
    var peakVal = Math.max.apply(null, vals.concat([1]));
    var weekTotal = week.reduce(function (a, d) { return a + d.total; }, 0);
    var prevTotal = prev.reduce(function (a, d) { return a + d.total; }, 0);
    var avgTotal = avg.reduce(function (a, d) { return a + d.total; }, 0);
    var peak = { value: 0, from: null };
    week.forEach(function (d) { if (d.total > peak.value) peak = { value: d.total, from: d.from }; });
    var peakIdx = 0;
    week.forEach(function (d, i) { if (d.total > week[peakIdx].total) peakIdx = i; });
    return {
      chartId: ID, kind: 'series', type: 'area-line', unit: 'money',
      title: opts.title,
      sub: opts.labels.total + ' ' + opts.format.value(weekTotal) + (prevTotal > 0 ? ' · 较上期 ' + (weekTotal >= prevTotal ? '+' : '') + Math.round((weekTotal - prevTotal) / prevTotal * 100) + '%' : ''),
      emptyText: opts.emptyText,
      period: { from: today - (days - 1) * 86400000, to: today + 86400000, days: days },
      view: { days: days },
      axis: {
        x: week.map(function (d, i) {
          var dt = new Date(d.from);
          var label = (dt.getMonth() + 1) + '/' + dt.getDate();
          var axisLabel = days <= 7 || i === 0 || i === days - 1 || i % 5 === 0 ? label : '';
          return { key: String(i), label: label, axisLabel: axisLabel, ts: d.from };
        }),
        y: { min: 0, max: peakVal, unit: 'money' }
      },
      series: series,
      rows: week.map(function (d, i) { return { from: d.from, total: d.total, prev: prev[i].total, avg: avg[i].total }; }),
      meta: {
        weekTotal: round2(weekTotal), prevTotal: round2(prevTotal), avgTotal: round2(avgTotal),
        peak: peak, peakIndex: peakIdx, deltaPct: prevTotal > 0 ? round2((weekTotal - prevTotal) / prevTotal * 100) : null,
        empty: week.every(function (d) { return d.total === 0; })
      }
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
    '.xbk-dw .xbk-dw__flow{position:relative;width:100%;height:100%;min-height:120px;cursor:crosshair;touch-action:pan-y;user-select:none;-webkit-user-select:none}',
    '.xbk-dw .xbk-dw__flow svg{display:block;width:100%;height:100%;color:var(--primary);overflow:visible}',
    '.xbk-dw .xbk-dw__flow.is-empty svg{opacity:.25}',
    '.xbk-dw .xbk-dw__axis{display:flex;justify-content:space-between;padding:0 2px;font-size:12px;color:var(--text-muted);flex-shrink:0;margin-top:10px}',
    '.xbk-dw .xbk-dw__axis span{flex:0 0 auto;text-align:center;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.xbk-dw .xbk-dw__line-week{transition:stroke-width .22s cubic-bezier(.2,.8,.2,1)}',
    '.xbk-dw .xbk-dw__flow.is-hot .xbk-dw__line-week{stroke-width:2.6}'
  ].join('\n');

  function create(host, options) {
    if (typeof host === 'string') host = document.querySelector(host);
    if (!host) throw new Error('[XBK ' + ID + '] 挂载容器不存在');
    ensureStyle('base', BASE_CSS);
    ensureStyle(ID, CHART_CSS);

    var opts = deepMerge(defaults, options || {});
    var entries = [], data = null, handlers = {}, listeners = [], geom = null, destroyed = false, raf = 0, instance = null;
    var gid = 'xbk-dw-grad-' + (++uid);

    var root = el('section', 'xbk-card xbk-dw');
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
    head.appendChild(titleBox); head.appendChild(el('div', 'xbk-card__actions'));
    root.appendChild(head);

    var body = el('div', 'xbk-card__body');
    var flow = el('div', 'xbk-dw__flow');
    flow.tabIndex = 0;
    var svg = svgEl('svg', { viewBox: '0 0 600 200', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    var defs = svgEl('defs', {});
    var grad = svgEl('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
    grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': 'currentColor', 'stop-opacity': '0.30' }));
    grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': 'currentColor', 'stop-opacity': '0' }));
    defs.appendChild(grad); svg.appendChild(defs);
    var gGrid = svgEl('g', {});
    var gArea = svgEl('g', {});
    var gLines = svgEl('g', {});
    var gPeak = svgEl('g', {});
    var guide = svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 200, stroke: 'currentColor', 'stroke-width': 1, opacity: 0 });
    var gDots = svgEl('g', {});
    svg.appendChild(gGrid); svg.appendChild(gArea); svg.appendChild(gLines); svg.appendChild(gPeak); svg.appendChild(guide); svg.appendChild(gDots);
    var tip = el('div', 'xbk-tip');
    tip.hidden = true;
    var tipDate = el('span', 'xbk-tip__date');
    var tipRows = el('div', '');
    tipRows.style.display = 'flex'; tipRows.style.flexDirection = 'column'; tipRows.style.gap = '2px'; tipRows.style.marginTop = '3px';
    tip.appendChild(tipDate); tip.appendChild(tipRows);
    flow.appendChild(svg); flow.appendChild(tip);
    body.appendChild(flow);
    var axis = el('div', 'xbk-dw__axis');
    var legend = el('div', 'xbk-card__legend');
    root.appendChild(body); root.appendChild(axis); root.appendChild(legend);

    function setData(next) { entries = (Array.isArray(next) ? next : []).filter(function (e) { return e && typeof e === 'object'; }); render(); return instance; }
    function setChartData(cd) { if (!cd || !cd.series) throw new Error('[XBK ' + ID + '] setChartData 需要 series 结构'); data = cd; paint(cd); return instance; }
    function getSummary() { return data ? data.meta : null; }
    function indexAt(clientX) {
      var rect = flow.getBoundingClientRect ? flow.getBoundingClientRect() : null;
      if (!rect || !rect.width) return 0;
      var last = geom && geom.n > 1 ? geom.n - 1 : 6;
      return Math.round(Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * last);
    }
    function showHover(i) {
      if (!geom || !data || !opts.behavior.tooltip) return;
      i = Math.max(0, Math.min((geom.n || 7) - 1, i));
      var x = geom.xAt(i).toFixed(1);
      guide.setAttribute('x1', x); guide.setAttribute('x2', x); guide.style.opacity = '0.35';
      gDots.textContent = '';
      data.series.forEach(function (s) {
        gDots.appendChild(svgEl('circle', { cx: x, cy: geom.yAt(s.points[i].y).toFixed(1), r: 3.4, fill: s.color }));
      });
      tipDate.textContent = data.axis.x[i].label;
      tipRows.textContent = '';
      data.series.forEach(function (s) {
        var line = el('div', 'xbk-tip__row');
        var sw = el('span', 'xbk-swatch'); sw.style.background = s.color;
        line.appendChild(sw);
        line.appendChild(el('span', 'xbk-tip__label', s.label));
        line.appendChild(el('span', 'xbk-tip__val', opts.format.value(s.points[i].y)));
        tipRows.appendChild(line);
      });
      var w = flow.clientWidth || 600;
      tip.style.left = Math.max(70, Math.min(w - 70, geom.xAt(i) / geom.W * w)) + 'px';
      tip.style.top = Math.min((tip.offsetHeight || 70) + 8, Math.max(8, (flow.clientHeight || 180) - 20)) + 'px';
      tip.hidden = false;
      flow.classList.add('is-hot');
      emit('hover', { index: i, row: data.rows[i], data: data });
    }
    function hideHover() { guide.style.opacity = '0'; gDots.textContent = ''; tip.hidden = true; flow.classList.remove('is-hot'); }

    var W = 600, H = 200;
    function paint(d) {
      if (!d || destroyed) return;
      data = d;
      var n = d.axis.x.length, maxVal = d.axis.y.max || 1, PAD = opts.pad;
      var xAt = function (i) { return n <= 1 ? W / 2 : (i / (n - 1)) * W; };
      var yAt = function (v) { return H - PAD - (Math.max(0, v) / maxVal) * (H - PAD * 2); };
      geom = { W: W, H: H, n: n, xAt: xAt, yAt: yAt };

      flow.classList.toggle('is-empty', !!d.meta.empty);
      flow.classList.toggle('xbk-empty', !!d.meta.empty);
      if (d.meta.empty) flow.setAttribute('data-empty-text', opts.emptyText);
      else flow.removeAttribute('data-empty-text');

      gGrid.textContent = '';
      [0.25, 0.5, 0.75, 1].forEach(function (t) {
        var y = (H - PAD - t * (H - PAD * 2)).toFixed(1);
        gGrid.appendChild(svgEl('line', { x1: 0, x2: W, y1: y, y2: y, stroke: 'currentColor', 'stroke-opacity': '0.07' }));
      });

      var pathOf = function (s) {
        var pts = s.points.map(function (p) { return { x: xAt(p.x), y: yAt(p.y) }; });
        return opts.curve === 'smooth' ? smoothPath(pts) : pts.map(function (p, i) { return (i ? 'L' : 'M') + p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');
      };
      gArea.textContent = ''; gLines.textContent = ''; gPeak.textContent = ''; gDots.textContent = '';
      var weekSeries = d.series[0];
      var weekPath = pathOf(weekSeries);
      if (opts.area && weekPath) {
        gArea.appendChild(svgEl('path', { d: weekPath + ' L' + W + ',' + H + ' L0,' + H + ' Z', fill: 'url(#' + gid + ')', stroke: 'none' }));
      }
      d.series.forEach(function (s) {
        var path = pathOf(s);
        if (!path) return;
        var pathEl = svgEl('path', { d: path, fill: 'none', stroke: s.color, 'stroke-width': s.key === 'week' ? 2 : 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'data-series': s.key });
        if (s.dash) pathEl.setAttribute('stroke-dasharray', s.dash);
        if (s.key === 'week') pathEl.setAttribute('class', 'xbk-dw__line-week');
        if (s.key !== 'week') pathEl.setAttribute('opacity', '0.7');
        gLines.appendChild(pathEl);
      });
      if (opts.showPeak && d.meta.peak && d.meta.peak.from != null && d.meta.peak.value > 0) {
        var pi = d.meta.peakIndex;
        gPeak.appendChild(svgEl('circle', { cx: xAt(pi).toFixed(1), cy: yAt(d.meta.peak.value).toFixed(1), r: 4, fill: opts.colors.week }));
      }

      axis.textContent = '';
      d.axis.x.forEach(function (x) {
        if (x.axisLabel) axis.appendChild(el('span', '', x.axisLabel));
      });

      legend.textContent = '';
      if (opts.layout.showLegend) {
        d.series.forEach(function (s) {
          var item = el('span', 'xbk-legend-item');
          var sw = el('span', 'xbk-swatch'); sw.style.background = s.color;
          if (s.dash) { var mask = 'repeating-linear-gradient(to right,#000 0 3px,transparent 3px 5px)'; sw.style.maskImage = mask; sw.style.webkitMaskImage = mask; }
          item.appendChild(sw);
          item.appendChild(el('span', '', s.label));
          item.appendChild(el('span', 'xbk-num', opts.format.value(s.points.reduce(function (a, p) { return a + p.y; }, 0))));
          legend.appendChild(item);
        });
      }
      legend.style.display = opts.layout.showLegend ? '' : 'none';

      subText.textContent = opts.subtitle || d.sub;
      titleText.textContent = opts.title;
      root.setAttribute('aria-label', opts.title + '：合计 ' + opts.format.value(d.meta.weekTotal));
      hideHover();
    }
    function listen(t, ty, fn) { t.addEventListener(ty, fn); listeners.push([t, ty, fn]); }
    listen(flow, 'pointermove', function (ev) { showHover(indexAt(ev.clientX)); });
    listen(flow, 'pointerleave', hideHover);
    listen(flow, 'click', function (ev) { emit('click', { index: indexAt(ev.clientX), data: data }); });

    function on(name, fn) { (handlers[name] || (handlers[name] = [])).push(fn); return instance; }
    function off(name, fn) { var l = handlers[name]; if (!l) return instance; handlers[name] = fn ? l.filter(function (f) { return f !== fn; }) : []; return instance; }
    function emit(name, payload) { (handlers[name] || []).slice().forEach(function (fn) { try { fn(payload); } catch (e) { setTimeout(function () { throw e; }); } }); }
    function render() {
      if (destroyed) return;
      var d = buildData(entries, {}, opts, opts.now);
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

    instance = {
      id: ID, el: root, host: host, render: render, setData: setData, setChartData: setChartData,
      getData: function () { return data; }, getView: function () { return {}; }, setView: function () { return instance; },
      getSummary: getSummary, setOptions: setOptions, resize: render,
      toSVG: function () { return svg.outerHTML; }, destroy: destroy, on: on, off: off, emit: emit,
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

  return { id: ID, version: '1.0.0', defaults: defaults, themes: THEMES, THEMES: THEMES, create: create, autoMount: autoMount, buildData: buildData, deepMerge: deepMerge };
});
