/* ==========================================================================
   ui/task-batch.js
   批量创建任务：每行独立标签、图号/代码、关联任务号或临时组号。
   全部进入待开始，不启动计时，也不会触发插队。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var MAX_ROWS = 40;
  var DEFAULT_ROWS = 3;

  function tagOptions(tags, selectedId) {
    return (
      '<option value="">选择标签</option>' +
      tags
        .map(function (tag) {
          return (
            '<option value="' +
            e(tag.id) +
            '"' +
            (tag.id === selectedId ? ' selected' : '') +
            '>' +
            e(tag.name) +
            '</option>'
          );
        })
        .join('')
    );
  }

  function rowHTML(tags, index) {
    return (
      '<div class="task-batch__row" data-batch-row>' +
      '<span class="task-batch__num data-num">' +
      DayLog.format.pad2(index + 1) +
      '</span>' +
      '<label class="field"><span>任务标签</span>' +
      '<select class="input" data-batch-tag aria-label="任务标签">' +
      tagOptions(tags, '') +
      '</select></label>' +
      '<label class="field"><span>图号 / 代码</span>' +
      '<input class="input" type="text" maxlength="40" data-batch-key ' +
      'placeholder="填其中一项" autocomplete="off" /></label>' +
      '<label class="field"><span>关联任务号 / 临时组号</span>' +
      '<input class="input" type="text" maxlength="200" data-batch-rel ' +
      'placeholder="可留空；同一批填相同数字即组队" autocomplete="off" /></label>' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger task-batch__remove" ' +
      'data-batch-remove data-icon="trash" aria-label="删除这一行" title="删除这一行"></button>' +
      '</div>'
    );
  }

  function renumber(panel) {
    Array.prototype.forEach.call(panel.querySelectorAll('[data-batch-row]'), function (row, index) {
      var num = row.querySelector('.task-batch__num');
      if (num) num.textContent = DayLog.format.pad2(index + 1);
    });
  }

  function open() {
    var tags = DayLog.store.getTags();
    var createdAt = DayLog.schema.nowISO();
    var today = DayLog.format.dateKey(new Date());
    var html =
      '<form class="task-batch" novalidate>' +
      '<p class="task-batch__hint">每行单独选择标签并填写图号或代码；全部任务进入「待开始」，不会开始计时，也不会触发插队。</p>' +
      '<div class="task-batch__head">' +
      '<span>任务清单</span>' +
      '<span>关联任务号找不到时，同一批填相同数字可作为临时组号</span>' +
      '</div>' +
      '<div class="task-batch__rows" data-batch-rows>' +
      Array.apply(null, Array(DEFAULT_ROWS))
        .map(function (_, index) {
          return rowHTML(tags, index);
        })
        .join('') +
      '</div>' +
      '<div class="task-batch__footer">' +
      '<div class="task-batch__footer-left">' +
      '<label class="task-batch__count"><span>批量数</span>' +
      '<input class="input" type="number" min="1" max="' +
      MAX_ROWS +
      '" step="1" value="' +
      DEFAULT_ROWS +
      '" data-batch-count aria-label="批量任务数" /></label>' +
      '<button type="button" class="button button--quiet button--small" data-batch-add ' +
      'data-icon="plus">添加一行</button>' +
      '</div>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '<button type="submit" class="button">批量创建</button>' +
      '</div>' +
      '</div>' +
      '</form>';

    DayLog.modal.open({
      label: '批量创建任务',
      className: 'panel--task-batch',
      html: html,
      onMount: function (panel, close) {
        var form = panel.querySelector('form');
        var rowsRoot = panel.querySelector('[data-batch-rows]');
        var countInput = panel.querySelector('[data-batch-count]');
        var wizardActive = false;
        var navigating = false;
        DayLog.icons.render(panel);

        function rowCount() {
          return rowsRoot.querySelectorAll('[data-batch-row]').length;
        }

        function setCount(value, removeExtra) {
          var count = Math.max(1, Math.min(MAX_ROWS, Math.round(Number(value) || 1)));
          var current = rowCount();
          while (current < count) {
            rowsRoot.insertAdjacentHTML('beforeend', rowHTML(tags, current));
            current += 1;
          }
          if (removeExtra !== false) {
            while (current > count) {
              var last = rowsRoot.querySelector('[data-batch-row]:last-child');
              if (!last) break;
              last.parentNode.removeChild(last);
              current -= 1;
            }
          }
          countInput.value = String(count);
          DayLog.icons.render(rowsRoot);
          renumber(panel);
          return count;
        }

        countInput.addEventListener('change', function () {
          setCount(countInput.value);
        });
        panel.querySelector('[data-batch-add]').addEventListener('click', function () {
          if (rowCount() >= MAX_ROWS) {
            DayLog.toast.show('一次最多 ' + MAX_ROWS + ' 条', 'bad');
            return;
          }
          setCount(rowCount() + 1);
          var rows = rowsRoot.querySelectorAll('[data-batch-row]');
          var last = rows[rows.length - 1];
          var input = last ? last.querySelector('[data-batch-key]') : null;
          if (input) input.focus();
        });

        rowsRoot.addEventListener('click', function (event) {
          var remove = event.target.closest('[data-batch-remove]');
          if (!remove) return;
          var row = remove.closest('[data-batch-row]');
          if (!row) return;
          if (rowCount() <= 1) {
            Array.prototype.forEach.call(row.querySelectorAll('input, select'), function (input) {
              if (input.tagName === 'SELECT') input.selectedIndex = 0;
              else input.value = '';
            });
            return;
          }
          row.parentNode.removeChild(row);
          countInput.value = String(rowCount());
          renumber(panel);
        });

        function relationsOf(row) {
          return DayLog.schema.normalizeRelatedNumbers(
            row.querySelector('[data-batch-rel]').value
          );
        }

        function collectRows() {
          var rows = Array.prototype.slice.call(rowsRoot.querySelectorAll('[data-batch-row]'));
          var items = [];
          var invalid = null;
          rows.forEach(function (row, index) {
            var tagId = row.querySelector('[data-batch-tag]').value;
            var key = row.querySelector('[data-batch-key]').value.replace(/^\s+|\s+$/g, '');
            if (!tagId && !invalid) {
              invalid = { row: row, field: 'tag', text: '第 ' + (index + 1) + ' 行请选择任务标签' };
            } else if (!key && !invalid) {
              invalid = { row: row, field: 'key', text: '第 ' + (index + 1) + ' 行请填写图号或代码' };
            }
            if (!tagId || !key) return;
            var tag = DayLog.store.getTag(tagId);
            if (!tag) {
              if (!invalid) {
                invalid = { row: row, field: 'tag', text: '第 ' + (index + 1) + ' 行的标签不存在' };
              }
              return;
            }
            items.push({
              tag: tag,
              key: key,
              relations: relationsOf(row),
              product: DayLog.store.findProduct(key)
            });
          });
          if (invalid) {
            DayLog.toast.show(invalid.text, 'bad');
            var field = invalid.row.querySelector(
              invalid.field === 'tag' ? '[data-batch-tag]' : '[data-batch-key]'
            );
            if (field) field.focus();
            return null;
          }
          return items;
        }

        function resolveTemporaryRelationKeys(items) {
          var existing = Object.create(null);
          items.forEach(function (item) {
            item.relations.forEach(function (number) {
              if (DayLog.store.findTaskByNumber(String(number))) existing[String(number)] = true;
            });
          });
          items.forEach(function (item) {
            item.relationExisting = [];
            item.relationTemp = [];
            item.relations.forEach(function (number) {
              var key = String(number);
              if (existing[key]) item.relationExisting.push(key);
              else item.relationTemp.push(key);
            });
          });
        }

        function applyRelations(created, items) {
          var tempGroups = Object.create(null);
          items.forEach(function (item, index) {
            item.relations = [];
            item.relationExisting.forEach(function (number) {
              item.relations.push(number);
            });
            item.relationTemp.forEach(function (key) {
              if (!tempGroups[key]) tempGroups[key] = [];
              tempGroups[key].push(index);
            });
          });
          Object.keys(tempGroups).forEach(function (key) {
            var members = tempGroups[key];
            if (members.length < 2) return;
            members.forEach(function (index) {
              members.forEach(function (other) {
                if (index === other) return;
                var number = created[other].number;
                if (number && created[index].relations.indexOf(number) === -1) {
                  created[index].relations.push(number);
                }
              });
            });
          });
          created.forEach(function (task) {
            if (task.relations.length) {
              DayLog.store.setTaskRelations(task.id, task.relations);
            }
          });
        }

        function createCollected(items, collected) {
          collected.forEach(function (entry, index) {
            items[index].relations = (entry.payload.relatedNumbers || []).slice();
          });
          resolveTemporaryRelationKeys(items);

          var created = [];
          collected.forEach(function (entry, index) {
            var task = DayLog.store.addTask(entry.payload);
            if (entry.creationItems && entry.creationItems.length) {
              var first = entry.creationItems[0];
              DayLog.store.addTaskLog(task.id, {
                items: entry.creationItems,
                fields: first.fields || {},
                fieldDefs: first.fieldDefs || [],
                text: '创建日志'
              });
            }
            DayLog.store.ensureProductForTask(task, true);
            created.push({
              id: task.id,
              number: task.number,
              relations: [],
              item: items[index]
            });
          });
          applyRelations(created, items);
          close();
          DayLog.toast.show('已批量创建 ' + created.length + ' 个任务，均为待开始');
        }

        function collectTasks(items, index, collected) {
          if (index >= items.length) {
            createCollected(items, collected);
            return;
          }
          var item = items[index];
          var product = item.product || {};
          DayLog.taskForm.open(null, {
            tag: item.tag,
            createdAt: createdAt,
            date: today,
            stack: true,
            collectOnly: true,
            allowUnknownRelations: true,
            batch: { index: index, total: items.length },
            prefill: {
              drawing: product.drawing || '',
              code: product.code || '',
              relatedNumbers: item.relations || [],
              note: ''
            },
            onCollected: function (result) {
              collected.push({
                payload: result.payload,
                creationItems: result.creationItems
              });
              collectTasks(items, index + 1, collected);
            }
          });
        }

        function openProductPage(items, missing, index) {
          if (index < 0) index = 0;
          if (index >= missing.length) {
            var unresolved = null;
            missing.forEach(function (page) {
              if (!page.product && !unresolved) unresolved = page;
            });
            if (unresolved) {
              openProductPage(items, missing, missing.indexOf(unresolved));
              return;
            }
            collectTasks(items, 0, []);
            return;
          }

          var page = missing[index];
          var total = missing.length;
          wizardActive = true;
          navigating = false;
          DayLog.productForm.open({
            product: page.product || null,
            initialValues: page.draft,
            stack: true,
            page: { index: index, total: total },
            onNavigate: function (delta, values, productClose) {
              page.draft = values;
              navigating = true;
              productClose();
              openProductPage(items, missing, Math.max(0, Math.min(total - 1, index + delta)));
            },
            onClose: function (info) {
              if (info && info.saved) return;
              if (navigating) {
                navigating = false;
                return;
              }
              wizardActive = false;
            },
            onSaved: function (saved) {
              page.product = saved;
              page.item.product = saved;
              page.draft = {
                drawing: saved.drawing || '',
                code: saved.code || '',
                name: saved.name || '',
                model: saved.model || '',
                category: saved.category || ''
              };
              if (index + 1 < total) {
                openProductPage(items, missing, index + 1);
                return;
              }
              var unresolved = null;
              missing.forEach(function (pageItem) {
                if (!pageItem.product && !unresolved) unresolved = pageItem;
              });
              if (unresolved) openProductPage(items, missing, missing.indexOf(unresolved));
              else collectTasks(items, 0, []);
            }
          });
        }

        form.addEventListener('submit', function (event) {
          event.preventDefault();
          if (wizardActive) return;
          var requested = Math.round(Number(countInput.value));
          if (!requested || requested < 1 || requested > MAX_ROWS) {
            DayLog.toast.show('批量数需在 1 到 ' + MAX_ROWS + ' 之间', 'bad');
            countInput.focus();
            return;
          }
          var count = setCount(requested);
          if (count !== rowCount()) return;
          var items = collectRows();
          if (!items) return;

          var missing = [];
          items.forEach(function (item) {
            if (item.product) return;
            var asCode = /^\d+$/.test(item.key);
            missing.push({
              item: item,
              product: null,
              draft: {
                drawing: asCode ? '' : item.key,
                code: asCode ? item.key : '',
                name: '',
                model: '',
                category: ''
              }
            });
          });

          if (!missing.length) {
            collectTasks(items, 0, []);
            return;
          }
          openProductPage(items, missing, 0);
        });
      }
    });
  }

  DayLog.taskBatch = { open: open };
})(window.DayLog = window.DayLog || {});
