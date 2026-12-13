/* ==========================================================================
   ui/tag-editor.js
   标签 = 名称 + 工作流 + 步骤 / 参数行 / 项。
   步骤独立维护，工作流只负责展示并支持点击跳转。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function itemTypeOptions(selected) {
    return Object.keys(DayLog.schema.TAG_ITEM_TYPES)
      .map(function (type) {
        return (
          '<option value="' +
          type +
          '"' +
          (type === selected ? ' selected' : '') +
          '>' +
          DayLog.schema.TAG_ITEM_TYPES[type].label +
          '</option>'
        );
      })
      .join('');
  }

  function prefillControl(item, type) {
    var value = item.prefill == null ? '' : String(item.prefill);
    var options = item.options || [];
    if (type === 'textarea') {
      return '<textarea class="input textarea" data-item-prefill rows="2">' + e(value) + '</textarea>';
    }
    if (type === 'number') {
      return '<input class="input" data-item-prefill type="number" step="any" value="' + e(value) + '" />';
    }
    if (type === 'time' || type === 'date') {
      return '<label class="tag-checkbox"><input type="checkbox" data-item-prefill-now' +
        (item.prefillNow ? ' checked' : '') +
        ' /><span>是否默认当前</span></label>';
    }
    if (type === 'select') {
      return '<select class="input" data-item-prefill><option value="">不预填</option>' +
        options.map(function (option) {
          return '<option value="' + e(option) + '"' + (value === option ? ' selected' : '') + '>' +
            e(option) + '</option>';
        }).join('') + '</select>';
    }
    if (type === 'multiselect') {
      return '<textarea class="input textarea" data-item-prefill rows="3" ' +
        'placeholder="每行一个预填值，例如：&#10;已评审&#10;待归档">' +
        e(DayLog.schema.prefillValues(value).join('\n')) +
        '</textarea>';
    }
    if (type === 'checkbox' || type === 'subtask') {
      return '<label class="tag-checkbox"><input type="checkbox" data-item-prefill' +
        (value === 'true' || value === '是' || value === '1' ? ' checked' : '') +
        ' /><span>是否预先勾选</span></label>';
    }
    return '<input class="input" data-item-prefill type="text" maxlength="120" value="' + e(value) + '" />';
  }

  function itemHTML(item) {
    var type = item.type || 'text';
    var dropdown = type === 'select' || type === 'multiselect';
    return (
      '<details class="tag-item" data-item data-item-id="' +
      e(item.id || DayLog.schema.newItemId()) +
      '" data-item-type="' +
      e(type) +
      '">' +
      '<summary class="tag-item__summary">' +
      '<span class="tag-item__summary-main">' +
      '<span class="tag-item__summary-type" data-item-summary-type>' +
      e((DayLog.schema.TAG_ITEM_TYPES[type] || DayLog.schema.TAG_ITEM_TYPES.text).label) +
      '</span>' +
      '<span class="tag-item__summary-required" data-item-summary-required' +
      (item.required ? '' : ' hidden') +
      '>必填</span>' +
      '</span>' +
      '<span class="tag-item__caret" aria-hidden="true">▾</span>' +
      '</summary>' +
      '<div class="tag-item__panel">' +
      '<label class="field"><span>种类</span>' +
      '<select class="input" data-item-type-select>' +
      itemTypeOptions(type) +
      '</select></label>' +
      '<label class="field" data-item-content-wrap' +
      (type === 'checkbox' || type === 'subtask' ? '' : ' hidden') +
      '><span>内容</span>' +
      '<input class="input" data-item-content type="text" maxlength="80" value="' +
      e(item.content || '') +
      '" placeholder="勾选框旁边的文字" /></label>' +
      '<label class="tag-field-required"><input type="checkbox" data-item-required ' +
      (item.required ? 'checked' : '') +
      ' /> 必填</label>' +
      '<label class="field" data-item-digits-wrap' +
      (type === 'number' ? '' : ' hidden') +
      '><span>数字位数（0 = 不限）</span>' +
      '<input class="input" data-item-digits type="number" min="0" max="12" step="1" value="' +
      e(Number(item.digits) || 0) +
      '" /></label>' +
      '<label class="field" data-item-options-wrap' +
      (dropdown ? '' : ' hidden') +
      '><span>具体参数（每行一个选项）</span>' +
      '<textarea class="input textarea" data-item-options rows="3" placeholder="选项一&#10;选项二">' +
      e((item.options || []).join('\n')) +
      '</textarea></label>' +
      '<div class="field"><span>预填项</span>' +
      '<div data-item-prefill-wrap>' +
      prefillControl(item, type) +
      '</div></div>' +
      '<div class="tag-item__actions">' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-remove-item ' +
      'data-icon="trash" aria-label="删除项" title="删除项"></button>' +
      '</div>' +
      '</div>' +
      '</details>'
    );
  }

  function rowHTML(row) {
    return (
      '<div class="tag-param-row" data-param-row data-row-id="' +
      e(row.id || DayLog.schema.newRowId()) +
      '">' +
      '<div class="tag-param-row__head">' +
      '<input class="input tag-param-row__name" data-row-name type="text" maxlength="40" ' +
      'placeholder="参数行名称" value="' +
      e(row.name || '') +
      '" />' +
      '<label class="tag-row-detail"><input type="checkbox" data-row-detail ' +
      (row.showInDetail ? 'checked' : '') +
      ' /> 在明细中显示</label>' +
      '<button type="button" class="icon-btn icon-btn--sm" data-add-item data-icon="plus" ' +
      'aria-label="新增项" title="新增项"></button>' +
      '<button type="button" class="icon-btn icon-btn--sm" data-row-up data-icon="chevronUp" ' +
      'aria-label="上移参数行" title="上移"></button>' +
      '<button type="button" class="icon-btn icon-btn--sm" data-row-down data-icon="chevronDown" ' +
      'aria-label="下移参数行" title="下移"></button>' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-remove-row ' +
      'data-icon="trash" aria-label="删除参数行" title="删除参数行"></button>' +
      '</div>' +
      '<div class="tag-param-row__items" data-param-row__items>' +
      (row.items || []).map(itemHTML).join('') +
      '</div>' +
      '</div>'
    );
  }

  function stepHTML(step, index) {
    var fixed = index === 0 || step.name === '创建';
    return (
      '<section class="tag-editor-step" data-editor-step data-step-id="' +
      e(step.id || DayLog.schema.newStepId()) +
      '">' +
      '<header class="tag-editor-step__head">' +
      '<input class="input tag-editor-step__name" data-step-name type="text" maxlength="30" ' +
      'placeholder="步骤名称" value="' +
      e(step.name || '') +
      '"' +
      (fixed ? ' disabled' : '') +
      ' />' +
      '<label class="tag-step-count"><input type="checkbox" data-step-count ' +
      (step.countTime ? 'checked' : '') +
      ' /> 不计入用时</label>' +
      '<label class="tag-audit-toggle"><input type="checkbox" data-step-audit ' +
      (step.auditEnabled ? 'checked' : '') +
      ' /> 启用审核</label>' +
      '<button type="button" class="icon-btn icon-btn--sm" data-add-row data-icon="plus" ' +
      'aria-label="新增参数行" title="新增参数行"></button>' +
      (!fixed
        ? '<button type="button" class="icon-btn icon-btn--sm" data-step-up data-icon="chevronUp" ' +
          'aria-label="上移步骤" title="上移"></button>' +
          '<button type="button" class="icon-btn icon-btn--sm" data-step-down data-icon="chevronDown" ' +
          'aria-label="下移步骤" title="下移"></button>' +
          '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-remove-step ' +
          'data-icon="trash" aria-label="删除步骤" title="删除步骤"></button>'
        : '') +
      '</header>' +
      '<div class="tag-editor-step__rows" data-step-rows>' +
      (step.rows || []).map(rowHTML).join('') +
      '</div>' +
      '<p class="tag-editor-step__empty"' +
      ((step.rows || []).length ? ' hidden' : '') +
      '>还没有参数行。</p>' +
      '</section>'
    );
  }

  function workflowChipsHTML(steps) {
    return steps
      .map(function (step, index) {
        return (
          '<button type="button" class="tag-workflow-chip' +
          (index === 0 ? ' is-fixed' : '') +
          (step.auditEnabled ? ' tag-workflow-chip--audit' : '') +
          '" data-jump-step="' +
          e(step.id || '') +
          '" title="' +
          (step.auditEnabled ? '该步骤为审核步骤' : '') +
          '">' +
          e(step.name || '未命名步骤') +
          (step.auditEnabled && step.name !== '审核'
            ? '<span class="tag-workflow-chip__audit">审核</span>'
            : '') +
          '</button>'
        );
      })
      .join('<span class="tag-workflow-arrow">→</span>');
  }

  function workflowHTML(steps) {
    var chips = workflowChipsHTML(steps);
    return (
      '<div class="tag-workflow-strip" data-workflow-strip>' +
      '<div class="tag-workflow-strip__head">' +
      '<strong>工作流</strong>' +
      '<button type="button" class="icon-btn icon-btn--sm" data-add-step data-icon="plus" ' +
      'aria-label="新增步骤" title="新增步骤"></button>' +
      '</div>' +
      '<div class="tag-workflow-chips" data-workflow-chips>' +
      chips +
      '</div>' +
      '</div>'
    );
  }

  function open(tag) {
    var isEdit = !!tag;
    var data = tag || DayLog.schema.createTag({ name: '' });
    var steps = DayLog.schema.normalizeTagSteps(data.steps);
    if (!steps.length) steps = [DayLog.schema.createTagStep('创建')];

    var html =
      '<form class="tag-editor tag-editor--builder" novalidate>' +
      '<label class="field field--hero">' +
      '<span class="sr-only">标签名称</span>' +
      '<input class="input input--hero" name="tagName" type="text" maxlength="30" ' +
      'placeholder="标签名称，如：项目跟进" value="' +
      e(isEdit ? tag.name : '') +
      '" autofocus />' +
      '</label>' +
      workflowHTML(steps) +
      '<div class="tag-editor-steps" data-editor-steps>' +
      steps.map(stepHTML).join('') +
      '</div>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '<button type="submit" class="button">' +
      (isEdit ? '保存标签' : '创建标签') +
      '</button>' +
      '</div>' +
      '</form>';

    DayLog.modal.open({
      label: isEdit ? '编辑标签' : '新建标签',
      className: 'panel--tag-editor',
      html: html,
      onMount: function (panel, close) {
        var form = panel.querySelector('form');
        var stepsRoot = form.querySelector('[data-editor-steps]');
        var workflowChips = form.querySelector('[data-workflow-chips]');
        DayLog.icons.render(form);

        /* 项设置面板是绝对定位下拉；贴近窗口边缘时翻转方向，避免被设置窗口裁掉。 */
        function positionItemPanel(itemNode) {
          var panel = itemNode.querySelector('.tag-item__panel');
          if (!panel) return;
          panel.style.top = '';
          panel.style.bottom = '';
          panel.style.left = '';
          panel.style.right = '';
          var modal = itemNode.closest('.panel');
          var bounds = modal
            ? modal.getBoundingClientRect()
            : { top: 0, bottom: window.innerHeight, left: 0, right: window.innerWidth };
          var anchor = itemNode.getBoundingClientRect();
          var rect = panel.getBoundingClientRect();
          var spaceBelow = Math.max(80, bounds.bottom - anchor.bottom - 10);
          var spaceAbove = Math.max(80, anchor.top - bounds.top - 10);
          if (rect.height > spaceBelow && spaceAbove > spaceBelow) {
            panel.style.top = 'auto';
            panel.style.bottom = 'calc(100% + 4px)';
            panel.style.maxHeight = Math.round(spaceAbove) + 'px';
          } else {
            panel.style.maxHeight = Math.round(spaceBelow) + 'px';
          }
          panel.style.overflowY = 'auto';
          if (rect.width > 0 && anchor.left + rect.width > bounds.right - 10) {
            panel.style.left = 'auto';
            panel.style.right = '0';
          }
        }

        function prefillError(itemNode) {
          var type = itemNode.querySelector('[data-item-type-select]').value;
          if (type !== 'multiselect') return '';
          var values = DayLog.schema.prefillValues(
            (itemNode.querySelector('[data-item-prefill]') || {}).value || ''
          );
          if (!values.length) return '';
          var options = (itemNode.querySelector('[data-item-options]').value || '')
            .split(/\r?\n/)
            .map(function (value) { return value.replace(/^\s+|\s+$/g, ''); })
            .filter(Boolean);
          var invalid = values.filter(function (value) {
            return options.indexOf(value) === -1;
          });
          if (!invalid.length) return '';
          return '预填项「' + invalid.join('、') + '」不在具体参数中';
        }

        function validateItemPrefill(itemNode) {
          var message = prefillError(itemNode);
          if (!message) return true;
          DayLog.toast.show(message, 'bad');
          return false;
        }

        form.addEventListener(
          'toggle',
          function (event) {
            var itemNode = event.target.closest
              ? event.target.closest('[data-item]')
              : null;
            if (!itemNode) return;
            if (itemNode.open) {
              window.requestAnimationFrame(function () {
                positionItemPanel(itemNode);
              });
            } else {
              validateItemPrefill(itemNode);
            }
          },
          true
        );

        function currentSteps() {
          var result = [];
          Array.prototype.forEach.call(
            stepsRoot.querySelectorAll('[data-editor-step]'),
            function (section) {
              var step = {
                id: section.getAttribute('data-step-id') || DayLog.schema.newStepId(),
                name: section.querySelector('[data-step-name]').value.replace(/^\s+|\s+$/g, ''),
                countTime: section.querySelector('[data-step-count]').checked,
                auditEnabled: section.querySelector('[data-step-audit]').checked,
                rows: []
              };
              Array.prototype.forEach.call(
                section.querySelectorAll('[data-param-row]'),
                function (rowNode) {
                  var row = {
                    id: rowNode.getAttribute('data-row-id') || DayLog.schema.newRowId(),
                    name: rowNode.querySelector('[data-row-name]').value.replace(/^\s+|\s+$/g, ''),
                    showInDetail: !!(
                      rowNode.querySelector('[data-row-detail]') &&
                      rowNode.querySelector('[data-row-detail]').checked
                    ),
                    items: []
                  };
                  Array.prototype.forEach.call(
                    rowNode.querySelectorAll('[data-item]'),
                    function (itemNode) {
                      var type = itemNode.querySelector('[data-item-type-select]').value;
                      var prefillInput = itemNode.querySelector('[data-item-prefill]');
                      var prefill = '';
                      if (prefillInput) {
                        if (prefillInput.type === 'checkbox') {
                          prefill = prefillInput.checked ? 'true' : '';
                        } else if (prefillInput.multiple) {
                          prefill = Array.prototype.map
                            .call(prefillInput.selectedOptions || [], function (option) {
                              return option.value;
                            })
                            .join('、');
                        } else {
                          prefill = prefillInput.value;
                        }
                      }
                      row.items.push({
                        id: itemNode.getAttribute('data-item-id') || DayLog.schema.newItemId(),
                        label: (DayLog.schema.TAG_ITEM_TYPES[type] || DayLog.schema.TAG_ITEM_TYPES.text).label,
                        type: type,
                        content: itemNode.querySelector('[data-item-content]').value.replace(/^\s+|\s+$/g, ''),
                        required: itemNode.querySelector('[data-item-required]').checked,
                        options: itemNode
                          .querySelector('[data-item-options]')
                          .value.split(/\r?\n/)
                          .map(function (value) { return value.replace(/^\s+|\s+$/g, ''); })
                          .filter(Boolean),
                        prefill: type === 'multiselect'
                          ? DayLog.schema.prefillValues(prefill).join('\n')
                          : prefill,
                        digits: Number(
                          itemNode.querySelector('[data-item-digits]') &&
                          itemNode.querySelector('[data-item-digits]').value
                        ) || 0,
                        prefillNow: !!(
                          itemNode.querySelector('[data-item-prefill-now]') &&
                          itemNode.querySelector('[data-item-prefill-now]').checked
                        )
                      });
                    }
                  );
                  if (row.items.length) step.rows.push(row);
                }
              );
              if (!step.name) step.name = '未命名步骤';
              result.push(step);
            }
          );
          return result;
        }

        function renderWorkflow() {
          workflowChips.innerHTML = workflowChipsHTML(currentSteps());
        }

        function updateItemSummary(itemNode) {
          var type = itemNode.querySelector('[data-item-type-select]').value;
          var required = itemNode.querySelector('[data-item-required]').checked;
          var summaryType = itemNode.querySelector('[data-item-summary-type]');
          var summaryRequired = itemNode.querySelector('[data-item-summary-required]');
          var optionsWrap = itemNode.querySelector('[data-item-options-wrap]');
          var contentWrap = itemNode.querySelector('[data-item-content-wrap]');
          var digitsWrap = itemNode.querySelector('[data-item-digits-wrap]');
          var prefillWrap = itemNode.querySelector('[data-item-prefill-wrap]');
          if (summaryType) {
            var content = itemNode.querySelector('[data-item-content]');
            summaryType.textContent =
              (content && content.value.replace(/^\s+|\s+$/g, '')) ||
              (DayLog.schema.TAG_ITEM_TYPES[type] || DayLog.schema.TAG_ITEM_TYPES.text).label;
          }
          if (contentWrap) {
            contentWrap.hidden = type !== 'checkbox' && type !== 'subtask';
          }
          if (summaryRequired) summaryRequired.hidden = !required;
          if (optionsWrap) optionsWrap.hidden = type !== 'select' && type !== 'multiselect';
          if (digitsWrap) digitsWrap.hidden = type !== 'number';
          if (prefillWrap) {
            var current = '';
            var currentNow = false;
            var oldInput = prefillWrap.querySelector('[data-item-prefill]');
            var oldNow = prefillWrap.querySelector('[data-item-prefill-now]');
            if (oldInput) {
              current = oldInput.type === 'checkbox'
                ? (oldInput.checked ? 'true' : '')
                : oldInput.value;
            }
            if (oldNow) currentNow = oldNow.checked;
            var options = itemNode
              .querySelector('[data-item-options]')
              .value.split(/\r?\n/)
              .map(function (value) { return value.replace(/^\s+|\s+$/g, ''); })
              .filter(Boolean);
            prefillWrap.innerHTML = prefillControl({
              type: type,
              options: options,
              prefill: current,
              prefillNow: currentNow
            }, type);
          }
          itemNode.setAttribute('data-item-type', type);
        }

        form.addEventListener('input', function (event) {
          var stepName = event.target.closest('[data-step-name]');
          if (stepName) {
            renderWorkflow();
            return;
          }
          var item = event.target.closest('[data-item]');
          if (item && !event.target.matches('[data-item-prefill]')) updateItemSummary(item);
        });

        form.addEventListener('change', function (event) {
          var item = event.target.closest('[data-item]');
          if (item && !event.target.matches('[data-item-prefill]')) updateItemSummary(item);
          var audit = event.target.closest('[data-step-audit]');
          if (audit && audit.checked) {
            Array.prototype.forEach.call(
              form.querySelectorAll('[data-step-audit]'),
              function (box) {
                if (box !== audit) box.checked = false;
              }
            );
          }
          var step = event.target.closest('[data-editor-step]');
          if (step) renderWorkflow();
        });

        form.addEventListener('click', function (event) {
          var stepMove = event.target.closest('[data-step-up], [data-step-down]');
          if (stepMove) {
            var movingStep = stepMove.closest('[data-editor-step]');
            var stepParent = movingStep.parentNode;
            if (stepMove.matches('[data-step-up]')) {
              var previousStep = movingStep.previousElementSibling;
              if (previousStep) {
                var previousName = previousStep.querySelector('[data-step-name]');
                if (!previousName || !previousName.disabled) {
                  stepParent.insertBefore(movingStep, previousStep);
                }
              }
            } else {
              var nextStep = movingStep.nextElementSibling;
              if (nextStep) stepParent.insertBefore(nextStep, movingStep);
            }
            renderWorkflow();
            return;
          }

          var rowMove = event.target.closest('[data-row-up], [data-row-down]');
          if (rowMove) {
            var movingRow = rowMove.closest('[data-param-row]');
            if (rowMove.matches('[data-row-up]')) {
              var previousRow = movingRow.previousElementSibling;
              if (previousRow) movingRow.parentNode.insertBefore(movingRow, previousRow);
            } else {
              var nextRow = movingRow.nextElementSibling;
              if (nextRow) movingRow.parentNode.insertBefore(nextRow, movingRow);
            }
            return;
          }

          var jump = event.target.closest('[data-jump-step]');
          if (jump) {
            var target = stepsRoot.querySelector(
              '[data-step-id="' + jump.getAttribute('data-jump-step') + '"]'
            );
            if (target) target.scrollIntoView({ block: 'start', behavior: 'smooth' });
            return;
          }

          if (event.target.closest('[data-add-step]')) {
            var row = document.createElement('div');
            row.innerHTML = stepHTML(
              { id: DayLog.schema.newStepId(), name: '新步骤', rows: [] },
              stepsRoot.children.length
            );
            var node = row.firstElementChild;
            stepsRoot.appendChild(node);
            DayLog.icons.render(node);
            renderWorkflow();
            node.querySelector('[data-step-name]')?.focus();
            return;
          }

          var removeStep = event.target.closest('[data-remove-step]');
          if (removeStep) {
            var stepNode = removeStep.closest('[data-editor-step]');
            if (stepNode) {
              stepNode.remove();
              renderWorkflow();
            }
            return;
          }

          var addRow = event.target.closest('[data-add-row]');
          if (addRow) {
            var stepSection = addRow.closest('[data-editor-step]');
            var rowsRoot = stepSection.querySelector('[data-step-rows]');
            rowsRoot.insertAdjacentHTML(
              'beforeend',
              rowHTML({ id: DayLog.schema.newRowId(), name: '参数行', items: [] })
            );
            /* 新增行是后插入的，必须重新渲染图标，否则按钮只有空壳。 */
            DayLog.icons.render(rowsRoot);
            var empty = stepSection.querySelector('.tag-editor-step__empty');
            if (empty) empty.hidden = true;
            return;
          }

          var removeRow = event.target.closest('[data-remove-row]');
          if (removeRow) {
            var paramRow = removeRow.closest('[data-param-row]');
            var step = paramRow.closest('[data-editor-step]');
            paramRow.remove();
            if (step && !step.querySelector('[data-param-row]')) {
              var empty = step.querySelector('.tag-editor-step__empty');
              if (empty) empty.hidden = false;
            }
            return;
          }

          var addItem = event.target.closest('[data-add-item]');
          if (addItem) {
            var itemsRoot = addItem.closest('[data-param-row]').querySelector('[data-param-row__items]');
            itemsRoot.insertAdjacentHTML('beforeend', itemHTML({
              id: DayLog.schema.newItemId(),
              type: 'text',
              required: false,
              options: [],
              prefill: ''
            }));
            DayLog.icons.render(itemsRoot);
            return;
          }

          var removeItem = event.target.closest('[data-remove-item]');
          if (removeItem) {
            var itemNode = removeItem.closest('[data-item]');
            if (itemNode) itemNode.remove();
          }
        });

        form.addEventListener('submit', function (event) {
          event.preventDefault();
          var name = form.querySelector('[name="tagName"]').value.replace(/^\s+|\s+$/g, '');
          if (!name) {
            DayLog.toast.show('给标签起一个名字', 'bad');
            form.querySelector('[name="tagName"]').focus();
            return;
          }
          var invalidPrefill = null;
          Array.prototype.forEach.call(
            form.querySelectorAll('[data-item]'),
            function (itemNode) {
              if (!invalidPrefill && prefillError(itemNode)) invalidPrefill = itemNode;
            }
          );
          if (invalidPrefill) {
            invalidPrefill.open = true;
            validateItemPrefill(invalidPrefill);
            return;
          }
          var steps = currentSteps();
          if (!steps.length) {
            DayLog.toast.show('至少保留一个步骤', 'bad');
            return;
          }
          if (isEdit) {
            DayLog.store.updateTag(tag.id, {
              name: name,
              steps: steps
            });
            DayLog.toast.show('标签已更新');
          } else {
            DayLog.store.addTag({
              name: name,
              steps: steps
            });
            DayLog.toast.show('标签已创建');
          }
          close();
        });
      }
    });
  }

  DayLog.tagEditor = { open: open };
})(window.DayLog = window.DayLog || {});
