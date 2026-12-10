# 健身紀錄 gym-log

手機用的健身紀錄 PWA：記錄重訓與有氧、訓練部位與時間、連續達標週數、每月總結，還能輸出 IG 限動圖。

網址：https://antony910911.github.io/gym-log/

## 安裝到手機
- iPhone：用 Safari 打開網址 → 分享 →「加入主畫面」
- Android：用 Chrome 打開網址 → 選單 →「安裝應用程式」

## 資料
紀錄存在手機瀏覽器裡（localStorage），不會上傳。請定期在「設定 → 匯出備份檔」備份。

## 部署
- **Vercel**（主要）：在 Vercel 匯入這個 repo，Framework 選 Other、不需要 Build 指令。之後推到 `main` 會自動部署。快取設定在 `vercel.json`。
- **GitHub Pages**（備用）：推到 `main` 也會由 GitHub Actions 部署。

修改 `index.html` 後，把 `sw.js` 裡的 `CACHE` 版本號加一。App 會先用手機裡的版本秒開，新版在背景下載，下次打開就會換上。
