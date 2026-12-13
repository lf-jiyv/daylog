/* ==========================================================================
   ui/task-form.js
   新建 / 编辑任务。新建时先选标签，再由标签生成填写项。
   面板无标题栏，靠 Esc、遮罩或「取消」退出。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;

  function categoryOptions(selected) {
    var list = DayLog.store.getCategories();
    if (selected && list.indexOf(selected) === -1) list.unshift(selected);
    return list
      .map(function (item) {
        return '<option value="' + e(item) + '"></option>';
      })
      .join('');
  }

  function statusOptions(selected) {
    return Object.keys(DayLog.schema.STATUS)
      .filter(function (key) {
        return key !== 'inprocess' || key === selected;
      })
      .map(function (key) {
        var meta = DayLog.schema.STATUS[key];
        return (
          '<option value="' +
          key +
          '"' +
          (key === selected ? ' selected' : '') +
          '>' +
          meta.label +
          '</option>'
        );
      })
      .join('');
  }

  function subTagOptions(selected) {
    var options = ['<option value="">不选副标签</option>'];
    DayLog.store.getTags().forEach(function (tag) {
      options.push(
        '<option value="' +
          e(tag.id) +
          '"' +
          (tag.id === selected ? ' selected' : '') +
          '>' +
          e(tag.name) +
          '</option>'
      );
    });
    return options.join('');
  }

  function fieldControl(field, common, value, options) {
    var current = value == null ? '' : value;
    var opts = options || {};
    var placeholder = opts.placeholder == null ? field.label : opts.placeholder;
    var compact = opts.compact ? ' input--compact' : '';
    if (field.type === 'textarea') {
      return (
        '<textarea ' + common + ' class="input textarea' + compact + '" rows="1" placeholder="' +
        e(placeholder) + '">' + e(current) + '</textarea>'
      );
    }
    if (field.type === 'time') {
      return '<input ' + common + ' class="input" type="time" value="' + e(current) + '" />';
    }
    if (field.type === 'date') {
      return '<input ' + common + ' class="input" type="date" value="' + e(current) + '" />';
    }
    if (field.type === 'datetime') {
      return (
        '<input ' + common + ' class="input" type="datetime-local" value="' +
        e(DayLog.format.dateTimeInputValue(current)) + '" />'
      );
    }
    if (field.type === 'number') {
      return (
        '<input ' + common + ' class="input" type="number" step="any" placeholder="' +
        e(placeholder) + '" value="' + e(current) + '" />'
      );
    }
    if (field.type === 'select') {
      return (
        '<select ' + common + ' class="input"><option value="">请选择</option>' +
        (field.options || []).map(function (option) {
          return '<option value="' + e(option) + '"' +
            (String(current) === option ? ' selected' : '') + '>' + e(option) + '</option>';
        }).join('') + '</select>'
      );
    }
    if (field.type === 'multiselect') {
      return DayLog.fieldControls.multiselectHTML(field, common, current);
    }
    if (field.type === 'checkbox' || field.type === 'subtask') {
      return (
        '<label class="tag-checkbox"><input ' + common + ' type="checkbox"' +
        (current === true || current === 'true' || current === '是' || current === '1' ? ' checked' : '') +
        ' /><span>是</span></label>'
      );
    }
    return (
      '<input ' + common + ' class="input" type="text" maxlength="120" placeholder="' +
      e(placeholder) + '" value="' + e(current) + '" />'
    );
  }

  function fieldHTML(field, value) {
    var required = field.required ? ' data-required="1"' : '';
    var common =
      'data-tag-field="' + e(field.key) + '" data-field-label="' + e(field.label) + '"' + required;
    var control = fieldControl(field, common, value);
    return (
      '<label class="field tag-field' +
      (field.type === 'textarea' ? ' tag-field--wide' : '') +
      '">' +
      '<span>' + e(field.label) +
      (field.required ? '<i class="required-mark" aria-label="必填">*</i>' : '') +
      '</span>' + control + '</label>'
    );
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

  function typeLabel(field) {
    return (
      (DayLog.schema.TAG_ITEM_TYPES[field.type] ||
        DayLog.schema.TAG_ITEM_TYPES.text).label
    );
  }

  function createFieldHTML(field, itemIndex) {
    var prefill = defaultFieldPrefill(field);
    var common =
      'data-create-item="' + itemIndex + '" data-create-field="' + e(field.key) +
      '" data-create-label="' + e(field.label || field.row) + '" data-prefill="' +
      e(field.prefillNow ? '' : prefill) + '"' +
      (field.digits ? ' data-digits="' + Number(field.digits) + '"' : '') +
      (field.required ? ' data-required="1"' : '');
    var hasPrefill = !DayLog.schema.isFieldValueEmpty(prefill);
    var typeHint =
      !hasPrefill &&
      (field.type === 'select' ||
        field.type === 'multiselect' ||
        field.type === 'checkbox' ||
        field.type === 'subtask' ||
        field.type === 'time' ||
        field.type === 'date' ||
        field.type === 'datetime')
        ? '<span class="param-field__type">' + e(typeLabel(field)) + '</span>'
        : '';
    var control = fieldControl(field, common, prefill, {
      compact: true,
      placeholder: hasPrefill ? '' : typeLabel(field)
    });
    return (
      '<div class="param-field param-field--' + e(field.type) + '" title="' +
      e((field.label || field.row || '') + ' · ' + typeLabel(field)) +
      '">' +
      typeHint +
      control +
      (field.required
        ? '<i class="required-mark param-field__required" aria-label="必填">*</i>'
        : '') +
      '</div>'
    );
  }

  function creationFieldsHTML(entries) {
    var groups = [];
    var byRow = Object.create(null);
    (entries || []).forEach(function (entry) {
      var field = entry.field;
      var row = field.row || entry.itemName || '参数';
      if (!byRow[row]) {
        byRow[row] = { name: row, entries: [] };
        groups.push(byRow[row]);
      }
      byRow[row].entries.push(entry);
    });
    return groups
      .map(function (group) {
        return (
          '<div class="param-row">' +
          '<div class="param-row__name">' +
          e(group.name) +
          '</div>' +
          '<div class="param-row__items">' +
          group.entries
            .map(function (entry) {
              return createFieldHTML(entry.field, entry.itemIndex);
            })
            .join('') +
          '</div></div>'
        );
      })
      .join('');
  }

  function resolveTag(task, options) {
    if (task) {
      var saved = task.tagId ? DayLog.store.getTag(task.tagId) : null;
      if (saved) return saved;
      if (task.tagName) {
        return {
          id: task.tagId || '',
          name: task.tagName,
          fields: task.fieldDefs || [],
          workflow: task.workflow || []
        };
      }
      return null;
    }
    return options && options.tag ? options.tag : null;
  }

  function open(task, options) {
    var isEdit = !!task;
    var today = DayLog.format.dateKey(new Date());
    var opts = options || {};
    var batch = opts.batch || null;
    var prefill = opts.prefill || {};
    var data = task || {
      title: '',
      drawing: prefill.drawing || '',
      code: prefill.code || '',
      category: '',
      date: opts.date || today,
      estimateMinutes: 30,
      note: prefill.note || '',
      relatedNumbers: prefill.relatedNumbers || [],
      status: 'todo'
    };

    var tag = resolveTag(task, options);
    var fieldDefs = tag ? tag.fields || [] : task && task.fieldDefs ? task.fieldDefs : [];
    var fieldValues = task && task.fields ? task.fields : {};
    var tagName = tag ? tag.name : task ? task.tagName || '' : '';
    var createdAt =
      task && task.createdAt
        ? task.createdAt
        : options && options.createdAt
          ? options.createdAt
          : DayLog.schema.nowISO();
    var creationItems =
      !isEdit && tag
        ? DayLog.schema.stepLogsForStep(
            { stepLogs: tag.stepLogs || [] },
            (tag.workflow || ['创建'])[0]
          )
        : [];
    if (
      !creationItems.some(function (item) {
        return item.fields && item.fields.length;
      })
    ) {
      creationItems = [];
    }
    var creationValues = creationItems.map(function () {
      return {};
    });
    var creationEntries = [];
    creationItems.forEach(function (item, itemIndex) {
      (item.fields || []).forEach(function (field) {
        creationEntries.push({ field: field, itemIndex: itemIndex, itemName: item.name });
      });
    });
    var creationHTML = creationEntries.length
      ? '<div class="create-log__item">' +
          creationFieldsHTML(creationEntries) +
        '</div>'
      : '';

    var relatedValue = (data.relatedNumbers || []).join('、');
    var html =
      '<form class="task-form" novalidate>' +
      '<div class="tag-context">' +
      '<span class="tag' +
      (tagName ? '' : ' tag--quiet') +
      '">' +
      e(tagName || '无标签') +
      '</span>' +
      '<span class="tag-context__time">创建时间 ' +
      e(DayLog.format.dateTimeLabel(createdAt)) +
      '</span>' +
      '</div>' +
      (isEdit
        ? '<label class="field field--hero">' +
          '<span class="sr-only">任务名称</span>' +
          '<input class="input input--hero" name="title" type="text" maxlength="80" ' +
          'placeholder="要做什么？" autocomplete="off" value="' +
          e(data.title) +
          '" autofocus />' +
          '</label>'
        : '') +
      '<div class="form-grid">' +
      '<label class="field"><span>图号</span><input class="input" name="drawing" type="text" ' +
      'maxlength="40" placeholder="如 P-001" value="' +
      e(data.drawing) +
      '" /></label>' +
      '<label class="field"><span>代码</span><input class="input" name="code" type="text" ' +
      'maxlength="24" placeholder="如 10001" value="' +
      e(data.code) +
      '" /></label>' +
      (isEdit
        ? '<label class="field"><span>类型</span><input class="input" name="category" type="text" ' +
          'maxlength="40" list="task-categories" placeholder="如 项目跟进" value="' +
          e(data.category) +
          '" /></label>' +
          '<label class="field"><span>日期</span><input class="input" name="date" type="date" value="' +
          e(data.date) +
          '" required /></label>' +
          '<label class="field"><span>预计时长（分钟）</span><input class="input" name="estimate" ' +
          'type="number" min="0" max="1440" step="5" value="' +
          Number(data.estimateMinutes || 0) +
          '" /></label>' +
          '<label class="field"><span>状态</span><select class="input" name="status"' +
          (data.runningSince || DayLog.store.getDayStatus().status !== 'compile' ? ' disabled' : '') +
          '>' +
          statusOptions(data.status) +
          '</select></label>'
        : '') +
      '</div>' +
      '<label class="field"><span>关联任务编号（选填，可多个，用逗号分隔）</span>' +
      '<input class="input" name="relatedNumbers" type="text" maxlength="200" ' +
      'placeholder="填写已有任务编号，自动双向关联" value="' +
      e(relatedValue) +
      '" /></label>' +
      (data.groupCode
        ? '<p class="task-group-hint">任务组 ' +
          e(data.groupCode) +
          ' · 主任务 #' +
          e(data.groupMainNumber) +
          '</p>'
        : '') +
      '<label class="field"><span>备注（选填）</span><textarea class="input textarea" name="note" rows="3" ' +
      'maxlength="500" placeholder="记录补充信息">' +
      e(data.note) +
      '</textarea></label>' +
      (creationEntries.length
        ? '<div class="create-log"><p class="create-log__title">标签内容</p>' +
          creationHTML +
          '</div>'
        : '') +
      '<datalist id="task-categories">' +
      categoryOptions(data.category) +
      '</datalist>' +
      '<p class="form-note">' +
      (batch
        ? '批量创建 ' + (batch.index + 1) + ' / ' + batch.total +
          '：确认这一件后会继续下一件；全部确认后才统一创建。'
        : isEdit
          ? '修改任务信息。标签字段不在这里填写，写日志时按标签框架填写。'
          : '图号或代码至少填一项；标签内容按「创建」步骤出现，完成步骤按当前步骤日志项出现。Tab 后 Enter 或 Ctrl+Enter 提交。') +
      '</p>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '<button type="submit" class="button" data-create-task>' +
      (isEdit ? '保存' : batch ? '确认这个任务' : '创建任务') +
      '</button>' +
      '</div>' +
      '</form>';

    DayLog.modal.open({
      label: isEdit ? '编辑任务' : batch ? '批量创建任务' : '添加任务',
      className: 'panel--form',
      stack: !!opts.stack,
      html: html,
      onMount: function (panel, close) {
        var form = panel.querySelector('form');
        var titleInput = form.querySelector('[name="title"]');
        var drawingInput = form.querySelector('[name="drawing"]');
        var codeInput = form.querySelector('[name="code"]');
        var relatedInput = form.querySelector('[name="relatedNumbers"]');
        var lastTabAt = 0;

        form.addEventListener('keydown', function (event) {
          if (event.key === 'Tab') {
            lastTabAt = Date.now();
            return;
          }
          if (event.key !== 'Enter' || event.shiftKey) return;
          var isTextarea = event.target.tagName === 'TEXTAREA';
          var chord = Date.now() - lastTabAt < 900;
          if (!event.ctrlKey && !chord) return;
          if (isTextarea && !event.ctrlKey) return;
          event.preventDefault();
          form.requestSubmit();
        });

        function readRelatedNumbers() {
          return DayLog.schema.normalizeRelatedNumbers(relatedInput ? relatedInput.value : '');
        }

        function validateRelatedNumbers(numbers) {
          for (var i = 0; i < numbers.length; i += 1) {
            if (isEdit && task && numbers[i] === task.number) {
              DayLog.toast.show('不能关联任务自己', 'bad');
              return false;
            }
            if (!opts.allowUnknownRelations && !DayLog.store.findTaskByNumber(numbers[i])) {
              DayLog.toast.show('找不到任务编号 ' + numbers[i], 'bad');
              return false;
            }
          }
          return true;
        }

        function applyRelations(savedTask, numbers) {
          var replaced = DayLog.store.setTaskRelations(savedTask.id, numbers);
          if (replaced && replaced.created && replaced.group) {
            window.setTimeout(function () {
              DayLog.taskGroup.open(replaced.group.id);
            }, 120);
          }
        }

        function createNow(product) {
          var drawing = drawingInput.value.replace(/^\s+|\s+$/g, '');
          var code = codeInput.value.replace(/^\s+|\s+$/g, '');
          if (product) {
            if (!drawing && product.drawing) {
              drawing = product.drawing;
              drawingInput.value = drawing;
            }
            if (!code && product.code) {
              code = product.code;
              codeInput.value = code;
            }
          }
          if (!drawing && !code) {
            DayLog.toast.show('图号或代码至少填写一项', 'bad');
            drawingInput.focus();
            return;
          }

          var relatedNumbers = readRelatedNumbers();
          if (!validateRelatedNumbers(relatedNumbers)) return;
          var payload = {
            title: titleInput ? titleInput.value : '',
            drawing: drawing,
            code: code,
            category: isEdit
              ? form.querySelector('[name="category"]').value.replace(/^\s+|\s+$/g, '')
              : tag
                ? tag.name
                : '未分类',
            date: isEdit
              ? form.querySelector('[name="date"]').value
              : opts.date || DayLog.format.dateKey(new Date()),
            estimateMinutes: isEdit
              ? DayLog.schema.clampInt(
                  form.querySelector('[name="estimate"]').value,
                  0,
                  0,
                  1440
                )
              : 0,
            note: form.querySelector('[name="note"]').value,
            relatedNumbers: relatedNumbers,
            tagId: tag ? tag.id : '',
            tagName: tag ? tag.name : tagName,
            fields: isEdit && task ? task.fields : {},
            fieldDefs: fieldDefs.map(function (field) {
              return {
                key: field.key,
                label: field.label,
                type: field.type,
                required: !!field.required,
                prefill: field.prefill || '',
                options: field.options || [],
                row: field.row || '',
                content: field.content || '',
                rowShowInDetail: !!field.rowShowInDetail,
                digits: Number(field.digits) || 0
              };
            }),
            stepLogs: isEdit && task ? task.stepLogs : tag ? tag.stepLogs : [],
            workflow: tag ? tag.workflow : isEdit && task ? task.workflow : [],
            auditStep: isEdit && task
              ? task.auditStep
              : tag
                ? (function () {
                    var index = (tag.steps || []).reduce(function (found, step, stepIndex) {
                      return found === -1 && step.auditEnabled ? stepIndex : found;
                    }, -1);
                    if (index === -1 && !Array.isArray(tag.steps)) {
                      index = (tag.workflow || []).indexOf('审核');
                    }
                    return index;
                  })()
                : -1,
            workflowStep: isEdit && task ? task.workflowStep : 0
          };
          if (!payload.workflow || !payload.workflow.length) {
            payload.workflow = DayLog.schema.defaultWorkflow();
          }
          if (!isEdit) {
            /* 创建步骤已在创建表单里填写，当前步骤直接进入下一步。 */
            payload.workflowStep = Math.min(1, Math.max(0, payload.workflow.length - 1));
          }

          if (!DayLog.format.parseDateKey(payload.date)) {
            DayLog.toast.show('日期格式不正确。', 'bad');
            return;
          }

          var creationLogItems = creationItems.map(function (item, index) {
            return {
              id: item.id,
              name: item.name,
              fields: creationValues[index] || {},
              fieldDefs: item.fields
            };
          });

          if (!isEdit && opts.collectOnly) {
            payload.createdAt = createdAt;
            close();
            if (typeof opts.onCollected === 'function') {
              opts.onCollected({
                payload: payload,
                creationItems: creationLogItems
              });
            }
            return;
          }

          if (isEdit) {
            var nextStatus = form.querySelector('[name="status"]').value;
            var updated = DayLog.store.updateTask(task.id, payload);
            if (updated) {
              DayLog.store.ensureProductForTask(updated, false);
              applyRelations(updated, relatedNumbers);
            }

            if (nextStatus !== task.status) {
              if (nextStatus === 'paused') {
                DayLog.toast.show('暂停只能通过切换工作状态或插队触发', 'bad');
                return;
              }
              if (nextStatus === 'doing') {
                close();
                if (task.status === 'paused') {
                  DayLog.taskActions.resume(DayLog.store.getTask(task.id), { setCompile: true });
                } else {
                  DayLog.taskActions.start(DayLog.store.getTask(task.id), { setCompile: true });
                }
                return;
              }

              DayLog.store.setStatus(task.id, nextStatus);
              if (nextStatus === 'paused') {
                close();
                DayLog.pauseWindow.open(DayLog.store.getTask(task.id));
                return;
              }
            }

            DayLog.toast.show('任务已更新');
            close();
            return;
          }

          payload.createdAt = createdAt;
          var created = DayLog.store.addTask(payload);
          applyRelations(created, relatedNumbers);
          DayLog.store.ensureProductForTask(created, true);
          if (creationLogItems.length) {
            var firstCreation = creationLogItems[0] || { fields: {}, fieldDefs: [] };
            DayLog.store.addTaskLog(created.id, {
              items: creationLogItems,
              fields: firstCreation.fields,
              fieldDefs: firstCreation.fieldDefs,
              text: '创建日志'
            });
          }
          close();
          var started = DayLog.taskActions.start(created, {
            setCompile: true,
            silent: true
          });
          if (started) DayLog.toast.show('任务已创建并开始');
          else if (created.status === 'inprocess') {
            DayLog.toast.show('任务已创建，等待审核');
          } else {
            DayLog.toast.show('任务已创建，等待插队原因');
          }
          if (
            started &&
            created.number &&
            creationLogItems.some(function (item) {
              return (item.fieldDefs || []).some(function (field) {
                if (field.type !== 'subtask') return false;
                var value = item.fields ? item.fields[field.key] : '';
                return value === true || value === 'true' || value === '是' || value === '1';
              });
            })
          ) {
            window.setTimeout(function () {
              DayLog.tagPicker.open({
                prefill: { relatedNumbers: [created.number] }
              });
            }, 120);
          }
        }

        form.addEventListener('submit', function (event) {
          event.preventDefault();

          var drawing = drawingInput.value.replace(/^\s+|\s+$/g, '');
          var code = codeInput.value.replace(/^\s+|\s+$/g, '');
          if (titleInput) titleInput.setCustomValidity('');

          if (!drawing && !code) {
            DayLog.toast.show('图号或代码至少填写一项', 'bad');
            drawingInput.focus();
            return;
          }

          creationValues = creationItems.map(function () {
            return {};
          });
          var creationMissing = null;
          Array.prototype.forEach.call(form.querySelectorAll('[data-create-field]'), function (input) {
            var itemIndex = Number(input.getAttribute('data-create-item'));
            var key = input.getAttribute('data-create-field');
            var value = DayLog.schema.readFieldValue(input);
            var effectivelyEmpty =
              input.type === 'checkbox' ? !input.checked : !value;
            if (input.getAttribute('data-required') === '1' && effectivelyEmpty && !creationMissing) {
              creationMissing = input;
            }
            var digitsError = DayLog.schema.numberDigitsError(
              { digits: Number(input.getAttribute('data-digits')) || 0 },
              value
            );
            if (digitsError && !creationMissing) {
              creationMissing = input;
              input.setAttribute('data-digits-error', digitsError);
            }
            if (value && creationValues[itemIndex]) creationValues[itemIndex][key] = value;
          });
          if (creationMissing) {
            var digitsError = creationMissing.getAttribute('data-digits-error');
            DayLog.toast.show(
              digitsError
                ? '「' + creationMissing.getAttribute('data-create-label') + '」' + digitsError
                : '请填写或修改「' + creationMissing.getAttribute('data-create-label') + '」',
              'bad'
            );
            creationMissing.focus();
            return;
          }

          if (isEdit) {
            createNow(null);
            return;
          }

          /* 只填了一项时，先查产品表补全另一项；查不到就弹产品窗口。 */
          if (drawing && code) {
            createNow(null);
            return;
          }

          var found = DayLog.store.findProduct(drawing || code);
          if (found) {
            if (!drawing && found.drawing) {
              drawing = found.drawing;
              drawingInput.value = drawing;
            }
            if (!code && found.code) {
              code = found.code;
              codeInput.value = code;
            }
            if (drawing && code) {
              createNow(found);
              return;
            }
          }

          DayLog.productForm.open({
            product: found,
            defaults: { drawing: drawing, code: code },
            stack: true,
            onSaved: function (product) {
              createNow(product);
            }
          });
        });
      }
    });
  }

  function openNew() {
    if (DayLog.tagPicker) {
      DayLog.tagPicker.open();
      return;
    }
    open(null, { tag: null });
  }

  function openEdit(task) {
    if (!task) return;
    open(task);
  }

  DayLog.taskForm = { open: open, openNew: openNew, openEdit: openEdit };
})(window.DayLog = window.DayLog || {});
