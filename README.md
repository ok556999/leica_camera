# Leica 相機介紹

個人非官方的靜態介紹站。本站與 Leica Camera AG 沒有從屬或合作關係，也不使用官方網站的版面或識別。

第一版只介紹 Leica Q3 43。名稱與特點清單直接讀取 `content/cameras/leica-q3-43/introduce.md`，頁面不做改寫。

## 本地預覽

```bash
python3 -m http.server 4173
```

開啟 `http://127.0.0.1:4173/`。資源路徑都是相對的（`./`），因此放在 GitHub Pages 專案站 `https://ok556999.github.io/leica_camera/` 時也能載入。

## GitHub Pages

這個帳號的 Pages 使用 GitHub Actions（`build_type: workflow`），推上 `main` 不會走內建的分支發佈。

`.github/workflows/pages.yml` 在推上 `main` 或手動執行時：

1. 把已經寫好的 `index.html`、`css/`、`js/`、`vendor/`、`assets/`、`content/` 複製到 `_site/`
2. 用 `actions/upload-pages-artifact` 與 `actions/deploy-pages` 發佈到 `github-pages` 環境

沒有打包或編譯步驟。網站直接伺服倉庫裡的這些檔案。Three.js 已放在 `vendor/three/`。

## 再加一台相機

在 `js/cameras.js` 的 `cameras` 陣列加一筆：六張正交產品照、一份 `introduce.md`，以及對應的 `views` 框選範圍。檢視器會依資料建立機身與鏡頭，不需要改畫面結構。第一版不要加入其他機種。

## 測試

```bash
npm install
npx playwright install chromium
npm test
npm run test:intro
```
