/* ==========================================================================
   ui/settings-window.js
   设置窗口：左侧目录，右侧具体设置项。作为独立弹层打开，不切换原页面路由。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  var SHORTCUT_ACTIONS = [
    { action: 'newTask', label: '新建任务', hint: '在任意页面打开任务表单' },
    { action: 'pauseResume', label: '暂停 / 继续', hint: '暂停当前任务，或从暂停继续' },
    { action: 'completeStep', label: '完成当前步骤', hint: '打开当前任务的步骤完成窗口' },
    { action: 'confirmModal', label: '悬浮窗确认', hint: '提交当前悬浮窗中的表单' }
  ];

  var SECTIONS = [
    { id: 'theme', label: '外观', icon: 'droplet' },
    { id: 'nav', label: '侧边栏', icon: 'list' },
    { id: 'shortcuts', label: '快捷方式', icon: 'target' },
    { id: 'stats', label: '统计图表', icon: 'chart' },
    { id: 'work', label: '作息', icon: 'clock' },
    { id: 'version', label: '版本提示', icon: 'log' },
    { id: 'export', label: '导入与导出', icon: 'download' }
  ];

  function backgroundLabel(mode) {
    if (mode === 'color') return '纯色';
    if (mode === 'image') return '自定义';
    return '跟随主题';
  }

  /** 上传图片先压到 1920px 内，避免 data URL 把 localStorage 撑满。 */
  function compressBackgroundImage(file, done) {
    if (!file || !/^image\//i.test(file.type || '')) {
      done('请选择图片文件');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      done('图片不要超过 8 MB');
      return;
    }
    var reader = new FileReader();
    reader.onerror = function () {
      done('图片读取失败');
    };
    reader.onload = function () {
      var image = new Image();
      image.onerror = function () {
        done('图片解析失败');
      };
      image.onload = function () {
        var max = 1920;
        var scale = Math.min(1, max / Math.max(image.width, image.height));
        var width = Math.max(1, Math.round(image.width * scale));
        var height = Math.max(1, Math.round(image.height * scale));
        var canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        var context = canvas.getContext('2d');
        if (!context) {
          done('浏览器不支持图片压缩');
          return;
        }
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
        context.drawImage(image, 0, 0, width, height);
        var data = canvas.toDataURL('image/jpeg', 0.86);
        if (data.length > 2600000) data = canvas.toDataURL('image/jpeg', 0.7);
        if (data.length > 2600000) {
          done('图片压缩后仍然过大，请换一张更小的图片');
          return;
        }
        done('', data);
      };
      image.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  function themeHTML() {
    var current = DayLog.theme.current();
    var background =
      typeof DayLog.store.getBackgroundSettings === 'function'
        ? DayLog.store.getBackgroundSettings()
        : { mode: 'theme', color: '#f3f0e8', image: '' };
    var choices = DayLog.theme.list
      .map(function (theme) {
        var active = theme.id === current.id;
        return (
          '<button type="button" class="theme-choice' +
          (active ? ' is-active' : '') +
          '" data-theme-choice="' +
          e(theme.id) +
          '" aria-pressed="' +
          (active ? 'true' : 'false') +
          '">' +
          '<span class="theme-choice__preview" aria-hidden="true">' +
          '<span class="theme-choice__preview-card"></span>' +
          '<span class="theme-choice__preview-line theme-choice__preview-line--long"></span>' +
          '<span class="theme-choice__preview-line"></span>' +
          '<span class="theme-choice__preview-dot"></span>' +
          '</span>' +
          '<span class="theme-choice__text">' +
          '<span class="theme-choice__name">' +
          e(theme.label) +
          '</span>' +
          '<span class="theme-choice__hint">' +
          e(theme.hint || '') +
          '</span>' +
          '</span>' +
          '<span class="theme-choice__check" data-icon="check" aria-hidden="true"></span>' +
          '</button>'
        );
      })
      .join('');

    return (
      '<section class="settings-card card" data-setting-section="theme">' +
      '<header class="settings-card__head"><div>' +
      '<h2 class="settings-card__title">外观</h2>' +
      '<p class="settings-card__hint">主题决定整套配色；背景可以跟随主题、使用纯色，或上传一张自定义图片。</p>' +
      '</div></header>' +
      '<details class="settings-appearance-group" open>' +
      '<summary><span class="settings-appearance-group__title">主题</span>' +
      '<span class="settings-appearance-group__current">' +
      e(current.label) +
      '</span></summary>' +
      '<div class="theme-choices" role="group" aria-label="选择主题">' +
      choices +
      '</div>' +
      '</details>' +
      '<details class="settings-appearance-group" open>' +
      '<summary><span class="settings-appearance-group__title">背景</span>' +
      '<span class="settings-appearance-group__current">' +
      backgroundLabel(background.mode) +
      '</span></summary>' +
      '<div class="settings-background" data-background-settings>' +
      '<label class="settings-background__option">' +
      '<input type="radio" name="background-mode" value="theme" data-background-mode' +
      (background.mode === 'theme' ? ' checked' : '') +
      ' /><span>跟随主题</span>' +
      '</label>' +
      '<label class="settings-background__option">' +
      '<input type="radio" name="background-mode" value="color" data-background-mode' +
      (background.mode === 'color' ? ' checked' : '') +
      ' /><span>纯色</span>' +
      '<input type="color" class="settings-background__color" data-background-color value="' +
      e(background.color || '#f3f0e8') +
      '"' +
      (background.mode === 'color' ? '' : ' disabled') +
      ' aria-label="选择纯色背景颜色" />' +
      '</label>' +
      '<label class="settings-background__option">' +
      '<input type="radio" name="background-mode" value="image" data-background-mode' +
      (background.mode === 'image' ? ' checked' : '') +
      ' /><span>自定义</span>' +
      '</label>' +
      '<div class="settings-background__image-panel" data-background-image-panel' +
      (background.mode === 'image' ? '' : ' hidden') +
      '>' +
      '<div class="settings-background__preview' +
      (background.image ? ' has-image' : '') +
      '" data-background-preview' +
      (background.image
        ? ' style="background-image:url(&quot;' + e(background.image) + '&quot;)"'
        : '') +
      '></div>' +
      '<div class="settings-background__image-actions">' +
      '<button type="button" class="button button--quiet button--small" data-pick-background-image>选择图片</button>' +
      '<button type="button" class="button button--quiet button--small" data-remove-background-image' +
      (background.image ? '' : ' disabled') +
      '>移除图片</button>' +
      '</div>' +
      '<p class="settings-background__hint">支持 JPG / PNG / WebP，选择后会自动压缩到 1920px 内；图片保存在本机浏览器。</p>' +
      '</div>' +
      '<input type="file" accept="image/*" data-background-file hidden />' +
      '</div>' +
      '</details>' +
      '</section>'
    );
  }

  function navHTML() {
    var config = DayLog.store.getNavSettings();
    var hidden = Object.create(null);
    config.hidden.forEach(function (name) {
      hidden[name] = true;
    });
    var routes = DayLog.nav.all();
    var byName = Object.create(null);
    routes.forEach(function (route) {
      byName[route.name] = route;
    });

    var rows = config.order
      .map(function (name, index) {
        var route = byName[name];
        if (!route) return '';
        return (
          '<div class="settings-nav-row" data-nav-row="' +
          e(name) +
          '">' +
          '<label class="settings-nav-visible">' +
          '<input type="checkbox" data-nav-visible="' +
          e(name) +
          '"' +
          (hidden[name] ? '' : ' checked') +
          ' />' +
          '<span>' +
          e(route.label) +
          '</span></label>' +
          '<span class="settings-nav-icon" data-icon="' +
          e(route.icon) +
          '" aria-hidden="true"></span>' +
          '<span class="settings-nav-actions">' +
          '<button type="button" class="icon-btn icon-btn--sm" data-nav-up="' +
          e(name) +
          '" data-icon="chevronUp" aria-label="上移" title="上移"' +
          (index === 0 ? ' disabled' : '') +
          '></button>' +
          '<button type="button" class="icon-btn icon-btn--sm" data-nav-down="' +
          e(name) +
          '" data-icon="chevronDown" aria-label="下移" title="下移"' +
          (index === config.order.length - 1 ? ' disabled' : '') +
          '></button>' +
          '</span>' +
          '</div>'
        );
      })
      .join('');

    return (
      '<section class="settings-card card" data-setting-section="nav">' +
      '<header class="settings-card__head"><div>' +
      '<h2 class="settings-card__title">侧边栏 tab</h2>' +
      '<p class="settings-card__hint">调整顺序或关闭不常用的 tab；关闭后滚轮也不会切换过去。</p>' +
      '</div><button type="button" class="button button--quiet button--small" data-nav-reset>恢复默认顺序</button></header>' +
      '<div class="settings-nav-list">' +
      rows +
      '</div>' +
      '</section>'
    );
  }

  function comboLabel(value) {
    return String(value || '未绑定').replace(/\+/g, ' + ');
  }

  function shortcutHTML() {
    var keymap = DayLog.store.getKeymap();
    var rows = SHORTCUT_ACTIONS.map(function (item) {
      var list = keymap[item.action] || [];
      var secondary = [1, 2].map(function (slot) {
        var value = list[slot] || '';
        return (
          '<div class="settings-shortcut-secondary">' +
          '<span class="settings-shortcut-slot">快捷键 ' + (slot + 1) + '</span>' +
          '<kbd class="settings-kbd">' + e(comboLabel(value)) + '</kbd>' +
          '<button type="button" class="button button--quiet button--small" data-record-shortcut="' +
          e(item.action) + '" data-slot="' + slot + '">' +
          (value ? '修改' : '添加') + '</button>' +
          (value
            ? '<button type="button" class="button button--quiet button--small" data-clear-shortcut="' +
              e(item.action) + '" data-slot="' + slot + '">清除</button>'
            : '') +
          '</div>'
        );
      }).join('');
      return (
        '<div class="settings-shortcut" data-shortcut-row="' + e(item.action) + '">' +
        '<div class="settings-shortcut-row" data-shortcut-toggle aria-expanded="false" ' +
        'title="点击展开更多组合键">' +
        '<span class="settings-shortcut-label">' + e(item.label) + '</span>' +
        '<kbd class="settings-kbd">' + e(comboLabel(list[0])) + '</kbd>' +
        '<button type="button" class="button button--quiet button--small" data-record-shortcut="' +
        e(item.action) + '" data-slot="0">修改</button>' +
        '</div>' +
        '<details class="settings-shortcut-drawer">' +
        '<summary class="settings-shortcut-drawer__summary" aria-hidden="true"></summary>' +
        '<p class="settings-shortcut-hint">' + e(item.hint) + '</p>' +
        secondary +
        '</details>' +
        '</div>'
      );
    }).join('');

    return (
      '<section class="settings-card card" data-setting-section="shortcuts">' +
      '<header class="settings-card__head"><div>' +
      '<h2 class="settings-card__title">快捷方式</h2>' +
      '<p class="settings-card__hint">每个动作最多三个组合键；点「修改」后按下组合键，点击行可展开更多组合键。</p>' +
      '</div><button type="button" class="button button--quiet button--small" data-reset-keymap>恢复默认</button></header>' +
      '<div class="settings-shortcuts">' +
      rows +
      '<div class="settings-shortcut-fixed">' +
      '<span class="settings-shortcut-label">关闭弹层</span>' +
      '<kbd class="settings-kbd">Esc</kbd>' +
      '<span class="settings-shortcut-hint">固定</span>' +
      '</div>' +
      '<div class="settings-shortcut-fixed">' +
      '<span class="settings-shortcut-label">工作状态上移 / 下移</span>' +
      '<kbd class="settings-kbd">Ctrl+Shift+↑ / ↓</kbd>' +
      '<span class="settings-shortcut-hint">固定</span>' +
      '</div>' +
      '</div>' +
      '<div class="settings-shortcut settings-shortcut--toggle">' +
      '<label class="settings-shortcut-row settings-shortcut-row--toggle" ' +
      'title="开启后按住 Shift 在页面任意位置滚动即可切换；关闭后只保留左右侧空白处的普通滚轮切换。">' +
      '<span class="settings-shortcut-label">按住 Shift 滚轮切换 tab</span>' +
      '<span class="settings-shortcut-check">' +
      '<input type="checkbox" data-shift-wheel' +
      (DayLog.store.getShiftWheelSwitch() ? ' checked' : '') +
      ' />' +
      '</span></label>' +
      '</div>' +
      '</section>'
    );
  }

  function addScheduleMinutes(value, amount) {
    var parts = String(value || '08:00').split(':');
    var total = Number(parts[0]) * 60 + Number(parts[1] || 0) + amount;
    total = ((total % 1440) + 1440) % 1440;
    return (
      String(Math.floor(total / 60)).padStart(2, '0') +
      ':' +
      String(total % 60).padStart(2, '0')
    );
  }

  function workPeriodRowHTML(period, total) {
    return (
      '<div class="work-period-row" data-work-period>' +
      '<label class="field"><span>上班</span>' +
      '<input class="input" type="time" data-period-start value="' +
      e(period.start) +
      '" /></label>' +
      '<label class="field"><span>下班</span>' +
      '<input class="input" type="time" data-period-end value="' +
      e(period.end) +
      '" /></label>' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger work-period-remove" ' +
      'data-remove-work-period data-icon="trash" aria-label="删除这段上下班" title="删除这段上下班"' +
      (total <= 1 ? ' disabled' : '') +
      '></button>' +
      '</div>'
    );
  }

  function workHTML() {
    var schedule = DayLog.store.getWorkSchedule();
    var periods = schedule.periods && schedule.periods.length
      ? schedule.periods
      : [{ start: schedule.workStart, end: schedule.workEnd }];
    var rows = periods
      .map(function (period) {
        return workPeriodRowHTML(period, periods.length);
      })
      .join('');
    return (
      '<section class="settings-card card" data-setting-section="work">' +
      '<header class="settings-card__head"><div>' +
      '<h2 class="settings-card__title">作息时间</h2>' +
      '<p class="settings-card__hint">默认一段上下班；下班点到达后自动切换为「休息」。有多段作息时，段与段之间也按休息处理。</p>' +
      '</div></header>' +
      '<div class="work-periods" data-work-periods>' +
      rows +
      '</div>' +
      '<div class="settings-actions">' +
      '<button type="button" class="button button--quiet button--small" data-add-work-period ' +
      'data-icon="plus">' +
      (periods.length === 1 ? '新增第二条上下班' : '新增上下班') +
      '</button>' +
      '</div>' +
      '</section>'
    );
  }

  function parseOffWorkTimes(value) {
    var tokens = String(value || '').split(/[,，、\s]+/);
    var list = [];
    for (var i = 0; i < tokens.length; i += 1) {
      var text = tokens[i].replace(/^\s+|\s+$/g, '');
      if (!text) continue;
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) {
        return { error: '时间格式应为 HH:MM，例如 18:00, 21:00' };
      }
      if (list.indexOf(text) === -1) list.push(text);
    }
    if (list.length > 6) return { error: '最多追加 6 个下班点' };
    list.sort(function (a, b) {
      return a.localeCompare(b);
    });
    return { list: list };
  }

  function statsHTML() {
    var enabled = DayLog.store.getStatsComponents();
    var schedule = DayLog.store.getWorkSchedule();
    var config = DayLog.store.getStatsConfig();
    var sizes = config.chartSizes || {};
    var offWorkValue = (schedule.offWorkTimes || []).join(', ');

    function chartConfigHTML(item) {
      if (item.id === 'daily-progress') {
        return (
          '<div class="settings-chart-config">' +
          '<div class="form-grid">' +
          '<label class="field"><span>正点上班</span><input class="input" type="time" data-work-time="workStart" value="' +
          e(schedule.workStart) +
          '" /></label>' +
          '<label class="field"><span>正点下班</span><input class="input" type="time" data-work-time="workEnd" value="' +
          e(schedule.workEnd) +
          '" /></label>' +
          '</div>' +
          '<label class="field"><span>多个下班点（可留空）</span>' +
          '<input class="input" type="text" data-off-work-times value="' +
          e(offWorkValue) +
          '" placeholder="例如 18:00, 21:00" />' +
          '</label>' +
          '<p class="settings-chart-config__hint">用逗号分隔，最多追加 6 个。到点仍未下线时，该下班点倒计时归零并闪烁。</p>' +
          '<div class="settings-actions">' +
          '<button type="button" class="button button--quiet button--small" data-reset-offwork>清空追加点</button>' +
          '<button type="button" class="button button--small" data-save-offwork>保存下班点</button>' +
          '</div></div>'
        );
      }
      if (item.id === 'task-volume') {
        return (
          '<div class="settings-chart-config">' +
          '<p class="settings-chart-config__hint">按任务日期统计；参考图表会同时显示本周、上周和历史同星期均值。</p>' +
          '</div>'
        );
      }
      if (item.id === 'task-duration') {
        return (
          '<div class="settings-chart-config">' +
          '<div class="form-grid">' +
          '<label class="field"><span>统计区间</span>' +
          '<select class="input" data-stats-option="durationRange">' +
          '<option value="7"' +
          (Number(config.durationRange) === 7 ? ' selected' : '') +
          '>近 7 天</option>' +
          '<option value="30"' +
          (Number(config.durationRange) === 30 ? ' selected' : '') +
          '>近 30 天</option>' +
          '<option value="90"' +
          (Number(config.durationRange) === 90 ? ' selected' : '') +
          '>近 90 天</option>' +
          '</select></label>' +
          '<label class="field"><span>最多显示标签数</span>' +
          '<input class="input" type="number" min="0" max="20" step="1" data-stats-option="durationLimit" value="' +
          config.durationLimit +
          '" /></label>' +
          '</div>' +
          '<p class="settings-chart-config__hint">0 = 显示全部标签；超出上限的标签会合并为「其他」。</p>' +
          '</div>'
        );
      }
      if (item.id === 'work-goal') {
        return (
          '<div class="settings-chart-config">' +
          '<div class="form-grid">' +
          '<label class="field"><span>每周目标（小时）</span>' +
          '<input class="input" type="number" min="1" max="168" step="1" data-stats-option="weeklyGoalHours" value="' +
          config.weeklyGoalHours +
          '" /></label>' +
          '<label class="field"><span>每月目标（小时）</span>' +
          '<input class="input" type="number" min="1" max="744" step="1" data-stats-option="monthlyGoalHours" value="' +
          config.monthlyGoalHours +
          '" /></label>' +
          '</div>' +
          '<p class="settings-chart-config__hint">进度条上的竖线是时间进度；超出目标会单独标色。</p>' +
          '</div>'
        );
      }
      if (item.id === 'work-heat') {
        return (
          '<div class="settings-chart-config">' +
          '<p class="settings-chart-config__hint">按月统计每天的工作时长；图表内可切换月份，颜色越深表示当天越忙。</p>' +
          '</div>'
        );
      }
      if (item.id === 'task-bars') {
        return (
          '<div class="settings-chart-config">' +
          '<label class="field"><span>默认每页条数</span>' +
          '<select class="input" data-stats-option="taskBarPageSize">' +
          [5, 10, 20, 50]
            .map(function (value) {
              return (
                '<option value="' +
                value +
                '"' +
                (Number(config.taskBarPageSize) === value ? ' selected' : '') +
                '>' +
                value +
                ' 条</option>'
              );
            })
            .join('') +
          '</select></label>' +
          '<p class="settings-chart-config__hint">任务类型可在图表内多选；日期段使用开始/结束两个日期，结束默认当天。审核用时从进入审核到完成审核计算。</p>' +
          '</div>'
        );
      }
      return '';
    }

    var charts = (DayLog.statsComponents || []).map(function (item) {
      var on = enabled.indexOf(item.id) > -1;
      var size = sizes[item.id] || {
        w: item.defaultW || 1,
        h: item.defaultH || 1
      };
      function widthOptions(current) {
        return [1, 2, 3]
          .map(function (value) {
            return (
              '<option value="' +
              value +
              '"' +
              (Number(current) === value ? ' selected' : '') +
              '>' +
              value +
              '</option>'
            );
          })
          .join('');
      }
      function heightOptions(current) {
        return [0.5, 1, 1.5, 2, 3]
          .map(function (value) {
            return (
              '<option value="' +
              value +
              '"' +
              (Number(current) === value ? ' selected' : '') +
              '>' +
              value +
              '</option>'
            );
          })
          .join('');
      }
      return (
        '<div class="settings-chart-item" data-stats-chart-setting="' +
        e(item.id) +
        '">' +
        '<label class="settings-chart-item__check" title="在统计页显示">' +
        '<input type="checkbox" data-stats-component="' +
        e(item.id) +
        '" aria-label="在统计页显示' +
        e(item.label) +
        '"' +
        (on ? ' checked' : '') +
        ' />' +
        '</label>' +
        '<details class="settings-chart-item__details">' +
        '<summary>' +
        '<span class="settings-chart-item__caret" aria-hidden="true">▸</span>' +
        '<span class="settings-chart-item__name">' +
        e(item.label) +
        '</span>' +
        '</summary>' +
        '<div class="settings-chart-item__body">' +
        '<div class="settings-chart-size">' +
        '<span class="settings-chart-size__label">大小（横向 × 纵向）</span>' +
        '<label>宽 <select class="input" data-chart-size-w="' +
        e(item.id) +
        '">' +
        widthOptions(size.w) +
        '</select></label>' +
        '<label>高 <select class="input" data-chart-size-h="' +
        e(item.id) +
        '">' +
        heightOptions(size.h) +
        '</select></label>' +
        '</div>' +
        chartConfigHTML(item) +
        '</div>' +
        '</details>' +
        '</div>'
      );
    }).join('');

    return (
      '<section class="settings-card card" data-setting-section="stats">' +
      '<header class="settings-card__head"><div>' +
      '<h2 class="settings-card__title">统计图表</h2>' +
      '<p class="settings-card__hint">右侧勾选是否在统计页显示；点图表名称展开大小与配置。</p>' +
      '</div></header>' +
      '<div class="settings-chart-list">' + charts + '</div>' +
      '</section>'
    );
  }

  function versionHTML() {
    var settings = DayLog.store.getVersionBadgeSettings();
    var tipText = settings.tips.join('\n');
    var intervals = [
      { value: 3000, label: '3 秒' },
      { value: 5000, label: '5 秒' },
      { value: 6000, label: '6 秒' },
      { value: 8000, label: '8 秒' },
      { value: 12000, label: '12 秒' },
      { value: 20000, label: '20 秒' }
    ];
    var options = intervals
      .map(function (item) {
        return (
          '<option value="' +
          item.value +
          '"' +
          (Number(settings.intervalMs) === item.value ? ' selected' : '') +
          '>' +
          item.label +
          '</option>'
        );
      })
      .join('');

    return (
      '<section class="settings-card card" data-setting-section="version">' +
      '<header class="settings-card__head"><div>' +
      '<h2 class="settings-card__title">版本提示</h2>' +
      '<p class="settings-card__hint">右下角版本号与轮播提示；点击版本号打开开发日志。</p>' +
      '</div></header>' +
      '<label class="settings-toggle-row">' +
      '<span class="settings-toggle-row__text">' +
      '<strong>显示版本号与轮播提示</strong>' +
      '<small>关闭后右下角整块隐藏，不影响其他界面。</small>' +
      '</span>' +
      '<input type="checkbox" data-version-enabled' +
      (settings.enabled ? ' checked' : '') +
      ' />' +
      '</label>' +
      '<label class="field settings-inline-field"><span>提示切换间隔</span>' +
      '<select class="input" data-version-interval' +
      (settings.enabled ? '' : ' disabled') +
      '>' +
      options +
      '</select></label>' +
      '<label class="field"><span>提示内容（每行一条，留空只显示版本号）</span>' +
      '<textarea class="input textarea" data-version-tips rows="7" maxlength="3000" ' +
      'placeholder="每行一条提示，最多 20 条">' +
      e(tipText) +
      '</textarea></label>' +
      '<div class="settings-actions">' +
      '<button type="button" class="button button--quiet button--small" data-open-devlog-settings>打开开发日志</button>' +
      '<button type="button" class="button button--small" data-save-version-tips>保存提示内容</button>' +
      '</div>' +
      '</section>'
    );
  }

  function exportHTML() {
    var tasks = DayLog.store
      .getTasks()
      .slice()
      .sort(function (a, b) {
        if (a.date !== b.date) return String(b.date).localeCompare(String(a.date));
        return String(b.createdAt).localeCompare(String(a.createdAt));
      });
    var taskOptions = tasks
      .map(function (task) {
        return (
          '<option value="' +
          e(task.id) +
          '">' +
          e(DayLog.format.taskLabel(task)) +
          '</option>'
        );
      })
      .join('');

    return (
      '<section class="settings-card card settings-card--wide" data-setting-section="export">' +
      '<header class="settings-card__head"><div>' +
      '<h2 class="settings-card__title">导入与导出</h2>' +
      '<p class="settings-card__hint">完整数据包用于机器间迁移；CSV / TXT 用于查看和表格处理。</p>' +
      '</div></header>' +
      '<div class="settings-transfer">' +
      '<div>' +
      '<strong>完整数据包</strong>' +
      '<p>包含产品清单、任务清单、任务标签、整体工作日志和全部设置。导出后在另一台机器导入即可获得相同数据。</p>' +
      '</div>' +
      '<div class="settings-transfer__actions">' +
      '<button type="button" class="button button--small" data-export-full data-icon="download">导出完整数据</button>' +
      '<button type="button" class="button button--quiet button--small" data-pick-full-import data-icon="upload">导入完整数据</button>' +
      '<input type="file" accept=".json,application/json" data-import-full hidden />' +
      '</div>' +
      '</div>' +
      '<div class="settings-export">' +
      '<label class="field"><span>导出内容</span>' +
      '<select class="input" data-export-target>' +
      '<option value="products">产品列表</option>' +
      '<option value="tags">任务标签</option>' +
      '<option value="tasks">任务明细</option>' +
      '<option value="worklogs">整体工作日志</option>' +
      '<option value="tasklog">单个任务日志</option>' +
      '</select></label>' +
      '<label class="field settings-export__task is-hidden" data-export-task-wrap><span>选择任务</span>' +
      '<select class="input" data-export-task>' +
      (taskOptions || '<option value="">没有任务</option>') +
      '</select></label>' +
      '<div class="settings-export__actions">' +
      '<button type="button" class="button button--small" data-export-format="csv" data-icon="download">导出 CSV</button>' +
      '<button type="button" class="button button--quiet button--small" data-export-format="txt" data-icon="download">导出 TXT</button>' +
      '</div>' +
      '</div>' +
      '</section>'
    );
  }

  function importFullState(text) {
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      DayLog.toast.show('导入失败：不是有效的 JSON 文件', 'bad');
      return;
    }
    var state = parsed && parsed.state ? parsed.state : parsed;
    if (
      !state ||
      typeof state !== 'object' ||
      !Array.isArray(state.tasks) ||
      !Array.isArray(state.tags) ||
      !Array.isArray(state.products) ||
      !Array.isArray(state.worklogs)
    ) {
      DayLog.toast.show('导入失败：文件结构不完整', 'bad');
      return;
    }
    var counts = [
      '产品 ' + state.products.length + ' 条',
      '任务 ' + state.tasks.length + ' 条',
      '标签 ' + state.tags.length + ' 个',
      '工作日志 ' + state.worklogs.length + ' 条'
    ].join(' · ');
    DayLog.modal.confirm({
      message:
        '导入完整数据包会覆盖当前本机数据。\n\n' +
        counts +
        '\n\n建议先导出当前数据再导入。确定继续？',
      confirmLabel: '覆盖并导入',
      onConfirm: function () {
        try {
          window.localStorage.setItem(
            DayLog.store.storageKey,
            JSON.stringify(state)
          );
          window.location.reload();
        } catch (error) {
          DayLog.toast.show('导入失败：本地存储写入失败', 'bad');
        }
      }
    });
  }

  function sectionHTML(id) {
    if (id === 'theme') return themeHTML();
    if (id === 'nav') return navHTML();
    if (id === 'shortcuts') return shortcutHTML();
    if (id === 'stats') return statsHTML();
    if (id === 'work') return workHTML();
    if (id === 'version') return versionHTML();
    if (id === 'export') return exportHTML();
    return themeHTML();
  }

  function menuHTML() {
    return SECTIONS.map(function (section) {
      return (
        '<button type="button" class="settings-window__menu-item' +
        (section.id === 'theme' ? ' is-active' : '') +
        '" data-settings-tab="' +
        e(section.id) +
        '">' +
        '<span class="settings-window__menu-icon" data-icon="' +
        e(section.icon) +
        '" aria-hidden="true"></span>' +
        '<span>' +
        e(section.label) +
        '</span>' +
        '</button>'
      );
    }).join('');
  }

  function shellHTML() {
    return (
      '<div class="settings-window">' +
      '<aside class="settings-window__side">' +
      '<div class="settings-window__brand">' +
      '<span class="settings-window__eyebrow">本机</span>' +
      '<strong>设置</strong>' +
      '</div>' +
      '<nav class="settings-window__menu" aria-label="设置目录">' +
      menuHTML() +
      '</nav>' +
      '<button type="button" class="button button--quiet button--small settings-window__close" data-modal-close>关闭设置</button>' +
      '</aside>' +
      '<section class="settings-window__main">' +
      '<div class="settings-window__body" data-settings-body></div>' +
      '</section>' +
      '</div>'
    );
  }

  var opened = false;

  function open(initialTab) {
    if (opened) return null;
    var currentTab = SECTIONS.some(function (section) {
      return section.id === initialTab;
    })
      ? initialTab
      : 'theme';
    var recordingAction = null;
    var panelRef = null;
    var keyHandler = null;

    function renderBody(panel, keepScroll) {
      if (!panel) return;
      var body = panel.querySelector('[data-settings-body]');
      if (!body) return;
      var scrollTop = keepScroll ? body.scrollTop : 0;
      body.innerHTML = sectionHTML(currentTab);
      DayLog.icons.render(body);
      body.scrollTop = scrollTop;

      Array.prototype.forEach.call(
        panel.querySelectorAll('[data-settings-tab]'),
        function (button) {
          button.classList.toggle(
            'is-active',
            button.getAttribute('data-settings-tab') === currentTab
          );
        }
      );
    }

    function cleanup() {
      if (keyHandler) {
        document.removeEventListener('keydown', keyHandler, true);
        keyHandler = null;
      }
      recordingAction = null;
      DayLog.keymap.setRecording(false);
    }

    opened = true;
    var modal = DayLog.modal.open({
      label: '设置',
      className: 'panel--settings-window',
      html: shellHTML(),
      onClose: function () {
        opened = false;
        cleanup();
      },
      onMount: function (panel, close) {
        panelRef = panel;
        DayLog.icons.render(panel);
        renderBody(panel, false);

        function navConfig() {
          return DayLog.store.getNavSettings();
        }

        function refresh() {
          renderBody(panel, true);
        }

        function workPeriodRows() {
          var root = panel.querySelector('[data-work-periods]');
          return root
            ? Array.prototype.slice.call(root.querySelectorAll('[data-work-period]'))
            : [];
        }

        function refreshWorkPeriodButtons() {
          var rows = workPeriodRows();
          Array.prototype.forEach.call(rows, function (row) {
            var remove = row.querySelector('[data-remove-work-period]');
            if (remove) remove.disabled = rows.length <= 1;
          });
          var add = panel.querySelector('[data-add-work-period]');
          if (add) {
            add.innerHTML =
              DayLog.icons.get('plus') +
              (rows.length === 1 ? '新增第二条上下班' : '新增上下班');
          }
        }

        function saveWorkPeriods() {
          var rows = workPeriodRows();
          var periods = [];
          for (var i = 0; i < rows.length; i += 1) {
            var start = rows[i].querySelector('[data-period-start]').value;
            var end = rows[i].querySelector('[data-period-end]').value;
            if (!start || !end) {
              DayLog.toast.show('请填写完整的上下班时间', 'bad');
              return false;
            }
            if (end <= start) {
              DayLog.toast.show('下班时间需要晚于上班时间', 'bad');
              rows[i].querySelector('[data-period-end]').focus();
              return false;
            }
            periods.push({ start: start, end: end });
          }
          if (!periods.length) {
            DayLog.toast.show('至少保留一段上下班', 'bad');
            return false;
          }
          DayLog.store.saveWorkSchedule({ periods: periods });
          refreshWorkPeriodButtons();
          return true;
        }

        panel.addEventListener('change', function (event) {
          var periodTime = event.target.closest('[data-period-start], [data-period-end]');
          if (periodTime) {
            saveWorkPeriods();
            return;
          }

          var workTime = event.target.closest('[data-work-time]');
          if (workTime) {
            var schedulePatch = {};
            schedulePatch[workTime.getAttribute('data-work-time')] = workTime.value;
            DayLog.store.saveWorkSchedule(schedulePatch);
            return;
          }
          var backgroundMode = event.target.closest('[data-background-mode]');
          if (backgroundMode) {
            var bgCurrentSettings = DayLog.store.getBackgroundSettings();
            if (backgroundMode.value === 'image' && !bgCurrentSettings.image) {
              /* 选“自定义”但还没上传图片时，直接打开文件选择；取消则保持原模式。 */
              Array.prototype.forEach.call(
                panel.querySelectorAll('[data-background-mode]'),
                function (radio) {
                  radio.checked = radio.value === bgCurrentSettings.mode;
                }
              );
              var fileInput = panel.querySelector('[data-background-file]');
              if (fileInput) fileInput.click();
              return;
            }
            var colorField = panel.querySelector('[data-background-color]');
            var bgNext = DayLog.store.saveBackgroundSettings({
              mode: backgroundMode.value,
              color: colorField ? colorField.value : ''
            });
            DayLog.theme.applyBackground(bgNext);
            refresh();
            return;
          }

          var backgroundColor = event.target.closest('[data-background-color]');
          if (backgroundColor) {
            var colorNext = DayLog.store.saveBackgroundSettings({
              mode: 'color',
              color: backgroundColor.value
            });
            DayLog.theme.applyBackground(colorNext);
            Array.prototype.forEach.call(
              panel.querySelectorAll('[data-background-mode]'),
              function (radio) {
                radio.checked = radio.value === 'color';
              }
            );
            var colorGroup = backgroundColor.closest('.settings-appearance-group');
            var colorCurrent = colorGroup
              ? colorGroup.querySelector('.settings-appearance-group__current')
              : null;
            if (colorCurrent) colorCurrent.textContent = '纯色';
            var imagePanel = panel.querySelector('[data-background-image-panel]');
            if (imagePanel) imagePanel.hidden = true;
            return;
          }

          var backgroundFile = event.target.closest('[data-background-file]');
          if (backgroundFile) {
            var file = backgroundFile.files && backgroundFile.files[0];
            backgroundFile.value = '';
            if (!file) return;
            compressBackgroundImage(file, function (error, dataUrl) {
              if (error) {
                DayLog.toast.show(error, 'bad');
                return;
              }
              var imageNext = DayLog.store.saveBackgroundSettings({
                mode: 'image',
                image: dataUrl
              });
              DayLog.theme.applyBackground(imageNext);
              DayLog.toast.show('背景图片已更新');
              refresh();
            });
            return;
          }

          var statsOption = event.target.closest('[data-stats-option]');
          if (statsOption) {
            var optionPatch = {};
            optionPatch[statsOption.getAttribute('data-stats-option')] = Number(statsOption.value);
            DayLog.store.saveStatsConfig(optionPatch);
            return;
          }

          var sizeW = event.target.closest('[data-chart-size-w]');
          var sizeH = event.target.closest('[data-chart-size-h]');
          if (sizeW || sizeH) {
            var sizeId = (sizeW || sizeH).getAttribute(
              sizeW ? 'data-chart-size-w' : 'data-chart-size-h'
            );
            var currentConfig = DayLog.store.getStatsConfig();
            var nextSizes = Object.assign({}, currentConfig.chartSizes);
            var currentSize = nextSizes[sizeId] || { w: 1, h: 1 };
            nextSizes[sizeId] = {
              w: sizeW ? Number(sizeW.value) : currentSize.w,
              h: sizeH ? Number(sizeH.value) : currentSize.h
            };
            DayLog.store.saveStatsConfig({ chartSizes: nextSizes });
            return;
          }

          var statsToggle = event.target.closest('[data-stats-component]');
          if (statsToggle) {
            var currentStats = DayLog.store.getStatsComponents();
            var statsId = statsToggle.getAttribute('data-stats-component');
            var nextStats = currentStats.filter(function (id) {
              return id !== statsId;
            });
            if (statsToggle.checked) nextStats.push(statsId);
            DayLog.store.saveStatsComponents(nextStats);
            return;
          }

          var shiftWheel = event.target.closest('[data-shift-wheel]');
          if (shiftWheel) {
            DayLog.store.setShiftWheelSwitch(shiftWheel.checked);
            return;
          }

          var versionEnabled = event.target.closest('[data-version-enabled]');
          if (versionEnabled) {
            var interval = panel.querySelector('[data-version-interval]');
            DayLog.store.saveVersionBadgeSettings({
              enabled: versionEnabled.checked,
              intervalMs: interval ? Number(interval.value) : 6000
            });
            if (interval) interval.disabled = !versionEnabled.checked;
            return;
          }

          var versionInterval = event.target.closest('[data-version-interval]');
          if (versionInterval) {
            DayLog.store.saveVersionBadgeSettings({
              enabled: true,
              intervalMs: Number(versionInterval.value)
            });
            return;
          }

          var visible = event.target.closest('[data-nav-visible]');
          if (visible) {
            var config = navConfig();
            var name = visible.getAttribute('data-nav-visible');
            var hidden = config.hidden.filter(function (item) {
              return item !== name;
            });
            if (!visible.checked) hidden.push(name);
            DayLog.store.saveNavSettings(config.order, hidden);
            DayLog.nav.apply();
            refresh();
            return;
          }

          var target = event.target.closest('[data-export-target]');
          if (target) {
            var wrap = panel.querySelector('[data-export-task-wrap]');
            if (wrap) {
              wrap.classList.toggle('is-hidden', target.value !== 'tasklog');
            }
          }
        });

        panel.addEventListener('click', function (event) {
          var shortcutToggle = event.target.closest('[data-shortcut-toggle]');
          if (shortcutToggle && !event.target.closest('button')) {
            var shortcutRow = shortcutToggle.closest('[data-shortcut-row]');
            var drawer = shortcutRow
              ? shortcutRow.querySelector('.settings-shortcut-drawer')
              : null;
            if (drawer) {
              drawer.open = !drawer.open;
              shortcutToggle.setAttribute(
                'aria-expanded',
                drawer.open ? 'true' : 'false'
              );
            }
            return;
          }

          var pickBackground = event.target.closest('[data-pick-background-image]');
          if (pickBackground) {
            var bgFileInput = panel.querySelector('[data-background-file]');
            if (bgFileInput) bgFileInput.click();
            return;
          }

          var removeBackground = event.target.closest('[data-remove-background-image]');
          if (removeBackground) {
            var removed = DayLog.store.saveBackgroundSettings({
              mode: 'theme',
              image: ''
            });
            DayLog.theme.applyBackground(removed);
            DayLog.toast.show('已移除背景图片');
            refresh();
            return;
          }

          var themeChoice = event.target.closest('[data-theme-choice]');
          if (themeChoice) {
            var themeId = themeChoice.getAttribute('data-theme-choice');
            if (DayLog.theme.current().id === themeId) return;
            var keepThemeFocus = event.detail === 0;
            DayLog.theme.apply(themeId);
            DayLog.syncLine.pulse();
            renderBody(panel, true);
            if (keepThemeFocus) {
              var nextChoice = panel.querySelector('[data-theme-choice="' + themeId + '"]');
              if (nextChoice) nextChoice.focus({ preventScroll: true });
            }
            return;
          }

          var openDevlog = event.target.closest('[data-open-devlog-settings]');
          if (openDevlog) {
            close();
            DayLog.router.go('devlog');
            return;
          }

          var saveVersionTips = event.target.closest('[data-save-version-tips]');
          if (saveVersionTips) {
            var tipsField = panel.querySelector('[data-version-tips]');
            if (!tipsField) return;
            DayLog.store.saveVersionBadgeSettings({
              tips: tipsField.value.split(/\r?\n/)
            });
            DayLog.toast.show('版本提示已保存');
            refresh();
            return;
          }

          var addPeriod = event.target.closest('[data-add-work-period]');
          if (addPeriod) {
            var root = panel.querySelector('[data-work-periods]');
            var rows = workPeriodRows();
            var lastEnd = rows.length
              ? rows[rows.length - 1].querySelector('[data-period-end]').value
              : '17:00';
            var nextStart = addScheduleMinutes(lastEnd, 60);
            var nextEnd = addScheduleMinutes(nextStart, 180);
            if (root) {
              root.insertAdjacentHTML(
                'beforeend',
                workPeriodRowHTML({ start: nextStart, end: nextEnd }, rows.length + 1)
              );
              DayLog.icons.render(root);
            }
            saveWorkPeriods();
            return;
          }

          var removePeriod = event.target.closest('[data-remove-work-period]');
          if (removePeriod) {
            var periodRow = removePeriod.closest('[data-work-period]');
            if (!periodRow) return;
            if (workPeriodRows().length <= 1) {
              DayLog.toast.show('至少保留一段上下班', 'bad');
              return;
            }
            periodRow.parentNode.removeChild(periodRow);
            saveWorkPeriods();
            return;
          }

          var saveOffWork = event.target.closest('[data-save-offwork]');
          if (saveOffWork) {
            var offWorkField = panel.querySelector('[data-off-work-times]');
            var parsedOffWork = parseOffWorkTimes(
              offWorkField ? offWorkField.value : ''
            );
            if (parsedOffWork.error) {
              DayLog.toast.show(parsedOffWork.error, 'bad');
              return;
            }
            DayLog.store.saveWorkSchedule({
              offWorkTimes: parsedOffWork.list
            });
            if (offWorkField) offWorkField.value = parsedOffWork.list.join(', ');
            DayLog.toast.show('下班点已保存');
            return;
          }

          var resetOffWork = event.target.closest('[data-reset-offwork]');
          if (resetOffWork) {
            DayLog.store.saveWorkSchedule({ offWorkTimes: [] });
            var resetField = panel.querySelector('[data-off-work-times]');
            if (resetField) resetField.value = '';
            DayLog.toast.show('追加下班点已清空，仅保留下班时间');
            return;
          }

          var tab = event.target.closest('[data-settings-tab]');
          if (tab) {
            if (recordingAction) {
              recordingAction = null;
              DayLog.keymap.setRecording(false);
            }
            currentTab = tab.getAttribute('data-settings-tab');
            renderBody(panel, false);
            return;
          }

          var up = event.target.closest('[data-nav-up]');
          var down = event.target.closest('[data-nav-down]');
          if (up || down) {
            var config = navConfig();
            var name = (up || down).getAttribute(up ? 'data-nav-up' : 'data-nav-down');
            var index = config.order.indexOf(name);
            var next = up ? index - 1 : index + 1;
            if (index > -1 && next >= 0 && next < config.order.length) {
              config.order.splice(index, 1);
              config.order.splice(next, 0, name);
              DayLog.store.saveNavSettings(config.order, config.hidden);
              DayLog.nav.apply();
              refresh();
            }
            return;
          }

          var resetNav = event.target.closest('[data-nav-reset]');
          if (resetNav) {
            var current = navConfig();
            DayLog.store.saveNavSettings(
              DayLog.nav.all().map(function (item) {
                return item.name;
              }),
              current.hidden
            );
            DayLog.nav.apply();
            refresh();
            return;
          }

          var record = event.target.closest('[data-record-shortcut]');
          if (record) {
            recordingAction = {
              action: record.getAttribute('data-record-shortcut'),
              slot: Number(record.getAttribute('data-slot')) || 0
            };
            DayLog.keymap.setRecording(true);
            var row = record.closest('[data-shortcut-row]');
            if (row) row.classList.add('is-recording');
            record.textContent = '按下组合键…';
            return;
          }

          var clearShortcut = event.target.closest('[data-clear-shortcut]');
          if (clearShortcut) {
            DayLog.store.setKeyBinding(
              clearShortcut.getAttribute('data-clear-shortcut'),
              Number(clearShortcut.getAttribute('data-slot')) || 1,
              ''
            );
            DayLog.toast.show('组合键已清除');
            refresh();
            return;
          }

          var resetKeymap = event.target.closest('[data-reset-keymap]');
          if (resetKeymap) {
            DayLog.store.resetKeymap();
            DayLog.toast.show('快捷方式已恢复默认');
            refresh();
            return;
          }

          var fullExport = event.target.closest('[data-export-full]');
          if (fullExport) {
            var fullCounts = DayLog.exportData.full();
            DayLog.toast.show(
              '已导出完整数据：产品 ' + fullCounts.products +
                ' · 任务 ' + fullCounts.tasks +
                ' · 标签 ' + fullCounts.tags +
                ' · 日志 ' + fullCounts.worklogs
            );
            return;
          }

          var pickImport = event.target.closest('[data-pick-full-import]');
          if (pickImport) {
            var importInput = panel.querySelector('[data-import-full]');
            if (importInput) importInput.click();
            return;
          }

          var exportButton = event.target.closest('[data-export-format]');
          if (exportButton) {
            var format = exportButton.getAttribute('data-export-format');
            var target = panel.querySelector('[data-export-target]');
            var taskSelect = panel.querySelector('[data-export-task]');
            var kind = target ? target.value : '';
            var count = 0;
            if (kind === 'products') count = DayLog.exportData.products(format);
            else if (kind === 'tags') count = DayLog.exportData.tags(format);
            else if (kind === 'tasks') count = DayLog.exportData.tasks(format);
            else if (kind === 'worklogs') count = DayLog.exportData.worklogs(format);
            else if (kind === 'tasklog') {
              var taskId = taskSelect ? taskSelect.value : '';
              if (!taskId) {
                DayLog.toast.show('先选择要导出的任务', 'bad');
                return;
              }
              count = DayLog.exportData.taskLog(taskId, format);
            }
            DayLog.toast.show('已导出 ' + count + ' 条记录');
          }
        });

        keyHandler = function (event) {
          if (!recordingAction) return;
          if (!panelRef || !panelRef.isConnected) return;
          event.preventDefault();
          event.stopPropagation();
          if (event.key === 'Escape') {
            recordingAction = null;
            DayLog.keymap.setRecording(false);
            renderBody(panelRef, true);
            return;
          }
          var combo = DayLog.keymap.formatRecordEvent(event);
          if (!combo) return;
          var saved = DayLog.store.setKeyBinding(
            recordingAction.action,
            recordingAction.slot,
            combo
          );
          if (!saved) {
            DayLog.toast.show('这个组合键已被占用', 'bad');
            return;
          }
          recordingAction = null;
          DayLog.keymap.setRecording(false);
          DayLog.toast.show('快捷方式已更新为 ' + combo);
          renderBody(panelRef, true);
        };
        document.addEventListener('keydown', keyHandler, true);
      }
    });
    if (!modal) opened = false;
    return modal;
  }

  function isOpen() {
    return opened;
  }

  DayLog.settingsWindow = { open: open, isOpen: isOpen };
})(window.DayLog = window.DayLog || {});
