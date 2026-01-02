// Offscreen Document - Canvas 裁切、剪貼簿、FS Access

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let dirHandle = null;

// 從 IndexedDB 載入資料夾 handle
(async () => {
  const db = await openDB();
  const handle = await getFromDB(db, 'dirHandle');
  if (handle) {
    dirHandle = handle;
  }
})();

// 監聽訊息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'PROCESS_CAPTURE') {
    processCapture(message).then(sendResponse);
    return true;
  } else if (message.action === 'SELECT_DIRECTORY') {
    selectDirectory().then(sendResponse);
    return true;
  }
});

// 處理完整截圖流程（裁切 + 複製 + 儲存）
async function processCapture({ dataUrl, region, dpr, settings, filename, saveFile }) {
  try {
    const img = await loadImage(dataUrl);

    // 轉換 CSS px 到實際影像 px
    const x = region.x * dpr;
    const y = region.y * dpr;
    const w = region.w * dpr;
    const h = region.h * dpr;

    // 檢查範圍是否超出
    const maxW = Math.min(w, img.width - x);
    const maxH = Math.min(h, img.height - y);

    if (maxW <= 0 || maxH <= 0) {
      throw new Error('截圖範圍超出可視範圍');
    }

    canvas.width = maxW;
    canvas.height = maxH;

    ctx.drawImage(img, x, y, maxW, maxH, 0, 0, maxW, maxH);

    const blob = await canvasToBlob(settings);

    // 注意：剪貼簿操作在 Service Worker 中通過 Content Script 完成
    // 這裡只負責生成 blob 並返回 dataUrl

    // 儲存檔案
    let savedPath = null;
    if (saveFile && settings.saveMode === 'FS_ACCESS') {
      if (!dirHandle) {
        throw new Error('尚未選擇儲存資料夾');
      }

      // 檢查權限（注意：Offscreen 無法請求權限，需由用戶在 Options 重新選擇）
      const permission = await dirHandle.queryPermission({ mode: 'readwrite' });
      if (permission !== 'granted') {
        throw new Error('PERMISSION_EXPIRED');
      }

      const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write({ type: 'write', data: blob });
      await writable.close();

      savedPath = filename;
    }

    // 返回 dataUrl 用於 Downloads 模式
    const resultDataUrl = await blobToDataUrl(blob);

    return {
      success: true,
      dataUrl: resultDataUrl,
      savedToFS: !!savedPath,
      filename: savedPath
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
}


// 選擇資料夾
async function selectDirectory() {
  try {
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    dirHandle = handle;

    // 保存到 IndexedDB
    const db = await openDB();
    await saveToDB(db, 'dirHandle', handle);

    return { success: true, name: handle.name };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// 工具函式
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function canvasToBlob(settings) {
  return new Promise((resolve) => {
    if (settings.format === 'jpeg') {
      canvas.toBlob(resolve, 'image/jpeg', settings.jpegQuality);
    } else {
      canvas.toBlob(resolve, 'image/png');
    }
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

// IndexedDB 操作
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

function getFromDB(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readonly');
    const store = tx.objectStore('settings');
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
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
