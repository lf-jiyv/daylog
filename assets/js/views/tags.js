/* ==========================================================================
   views/tags.js
   管理不同任务类型的创建格式：标签名称 + 必填/选填字段。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var views = (DayLog.views = DayLog.views || {});

  function stepChips(tag) {
    var logs = tag.stepLogs || [];
    if (!logs.length) return '<span class="muted">没有日志项</span>';
    var byStep = Object.create(null);
    logs.forEach(function (item) {
      if (!byStep[item.step]) byStep[item.step] = [];
      byStep[item.step].push(item);
    });
    return Object.keys(byStep)
      .map(function (step) {
        var items = byStep[step];
        var fieldCount = items.reduce(function (sum, item) {
          return sum + item.fields.length;
        }, 0);
        return (
          '<span class="tag-step-chip">' +
          e(step) +
          '<i>' +
          items.length +
          ' 个日志项 · ' +
          fieldCount +
          ' 个字段</i></span>'
        );
      })
      .join('');
  }

  function cardHTML(tag) {
    var used = DayLog.store.countTasksByTag(tag.id);
    return (
      '<article class="tag-card card" draggable="true" data-tag-id="' +
      e(tag.id) +
      '">' +
      '<header class="tag-card__head">' +
      '<div>' +
      '<h2 class="tag-card__name">' +
      e(tag.name) +
      '</h2>' +
      '<p class="tag-card__meta">' +
      (tag.stepLogs || []).length +
      ' 个日志项 · ' +
      (used ? used + ' 条任务' : '尚未使用') +
      '</p>' +
      '<p class="tag-card__workflow">' +
      e((tag.workflow || []).join(' → ') || '未配置工作流') +
      '</p>' +
      '</div>' +
      '<div class="tag-card__actions">' +
      '<span class="tag-card__drag" data-drag-tag data-icon="grip" title="拖动排序" aria-hidden="true"></span>' +
      '<button type="button" class="icon-btn icon-btn--sm" data-edit-tag="' +
      e(tag.id) +
      '" data-icon="edit" aria-label="编辑标签" title="编辑标签"></button>' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-delete-tag="' +
      e(tag.id) +
      '" data-icon="trash" aria-label="删除标签" title="删除标签"></button>' +
      '</div>' +
      '</header>' +
      '<div class="tag-card__fields">' +
      stepChips(tag) +
      '</div>' +
      '</article>'
    );
  }

  function render() {
    var tags = DayLog.store.getTags();

    return (
      '<section class="view view--tags" aria-labelledby="tags-title">' +
      '<header class="view__head">' +
      '<div>' +
      '<p class="view__eyebrow">日志填写框架</p>' +
      '<h1 class="view__title" id="tags-title">标签</h1>' +
      '<p class="view__sub">' +
      tags.length +
      ' 个标签 · 拖动卡片排序，创建任务时按此顺序展示；标签字段用于写日志。</p>' +
      '</div>' +
      '<div class="view__tools">' +
      '<button type="button" class="button button--quiet button--small" data-seed-tags data-icon="tag">从任务类型生成</button>' +
      '<button type="button" class="icon-btn icon-btn--accent" data-add-tag data-icon="plus" ' +
      'aria-label="新建标签" title="新建标签"></button>' +
      '</div>' +
      '</header>' +
      '<div class="view__body">' +
      (tags.length
        ? '<div class="tag-grid">' + tags.map(cardHTML).join('') + '</div>'
        : '<div class="empty empty--tags">' +
          '<div class="empty__mark" aria-hidden="true"></div>' +
          '<p class="empty__text">还没有标签。<br />可以从现有任务类型生成，也可以新建一个标签，例如「项目跟进」，再设置流程名称、时间、文本备注等日志项。</p>' +
          '<div class="tag-empty-actions">' +
          '<button type="button" class="button" data-add-tag data-icon="plus">新建标签</button>' +
          '<button type="button" class="button button--quiet" data-seed-tags data-icon="tag">从任务类型生成</button>' +
          '</div>' +
          '</div>') +
      '</div>' +
      '</section>'
    );
  }

  function mount(root) {
    var draggedId = null;
    var lastDragY = 0;
    var dragScrollFrame = null;

    function tagScrollArea() {
      return root.querySelector('.view__body');
    }

    function stopDragScroll() {
      if (dragScrollFrame) {
        window.cancelAnimationFrame(dragScrollFrame);
        dragScrollFrame = null;
      }
    }

    function nudgeScroll(y) {
      var area = tagScrollArea();
      if (!area) return;
      var rect = area.getBoundingClientRect();
      var edge = 72;
      var speed = 0;
      if (y < rect.top + edge) {
        speed = -Math.max(4, Math.min(18, (rect.top + edge - y) / 3));
      } else if (y > rect.bottom - edge) {
        speed = Math.max(4, Math.min(18, (y - (rect.bottom - edge)) / 3));
      }
      if (speed) area.scrollTop += speed;
    }

    function dragAutoScroll() {
      if (!draggedId) {
        dragScrollFrame = null;
        return;
      }
      nudgeScroll(lastDragY);
      dragScrollFrame = window.requestAnimationFrame(dragAutoScroll);
    }

    function startDragScroll() {
      if (!dragScrollFrame) dragScrollFrame = window.requestAnimationFrame(dragAutoScroll);
    }

    function clearDropMarks() {
      Array.prototype.forEach.call(root.querySelectorAll('.is-drop-target'), function (node) {
        node.classList.remove('is-drop-target');
      });
    }

    root.addEventListener('dragstart', function (event) {
      var card = event.target.closest('[data-tag-id]');
      if (!card) return;
      draggedId = card.getAttribute('data-tag-id');
      lastDragY = event.clientY;
      document.body.classList.add('is-tag-dragging');
      card.classList.add('is-dragging');
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', draggedId);
      }
      startDragScroll();
    });

    root.addEventListener('dragover', function (event) {
      if (!draggedId) return;
      lastDragY = event.clientY;
      nudgeScroll(lastDragY);
      var card = event.target.closest('[data-tag-id]');
      if (!card) return;
      event.preventDefault();
      if (card.getAttribute('data-tag-id') !== draggedId) {
        card.classList.add('is-drop-target');
      }
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    });

    root.addEventListener(
      'wheel',
      function (event) {
        if (!draggedId) return;
        var area = tagScrollArea();
        if (!area) return;
        event.preventDefault();
        area.scrollTop += event.deltaY;
      },
      { passive: false }
    );

    root.addEventListener('dragleave', function (event) {
      var card = event.target.closest('[data-tag-id]');
      if (!card) return;
      if (event.relatedTarget && card.contains(event.relatedTarget)) return;
      card.classList.remove('is-drop-target');
    });

    root.addEventListener('drop', function (event) {
      if (!draggedId) return;
      var card = event.target.closest('[data-tag-id]');
      if (!card) return;
      event.preventDefault();
      var targetId = card.getAttribute('data-tag-id');
      clearDropMarks();
      if (targetId !== draggedId) {
        DayLog.store.moveTag(draggedId, targetId);
      }
      draggedId = null;
      document.body.classList.remove('is-tag-dragging');
      stopDragScroll();
    });

    root.addEventListener('dragend', function () {
      Array.prototype.forEach.call(root.querySelectorAll('.tag-card'), function (node) {
        node.classList.remove('is-dragging');
      });
      clearDropMarks();
      draggedId = null;
      document.body.classList.remove('is-tag-dragging');
      stopDragScroll();
    });

    root.addEventListener('click', function (event) {
      if (event.target.closest('[data-seed-tags]')) {
        var created = DayLog.store.seedTagsFromCategories(true);
        DayLog.toast.show(
          created ? '已从任务类型生成 ' + created + ' 个标签' : '没有新的任务类型'
        );
        return;
      }

      if (event.target.closest('[data-add-tag]')) {
        DayLog.tagEditor.open(null);
        return;
      }

      var edit = event.target.closest('[data-edit-tag]');
      if (edit) {
        var tag = DayLog.store.getTag(edit.getAttribute('data-edit-tag'));
        if (tag) DayLog.tagEditor.open(tag);
        return;
      }

      var remove = event.target.closest('[data-delete-tag]');
      if (remove) {
        var target = DayLog.store.getTag(remove.getAttribute('data-delete-tag'));
        if (!target) return;
        var used = DayLog.store.countTasksByTag(target.id);
        DayLog.modal.confirm({
          message:
            '删除标签「' +
            target.name +
            '」？' +
            (used
              ? '已有 ' + used + ' 条任务使用它；删除模板不会删除任务，任务会保留当时的字段快照。'
              : '这个标签还没有被任务使用。'),
          confirmLabel: '删除',
          onConfirm: function () {
            DayLog.store.deleteTag(target.id);
            DayLog.toast.show('标签已删除');
          }
        });
      }
    });
  }

  views.tags = {
    title: '标签',
    render: render,
    mount: mount
  };
})(window.DayLog = window.DayLog || {});
