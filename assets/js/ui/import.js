/* ==========================================================================
   ui/import.js
   导入工作日志：支持 CSV 与 XLSX（本地内置 SheetJS，不联网）。
   只追加，不覆盖；重复记录自动跳过。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var HEADER_ALIASES = {
    date: ['日期', '工作日期', 'date', 'day'],
    drawing: ['图号', '图号/零件号', 'drawing', 'part'],
    code: ['代码', 'code'],
    type: ['类型', '类别', '分类', 'category', 'type'],
    status: ['状态', '完成情况', 'status'],
    title: ['任务名称', '任务', '事项', 'title', 'task'],
    start: ['开始时间(数据)', '开始时间', 'start'],
    end: ['完成时间(数据)', '完成时间', 'end'],
    submit: ['提交时间(数据)', '提交时间', 'submit'],
    minutes: ['完成用时/min', '完成用时(分钟)', '完成用时', '用时(分钟)', '时长', 'minutes'],
    note: ['备注', '说明', '产出', 'note'],
    seq: ['序号', 'seq', 'no']
  };

  function norm(value) {
    return DayLog.csv.normalizeHeader(value);
  }

  function buildColumnMap(headers) {
    var map = {};
    Object.keys(HEADER_ALIASES).forEach(function (key) {
      var aliases = HEADER_ALIASES[key].map(norm);
      for (var i = 0; i < headers.length; i += 1) {
        if (aliases.indexOf(headers[i]) > -1) {
          map[key] = headers[i];
          return;
        }
      }
    });
    return map;
  }

  function parseDate(value) {
    var text = String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
    var match = /^(\d{4})[-\/年.](\d{1,2})[-\/月.](\d{1,2})/.exec(text);
    if (match) {
      return match[1] + '-' + DayLog.format.pad2(Number(match[2])) + '-' + DayLog.format.pad2(Number(match[3]));
    }
    var date = new Date(text);
    if (!isNaN(date.getTime())) return DayLog.format.dateKey(date);
    return '';
  }

  function parseTime(value) {
    var match = /(\d{1,2}):(\d{2})/.exec(String(value == null ? '' : value));
    if (!match) return '';
    return DayLog.format.pad2(Number(match[1])) + ':' + match[2];
  }

  function combine(date, time) {
    if (!date || !time) return null;
    var dateTime = new Date(date + 'T' + time + ':00');
    if (isNaN(dateTime.getTime())) return null;
    return dateTime.toISOString();
  }

  function parseMinutes(value) {
    var text = String(value == null ? '' : value);
    if (!/\d/.test(text)) return 0;
    var number = Number(text.replace(/[^\d.-]/g, ''));
    if (!isFinite(number) || number < 0) return 0;
    return Math.round(number);
  }

  function cleanIdentifier(value) {
    return String(value == null ? '' : value)
      .replace(/^\s+|\s+$/g, '')
      .replace(/\.0+$/, '');
  }

  function statusFrom(value, endAt) {
    var text = String(value == null ? '' : value);
    if (/取消|cancel/i.test(text)) return 'canceled';
    if (/未完成|incomplete/i.test(text)) return 'incomplete';
    if (/完成|done/i.test(text)) return 'done';
    if (/阻塞|blocked/i.test(text)) return 'blocked';
    if (/进行中|doing/i.test(text)) return 'incomplete';
    return endAt ? 'done' : 'incomplete';
  }

  function mapRows(matrix) {
    if (!matrix.length) return { tasks: [], total: 0, error: '文件是空的。' };
    var headers = matrix[0].map(norm);
    var map = buildColumnMap(headers);

    if (!map.date) {
      return { tasks: [], total: matrix.length - 1, error: '没有找到「日期」列。' };
    }

    var tasks = [];
    for (var i = 1; i < matrix.length; i += 1) {
      var row = matrix[i];
      var object = {};
      headers.forEach(function (header, index) {
        object[header] = row[index] == null ? '' : String(row[index]).replace(/^\s+|\s+$/g, '');
      });

      function value(key) {
        return map[key] ? object[map[key]] || '' : '';
      }

      var date = parseDate(value('date'));
      if (!date) continue;

      var startTime = parseTime(value('start'));
      var endTime = parseTime(value('end'));
      var startedAt = combine(date, startTime);
      var completedAt = combine(date, endTime);
      var minutes = parseMinutes(value('minutes'));

      if (!minutes && startedAt && completedAt) {
        var diff = (new Date(completedAt).getTime() - new Date(startedAt).getTime()) / 60000;
        if (isFinite(diff) && diff > 0 && diff <= 1440) minutes = Math.round(diff);
      }

      var drawing = value('drawing');
      var type = value('type');
      var title = value('title') || [drawing, type].filter(Boolean).join(' · ');
      if (!title) title = value('note').slice(0, 30) || '未命名任务';
      var status = statusFrom(value('status'), completedAt);

      if (status === 'done' && !completedAt) {
        completedAt = new Date(date + 'T18:00:00').toISOString();
      }

      tasks.push({
        date: date,
        title: title,
        drawing: drawing,
        code: cleanIdentifier(value('code')),
        category: type || '未分类',
        status: status,
        estimateMinutes: 0,
        note: value('note'),
        accumulatedSeconds: minutes * 60,
        runningSince: null,
        startedAt: startedAt,
        completedAt: status === 'done' ? completedAt : null,
        createdAt: startedAt || completedAt || new Date(date + 'T08:00:00').toISOString(),
        updatedAt: completedAt || startedAt || new Date(date + 'T08:00:00').toISOString()
      });
    }

    return { tasks: tasks, total: matrix.length - 1, error: null };
  }

  function importRows(matrix) {
    var result = mapRows(matrix);
    if (result.error) {
      DayLog.toast.show(result.error, 'bad');
      return;
    }
    if (!result.tasks.length) {
      DayLog.toast.show('没有识别到可导入的任务，请检查日期列。', 'bad');
      return;
    }

    var done = result.tasks.filter(function (task) {
      return task.status === 'done';
    }).length;
    var skipped = result.total - result.tasks.length;

    DayLog.modal.confirm({
      message:
        '识别到 ' +
        result.tasks.length +
        ' 条任务（已完成 ' +
        done +
        ' 条，未完成 ' +
        (result.tasks.length - done) +
        ' 条）' +
        (skipped ? '，另有 ' + skipped + ' 行缺少必要字段被忽略' : '') +
        '。导入会追加到本地，重复记录自动跳过。',
      confirmLabel: '导入',
      onConfirm: function () {
        var summary = DayLog.store.importTasks(result.tasks);
        DayLog.toast.show(
          '已导入 ' +
            summary.added +
            ' 条' +
            (summary.skipped ? '，跳过 ' + summary.skipped + ' 条重复' : '')
        );
      }
    });
  }

  function workbookToMatrix(buffer) {
    if (typeof XLSX === 'undefined') {
      throw new Error('XLSX 解析库未加载');
    }
    var workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
    var names = workbook.SheetNames || [];
    if (!names.length) throw new Error('工作簿没有工作表');
    var sheetName = names.indexOf('工作日志') > -1 ? '工作日志' : names[0];
    var sheet = workbook.Sheets[sheetName];
    if (!sheet) throw new Error('没有找到「工作日志」工作表');
    return XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: '',
      raw: false,
      blankrows: false
    });
  }

  function handleXlsx(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        importRows(workbookToMatrix(reader.result));
      } catch (error) {
        DayLog.toast.show('XLSX 读取失败：' + error.message, 'bad');
      }
    };
    reader.onerror = function () {
      DayLog.toast.show('文件读取失败。', 'bad');
    };
    reader.readAsArrayBuffer(file);
  }

  function handleFile(file) {
    var name = String(file.name || '').toLowerCase();
    if (/\.(xlsx|xls)$/.test(name)) {
      handleXlsx(file);
      return;
    }

    var reader = new FileReader();
    reader.onload = function () {
      try {
        importText(String(reader.result || ''));
      } catch (error) {
        DayLog.toast.show('CSV 解析失败，请确认文件是 UTF-8 编码。', 'bad');
      }
    };
    reader.onerror = function () {
      DayLog.toast.show('文件读取失败。', 'bad');
    };
    reader.readAsText(file, 'utf-8');
  }

  function importText(text) {
    try {
      importRows(DayLog.csv.parse(String(text || '')));
    } catch (error) {
      DayLog.toast.show('CSV 解析失败，请检查文件格式。', 'bad');
    }
  }

  function open() {
    DayLog.toast.show('请选择 CSV 或 XLSX 文件');
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    input.style.display = 'none';
    input.addEventListener('change', function () {
      if (input.files && input.files[0]) handleFile(input.files[0]);
      input.remove();
    });
    input.addEventListener('cancel', function () {
      input.remove();
    });
    document.body.appendChild(input);
    input.click();
  }

  DayLog.importCsv = { open: open, importText: importText, importFile: handleFile };
})(window.DayLog = window.DayLog || {});
