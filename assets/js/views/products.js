/* ==========================================================================
   views/products.js
   产品表：图号、代码、名称、型号、分类、相关任务、产品日志。
   左侧产品列表，右侧资料与任务；资料不全的产品显示右上红点。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var views = (DayLog.views = DayLog.views || {});

  function actualSeconds(task) {
    return DayLog.schema.actualSeconds(task);
  }

  function lower(value) {
    return String(value || '').replace(/^\s+|\s+$/g, '').toLowerCase();
  }

  function productLabel(product) {
    return product.drawing || product.code || product.name || '未命名产品';
  }

  function splitCategories(value) {
    return String(value == null ? '' : value)
      .split(/[,，、;；]/)
      .map(function (item) {
        return item.replace(/^\s+|\s+$/g, '');
      })
      .filter(Boolean);
  }

  function matchesTask(product, task) {
    var drawing = lower(product.drawing);
    var code = lower(product.code);
    if (!drawing && !code) return false;
    return (
      (!!drawing && lower(task.drawing) === drawing) ||
      (!!code && lower(task.code) === code)
    );
  }

  function buildProducts() {
    var tasks = DayLog.store.getTasks();
    var byDrawing = Object.create(null);
    var byCode = Object.create(null);
    tasks.forEach(function (task) {
      var drawing = lower(task.drawing);
      var code = lower(task.code);
      if (drawing) {
        if (!byDrawing[drawing]) byDrawing[drawing] = [];
        byDrawing[drawing].push(task);
      }
      if (code) {
        if (!byCode[code]) byCode[code] = [];
        byCode[code].push(task);
      }
    });

    function tasksFor(product) {
      var result = [];
      var seen = Object.create(null);
      [byDrawing[lower(product.drawing)] || [], byCode[lower(product.code)] || []].forEach(
        function (list) {
          list.forEach(function (task) {
            if (seen[task.id]) return;
            seen[task.id] = true;
            result.push(task);
          });
        }
      );
      return result;
    }

    return DayLog.store
      .getProducts()
      .map(function (product) {
        var related = tasksFor(product);
        var codes = Object.create(null);
        var categories = Object.create(null);
        var seconds = 0;
        var done = 0;
        var lastDate = '';
        var lastUpdated = product.updatedAt || '';

        if (product.code) codes[product.code] = true;
        splitCategories(product.category).forEach(function (name) {
          categories[name] = true;
        });

        related.forEach(function (task) {
          if (task.code) codes[task.code] = true;
          if (task.status !== 'canceled') {
            seconds += actualSeconds(task);
            if (task.status === 'done') done += 1;
          }
          if (task.date > lastDate) lastDate = task.date;
          if (task.updatedAt > lastUpdated) lastUpdated = task.updatedAt;
        });

        var codeList = Object.keys(codes);
        var categoryList = Object.keys(categories);
        var label = productLabel(product);
        return {
          id: product.id,
          product: product,
          label: label,
          tasks: related,
          codeList: codeList,
          categoryList: categoryList,
          seconds: seconds,
          hours: DayLog.format.hours(Math.round(seconds / 60)).toFixed(1),
          done: done,
          lastDate: lastDate,
          lastUpdated: lastUpdated,
          missing: DayLog.schema.productMissingFields(product),
          search: [
            label,
            product.drawing,
            product.code,
            product.name,
            product.model,
            product.category
          ]
            .concat(codeList)
            .concat(categoryList)
            .join(' ')
            .toLowerCase()
        };
      })
      .sort(function (a, b) {
        if (a.lastDate !== b.lastDate) return String(b.lastDate).localeCompare(String(a.lastDate));
        if (a.tasks.length !== b.tasks.length) return b.tasks.length - a.tasks.length;
        return a.label.localeCompare(b.label);
      });
  }

  function productItemHTML(item, selected) {
    var product = item.product;
    var meta = [product.name, product.model].filter(Boolean).join(' · ');
    return (
      '<button type="button" class="product-item' +
      (item.id === selected ? ' is-active' : '') +
      '" data-product-key="' +
      e(item.id) +
      '" data-search="' +
      e(item.search) +
      '" aria-pressed="' +
      (item.id === selected ? 'true' : 'false') +
      '">' +
      '<span class="product-item__main">' +
      '<span class="product-item__name">' +
      e(item.label) +
      '</span>' +
      '<span class="product-item__meta">' +
      item.tasks.length +
      ' 条 · ' +
      item.hours +
      ' 小时' +
      (meta ? ' · ' + e(meta) : '') +
      '</span></span>' +
      (item.missing.length
        ? '<span class="product-item__dot" title="资料不全：' +
          e(item.missing.join('、')) +
          '"></span>'
        : '') +
      '</button>'
    );
  }

  function taskRowHTML(task) {
    var meta = DayLog.schema.statusMeta(task.status);
    var seconds = actualSeconds(task);
    var mainTag = task.tagName || task.category;
    var tags = '';
    if (mainTag && mainTag !== '未分类') {
      tags += '<span class="tag">' + e(mainTag) + '</span>';
    }
    var subline = task.note || '';

    return (
      '<article class="product-task" data-task-id="' +
      e(task.id) +
      '">' +
      '<span class="status-dot status-dot--' +
      task.status +
      '" title="' +
      e(meta.label) +
      '"></span>' +
      '<div class="product-task__main">' +
      '<div class="product-task__title">' +
      e(DayLog.format.taskLabel(task)) +
      '</div>' +
      '<div class="product-task__tags">' +
      tags +
      '<span class="product-task__state">' +
      e(meta.label) +
      '</span>' +
      '</div>' +
      (subline ? '<div class="product-task__meta">' + e(subline) + '</div>' : '') +
      '</div>' +
      '<button type="button" class="product-task__time data-num" data-action="task-logs" data-id="' +
      e(task.id) +
      '" aria-label="查看任务日志" title="查看日志">' +
      DayLog.format.clock(seconds) +
      '</button>' +
      '</article>'
    );
  }

  function fieldHTML(label, value) {
    return (
      '<div class="product-field">' +
      '<span>' +
      label +
      '</span>' +
      '<strong' +
      (value ? '' : ' class="is-empty"') +
      '>' +
      e(value || '未填写') +
      '</strong>' +
      '</div>'
    );
  }

  function logsHTML(product) {
    var logs = (product.logs || []).slice().reverse();
    return (
      '<section class="product-logs" aria-label="产品日志">' +
      '<div class="product-logs__head">' +
      '<span>产品日志</span>' +
      '<span class="product-logs__count">' +
      logs.length +
      ' 条</span>' +
      '</div>' +
      (logs.length
        ? '<ol class="product-logs__list">' +
          logs
            .map(function (log) {
              return (
                '<li class="product-log">' +
                '<time>' +
                e(DayLog.format.timeLabel(log.at)) +
                '</time>' +
                '<span>' +
                e(log.text) +
                '</span>' +
                '</li>'
              );
            })
            .join('') +
          '</ol>'
        : '<p class="product-logs__empty">还没有产品日志。</p>') +
      '</section>'
    );
  }

  function detailHTML(item) {
    if (!item) return '';
    var product = item.product;

    var byDate = Object.create(null);
    item.tasks.forEach(function (task) {
      if (!byDate[task.date]) byDate[task.date] = [];
      byDate[task.date].push(task);
    });
    var dates = Object.keys(byDate).sort().reverse();

    var groups = dates
      .map(function (date) {
        var tasks = byDate[date].sort(function (a, b) {
          return String(a.createdAt).localeCompare(String(b.createdAt));
        });
        var seconds = tasks.reduce(function (sum, task) {
          return sum + actualSeconds(task);
        }, 0);

        return (
          '<section class="product-day">' +
          '<header class="product-day__head">' +
          '<h3 class="product-day__date">' +
          e(DayLog.format.dateLabel(date)) +
          '</h3>' +
          '<span class="product-day__sum">' +
          tasks.length +
          ' 条 · ' +
          e(DayLog.format.duration(Math.round(seconds / 60))) +
          '</span>' +
          '</header>' +
          tasks.map(taskRowHTML).join('') +
          '</section>'
        );
      })
      .join('');

    return (
      '<section class="product-detail card" aria-labelledby="product-title">' +
      '<header class="product-detail__head">' +
      '<div class="product-detail__top">' +
      '<div>' +
      '<p class="product-detail__eyebrow">产品资料</p>' +
      '<h2 class="product-detail__title" id="product-title">' +
      e(item.label) +
      '</h2>' +
      '<p class="product-detail__codes">' +
      (product.name || product.model
        ? e([product.name, product.model].filter(Boolean).join(' · '))
        : '名称 / 型号未填写') +
      '</p>' +
      '</div>' +
      '<div class="product-detail__tools">' +
      (item.missing.length
        ? '<span class="product-dot" title="资料不全：' +
          e(item.missing.join('、')) +
          '"></span>'
        : '') +
      '<button type="button" class="button button--quiet button--small" data-edit-product data-id="' +
      e(item.id) +
      '" data-icon="edit">编辑资料</button>' +
      '</div>' +
      '</div>' +
      '<div class="product-fields">' +
      fieldHTML('图号', product.drawing) +
      fieldHTML('代码', product.code) +
      fieldHTML('名称', product.name) +
      fieldHTML('型号', product.model) +
      fieldHTML('产品种类', item.categoryList.join(' / ')) +
      '</div>' +
      '<div class="product-detail__stats">' +
      '<span><strong class="data-num">' +
      item.tasks.length +
      '</strong> 相关任务</span>' +
      '<span><strong class="data-num">' +
      item.hours +
      '</strong> 小时</span>' +
      '<span><strong class="data-num">' +
      item.done +
      '</strong> 已完成</span>' +
      '<span class="product-detail__last">' +
      (item.lastDate ? '最近 ' + e(DayLog.format.dateLabel(item.lastDate)) : '暂无任务') +
      '</span>' +
      '</div>' +
      '</header>' +
      '<div class="product-section-head">' +
      '<h3>相关任务</h3>' +
      '<span>' +
      item.tasks.length +
      ' 条</span>' +
      '</div>' +
      '<div class="product-timeline">' +
      (groups || '<div class="empty empty--day"><p class="empty__text">这个产品还没有相关任务。</p></div>') +
      '</div>' +
      logsHTML(product) +
      '</section>'
    );
  }

  function render(params) {
    var products = buildProducts();
    var totalTasks = products.reduce(function (sum, product) {
      return sum + product.tasks.length;
    }, 0);

    if (!products.length) {
      return (
        '<section class="view view--products" aria-labelledby="products-title">' +
        '<header class="view__head">' +
        '<div>' +
        '<p class="view__eyebrow">产品资料与相关任务</p>' +
        '<h1 class="view__title" id="products-title">产品</h1>' +
        '<p class="view__sub">还没有产品记录。</p>' +
        '</div>' +
        '</header>' +
        '<div class="empty empty--products">' +
        '<div class="empty__mark" aria-hidden="true"></div>' +
        '<p class="empty__text">创建任务并填写图号或代码后，这里会自动建立产品记录。</p>' +
        '<button type="button" class="button" data-add-task data-icon="plus">创建任务</button>' +
        '</div>' +
        '</section>'
      );
    }

    var selectedKey = params && params.product ? params.product : this._selected;
    if (!products.some(function (item) { return item.id === selectedKey; })) {
      selectedKey = products[0].id;
    }
    this._selected = selectedKey;
    var selected = products.filter(function (item) { return item.id === selectedKey; })[0];
    var query = (this._query || '').replace(/^\s+|\s+$/g, '').toLowerCase();
    var visible = products.filter(function (item) {
      return !query || item.search.indexOf(query) > -1;
    });

    return (
      '<section class="view view--products" aria-labelledby="products-title">' +
      '<header class="view__head">' +
      '<div>' +
      '<p class="view__eyebrow">产品资料与相关任务</p>' +
      '<h1 class="view__title" id="products-title">产品</h1>' +
      '<p class="view__sub">' +
      products.length +
      ' 个产品 · ' +
      totalTasks +
      ' 条任务 · 选择左侧产品查看资料、日志与全部任务</p>' +
      '</div>' +
      '</header>' +
      '<div class="view__body view__body--fixed">' +
      '<div class="products-grid">' +
      '<aside class="product-list card" aria-label="产品列表">' +
      '<header class="product-list__head">' +
      '<h2 class="product-list__title">产品</h2>' +
      '<span class="product-list__count" data-product-count>' +
      visible.length +
      '</span>' +
      '</header>' +
      '<label class="search-field">' +
      '<span data-icon="search" aria-hidden="true"></span>' +
      '<span class="sr-only">搜索产品</span>' +
      '<input type="search" data-product-search placeholder="搜索图号、代码、名称、型号" value="' +
      e(this._query || '') +
      '" autocomplete="off" />' +
      '</label>' +
      '<div class="product-items">' +
      visible
        .map(function (product) {
          return productItemHTML(product, selectedKey);
        })
        .join('') +
      '</div>' +
      '<p class="product-list__empty" data-product-empty' +
      (visible.length ? ' hidden' : '') +
      '>没有匹配的产品</p>' +
      '</aside>' +
      detailHTML(selected) +
      '</div>' +
      '</div>' +
      '</section>'
    );
  }

  function filter(root) {
    var view = this;
    var query = (view._query || '').replace(/^\s+|\s+$/g, '').toLowerCase();
    var items = root.querySelectorAll('[data-product-key]');
    var count = 0;
    Array.prototype.forEach.call(items, function (item) {
      var match = !query || item.getAttribute('data-search').indexOf(query) > -1;
      item.classList.toggle('is-hidden', !match);
      if (match) count += 1;
    });
    var label = root.querySelector('[data-product-count]');
    if (label) label.textContent = count;
    var empty = root.querySelector('[data-product-empty]');
    if (empty) empty.hidden = count > 0;
  }

  function mount(root) {
    var view = this;

    root.addEventListener('click', function (event) {
      var logButton = event.target.closest('[data-action="task-logs"]');
      if (logButton) {
        var logTask = DayLog.store.getTask(logButton.getAttribute('data-id'));
        if (logTask) {
          Array.prototype.forEach.call(root.querySelectorAll('.is-log-selected'), function (row) {
            row.classList.remove('is-log-selected');
          });
          var productTask = logButton.closest('.product-task');
          if (productTask) productTask.classList.add('is-log-selected');
          DayLog.logViewer.open(logTask);
        }
        return;
      }

      var edit = event.target.closest('[data-edit-product]');
      if (edit) {
        var product = DayLog.store.getProduct(edit.getAttribute('data-id'));
        if (product) {
          DayLog.productForm.open({
            product: product,
            onSaved: function (saved) {
              view._selected = saved.id;
            }
          });
        }
        return;
      }

      var item = event.target.closest('[data-product-key]');
      if (!item) return;
      var key = item.getAttribute('data-product-key');
      view._selected = key;
      view._scrollToDetail = true;
      DayLog.syncLine.pulse();
      DayLog.router.go('products', { product: key });
    });

    root.addEventListener('input', function (event) {
      if (!event.target.matches('[data-product-search]')) return;
      view._query = event.target.value;
      filter.call(view, root);
    });

    filter.call(view, root);

    if (view._scrollToDetail) {
      view._scrollToDetail = false;
      if (window.matchMedia && window.matchMedia('(max-width: 980px)').matches) {
        var detail = root.querySelector('.product-detail');
        if (detail) {
          window.setTimeout(function () {
            detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 60);
        }
      }
    }
  }

  views.products = {
    title: '产品',
    render: render,
    mount: mount,
    _selected: null,
    _query: '',
    _scrollToDetail: false
  };
})(window.DayLog = window.DayLog || {});
