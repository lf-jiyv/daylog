/* ==========================================================================
   data/csv.js
   无依赖 CSV 解析：支持 BOM、引号、逗号、CRLF、单元格内换行。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  function parse(text) {
    var source = String(text == null ? '' : text);
    if (source.charCodeAt(0) === 0xfeff) source = source.slice(1);

    var rows = [];
    var row = [];
    var cell = '';
    var inQuotes = false;
    var i = 0;

    while (i < source.length) {
      var ch = source.charAt(i);

      if (inQuotes) {
        if (ch === '"') {
          if (source.charAt(i + 1) === '"') {
            cell += '"';
            i += 2;
            continue;
          }
          inQuotes = false;
          i += 1;
          continue;
        }
        cell += ch;
        i += 1;
        continue;
      }

      if (ch === '"') {
        inQuotes = true;
        i += 1;
        continue;
      }

      if (ch === ',') {
        row.push(cell);
        cell = '';
        i += 1;
        continue;
      }

      if (ch === '\r' || ch === '\n') {
        row.push(cell);
        cell = '';
        if (row.some(function (value) { return value !== ''; })) {
          rows.push(row);
        }
        row = [];
        if (ch === '\r' && source.charAt(i + 1) === '\n') i += 1;
        i += 1;
        continue;
      }

      cell += ch;
      i += 1;
    }

    row.push(cell);
    if (row.some(function (value) { return value !== ''; })) {
      rows.push(row);
    }
    return rows;
  }

  function normalizeHeader(value) {
    return String(value == null ? '' : value)
      .replace(/^\s+|\s+$/g, '')
      .replace(/[（）]/g, function (ch) {
        return ch === '（' ? '(' : ')';
      })
      .replace(/\s+/g, '')
      .toLowerCase();
  }

  function rowsToObjects(matrix) {
    if (!matrix.length) return [];
    var headers = matrix[0].map(normalizeHeader);
    return matrix.slice(1).map(function (row) {
      var object = {};
      headers.forEach(function (header, index) {
        object[header] = row[index] == null ? '' : String(row[index]).replace(/^\s+|\s+$/g, '');
      });
      return object;
    });
  }

  DayLog.csv = { parse: parse, normalizeHeader: normalizeHeader, rowsToObjects: rowsToObjects };
})(window.DayLog = window.DayLog || {});
