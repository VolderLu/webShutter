// Content Script - 圈選 UI 與 Toast

let selectionOverlay = null;
let currentProfileKey = null;

// 監聽來自 Service Worker 的訊息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'PING') {
    sendResponse({ pong: true });
  } else if (message.action === 'START_SELECTION') {
    startSelection(message.profileKey);
  } else if (message.action === 'SHOW_TOAST') {
    showToast(message.message, message.type);
  } else if (message.action === 'COPY_TO_CLIPBOARD') {
    copyToClipboard(message.dataUrl).then(sendResponse);
    return true; // 保持消息通道開啟以支援異步響應
  }
});

// 複製圖片到剪貼簿
async function copyToClipboard(dataUrl) {
  try {
    // 將 dataUrl 轉換為 Blob
    const response = await fetch(dataUrl);
    const blob = await response.blob();

    // 寫入剪貼簿
    await navigator.clipboard.write([
      new ClipboardItem({ [blob.type]: blob })
    ]);

    return { success: true };
  } catch (error) {
    console.error('Clipboard write failed:', error);
    return { success: false, error: error.message };
  }
}

// 開始圈選
function startSelection(profileKey) {
  currentProfileKey = profileKey;

  // 移除舊的 overlay
  if (selectionOverlay) {
    selectionOverlay.remove();
  }

  // 建立 overlay
  selectionOverlay = document.createElement('div');
  selectionOverlay.id = 'frs-overlay';
  selectionOverlay.innerHTML = `
    <div class="frs-mask"></div>
    <div class="frs-selection-box"></div>
    <div class="frs-info"></div>
    <div class="frs-hint">拖曳滑鼠圈選截圖範圍 | Enter 確認 | Esc 取消</div>
  `;
  document.body.appendChild(selectionOverlay);

  setupSelectionHandlers();
}

// 設定圈選事件
function setupSelectionHandlers() {
  let startX, startY, isDrawing = false;
  const box = selectionOverlay.querySelector('.frs-selection-box');
  const info = selectionOverlay.querySelector('.frs-info');

  function updateBox(x1, y1, x2, y2) {
    const left = Math.min(x1, x2);
    const top = Math.min(y1, y2);
    const width = Math.abs(x2 - x1);
    const height = Math.abs(y2 - y1);

    box.style.left = left + 'px';
    box.style.top = top + 'px';
    box.style.width = width + 'px';
    box.style.height = height + 'px';
    box.style.display = 'block';

    info.textContent = `${Math.round(width)} × ${Math.round(height)} px`;
    info.style.left = (left + width + 5) + 'px';
    info.style.top = top + 'px';
    info.style.display = 'block';
  }

  selectionOverlay.addEventListener('mousedown', (e) => {
    if (e.target !== selectionOverlay && e.target.classList.contains('frs-mask') === false) return;

    isDrawing = true;
    startX = e.clientX;
    startY = e.clientY;
    box.style.display = 'none';
    info.style.display = 'none';
  });

  selectionOverlay.addEventListener('mousemove', (e) => {
    if (!isDrawing) return;
    updateBox(startX, startY, e.clientX, e.clientY);
  });

  selectionOverlay.addEventListener('mouseup', (e) => {
    if (!isDrawing) return;
    isDrawing = false;

    const endX = e.clientX;
    const endY = e.clientY;

    const x = Math.min(startX, endX);
    const y = Math.min(startY, endY);
    const w = Math.abs(endX - startX);
    const h = Math.abs(endY - startY);

    if (w < 10 || h < 10) {
      box.style.display = 'none';
      info.style.display = 'none';
      return;
    }

    // 可以微調或直接確認
    // 這裡簡化：直接等待 Enter 確認
  });

  // 鍵盤事件
  document.addEventListener('keydown', handleKeydown);

  function handleKeydown(e) {
    if (e.key === 'Escape') {
      cancelSelection();
    } else if (e.key === 'Enter') {
      confirmSelection();
    }
  }

  function confirmSelection() {
    const boxRect = box.getBoundingClientRect();

    if (boxRect.width < 10 || boxRect.height < 10) {
      alert('請先圈選範圍');
      return;
    }

    const region = {
      x: Math.round(boxRect.left),
      y: Math.round(boxRect.top),
      w: Math.round(boxRect.width),
      h: Math.round(boxRect.height)
    };

    // 發送給 Service Worker
    chrome.runtime.sendMessage({
      action: 'REGION_SELECTED',
      profileKey: currentProfileKey,
      region
    });

    cleanup();
  }

  function cancelSelection() {
    cleanup();
  }

  function cleanup() {
    document.removeEventListener('keydown', handleKeydown);
    if (selectionOverlay) {
      selectionOverlay.remove();
      selectionOverlay = null;
    }
  }
}

// 顯示 Toast
function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `frs-toast frs-toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('frs-toast-show');
  }, 10);

  setTimeout(() => {
    toast.classList.remove('frs-toast-show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}
