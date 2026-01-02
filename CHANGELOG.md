# 更新日誌

## v0.1.3 (2026-01-02) - 修復選擇資料夾功能

### 🐛 修復的問題

#### 無法選擇儲存資料夾
**問題**：Options 頁面點擊「選擇資料夾」按鈕沒有反應

**原因**：
- Options 頁面發送消息給 Service Worker 期望轉發到 Offscreen
- 但 Service Worker 沒有處理或轉發這個消息
- 消息傳遞鏈路不通

**解決方案**：
- ✅ Options 頁面直接調用 `window.showDirectoryPicker()`（不需要通過 Offscreen）
- ✅ Options 頁面本身就有用戶上下文，可以直接使用 File System Access API
- ✅ 直接將 dirHandle 保存到 IndexedDB（與 Offscreen 共用同一個資料庫）
- ✅ 新增加載已選擇資料夾的功能，顯示資料夾名稱與權限狀態

**修改檔案**：
- `options.js` (第 140-198 行) - 重寫 `selectDirectory()` 與 IndexedDB 操作
- `options.js` (第 66-92 行) - 新增 `loadSelectedDirectory()` 顯示權限狀態

**新功能**：
- ✅ 顯示已選擇的資料夾名稱
- ✅ 即時顯示權限狀態：
  - `已選擇：資料夾名稱 ✅` (權限有效)
  - `已選擇：資料夾名稱 ⚠️ 權限已過期` (需重新授權)
  - `尚未選擇` (未選擇資料夾)

---

## v0.1.2 (2026-01-02) - 權限處理優化

### 🐛 修復的問題

#### File System Access 權限請求錯誤
**問題**：`Failed to execute 'requestPermission' on 'FileSystemHandle': User activation is required to request permissions.`

**原因**：
- Offscreen Document 是不可見的背景文檔，沒有用戶互動上下文
- `requestPermission()` API 需要用戶手勢激活才能調用
- 在 Offscreen 中嘗試請求權限會直接失敗

**解決方案**：
- ✅ 移除 Offscreen 中的 `requestPermission()` 調用
- ✅ 改為檢查權限狀態：如果不是 `granted` 則抛出 `PERMISSION_EXPIRED` 錯誤
- ✅ Service Worker 捕獲此錯誤並顯示友好提示：「資料夾存取權限已過期，請前往設定頁面重新選擇資料夾」
- ✅ Options 頁面添加權限過期說明與處理指引

**修改檔案**：
- `offscreen.js` (第 64-68 行) - 移除權限請求邏輯
- `sw.js` (第 163-165 行) - 特殊處理權限過期錯誤
- `options.html` (第 314-317 行) - 添加權限過期提示

---

### 📝 改進內容

#### 用戶體驗優化
- ✅ 更清晰的錯誤提示（區分權限過期與其他錯誤）
- ✅ 引導用戶到正確的位置解決問題（Options 頁面）
- ✅ 提前說明權限可能過期的情況（避免用戶困惑）

---

## v0.1.1 (2026-01-02) - Bug 修復版

### 🐛 修復的問題

#### 1. File System Access 寫入錯誤
**問題**：`Failed to execute 'write' on 'FileSystemWritableFileStream': Required member is undefined.`

**原因**：
- `writable.write()` 需要特定格式的 WriteParams 對象
- Blob 對象無法通過 `chrome.runtime.sendMessage` 序列化傳遞

**解決方案**：
- ✅ 使用正確的寫入格式：`write({ type: 'write', data: blob })`
- ✅ 重構架構：統一在 Offscreen Document 內部完成裁切 + 儲存
- ✅ 合併 `cropImage`、`copyToClipboard`、`saveToFileSystem` 為單一 `processCapture` 函數
- ✅ 避免跨消息傳遞 Blob，僅返回 dataUrl

**修改檔案**：
- `offscreen.js` (第 29-97 行)
- `sw.js` (第 95-110 行)

---

#### 2. 剪貼簿焦點錯誤
**問題**：`Failed to execute 'write' on 'Clipboard': Document is not focused.`

**原因**：
- Offscreen Document 是不可見的背景文檔，無法獲得用戶焦點
- 瀏覽器的 Clipboard API 要求文檔必須有焦點才能寫入

