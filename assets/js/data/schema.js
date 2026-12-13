/* ==========================================================================
   data/schema.js
   任务结构、状态、校验与派生值。所有时间口径都在这里收口。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var STATUS = {
    doing: { label: '进行中', tone: 'accent', order: 0 },
    paused: { label: '暂停中', tone: 'warn', order: 1 },
    inprocess: { label: '流程中', tone: 'accent', order: 2 },
    todo: { label: '待开始', tone: 'neutral', order: 2 },
    blocked: { label: '阻塞', tone: 'warn', order: 3 },
    incomplete: { label: '未完成', tone: 'warn', order: 3 },
    done: { label: '已完成', tone: 'good', order: 4 },
    canceled: { label: '已取消', tone: 'bad', order: 5 }
  };

  var AUDIT_STEP = '审核';

  var FIELD_TYPES = {
    text: { label: '单行文字' },
    textarea: { label: '多行文字' },
    number: { label: '数字' },
    time: { label: '时间' },
    date: { label: '日期' },
    datetime: { label: '日期时间' },
    select: { label: '下拉单选' },
    multiselect: { label: '下拉多选' },
    checkbox: { label: '勾选框' },
    subtask: { label: '是否新增子任务' }
  };

  var TAG_ITEM_TYPES = {
    text: { label: '单行文字' },
    textarea: { label: '多行文字' },
    number: { label: '数字' },
    time: { label: '时间' },
    date: { label: '日期' },
    select: { label: '下拉单选' },
    multiselect: { label: '下拉多选' },
    checkbox: { label: '勾选框' },
    subtask: { label: '是否新增子任务' }
  };

  /* 常用任务类型示例，作为输入建议，不限制自由填写 */
  var DEFAULT_CATEGORIES = [
    '项目工作',
    '会议',
    '文档',
    '沟通',
    '其他'
  ];

  function trim(value) {
    return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
  }

  function nowISO() {
    return new Date().toISOString();
  }

  function newId() {
    return (
      't_' +
      Date.now().toString(36) +
      '_' +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function newFieldId() {
    return 'f_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function newTagId() {
    return 'tag_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function newStepId() {
    return 'st_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
  }

  function newRowId() {
    return 'row_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
  }

  function newItemId() {
    return 'it_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
  }

  function clampInt(value, fallback, min, max) {
    var number = Number(value);
    if (!isFinite(number)) return fallback;
    return Math.min(Math.max(Math.round(number), min), max);
  }

  function statusMeta(status) {
    return STATUS[status] || STATUS.todo;
  }

  function composeTitle(input) {
    var title = trim(input.title);
    if (title) return title;
    var identifier = trim(input.drawing) || trim(input.code);
    var parts = [identifier, trim(input.category)];
    return parts.filter(Boolean).join(' · ') || '未命名任务';
  }

  function normalizeFieldDefs(list) {
    if (!Array.isArray(list)) return [];
    return list
      .map(function (field) {
        if (!field) return null;
        var type = FIELD_TYPES[field.type] ? field.type : 'text';
        var label = trim(field.label);
        if (!label) return null;
        return {
          key: trim(field.key) || newFieldId(),
          label: label,
          type: type,
          required: !!field.required,
          prefill: normalizePrefill(field, field.prefill),
          options: Array.isArray(field.options)
            ? field.options.map(function (item) { return trim(item); }).filter(Boolean)
            : [],
          row: trim(field.row),
          countTime: !!field.countTime,
          content: trim(field.content),
          digits: clampInt(field.digits, 0, 0, 12),
          rowShowInDetail: !!field.rowShowInDetail,
          prefillNow: !!field.prefillNow
        };
      })
      .filter(Boolean);
  }

  function newLogItemId() {
    return 'li_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
  }

  function normalizeStepLogs(list) {
    if (!Array.isArray(list)) return [];
    return list
      .map(function (item) {
        if (!item) return null;
        return {
          id: trim(item.id) || newLogItemId(),
          step: trim(item.step),
          name: trim(item.name) || '日志项',
          fields: normalizeFieldDefs(item.fields)
        };
      })
      .filter(function (item) {
        return item && item.step;
      });
  }

  function defaultStepLogs(workflow, legacyFields) {
    var steps = Array.isArray(workflow) && workflow.length ? workflow : ['日志'];
    var fields = normalizeFieldDefs(legacyFields);
    return steps.map(function (step, index) {
      return {
        id: newLogItemId(),
        step: step,
        name: step + '日志',
        fields: index === 0 ? fields.slice() : []
      };
    });
  }

  function ensureStepLogs(stepLogs, workflow, legacyFields) {
    var steps = Array.isArray(workflow) && workflow.length ? workflow : ['日志'];
    var byStep = Object.create(null);
    (Array.isArray(stepLogs) ? stepLogs : []).forEach(function (item) {
      if (!byStep[item.step]) byStep[item.step] = [];
      byStep[item.step].push(item);
    });
    var result = [];
    steps.forEach(function (step, index) {
      if (byStep[step] && byStep[step].length) {
        result = result.concat(byStep[step]);
      } else {
        result.push({
          id: newLogItemId(),
          step: step,
          name: step + '日志',
          fields: index === 0 ? normalizeFieldDefs(legacyFields) : []
        });
      }
    });
    return result;
  }

  function normalizeFields(values) {
    var result = {};
    if (!values || typeof values !== 'object') return result;
    Object.keys(values).forEach(function (key) {
      var value = values[key];
      if (value == null) return;
      result[key] = typeof value === 'number' ? value : String(value);
    });
    return result;
  }

  function normalizeWorkflow(list) {
    if (typeof list === 'string') {
      list = list.split(/[→,，、;；>]+/);
    }
    if (!Array.isArray(list)) return [];
    return list
      .map(function (step) {
        return trim(step);
      })
      .filter(Boolean);
  }

  function defaultWorkflow() {
    return ['创建', '提交'];
  }

  /**
   * 固定端点：创建 → … → 提交（可改名）。
   * 审核不再是额外追加的步骤，而是某个步骤自身的 auditEnabled 标记。
   */
  function ensureTagWorkflow(list, submitLabel) {
    var label = trim(submitLabel) || '提交';
    if (label === '创建' || label === AUDIT_STEP) label = '提交';
    var steps = normalizeWorkflow(list);
    var middle = [];
    steps.forEach(function (step) {
      if (
        step === '创建' ||
        step === '提交' ||
        step === AUDIT_STEP ||
        step === label
      ) {
        return;
      }
      middle.push(step);
    });
    return ['创建'].concat(middle).concat([label]);
  }

  function normalizeLogs(list) {
    if (!Array.isArray(list)) return [];
    return list
      .map(function (raw) {
        if (!raw || !raw.text) return null;
        return {
          id: raw.id || 'log_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
          at: raw.at || nowISO(),
          type: raw.type || 'note',
          text: String(raw.text),
          reasonCode: raw.reasonCode || '',
          reasonLabel: raw.reasonLabel || '',
          detail: raw.detail || '',
          nextTaskId: raw.nextTaskId || '',
          nextTaskTitle: raw.nextTaskTitle || '',
          fields: normalizeFields(raw.fields),
          fieldDefs: normalizeFieldDefs(raw.fieldDefs),
          items: normalizeLogItems(raw.items)
        };
      })
      .filter(Boolean);
  }

  function normalizeLogItems(list) {
    if (!Array.isArray(list)) return [];
    return list
      .map(function (item) {
        if (!item) return null;
        return {
          id: item.id || newLogItemId(),
          name: trim(item.name) || '日志项',
          fields: normalizeFields(item.fields),
          fieldDefs: normalizeFieldDefs(item.fieldDefs)
        };
      })
      .filter(Boolean);
  }

  function createLog(type, text, extra) {
    var data = extra || {};
    return {
      id: 'log_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
      at: data.at || nowISO(),
      type: type,
      text: text,
      reasonCode: data.reasonCode || '',
      reasonLabel: data.reasonLabel || '',
      detail: data.detail || '',
      nextTaskId: data.nextTaskId || '',
      nextTaskTitle: data.nextTaskTitle || '',
      fields: normalizeFields(data.fields),
      fieldDefs: normalizeFieldDefs(data.fieldDefs),
      items: normalizeLogItems(data.items)
    };
  }

  /* ------------------------------------------------------------------ 工作日志 */
  /*
   * 工作日志是唯一的日志源：每天一条时间线，记录个人工作流。
   * 任务日志不再单独保存，任务窗口只按 taskId 从工作日志中引用。
   */

  function newWorkLogId() {
    return 'w_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function workLogAt(value) {
    if (!value) return nowISO();
    var text = String(value);
    var date = new Date(text.indexOf(' ') > -1 ? text.replace(' ', 'T') : text);
    return isNaN(date.getTime()) ? nowISO() : date.toISOString();
  }

  function workLogDate(at) {
    var date = new Date(workLogAt(at));
    return DayLog.format.dateKey(date);
  }

  function createWorkLog(task, type, text, extra) {
    var data = extra || {};
    var at = workLogAt(data.at);
    var date = DayLog.format.parseDateKey(data.date) ? data.date : workLogDate(at);
    return {
      id: trim(data.id) || newWorkLogId(),
      at: at,
      date: date,
      taskId: trim(task && task.id ? task.id : data.taskId),
      type: trim(type) || 'note',
      text: text == null ? '' : String(text),
      step: trim(data.step),
      reasonCode: data.reasonCode || '',
      reasonLabel: data.reasonLabel || '',
      detail: data.detail || '',
      nextTaskId: data.nextTaskId || '',
      nextTaskTitle: data.nextTaskTitle || '',
      seconds: Math.max(0, Math.floor(Number(data.seconds) || 0)),
      stop: !!data.stop,
      fields: normalizeFields(data.fields),
      fieldDefs: normalizeFieldDefs(data.fieldDefs),
      items: normalizeLogItems(data.items)
    };
  }

  function normalizeWorkLog(raw) {
    if (!raw) return null;
    var data = raw;
    var at = workLogAt(data.at);
    return createWorkLog(
      null,
      data.type || 'note',
      data.text == null ? '' : data.text,
      {
        id: data.id,
        at: at,
        date: data.date,
        taskId: data.taskId,
        step: data.step,
        reasonCode: data.reasonCode,
        reasonLabel: data.reasonLabel,
        detail: data.detail,
        nextTaskId: data.nextTaskId,
        nextTaskTitle: data.nextTaskTitle,
        seconds: data.seconds,
        stop: data.stop,
        fields: data.fields,
        fieldDefs: data.fieldDefs,
        items: data.items
      }
    );
  }

  function normalizeWorkLogs(list) {
    if (!Array.isArray(list)) return [];
    return list.map(normalizeWorkLog).filter(Boolean);
  }

  function normalizeTagItem(raw) {
    var item = raw && typeof raw === 'object' ? raw : {};
    var type = TAG_ITEM_TYPES[item.type] ? item.type : 'text';
    return {
      id: trim(item.id) || newItemId(),
      label: trim(item.label) || (TAG_ITEM_TYPES[type] || TAG_ITEM_TYPES.text).label,
      content: trim(item.content) || (type === 'subtask' ? '是否新增子任务' : ''),
      type: type,
      required: !!item.required,
      prefillNow: !!item.prefillNow,
      options: Array.isArray(item.options)
        ? item.options.map(function (value) { return trim(value); }).filter(Boolean)
        : [],
      prefill: normalizePrefill({ type: type }, item.prefill),
      digits: clampInt(item.digits, 0, 0, 12)
    };
  }

  function normalizeTagRow(raw) {
    var row = raw && typeof raw === 'object' ? raw : {};
    return {
      id: trim(row.id) || newRowId(),
      name: trim(row.name) || '参数行',
      showInDetail: !!row.showInDetail,
      items: (Array.isArray(row.items) ? row.items : []).map(normalizeTagItem)
    };
  }

  function normalizeTagStep(raw) {
    var step = raw && typeof raw === 'object' ? raw : {};
    return {
      id: trim(step.id) || newStepId(),
      name: trim(step.name) || '未命名步骤',
      countTime: !!step.countTime,
      auditEnabled: !!step.auditEnabled,
      rows: (Array.isArray(step.rows) ? step.rows : []).map(normalizeTagRow)
    };
  }

  function normalizeTagSteps(list) {
    return (Array.isArray(list) ? list : []).map(normalizeTagStep);
  }

  function createTagStep(name) {
    return normalizeTagStep({ name: name || '新步骤', rows: [] });
  }

  function stepsFromLegacyFields(fields, stepName) {
    var defs = normalizeFieldDefs(fields);
    if (!defs.length) return [];
    return [
      normalizeTagRow({
        name: '参数',
        items: defs.map(function (field) {
          return {
            id: field.key,
            label: field.label,
            type: TAG_ITEM_TYPES[field.type] ? field.type : field.type === 'datetime' ? 'time' : 'text',
            required: field.required,
            options: field.options || [],
            prefill: field.prefill || ''
          };
        })
      })
    ];
  }

  function legacyTagSteps(data) {
    var source = data || {};
    var workflow = normalizeWorkflow(source.workflow);
    var stepLogs = normalizeStepLogs(source.stepLogs);
    var byStep = Object.create(null);
    stepLogs.forEach(function (item) {
      if (!byStep[item.step]) byStep[item.step] = [];
      byStep[item.step].push(item);
    });
    var names = workflow.filter(function (name) {
      return name === AUDIT_STEP || name === '创建' || byStep[name];
    });
    if (!names.length && byStep['创建']) names = ['创建'];
    if (!names.length && (source.fields || []).length) names = ['创建'];
    if (!names.length) return [];
    var seen = Object.create(null);
    return names
      .filter(function (name) {
        if (seen[name]) return false;
        seen[name] = true;
        return true;
      })
      .map(function (name) {
        var logs = byStep[name] || [];
        var fields = logs.reduce(function (all, item) {
          return all.concat(item.fields || []);
        }, []);
        if (!logs.length && name === '创建') fields = normalizeFieldDefs(source.fields);
        return normalizeTagStep({
          name: name,
          auditEnabled: name === AUDIT_STEP,
          rows: stepsFromLegacyFields(fields, name)
        });
      });
  }

  /**
   * 工作流只由步骤名组成。
   * 「启用审核」表示当前步骤本身就是审核步骤，不再额外追加一个「审核」流程。
   */
  function stepsToWorkflow(steps) {
    var normalized = normalizeTagSteps(steps);
    var names = normalized
      .map(function (step) { return step.name; })
      .filter(Boolean);
    if (names[0] !== '创建') names.unshift('创建');
    return names;
  }

  function stepsToStepLogs(steps) {
    return normalizeTagSteps(steps).map(function (step) {
      var fields = [];
      step.rows.forEach(function (row) {
        row.items.forEach(function (item) {
          fields.push({
            key: item.id,
            label:
              item.content || (row.items.length === 1
                ? row.name
                : row.name + ' · ' + item.label),
            type: item.type,
            required: item.required,
            prefill: item.prefill,
            prefillNow: !!item.prefillNow,
            options: item.options,
            content: item.content,
            row: row.name,
            rowShowInDetail: !!row.showInDetail,
            digits: item.digits,
            countTime: step.countTime
          });
        });
      });
      return {
        id: 'li_' + step.id,
        step: step.name,
        name: step.name + '日志',
        fields: fields,
        countTime: step.countTime
      };
    });
  }

  function applyTagSteps(tag, steps, auditEnabled) {
    var normalized = normalizeTagSteps(steps);
    if (!normalized.length) {
      normalized = [createTagStep('创建')];
    }
    if (normalized[0].name !== '创建') {
      normalized.unshift(createTagStep('创建'));
    }
    var flagged = normalized.filter(function (step) { return step.auditEnabled; });
    if (flagged.length > 1) {
      /* 一个标签只保留一个审核步骤；以最后一个勾选项为准。 */
      var keep = flagged[flagged.length - 1];
      normalized.forEach(function (step) {
        step.auditEnabled = step === keep;
      });
    }
    var hasStepAudit = normalized.some(function (step) { return step.auditEnabled; });
    if (auditEnabled === true && !hasStepAudit) {
      normalized[normalized.length - 1].auditEnabled = true;
    }
    var workflow = stepsToWorkflow(normalized);
    var stepLogs = stepsToStepLogs(normalized);
    var firstFields = stepLogs.length ? stepLogs[0].fields : [];
    tag.steps = normalized;
    tag.workflow = workflow;
    tag.stepLogs = stepLogs;
    tag.fields = firstFields;
    tag.submitLabel = normalized[normalized.length - 1].name;
    tag.auditEnabled = normalized.some(function (step) { return step.auditEnabled; });
    return tag;
  }

  /**
   * 旧数据迁移：旧版把审核当成提交后追加的「审核」步骤。
   * 新版把它落成一个真实的审核步骤，避免加载时丢失审核端点。
   */
  function migrateLegacyAuditStep(steps, sourceWorkflow, auditEnabled, legacy) {
    var normalized = normalizeTagSteps(steps);
    var workflow = normalizeWorkflow(sourceWorkflow);
    var hasAuditStep = normalized.some(function (step) {
      return step.name === AUDIT_STEP;
    });
    var flagged = normalized.some(function (step) { return step.auditEnabled; });
    if (!legacy) return normalized;
    var legacyAuditCount = workflow.filter(function (name) {
      return name === AUDIT_STEP;
    }).length;
    if (!hasAuditStep && legacyAuditCount > 0 && (flagged || auditEnabled === true)) {
      /* 旧版在每个勾选审核的步骤后追加一个「审核」步骤；迁移时补齐成真实步骤。 */
      var expanded = [];
      normalized.forEach(function (step) {
        expanded.push(step);
        if (step.auditEnabled) {
          step.auditEnabled = false;
          expanded.push(
            normalizeTagStep({ name: AUDIT_STEP, auditEnabled: true, rows: [] })
          );
        }
      });
      if (!expanded.some(function (step) { return step.auditEnabled; })) {
        expanded.push(
          normalizeTagStep({ name: AUDIT_STEP, auditEnabled: true, rows: [] })
        );
      }
      normalized = expanded;
      hasAuditStep = true;
    }
    if (hasAuditStep && legacyAuditCount > 1) {
      normalized.forEach(function (step) {
        step.auditEnabled = step.name === AUDIT_STEP;
      });
    }
    return normalized;
  }

  function createTag(input) {
    var data = input || {};
    var now = nowISO();
    var sourceWorkflow = normalizeWorkflow(data.workflow);
    var newSemantics =
      Number(data.auditSemantics) === 2 ||
      (Array.isArray(data.steps) && !data.workflow && data.auditSemantics == null);
    var auditEnabled;
    if (typeof data.auditEnabled === 'boolean') {
      auditEnabled = data.auditEnabled;
    } else if (newSemantics && Array.isArray(data.steps)) {
      auditEnabled = data.steps.some(function (step) {
        return step && step.auditEnabled;
      });
    } else {
      auditEnabled =
        sourceWorkflow.length > 0 &&
        sourceWorkflow[sourceWorkflow.length - 1] === AUDIT_STEP;
    }
    var legacyAudit = !!data.workflow && Number(data.auditSemantics) !== 2;
    var steps = Array.isArray(data.steps)
      ? migrateLegacyAuditStep(data.steps, data.workflow, auditEnabled, legacyAudit)
      : legacyTagSteps(data);
    var tag = {
      id: data.id || newTagId(),
      name: trim(data.name) || '未命名标签',
      steps: steps,
      workflow: [],
      stepLogs: [],
      fields: [],
      submitLabel: '提交',
      auditEnabled: auditEnabled,
      auditSemantics: 2,
      createdAt: data.createdAt || now,
      updatedAt: now
    };
    applyTagSteps(tag, steps, auditEnabled);
    if (data.submitLabel && !Array.isArray(data.workflow) && !data.steps) {
      tag.submitLabel = trim(data.submitLabel) || tag.submitLabel;
    }
    return tag;
  }

  function defaultTagFields() {
    return [
      { key: newFieldId(), label: '流程名称', type: 'text', required: true },
      { key: newFieldId(), label: '时间', type: 'datetime', required: false },
      { key: newFieldId(), label: '文本备注', type: 'textarea', required: false }
    ];
  }

  function normalizeTag(raw) {
    var tag = createTag(raw || {});
    tag.updatedAt = (raw && raw.updatedAt) || tag.createdAt;
    return tag;
  }

  function readFieldValue(input) {
    if (!input) return '';
    if (input.type === 'checkbox') return input.checked ? 'true' : '';
    if (input.multiple) {
      return Array.prototype.map
        .call(input.selectedOptions || [], function (option) { return option.value; })
        .join('、');
    }
    return String(input.value == null ? '' : input.value).replace(/^\s+|\s+$/g, '');
  }

  function isFieldValueEmpty(value) {
    return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '') === '';
  }

  /** 预填值：多选用换行分隔；旧数据也兼容、，分隔。 */
  function prefillValues(value) {
    var result = [];
    String(value == null ? '' : value)
      .split(/\r?\n|[、,，]/)
      .forEach(function (item) {
        var text = trim(item);
        if (text && result.indexOf(text) === -1) result.push(text);
      });
    return result;
  }

  function normalizePrefill(field, value) {
    if (field && field.type === 'multiselect') {
      return prefillValues(value).join('\n');
    }
    return value == null ? '' : String(value);
  }

  /** 数字位数校验；返回错误文案，空字符串表示通过。 */
  function numberDigitsError(field, value) {
    var digits = clampInt(field && field.digits, 0, 0, 12);
    if (!digits || isFieldValueEmpty(value)) return '';
    var text = String(value).replace(/^\s+|\s+$/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(text)) {
      return '请填写数字';
    }
    var count = text.replace(/[^0-9]/g, '').length;
    if (count !== digits) {
      return '需要 ' + digits + ' 位数字';
    }
    return '';
  }

  /** 标记了「在明细中显示」的字段定义。 */
  function detailFieldDefs(task) {
    var result = [];
    var seen = Object.create(null);
    function collect(list) {
      (Array.isArray(list) ? list : []).forEach(function (field) {
        if (!field || !field.rowShowInDetail || seen[field.key]) return;
        seen[field.key] = true;
        result.push(field);
      });
    }
    (task && Array.isArray(task.stepLogs) ? task.stepLogs : []).forEach(function (item) {
      collect(item && item.fields);
    });
    if (!result.length) collect(task && task.fieldDefs);
    /* 旧任务快照里没有标记时，按当前标签的行设置补一次，保证勾选后既有任务也能显示。 */
    if (!result.length && task && task.tagId && DayLog.store && DayLog.store.getTag) {
      var tag = DayLog.store.getTag(task.tagId);
      (tag && Array.isArray(tag.steps) ? tag.steps : []).forEach(function (step) {
        (step.rows || []).forEach(function (row) {
          if (!row.showInDetail) return;
          (row.items || []).forEach(function (item) {
            if (seen[item.id]) return;
            seen[item.id] = true;
            result.push({
              key: item.id,
              label: item.content || row.name,
              type: item.type,
              required: false,
              prefill: item.prefill,
              options: item.options || [],
              row: row.name,
              rowShowInDetail: true,
              digits: item.digits || 0
            });
          });
        });
      });
    }
    return result;
  }

  /** 从给定工作日志中提取「在明细中显示」的行的最新内容。 */
  function detailTextFromLogs(task, logs) {
    var defs = detailFieldDefs(task);
    if (!defs.length || !task) return '';
    var latest = Object.create(null);
    (Array.isArray(logs) ? logs : []).forEach(function (log) {
      if (!log) return;
      var maps = [];
      if (log.fields) maps.push(log.fields);
      (log.items || []).forEach(function (item) {
        if (item && item.fields) maps.push(item.fields);
      });
      maps.forEach(function (fields) {
        Object.keys(fields).forEach(function (key) {
          latest[key] = fields[key];
        });
      });
    });
    var parts = [];
    defs.forEach(function (field) {
      var value = latest[field.key];
      if (value == null && task.fields) value = task.fields[field.key];
      var text = fieldValueText(field, value);
      if (text) parts.push(text);
    });
    return parts.join(' · ');
  }

  function fieldValueText(field, value) {
    if (value == null || value === '') return '';
    if (field.type === 'checkbox' || field.type === 'subtask') {
      return value === true || value === 'true' || value === '是' || value === '1' ? '是' : '否';
    }
    if (field.type === 'datetime') {
      return DayLog.format.dateTimeLabel(value);
    }
    var text = String(value);
    return text.length > 48 ? text.slice(0, 45) + '…' : text;
  }

  function fieldSummary(task, maxLength) {
    if (!task || !task.fieldDefs || !task.fieldDefs.length || !task.fields) return '';
    var parts = [];
    task.fieldDefs.forEach(function (field) {
      var text = fieldValueText(field, task.fields[field.key]);
      if (text) parts.push(field.label + '：' + text);
    });
    var summary = parts.join(' · ');
    var limit = typeof maxLength === 'number' ? maxLength : 96;
    return summary.length > limit ? summary.slice(0, limit - 1) + '…' : summary;
  }

  function normalizeRelatedNumbers(value) {
    var list = Array.isArray(value) ? value : String(value == null ? '' : value).split(/[,，、;；\s]+/);
    var result = [];
    list.forEach(function (item) {
      var number = trim(item);
      if (!number || result.indexOf(number) > -1) return;
      result.push(number);
    });
    return result.slice(0, 20);
  }

  function createTask(input) {
    var data = input || {};
    var now = nowISO();
    var date = DayLog.format.parseDateKey(data.date)
      ? data.date
      : DayLog.format.dateKey(new Date());
    var status = STATUS[data.status] ? data.status : 'todo';
    var workflow = normalizeWorkflow(data.workflow).length
      ? normalizeWorkflow(data.workflow)
      : defaultWorkflow();
    var fieldDefs = normalizeFieldDefs(data.fieldDefs);
    var stepLogs = normalizeStepLogs(data.stepLogs);
    if (!stepLogs.length && fieldDefs.length) {
      stepLogs = workflow.map(function (step) {
        return {
          id: newLogItemId(),
          step: step,
          name: step + '日志',
          fields: fieldDefs.slice()
        };
      });
    }
    stepLogs = ensureStepLogs(
      stepLogs,
      workflow,
      fieldDefs
    );
    if (!fieldDefs.length && stepLogs.length) {
      fieldDefs = stepLogs[0].fields.slice();
    }
    var explicitAudit = data.auditStep !== undefined && data.auditStep !== null;
    var auditStep = clampInt(data.auditStep, -1, -1, 99);
    if (auditStep < 0 && !explicitAudit) auditStep = workflow.indexOf(AUDIT_STEP);

    return {
      id: data.id || newId(),
      number: trim(data.number),
      date: date,
      title: composeTitle(data),
      drawing: trim(data.drawing),
      code: trim(data.code),
      category: trim(data.category) || '未分类',
      status: status,
      estimateMinutes: clampInt(data.estimateMinutes, 30, 0, 1440),
      note: trim(data.note),
      tagId: trim(data.tagId),
      tagName: trim(data.tagName),
      subTagId: trim(data.subTagId),
      subTagName: trim(data.subTagName),
      relatedNumbers: normalizeRelatedNumbers(data.relatedNumbers),
      groupId: trim(data.groupId),
      groupCode: trim(data.groupCode),
      groupMainNumber: trim(data.groupMainNumber),
      fields: normalizeFields(data.fields),
      fieldDefs: fieldDefs,
      stepLogs: stepLogs,
      workflow: workflow,
      auditStep: auditStep,
      workflowStep: clampInt(data.workflowStep, 0, 0, 99),
      logs: normalizeLogs(data.logs),
      logsInitialized: !!data.logsInitialized,
      accumulatedSeconds: Math.max(0, Math.floor(Number(data.accumulatedSeconds) || 0)),
      runningSince: status === 'doing' && data.runningSince ? data.runningSince : null,
      startedAt: data.startedAt || null,
      completedAt: status === 'done' ? data.completedAt || now : null,
      pausedAt: data.pausedAt || null,
      pauseReasonCode: trim(data.pauseReasonCode),
      pauseReasonLabel: trim(data.pauseReasonLabel),
      pauseReasonDetail: trim(data.pauseReasonDetail),
      createdAt: data.createdAt || now,
      updatedAt: now
    };
  }

  function normalizeTask(raw) {
    var data = raw || {};
    var task = createTask({
      id: typeof data.id === 'string' && data.id ? data.id : undefined,
      number: data.number,
      date: data.date,
      title: data.title,
      drawing: data.drawing,
      code: data.code,
      category: data.category,
      status: data.status,
      estimateMinutes: data.estimateMinutes,
      note: data.note,
      tagId: data.tagId,
      tagName: data.tagName,
      subTagId: data.subTagId,
      subTagName: data.subTagName,
      relatedNumbers: data.relatedNumbers,
      groupId: data.groupId,
      groupCode: data.groupCode,
      groupMainNumber: data.groupMainNumber,
      fields: data.fields,
      fieldDefs: data.fieldDefs,
      stepLogs: data.stepLogs,
      workflow: data.workflow,
      auditStep: data.auditStep,
      workflowStep: data.workflowStep,
      logs: data.logs,
      logsInitialized: data.logsInitialized,
      accumulatedSeconds: data.accumulatedSeconds,
      runningSince: data.runningSince,
      startedAt: data.startedAt,
      completedAt: data.completedAt,
      pausedAt: data.pausedAt,
      pauseReasonCode: data.pauseReasonCode,
      pauseReasonLabel: data.pauseReasonLabel,
      pauseReasonDetail: data.pauseReasonDetail,
      createdAt: data.createdAt
    });

    task.updatedAt = data.updatedAt || task.createdAt;
    if (task.status !== 'doing') task.runningSince = null;
    if (task.status === 'doing' && !task.runningSince) task.status = 'paused';
    if (task.status !== 'done') task.completedAt = null;

    if (task.status === 'paused') {
      if (!task.pausedAt) {
        task.pausedAt = data.updatedAt || task.updatedAt || task.createdAt;
      }
    } else {
      task.pausedAt = null;
      task.pauseReasonCode = '';
      task.pauseReasonLabel = '';
      task.pauseReasonDetail = '';
    }

    if (!task.workflow.length) {
      task.workflow = defaultWorkflow();
    }
    if (task.workflow.length) {
      task.workflowStep = Math.min(
        Math.max(0, Number(task.workflowStep) || 0),
        task.workflow.length - 1
      );
    } else {
      task.workflowStep = 0;
    }

    /* 审核步骤：优先用任务快照里的索引；旧任务回退到名为「审核」的步骤。 */
    var auditIndex = Number(data.auditStep);
    if (!isFinite(auditIndex) || data.auditStep == null) {
      auditIndex = task.workflow.indexOf(AUDIT_STEP);
    }
    task.auditStep =
      auditIndex >= 0 && auditIndex < task.workflow.length ? auditIndex : -1;
    if (
      (task.status === 'doing' || task.status === 'paused') &&
      task.workflowStep === 0 &&
      task.workflow.length > 1 &&
      task.logs.some(function (log) {
        return log.text === '创建日志' || (log.items && log.items.length);
      })
    ) {
      /* 旧任务已经填过创建日志，当前步骤应已进入下一步。 */
      task.workflowStep = 1;
    }

    /* 已经进入审核步骤的任务，状态统一为流程中，不再计时。 */
    if (
      task.auditStep > -1 &&
      task.workflowStep >= task.auditStep &&
      (task.status === 'doing' || task.status === 'paused')
    ) {
      if (task.runningSince) task.accumulatedSeconds = actualSeconds(task);
      task.status = 'inprocess';
      task.runningSince = null;
      task.pausedAt = null;
      task.pauseReasonCode = '';
      task.pauseReasonLabel = '';
      task.pauseReasonDetail = '';
      task.completedAt = null;
    }
    return task;
  }

  /**
   * 已记录的秒数。运行中的任务把「现在」也算进去，但不写回存储，
   * 这样刷新页面后计时仍然连续。
   */
  function actualSeconds(task, nowMs) {
    if (!task) return 0;
    var seconds = Math.max(0, Math.floor(Number(task.accumulatedSeconds) || 0));
    if (task.runningSince) {
      var start = new Date(task.runningSince).getTime();
      if (isFinite(start)) {
        var delta = (typeof nowMs === 'number' ? nowMs : Date.now()) - start;
        if (delta > 0) seconds += Math.floor(delta / 1000);
      }
    }
    return seconds;
  }

  function isRunning(task) {
    return !!(task && task.status === 'doing' && task.runningSince);
  }

  function progress(task) {
    if (!task) return 0;
    if (task.status === 'done') return 100;
    var workflow = task.workflow || [];
    if (!workflow.length) return 0;
    var step = Math.min(Math.max(0, Number(task.workflowStep) || 0), workflow.length - 1);
    if (workflow.length === 1) return step > 0 ? 100 : 0;
    return Math.round((step / workflow.length) * 100);
  }

  function workflowLabel(task) {
    var workflow = (task && task.workflow) || [];
    if (!workflow.length) return '未配置工作流';
    var step = Math.min(Math.max(0, Number(task.workflowStep) || 0), workflow.length - 1);
    return workflow[step];
  }

  function newProductId() {
    return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function createProduct(input) {
    var data = input || {};
    var now = nowISO();
    return {
      id: data.id || newProductId(),
      drawing: trim(data.drawing),
      code: trim(data.code),
      name: trim(data.name),
      model: trim(data.model),
      category: trim(data.category),
      logs: normalizeLogs(data.logs),
      createdAt: data.createdAt || now,
      updatedAt: now
    };
  }

  function normalizeProduct(raw) {
    var data = raw || {};
    var product = createProduct(data);
    product.createdAt = data.createdAt || product.createdAt;
    product.updatedAt = data.updatedAt || product.updatedAt;
    return product;
  }

  function productMissingFields(product) {
    var missing = [];
    if (!product) return ['图号', '代码', '名称', '型号', '分类'];
    if (!trim(product.drawing)) missing.push('图号');
    if (!trim(product.code)) missing.push('代码');
    if (!trim(product.name)) missing.push('名称');
    if (!trim(product.model)) missing.push('型号');
    if (!trim(product.category)) missing.push('分类');
    return missing;
  }

  function productComplete(product) {
    return productMissingFields(product).length === 0;
  }

  function stepLogsForStep(task, stepName) {
    if (!task || !Array.isArray(task.stepLogs)) return [];
    return task.stepLogs.filter(function (item) {
      return item.step === stepName;
    });
  }

  function validate(input) {
    var errors = [];
    var data = input || {};
    if (!trim(data.title) && !trim(data.drawing)) {
      errors.push('任务名称不能为空');
    }
    if (!DayLog.format.parseDateKey(data.date)) {
      errors.push('日期格式应为 YYYY-MM-DD');
    }
    var estimate = Number(data.estimateMinutes);
    if (!isFinite(estimate) || estimate < 0 || estimate > 1440) {
      errors.push('预计时长应在 0–1440 分钟之间');
    }
    return errors;
  }

  DayLog.schema = {
    STATUS: STATUS,
    AUDIT_STEP: AUDIT_STEP,
    FIELD_TYPES: FIELD_TYPES,
    TAG_ITEM_TYPES: TAG_ITEM_TYPES,
    DEFAULT_CATEGORIES: DEFAULT_CATEGORIES,
    statusMeta: statusMeta,
    createTask: createTask,
    normalizeRelatedNumbers: normalizeRelatedNumbers,
    normalizeTask: normalizeTask,
    createTag: createTag,
    defaultTagFields: defaultTagFields,
    defaultWorkflow: defaultWorkflow,
    normalizeTag: normalizeTag,
    normalizeFieldDefs: normalizeFieldDefs,
    normalizeStepLogs: normalizeStepLogs,
    normalizeTagSteps: normalizeTagSteps,
    createTagStep: createTagStep,
    applyTagSteps: applyTagSteps,
    stepsToWorkflow: stepsToWorkflow,
    stepsToStepLogs: stepsToStepLogs,
    ensureStepLogs: ensureStepLogs,
    defaultStepLogs: defaultStepLogs,
    stepLogsForStep: stepLogsForStep,
    normalizeWorkflow: normalizeWorkflow,
    ensureTagWorkflow: ensureTagWorkflow,
    normalizeLogs: normalizeLogs,
    normalizeLogItems: normalizeLogItems,
    createLog: createLog,
    newWorkLogId: newWorkLogId,
    createWorkLog: createWorkLog,
    normalizeWorkLog: normalizeWorkLog,
    normalizeWorkLogs: normalizeWorkLogs,
    fieldValueText: fieldValueText,
    readFieldValue: readFieldValue,
    isFieldValueEmpty: isFieldValueEmpty,
    prefillValues: prefillValues,
    normalizePrefill: normalizePrefill,
    numberDigitsError: numberDigitsError,
    detailFieldDefs: detailFieldDefs,
    detailTextFromLogs: detailTextFromLogs,
    fieldSummary: fieldSummary,
    actualSeconds: actualSeconds,
    isRunning: isRunning,
    progress: progress,
    workflowLabel: workflowLabel,
    createProduct: createProduct,
    normalizeProduct: normalizeProduct,
    productMissingFields: productMissingFields,
    productComplete: productComplete,
    validate: validate,
    composeTitle: composeTitle,
    clampInt: clampInt,
    newFieldId: newFieldId,
    newStepId: newStepId,
    newRowId: newRowId,
    newItemId: newItemId,
    nowISO: nowISO
  };
})(window.DayLog = window.DayLog || {});
