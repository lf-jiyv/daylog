/* ==========================================================================
   ui/keymap.js
   快捷键格式化与匹配；每个动作最多 3 个组合键。
   ========================================================================== */

(function (DayLog) {
  'use strict';
  var recording = false;
  var spaceDown = false;

  function mainKey(event) {
    var key = event.key;
    if (event.code === 'Space' || key === ' ') return 'Space';
    if (key === 'Escape') return 'Esc';
    if (key === 'Control' || key === 'Shift' || key === 'Alt' || key === 'Meta') return '';
    if (key.length === 1) return key.toUpperCase();
    return key || '';
  }
  function formatEvent(event) {
    var key = mainKey(event);
    if (!key) return '';
    var parts = [];
    if (event.ctrlKey) parts.push('Ctrl');
    if (event.metaKey) parts.push('Meta');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey) parts.push('Shift');
    parts.push(key);
    return parts.join('+');
  }
  function formatRecordEvent(event) {
    var combo = formatEvent(event);
    if (!combo) return '';
    if (spaceDown && event.code !== 'Space' && combo.indexOf('Space+') !== 0) {
      return 'Space+' + combo;
    }
    return combo;
  }
  function matches(action, event) {
    var actual = formatEvent(event);
    return (DayLog.store.getKeymap()[action] || []).some(function (binding) {
      var text = String(binding || '');
      var needsSpace = /^Space\+/.test(text);
      if (needsSpace) {
        if (!spaceDown) return false;
        text = text.slice(6);
      }
      return actual === text;
    });
  }
  function isTypingTarget(target) {
    if (!target) return false;
    var tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }
  function setRecording(value) {
    recording = !!value;
    document.body.classList.toggle('is-recording-key', recording);
  }
  function isRecording() { return recording; }

  document.addEventListener('keydown', function (event) {
    if (event.code === 'Space' && !event.repeat) spaceDown = true;
  }, true);
  document.addEventListener('keyup', function (event) {
    if (event.code === 'Space') spaceDown = false;
  }, true);
  window.addEventListener('blur', function () { spaceDown = false; });

  DayLog.keymap = {
    formatEvent: formatEvent,
    formatRecordEvent: formatRecordEvent,
    matches: matches,
    isTypingTarget: isTypingTarget,
    setRecording: setRecording,
    isRecording: isRecording
  };
})(window.DayLog = window.DayLog || {});
