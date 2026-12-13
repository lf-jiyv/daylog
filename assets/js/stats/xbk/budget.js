/*! XBK chart kit · budget.js — 预算进度（本周 / 本月两条横向进度条 + 时间刻度 + 结论句）
 * =============================================================================
 * 依赖：无。单文件。命名空间：window.XBKCharts.budget
 * data：entries[] | { entries } | { chartData }
 *
 * 专有 options
 *   budgets: { weekly: 700, monthly: 3000 }   两个周期的预算上限（0 = 未设置）
 *   scopes: [{ key:'week', label:'本周', days:7 }, { key:'month', label:'本月' }]
 *   weekStartsOn: 1                          1 = 周一（默认）
 *   forecast: true                           显示「预计花到」
 *   showTimeTick: true                       进度条上的时间进度竖线
 *   showNote: true                           底部一句话结论
 *   now: null                                固定"现在"（测试 / 回放用）
 *   labels: { noteOver, noteSlow, noteFast, noteOnTime, forecast, perDay, remain }
 *
 * 专有 API
 *   setBudget({ weekly, monthly })           改预算并重绘
 *   getBudget()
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
  var ID = 'budget';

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
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function round2(v) { return Math.round(num(v) * 100) / 100; }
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
  function dayStart(ts) { var d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }

  var defaults = {
    id: ID,
    title: '预算进度',
    icon: '<path d="M2.4 12.2a5.6 5.6 0 0 1 11.2 0"/><path d="M8 12.2V7.4l3-1.8"/>',
    subtitle: '',
    height: 230,
    theme: 'ledger',
    emptyText: '还没有设置预算',
    budgets: { weekly: 700, monthly: 3000 },
    scopes: [{ key: 'week', label: '本周' }, { key: 'month', label: '本月' }],
    weekStartsOn: 1,
    forecast: true,
    showTimeTick: true,
    showNote: true,
    now: null,
    layout: { showTitle: true, showSub: true, showCorners: true },
    behavior: { tooltip: false, animation: true, responsive: true, persist: false, click: true },
    state: { key: 'xbk:budget' },
    format: {
      value: function (v) { return String(Math.round(num(v))); },
      percent: function (v) { return Math.round(num(v)) + '%'; }
    },
    labels: {
      noteOver: '本月已超预算 ',
      noteSlow: '本月花得比时间慢 ',
      noteFast: '本月花得比时间快 ',
      noteOnTime: '本月与时间进度一致',
      forecast: '预计花到 ',
      perDay: '每天 ',
      remain: '剩 ',
      noBudget: '未设置预算'
    },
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
    var d = opts.directionMap[raw] || raw;
    return d === 'expense' && !opts.adapters.isTransfer(e);
  }

  function periodFor(scope, opts, now) {
    var nowD = new Date(now);
    if (scope.key === 'week') {
      var start = dayStart(now);
      var dowMon = (new Date(start).getDay() + 7 - (opts.weekStartsOn || 0)) % 7;
      /* 默认周一起始：dowMon = (getDay()+6)%7 */
      if (!opts.weekStartsOn || opts.weekStartsOn === 1) dowMon = (new Date(start).getDay() + 6) % 7;
      var from = new Date(start); from.setDate(from.getDate() - dowMon);
      var to = new Date(from); to.setDate(to.getDate() + 7);
      return { from: from.getTime(), to: to.getTime(), elapsed: dowMon + 1, span: 7, label: scope.label || '本周' };
    }
    var y = nowD.getFullYear(), mo = nowD.getMonth();
    var mFrom = new Date(y, mo, 1), mTo = new Date(y, mo + 1, 1);
    return { from: mFrom.getTime(), to: mTo.getTime(), elapsed: nowD.getDate(), span: new Date(y, mo + 1, 0).getDate(), label: scope.label || '本月' };
  }

  function buildData(entries, view, options, now) {
    var opts = deepMerge(defaults, options || {});
    now = now || opts.now || Date.now();
    entries = Array.isArray(entries) ? entries : [];
    var rows = (opts.scopes || defaults.scopes).map(function (scope) {
      var p = periodFor(scope, opts, now);
      var cap = scope.key === 'week' ? num(opts.budgets.weekly) : (scope.key === 'month' ? num(opts.budgets.monthly) : num(opts.budgets[scope.key]));
      if (scope.cap != null) cap = num(scope.cap);
      var spent = 0, count = 0;
      for (var i = 0; i < entries.length; i++) {
        var e = entries[i], ts = num(opts.adapters.time(e));
        if (ts < p.from || ts >= p.to) continue;
        if (!isExpense(e, opts)) continue;
        spent += num(opts.adapters.amount(e)); count++;
      }
      var pct = cap > 0 ? (spent / cap) * 100 : 0;
      var timePct = p.span > 0 ? (p.elapsed / p.span) * 100 : 0;
      var remaining = Math.max(0, cap - spent);
      var daysLeft = Math.max(0, p.span - p.elapsed);
      var perDay = daysLeft > 0 ? remaining / daysLeft : remaining;
      var forecast = p.elapsed > 0 ? (spent / p.elapsed) * p.span : 0;
      return {
        key: scope.key, label: p.label, sub: p.elapsed + '/' + p.span + ' 天',
        value: round2(spent), cap: round2(cap), pct: round2(pct), timePct: round2(timePct),
        remaining: round2(remaining), perDay: round2(perDay), forecast: round2(forecast),
        daysLeft: daysLeft, elapsed: p.elapsed, span: p.span,
        over: cap > 0 && spent > cap, count: count, hasBudget: cap > 0,
        from: p.from, to: p.to
      };
    });
    var anyBudget = rows.some(function (r) { return r.hasBudget; });
    var mon = rows[rows.length - 1];
    return {
      chartId: ID, kind: 'rows', type: 'bar', unit: 'money',
      title: opts.title,
      sub: rows.map(function (r) { return r.label + ' ' + opts.format.percent(r.pct); }).join(' · '),
      emptyText: opts.emptyText,
      period: { from: rows[0].from, to: mon.to, days: mon.span },
      view: {},
      rows: rows,
      meta: {
        hasBudget: anyBudget, empty: !anyBudget, over: rows.some(function (r) { return r.over; }),
        weekPct: rows[0] ? rows[0].pct : 0, monthPct: mon ? mon.pct : 0,
        gap: mon ? mon.timePct - mon.pct : 0,
        count: rows.reduce(function (a, r) { return a + r.count; }, 0)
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
    '.xbk-bud{justify-content:center}',
    '.xbk-bud .xbk-bud__wrap{display:flex;flex-direction:column;justify-content:center;gap:20px;width:100%;height:100%;min-height:0;position:relative}',
    '.xbk-bud .xbk-bud__rows{display:flex;flex-direction:column;gap:18px}',
    '.xbk-bud .xbk-bud__row{display:grid;grid-template-columns:46px 1fr 62px;column-gap:16px;row-gap:7px;align-items:center;cursor:pointer;border-radius:8px;padding:2px 4px;margin:-2px -4px;transition:background-color .16s}',
    '.xbk-bud .xbk-bud__row:hover{background:var(--bg-2)}',
    '.xbk-bud .xbk-bud__label{grid-row:1;grid-column:1;font-size:12px;color:var(--text-muted);white-space:nowrap}',
    '.xbk-bud .xbk-bud__track{grid-row:1;grid-column:2;position:relative;height:10px;border-radius:5px;background:var(--hint)}',
    '.xbk-bud .xbk-bud__fill{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:5px;background:var(--primary);transition:width .55s cubic-bezier(.4,0,.2,1)}',
    '.xbk-bud .xbk-bud__tick{position:absolute;top:-4px;bottom:-4px;width:1px;background:var(--text-muted);opacity:.55}',
    '.xbk-bud .xbk-bud__pct{grid-row:1;grid-column:3;min-width:58px;text-align:right;font-size:16px;color:var(--handwritten);font-variant-numeric:tabular-nums}',
    '.xbk-bud .xbk-bud__foot{grid-row:2;grid-column:2 / span 2;font-size:10.5px;color:var(--text-muted);font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.xbk-bud .xbk-bud__row.is-over .xbk-bud__fill{background:var(--accent-2)}',
    '.xbk-bud .xbk-bud__row.is-over .xbk-bud__pct{color:var(--accent-2)}',
    '.xbk-bud .xbk-bud__row.is-nobud .xbk-bud__track{opacity:.4}',
    '.xbk-bud .xbk-bud__row.is-nobud .xbk-bud__fill{background:var(--text-muted)}',
    '.xbk-bud .xbk-bud__note{font-size:12.5px;color:var(--text-muted)}',
    '.xbk-bud .xbk-bud__wrap.is-over .xbk-bud__note{color:var(--accent-2)}',
    '.xbk-bud .xbk-bud__wrap.is-empty .xbk-bud__rows{opacity:.25}',
    '.xbk-bud .xbk-bud__wrap.is-empty::after{content:attr(data-empty-text);position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;color:var(--text-muted);pointer-events:none}'
  ].join('\n');

  function create(host, options) {
    if (typeof host === 'string') host = document.querySelector(host);
    if (!host) throw new Error('[XBK ' + ID + '] 挂载容器不存在');
    ensureStyle('base', BASE_CSS);
    ensureStyle(ID, CHART_CSS);

    var opts = deepMerge(defaults, options || {});
    var entries = [], data = null, handlers = {}, listeners = [], destroyed = false, raf = 0, instance = null;

    var root = el('section', 'xbk-card xbk-bud');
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
    var wrap = el('div', 'xbk-bud__wrap');
    var rowsBox = el('div', 'xbk-bud__rows');
    var note = el('div', 'xbk-bud__note');
    wrap.appendChild(rowsBox); wrap.appendChild(note);
    body.appendChild(wrap); root.appendChild(body);

    function setData(next) { entries = (Array.isArray(next) ? next : []).filter(function (e) { return e && typeof e === 'object'; }); render(); return instance; }
    function setChartData(cd) { if (!cd || !cd.rows) throw new Error('[XBK ' + ID + '] setChartData 需要标准 ChartData'); data = cd; paint(cd); return instance; }
    function getBudget() { return { weekly: num(opts.budgets.weekly), monthly: num(opts.budgets.monthly) }; }
    function setBudget(patch) {
      opts.budgets = deepMerge(opts.budgets, patch || {});
      render(); emit('budgetchange', getBudget()); return instance;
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
    function paint(d) {
      if (!d || destroyed) return;
      data = d;
      var empty = d.meta.empty;
      wrap.classList.toggle('is-empty', !!empty);
      wrap.classList.toggle('is-over', !!d.meta.over);
      wrap.classList.toggle('xbk-empty', !!empty);
      if (empty) wrap.setAttribute('data-empty-text', opts.emptyText);
      else wrap.removeAttribute('data-empty-text');

      rowsBox.textContent = '';
      d.rows.forEach(function (r) {
        var row = el('div', 'xbk-bud__row' + (r.over ? ' is-over' : '') + (r.hasBudget ? '' : ' is-nobud'));
        row.setAttribute('data-scope', r.key);
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', r.label + '已用 ' + Math.round(r.pct) + '%，' + opts.format.value(r.value) + ' / ' + opts.format.value(r.cap) + '，剩 ' + opts.format.value(r.remaining));
        row.appendChild(el('span', 'xbk-bud__label', r.label));
        var track = el('div', 'xbk-bud__track');
        var fill = el('div', 'xbk-bud__fill');
        fill.setAttribute('data-scope', r.key);
        fill.style.width = clamp(r.pct, 0, 100).toFixed(2) + '%';
        track.appendChild(fill);
        if (opts.showTimeTick) {
          var tick = el('div', 'xbk-bud__tick');
          tick.setAttribute('data-scope', r.key);
          tick.style.left = clamp(r.timePct, 0, 100).toFixed(2) + '%';
          track.appendChild(tick);
        }
        row.appendChild(track);
        row.appendChild(el('span', 'xbk-bud__pct', opts.format.percent(r.pct)));
        var foot = el('span', 'xbk-bud__foot',
          opts.format.value(r.value) + ' / ' + opts.format.value(r.cap) +
          (r.hasBudget ? ' · ' + opts.labels.remain + opts.format.value(r.remaining) + ' · ' + opts.labels.perDay + opts.format.value(r.perDay) : ' · ' + opts.labels.noBudget));
        row.appendChild(foot);
        row.addEventListener('click', function () { emit('click', { row: r, data: d }); });
        rowsBox.appendChild(row);
      });

      if (opts.showNote) {
        var mon = d.rows[d.rows.length - 1] || { over: false, value: 0, cap: 0, forecast: 0 };
        var text;
        if (empty) text = opts.emptyText;
        else if (mon.over) text = opts.labels.noteOver + opts.format.value(mon.value - mon.cap);
        else if (d.meta.gap > 0) text = opts.labels.noteSlow + Math.round(d.meta.gap) + ' 个百分点';
        else if (d.meta.gap < 0) text = opts.labels.noteFast + Math.round(-d.meta.gap) + ' 个百分点';
        else text = opts.labels.noteOnTime;
        if (!empty && !mon.over && opts.forecast && mon.forecast > mon.cap) text += ' · 按此速度会超';
        if (!empty && opts.forecast) text += ' · ' + opts.labels.forecast + opts.format.value(mon.forecast);
        note.textContent = text;
      }
      note.style.display = opts.showNote ? '' : 'none';
      subText.textContent = opts.subtitle || d.sub;
      titleText.textContent = opts.title;
      root.setAttribute('aria-label', opts.title + (empty ? '：' + opts.emptyText : ''));
    }
    function on(name, fn) { (handlers[name] || (handlers[name] = [])).push(fn); return instance; }
    function off(name, fn) { var l = handlers[name]; if (!l) return instance; handlers[name] = fn ? l.filter(function (f) { return f !== fn; }) : []; return instance; }
    function emit(name, payload) { (handlers[name] || []).slice().forEach(function (fn) { try { fn(payload); } catch (e) { setTimeout(function () { throw e; }); } }); }
    function render() {
      if (destroyed) return;
      var d = buildData(entries, {}, deepMerge(opts, {}), opts.now);
      paint(d); emit('render', d); if (d.meta.empty) emit('empty', d);
    }
    var ro = null;
    function onResize() { if (destroyed) return; if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(function () { raf = 0; render(); }); }
    if (opts.behavior.responsive && typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(onResize); ro.observe(host); }
    else if (typeof window !== 'undefined') { window.addEventListener('resize', onResize); listeners.push([window, 'resize', onResize]); }
    function destroy() {
      if (destroyed) return; destroyed = true;
      if (host.__xbkInstance === instance) host.__xbkInstance = null;
      if (ro) ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
      listeners.forEach(function (l) { try { l[0].removeEventListener(l[1], l[2]); } catch (_) { /* ignore */ } });
      listeners = []; emit('destroy', null);
      if (root.parentNode) root.parentNode.removeChild(root);
      handlers = {};
    }
    instance = {
      id: ID, el: root, host: host, render: render, setData: setData, setChartData: setChartData,
      getData: function () { return data; }, getView: function () { return {}; },
      setView: function () { return instance; }, setOptions: setOptions,
      setBudget: setBudget, getBudget: getBudget, resize: render,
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

  return { id: ID, version: '1.0.0', defaults: defaults, themes: THEMES, THEMES: THEMES, create: create, autoMount: autoMount, buildData: buildData, deepMerge: deepMerge };
});
