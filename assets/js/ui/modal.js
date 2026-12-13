/* ==========================================================================
   ui/modal.js
   无标题栏、无关闭按钮的弹层：点击遮罩或按 Esc 关闭，焦点会回到触发元素。
   支持 stack: true 的二级弹层（例如任务表单上再弹产品信息），关闭后回到上一层。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var stack = [];

  function top() {
    return stack.length ? stack[stack.length - 1] : null;
  }

  function focusable(panel) {
    return Array.prototype.slice
      .call(
        panel.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      )
      .filter(function (node) {
        return !node.disabled && node.offsetParent !== null;
      });
  }

  function onKeydown(event) {
    var active = top();
    if (!active) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;

    var items = focusable(active.panel);
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function contentSignature(panel) {
    var parts = [];
    Array.prototype.forEach.call(
      panel.querySelectorAll('input, textarea, select, [contenteditable="true"]'),
      function (field) {
        if (field.type === 'hidden') return;
        var value;
        if (field.type === 'checkbox' || field.type === 'radio') {
          value = field.checked ? '1' : '0';
        } else if (field.isContentEditable) {
          value = field.textContent || '';
        } else {
          value = field.value || '';
        }
        parts.push(
          (field.name || field.getAttribute('data-field') || field.tagName) +
            ':' +
            String(value)
        );
      }
    );
    return parts.join('\u0001');
  }

  function removeEntry(entry, restoreFocus) {
    entry.closed = true;
    if (typeof entry.onClose === 'function') {
      var onClose = entry.onClose;
      entry.onClose = null;
      try {
        onClose();
      } catch (error) {
        if (window.console && console.error) {
          console.error('[DayLog] modal onClose failed:', error);
        }
      }
    }
    entry.scrim.classList.add('is-closing');
    window.setTimeout(function () {
      if (entry.scrim.parentNode) entry.scrim.parentNode.removeChild(entry.scrim);
      if (!stack.length && !document.querySelector('.scrim')) {
        document.body.classList.remove('has-modal');
      }
    }, 120);

    if (restoreFocus && entry.lastFocus && document.body.contains(entry.lastFocus) && entry.lastFocus.focus) {
      entry.lastFocus.focus();
    }
  }

  function close() {
    var active = top();
    if (!active) return;
    stack.pop();
    removeEntry(active, true);
    if (!stack.length) {
      document.removeEventListener('keydown', onKeydown);
    }
    DayLog.bus.emit('modal:closed', { open: stack.length > 0 });
  }

  function closeAll() {
    while (stack.length) {
      removeEntry(stack.pop(), false);
    }
    document.removeEventListener('keydown', onKeydown);
    DayLog.bus.emit('modal:closed', { open: false });
  }

  function open(options) {
    var opts = options || {};
    if (stack.length && !opts.stack) closeAll();

    var root = document.getElementById('modal-root');
    if (!root) return null;

    var scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.style.zIndex = String(200 + stack.length * 2);

    var panel = document.createElement('div');
    panel.className = 'panel' + (opts.className ? ' ' + opts.className : '');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', opts.label || '操作面板');
    panel.innerHTML = opts.html || '';

    scrim.appendChild(panel);
    root.appendChild(scrim);

    var entry = {
      scrim: scrim,
      panel: panel,
      lastFocus: document.activeElement,
      onClose: opts.onClose,
      closed: false,
      initialSignature: ''
    };
    stack.push(entry);
    document.body.classList.add('has-modal');
    if (stack.length === 1) {
      document.addEventListener('keydown', onKeydown);
    }

    scrim.addEventListener('click', function (event) {
      if (event.target !== scrim || top() !== entry) return;
      if (opts.closeOnScrim === false) return;
      /* 已填写/修改过内容时，误触遮罩不关闭，也不提示；只能 Esc 或取消按钮。 */
      if (
        opts.guardBlank !== false &&
        contentSignature(panel) !== entry.initialSignature
      ) {
        return;
      }
      close();
    });
    panel.addEventListener('click', function (event) {
      var closer = event.target.closest('[data-modal-close]');
      if (closer) {
        event.preventDefault();
        close();
      }
    });

    var first =
      panel.querySelector('[autofocus]') ||
      panel.querySelector('input, textarea, select, button');

    function mount() {
      if (entry.closed || !document.body.contains(panel)) return;
      if (first && first.focus) first.focus();
      if (typeof opts.onMount === 'function') {
        try {
          opts.onMount(panel, close);
        } catch (error) {
          if (window.console && console.error) {
            console.error('[DayLog] modal onMount failed:', error);
          }
          DayLog.toast.show('窗口内容加载失败，请关闭后重试', 'bad');
        }
      }
      entry.initialSignature = contentSignature(panel);
    }

    DayLog.bus.emit('modal:opened', {});
    if (opts.deferMount === false) {
      mount();
    } else {
      window.requestAnimationFrame(mount);
    }
    return { panel: panel, close: close };
  }

  function confirm(options) {
    var opts = options || {};
    return open({
      label: '确认操作',
      className: 'panel--confirm',
      html:
        '<p class="confirm__text">' +
        DayLog.format.escapeHTML(opts.message || '确定继续吗？') +
        '</p>' +
        '<div class="form-actions">' +
        '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
        '<button type="button" class="button button--danger" data-confirm> ' +
        DayLog.format.escapeHTML(opts.confirmLabel || '确认') +
        '</button>' +
        '</div>',
      onMount: function (panel, close) {
        panel.querySelector('[data-confirm]').addEventListener('click', function () {
          close();
          if (typeof opts.onConfirm === 'function') opts.onConfirm();
        });
      }
    });
  }

  function isOpen() {
    return stack.length > 0;
  }

  DayLog.modal = { open: open, close: close, confirm: confirm, isOpen: isOpen };
})(window.DayLog = window.DayLog || {});
