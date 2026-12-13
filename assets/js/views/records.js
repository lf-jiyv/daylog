/* ==========================================================================
   views/records.js
   全部任务明细：搜索、状态、类别、月份筛选。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var views = (DayLog.views = DayLog.views || {});
  var ROW_CHUNK = 80;
  var detailMap = Object.create(null);
  var detailTaskId = '';
  var renderToken = 0;
  var renderFrame = 0;

  function defaultFilters() {
    return { q: '', status: [], category: [], month: [] };
  }

  function resetDetailMap() {
    detailMap = Object.create(null);
    detailTaskId = '';
  }

  function ensureDetailMap() {
    var tasks = DayLog.store.getTasks();
    var signature = tasks.length + ':' + DayLog.store.getWorkLogs().length;
    if (detailTaskId === signature) return;
    var logsByTask = Object.create(null);
    DayLog.store.getWorkLogs().forEach(function (log) {
      if (!log || !log.taskId) return;
      if (!logsByTask[log.taskId]) logsByTask[log.taskId] = [];
      logsByTask[log.taskId].push(log);
    });
    detailMap = Object.create(null);
    tasks.forEach(function (task) {
      detailMap[task.id] = DayLog.schema.detailTextFromLogs(
        task,
        logsByTask[task.id] || []
      );
    });
    detailTaskId = signature;
  }

  function detailTextOf(task) {
    if (!task) return '';
    ensureDetailMap();
    return detailMap[task.id] || '';
  }

  function actualSeconds(task) {
    return DayLog.schema.actualSeconds(task);
  }

  function statusFilterOptions() {
    return Object.keys(DayLog.schema.STATUS).map(function (key) {
      return { value: key, label: DayLog.schema.STATUS[key].label };
    });
  }

  function categoryFilterOptions() {
    return DayLog.store.getCategories().map(function (category) {
      return { value: category, label: category };
    });
  }

  function monthFilterOptions() {
    var months = Object.create(null);
    DayLog.store.getTasks().forEach(function (task) {
      if (task.date) months[task.date.slice(0, 7)] = true;
    });
    return Object.keys(months)
      .sort()
      .reverse()
      .map(function (key) {
        var parts = key.split('-');
        return {
          value: key,
          label: parts[0] + ' 年 ' + Number(parts[1]) + ' 月'
        };
      });
  }

  function matchesAny(value, filter) {
    if (Array.isArray(filter)) return !filter.length || filter.indexOf(value) > -1;
    if (!filter || filter === 'all') return true;
    return value === filter;
  }

  function matchesMonth(date, filter) {
    if (Array.isArray(filter)) {
      return !filter.length || filter.indexOf(String(date || '').slice(0, 7)) > -1;
    }
    return !filter || String(date || '').indexOf(filter) === 0;
  }

  function matchesFilters(task, filters, includeQuery) {
    if (!matchesAny(task.status, filters.status)) return false;
    if (!matchesAny(task.category, filters.category)) return false;
    if (!matchesMonth(task.date, filters.month)) return false;
    if (!includeQuery) return true;
    var query = filters.q.toLowerCase();
    if (!query) return true;
    var haystack = [
      task.title,
      task.number,
      task.drawing,
      task.code,
      task.category,
      task.note,
      task.groupCode,
      (task.relatedNumbers || []).join(' '),
      detailTextOf(task)
    ]
      .join(' ')
      .toLowerCase();
    return haystack.indexOf(query) > -1;
  }

  function compareTaskTime(a, b) {
    if (a.date !== b.date) return String(b.date).localeCompare(String(a.date));
    return String(b.createdAt).localeCompare(String(a.createdAt));
  }

  function groupOf(task) {
    if (!task) return null;
    if (task.groupId) {
      var byId = DayLog.store.getTaskGroup(task.groupId);
      if (byId) return byId;
    }
    var found = null;
    DayLog.store.getTaskGroups().some(function (group) {
      if (group.taskNumbers.indexOf(task.number) > -1) {
        found = group;
        return true;
      }
      return false;
    });
    return found;
  }

  function groupMembers(group, filters) {
    var list = [];
    (group.taskNumbers || []).forEach(function (number) {
      var member = DayLog.store.findTaskByNumber(number);
      if (member && matchesFilters(member, filters, false)) list.push(member);
    });
    return list;
  }

  function clusterTasks(candidates, filters, first) {
    var map = Object.create(null);
    candidates.forEach(function (task) {
      map[task.id] = task;
    });

    var groupMap = Object.create(null);
    candidates.forEach(function (task) {
      var group = groupOf(task);
      if (!group || (group.taskNumbers || []).length < 2) return;
      if (!groupMap[group.id]) groupMap[group.id] = { group: group, members: [] };
      if (!groupMap[group.id].members.some(function (item) { return item.id === task.id; })) {
        groupMap[group.id].members.push(task);
      }
      groupMembers(group, filters).forEach(function (member) {
        if (!map[member.id]) {
          map[member.id] = member;
          candidates.push(member);
        }
        if (!groupMap[group.id].members.some(function (item) { return item.id === member.id; })) {
          groupMap[group.id].members.push(member);
        }
      });
    });

    var clusters = [];
    var singles = [];
    Object.keys(groupMap).forEach(function (id) {
      var entry = groupMap[id];
      var main =
        entry.members.filter(function (task) {
          return task.number === entry.group.mainNumber;
        })[0] || entry.members[0];
      if (!main) return;
      var others = entry.members
        .filter(function (task) {
          return task.id !== main.id;
        })
        .sort(compareTaskTime);
      clusters.push({ key: main, tasks: [main].concat(others) });
    });
    candidates.forEach(function (task) {
      if (groupMap[task.groupId]) return;
      var isClustered = clusters.some(function (cluster) {
        return cluster.tasks.some(function (item) { return item.id === task.id; });
      });
      if (!isClustered) singles.push(task);
    });
    singles.forEach(function (task) {
      clusters.push({ key: task, tasks: [task] });
    });
    clusters.sort(function (a, b) {
      return compareTaskTime(a.key, b.key);
    });
    return clusters.reduce(function (list, cluster) {
      return list.concat(cluster.tasks);
    }, []);
  }

  function results(filters) {
    var base = DayLog.store
      .getTasks()
      .filter(function (task) {
        return matchesFilters(task, filters, true);
      })
      .sort(function (a, b) {
        if (a.date !== b.date) return String(b.date).localeCompare(String(a.date));
        return String(b.createdAt).localeCompare(String(a.createdAt));
      });
    var relatedIds = Object.create(null);
    if (!filters.q || !base.length) return { tasks: base, relatedIds: relatedIds };

    var first = base[0];
    var related = DayLog.store.getRelatedTasks(first.id).filter(function (task) {
      return matchesFilters(task, filters, false);
    });
    var candidates = base.concat(
      related.filter(function (task) {
        return !base.some(function (item) { return item.id === task.id; });
      })
    );
    related.forEach(function (task) {
      relatedIds[task.id] = true;
    });
    var ordered = clusterTasks(candidates.slice(), filters, first);
    ordered.forEach(function (task) {
      if (task.id === first.id) return;
      if (
        related.some(function (item) { return item.id === task.id; }) ||
        groupOf(task)
      ) {
        relatedIds[task.id] = true;
      }
    });
    return { tasks: ordered, relatedIds: relatedIds };
  }

  function filtered(filters) {
    return results(filters).tasks;
  }

  function statusPill(task) {
    var meta = DayLog.schema.statusMeta(task.status);
    return (
      '<span class="status-pill status-pill--' +
      meta.tone +
      '">' +
      '<span class="status-dot status-dot--' +
      task.status +
      '"></span>' +
      e(meta.label) +
      '</span>'
    );
  }

  function typeHTML(task) {
    var main = task.tagName || task.category;
    var html = '';
    if (main && main !== '未分类') {
      html += '<span class="tag">' + e(main) + '</span>';
    }
    return html || '<span class="muted">—</span>';
  }

  function rowHTML(task, relatedIds) {
    var seconds = actualSeconds(task);
    var minutes = Math.round(seconds / 60);
    var date = task.date.slice(5).replace('-', '/');
    var title = DayLog.format.taskHeading(task);
    var detail = detailTextOf(task);
    var sublineParts = [];
    if (task.number) sublineParts.push('#' + task.number);
    if (detail) sublineParts.push(detail);
    else if (task.note) sublineParts.push(String(task.note));
    var subline = sublineParts.join(' · ');

    return (
      '<tr data-record-id="' +
      e(task.id) +
      '"' + (relatedIds && relatedIds[task.id] ? ' class="is-related"' : '') + '>' +
      '<td class="record-date">' +
      e(date) +
      '</td>' +
      '<td>' +
      '<div class="record-title" title="' +
      e(title) +
      '">' +
      e(title) +
      '</div>' +
      (subline
        ? '<div class="record-sub" title="' + e(subline) + '">' + e(subline) + '</div>'
        : '') +
      '</td>' +
      '<td><div class="record-types">' +
      typeHTML(task) +
      '</div></td>' +
      '<td>' +
      statusPill(task) +
      '</td>' +
      '<td class="is-num record-time">' +
      '<button type="button" class="record-time-button data-num" data-action="task-logs" data-id="' +
      e(task.id) +
      '" aria-label="查看任务日志" title="查看日志">' +
      e(DayLog.format.hourMin(minutes)) +
      '</button></td>' +
      '<td>' +
      '<div class="row-actions">' +
      '<button type="button" class="icon-btn icon-btn--sm" data-action="edit-task" data-id="' +
      e(task.id) +
      '" data-icon="edit" aria-label="编辑任务" title="编辑"></button>' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete-task" data-id="' +
      e(task.id) +
      '" data-icon="trash" aria-label="删除任务" title="删除"></button>' +
      '</div>' +
      '</td>' +
      '</tr>'
    );
  }

  function bodyHTML(tasks, relatedIds, limit) {
    if (!tasks.length) {
      return (
        '<tr><td colspan="6">' +
        '<div class="empty empty--table">' +
        '<div class="empty__mark" aria-hidden="true"></div>' +
        '<p class="empty__text">没有匹配的记录。<br />换个筛选条件，或点「导入文件」选择 CSV / XLSX。</p>' +
        '</div>' +
        '</td></tr>'
      );
    }
    var end = typeof limit === 'number' ? Math.min(tasks.length, limit) : tasks.length;
    var html = '';
    for (var i = 0; i < end; i += 1) {
      html += rowHTML(tasks[i], relatedIds);
    }
    return html;
  }

  function cancelChunks() {
    renderToken += 1;
    if (renderFrame) {
      window.cancelAnimationFrame(renderFrame);
      renderFrame = 0;
    }
  }

  function appendRemaining(root, tasks, relatedIds, startIndex, token) {
    if (token !== renderToken) return;
    var body = root.querySelector('[data-records-body]');
    if (!body) return;
    var end = Math.min(tasks.length, startIndex + ROW_CHUNK);
    var html = '';
    for (var i = startIndex; i < end; i += 1) {
      html += rowHTML(tasks[i], relatedIds);
    }
    if (html) {
      var before = body.children.length;
      body.insertAdjacentHTML('beforeend', html);
      for (var j = before; j < body.children.length; j += 1) {
        DayLog.icons.render(body.children[j]);
      }
    }
    if (end < tasks.length) {
      renderFrame = window.requestAnimationFrame(function () {
        appendRemaining(root, tasks, relatedIds, end, token);
      });
    } else {
      renderFrame = 0;
    }
  }

  function render() {
    var filters = this._filters || (this._filters = defaultFilters());
    var open = this._filterOpen || (this._filterOpen = {});
    resetDetailMap();
    cancelChunks();
    var result = results(filters);
    var tasks = result.tasks;
    var all = DayLog.store.getTasks();
    var done = all.filter(function (task) {
      return task.status === 'done';
    }).length;
    this._chunkState = {
      token: renderToken,
      tasks: tasks,
      relatedIds: result.relatedIds
    };

    return (
      '<section class="view view--records" aria-labelledby="records-title">' +
      '<header class="view__head">' +
      '<div>' +
      '<p class="view__eyebrow">全部记录</p>' +
      '<h1 class="view__title" id="records-title">明细</h1>' +
      '<p class="view__sub" data-records-summary>' +
      tasks.length +
      ' / ' +
      all.length +
      ' 条 · 已完成 ' +
      done +
      ' 条</p>' +
      '</div>' +
      '</header>' +
      '<div class="view__body">' +
      '<section class="filters card" aria-label="筛选">' +
      '<label class="search-field">' +
      '<span data-icon="search" aria-hidden="true"></span>' +
      '<span class="sr-only">搜索任务</span>' +
      '<input type="search" data-filter="q" placeholder="搜索任务、图号、代码、备注或标签明细内容" value="' +
      e(filters.q) +
      '" autocomplete="off" />' +
      '</label>' +
      DayLog.multiFilter.render({
        name: 'rec-status',
        allLabel: '全部状态',
        options: statusFilterOptions(),
        selected: filters.status,
        open: !!open.status
      }) +
      DayLog.multiFilter.render({
        name: 'rec-category',
        allLabel: '全部类别',
        options: categoryFilterOptions(),
        selected: filters.category,
        open: !!open.category
      }) +
      DayLog.multiFilter.render({
        name: 'rec-month',
        allLabel: '全部月份',
        options: monthFilterOptions(),
        selected: filters.month,
        open: !!open.month
      }) +
      '</section>' +
      '<section class="table-card card" aria-label="任务明细">' +
      '<div class="table-wrap">' +
      '<table class="table record-table">' +
      '<thead><tr>' +
      '<th>日期</th><th>任务</th><th>类型</th><th>状态</th><th class="is-num">用时</th><th></th>' +
      '</tr></thead>' +
      '<tbody data-records-body>' +
      bodyHTML(tasks, result.relatedIds, ROW_CHUNK) +
      '</tbody>' +
      '</table>' +
      '</div>' +
      '</section>' +
      '</div>' +
      '</section>'
    );
  }

  function apply(root) {
    var view = this;
    cancelChunks();
    var result = results(view._filters);
    var tasks = result.tasks;
    var body = root.querySelector('[data-records-body]');
    if (body) {
      body.innerHTML = bodyHTML(tasks, result.relatedIds, ROW_CHUNK);
      DayLog.icons.render(body);
    }
    view._chunkState = {
      token: renderToken,
      tasks: tasks,
      relatedIds: result.relatedIds
    };
    if (tasks.length > ROW_CHUNK) {
      appendRemaining(root, tasks, result.relatedIds, ROW_CHUNK, renderToken);
    }

    var summary = root.querySelector('[data-records-summary]');
    if (summary) {
      var all = DayLog.store.getTasks();
      var done = all.filter(function (task) {
        return task.status === 'done';
      }).length;
      summary.textContent =
        tasks.length + ' / ' + all.length + ' 条 · 已完成 ' + done + ' 条';
    }
  }

  function mount(root) {
    var view = this;
    if (!view._filters) view._filters = defaultFilters();
    if (!view._filterOpen) view._filterOpen = {};
    var searchTimer = 0;

    if (view._chunkState && view._chunkState.tasks.length > ROW_CHUNK) {
      appendRemaining(
        root,
        view._chunkState.tasks,
        view._chunkState.relatedIds,
        ROW_CHUNK,
        view._chunkState.token
      );
    }

    var FILTER_KEYS = {
      'rec-status': 'status',
      'rec-category': 'category',
      'rec-month': 'month'
    };

    root.addEventListener('input', function (event) {
      if (event.target.matches('[data-filter="q"]')) {
        view._filters.q = event.target.value;
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(function () {
          apply.call(view, root);
        }, 110);
      }
    });

    root.addEventListener('change', function (event) {
      var box = event.target.closest('[data-multi-filter] input[type="checkbox"]');
      if (!box) return;
      var details = box.closest('[data-multi-filter]');
      if (!details) return;
      var key = FILTER_KEYS[details.getAttribute('data-multi-filter')];
      if (!key) return;
      var values = DayLog.multiFilter.normalize(view._filters[key]);
      var index = values.indexOf(box.value);
      if (box.checked && index === -1) values.push(box.value);
      if (!box.checked && index > -1) values.splice(index, 1);
      view._filters[key] = values;
      view._filterOpen[key] = !!details.open;
      DayLog.router.refresh();
    });

    root.addEventListener(
      'toggle',
      function (event) {
        var details = event.target.closest
          ? event.target.closest('[data-multi-filter]')
          : null;
        if (!details) return;
        var key = FILTER_KEYS[details.getAttribute('data-multi-filter')];
        if (key) view._filterOpen[key] = details.open;
      },
      true
    );

    root.addEventListener('click', function (event) {
      var multiClear = event.target.closest('[data-multi-filter] [data-multi-clear]');
      if (multiClear) {
        event.preventDefault();
        var multi = multiClear.closest('[data-multi-filter]');
        var multiKey = FILTER_KEYS[multi.getAttribute('data-multi-filter')];
        if (multiKey) {
          view._filters[multiKey] = [];
          view._filterOpen[multiKey] = true;
          DayLog.router.refresh();
        }
        return;
      }

      var action = event.target.closest('[data-action]');
      if (!action) return;
      var id = action.getAttribute('data-id');
      var task = id ? DayLog.store.getTask(id) : null;
      if (!task) return;

      if (action.getAttribute('data-action') === 'task-logs') {
        Array.prototype.forEach.call(root.querySelectorAll('.is-log-selected'), function (row) {
          row.classList.remove('is-log-selected');
        });
        var recordRow = action.closest('tr');
        if (recordRow) recordRow.classList.add('is-log-selected');
        DayLog.logViewer.open(task);
      } else if (action.getAttribute('data-action') === 'edit-task') {
        DayLog.taskForm.openEdit(task);
      } else if (action.getAttribute('data-action') === 'delete-task') {
        DayLog.modal.confirm({
          message: '删除「' + task.title + '」？任务和它在工作日志中的记录都会从本机移除。',
          confirmLabel: '删除',
          onConfirm: function () {
            DayLog.store.deleteTask(id);
            DayLog.toast.show('已删除');
          }
        });
      }
    });
  }

  function destroy() {
    cancelChunks();
    resetDetailMap();
  }

  views.records = {
    title: '明细',
    render: render,
    mount: mount,
    destroy: destroy,
    _filters: defaultFilters()
  };
})(window.DayLog = window.DayLog || {});
