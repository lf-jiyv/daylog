/* ==========================================================================
   ui/shortcuts.js
   首页「快捷跳转」：可编辑名称、地址、图标，并记录点击常用率。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  var e = DayLog.format.escapeHTML;
  var openingShortcut = false;
  var openingTimer = null;

  var ICONS = [
    { id: 'folder', label: '文件夹' },
    { id: 'file', label: '文件' },
    { id: 'link', label: '链接' },
    { id: 'star', label: '星标' },
    { id: 'archive', label: '归档' },
    { id: 'box', label: '盒子' }
  ];

  function iconOptions(selected) {
    return ICONS.map(function (item) {
      return (
        '<option value="' +
        item.id +
        '"' +
        (item.id === selected ? ' selected' : '') +
        '>' +
        item.label +
        '</option>'
      );
    }).join('');
  }

  function totalOpens(list) {
    return list.reduce(function (sum, item) {
      return sum + (Number(item.openCount) || 0);
    }, 0);
  }

  function rate(item, total) {
    return total ? Math.round(((Number(item.openCount) || 0) / total) * 100) : 0;
  }

  function normalizeUrl(value) {
    var url = String(value || '').replace(/^\s+|\s+$/g, '');
    if (!url) return '';
    if (/^(https?:|file:)\/\//i.test(url)) return url;
    if (/^[a-zA-Z]:[\\/]/.test(url)) {
      return 'file:///' + url.replace(/\\/g, '/').replace(/^\/+/, '');
    }
    if (/^\\\\/.test(url)) {
      return 'file:' + url.replace(/\\/g, '/');
    }
    if (/^(javascript|data|vbscript):/i.test(url)) return '';
    return url;
  }

  function isLocalAddress(value) {
    return /^(file:\/\/|[a-zA-Z]:[\\/]|\\\\)/i.test(String(value || '').trim());
  }

  function toNativePath(value) {
    var text = String(value || '').trim();
    if (!/^file:/i.test(text)) return text;
    var path = text.replace(/^file:\/\/+/i, '');
    try {
      path = decodeURIComponent(path);
    } catch (error) {
      /* 保留原始路径 */
    }
    if (/^\/[a-zA-Z]:/.test(path)) path = path.slice(1);
    else if (!/^[a-zA-Z]:/.test(path)) path = '\\\\' + path.replace(/^\/+/, '');
    return path.replace(/\//g, '\\');
  }

  /**
   * 原方案：尝试 daylog-open 协议直接打开资源管理器。
   * 后备方案：无论协议是否被拦截，都把原生路径复制到剪贴板，
   * 用户可以粘贴到资源管理器地址栏打开，不依赖注册表。
   */
  function openLocalAddress(item, id) {
    var nativePath = toNativePath(item.url);
    var protocolUrl = 'daylog-open:' + encodeURIComponent(nativePath);
    try {
      window.open(protocolUrl, '_blank');
    } catch (error) {
      /* 协议被内网策略拦截时继续走剪贴板后备方案 */
    }
    if (id) DayLog.store.recordShortcutOpen(id);
    copyText(nativePath).then(function (ok) {
      DayLog.toast.show(
        ok
          ? '已尝试打开；若没有打开，本地路径已复制，可粘贴到资源管理器地址栏'
          : '打开失败，请手动复制本地路径：' + nativePath,
        ok ? 'info' : 'bad'
      );
    });
  }

  function itemHTML(item, total) {
    return (
      '<button type="button" class="shortcut-item" data-shortcut-id="' +
      e(item.id) +
      '" title="' +
      e(item.url) +
      '">' +
      '<span class="shortcut-item__icon" data-icon="' +
      e(item.icon || 'folder') +
      '"></span>' +
      '<span class="shortcut-item__body">' +
      '<span class="shortcut-item__name">' +
      e(item.name) +
      '</span>' +
      '<span class="shortcut-item__meta">常用 ' +
      rate(item, total) +
      '%</span>' +
      '</span>' +
      '</button>'
    );
  }

  function renderBar() {
    var list = DayLog.store.getShortcuts();
    var total = totalOpens(list);

    return (
      '<section class="shortcuts card" aria-label="快捷跳转">' +
      '<header class="shortcuts__head">' +
      '<div class="shortcuts__heading">' +
      '<h2 class="shortcuts__title">快捷跳转</h2>' +
      '<p class="shortcuts__hint">按点击记录常用率</p>' +
      '</div>' +
      '<button type="button" class="icon-btn icon-btn--sm shortcuts__manage" data-edit-shortcuts ' +
      'data-icon="settings" aria-label="管理快捷跳转" title="管理快捷跳转"></button>' +
      '</header>' +
      '<div class="shortcuts__list">' +
      (list.length
        ? list
            .map(function (item) {
              return itemHTML(item, total);
            })
            .join('')
        : '<div class="shortcuts__empty">' +
          '<span class="empty__mark" aria-hidden="true"></span>' +
          '<p>把常用的文件夹、文件或网页放在这里。</p>' +
          '<button type="button" class="button button--quiet button--small" ' +
          'data-edit-shortcuts data-icon="plus">添加快捷方式</button>' +
          '</div>') +
      '</div>' +
      '</section>'
    );
  }

  function installCommand() {
    if (window.location.protocol !== 'file:') return 'tools\\install-open-path.cmd';
    try {
      var path = decodeURIComponent(window.location.pathname || '');
      path = path.replace(/^\/+/, '').replace(/\//g, '\\');
      var index = path.lastIndexOf('\\');
      var dir = index >= 0 ? path.slice(0, index) : path;
      return dir + '\\tools\\install-open-path.cmd';
    } catch (error) {
      return 'tools\\install-open-path.cmd';
    }
  }

  function copyText(text) {
    function fallback() {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', 'readonly');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (error) {
        ok = false;
      }
      document.body.removeChild(area);
      return ok;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () {
        return true;
      }).catch(function () {
        return fallback();
      });
    }
    return Promise.resolve(fallback());
  }

  function rowHTML(item) {
    var data = item || {
      id: '',
      name: '',
      url: '',
      icon: 'folder'
    };
    return (
      '<div class="shortcut-row" data-shortcut-row data-shortcut-key="' +
      e(data.id || '') +
      '">' +
      '<input class="input" data-shortcut-name type="text" maxlength="30" placeholder="名称，如：图纸目录" value="' +
      e(data.name || '') +
      '" />' +
      '<input class="input" data-shortcut-url type="text" maxlength="500" placeholder="D:\\目录 或 https://..." value="' +
      e(data.url || '') +
      '" />' +
      '<select class="input" data-shortcut-icon aria-label="图标">' +
      iconOptions(data.icon) +
      '</select>' +
      '<button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-remove-shortcut ' +
      'data-icon="trash" aria-label="删除快捷方式" title="删除"></button>' +
      '</div>'
    );
  }

  function openEditor() {
    var list = DayLog.store.getShortcuts();
    var html =
      '<form class="shortcut-editor" novalidate>' +
      '<p class="shortcut-editor__hint">填写本地文件夹、文件或网页地址。本地路径默认使用后备方式：点击后尝试协议打开，同时复制路径；若内网禁止协议，直接把路径粘贴到资源管理器地址栏即可。</p>' +
      '<div class="shortcut-rows" data-shortcut-rows>' +
      (list.length ? list.map(rowHTML).join('') : rowHTML(null)) +
      '</div>' +
      '<button type="button" class="button button--quiet button--small" data-add-shortcut data-icon="plus">添加一行</button>' +
      '<div class="shortcut-editor__footer">' +
      '<p class="shortcut-editor__hint">本地路径后备方式：点击快捷方式 → 路径自动复制 → 在资源管理器地址栏粘贴并回车。网页地址仍会在浏览器新窗口打开。</p>' +
      '<details class="shortcut-register">' +
      '<summary>原方案：注册本地打开协议（可选，内网可能被拦截）</summary>' +
      '<ol>' +
      '<li>复制下面的安装路径。</li>' +
      '<li>在 Windows 资源管理器地址栏粘贴并回车，运行一次即可注册。</li>' +
      '<li>之后点击本地快捷方式会直接打开资源管理器；移动项目目录后需要重新运行。</li>' +
      '<li>系统策略禁止注册表/协议时，继续使用上面的路径复制后备方式。</li>' +
      '</ol>' +
      '<div class="shortcut-register__path">' +
      '<code data-register-path>' +
      e(installCommand()) +
      '</code>' +
      '<button type="button" class="button button--quiet button--small" ' +
      'data-copy-register>复制路径</button>' +
      '</div>' +
      '</details>' +
      '<div class="form-actions">' +
      '<button type="button" class="button button--quiet" data-modal-close>取消</button>' +
      '<button type="submit" class="button">保存快捷跳转</button>' +
      '</div>' +
      '</div>' +
      '</form>';

    DayLog.modal.open({
      label: '管理快捷跳转',
      className: 'panel--shortcuts',
      html: html,
      onMount: function (panel, close) {
        var form = panel.querySelector('form');
        var rows = panel.querySelector('[data-shortcut-rows]');

        DayLog.icons.render(panel);

        var copyRegister = panel.querySelector('[data-copy-register]');
        if (copyRegister) {
          copyRegister.addEventListener('click', function () {
            var path = panel.querySelector('[data-register-path]').textContent;
            copyText(path).then(function (ok) {
              DayLog.toast.show(ok ? '安装路径已复制' : '复制失败，请手动选择路径', ok ? 'good' : 'bad');
            });
          });
        }

        panel.querySelector('[data-add-shortcut]').addEventListener('click', function () {
          rows.insertAdjacentHTML('beforeend', rowHTML(null));
          DayLog.icons.render(rows);
        });

        rows.addEventListener('click', function (event) {
          var remove = event.target.closest('[data-remove-shortcut]');
          if (!remove) return;
          var row = remove.closest('[data-shortcut-row]');
          if (row) row.remove();
        });

        form.addEventListener('submit', function (event) {
          event.preventDefault();
          var next = [];
          Array.prototype.forEach.call(
            rows.querySelectorAll('[data-shortcut-row]'),
            function (row) {
              var url = row.querySelector('[data-shortcut-url]').value.replace(/^\s+|\s+$/g, '');
              var name = row.querySelector('[data-shortcut-name]').value.replace(/^\s+|\s+$/g, '');
              if (!url) return;
              next.push({
                id: row.getAttribute('data-shortcut-key') || undefined,
                name: name || url,
                url: url,
                icon: row.querySelector('[data-shortcut-icon]').value
              });
            }
          );
          DayLog.store.setShortcuts(next);
          DayLog.toast.show('快捷跳转已保存');
          close();
        });
      }
    });
  }

  function openItem(id) {
    if (openingShortcut) return;
    var item = null;
    DayLog.store.getShortcuts().forEach(function (entry) {
      if (entry.id === id) item = entry;
    });
    if (!item) return;

    openingShortcut = true;
    window.clearTimeout(openingTimer);
    openingTimer = window.setTimeout(function () {
      openingShortcut = false;
    }, 1500);

    if (isLocalAddress(item.url)) {
      openLocalAddress(item, id);
      return;
    }

    var url = normalizeUrl(item.url);
    if (!url) {
      DayLog.toast.show('这个快捷方式没有地址', 'bad');
      return;
    }

    var win = null;
    try {
      win = window.open(url, '_blank', 'noopener');
    } catch (error) {
      win = null;
    }
    DayLog.store.recordShortcutOpen(id);
    if (!win) {
      DayLog.toast.show('浏览器拦截了新窗口，请手动打开：' + item.url, 'bad');
    }
  }

  function bind(root) {
    root.addEventListener('click', function (event) {
      var edit = event.target.closest('[data-edit-shortcuts]');
      if (edit) {
        openEditor();
        return;
      }
      var shortcut = event.target.closest('[data-shortcut-id]');
      if (shortcut) {
        event.preventDefault();
        event.stopPropagation();
        openItem(shortcut.getAttribute('data-shortcut-id'));
      }
    });
  }

  DayLog.shortcuts = {
    icons: ICONS,
    renderBar: renderBar,
    bind: bind,
    openEditor: openEditor,
    isLocalAddress: isLocalAddress,
    toNativePath: toNativePath
  };
})(window.DayLog = window.DayLog || {});
