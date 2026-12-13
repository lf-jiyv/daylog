/* ==========================================================================
   data/export.js
   离线导出：产品列表、任务明细、整体工作日志、单个任务日志。
   CSV 带 BOM，TXT 为制表符分隔，直接用 Excel / 记事本打开。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  function text(value) {
    return String(value == null ? '' : value);
  }

  function csvCell(value) {
    var raw = text(value);
    if (/[",\r\n]/.test(raw)) {
      return '"' + raw.replace(/"/g, '""') + '"';
    }
    return raw;
  }

  function csv(rows) {
    return (
      '\uFEFF' +
      rows
        .map(function (row) {
          return row.map(csvCell).join(',');
        })
        .join('\r\n')
    );
  }

  function txtCell(value) {
    return text(value).replace(/\t/g, ' ').replace(/[\r\n]+/g, ' ');
  }

  function txt(rows) {
    return (
      '\uFEFF' +
      rows
        .map(function (row) {
          return row.map(txtCell).join('\t');
        })
        .join('\r\n')
    );
  }

  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function stamp() {
    var now = new Date();
    var p = function (n) {
      return String(n).padStart(2, '0');
    };
    return (
      now.getFullYear() +
      p(now.getMonth() + 1) +
      p(now.getDate()) +
      '-' +
      p(now.getHours()) +
      p(now.getMinutes())
    );
  }

  function taskOf(log) {
    return log.taskId ? DayLog.store.getTask(log.taskId) : null;
  }

  function taskCells(task) {
    if (!task) {
      return ['', '', '', '', '', '', ''];
    }
    return [
      task.number || '',
      task.drawing || '',
      task.code || '',
      task.tagName || '',
      task.subTagName || '',
      task.status || '',
      task.note || ''
    ];
  }

  function fieldsText(log) {
    if (log.items && log.items.length) {
      return log.items
        .map(function (item) {
          var values = (item.fieldDefs || [])
            .map(function (field) {
              var value = item.fields ? item.fields[field.key] : '';
              if (value == null || value === '') return '';
              return field.label + '：' + value;
            })
            .filter(Boolean)
            .join('；');
          return item.name + (values ? '（' + values + '）' : '');
        })
        .join('；');
    }
    if (log.fieldDefs && log.fieldDefs.length) {
      return log.fieldDefs
        .map(function (field) {
          var value = log.fields ? log.fields[field.key] : '';
          if (value == null || value === '') return '';
          return field.label + '：' + value;
        })
        .filter(Boolean)
        .join('；');
    }
    return '';
  }

  function productRows() {
    var tasks = DayLog.store.getTasks();
    return DayLog.store.getProducts().map(function (product) {
      var related = tasks.filter(function (task) {
        return (
          (product.drawing && task.drawing === product.drawing) ||
          (product.code && task.code === product.code)
        );
      });
      var seconds = related.reduce(function (sum, task) {
        return sum + DayLog.schema.actualSeconds(task);
      }, 0);
      var lastDate = related
        .map(function (task) {
          return task.date;
        })
        .sort()
        .pop();
      return [
        product.drawing,
        product.code,
        product.name,
        product.model,
        product.category,
        related.length,
        Math.round(seconds / 60),
        lastDate || ''
      ];
    });
  }

  var PRODUCT_HEAD = [
    '图号',
    '代码',
    '名称',
    '型号',
    '分类',
    '相关任务数',
    '累计用时/分钟',
    '最近任务日期'
  ];

  function taskRows() {
    return DayLog.store.getTasks().map(function (task) {
      return [
        task.date,
        task.number,
        task.drawing,
        task.code,
        task.tagName,
        task.subTagName,
        DayLog.schema.statusMeta(task.status).label,
        task.note,
        Math.round(DayLog.schema.actualSeconds(task) / 60),
        task.createdAt,
        task.completedAt || ''
      ];
    });
  }

  var TASK_HEAD = [
    '日期',
    '任务编号',
    '图号',
    '代码',
    '标签',
    '副标签',
    '状态',
    '备注',
    '累计用时/分钟',
    '创建时间',
    '完成时间'
  ];

  function worklogRows(logs) {
    return logs.map(function (log) {
      var task = taskOf(log);
      return [
        log.date,
        DayLog.format.timeLabel(log.at),
        (task && task.number) || '',
        (task && task.drawing) || '',
        (task && task.code) || '',
        (task && task.tagName) || '',
        (task && task.subTagName) || '',
        DayLog.workLog.typeLabel(log.type),
        log.text || '',
        fieldsText(log)
      ];
    });
  }

  var LOG_HEAD = [
    '日期',
    '时间',
    '任务编号',
    '图号',
    '代码',
    '标签',
    '副标签',
    '类型',
    '内容',
    '字段'
  ];

  function tagRows() {
    var tasks = DayLog.store.getTasks();
    var tags = DayLog.store.getTags();
    var names = Object.create(null);
    tags.forEach(function (tag) {
      names[tag.name] = tag;
    });
    tasks.forEach(function (task) {
      if (task.tagName && !names[task.tagName]) {
        names[task.tagName] = { name: task.tagName, workflow: task.workflow || [], taskCount: 0 };
      }
    });
    return Object.keys(names).map(function (name) {
      var tag = names[name];
      var related = tasks.filter(function (task) {
        return (task.tagName || task.category) === name;
      });
      var seconds = related.reduce(function (sum, task) {
        return sum + DayLog.schema.actualSeconds(task);
      }, 0);
      return [
        name,
        (tag.workflow || []).join(' → '),
        tag.auditEnabled !== false ? '是' : '否',
        tag.fields ? tag.fields.length : 0,
        related.length,
        Math.round(seconds / 60),
        tag.createdAt || '',
        tag.updatedAt || ''
      ];
    });
  }

  var TAG_HEAD = [
    '标签名称',
    '工作流',
    '审核',
    '字段数',
    '任务数',
    '累计用时/分钟',
    '创建时间',
    '更新时间'
  ];

  function exportProducts(format) {
    var rows = [PRODUCT_HEAD].concat(productRows());
    if (format === 'csv') {
      download('日迹-产品列表-' + stamp() + '.csv', csv(rows), 'text/csv;charset=utf-8');
    } else {
      download('日迹-产品列表-' + stamp() + '.txt', txt(rows), 'text/plain;charset=utf-8');
    }
    return rows.length - 1;
  }

  function exportTags(format) {
    var rows = [TAG_HEAD].concat(tagRows());
    if (format === 'csv') {
      download('日迹-任务标签-' + stamp() + '.csv', csv(rows), 'text/csv;charset=utf-8');
    } else {
      download('日迹-任务标签-' + stamp() + '.txt', txt(rows), 'text/plain;charset=utf-8');
    }
    return rows.length - 1;
  }

  function exportTasks(format) {
    var rows = [TASK_HEAD].concat(taskRows());
    if (format === 'csv') {
      download('日迹-任务明细-' + stamp() + '.csv', csv(rows), 'text/csv;charset=utf-8');
    } else {
      download('日迹-任务明细-' + stamp() + '.txt', txt(rows), 'text/plain;charset=utf-8');
    }
    return rows.length - 1;
  }

  function exportWorklogs(format) {
    var rows = [LOG_HEAD].concat(worklogRows(DayLog.store.getWorkLogs()));
    if (format === 'csv') {
      download('日迹-整体工作日志-' + stamp() + '.csv', csv(rows), 'text/csv;charset=utf-8');
    } else {
      download('日迹-整体工作日志-' + stamp() + '.txt', txt(rows), 'text/plain;charset=utf-8');
    }
    return rows.length - 1;
  }

  function exportTaskLog(taskId, format) {
    var task = DayLog.store.getTask(taskId);
    if (!task) return 0;
    var logs = DayLog.store.getTaskWorkLogs(taskId);
    var rows = [LOG_HEAD].concat(worklogRows(logs));
    var base =
      '日迹-任务日志-' +
      (task.number || task.drawing || task.code || '任务') +
      '-' +
      stamp();
    if (format === 'csv') {
      download(base + '.csv', csv(rows), 'text/csv;charset=utf-8');
    } else {
      download(base + '.txt', txt(rows), 'text/plain;charset=utf-8');
    }
    return logs.length;
  }

  function exportFull() {
    var state = DayLog.store.exportState();
    var payload = {
      format: 'daylog-full',
      version: DayLog.version || '',
      exportedAt: DayLog.schema.nowISO(),
      state: state
    };
    download(
      '日迹-完整数据-' + stamp() + '.json',
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    return {
      products: (state.products || []).length,
      tasks: (state.tasks || []).length,
      tags: (state.tags || []).length,
      worklogs: (state.worklogs || []).length
    };
  }

  DayLog.exportData = {
    products: exportProducts,
    tags: exportTags,
    tasks: exportTasks,
    worklogs: exportWorklogs,
    taskLog: exportTaskLog,
    full: exportFull
  };
})(window.DayLog = window.DayLog || {});
