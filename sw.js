// Service Worker - 核心協調邏輯

let offscreenDocumentCreated = false;
let offscreenIdleTimer = null;

// 預設設定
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

// 初始化設定
chrome.runtime.onInstalled.addListener(async () => {
  const { settings } = await chrome.storage.local.get('settings');
  if (!settings) {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  }
});

// Action 點擊
chrome.action.onClicked.addListener(async (tab) => {
  await captureFlow(tab, false);
});

// 快捷鍵
chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  if (command === 'capture') {
    await captureFlow(tab, false);
  } else if (command === 'reselect') {
    await captureFlow(tab, true);
  }
});

// 主流程
async function captureFlow(tab, forceReselect) {
  const { regions = {}, settings = DEFAULT_SETTINGS } = await chrome.storage.local.get(['regions', 'settings']);
  const profileKey = getProfileKey(tab.url, settings);

  const existingRegion = regions[profileKey];

  // 需要圈選？
  if (forceReselect || !existingRegion) {
    await startRegionSelection(tab.id, profileKey);
    return;
  }

  // 檢查 DPI 是否變化
  const currentDPR = await getTabDPR(tab.id);
  if (existingRegion.dpr && Math.abs(existingRegion.dpr - currentDPR) > 0.1) {
    await showToast(tab.id, '偵測到顯示器解析度變更，請重新選擇範圍', 'warning');
    await startRegionSelection(tab.id, profileKey);
    return;
  }

  // 執行截圖
  await performCapture(tab, existingRegion, profileKey, settings);
}

// 確保 Content Script 已注入
async function ensureContentScript(tabId) {
  try {
    // 嘗試發送 ping 測試是否已注入
    await chrome.tabs.sendMessage(tabId, { action: 'PING' });
  } catch (e) {
    // 未注入，需要注入
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js']
    });

    await chrome.scripting.insertCSS({
      target: { tabId },
      files: ['content-styles.css']
    });
  }
}

// 開始圈選
async function startRegionSelection(tabId, profileKey) {
  await ensureContentScript(tabId);
  chrome.tabs.sendMessage(tabId, { action: 'START_SELECTION', profileKey });
}

// 執行截圖
async function performCapture(tab, region, profileKey, settings) {
  try {
    // 截取可視範圍
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });

    // 確保 Offscreen Document 存在
    await ensureOffscreenDocument();

    // 獲取當前 DPR
    const dpr = await getTabDPR(tab.id);

    // 準備檔名（如果需要儲存）
    let filename = null;
    if (settings.autoSave) {
      filename = await generateFilename(profileKey, settings);
    }

    // 發送到 Offscreen 進行完整處理（裁切 + 複製 + 儲存）
    const result = await chrome.runtime.sendMessage({
      action: 'PROCESS_CAPTURE',
      dataUrl,
      region,
      dpr,
      settings,
      filename,
      saveFile: settings.autoSave
    });

    if (!result.success) {
      throw new Error(result.error);
    }

    // 複製到剪貼簿（通過 Content Script）
    if (settings.copyToClipboard) {
      try {
        await ensureContentScript(tab.id);
        await chrome.tabs.sendMessage(tab.id, {
          action: 'COPY_TO_CLIPBOARD',
          dataUrl: result.dataUrl
        });
      } catch (clipboardError) {
        console.error('Clipboard copy failed:', clipboardError);
        // 剪貼簿失敗不中斷流程，但至少檔案已儲存
      }
    }

    // 如果是 Downloads 模式，使用返回的 dataUrl 進行下載
    if (settings.autoSave && settings.saveMode === 'DOWNLOADS') {
      await chrome.downloads.download({
        url: result.dataUrl,
        filename: `${settings.downloadsSubdir}/${filename}`,
        saveAs: false
      });
      await showToast(tab.id, `✅ 已複製並儲存：${filename}`, 'success');
    } else if (settings.autoSave && result.savedToFS) {
      await showToast(tab.id, `✅ 已複製並儲存：${filename}`, 'success');
    } else if (settings.autoSave) {
      await showToast(tab.id, '✅ 已複製到剪貼簿', 'success');
    } else {
      await showToast(tab.id, '✅ 已複製到剪貼簿', 'success');
    }

    // 設定 Offscreen 閒置計時器
    resetOffscreenIdleTimer();

  } catch (error) {
    console.error('Capture failed:', error);

    // 特殊處理權限過期錯誤
    if (error.message === 'PERMISSION_EXPIRED') {
      await showToast(tab.id, '⚠️ 資料夾存取權限已過期，請前往設定頁面重新選擇資料夾', 'warning');
    } else {
      await showToast(tab.id, `❌ 截圖失敗：${error.message}`, 'error');
    }
  }
}

