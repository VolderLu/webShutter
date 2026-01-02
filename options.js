// Options Page Script

const DEFAULT_SETTINGS = {
  profileScope: "HOST",
  autoSave: true,
  saveMode: "DOWNLOADS",
  downloadsSubdir: "FRS",
  format: "png",
  jpegQuality: 0.9,
  counterDigits: 2,
  copyToClipboard: true
};

// 元素
const elements = {
  profileScope: document.getElementById('profileScope'),
  captureShortcut: document.getElementById('captureShortcut'),
  reselectShortcut: document.getElementById('reselectShortcut'),
  openShortcuts: document.getElementById('openShortcuts'),
  copyToClipboard: document.getElementById('copyToClipboard'),
  format: document.getElementById('format'),
  jpegQuality: document.getElementById('jpegQuality'),
  jpegQualityValue: document.getElementById('jpegQualityValue'),
  jpegQualityField: document.getElementById('jpegQualityField'),
  autoSave: document.getElementById('autoSave'),
  saveOptions: document.getElementById('saveOptions'),
  saveMode_downloads: document.getElementById('saveMode_downloads'),
  saveMode_fs: document.getElementById('saveMode_fs'),
  downloadsSubdirField: document.getElementById('downloadsSubdirField'),
  downloadsSubdir: document.getElementById('downloadsSubdir'),
  fsAccessField: document.getElementById('fsAccessField'),
  selectDirectory: document.getElementById('selectDirectory'),
  selectedDirInfo: document.getElementById('selectedDirInfo'),
  counterDigits: document.getElementById('counterDigits'),
  resetCounters: document.getElementById('resetCounters'),
  saveSettings: document.getElementById('saveSettings'),
  resetSettings: document.getElementById('resetSettings'),
  status: document.getElementById('status')
};

// 載入設定
async function loadSettings() {
  const { settings = DEFAULT_SETTINGS } = await chrome.storage.local.get('settings');

  elements.profileScope.value = settings.profileScope;
  elements.copyToClipboard.checked = settings.copyToClipboard;
  elements.format.value = settings.format;
  elements.jpegQuality.value = Math.round(settings.jpegQuality * 100);
  elements.jpegQualityValue.textContent = Math.round(settings.jpegQuality * 100);
  elements.autoSave.checked = settings.autoSave;
  elements.downloadsSubdir.value = settings.downloadsSubdir;
  elements.counterDigits.value = settings.counterDigits;

  if (settings.saveMode === 'DOWNLOADS') {
    elements.saveMode_downloads.checked = true;
  } else {
    elements.saveMode_fs.checked = true;
  }

  updateUI();

  // 載入已選擇的資料夾
  await loadSelectedDirectory();
}

// 載入已選擇的資料夾信息
async function loadSelectedDirectory() {
  try {
    const db = await openDB();
    const dirHandle = await getFromDB(db, 'dirHandle');

    if (dirHandle) {
      // 檢查權限狀態
      const permission = await dirHandle.queryPermission({ mode: 'readwrite' });

      if (permission === 'granted') {
        elements.selectedDirInfo.textContent = `已選擇：${dirHandle.name} ✅`;
        elements.selectedDirInfo.style.color = '#137333';
      } else {
        elements.selectedDirInfo.textContent = `已選擇：${dirHandle.name} ⚠️ 權限已過期`;
        elements.selectedDirInfo.style.color = '#f57c00';
      }
    } else {
      elements.selectedDirInfo.textContent = '尚未選擇';
      elements.selectedDirInfo.style.color = '#666';
    }
  } catch (error) {
    console.error('Failed to load directory:', error);
    elements.selectedDirInfo.textContent = '尚未選擇';
    elements.selectedDirInfo.style.color = '#666';
  }
}

// 更新 UI 狀態
function updateUI() {
  // JPEG 品質滑桿
  if (elements.format.value === 'jpeg') {
    elements.jpegQualityField.style.display = 'block';
  } else {
    elements.jpegQualityField.style.display = 'none';
  }

  // 儲存選項
  if (elements.autoSave.checked) {
    elements.saveOptions.style.display = 'block';
  } else {
    elements.saveOptions.style.display = 'none';
  }

  // 儲存模式
  if (elements.saveMode_downloads.checked) {
    elements.downloadsSubdirField.style.display = 'block';
    elements.fsAccessField.style.display = 'none';
  } else {
    elements.downloadsSubdirField.style.display = 'none';
    elements.fsAccessField.style.display = 'block';
  }
}

