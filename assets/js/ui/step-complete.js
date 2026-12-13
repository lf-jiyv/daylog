/* ==========================================================================
   ui/step-complete.js
   当前任务点「完成」时，按标签工作流进入下一步；
   最后一步完成后结束任务，并触发完成反馈组件。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function fieldControl(field, common, value) {
    var current = value == null ? '' : value;
    if (field.type === 'textarea') {
      return '<textarea ' + common + ' class="input textarea" rows="2" placeholder="' +
        e(field.label) + '">' + e(current) + '</textarea>';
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

  function defaultFieldPrefill(field) {
    if (field.prefillNow && (field.type === 'time' || field.type === 'date')) {
      var d = new Date();
      var pad = function (n) { return String(n).padStart(2, '0'); };
      if (field.type === 'time') return pad(d.getHours()) + ':' + pad(d.getMinutes());
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
    return field.prefill == null ? '' : field.prefill;
  }

  function inputHTML(field, itemIndex) {
    var prefill = defaultFieldPrefill(field);
    var common =
      'data-step-item="' + itemIndex +
      '" data-step-field="' + e(field.key) +
      '" data-step-label="' + e(field.label) +
      '" data-prefill="' + e(field.prefillNow ? '' : prefill) + '"' +
      (field.digits ? ' data-digits="' + Number(field.digits) + '"' : '') +
      (field.required ? ' data-required="1"' : '');
    var control = fieldControl(field, common, prefill);
    var tag = field.type === 'multiselect' ? 'div' : 'label';
    return (
      '<' + tag + ' class="field' +
      (field.type === 'textarea' ? ' field--wide' : '') +
      '">' +
      '<span>' + e(field.label) +
      (field.required ? '<i class="required-mark" aria-label="必填">*</i>' : '') +
      '</span>' + control + '</' + tag + '>'
    );
  }

  function hasSubtask(items) {
    return (items || []).some(function (item) {
      return (item.fieldDefs || []).some(function (field) {
        if (field.type !== 'subtask') return false;
        var value = item.fields ? item.fields[field.key] : '';
        return value === true || value === 'true' || value === '是' || value === '1';
      });
    });
  }

  function open(task) {
    if (!task) return;
    var workflow = task.workflow || [];
    var last = Math.max(0, workflow.length - 1);
    var currentIndex = Math.min(Math.max(0, Number(task.workflowStep) || 0), last);
    var currentStep = workflow[currentIndex] || '当前步骤';
    var nextStep = currentIndex < last ? workflow[currentIndex + 1] : '';
    var isLast = !nextStep;
    var entersAudit = Number(task.auditStep) === currentIndex + 1;
    var logItems = DayLog.schema.stepLogsForStep(task, currentStep);
    if (!logItems.length && task.fieldDefs && task.fieldDefs.length) {
      logItems = [{
        id: 'legacy',
        step: currentStep,
        name: currentStep + '日志',
        fields: task.fieldDefs
      }];
    }

    var fieldsHTML = logItems
      .map(function (item, itemIndex) {
        return (
          '<fieldset class="step-log-item">' +
          '<legend>' +
          e(item.name) +
          '</legend>' +
          (item.fields.length
            ? '<div class="form-grid step-form__grid">' +
              item.fields
                .map(function (field) {
                  return inputHTML(field, itemIndex);
                })
                .join('') +
              '</div>'
            : '<p class="step-log-item__empty">这个日志项没有字段。</p>') +
          '</fieldset>'
        );
      })
      .join('');

    var html =
      '<form class="step-form" novalidate>' +
      '<div class="tag-context">' +
      '<span class="tag">' +
      e(task.tagName || '无标签') +
      '</span>' +
      '<span class="tag-context__time">' +
      e(task.title) +
      '</span>' +
      '</div>' +
      '<div class="step-transition">' +
      '<div class="step-transition__item">' +
      '<span>当前步骤</span><strong>' +
      e(currentStep) +
      '</strong></div>' +
      '<span class="step-transition__arrow" aria-hidden="true">→</span>' +
      '<div class="step-transition__item">' +
      '<span>' +
      (isLast ? '工作流' : '下一步') +
      '</span><strong>' +
      (isLast ? '完成并结束任务' : e(nextStep)) +
      '</strong></div>' +
      '</div>' +
      (fieldsHTML || '') +
      '<label class="field"><span>相关说明（选填）</span>' +
      '<textarea class="input textarea" data-step-detail rows="3" maxlength="300" ' +
      'placeholder="这一步做了什么、结果如何"></textarea></label>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '<button type="submit" class="button">' +
      (isLast
        ? '完成并结束任务'
        : entersAudit
          ? '确认提交，进入审核'
          : '确认完成，进入下一步') +
      '</button>' +
      '</div>' +
      '</form>';

    DayLog.modal.open({
      label: isLast
        ? '完成整个工作流'
        : entersAudit
          ? '提交并进入审核'
          : '完成当前步骤',
      className: 'panel--step',
      html: html,
      onMount: function (panel, close) {
        var form = panel.querySelector('form');
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          var itemValues = logItems.map(function () {
            return {};
          });
          var missing = null;
          Array.prototype.forEach.call(form.querySelectorAll('[data-step-field]'), function (input) {
            var key = input.getAttribute('data-step-field');
            var itemIndex = Number(input.getAttribute('data-step-item'));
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
              input.setAttribute(
                'data-digits-error',
                digitsError
              );
            }
            if (value && itemValues[itemIndex]) itemValues[itemIndex][key] = value;
          });
          if (missing) {
            var digitsError = missing.getAttribute('data-digits-error');
            DayLog.toast.show(
              digitsError
                ? '「' + missing.getAttribute('data-step-label') + '」' + digitsError
                : '请填写或修改「' + missing.getAttribute('data-step-label') + '」',
              'bad'
            );
            missing.focus();
            return;
          }

          var items = logItems.map(function (item, index) {
            return {
              id: item.id,
              name: item.name,
              fields: itemValues[index],
              fieldDefs: item.fields
            };
          });
          var firstItem = items[0] || { fields: {}, fieldDefs: [] };
          var detail = form.querySelector('[data-step-detail]').value.replace(/^\s+|\s+$/g, '');
          var result = DayLog.store.completeWorkflowStep(task.id, {
            items: items,
            fields: firstItem.fields,
            fieldDefs: firstItem.fieldDefs,
            detail: detail
          });
          if (!result) {
            DayLog.toast.show('步骤更新失败', 'bad');
            return;
          }
          var spawnSubtask = hasSubtask(items);
          if (spawnSubtask && result.task) {
            window.setTimeout(function () {
              DayLog.tagPicker.open({
                prefill: { relatedNumbers: [result.task.number] }
              });
            }, 120);
          }
          close();
          if (result.finished) {
            DayLog.toast.show('工作流已完成，任务自动结束');
            window.setTimeout(function () {
              DayLog.feedback.show(result.task, { step: result.step });
              if (DayLog.dayStatusBar) DayLog.dayStatusBar.refresh();
            }, 80);
          } else if (result.inprocess) {
            DayLog.toast.show('已提交，任务进入「流程中」');
          } else {
            DayLog.toast.show('已进入「' + result.nextStep + '」');
          }
        });
      }
    });
  }

  DayLog.stepComplete = { open: open };
})(window.DayLog = window.DayLog || {});
