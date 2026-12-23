# 記帳 PWA（開源）

一個免安裝、免伺服器的記帳 Progressive Web App，設計給 iPhone「加入主畫面」使用。
純 HTML/CSS/JavaScript、零相依套件、無 build step，GitHub Pages 直接就能 host。
資料只存在裝置本機（localStorage），可匯出/匯入 JSON 備份或分享給 AI 助理分析。

## 功能（v1）

- **帳戶財產**：先設定各帳戶目前金額（圖示可自選：銀行、現金、信用卡、手機支付、證券；選銀行圖示會出現台灣銀行選單、選手機支付圖示會出現行動支付選單（LINE Pay、全支付、iPASS MONEY、街口支付、悠遊付等），皆可搜尋選擇，帳戶以各家 App 圖示的徽記形狀、黑金線條重繪的圖形標誌顯示（不嵌入商標圖檔）），首頁顯示總財產與各帳戶餘額；記帳（手動與自然語言）可選扣款／存款帳戶，餘額自動加減。
- **自然語言記帳**：輸入「午餐 120」「薪水 50000」「還貸款 5萬」直接入帳，關鍵字自動分類，錯了再改。
- **快速範本**：薪資、公費、房貸利息、ETF、信託自提、公司提撥、協助還款，一點入帳（金額在設定可改）。
- **四種交易類型**（不把所有錢都算支出）：
  - 收入：薪資 / 分紅 / 三節獎金 / 女友協助還款 / 投資收益
  - 支出：CWmoney 主分類（食品酒水、居家物業、行車交通、交流通訊、休閒娛樂、進修學習、人情往來、醫療保健、金融保險、其他雜項）＋ 房屋持有成本、公費、運動健身、訂閱服務、共同支出/代墊、房貸利息
  - 轉移（不算支出）：還一般貸款本金、存預備金、ETF 投入、持股信託自提
  - 公司提撥：獨立追蹤，不算收入
- **標籤**：必要/想要、專案標籤（旅遊 / 節日送禮 / 換房計畫）。
- **還款計畫追蹤**：一般貸款餘額與提前還款進度、預備金累積（每年目標）、持股信託自提＋公司提撥與年資比例（<2 年 20%、2–4 年 40%、4–6 年 80%、滿 6 年 100%）、分配建議（分紅先補預備金、超出還貸款；獎金全數還貸款）。
- **月報**：收入/支出/轉移、必要 vs 想要、支出分類排行、該月明細。
- **離線可用**：service worker 快取，加入主畫面後沒網路也能記。
- **JSON 匯出/匯入**：備份、換機、或把資料傳給 Muse 分析。

預設值是通用範例數字，不含任何個人資料；第一次使用請到「設定」改成自己的，或匯入自己的備份 JSON。個人備份檔（`bookkeeping-*.json`、`*.local.json`）已被 `.gitignore` 排除，請勿推上 GitHub。

v1 明確不做：發票載具同步、CWmoney 歷史資料匯入。

## 本機試用

任何靜態伺服器都可以（service worker 需要 http(s) 或 localhost）：

```bash
cd pwa
python3 -m http.server 8000
# 開 http://localhost:8000
```

## 部署到 GitHub Pages

1. 把這個資料夾推到 GitHub repo（例如 `bookkeeping-pwa`）。
2. Repo → Settings → Pages → Source 選 `main` 分支、根目錄（或 `/docs`，把檔案放進去）。
3. 等一兩分鐘，網址會是 `https://<帳號>.github.io/<repo>/`。
   所有路徑都是相對路徑，子路徑 hosting 沒問題。

## iPhone 加入主畫面

1. 用 Safari 開上面的網址。
2. 點「分享」→「加入主畫面」。
3. 之後從主畫面圖示開啟，全螢幕、離線可用。

注意：資料存在 Safari 的 localStorage。清除 Safari 網站資料會清掉紀錄，請定期匯出 JSON 備份。

## 資料模型

```jsonc
{
  "app": "bookkeeping-pwa",
  "version": 1,
  "settings": { "salary": 50000, "loanInitial": 1000000, "reserveTargetPerYear": 120000, "...": "..." },
  "entries": [
    {
      "id": "…", "date": "2027-01-31",
      "type": "expense",            // income | expense | transfer | company
      "category": "食品酒水",
      "amount": 120,
      "note": "午餐",
      "necessity": "必要",           // "" | 必要 | 想要
      "tags": ["旅遊"],
      "createdAt": 0
    }
  ]
}
```

## 檔案

| 檔案 | 說明 |
| --- | --- |
| `index.html` | 介面（首頁 / 記一筆 / 還款計畫 / 月報 / 設定） |
| `styles.css` | 樣式（手機優先、支援深色模式） |
| `app.js` | 全部邏輯：分類、自然語言解析、還款計畫、月報、匯出入 |
| `manifest.webmanifest` | PWA manifest（相對路徑） |
| `sw.js` | service worker 離線快取 |
| `icons/icon.svg` | App 圖示（SVG） |

## Roadmap

- v1（現在）：PWA 自用測試，驗證分類與還款計畫流程。
- 之後：依使用回饋增刪分類與功能；預算、異常提醒、圖表強化。
- 原生版：優化後以 Swift/SwiftUI 重寫上架 App Store，資料模型沿用本專案 JSON 格式方便搬遷；
  發票載具同步需申請財政部 AppID/APIKey 與固定 IP 後端，列為原生版後續評估。

## 授權

MIT，見 [LICENSE](LICENSE)。
