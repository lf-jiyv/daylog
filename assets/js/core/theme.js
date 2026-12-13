/* ==========================================================================
   core/theme.js
   主题读写。8 套主题与 01-theme.css 中的 data-theme 一一对应。
   localStorage 在 file:// 下可能被浏览器禁用，所有访问都做了兜底。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var STORAGE_KEY = 'daylog.theme';

  var THEMES = [
    { id: 'mist', label: '雾蓝', hint: '冷调 · 清透' },
    { id: 'sand', label: '暖砂', hint: '暖调 · 纸感' },
    { id: 'bamboo', label: '竹青', hint: '自然 · 安静' },
    { id: 'ink', label: '夜墨', hint: '深色 · 夜读' },
    { id: 'sakura', label: '樱粉', hint: '粉调 · 轻柔' },
    { id: 'charcoal', label: '炭灰', hint: '灰黑 · 纯色块' },
    { id: 'christmas', label: '圣诞', hint: '红绿 · 节日' },
    { id: 'polar', label: '极昼', hint: '高对比 · 清晰' }
  ];

  var DEFAULT_THEME = 'mist';

  function find(id) {
    for (var i = 0; i < THEMES.length; i += 1) {
      if (THEMES[i].id === id) return THEMES[i];
    }
    return null;
  }

  function readSaved() {
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return null;
    }
  }

  function writeSaved(id) {
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch (error) {
      /* 无痕模式 / file:// 限制：主题仍可本次生效，只是不记忆 */
    }
  }

  function current() {
    var id = document.documentElement.getAttribute('data-theme');
    return find(id) || find(DEFAULT_THEME);
  }

  /**
   * 应用主题。
   * @param {string} id
   * @param {{silent?: boolean, persist?: boolean}} [options]
   */
  function apply(id, options) {
    var theme = find(id) || find(DEFAULT_THEME);
    var opts = options || {};

    document.documentElement.setAttribute('data-theme', theme.id);
    if (opts.persist !== false) writeSaved(theme.id);
    if (!opts.silent) DayLog.bus.emit('theme:change', theme);
    return theme;
  }

  /**
   * 背景：默认跟随主题；纯色覆盖页面底色；自定义图片使用上传的 data URL。
   * 只改页面背景，不动卡片与文字颜色。
   * @param {{mode: string, color: string, image: string}} settings
   */
  function applyBackground(settings) {
    var source = settings || {};
    var root = document.documentElement;
    var color = String(source.color || '');
    var image = String(source.image || '');
    root.removeAttribute('data-background');
    root.style.removeProperty('--bg-custom');
    root.style.removeProperty('--bg-image');
    if (source.mode === 'color' && /^#[0-9a-fA-F]{6}$/.test(color)) {
      root.setAttribute('data-background', 'color');
      root.style.setProperty('--bg-custom', color);
      return;
    }
    if (source.mode === 'image' && /^data:image\//i.test(image)) {
      root.setAttribute('data-background', 'image');
      root.style.setProperty('--bg-image', 'url("' + image.replace(/"/g, '%22') + '")');
    }
  }

  function init() {
    /* 读取上次主题；首次打开或存档失效时回到雾蓝。 */
    var theme = find(readSaved()) || find(DEFAULT_THEME);
    document.documentElement.setAttribute('data-theme', theme.id);
    return theme;
  }

  function next() {
    var active = current();
    var index = THEMES.indexOf(active);
    return apply(THEMES[(index + 1) % THEMES.length].id);
  }

  DayLog.theme = {
    storageKey: STORAGE_KEY,
    list: THEMES,
    defaultId: DEFAULT_THEME,
    current: current,
    apply: apply,
    applyBackground: applyBackground,
    init: init,
    next: next
  };

  /* 在样式表加载前先恢复主题，避免刷新时闪回雾蓝。 */
  init();
})(window.DayLog = window.DayLog || {});
