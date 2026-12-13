/* ==========================================================================
   ui/log-viewer.js
   任务日志窗口：从整体工作日志中引用该任务的记录。
   默认纯文本展示；单条日志可切换编辑，保存会同步回当天工作日志。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function inputPrefill(field) {
    if (field.prefillNow && (field.type === 'time' || field.type === 'date')) {
      var d = new Date();
      var pad = function (n) { return String(n).padStart(2, '0'); };
      if (field.type === 'time') return pad(d.getHours()) + ':' + pad(d.getMinutes());
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
    if (field.type === 'datetime') {
      return DayLog.format.dateTimeInputValue(field.prefill || '');
    }
    return field.prefill == null ? '' : String(field.prefill);
  }

  function fieldControl(field, common, value) {
    var current = value == null ? '' : value;
    if (field.type === 'textarea') {
      return '<textarea ' + common + ' class="input textarea" rows="2">' + e(current) + '</textarea>';
    }
    if (field.type === 'time') {
      return '<input ' + common + ' class="input" type="time" value="' + e(current) + '" />';
    }
    if (field.type === 'date') {
      return '<input ' + common + ' class="input" type="date" value="' + e(current) + '" />';
    }
    if (field.type === 'datetime') {
      return '<input ' + common + ' class="input" type="datetime-local" value="' +
        e(DayLog.format.dateTimeInputValue(current)) + '" />';
    }
    if (field.type === 'number') {
      return '<input ' + common + ' class="input" type="number" step="any" value="' + e(current) + '" />';
    }
    if (field.type === 'select') {
      return '<select ' + common + ' class="input"><option value="">请选择</option>' +
        (field.options || []).map(function (option) {
          return '<option value="' + e(option) + '"' +
            (String(current) === option ? ' selected' : '') + '>' + e(option) + '</option>';
        }).join('') + '</select>';
    }
    if (field.type === 'multiselect') {
      return DayLog.fieldControls.multiselectHTML(field, common, current);
    }
    if (field.type === 'checkbox' || field.type === 'subtask') {
      return '<label class="tag-checkbox"><input ' + common + ' type="checkbox"' +
        (current === true || current === 'true' || current === '是' || current === '1' ? ' checked' : '') +
        ' /><span>是</span></label>';
    }
    return '<input ' + common + ' class="input" type="text" maxlength="120" value="' + e(current) + '" />';
  }

  function fieldInput(field, itemIndex, value) {
    var prefill = inputPrefill(field);
    var common =
      'data-view-item="' + itemIndex +
      '" data-view-field="' + e(field.key) +
      '" data-view-label="' + e(field.label) +
      '" data-prefill="' + e(field.prefillNow ? '' : prefill) + '"' +
      (field.digits ? ' data-digits="' + Number(field.digits) + '"' : '') +
      (field.required ? ' data-required="1"' : '');
    var tag = field.type === 'multiselect' ? 'div' : 'label';
    return (
      '<' + tag + ' class="field' +
      (field.type === 'textarea' ? ' field--wide' : '') +
      '"><span>' + e(field.label) +
      (field.required ? '<i class="required-mark">*</i>' : '') +
      '</span>' + fieldControl(field, common, value == null ? prefill : value) + '</' + tag + '>'
    );
  }

  function editFieldsHTML(log) {
    if (!log.items || !log.items.length) return '';
    return log.items
      .map(function (item, itemIndex) {
        return (
          '<fieldset class="step-log-item">' +
          '<legend>' +
          e(item.name) +
          '</legend>' +
          (item.fieldDefs && item.fieldDefs.length
            ? '<div class="form-grid log-view__grid">' +
              item.fieldDefs
                .map(function (field) {
                  return fieldInput(field, itemIndex, item.fields ? item.fields[field.key] : '');
                })
                .join('') +
              '</div>'
            : '<p class="step-log-item__empty">这个日志项没有字段。</p>') +
          '</fieldset>'
        );
      })
      .join('');
  }

  function plainFieldsHTML(log) {
    if (!log.items || !log.items.length) return '';
    return (
      '<div class="log-plain__fields">' +
      log.items
        .map(function (item) {
          var values = (item.fieldDefs || [])
            .map(function (field) {
              var value = item.fields ? item.fields[field.key] : '';
              if (value == null || value === '') return '';
              if (field.type === 'datetime') value = DayLog.format.dateTimeLabel(value);
              return e(field.label) + '：' + e(String(value));
            })
            .filter(Boolean)
            .join(' · ');
          return (
            '<span class="log-plain__item"><b>' +
            e(item.name) +
            '</b>' +
            (values ? ' ' + values : '') +
            '</span>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function plainRowHTML(log, rowIndex) {
    return (
      '<section class="log-plain" data-log-row data-row-index="' +
      rowIndex +
      '" data-editing="0">' +
      '<div class="log-plain__head">' +
      '<time>' +
      e(DayLog.format.timeLabel(log.at)) +
      '</time>' +
      '<span class="tag tag--quiet">' +
      e(DayLog.workLog.typeLabel(log.type)) +
      '</span>' +
      '<span class="log-plain__actions">' +
      '<button type="button" class="icon-btn icon-btn--sm" data-edit-log data-icon="edit" ' +
      'aria-label="编辑这条日志" title="编辑"></button>' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-delete-log ' +
      'data-icon="trash" aria-label="删除这条日志" title="删除"></button>' +
      '</span>' +
      '</div>' +
      '<p class="log-plain__text">' +
      e(log.text || '') +
      '</p>' +
      plainFieldsHTML(log) +
      '</section>'
    );
  }

  function editRowHTML(log, rowIndex) {
    return (
      '<section class="log-edit-row" data-log-row data-row-index="' +
      rowIndex +
      '" data-editing="1">' +
      '<div class="log-edit-row__head">' +
      '<time>' +
      e(DayLog.format.timeLabel(log.at)) +
      '</time>' +
      '<span class="tag tag--quiet">' +
      e(DayLog.workLog.typeLabel(log.type)) +
      '</span>' +
      '<span class="log-plain__actions">' +
      '<button type="button" class="icon-btn icon-btn--sm" data-done-log data-icon="check" ' +
      'aria-label="完成编辑" title="完成编辑"></button>' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-delete-log ' +
      'data-icon="trash" aria-label="删除这条日志" title="删除"></button>' +
      '</span>' +
      '</div>' +
      '<label class="field"><span>日志文字</span>' +
      '<textarea class="input textarea" data-view-text rows="2" maxlength="500">' +
      e(log.text || '') +
      '</textarea></label>' +
      editFieldsHTML(log) +
      '</section>'
    );
  }

  function open(task) {
    if (!task) return;
    var viewLogs = clone(DayLog.store.getTaskWorkLogs(task.id) || []).reverse();
    viewLogs.forEach(function (log) {
      if ((!log.items || !log.items.length) && log.fieldDefs && log.fieldDefs.length) {
        log.items = [{
          id: 'legacy',
          name: '日志',
          fields: log.fields || {},
          fieldDefs: log.fieldDefs
        }];
      }
    });
    var days = Object.create(null);
    viewLogs.forEach(function (log) {
      days[log.date] = true;
    });
    var dayCount = Object.keys(days).length;
    var editing = Object.create(null);
    var renderLimit = 30;

    var html =
      '<form class="log-viewer" novalidate>' +
      '<div class="log-viewer__task">' +
      '<strong>' +
      e(DayLog.format.taskLabel(task)) +
      '</strong>' +
      '<span>引用工作日志 · ' +
      viewLogs.length +
      ' 条 · 跨 ' +
      dayCount +
      ' 天 · 最新在前</span>' +
      '</div>' +
      '<div class="log-viewer__rows" data-log-rows>' +
      '<div class="log-loading">正在展开日志…</div>' +
      '</div>' +
      '<div class="log-viewer__footer">' +
      '<div class="log-viewer__hint">' +
      '<button type="button" class="button button--quiet button--small" data-add-log-draft ' +
      'data-icon="plus">新增日志</button>' +
      '<span>新增写入今天，修改会同步整体工作日志</span>' +
      '</div>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '<button type="submit" class="button">保存日志</button>' +
      '</div>' +
      '</div>' +
      '</form>';

    function dateDivider(date) {
      return (
        '<div class="log-date-sep">' +
        '<span>' +
        e(DayLog.format.dateLabel(date)) +
        '</span>' +
        '<button type="button" class="log-date-sep__link" data-open-day="' +
        e(date) +
        '">在当天日志中查看</button>' +
        '</div>'
      );
    }

    function renderRows(panel) {
      var root = panel.querySelector('[data-log-rows]');
      if (!viewLogs.length) {
        root.innerHTML =
          '<div class="empty empty--list"><p class="empty__text">这个任务还没有工作日志。<br />点「新增日志」会写入今天的工作日志。</p></div>';
        DayLog.icons.render(root);
        return;
      }
      var lastDate = '';
      var visible = viewLogs.slice(0, renderLimit);
      var rows = visible
        .map(function (log, index) {
          var html = '';
          if (log.date !== lastDate) {
            html += dateDivider(log.date);
            lastDate = log.date;
          }
          html += editing[log.id] ? editRowHTML(log, index) : plainRowHTML(log, index);
          return html;
        })
        .join('');
      if (viewLogs.length > renderLimit) {
        rows +=
          '<button type="button" class="button button--quiet button--small log-load-more" ' +
          'data-load-more>加载更多（剩余 ' +
          (viewLogs.length - renderLimit) +
          ' 条）</button>';
      }
      root.innerHTML = rows;
      DayLog.icons.render(root);
    }

    DayLog.modal.open({
      label: '任务日志（引用工作日志）',
      className: 'panel--log-viewer',
      html: html,
      onMount: function (panel, close) {
        var form = panel.querySelector('form');
        window.requestAnimationFrame(function () {
          if (!panel.isConnected) return;
          try {
            renderRows(panel);
          } catch (error) {
            if (window.console && console.error) console.error('[DayLog] log render failed:', error);
            var root = panel.querySelector('[data-log-rows]');
            if (root) {
              root.innerHTML =
                '<div class="empty empty--list"><p class="empty__text">日志加载失败，请关闭后重试。</p></div>';
            }
          }
        });

        function collect() {
          var missing = null;
          Array.prototype.forEach.call(
            panel.querySelectorAll('[data-log-row][data-editing="1"]'),
            function (row) {
              var index = Number(row.getAttribute('data-row-index'));
              var log = viewLogs[index];
              if (!log) return;
              log.text = row.querySelector('[data-view-text]').value.replace(/^\s+|\s+$/g, '') || '填写日志';
              (log.items || []).forEach(function (item, itemIndex) {
                var values = {};
                Array.prototype.forEach.call(
                  row.querySelectorAll('[data-view-item="' + itemIndex + '"]'),
                  function (input) {
                    var key = input.getAttribute('data-view-field');
                    var value = DayLog.schema.readFieldValue(input);
                    var effectivelyEmpty =
                      input.type === 'checkbox' ? !input.checked : !value;
                    if (input.getAttribute('data-required') === '1' && effectivelyEmpty && !missing) {
                      missing = input;
                    }
                    var digitsError = DayLog.schema.numberDigitsError(
                      { digits: Number(input.getAttribute('data-digits')) || 0 },
                      value
                    );
                    if (digitsError && !missing) {
                      missing = input;
                      input.setAttribute('data-digits-error', digitsError);
                    }
                    if (value) values[key] = value;
                  }
                );
                item.fields = values;
              });
              var first = (log.items || [])[0];
              if (first) {
                log.fields = first.fields;
                log.fieldDefs = first.fieldDefs;
              }
            }
          );
          return { missing: missing };
        }

        function finishEditing() {
          var result = collect();
          if (result.missing) {
            var digitsError = result.missing.getAttribute('data-digits-error');
            DayLog.toast.show(
              digitsError
                ? '「' + result.missing.getAttribute('data-view-label') + '」' + digitsError
                : '请填写或修改「' + result.missing.getAttribute('data-view-label') + '」',
              'bad'
            );
            result.missing.focus();
            return false;
          }
          return true;
        }

        form.addEventListener('submit', function (event) {
          event.preventDefault();
          if (!finishEditing()) return;
          DayLog.store.saveTaskWorkLogs(task.id, viewLogs);
          close();
          DayLog.toast.show('日志已保存到工作日志');
        });

        panel.querySelector('[data-add-log-draft]').addEventListener('click', function () {
          if (!finishEditing()) return;
          var step = (task.workflow || [])[task.workflowStep] || '';
          var items = DayLog.schema.stepLogsForStep(task, step);
          if (!items.length && task.fieldDefs && task.fieldDefs.length) {
            items = [{
              id: 'legacy',
              step: step,
              name: (step || '任务') + '日志',
              fields: task.fieldDefs
            }];
          }
          var draftItems = items.map(function (item) {
            var values = {};
            item.fields.forEach(function (field) {
              if (field.prefill) values[field.key] = field.prefill;
            });
            return {
              id: item.id,
              name: item.name,
              fields: values,
              fieldDefs: item.fields
            };
          });
          var now = DayLog.schema.nowISO();
          var draft = {
            id: DayLog.schema.newWorkLogId(),
            at: now,
            date: DayLog.format.dateKey(new Date()),
            taskId: task.id,
            step: step,
            type: 'entry',
            text: '填写日志',
            fields: draftItems[0] ? draftItems[0].fields : {},
            fieldDefs: draftItems[0] ? draftItems[0].fieldDefs : [],
            items: draftItems,
            seconds: 0
          };
          viewLogs.unshift(draft);
          editing[draft.id] = true;
          renderRows(panel);
          var rows = panel.querySelector('[data-log-rows]');
          if (rows.firstElementChild) rows.firstElementChild.scrollIntoView({ block: 'nearest' });
          var firstInput = rows.querySelector('[data-view-text]');
          if (firstInput) firstInput.focus();
        });

        panel.querySelector('[data-log-rows]').addEventListener('click', function (event) {
          var dayButton = event.target.closest('[data-open-day]');
          if (dayButton) {
            var date = dayButton.getAttribute('data-open-day');
            close();
            DayLog.router.go('logs', { date: date, month: date.slice(0, 7) });
            return;
          }

          var loadMore = event.target.closest('[data-load-more]');
          if (loadMore) {
            collect();
            renderLimit += 30;
            renderRows(panel);
            return;
          }

          var row = event.target.closest('[data-log-row]');
          if (!row) return;
          var index = Number(row.getAttribute('data-row-index'));
          var log = viewLogs[index];
          if (!log) return;

          if (event.target.closest('[data-edit-log]')) {
            collect();
            editing[log.id] = true;
            renderRows(panel);
            var input = panel.querySelector('[data-log-row][data-row-index="' + index + '"] [data-view-text]');
            if (input) input.focus();
            return;
          }

          if (event.target.closest('[data-done-log]')) {
            if (!finishEditing()) return;
            editing[log.id] = false;
            renderRows(panel);
            return;
          }

          if (event.target.closest('[data-delete-log]')) {
            collect();
            viewLogs.splice(index, 1);
            renderRows(panel);
          }
        });
      }
    });
  }

  DayLog.logViewer = { open: open };
})(window.DayLog = window.DayLog || {});
