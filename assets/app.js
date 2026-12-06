/* ============================================================
   API 密钥仓 · 应用逻辑
   数据保存在 localStorage（键名 apiVaultData，与旧版兼容）。
   ============================================================ */
(function () {
  'use strict';

  var STORAGE_KEY = 'apiVaultData';
  var APP_VERSION = '1.0.0';

  var vaultData = loadData();
  var currentFilter = 'all';
  var editingId = null;
  var toastTimer = null;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };

  /* ---------------- 工具 ---------------- */

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function getTodayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function safeHttpUrl(raw) {
    var value = String(raw || '').trim();
    if (!/^https?:\/\//i.test(value)) return '';
    try {
      var url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
    } catch (e) {
      return '';
    }
  }

  function makeId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function showToast(msg) {
    var toast = $('#toast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    toast.classList.add('toast');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.add('hidden');
      toast.classList.remove('toast');
    }, 2600);
  }

  /* ---------------- 数据 ---------------- */

  function normalizeItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = String(raw.name || '').trim();
    if (!name) return null;
    return {
      id: String(raw.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || makeId(),
      name: name.slice(0, 120),
      status: raw.status === 'unavailable' ? 'unavailable' : 'available',
      siteUrl: String(raw.siteUrl || '').trim(),
      signUrl: String(raw.signUrl || '').trim(),
      apiUrl: String(raw.apiUrl || '').trim(),
      apiKey: String(raw.apiKey || '').trim(),
      note: String(raw.note || '').trim(),
      lastSignDate: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.lastSignDate || '')) ? String(raw.lastSignDate) : ''
    };
  }

  function loadData() {
    try {
      var parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (!Array.isArray(parsed)) return [];
      var seen = {};
      return parsed.map(normalizeItem).filter(function (item) {
        if (!item) return false;
        if (seen[item.id]) item.id = makeId();
        seen[item.id] = true;
        return true;
      });
    } catch (e) {
      return [];
    }
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(vaultData));
      requestPersistence();
      return true;
    } catch (e) {
      showToast('保存失败：浏览器存储不可用或空间不足');
      return false;
    }
  }

  /* ---------------- 主列表 ---------------- */

  function renderList() {
    var listEl = $('#key-list');
    var keyword = ($('#search-input').value || '').toLowerCase().trim();
    var today = getTodayStr();

    var filtered = vaultData.filter(function (item) {
      var isSignedToday = item.lastSignDate === today;
      var isSupportSign = item.status === 'available';

      if (currentFilter === 'available' && (!isSupportSign || isSignedToday)) return false;
      if (currentFilter === 'unavailable' && (!isSupportSign || !isSignedToday)) return false;

      if (keyword) {
        var text = [item.name, item.siteUrl, item.signUrl, item.apiUrl, item.apiKey, item.note].join(' ').toLowerCase();
        if (text.indexOf(keyword) === -1) return false;
      }
      return true;
    });

    var signable = vaultData.filter(function (i) { return i.status === 'available'; }).length;
    var signedToday = vaultData.filter(function (i) { return i.status === 'available' && i.lastSignDate === today; }).length;

    $('#stat-total').textContent = vaultData.length;
    $('#stat-available').textContent = Math.max(signable - signedToday, 0);
    $('#stat-unavailable').textContent = signedToday;

    if (!filtered.length) {
      listEl.innerHTML = '<div class="p-10 text-center text-gray-400 text-sm">' +
        (vaultData.length ? '暂无匹配数据' : '还没有密钥，点上方「新增密钥」开始记录') + '</div>';
      return;
    }

    listEl.innerHTML = filtered.map(function (item) {
      return renderRow(item, today);
    }).join('');
  }

  function renderRow(item, today) {
    var isSignedToday = item.lastSignDate === today;
    var isSupportSign = item.status === 'available';
    var id = escapeHtml(item.id);
    var siteUrl = safeHttpUrl(item.siteUrl);

    var statusHtml;
    if (!isSupportSign) {
      statusHtml = '<span class="text-xs px-2 py-1 border border-gray-200 text-gray-400 bg-gray-50 rounded shrink-0">不支持签到</span>';
    } else if (isSignedToday) {
      statusHtml = '<span class="text-xs px-2 py-1 border border-green-200 text-green-600 bg-green-50 rounded shrink-0">今日已签到</span>';
    } else {
      statusHtml = '<button type="button" data-action="sign" data-id="' + id + '" class="text-xs px-2 py-1 border border-black text-black bg-white hover:bg-gray-100 rounded cursor-pointer transition-colors shrink-0">可签到</button>';
    }

    var siteHtml = item.siteUrl
      ? (siteUrl
          ? '<a href="' + escapeHtml(siteUrl) + '" target="_blank" rel="noopener noreferrer" class="text-blue-600 hover:underline break-all flex-1">' + escapeHtml(item.siteUrl) + '</a>'
          : '<span class="text-gray-700 break-all flex-1">' + escapeHtml(item.siteUrl) + '</span>')
      : '<span class="text-gray-500 flex-1">无</span>';

    return '' +
      '<div class="group" data-id="' + id + '">' +
        '<div class="flex items-center p-4 cursor-pointer hover:bg-gray-50 transition-colors" data-action="toggle" data-id="' + id + '">' +
          '<svg id="icon-' + id + '" class="w-4 h-4 mr-3 text-gray-400 transform transition-transform duration-200 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg>' +
          '<span class="font-medium text-base flex-1 truncate pr-2">' + escapeHtml(item.name) + '</span>' +
          statusHtml +
        '</div>' +
        '<div id="detail-' + id + '" class="hidden p-4 pt-0 bg-gray-50 border-t border-gray-100">' +
          '<div class="space-y-3 text-sm mb-4 mt-3">' +
            '<div class="flex items-start">' +
              '<span class="text-gray-500 w-[70px] shrink-0 pt-0.5">站点网址：</span>' +
              siteHtml +
            '</div>' +
            '<div class="flex items-center">' +
              '<span class="text-gray-500 w-[70px] shrink-0">API URL：</span>' +
              '<span class="break-all text-gray-700 flex-1">' + escapeHtml(item.apiUrl || '无') + '</span>' +
              (item.apiUrl ? '<button type="button" data-action="copy" data-field="apiUrl" data-id="' + id + '" class="ml-1 p-1.5 text-gray-400 hover:text-black shrink-0" title="复制 API URL" aria-label="复制 API URL"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg></button>' : '') +
            '</div>' +
            '<div class="flex items-center">' +
              '<span class="text-gray-500 w-[70px] shrink-0">密钥：</span>' +
              '<div class="break-all font-mono flex-1 text-gray-700 key-mask" id="key-text-' + id + '">' + escapeHtml(item.apiKey || '无') + '</div>' +
              '<button type="button" data-action="toggle-key" data-id="' + id + '" class="ml-1 p-1.5 text-gray-400 hover:text-gray-600 shrink-0" title="显示/隐藏" aria-label="显示或隐藏密钥"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg></button>' +
              '<button type="button" data-action="copy" data-field="apiKey" data-id="' + id + '" class="ml-1 p-1.5 text-gray-400 hover:text-black shrink-0" title="复制密钥" aria-label="复制密钥"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg></button>' +
            '</div>' +
            '<div class="flex">' +
              '<span class="text-gray-500 w-[70px] shrink-0">备注：</span>' +
              '<span class="text-gray-600 break-all">' + escapeHtml(item.note || '无') + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="flex items-center gap-3 pt-3 border-t border-gray-200">' +
            '<button type="button" data-action="edit" data-id="' + id + '" class="flex-1 py-1.5 flex items-center justify-center gap-1.5 text-sm text-gray-600 bg-white border border-gray-200 rounded hover:bg-gray-50 transition-colors"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>编辑</button>' +
            '<button type="button" data-action="delete" data-id="' + id + '" class="flex-1 py-1.5 flex items-center justify-center gap-1.5 text-sm text-red-600 bg-red-50 border border-red-100 rounded hover:bg-red-100 transition-colors"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>删除</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* ---------------- 交互 ---------------- */

  function toggleExpand(id) {
    var detail = $('#detail-' + id);
    var icon = $('#icon-' + id);
    if (!detail) return;
    detail.classList.toggle('hidden');
    if (icon) icon.classList.toggle('rotate-90');
  }

  function toggleKeyVisibility(id) {
    var el = $('#key-text-' + id);
    if (el) el.classList.toggle('key-mask');
  }

  function setFilter(type) {
    if (['all', 'available', 'unavailable'].indexOf(type) === -1) return;
    currentFilter = type;
    ['all', 'available', 'unavailable'].forEach(function (t) {
      var btn = $('#tab-' + t);
      if (!btn) return;
      var active = t === type;
      btn.className = active
        ? 'flex-1 py-2 text-sm border border-black bg-black text-white rounded transition-colors text-center'
        : 'flex-1 py-2 text-sm border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 rounded transition-colors text-center';
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    renderList();
  }

  function toggleView(view) {
    var mainPage = $('#main-page');
    var settingsPage = $('#settings-page');
    if (view === 'settings') {
      mainPage.classList.add('hidden');
      settingsPage.classList.remove('hidden');
      refreshSettings();
    } else {
      settingsPage.classList.add('hidden');
      mainPage.classList.remove('hidden');
      renderList();
    }
    window.scrollTo(0, 0);
  }

  function handleSign(id) {
    var item = vaultData.find(function (i) { return i.id === id; });
    if (!item) return;
    var target = safeHttpUrl(item.signUrl) || safeHttpUrl(item.siteUrl);
    if (!target) return showToast('未配置签到链接');
    window.open(target, '_blank', 'noopener');
    item.lastSignDate = getTodayStr();
    saveData();
    renderList();
    showToast('已记录为今日已签到');
  }

  /* ---------------- 弹窗 ---------------- */

  function openModal(id) {
    editingId = id || null;
    $('#key-form').reset();
    $('#dialog-title').textContent = editingId ? '编辑密钥' : '新增密钥';

    if (editingId) {
      var item = vaultData.find(function (i) { return i.id === editingId; });
      if (item) {
        $('#field-name').value = item.name;
        $('#field-status').value = item.status;
        $('#field-siteUrl').value = item.siteUrl;
        $('#field-signUrl').value = item.signUrl;
        $('#field-apiUrl').value = item.apiUrl;
        $('#field-apiKey').value = item.apiKey;
        $('#field-note').value = item.note;
      }
    }
    $('#key-dialog').showModal();
  }

  function closeModal() {
    var dialog = $('#key-dialog');
    if (dialog.open) dialog.close();
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    var name = $('#field-name').value.trim();
    if (!name) return showToast('请填写名称');

    var item = {
      id: editingId || makeId(),
      name: name,
      status: $('#field-status').value === 'unavailable' ? 'unavailable' : 'available',
      siteUrl: $('#field-siteUrl').value.trim(),
      signUrl: $('#field-signUrl').value.trim(),
      apiUrl: $('#field-apiUrl').value.trim(),
      apiKey: $('#field-apiKey').value.trim(),
      note: $('#field-note').value.trim(),
      lastSignDate: ''
    };

    if (editingId) {
      var index = vaultData.findIndex(function (i) { return i.id === editingId; });
      if (index !== -1) {
        item.lastSignDate = vaultData[index].lastSignDate || '';
        vaultData[index] = item;
      }
    } else {
      vaultData.unshift(item);
    }

    var wasEditing = !!editingId;
    saveData();
    closeModal();
    renderList();
    showToast(wasEditing ? '修改成功' : '添加成功');
    editingId = null;
  }

  function deleteItem(id) {
    if (!confirm('确定要删除这个密钥记录吗？')) return;
    vaultData = vaultData.filter(function (i) { return i.id !== id; });
    saveData();
    renderList();
    showToast('已删除');
  }

  /* ---------------- 设置页功能 ---------------- */

  function clearAll() {
    if (!confirm('⚠️ 警告：这会清空所有本地密钥记录且不可恢复，确定继续吗？')) return;
    vaultData = [];
    saveData();
    toggleView('main');
    renderList();
    showToast('已清空所有数据');
  }

  function exportData() {
    if (!vaultData.length) return showToast('没有数据可导出');
    var dataStr = JSON.stringify(vaultData, null, 2);
    var blob = new Blob([dataStr], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'api_vault_backup_' + getTodayStr() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('备份已导出');
  }

  function importData(event) {
    var file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var data = JSON.parse(e.target.result);
        if (!Array.isArray(data)) return showToast('文件格式错误');
        var items = data.map(normalizeItem).filter(Boolean);
        if (!items.length) return showToast('文件里没有可导入的数据');
        if (!confirm('导入将覆盖当前所有数据，确定继续吗？')) return;
        vaultData = items;
        saveData();
        toggleView('main');
        renderList();
        showToast('数据导入成功');
      } catch (err) {
        showToast('解析文件失败');
      }
    };
    reader.readAsText(file);
  }

  /* ---------------- 复制 ---------------- */

  function copyText(text) {
    if (!text) return showToast('内容为空，无法复制');
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        showToast('已复制到剪贴板');
      }).catch(function () {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    document.body.removeChild(textarea);
    showToast('已复制到剪贴板');
  }

  /* ---------------- PWA：安装 / 离线 / 更新 ---------------- */

  var deferredPrompt = null;
  var swRegistration = null;
  var waitingWorker = null;
  var refreshing = false;
  var persistRequested = false;

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  }

  function isIOS() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function updateInstallUI() {
    var installed = isStandalone();
    var btn = $('#install-btn');
    if (btn) btn.classList.toggle('hidden', installed || !deferredPrompt);

    var mainBtn = $('[data-action="install"]:not(#install-btn)');
    if (mainBtn) mainBtn.textContent = installed ? '已安装到主屏幕' : '安装到主屏幕';

    var runMode = $('#run-mode');
    if (runMode) runMode.textContent = installed ? '独立窗口（已安装）' : '浏览器标签页';

    var hint = $('#install-hint');
    if (hint) {
      hint.textContent = installed
        ? '已安装。数据仍只保存在本机，换设备请先导出备份。'
        : (isIOS()
            ? 'iPhone / iPad 请用 Safari 打开：点「分享」→「添加到主屏幕」。'
            : 'Chrome / Edge 也可以在地址栏右侧或菜单里选择「安装应用」。');
    }
  }

  function promptInstall() {
    if (isStandalone()) return showToast('已在独立窗口中运行');
    if (!deferredPrompt) {
      return showToast(isIOS() ? 'Safari：点「分享」→「添加到主屏幕」' : '请在浏览器菜单里选择「安装应用 / 添加到主屏幕」');
    }
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function (choice) {
      if (choice && choice.outcome === 'accepted') showToast('正在安装…');
      deferredPrompt = null;
      updateInstallUI();
    }).catch(function () {
      deferredPrompt = null;
      updateInstallUI();
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    updateInstallUI();
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    updateInstallUI();
    showToast('已安装到主屏幕');
  });

  function setSwState(text) {
    var el = $('#sw-state');
    if (el) el.textContent = text;
  }

  function showUpdateBanner(worker) {
    waitingWorker = worker;
    $('#update-banner').classList.remove('hidden');
    document.body.classList.add('has-update');
  }

  function hideUpdateBanner() {
    $('#update-banner').classList.add('hidden');
    document.body.classList.remove('has-update');
  }

  function applyUpdate() {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } else {
      location.reload();
    }
    hideUpdateBanner();
  }

  function registerServiceWorker() {
    if (location.protocol === 'file:') return setSwState('本地文件模式，需用网址打开');
    if (!('serviceWorker' in navigator)) return setSwState('浏览器不支持');
    if (!window.isSecureContext) return setSwState('需 https 或 localhost');
    setSwState('准备中…');

    navigator.serviceWorker.register('./sw.js', { scope: './' }).then(function (reg) {
      swRegistration = reg;
      setSwState('已就绪，可离线使用');

      if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(reg.waiting);

      reg.addEventListener('updatefound', function () {
        var worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', function () {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdateBanner(worker);
          }
        });
      });

      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (refreshing) return;
        refreshing = true;
        location.reload();
      });
    }).catch(function (err) {
      console.warn('[SW] 注册失败', err);
      setSwState('注册失败');
    });
  }

  function checkForUpdate(manual) {
    if (!swRegistration) {
      if (manual) showToast('离线功能尚未启用');
      return;
    }
    swRegistration.update().then(function () {
      if (swRegistration.waiting) {
        showUpdateBanner(swRegistration.waiting);
        if (manual) showToast('发现新版本');
      } else if (manual) {
        showToast('已是最新版本');
      }
    }).catch(function () {
      if (manual) showToast('检查更新失败，请检查网络');
    });
  }

  function updateNetworkStatus() {
    var offline = !navigator.onLine;
    var pill = $('#net-pill');
    if (pill) pill.classList.toggle('hidden', !offline);
    if (offline) showToast('已进入离线模式，数据仍保存在本机');
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  }

  function refreshStorageUsage() {
    var el = $('#storage-usage');
    if (!el) return;
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then(function (est) {
        el.textContent = '本站占用约 ' + formatBytes(est.usage || 0);
      }).catch(function () {});
    }
  }

  function refreshPersistState() {
    var el = $('#storage-state');
    if (!el) return;
    if (!navigator.storage || !navigator.storage.persisted) {
      el.textContent = '浏览器不支持';
      return;
    }
    navigator.storage.persisted().then(function (ok) {
      el.textContent = ok ? '已持久化' : (persistRequested ? '未获授权' : '普通存储');
    }).catch(function () {});
  }

  function requestPersistence() {
    if (persistRequested) return;
    persistRequested = true;
    if (!navigator.storage || !navigator.storage.persist) return;
    navigator.storage.persist().then(function (ok) {
      if (ok) refreshPersistState();
    }).catch(function () {});
  }

  function refreshSettings() {
    updateInstallUI();
    refreshPersistState();
    refreshStorageUsage();
  }

  /* ---------------- 事件绑定 ---------------- */

  document.addEventListener('click', function (event) {
    var el = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!el) return;
    var action = el.getAttribute('data-action');
    var id = el.getAttribute('data-id');

    switch (action) {
      case 'view-settings': toggleView('settings'); break;
      case 'view-main': toggleView('main'); break;
      case 'filter': setFilter(el.getAttribute('data-filter')); break;
      case 'add': openModal(); break;
      case 'close-modal': closeModal(); break;
      case 'toggle': toggleExpand(id); break;
      case 'toggle-key': toggleKeyVisibility(id); break;
      case 'edit': openModal(id); break;
      case 'delete': deleteItem(id); break;
      case 'sign': handleSign(id); break;
      case 'copy': {
        var item = vaultData.find(function (i) { return i.id === id; });
        var field = el.getAttribute('data-field');
        if (item && field) copyText(item[field]);
        break;
      }
      case 'export': exportData(); break;
      case 'clear-all': clearAll(); break;
      case 'install': promptInstall(); break;
      case 'check-update': checkForUpdate(true); break;
      case 'apply-update': applyUpdate(); break;
      case 'dismiss-update': hideUpdateBanner(); break;
    }
  });

  $('#key-form').addEventListener('submit', handleFormSubmit);
  $('#import-file').addEventListener('change', importData);
  $('#search-input').addEventListener('input', renderList);

  var dialog = $('#key-dialog');
  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) closeModal();
  });
  dialog.addEventListener('close', function () {
    editingId = null;
  });

  window.addEventListener('online', function () {
    updateNetworkStatus();
    showToast('网络已恢复');
    checkForUpdate(false);
  });
  window.addEventListener('offline', updateNetworkStatus);

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      refreshPersistState();
      if (Date.now() - lastUpdateCheck > 30 * 60 * 1000) {
        lastUpdateCheck = Date.now();
        checkForUpdate(false);
      }
    }
  });

  var lastUpdateCheck = Date.now();

  /* ---------------- 启动 ---------------- */

  $('#app-version').textContent = APP_VERSION;
  renderList();
  updateNetworkStatus();
  updateInstallUI();
  refreshPersistState();
  registerServiceWorker();

  if (window.matchMedia) {
    var standaloneQuery = window.matchMedia('(display-mode: standalone)');
    if (standaloneQuery.addEventListener) {
      standaloneQuery.addEventListener('change', updateInstallUI);
    }
  }
})();
