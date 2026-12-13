/* ==========================================================================
   ui/completion-feedback.js
   工作流全部完成时的明显反馈。
   样式是独立组件，可通过 configure({ variant }) 切换：
   halo（默认）/ banner / minimal。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var current = null;
  var timer = null;

  var config = {
    variant: 'halo',
    duration: 3400,
    title: '工作流完成',
    subtitle: '任务已自动结束'
  };

  function configure(next) {
    if (!next) return;
    if (next.variant) config.variant = next.variant;
    if (next.duration != null) config.duration = Math.max(1200, Number(next.duration) || 0);
    if (next.title) config.title = next.title;
    if (next.subtitle) config.subtitle = next.subtitle;
  }

  function close() {
    if (!current) return;
    var layer = current;
    current = null;
    if (timer) window.clearTimeout(timer);
    timer = null;
    layer.classList.remove('is-open');
    layer.classList.add('is-closing');
    window.setTimeout(function () {
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }, 260);
    document.removeEventListener('keydown', onKeydown);
  }

  function onKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }

  function show(task, options) {
    if (!task) return;
    close();
    var opts = options || {};
    var variant = opts.variant || config.variant;
    var workflow = task.workflow || [];
    var seconds = DayLog.schema.actualSeconds(task);

    var layer = document.createElement('div');
    layer.className = 'completion-feedback';
    layer.setAttribute('data-variant', variant);
    layer.setAttribute('role', 'status');
    layer.setAttribute('aria-live', 'polite');
    layer.innerHTML =
      '<div class="completion-feedback__card">' +
      '<div class="completion-feedback__mark" aria-hidden="true">' +
      '<i class="completion-feedback__ring"></i>' +
      '<i class="completion-feedback__ring completion-feedback__ring--2"></i>' +
      '<span data-icon="check"></span>' +
      '</div>' +
      '<p class="completion-feedback__eyebrow">WORKFLOW COMPLETE</p>' +
      '<h2 class="completion-feedback__title">' +
      e(config.title) +
      '</h2>' +
      '<p class="completion-feedback__subtitle">' +
      e(config.subtitle) +
      '</p>' +
      '<p class="completion-feedback__task">' +
      e(task.title) +
      '</p>' +
      '<div class="completion-feedback__stats">' +
      '<span><strong>' +
      e(DayLog.format.clock(seconds)) +
      '</strong>总用时</span>' +
      '<span><strong>' +
      workflow.length +
      '</strong>步工作流</span>' +
      '</div>' +
      '<button type="button" class="button button--quiet button--small" data-feedback-close>继续</button>' +
      '</div>';

    document.body.appendChild(layer);
    DayLog.icons.render(layer);
    window.requestAnimationFrame(function () {
      layer.classList.add('is-open');
    });

    layer.addEventListener('click', function (event) {
      if (event.target === layer || event.target.closest('[data-feedback-close]')) {
        close();
      }
    });
    document.addEventListener('keydown', onKeydown);

    current = layer;
    timer = window.setTimeout(close, Math.max(1200, Number(config.duration) || 0));
  }

  DayLog.feedback = {
    show: show,
    close: close,
    configure: configure,
    config: config
  };
})(window.DayLog = window.DayLog || {});