// 儲存設定
async function saveSettings() {
  const settings = {
    profileScope: elements.profileScope.value,
    copyToClipboard: elements.copyToClipboard.checked,
    format: elements.format.value,
    jpegQuality: parseInt(elements.jpegQuality.value) / 100,
    autoSave: elements.autoSave.checked,
    saveMode: elements.saveMode_downloads.checked ? 'DOWNLOADS' : 'FS_ACCESS',
    downloadsSubdir: elements.downloadsSubdir.value || 'FRS',
    counterDigits: parseInt(elements.counterDigits.value)
  };

  await chrome.storage.local.set({ settings });

  showStatus('設定已儲存', 'success');
}

// 恢復預設值
async function resetSettings() {
  if (!confirm('確定要恢復所有預設設定嗎？')) return;

  await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  await loadSettings();
  showStatus('已恢復預設設定', 'success');
}

// 重置序號
async function resetCounters() {
  if (!confirm('確定要重置今日的截圖序號嗎？')) return;

  const today = new Date();
  const dateStr = today.getFullYear() +
    String(today.getMonth() + 1).padStart(2, '0') +
    String(today.getDate()).padStart(2, '0');

  const { counters = {} } = await chrome.storage.local.get('counters');

  // 只清除今天的 counter
  const updated = {};
  for (const [key, value] of Object.entries(counters)) {
    if (!key.startsWith(dateStr + '|')) {
      updated[key] = value;
    }
  }

  await chrome.storage.local.set({ counters: updated });
  showStatus('今日序號已重置', 'success');
}

// 選擇資料夾
async function selectDirectory() {
  try {
    // Options 頁面可以直接調用 File System Access API（有用戶上下文）
    const dirHandle = await window.showDirectoryPicker({
      mode: 'readwrite',
      startIn: 'downloads'
    });

    // 保存到 IndexedDB
    const db = await openDB();
    await saveToDB(db, 'dirHandle', dirHandle);

    // 更新顯示
    elements.selectedDirInfo.textContent = `已選擇：${dirHandle.name} ✅`;
    elements.selectedDirInfo.style.color = '#137333';
    showStatus('資料夾已設定', 'success');

  } catch (error) {
    if (error.name === 'AbortError') {
      // 用戶取消選擇
      showStatus('已取消選擇', 'error');
    } else {
      showStatus(`選擇資料夾失敗：${error.message}`, 'error');
    }
  }
}

// IndexedDB 操作（與 Offscreen 共用同一個 DB）
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('FRS_DB', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings');
      }
    };
  });
}

function saveToDB(db, key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readwrite');
    const store = tx.objectStore('settings');
    const request = store.put(value, key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function getFromDB(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readonly');
    const store = tx.objectStore('settings');
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// 顯示狀態訊息
function showStatus(message, type) {
  elements.status.textContent = message;
  elements.status.className = `status status-${type} show`;

  setTimeout(() => {
    elements.status.classList.remove('show');
  }, 3000);
}

// 事件監聽
elements.format.addEventListener('change', updateUI);
elements.autoSave.addEventListener('change', updateUI);
elements.saveMode_downloads.addEventListener('change', updateUI);
elements.saveMode_fs.addEventListener('change', updateUI);

elements.jpegQuality.addEventListener('input', (e) => {
  elements.jpegQualityValue.textContent = e.target.value;
});

elements.selectDirectory.addEventListener('click', selectDirectory);
elements.resetCounters.addEventListener('click', resetCounters);
elements.saveSettings.addEventListener('click', saveSettings);
elements.resetSettings.addEventListener('click', resetSettings);
elements.openShortcuts.addEventListener('click', openShortcutsPage);

// 載入快捷鍵
async function loadShortcuts() {
  try {
    const commands = await chrome.commands.getAll();

    for (const command of commands) {
      if (command.name === 'capture') {
        elements.captureShortcut.textContent = command.shortcut || '未設定';
      } else if (command.name === 'reselect') {
        elements.reselectShortcut.textContent = command.shortcut || '未設定';
      }
    }
  } catch (error) {
    elements.captureShortcut.textContent = '載入失敗';
    elements.reselectShortcut.textContent = '載入失敗';
  }
}

// 開啟快捷鍵設定頁面
function openShortcutsPage() {
  chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
}

// 初始化
loadSettings();
loadShortcuts();
