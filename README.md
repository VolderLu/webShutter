# Fixed Region Screenshot (FRS)

在特定網站/頁面先圈選一次截圖區域，之後一鍵就固定截同一塊，並自動複製到剪貼簿，可選擇同步儲存並套用自動命名。

## 功能特色

- ✅ **一次圈選，重複使用**：第一次拉框選取範圍，之後同網站一鍵截圖
- ✅ **自動複製到剪貼簿**：截完直接可貼到 Notion/Slack/Docs 等工具
- ✅ **智慧自動命名**：`yyyymmdd_01.png`, `_02.png`...每天自動重置序號
- ✅ **彈性儲存選項**：可選下載資料夾或指定資料夾
- ✅ **快捷鍵支援**：`Alt+Shift+S` 截圖、`Alt+Shift+R` 重選範圍
- ✅ **DPI 偵測**：切換螢幕時自動提示重選範圍

## 安裝方式

### 開發者模式載入（尚未上架 Chrome Web Store）

1. 下載或 clone 此專案到本機
2. 開啟 Chrome 瀏覽器，進入 `chrome://extensions/`
3. 開啟右上角的「開發人員模式」
4. 點擊「載入未封裝項目」
5. 選擇此專案資料夾

### ⚠️ 圖標尚未建立

目前專案缺少圖標檔案（icon16.png, icon48.png, icon128.png）。你可以：

1. **臨時解決方案**：從 manifest.json 中移除 `icons` 欄位
2. **正式方案**：使用設計工具建立以下尺寸的圖標：
   - `icon16.png` (16x16)
   - `icon48.png` (48x48)
   - `icon128.png` (128x128)

   建議圖標設計：藍色相機/截圖符號 + 固定框線

## 使用方式

### 第一次使用

1. 點擊工具列的擴充套件圖示（或按 `Alt+Shift+S`）
2. 頁面出現圈選介面，拖曳滑鼠圈選要截圖的範圍
3. 按 `Enter` 確認（或 `Esc` 取消）
4. 立即完成截圖並複製到剪貼簿

### 之後使用

1. 在同網站點擊圖示或按 `Alt+Shift+S`
2. 直接截圖同一範圍 ✅

### 重新選擇範圍

- 按 `Alt+Shift+R` 或右鍵圖示選擇「重新選取範圍」

### 設定選項

右鍵圖示 → 選項，可設定：

- 範圍歸屬方式（同網域 vs 完整 URL）
- 自動儲存開關
- 儲存模式（下載資料夾 vs 指定資料夾）
- 圖片格式（PNG / JPEG）
- 命名規則

## 技術架構

- **Manifest V3**：符合最新 Chrome Extension 規範
- **Service Worker**：背景協調與權限管理
- **Content Script**：圈選 UI 與頁面互動
- **Offscreen Document**：Canvas 裁切、剪貼簿操作、File System Access
- **Storage API**：保存範圍設定與序號計數器
- **File System Access API**：進階資料夾寫入功能

## 檔案結構

```
webshutterCC/
├── manifest.json          # 擴充套件定義
├── sw.js                  # Service Worker（主邏輯）
├── content.js             # Content Script（圈選 UI）
├── content-styles.css     # 圈選介面樣式
├── offscreen.html         # Offscreen Document
├── offscreen.js           # Canvas 裁切/剪貼簿/FS
├── options.html           # 設定頁面
├── options.js             # 設定邏輯
└── README.md              # 本文件
```

## 已實作的 Spec 決策

1. **序號超過上限**：自動切換成 3 位數（01→99→100）
2. **DPI 變化偵測**：切換螢幕時提示重新選擇範圍
3. **Offscreen 生命週期**：保持 30 秒 idle 才關閉（提升連續截圖效能）
4. **FS Access 權限**：寫檔前先 `queryPermission()`，過期會提示重新授權
5. **Counter 清理**：自動清理 30 天前的過期序號記錄

## 待辦事項

- [ ] 建立正式圖標（16/48/128px）
- [ ] 完整測試流程（各種螢幕解析度、儲存模式）
- [ ] 錯誤處理優化（網路離線、權限被拒等邊界情況）
- [ ] 國際化支援（i18n）
- [ ] 上架 Chrome Web Store

## 授權

（待補充）

## 貢獻

歡迎提交 Issue 或 Pull Request！