// 確保 Offscreen Document 存在
async function ensureOffscreenDocument() {
  if (offscreenDocumentCreated) return;

  try {
    // 先嘗試關閉可能存在的舊文檔
    await chrome.offscreen.closeDocument();
  } catch (e) {
    // 如果沒有文檔存在會報錯，忽略即可
  }

  try {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['CLIPBOARD', 'BLOBS'],
      justification: 'Canvas cropping and clipboard operations'
    });

    offscreenDocumentCreated = true;
  } catch (error) {
    if (error.message.includes('Only a single offscreen document')) {
      // 文檔已存在，標記為已創建
      offscreenDocumentCreated = true;
    } else {
      throw error;
    }
  }
}

// Offscreen 閒置計時器（30 秒後關閉）
function resetOffscreenIdleTimer() {
  if (offscreenIdleTimer) {
    clearTimeout(offscreenIdleTimer);
  }

  offscreenIdleTimer = setTimeout(async () => {
    if (offscreenDocumentCreated) {
      await chrome.offscreen.closeDocument();
      offscreenDocumentCreated = false;
    }
  }, 30000);
}

// 獲取 Tab 的 DPR
async function getTabDPR(tabId) {
  const result = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => window.devicePixelRatio
  });
  return result[0].result;
}

// 生成檔名
async function generateFilename(profileKey, settings) {
  const today = new Date();
  const dateStr = today.getFullYear() +
    String(today.getMonth() + 1).padStart(2, '0') +
    String(today.getDate()).padStart(2, '0');

  const counterKey = `${dateStr}|${profileKey}`;
  const { counters = {} } = await chrome.storage.local.get('counters');

  let num = (counters[counterKey] || 0) + 1;
  counters[counterKey] = num;

  // 動態切換位數
  let digits = settings.counterDigits;
  if (num >= Math.pow(10, digits)) {
    digits = 3; // 超過上限自動切換 3 位數
  }

  const numStr = String(num).padStart(digits, '0');
  const ext = settings.format;

  await chrome.storage.local.set({ counters });

  // 清理過期 counter（保留 30 天）
  await cleanupOldCounters(counters);

  return `${dateStr}_${numStr}.${ext}`;
}

// 清理過期 counter
async function cleanupOldCounters(counters) {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const cutoffDate = thirtyDaysAgo.getFullYear() +
    String(thirtyDaysAgo.getMonth() + 1).padStart(2, '0') +
    String(thirtyDaysAgo.getDate()).padStart(2, '0');

  const cleaned = {};
  for (const [key, value] of Object.entries(counters)) {
    const dateStr = key.split('|')[0];
    if (dateStr >= cutoffDate) {
      cleaned[key] = value;
    }
  }

  await chrome.storage.local.set({ counters: cleaned });
}

// 獲取 Profile Key
function getProfileKey(url, settings) {
  const urlObj = new URL(url);

  if (settings.profileScope === 'HOST') {
    return `host:${urlObj.hostname}`;
  } else {
    return `url:${urlObj.origin}${urlObj.pathname}`;
  }
}

// 顯示 Toast
async function showToast(tabId, message, type) {
  try {
    await chrome.tabs.sendMessage(tabId, {
      action: 'SHOW_TOAST',
      message,
      type
    });
  } catch (e) {
    console.log('Toast failed (tab might not have content script):', e);
  }
}

// 接收來自 Content Script 的訊息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'REGION_SELECTED') {
    handleRegionSelected(message, sender.tab);
  }
  return true;
});

// 處理範圍選擇完成
async function handleRegionSelected(message, tab) {
  const { profileKey, region } = message;

  // 獲取 DPR 並保存
  const dpr = await getTabDPR(tab.id);
  region.dpr = dpr;

  const { regions = {} } = await chrome.storage.local.get('regions');
  regions[profileKey] = region;
  await chrome.storage.local.set({ regions });

  // 立即截圖
  const { settings } = await chrome.storage.local.get('settings');
  await performCapture(tab, region, profileKey, settings);
}
