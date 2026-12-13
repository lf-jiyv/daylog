/* ==========================================================================
   stats/daily-progress.js
   统计组件：每日进度条。

   独立文件，不依赖 DayLog 的 store / 路由 / 图标：
   - render(context) 生成完整卡片
   - mount(root, context) 绑定日期切换、悬浮提示、下班倒计时
   - destroy() 清理定时器和浮层

   context.data 约定（详见 docs/06-stats-components.md）：
   {
     date, today, isToday,
     session: { onlineAt, offlineAt, status },
     range: { startMs, endMs, startLabel, endLabel, startCaption, endCaption,
              minutes, live, inferred, note },
     segments: [{ startMs, endMs, startLabel, endLabel, minutes, status,
                  tasks: [{ number, title, minutes, text }], latestText }],
     offWorkTimes: ['17:30', '18:00'],
     schedule: { workStart, workEnd },
     empty, emptyTitle, emptyText
   }
   context.actions = { goDate(date), openSettings() }

   状态：compile 编制 / site 现场 / meeting 开会 / idle 空闲 / rest 休息
   ========================================================================== */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DayLogStatsDailyProgress = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* 内置配置：需要整体调整行为时改这里，不改调用方。 */
  var CONFIG = {
    maxOffWorkPoints: 8,
    countdownTickMs: 1000,
    tooltipMaxTasks: 4
  };

  var STATUS = [
    { id: 'compile', label: '编制' },
    { id: 'site', label: '现场' },
    { id: 'meeting', label: '开会' },
    { id: 'idle', label: '空闲' },
    { id: 'rest', label: '休息' }
  ];

  var STATUS_MAP = Object.create(null);
  STATUS.forEach(function (item) {
    STATUS_MAP[item.id] = item;
  });

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(value) {
    return String(value < 10 ? '0' : '') + value;
  }

  function clock(totalSeconds) {
    var total = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    var hours = Math.floor(total / 3600);
    var minutes = Math.floor((total % 3600) / 60);
    var seconds = total % 60;
    return pad2(hours) + ':' + pad2(minutes) + ':' + pad2(seconds);
  }

  function durationText(minutes) {
    if (window.DayLogStatsDuration) {
      return window.DayLogStatsDuration.format(minutes);
    }
    var total = Math.max(0, Math.round(Number(minutes) || 0));
    var hours = Math.floor(total / 60);
    var rest = total % 60;
    if (hours && rest) return hours + 'h ' + rest + 'min';
    if (hours) return hours + 'h';
    return rest + 'min';
  }

  function timeToMinutes(value) {
    var match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || ''));
    if (!match) return null;
    return Number(match[1]) * 60 + Number(match[2]);
  }

  function parseDateKey(key) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    if (!match) return null;
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }

  function dateStartMs(key) {
    var date = parseDateKey(key);
    return date ? date.getTime() : 0;
  }

  function dateLabel(key) {
    var date = parseDateKey(key);
    if (!date) return String(key || '');
    return date.getMonth() + 1 + ' 月 ' + date.getDate() + ' 日';
  }

  var WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function weekdayLabel(key) {
    var date = parseDateKey(key);
    return date ? WEEKDAYS[date.getDay()] : '';
  }

  function addDays(key, amount) {
    var date = parseDateKey(key);
    if (!date) return key;
    date.setDate(date.getDate() + Number(amount || 0));
    return (
      date.getFullYear() +
      '-' +
      pad2(date.getMonth() + 1) +
      '-' +
      pad2(date.getDate())
    );
  }

  function statusMeta(id) {
    return STATUS_MAP[id] || STATUS_MAP.compile;
  }

  function icon(name) {
    if (name === 'left') {
      return (
        '<svg class="dp-icon" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.8" ' +
        'stroke-linecap="round" stroke-linejoin="round"/></svg>'
      );
    }
    if (name === 'right') {
      return (
        '<svg class="dp-icon" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.8" ' +
        'stroke-linecap="round" stroke-linejoin="round"/></svg>'
      );
    }
    return (
      '<svg class="dp-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" fill="none" ' +
      'stroke="currentColor" stroke-width="1.6"/>' +
      '<path d="M19.4 13.2a7.8 7.8 0 0 0 0-2.4l2-1.5-2-3.4-2.3 1a8 8 0 0 0-2.1-1.2L14.6 3h-4l-.4 2.7a8 8 0 0 0-2.1 1.2l-2.3-1-2 3.4 2 1.5a7.8 7.8 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a8 8 0 0 0 2.1 1.2l.4 2.7h4l.4-2.7a8 8 0 0 0 2.1-1.2l2.3 1 2-3.4-2-1.5Z" ' +
      'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>' +
      '</svg>'
    );
  }

  function formatPointMode(state) {
    if (state === 'upcoming') return '距下班';
    if (state === 'overdue') return '已到下班点';
    if (state === 'before') return '上线前';
    if (state === 'offline') return '未打卡';
    if (state === 'done') return '已下线';
    if (state === 'closed') return '已下线';
    return '历史';
  }

  function pointValue(state, remainingMs) {
    if (state === 'upcoming') return clock(remainingMs / 1000);
    if (state === 'overdue') return '00:00:00';
    if (state === 'before') return '已过';
    if (state === 'offline') return '未上线';
    if (state === 'done' || state === 'closed') return '已下线';
    return '—';
  }

  /**
   * 计算每个下班点的状态。
   * 只有“当时已上线、现在仍在线、且已过点”才算 overdue，倒计时归零闪烁。
   */
  function countdownPoints(data, nowMs) {
    var points = Array.isArray(data.offWorkTimes) ? data.offWorkTimes : [];
    var base = dateStartMs(data.date);
    var session = data.session || null;
    var today = !!data.isToday;
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    var onlineMs = session && session.onlineAt ? new Date(session.onlineAt).getTime() : 0;
    var offlineMs = session && session.offlineAt ? new Date(session.offlineAt).getTime() : 0;
    var online = !!(session && session.status === 'online' && onlineMs);

    return points
      .map(function (point) {
        var minutes = timeToMinutes(point);
        if (minutes == null || !base) return null;
        var pointMs = base + minutes * 60000;
        var state = 'history';
        var remainingMs = 0;

        if (today) {
          if (!onlineMs) {
            state = 'offline';
          } else if (!online) {
            state = offlineMs && offlineMs < pointMs ? 'done' : 'closed';
          } else if (pointMs <= onlineMs) {
            state = 'before';
          } else if (now >= pointMs) {
            state = 'overdue';
          } else {
            state = 'upcoming';
            remainingMs = pointMs - now;
          }
        }

        return {
          time: point,
          minutes: minutes,
          state: state,
          remainingMs: remainingMs,
          text: pointValue(state, remainingMs),
          hint: formatPointMode(state)
        };
      })
      .filter(Boolean);
  }

  function countsHTML(data, nowMs) {
    if (!data.isToday) return '';
    if (!data.session || !data.session.onlineAt) return '';
    var points = countdownPoints(data, nowMs).slice(0, CONFIG.maxOffWorkPoints);
    if (!points.length) return '';
    var nextMarked = false;

    return (
      '<div class="dp-counts" data-dp-counts aria-label="下班倒计时">' +
      points
        .map(function (item) {
          var next = item.state === 'upcoming' && !nextMarked;
          if (next) nextMarked = true;
          return (
            '<span class="dp-count dp-count--' +
            item.state +
            (item.state === 'overdue' ? ' is-overdue' : '') +
            (next ? ' is-next' : '') +
            '" title="下班点 ' +
            escapeHTML(item.time) +
            '">' +
            '<span class="dp-count__time">' +
            escapeHTML(item.time) +
            '</span>' +
            '<strong class="dp-count__value">' +
            escapeHTML(item.text) +
            '</strong>' +
            '<span class="dp-count__hint">' +
            escapeHTML(item.hint) +
            '</span>' +
            '</span>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function alertHTML(data, nowMs) {
    var points = countdownPoints(data, nowMs).filter(function (item) {
      return item.state === 'overdue';
    });
    if (!points.length) return '';
    var names = points.map(function (item) {
      return item.time;
    });
    var all = points.length === (data.offWorkTimes || []).length;
    return (
      '<p class="dp-alert" role="status">' +
      (all
        ? '已过全部下班点（' + escapeHTML(names.join('、')) + '），仍未下线'
        : '已到 ' + escapeHTML(names.join('、')) + ' 下班点，仍未下线') +
      '</p>'
    );
  }

  function toolbarHTML(data) {
    var today = data.today || data.date;
    var atToday = data.date >= today;
    var right =
      '<div class="dp-toolbar__right">' +
      legendHTML(data) +
      '<span class="dp-total">' +
      (data.range ? '在岗 ' + escapeHTML(durationText(data.range.minutes)) : '') +
      '</span>' +
      '</div>';

    if (data.hideDateNav) {
      return data.range
        ? '<div class="dp-toolbar dp-toolbar--summary">' + right + '</div>'
        : '';
    }

    return (
      '<div class="dp-toolbar">' +
      '<div class="dp-nav">' +
      '<button type="button" class="dp-nav__btn" data-dp-prev aria-label="前一天" title="前一天">' +
      icon('left') +
      '</button>' +
      '<span class="dp-date-wrap">' +
      '<span class="dp-date">' +
      escapeHTML(dateLabel(data.date)) +
      '</span>' +
      '<span class="dp-week">' +
      escapeHTML(weekdayLabel(data.date)) +
      '</span>' +
      '<input class="dp-date-input" type="date" data-dp-date value="' +
      escapeHTML(data.date) +
      '" max="' +
      escapeHTML(today) +
      '" aria-label="选择日期" />' +
      '</span>' +
      '<button type="button" class="dp-nav__btn" data-dp-next aria-label="后一天" title="后一天"' +
      (atToday ? ' disabled' : '') +
      '>' +
      icon('right') +
      '</button>' +
      (atToday
        ? ''
        : '<button type="button" class="dp-today" data-dp-today>今天</button>') +
      '</div>' +
      right +
      '</div>'
    );
  }

  function segmentButtonsHTML(data) {
    var range = data.range;
    var span = Math.max(1, range.endMs - range.startMs);
    var last = data.segments.length - 1;
    return data.segments
      .map(function (segment, index) {
        var meta = statusMeta(segment.status);
        var left = Math.max(
          0,
          Math.min(100, ((segment.startMs - range.startMs) / span) * 100)
        );
        var width = Math.max(
          0.08,
          Math.min(100 - left, ((segment.endMs - segment.startMs) / span) * 100)
        );
        return (
          '<button type="button" class="dp-seg dp-seg--' +
          segment.status +
          (index === 0 ? ' dp-seg--first' : '') +
          (index === last ? ' dp-seg--last' : '') +
          '" style="left:' +
          left.toFixed(3) +
          '%;width:' +
          width.toFixed(3) +
          '%" data-dp-seg="' +
          index +
          '" aria-label="' +
          escapeHTML(
            meta.label +
              ' ' +
              segment.startLabel +
              ' 到 ' +
              segment.endLabel +
              '，' +
              durationText(segment.minutes)
          ) +
          '" aria-describedby="dp-tooltip"></button>'
        );
      })
      .join('');
  }

  function markersHTML(data) {
    if (!data.range) return '';
    var start = data.range.startMs;
    var span = Math.max(1, data.range.endMs - start);
    var base = dateStartMs(data.date);
    var map = Object.create(null);

    function add(value, kind, label) {
      var minutes = timeToMinutes(value);
      if (minutes == null || !base) return;
      var at = base + minutes * 60000;
      if (at < start || at > data.range.endMs) return;
      var key = String(minutes);
      if (!map[key] || kind === 'off') {
        map[key] = {
          minutes: minutes,
          kind: kind,
          label: label,
          left: ((at - start) / span) * 100
        };
      }
    }

    add(data.schedule && data.schedule.workStart, 'plan', '正点上班');
    add(data.schedule && data.schedule.workEnd, 'plan', '正点下班');
    (data.offWorkTimes || []).forEach(function (time) {
      add(time, 'off', '下班点');
    });

    return Object.keys(map)
      .map(function (key) {
        var marker = map[key];
        return (
          '<span class="dp-marker dp-marker--' +
          marker.kind +
          '" style="left:' +
          marker.left.toFixed(3) +
          '%" title="' +
          escapeHTML(marker.label + ' ' + pad2(Math.floor(marker.minutes / 60)) + ':' + pad2(marker.minutes % 60)) +
          '"></span>'
        );
      })
      .join('');
  }

  function plotHTML(data) {
    var range = data.range;
    return (
      '<div class="dp-plot">' +
      '<div class="dp-track" data-dp-track role="group" aria-label="当天状态时间线">' +
      '<div class="dp-track__segments">' +
      segmentButtonsHTML(data) +
      '</div>' +
      '<div class="dp-markers" aria-hidden="true">' +
      markersHTML(data) +
      '</div>' +
      '</div>' +
      '<div class="dp-axis">' +
      '<span><b>' +
      escapeHTML(range.startLabel) +
      '</b> ' +
      escapeHTML(range.startCaption || '上线') +
      '</span>' +
      '<span class="dp-axis__mid">' +
      (range.live ? '进行中' : '已下线') +
      '</span>' +
      '<span><b>' +
      escapeHTML(range.endLabel) +
      '</b> ' +
      escapeHTML(range.endCaption || (range.live ? '现在' : '下线')) +
      '</span>' +
      '</div>' +
      '</div>'
    );
  }

  function legendHTML(data) {
    if (!data || !data.range) return '';
    return (
      '<div class="dp-legend" aria-label="状态颜色">' +
      '<span class="dp-legend__title">状态</span>' +
      STATUS.map(function (item) {
        return (
          '<span class="dp-legend__item">' +
          '<span class="dp-dot dp-dot--' +
          item.id +
          '"></span>' +
          escapeHTML(item.label) +
          '</span>'
        );
      }).join('') +
      '</div>'
    );
  }

  function emptyHTML(data) {
    return (
      '<div class="dp-empty">' +
      '<span class="dp-empty__mark" aria-hidden="true"></span>' +
      '<strong>' +
      escapeHTML(data.emptyTitle || '当天还没有工作日志') +
      '</strong>' +
      '<p>' +
      escapeHTML(
        data.emptyText || '上线打卡或写入任务日志后，这里会显示当天的时间线。'
      ) +
      '</p>' +
      '</div>'
    );
  }

  function render(context) {
    var data = (context && context.data) || {};
    var hasRange = !!(data.range && data.segments && data.segments.length);
    var body = '';

    if (hasRange) {
      body =
        '<div data-dp-counts-slot>' +
        countsHTML(data) +
        '</div>' +
        '<div data-dp-alert-slot>' +
        alertHTML(data) +
        '</div>' +
        plotHTML(data);
    } else {
      body = emptyHTML(data);
    }

    return (
      '<article class="stats-card card dp-card" data-dp-root data-date="' +
      escapeHTML(data.date || '') +
      '">' +
      '<header class="stats-card__head dp-head"><div>' +
      '<h2>每日进度</h2>' +
      '</div></header>' +
      toolbarHTML(data) +
      body +
      (data.range && data.range.note && !data.range.live
        ? '<p class="dp-note">' + escapeHTML(data.range.note) + '</p>'
        : '') +
      '</article>'
    );
  }

  function tooltipHTML(segment) {
    var meta = statusMeta(segment.status);
    var tasks = Array.isArray(segment.tasks) ? segment.tasks : [];
    var shown = tasks.slice(0, CONFIG.tooltipMaxTasks);
    var more = Math.max(0, tasks.length - shown.length);
    var items = shown
      .map(function (task) {
        return (
          '<li class="dp-tip__task">' +
          '<span class="dp-tip__no">' +
          escapeHTML(task.number || '—') +
          '</span>' +
          '<span class="dp-tip__title">' +
          escapeHTML(task.title || '未命名任务') +
          '</span>' +
          '<span class="dp-tip__mins">' +
          escapeHTML(durationText(task.minutes)) +
          '</span>' +
          '</li>'
        );
      })
      .join('');

    return (
      '<div class="dp-tip__head">' +
      '<span class="dp-dot dp-dot--' +
      segment.status +
      '"></span>' +
      '<strong>' +
      meta.label +
      '</strong>' +
      '<time>' +
      escapeHTML(segment.startLabel + '–' + segment.endLabel) +
      '</time>' +
      '</div>' +
      '<p class="dp-tip__meta">' +
      escapeHTML(durationText(segment.minutes)) +
      (tasks.length ? ' · ' + tasks.length + ' 个任务' : ' · 无任务') +
      '</p>' +
      (items
        ? '<ul class="dp-tip__tasks">' + items + '</ul>'
        : '<p class="dp-tip__empty">该时段没有任务记录</p>') +
      (more ? '<p class="dp-tip__more">另有 ' + more + ' 个任务</p>' : '') +
      (segment.latestText
        ? '<p class="dp-tip__log">' + escapeHTML(segment.latestText) + '</p>'
        : '')
    );
  }

  var active = null;

  function mount(root, context) {
    destroy();
    var card = root && root.querySelector ? root.querySelector('[data-dp-root]') : null;
    if (!card) return;

    var data = (context && context.data) || {};
    var buttons = Array.prototype.slice.call(
      card.querySelectorAll('[data-dp-seg]')
    );
    var track = card.querySelector('[data-dp-track]');
    var tip = document.createElement('div');
    tip.className = 'dp-tooltip';
    tip.id = 'dp-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    document.body.appendChild(tip);

    function activate(button) {
      buttons.forEach(function (item) {
        item.classList.toggle('is-active', item === button);
      });
      if (track) track.classList.add('has-active');
    }

    function hideTip() {
      tip.hidden = true;
      tip.innerHTML = '';
      if (track) track.classList.remove('has-active');
      buttons.forEach(function (item) {
        item.classList.remove('is-active');
      });
    }

    function positionTip(button) {
      var rect = button.getBoundingClientRect();
      var width = tip.offsetWidth;
      var height = tip.offsetHeight;
      var left = rect.left + rect.width / 2 - width / 2;
      left = Math.max(8, Math.min(window.innerWidth - width - 8, left));
      var top = rect.top - height - 10;
      if (top < 8) top = rect.bottom + 10;
      top = Math.max(8, Math.min(window.innerHeight - height - 8, top));
      tip.style.left = Math.round(left) + 'px';
      tip.style.top = Math.round(top) + 'px';
    }

    function showTip(button) {
      var index = Number(button.getAttribute('data-dp-seg'));
      var segment = data.segments && data.segments[index];
      if (!segment) return;
      tip.innerHTML = tooltipHTML(segment);
      tip.hidden = false;
      activate(button);
      positionTip(button);
    }

    buttons.forEach(function (button) {
      button.addEventListener('mouseenter', function () {
        showTip(button);
      });
      button.addEventListener('mouseleave', hideTip);
      button.addEventListener('focus', function () {
        showTip(button);
      });
      button.addEventListener('blur', hideTip);
    });

    function onScroll() {
      hideTip();
    }
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', hideTip);

    function onCardClick(event) {
      var prev = event.target.closest('[data-dp-prev]');
      var next = event.target.closest('[data-dp-next]');
      var today = event.target.closest('[data-dp-today]');
      var settings = event.target.closest('[data-dp-settings]');
      var actions = (context && context.actions) || {};

      if (prev) {
        if (typeof actions.goDate === 'function') {
          actions.goDate(addDays(data.date, -1));
        }
        return;
      }
      if (next) {
        if (typeof actions.goDate === 'function') {
          actions.goDate(addDays(data.date, 1));
        }
        return;
      }
      if (today) {
        if (typeof actions.goDate === 'function') {
          actions.goDate(data.today || data.date);
        }
        return;
      }
      if (settings) {
        if (typeof actions.openSettings === 'function') actions.openSettings();
      }
    }
    card.addEventListener('click', onCardClick);

    var dateInput = card.querySelector('[data-dp-date]');
    function onDateChange() {
      var actions = (context && context.actions) || {};
      if (typeof actions.goDate !== 'function') return;
      if (!dateInput || !dateInput.value) {
        actions.goDate(data.today || data.date);
        return;
      }
      actions.goDate(dateInput.value);
    }
    if (dateInput) dateInput.addEventListener('change', onDateChange);

    var timer = null;
    if (data.isToday && data.offWorkTimes && data.offWorkTimes.length) {
      timer = window.setInterval(function () {
        var counts = card.querySelector('[data-dp-counts-slot]');
        if (counts) {
          var nextCounts = countsHTML(data, Date.now());
          if (counts.innerHTML !== nextCounts) counts.innerHTML = nextCounts;
        }
        var alert = card.querySelector('[data-dp-alert-slot]');
        if (alert) {
          var nextAlert = alertHTML(data, Date.now());
          if (alert.innerHTML !== nextAlert) alert.innerHTML = nextAlert;
        }
      }, CONFIG.countdownTickMs);
    }

    active = {
      destroy: function () {
        if (timer) window.clearInterval(timer);
        card.removeEventListener('click', onCardClick);
        if (dateInput) dateInput.removeEventListener('change', onDateChange);
        window.removeEventListener('scroll', onScroll, true);
        window.removeEventListener('resize', hideTip);
        if (tip.parentNode) tip.parentNode.removeChild(tip);
      }
    };
  }

  function destroy() {
    if (!active) return;
    active.destroy();
    active = null;
  }

  return {
    id: 'daily-progress',
    title: '每日进度',
    description: '上线到下线的时间线，按日志状态着色，带下班倒计时',
    CONFIG: CONFIG,
    STATUS: STATUS,
    render: render,
    mount: mount,
    destroy: destroy,
    countdownPoints: countdownPoints,
    formatClock: clock
  };
});
