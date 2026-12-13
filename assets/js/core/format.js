/* ==========================================================================
   core/format.js
   日期、时长、百分比格式化。所有函数只处理本地时区，不做 UTC 转换。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function pad2(value) {
    return (value < 10 ? '0' : '') + value;
  }

  function toNumber(value, fallback) {
    var number = Number(value);
    return isFinite(number) ? number : fallback;
  }

  /** Date -> 'YYYY-MM-DD'，使用本地年月日，避免 toISOString 的时区偏移。 */
  function dateKey(date) {
    var d = date instanceof Date ? date : new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /** 'YYYY-MM-DD' -> Date（本地零点）；非法输入返回 null。 */
  function parseDateKey(key) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    if (!match) return null;
    var date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return isNaN(date.getTime()) ? null : date;
  }

  function addDays(key, amount) {
    var date = parseDateKey(key);
    if (!date) return key;
    date.setDate(date.getDate() + toNumber(amount, 0));
    return dateKey(date);
  }

  /** 以周一为一周起点。 */
  function startOfWeek(key) {
    var date = parseDateKey(key) || new Date();
    var day = date.getDay();
    var offset = day === 0 ? -6 : 1 - day;
    date.setDate(date.getDate() + offset);
    return dateKey(date);
  }

  function daysBetween(fromKey, toKey) {
    var from = parseDateKey(fromKey);
    var to = parseDateKey(toKey);
    if (!from || !to) return 0;
    return Math.round((to.getTime() - from.getTime()) / 86400000);
  }

  /** 分钟 -> '1 小时 35 分' / '2 小时' / '40 分' */
  function duration(minutes) {
    var total = Math.max(0, Math.round(toNumber(minutes, 0)));
    var hours = Math.floor(total / 60);
    var rest = total % 60;
    if (hours && rest) return hours + ' 小时 ' + rest + ' 分';
    if (hours) return hours + ' 小时';
    return rest + ' 分';
  }

  /** 分钟 -> 小时数，保留一位小数。 */
  function hours(minutes) {
    return Math.round((toNumber(minutes, 0) / 60) * 10) / 10;
  }

  /** 秒 -> '01:23:45'，用于实时计时。 */
  function clock(totalSeconds) {
    var total = Math.max(0, Math.floor(toNumber(totalSeconds, 0)));
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s);
  }

  /** 秒 -> '12 分' / '1 小时 5 分'，用于行内时长。 */
  function secondsText(totalSeconds) {
    var minutes = Math.round(toNumber(totalSeconds, 0) / 60);
    return duration(minutes);
  }

  /** Date/ISO -> 'HH:mm'。 */
  function timeLabel(value) {
    var date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return '';
    return pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  /** Date/ISO/日期时间字符串 -> 'YYYY-MM-DD HH:mm'。 */
  function dateTimeLabel(value) {
    if (!value) return '';
    var text = String(value);
    var date = value instanceof Date ? value : new Date(text.indexOf(' ') > -1 ? text.replace(' ', 'T') : text);
    if (isNaN(date.getTime())) return text;
    return dateKey(date) + ' ' + timeLabel(date);
  }

  /** 用于 <input type="datetime-local"> 的本地值。 */
  function dateTimeInputValue(value) {
    if (!value) return '';
    var text = String(value);
    var date = value instanceof Date ? value : new Date(text.indexOf(' ') > -1 ? text.replace(' ', 'T') : text);
    if (isNaN(date.getTime())) return '';
    return dateKey(date) + 'T' + pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  /** 'HH:mm' -> 分钟数；非法返回 null。 */
  function timeToMinutes(value) {
    var match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
    if (!match) return null;
    var hour = Number(match[1]);
    var minute = Number(match[2]);
    if (hour > 23 || minute > 59) return null;
    return hour * 60 + minute;
  }

  function weekday(key, short) {
    var date = parseDateKey(key);
    if (!date) return '';
    var label = WEEKDAYS[date.getDay()];
    return short ? label.replace('周', '') : label;
  }

  /** '2026-12-05' -> '12 月 5 日 周五' */
  function dateLabel(key) {
    var date = parseDateKey(key);
    if (!date) return String(key || '');
    return date.getMonth() + 1 + ' 月 ' + date.getDate() + ' 日 ' + weekday(key);
  }

  function monthLabel(key) {
    var date = parseDateKey(key + '-01') || parseDateKey(key);
    if (!date) return String(key || '');
    return date.getFullYear() + ' 年 ' + (date.getMonth() + 1) + ' 月';
  }

  function percent(part, total, digits) {
    var denominator = toNumber(total, 0);
    if (denominator <= 0) return 0;
    var value = (toNumber(part, 0) / denominator) * 100;
    var precision = typeof digits === 'number' ? digits : 0;
    var factor = Math.pow(10, precision);
    return Math.round(value * factor) / factor;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(toNumber(value, min), min), max);
  }

  /** 用于把用户输入安全地放进 innerHTML。 */
  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function taskHeading(task) {
    if (!task) return '任务';
    var values = [task.drawing, task.code].filter(Boolean);
    var unique = [];
    values.forEach(function (value) {
      var text = String(value).replace(/^\s+|\s+$/g, '');
      if (!text) return;
      if (
        unique.some(function (item) {
          return item.toLowerCase() === text.toLowerCase();
        })
      ) {
        return;
      }
      unique.push(text);
    });
    return unique.length ? unique.join(' · ') : task.title || '任务';
  }

  function taskSubline(task) {
    if (!task) return '';
    var parts = [];
    if (task.number) parts.push('#' + task.number);
    if (task.note) parts.push(String(task.note));
    return parts.join(' · ');
  }

  function taskLabel(task) {
    if (!task) return '任务';
    var parts = [
      task.number,
      task.drawing,
      task.code,
      task.tagName
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : task.title || '任务';
  }

  function hourMin(minutes) {
    var total = Math.max(0, Math.round(Number(minutes) || 0));
    if (!total) return '—';
    var h = Math.floor(total / 60);
    var m = total % 60;
    if (h && m) return h + 'h' + m + 'min';
    if (h) return h + 'h';
    return m + 'min';
  }

  DayLog.format = {
    pad2: pad2,
    dateKey: dateKey,
    parseDateKey: parseDateKey,
    addDays: addDays,
    startOfWeek: startOfWeek,
    daysBetween: daysBetween,
    duration: duration,
    hours: hours,
    clock: clock,
    secondsText: secondsText,
    timeLabel: timeLabel,
    dateTimeLabel: dateTimeLabel,
    dateTimeInputValue: dateTimeInputValue,
    timeToMinutes: timeToMinutes,
    weekday: weekday,
    dateLabel: dateLabel,
    monthLabel: monthLabel,
    percent: percent,
    clamp: clamp,
    escapeHTML: escapeHTML,
    taskHeading: taskHeading,
    taskSubline: taskSubline,
    taskLabel: taskLabel,
    hourMin: hourMin
  };
})(window.DayLog = window.DayLog || {});