**解決方案**：
- ✅ 改由 Content Script 執行剪貼簿操作（運行在實際網頁上下文中）
- ✅ Service Worker 通過消息將 dataUrl 傳遞給 Content Script
- ✅ Content Script 將 dataUrl 轉換為 Blob 後寫入剪貼簿

**修改檔案**：
- `content.js` (新增 `copyToClipboard` 函數，第 20-35 行)
- `sw.js` (第 116-128 行)
- `offscreen.js` (移除剪貼簿相關代碼)

---

#### 3. Offscreen Document 重複創建錯誤
**問題**：`Only a single offscreen document may be created.`

**原因**：
- Service Worker 重啟後 `offscreenDocumentCreated` 變數重置為 `false`
- 但實際的 Offscreen Document 可能仍存在
- 嘗試創建第二個文檔時報錯

**解決方案**：
- ✅ 在創建前先嘗試關閉可能存在的舊文檔
- ✅ 捕獲「重複創建」錯誤，如果已存在則標記為已創建
- ✅ 更健壯的錯誤處理

**修改檔案**：
- `sw.js` (`ensureOffscreenDocument` 函數，第 155-181 行)

---

#### 4. Content Script 未注入問題
**問題**：發送消息到 Content Script 時可能尚未注入，導致消息發送失敗

**解決方案**：
- ✅ 新增 `ensureContentScript` 函數
- ✅ 發送 PING 消息測試 Content Script 是否已注入
- ✅ 如果未注入則先注入再發送實際消息
- ✅ Content Script 處理 PING 消息並回覆

**修改檔案**：
- `sw.js` (新增 `ensureContentScript` 函數，第 68-85 行)
- `content.js` (處理 PING 消息，第 8-9 行)

---

### ✨ 新增功能

#### 快捷鍵自訂
- ✅ Options 頁面顯示當前快捷鍵綁定
- ✅ 提供「自訂快捷鍵」按鈕，快速跳轉到 `chrome://extensions/shortcuts`
- ✅ 使用 `chrome.commands.getAll()` 動態載入快捷鍵設定

**新增檔案**：
- `options.html` (快捷鍵 section，第 235-252 行)
- `options.js` (快捷鍵管理函數，第 182-207 行)

---

### 📊 架構優化

#### 消息流程簡化
**之前**：
```
SW → Offscreen (裁切) → SW (接收 blob)
   → Offscreen (複製) → SW
   → Offscreen (儲存) → SW
```

**現在**：
```
SW → Offscreen (裁切 + FS 儲存) → SW (接收 dataUrl)
   → Content Script (複製)
   → Downloads API (儲存)
```

優點：
- 減少消息傳遞次數
- 避免 Blob 序列化問題
- 更清晰的職責分離

---

### 📁 檔案大小統計

| 檔案 | 大小 | 變化 |
|------|------|------|
| sw.js | 8.6 KB | +1.2 KB |
| content.js | 4.9 KB | +0.8 KB |
| offscreen.js | 4.8 KB | -0.3 KB |
| options.js | 6.7 KB | +0.5 KB |
| options.html | 8.9 KB | +0.6 KB |

總代碼量：約 1,320 行

---

### 🧪 建議測試項目

1. **File System Access 儲存**：
   - Options → 儲存模式 → 指定資料夾
   - 選擇資料夾 → 截圖多次
   - 確認檔案成功寫入指定位置

2. **剪貼簿複製**：
   - 截圖後直接按 Ctrl+V 貼到其他應用程式
   - 確認圖片正確貼上

3. **快速連續截圖**：
   - 連續按快捷鍵截圖 5 次
   - 確認不會出現 Offscreen 重複創建錯誤

4. **快捷鍵自訂**：
   - Options → 快捷鍵設定 → 查看當前綁定
   - 點擊「自訂快捷鍵」→ 修改綁定
   - 測試新快捷鍵是否生效

---

### 🔄 向下相容性

- ✅ 所有原有功能保持不變
- ✅ 現有儲存的設定與範圍資料完全相容
- ✅ 無需重新圈選範圍

---

## v0.1.0 (2026-01-02) - 初始版本

- ✅ 圈選固定範圍截圖
- ✅ 自動複製到剪貼簿
- ✅ 自動儲存（Downloads / File System Access）
- ✅ 自動命名（yyyymmdd_01.png）
- ✅ DPI 變化偵測
- ✅ 快捷鍵支援（Alt+Shift+S / Alt+Shift+R）
