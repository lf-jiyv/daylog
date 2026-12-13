/*! XBK chart kit · category.js — 分类占比（环形 + 可滚动明细 / 悬停高亮 / 区间切换）
 * =============================================================================
 * 依赖：无。单文件。命名空间：window.XBKCharts.category
 * data：entries[] | { entries } | { chartData }
 *
 * 专有 options
 *   range: 30                        默认统计天数
 *   ranges: [7, 30, 90]              可选区间（空数组 = 隐藏控件）
 *   limit: 0                         只展示前 N 类，其余合并为「其他」（0 = 全部）
 *   otherLabel: '其他'
 *   colors: ['var(--accent)', ...]   分类色轮（未在 categoryColors 里命中的分类循环取色）
 *   categoryColors: { 餐食:'var(--accent)', ... }
 *   donut: { radius:38, width:13, gap:1.1 }
 *   showList: true
 *
 * 专有 API
 *   setRange(days) / setData(entries) / highlight(key|null)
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
  var ID = 'category';
  var SVG_NS = 'http://www.w3.org/2000/svg';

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

  var defaults = {
    id: ID,
    title: '分类占比',
    icon: '<circle cx="8" cy="8" r="5.6"/><path d="M8 2.4a5.6 5.6 0 0 1 0 11.2 2.8 2.8 0 0 1 0-5.6 2.8 2.8 0 0 0 0-5.6Z"/>',
    subtitle: '',
    height: 316,
    theme: 'ledger',
    emptyText: '这段时间还没有支出',
    range: 30,
    ranges: [7, 30, 90],
    limit: 0,
    otherLabel: '其他',
    colors: ['var(--accent)', 'var(--primary)', 'var(--accent-3)', 'var(--mean)', 'var(--accent-2)', 'var(--primary-2)', 'var(--handwritten)', 'var(--text-muted)'],
    categoryColors: { '餐食': 'var(--accent)', '生活': 'var(--primary)', '出行': 'var(--accent-3)', '月费': 'var(--mean)', '奢侈品': 'var(--accent-2)', '特殊': 'var(--primary-2)', '其他': 'var(--mean)', '工资': 'var(--primary)', '利息': 'var(--accent-3)' },
    donut: { radius: 38, width: 13, gap: 1.1 },
    showList: true,
    now: null,
    layout: { showTitle: true, showSub: true, showControls: true, showCorners: true },
    behavior: { tooltip: false, animation: true, responsive: true, persist: false, click: true },
    state: { key: 'xbk:category' },
    format: {
      value: function (v) { return String(Math.round(num(v))); },
      percent: function (v) { return Math.round(num(v)) + '%'; }
    },
    cssVars: null,
    data: null,
    view: null,
    adapters: {
      time: function (e) { return e.timestamp; },
      amount: function (e) { return e.amount; },
      direction: function (e) { return e.direction; },
      category: function (e) { return e.category || '其他'; },
      isTransfer: function (e) { return e.isTransfer === true; }
    },
    directionMap: { '支出': 'expense', '收入': 'income', 'expense': 'expense', 'income': 'income' }
  };

  function defaultView(opts) { return { range: opts.range }; }

  function buildData(entries, view, options, now) {
    var opts = deepMerge(defaults, options || {});
    view = deepMerge(defaultView(opts), view || {});
    now = now || opts.now || Date.now();
    entries = Array.isArray(entries) ? entries : [];
    var days = (opts.ranges && opts.ranges.indexOf(Number(view.range)) >= 0) ? Number(view.range) : opts.range;
    var from = opts.from != null ? opts.from : now - days * 86400000;
    var to = opts.to != null ? opts.to : Infinity;
    var map = new Map(), cnt = new Map();
    var matched = 0;
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i], ts = num(opts.adapters.time(e));
      if (ts < from || (to !== Infinity && ts >= to)) continue;
      if (opts.adapters.isTransfer(e)) continue;
      var rawDir = opts.adapters.direction(e);
      if ((opts.directionMap[rawDir] || rawDir) !== 'expense') continue;
      var cat = String(opts.adapters.category(e));
      map.set(cat, round2((map.get(cat) || 0) + num(opts.adapters.amount(e))));
      cnt.set(cat, (cnt.get(cat) || 0) + 1);
      matched++;
    }
    var total = 0;
    map.forEach(function (v) { total += v; });
    var parts = Array.from(map.entries()).map(function (pair) {
      var cat = pair[0], value = pair[1];
      return {
        key: cat, label: cat, value: value, count: cnt.get(cat) || 0,
        pct: total > 0 ? (value / total) * 100 : 0,
        color: opts.categoryColors[cat] || opts.colors[Array.from(map.keys()).indexOf(cat) % opts.colors.length]
      };
    }).sort(function (a, b) { return b.value - a.value || a.label.localeCompare(b.label); });

    if (opts.limit > 0 && parts.length > opts.limit) {
      var head = parts.slice(0, opts.limit);
      var rest = parts.slice(opts.limit);
      var restValue = 0, restCount = 0;
      rest.forEach(function (p) { restValue += p.value; restCount += p.count; });
      head.push({ key: '__other', label: opts.otherLabel, value: round2(restValue), count: restCount, pct: total > 0 ? restValue / total * 100 : 0, color: 'var(--mean)' });
      parts = head;
    }

    return {
      chartId: ID, kind: 'parts', type: 'donut', unit: 'money',
      title: opts.title, sub: days + ' 天 · ' + parts.length + ' 类', emptyText: opts.emptyText,
      period: { from: from, to: opts.to != null ? to : now, days: days, label: days + ' 天' },
      view: { range: days },
      parts: parts, total: round2(total),
      meta: { total: round2(total), count: matched, parts: parts.length, empty: parts.length === 0 || total <= 0 }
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
    '.xbk-cat .xbk-cat__split{display:flex;align-items:stretch;gap:20px;width:100%;height:100%;min-height:0}',
    '.xbk-cat .xbk-cat__ring{position:relative;flex:0 0 42%;min-width:0;display:flex;align-items:center;justify-content:center}',
    '.xbk-cat .xbk-cat__svg{display:block;width:auto;height:100%;max-height:200px;aspect-ratio:1;overflow:visible}',
    '.xbk-cat .xbk-cat__track{stroke:var(--hint)}',
    '.xbk-cat .xbk-cat__seg{transition:opacity .2s cubic-bezier(.4,0,.2,1)}',
    '.xbk-cat .xbk-cat__seg.is-dim{opacity:.18}',
    '.xbk-cat .xbk-cat__center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;pointer-events:none}',
    '.xbk-cat .xbk-cat__total{font-size:26px;color:var(--handwritten);line-height:1;font-variant-numeric:tabular-nums}',
    '.xbk-cat .xbk-cat__center-label{font-size:11px;color:var(--text-muted);white-space:nowrap}',
    '.xbk-cat .xbk-cat__ring.is-empty .xbk-cat__svg{opacity:.25}',
    '.xbk-cat .xbk-cat__ring.is-empty .xbk-cat__center{opacity:.35}',
    '.xbk-cat .xbk-cat__ring.is-empty::after{content:attr(data-empty-text);position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;color:var(--text-muted);pointer-events:none}',
    '.xbk-cat .xbk-cat__list{flex:1 1 auto;min-width:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:1px;padding-right:6px;scrollbar-width:thin;scrollbar-color:var(--scroll-dash) transparent}',
    '.xbk-cat .xbk-cat__list::-webkit-scrollbar{width:8px}',
    '.xbk-cat .xbk-cat__list::-webkit-scrollbar-thumb{background-color:transparent;background-image:repeating-linear-gradient(to bottom,var(--scroll-dash) 0 2px,transparent 2px 7px);border-radius:2px}',
    '.xbk-cat .xbk-cat__row{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:6px;background:transparent;text-align:left;flex-shrink:0;cursor:pointer;transition:background-color .16s}',
    '.xbk-cat .xbk-cat__row:hover,.xbk-cat .xbk-cat__row:focus-visible{background:var(--bg-2);outline:none}',
    '.xbk-cat .xbk-cat__dot{flex-shrink:0;width:9px;height:9px;border-radius:2px}',
    '.xbk-cat .xbk-cat__name{font-size:13px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xbk-cat .xbk-cat__pct{margin-left:auto;font-size:12.5px;color:var(--text-muted);font-variant-numeric:tabular-nums}',
    '.xbk-cat .xbk-cat__amt{min-width:54px;text-align:right;font-size:15px;color:var(--handwritten);font-variant-numeric:tabular-nums}'
  ].join('\n');

  function create(host, options) {
    if (typeof host === 'string') host = document.querySelector(host);
    if (!host) throw new Error('[XBK ' + ID + '] 挂载容器不存在');
    ensureStyle('base', BASE_CSS);
    ensureStyle(ID, CHART_CSS);

    var opts = deepMerge(defaults, options || {});
    var view = deepMerge(defaultView(opts), opts.view || {});
    var entries = [], data = null, handlers = {}, listeners = [], destroyed = false, raf = 0, instance = null;

    function loadView() {
      if (!opts.behavior.persist) return;
      try { var raw = global.localStorage && global.localStorage.getItem(opts.state.key || ('xbk:' + ID)); if (raw) view = deepMerge(view, JSON.parse(raw)); } catch (_) { /* ignore */ }
      if (opts.ranges && opts.ranges.length && opts.ranges.indexOf(Number(view.range)) < 0) view.range = opts.range;
    }
    function saveView() {
      if (!opts.behavior.persist) return;
      try { global.localStorage.setItem(opts.state.key || ('xbk:' + ID), JSON.stringify(view)); } catch (_) { /* ignore */ }
    }

    var root = el('section', 'xbk-card xbk-cat');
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
    var split = el('div', 'xbk-cat__split');
    var ring = el('div', 'xbk-cat__ring');
    var svg = svgEl('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
    var svgClass = 'xbk-cat__svg';
    svg.setAttribute('class', svgClass);
    var R = opts.donut.radius, SW = opts.donut.width;
    svg.appendChild(svgEl('circle', { cx: 50, cy: 50, r: R, fill: 'none', 'stroke-width': SW, 'class': 'xbk-cat__track' }));
    var gArcs = svgEl('g', {});
    svg.appendChild(gArcs);
    var center = el('div', 'xbk-cat__center');
    var centerTotal = el('span', 'xbk-cat__total', '0');
    var centerLabel = el('span', 'xbk-cat__center-label', '合计');
    center.appendChild(centerTotal); center.appendChild(centerLabel);
    ring.appendChild(svg); ring.appendChild(center);
    var list = el('div', 'xbk-cat__list');
    split.appendChild(ring); split.appendChild(list);
    body.appendChild(split); root.appendChild(body);

    var menuApi = null;
    function buildControl() {
      if (!opts.layout.showControls || !opts.ranges || !opts.ranges.length) return;
      var wrap = el('div', 'xbk-ctrl-wrap');
      var btn = el('button', 'xbk-ctrl xbk-ctrl--text');
      btn.type = 'button'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
      var label = el('span', '', String(view.range));
      btn.appendChild(label);
      var menu = el('div', 'xbk-menu');
      menu.setAttribute('role', 'listbox'); menu.hidden = true;
      wrap.appendChild(btn); wrap.appendChild(menu);
      actions.appendChild(wrap);
      function close() { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
      menuApi = { btn: btn, menu: menu, label: label, close: close };
      btn.addEventListener('click', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true'); });
      var docDown = function (ev) { if (!ev.target || !ev.target.closest || ev.target.closest('.xbk-ctrl-wrap')) return; close(); };
      var docKey = function (ev) { if (ev.key === 'Escape') close(); };
      document.addEventListener('pointerdown', docDown); document.addEventListener('keydown', docKey);
      listeners.push([document, 'pointerdown', docDown], [document, 'keydown', docKey]);
    }
    function setRange(days) {
      view.range = Number(days) || opts.range;
      saveView(); render(); emit('viewchange', { range: view.range }); return instance;
    }
    function setView(patch) { if (patch && patch.range) return setRange(patch.range); return instance; }
    function setData(next) { entries = (Array.isArray(next) ? next : []).filter(function (e) { return e && typeof e === 'object'; }); render(); return instance; }
    function setChartData(cd) { if (!cd || !cd.parts) throw new Error('[XBK ' + ID + '] setChartData 需要 parts 结构'); data = cd; paint(cd); return instance; }
    function highlight(key) {
      if (!data) return instance;
      var found = null;
      data.parts.forEach(function (p) { if (p.key === key) found = p; });
      Array.prototype.forEach.call(gArcs.children, function (child) {
        child.classList.toggle('is-dim', !!found && child.getAttribute('data-key') !== key);
      });
      centerTotal.textContent = found ? opts.format.value(found.value) : opts.format.value(data.total);
      centerLabel.textContent = found ? found.label + ' ' + opts.format.percent(found.pct) : '合计';
      emit('highlight', found ? { part: found } : { part: null });
      return instance;
    }

    function paint(d) {
      if (!d || destroyed) return;
      data = d;
      var empty = !!d.meta.empty;
      ring.classList.toggle('is-empty', empty);
      ring.classList.toggle('xbk-empty', empty);
      if (empty) ring.setAttribute('data-empty-text', opts.emptyText);
      else ring.removeAttribute('data-empty-text');

      gArcs.textContent = '';
      var acc = 0;
      var gap = d.parts.length > 1 ? opts.donut.gap : 0;
      d.parts.forEach(function (p) {
        var seg = Math.max(0.8, p.pct - gap);
        gArcs.appendChild(svgEl('circle', {
          cx: 50, cy: 50, r: R, fill: 'none', stroke: p.color, 'stroke-width': SW,
          pathLength: 100, 'stroke-dasharray': seg.toFixed(2) + ' ' + (100 - seg).toFixed(2),
          'stroke-dashoffset': (-acc).toFixed(2), transform: 'rotate(-90 50 50)',
          'data-key': p.key, 'class': 'xbk-cat__seg', 'stroke-linecap': 'butt'
        }));
        acc += p.pct;
      });
      centerTotal.textContent = opts.format.value(d.total);
      centerLabel.textContent = '合计';

      list.textContent = '';
      if (opts.showList) {
        d.parts.forEach(function (p) {
          var row = el('button', 'xbk-cat__row');
          row.type = 'button';
          row.setAttribute('data-key', p.key);
          row.setAttribute('aria-label', p.label + ' ' + opts.format.percent(p.pct) + '，' + opts.format.value(p.value) + '，' + p.count + ' 段');
          var dot = el('span', 'xbk-cat__dot'); dot.style.background = p.color;
          row.appendChild(dot);
          row.appendChild(el('span', 'xbk-cat__name', p.label));
          row.appendChild(el('span', 'xbk-cat__pct', opts.format.percent(p.pct)));
          row.appendChild(el('span', 'xbk-cat__amt', opts.format.value(p.value)));
          row.addEventListener('pointerenter', function () { highlight(p.key); });
          row.addEventListener('pointerleave', function () { highlight(null); });
          row.addEventListener('focus', function () { highlight(p.key); });
          row.addEventListener('blur', function () { highlight(null); });
          row.addEventListener('click', function () { emit('click', { part: p, data: d }); });
          list.appendChild(row);
        });
      }
      list.style.display = opts.showList ? '' : 'none';

      subText.textContent = opts.subtitle || d.sub;
      titleText.textContent = opts.title;
      root.setAttribute('aria-label', opts.title + (empty ? '：' + opts.emptyText : '，合计 ' + opts.format.value(d.total)));
      if (menuApi) {
        menuApi.label.textContent = String(view.range);
        menuApi.btn.setAttribute('aria-label', '统计区间：' + view.range + ' 天，点击展开');
        menuApi.menu.textContent = '';
        opts.ranges.forEach(function (rg) {
          var it = el('button', '', String(rg));
          it.type = 'button'; it.setAttribute('role', 'option'); it.setAttribute('data-range', rg);
          it.setAttribute('aria-selected', Number(rg) === Number(view.range) ? 'true' : 'false');
          it.addEventListener('click', function () { menuApi.close(); setRange(rg); });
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
      setRange: setRange, highlight: highlight, setOptions: setOptions, resize: render,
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
