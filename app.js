"use strict";
/* 記帳 PWA v1 — 資料存 localStorage，可匯出/匯入 JSON。
   帳務模型四類：income 收入 / expense 支出 / transfer 轉移（不算支出）/ company 公司提撥（獨立追蹤）。 */

var STORAGE_KEY = "bookkeeping-pwa-v1";

var CATEGORIES = {
  expense: ["食品酒水", "居家物業", "行車交通", "交流通訊", "休閒娛樂", "進修學習",
    "人情往來", "醫療保健", "金融保險", "房屋持有成本", "公費", "運動健身",
    "訂閱服務", "共同支出/代墊", "房貸利息", "其他雜項"],
  income: ["薪資", "分紅", "三節獎金", "女友協助還款", "投資收益", "其他收入"],
  transfer: ["還一般貸款本金", "存預備金", "ETF投入", "持股信託自提", "帳戶轉帳", "其他轉移"],
  company: ["公司信託提撥"]
};
var TYPE_LABELS = { income: "收入", expense: "支出", transfer: "轉移", company: "公司提撥" };
var PROJECT_TAGS = ["旅遊", "節日送禮", "換房計畫"];

/* ---------- 金色線條圖示（inline SVG，離線可用） ---------- */
var ICON_PATHS = {
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
  pen: '<path d="M17 3l4 4L8 20l-5 1 1-5z"/><path d="M14.5 5.5l4 4"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="16.5" cy="15" r="1.1"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
  cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9.5h.01M18 14.5h.01"/>',
  smartphone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  piggy: '<path d="M5 11a7 6 0 0 1 13.4-1.6L20 8v4.5l-1.2 1A7 6 0 0 1 12 18c-3.9 0-7-3.1-7-7z"/><path d="M8 17.5V20M16 17.5V20"/><circle cx="15.5" cy="11" r=".6"/><path d="M10 5.5c1.2-.7 2.8-.7 4 0"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  utensils: '<path d="M7 3v8M4.5 3v4a2.5 2.5 0 0 0 5 0V3M7 11v10"/><path d="M17 3c-1.8 2-2.5 4.5-2.5 7 0 1.7 1 2.5 2.5 2.5V21M17 3v18"/>',
  building: '<rect x="5" y="3" width="14" height="18"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3"/>',
  car: '<path d="M4 16l1.6-6A2 2 0 0 1 7.5 8.5h9A2 2 0 0 1 18.4 10L20 16"/><rect x="3" y="16" width="18" height="4" rx="1"/><circle cx="7" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/>',
  chat: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>',
  ticket: '<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2.5 2.5 0 0 0 0-5z"/><path d="M13 6v2M13 11v2M13 16v2"/>',
  book: '<path d="M5 4h13a1 1 0 0 1 1 1v15H6a1 1 0 0 1-1-1z"/><path d="M5 16a1 1 0 0 1 1-1h13"/>',
  gift: '<rect x="3" y="8" width="18" height="4"/><path d="M5 12v9h14v-9M12 8v13"/><path d="M12 8c-4 0-5-1.6-5-3a2.3 2.3 0 0 1 4.6-.6C12.4 6 12 8 12 8zm0 0c4 0 5-1.6 5-3a2.3 2.3 0 0 0-4.6-.6C11.6 6 12 8 12 8z"/>',
  heart: '<path d="M12 20.5S4 15.5 4 9.8A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 8 3.8c0 5.7-8 10.7-8 10.7z"/><path d="M6.5 12h3l1.5-2.5 2 4 1.5-1.5h3"/>',
  shield: '<path d="M12 3l7 2.5V11c0 4.8-3 8.4-7 10-4-1.6-7-5.2-7-10V5.5z"/><path d="M9 11.5l2 2 4-4"/>',
  key: '<circle cx="8" cy="15" r="4.5"/><path d="M11.2 11.8L20 3M16 7l3 3M13.5 9.5l2 2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><path d="M16 5a3.5 3.5 0 0 1 0 6.6M18.5 15.4c1.4.8 2.3 2.3 2.6 4.6"/>',
  dumbbell: '<path d="M7 7v10M4 9.5v5M17 7v10M20 9.5v5M7 12h10"/>',
  repeat: '<path d="M17 3l3 3-3 3"/><path d="M20 6H8a4 4 0 0 0-4 4v1"/><path d="M7 21l-3-3 3-3"/><path d="M4 18h12a4 4 0 0 0 4-4v-1"/>',
  percent: '<path d="M18 5L6 19"/><circle cx="7.5" cy="7.5" r="2.8"/><circle cx="16.5" cy="16.5" r="2.8"/>',
  dots: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  briefcase: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V6a3 3 0 0 1 3-3h0a3 3 0 0 1 3 3v2M3 13h18"/>',
  trending: '<path d="M3 17l6-6 4 4 7-8"/><path d="M14 7h6v6"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  sprout: '<path d="M12 21v-8"/><path d="M12 13c0-4 3-6.5 8-6.5 0 5-2.5 8-8 6.5z"/><path d="M12 10C12 6.5 9.5 4.5 5 4.5c0 4.5 2.5 7 7 5.5z"/>',
  landmark: '<path d="M3 21h18M4 18h16M6 18v-7M10 18v-7M14 18v-7M18 18v-7M3 11l9-7 9 7z"/>',
  safe: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="12" r="3.5"/><path d="M12 8.5V6M12 18v-2.5M8.5 12H6M18 12h-2.5"/>',
  pie: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 2.5A9 9 0 0 1 21.5 9H15z"/>',
  arrows: '<path d="M4 7h13M13 3.5L16.5 7 13 10.5"/><path d="M20 17H7M11 13.5L7.5 17 11 20.5"/>',
  shuffle: '<path d="M3 6h4l10 12h4M3 18h4l2.5-3M14.5 9L17 6h4"/><path d="M18 3.5L21 6l-3 2.5M18 15.5L21 18l-3 2.5"/>',
  award: '<circle cx="12" cy="9" r="5.5"/><path d="M8.8 13.5L7 21l5-2.6L17 21l-1.8-7.5"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5"/><path d="M4 20h16"/>',
  upload: '<path d="M12 15V4M7 8l5-5 5 5"/><path d="M4 20h16"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
  plane: '<path d="M3 11l18-7-6 16-3.5-6.5z"/><path d="M11.5 13.5L21 4"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M15 9.2c-.7-1-1.8-1.4-3-1.4-1.7 0-3 .9-3 2.1 0 3 6 1.6 6 4.2 0 1.2-1.3 2.1-3 2.1-1.3 0-2.5-.5-3.2-1.5"/>',
  scale: '<path d="M12 4v16M6 20h12"/><path d="M12 6H5m7 0h7"/><path d="M5 6l-2.5 6a3.8 3.8 0 0 0 5 0zM19 6l-2.5 6a3.8 3.8 0 0 0 5 0z"/>'
};
var CATEGORY_ICONS = {
  "食品酒水": "utensils", "居家物業": "home", "行車交通": "car", "交流通訊": "chat",
  "休閒娛樂": "ticket", "進修學習": "book", "人情往來": "gift", "醫療保健": "heart",
  "金融保險": "shield", "房屋持有成本": "building", "公費": "users", "運動健身": "dumbbell",
  "訂閱服務": "repeat", "共同支出/代墊": "scale", "房貸利息": "percent", "其他雜項": "dots",
  "薪資": "briefcase", "分紅": "trending", "三節獎金": "gift", "女友協助還款": "heart",
  "投資收益": "sprout", "其他收入": "plus",
  "還一般貸款本金": "landmark", "存預備金": "safe", "ETF投入": "pie",
  "持股信託自提": "layers", "帳戶轉帳": "arrows", "其他轉移": "shuffle",
  "公司信託提撥": "award"
};
var TYPE_ICONS = { income: "trending", expense: "wallet", transfer: "arrows", company: "award" };
var TAG_ICONS = { "旅遊": "plane", "節日送禮": "gift", "換房計畫": "key" };
function icon(name, cls) {
  var body = ICON_PATHS[name] || ICON_PATHS.dots;
  return '<svg class="icon ' + (cls || "") + '" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' + body + "</svg>";
}
function categoryIcon(category, cls) { return icon(CATEGORY_ICONS[category] || "dots", cls); }

/* ---------- 帳戶圖示：依名稱自動推薦，使用者可自選 ---------- */
var ACCOUNT_ICON_OPTIONS = [
  ["landmark", "銀行"], ["wallet", "錢包"], ["cash", "現金"], ["card", "信用卡"],
  ["smartphone", "手機支付"], ["chart", "證券"], ["piggy", "存錢筒"], ["safe", "保險箱"]
];
function recommendAccountIcon(name) {
  var n = String(name || "").toLowerCase();
  if (/信用卡|credit/.test(n)) return "card";
  if (/證券|股票|投資|securities|broker/.test(n)) return "chart";
  if (/line\s?pay|支付|悠遊|一卡通|pay/.test(n)) return "smartphone";
  if (/現金|cash/.test(n)) return "cash";
  if (/銀行|郵局|農會|金庫|bank/.test(n)) return "landmark";
  return "wallet";
}
function accountIconName(account) {
  if (account && account.icon && ICON_PATHS[account.icon]) return account.icon;
  return recommendAccountIcon(account && account.name);
}

/* 台灣銀行清單：[id, 名稱, 搜尋關鍵字]。徽章圖形見 BANK_MARKS：
   原創幾何圖形標誌（黑金線條風），不使用各銀行商標圖檔、不用文字，離線可用。 */
var TAIWAN_BANKS = [
  ["bot", "臺灣銀行", "台灣銀行 台銀 bot"],
  ["landbank", "土地銀行", "土銀 land bank"],
  ["tcb", "合庫銀行", "合庫 合作金庫 合作金庫銀行 tcb"],
  ["firstbank", "第一銀行", "一銀 第一商銀 first"],
  ["hncb", "華南銀行", "華銀 華南商銀 hncb"],
  ["chb", "彰化銀行", "彰銀 chb"],
  ["scsb", "上海商業儲蓄銀行", "上海商銀 上銀 scsb"],
  ["fubon", "台北富邦銀行", "富邦 北富邦 fubon"],
  ["cathay", "國泰世華銀行", "國泰 cathay"],
  ["bok", "高雄銀行", "高銀 bok"],
  ["megabank", "兆豐銀行", "兆豐商銀 mega"],
  ["citibank", "花旗銀行（台灣）", "花旗 citi citibank"],
  ["obank", "王道銀行", "王道 o-bank obank"],
  ["tbb", "台灣中小企業銀行", "台灣企銀 企銀 tbb"],
  ["sc", "渣打銀行（台灣）", "渣打 standard chartered"],
  ["tcbbank", "台中銀行", "台中商銀 tcbbank"],
  ["ktb", "京城銀行", "京城 ktb"],
  ["hsbc", "匯豐銀行（台灣）", "匯豐 hsbc"],
  ["mizuho", "瑞穗銀行", "瑞穗 mizuho"],
  ["boa", "美國銀行", "美銀 bank of america boa"],
  ["bnp", "法國巴黎銀行", "法巴 bnp paribas"],
  ["bbl", "泰國盤谷銀行", "盤谷 bangkok bank"],
  ["metrobank", "菲律賓首都銀行", "首都 metrobank"],
  ["sbi", "印度國家銀行", "印度 sbi"],
  ["skbank", "新光銀行", "新光 skbank"],
  ["sunnybank", "陽信銀行", "陽信 sunny"],
  ["cota", "三信商業銀行", "三信 cota"],
  ["bop", "板信商業銀行", "板信 bop"],
  ["hwatai", "華泰銀行", "華泰 hwatai"],
  ["taipeistar", "瑞興銀行", "瑞興 taipei star"],
  ["ubot", "聯邦銀行", "聯邦 ubot"],
  ["feib", "遠東國際商業銀行", "遠東商銀 feib"],
  ["yuantabank", "元大銀行", "元大 yuanta"],
  ["sinopac", "永豐銀行", "永豐 sinopac"],
  ["esun", "玉山銀行", "玉山 esun e.sun"],
  ["kgibank", "凱基銀行", "凱基 kgi"],
  ["dbs", "星展銀行（台灣）", "星展 dbs"],
  ["taishin", "台新銀行", "台新 taishin richart"],
  ["entie", "安泰銀行", "安泰 entie"],
  ["ctbc", "中國信託銀行", "中信 中國信託 ctbc"],
  ["nextbank", "將來銀行", "將來 next bank"],
  ["linebank", "LINE Bank（連線商業銀行）", "line bank 連線"],
  ["rakuten", "樂天國際商業銀行", "樂天 rakuten"],
  ["eximbank", "中國輸出入銀行", "輸出入 exim"],
  ["agribank", "全國農業金庫", "農業金庫 agribank"],
  ["post", "郵局（中華郵政）", "郵局 中華郵政 post"],
  ["farmers", "農會／漁會", "農會 漁會 信用部"],
  ["creditunion", "信用合作社", "信合社 信用合作社"]
];
/* 每家銀行一個原創圖形標誌（inline SVG，24x24，金色描邊）：
   形狀語言呼應各家常見的標誌母題（山峰、大樹、六角形、弧形、錢幣、
   飛鳥等通用圖形），以黑金線條重新繪製，非描摹各銀行商標圖檔、不用文字。 */
var BANK_MARKS = {
  bot: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5.8"/><path d="M12 8.2L14.6 12 12 15.8 9.4 12z"/><circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none"/>',
  landbank: '<circle cx="12" cy="7" r="2.2"/><path d="M3 14a9 6.5 0 0 1 18 0"/><path d="M3 14h18M5.5 18.5h13M8 14l-1.8 4.5M12 14v4.5M16 14l1.8 4.5"/>',
  tcb: '<circle cx="8.8" cy="12" r="5.8"/><circle cx="15.2" cy="12" r="5.8"/><path d="M12 9.2L13.8 12 12 14.8 10.2 12z"/>',
  firstbank: '<path d="M12 3l5.5 7H14v8h-4v-8H6.5z"/><path d="M5 21h14"/>',
  hncb: '<circle cx="12" cy="6.8" r="3"/><circle cx="16.9" cy="10.4" r="3"/><circle cx="15" cy="16.2" r="3"/><circle cx="9" cy="16.2" r="3"/><circle cx="7.1" cy="10.4" r="3"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>',
  chb: '<circle cx="12" cy="6.5" r="2"/><path d="M3 17a9 7.5 0 0 1 18 0"/><path d="M3 17h18M6.5 17v3.5M12 14.8v5.7M17.5 17v3.5"/>',
  scsb: '<path d="M15.5 3c-6.5 3 6.5 6 0 9s6.5 6 0 9"/><path d="M8.5 3c-6.5 3 6.5 6 0 9s6.5 6 0 9" opacity=".5"/>',
  fubon: '<path d="M5 5h14v14H8.5V9.5h7v6h-4"/>',
  cathay: '<path d="M12 13V21M12 16l-3.5-3M12 15l3.5-3.5"/><path d="M7 11a4 4 0 0 1 1-7.8A5 5 0 0 1 17.5 5 4.2 4.2 0 0 1 17 11.5c-3.4 1.6-6.6 1.4-10-.5z"/><path d="M6 21h12"/>',
  bok: '<path d="M12 3v12M12 4.5l6.5 8H12M12 7.5L7 12.5h5"/><path d="M4.5 16.5h15l-2 3h-11z"/><path d="M4 21.5c2.7-1.6 5.3-1.6 8 0s5.3 1.6 8 0"/>',
  megabank: '<path d="M2.5 19L7.5 5.5 12 13.5l4.5-8L21.5 19"/><path d="M2.5 19h19"/>',
  citibank: '<path d="M3 14.5a9.5 9.5 0 0 1 19 0"/><path d="M6.5 14.5a5.5 5.5 0 0 1 11 0"/><path d="M3 19h18"/>',
  obank: '<path d="M18.8 7.2A8.2 8.2 0 1 0 20.2 13.5"/><circle cx="18.6" cy="4.8" r="1.9"/>',
  tbb: '<path d="M3.5 8.5L12 3.5l8.5 5z"/><path d="M6 11v7M10 11v7M14 11v7M18 11v7M4 20.5h16"/>',
  sc: '<ellipse cx="9" cy="12" rx="5.5" ry="7" transform="rotate(-35 9 12)"/><ellipse cx="15" cy="12" rx="5.5" ry="7" transform="rotate(35 15 12)"/>',
  tcbbank: '<path d="M4 20V11h4v9M8 20V5.5h5V20M13 20v-7.5h4V20M17 20V9h3v11"/><path d="M3 20h18"/><circle cx="10.5" cy="9" r="0.9" fill="currentColor" stroke="none"/>',
  ktb: '<path d="M4 20V7h3V4.5h3V7h4V4.5h3V7h3v13"/><path d="M9.5 20v-4.5a2.5 2.5 0 0 1 5 0V20M3 20h18"/>',
  hsbc: '<path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z"/><path d="M12 3v18M4.2 7.5L19.8 16.5M19.8 7.5L4.2 16.5"/>',
  mizuho: '<path d="M12 21V10"/><path d="M12 10c-3.2 0-5.2-2.2-5.7-5.5C9.7 4.8 12 6.8 12 10zm0 0c3.2 0 5.2-2.2 5.7-5.5C14.3 4.8 12 6.8 12 10zm0 5.5c-3.2 0-5.2-2.2-5.7-5.5C9.7 10.3 12 12.3 12 15.5zm0 0c3.2 0 5.2-2.2 5.7-5.5C14.3 10.3 12 12.3 12 15.5z"/>',
  boa: '<path d="M5 3v18"/><path d="M5 4.5c4-2 7 1.5 11 0v4c-4 1.5-7-2-11 0z"/><path d="M5 11c4-2 7 1.5 11 0v4c-4 1.5-7-2-11 0z"/><path d="M5 17.5c4-2 7 1.5 11 0"/>',
  bnp: '<path d="M8 4l.9 2.6L11.5 7.5 8.9 8.4 8 11l-.9-2.6L4.5 7.5l2.6-.9z"/><path d="M16 4l.9 2.6 2.6.9-2.6.9L16 11l-.9-2.6-2.6-.9 2.6-.9z"/><path d="M8 13l.9 2.6 2.6.9-2.6.9L8 20l-.9-2.6-2.6-.9 2.6-.9z"/><path d="M16 13l.9 2.6 2.6.9-2.6.9L16 20l-.9-2.6-2.6-.9 2.6-.9z"/>',
  bbl: '<path d="M12 17.5c-2.2-3.2-2.2-7.5 0-11 2.2 3.5 2.2 7.8 0 11z"/><path d="M12 17.5C7.8 17 4.6 14.2 3.5 10c4.2.2 7.4 3 8.5 7.5zm0 0c4.2-.5 7.4-3.3 8.5-7.5-4.2.2-7.4 3-8.5 7.5z"/><path d="M5 20.5h14"/>',
  metrobank: '<path d="M4 20V6l8 7 8-7v14"/><path d="M4 20h16"/>',
  sbi: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.4"/><path d="M12 14.4v6.1"/>',
  skbank: '<path d="M5.5 17a6.5 6.5 0 0 1 13 0"/><path d="M12 6V3M6.2 8.2L4.3 6M17.8 8.2L19.7 6M3.8 13H2M22 13h-1.8"/><path d="M3 17h18M6.5 20.5h11"/>',
  sunnybank: '<path d="M6 17.5a6 6 0 0 1 12 0"/><path d="M12 6.5V3.5M5.4 9.4L3.6 7.2M18.6 9.4l1.8-2.2"/><path d="M2.5 17.5h19M6 21h12"/>',
  cota: '<circle cx="8.2" cy="8.5" r="4.3"/><circle cx="15.8" cy="8.5" r="4.3"/><circle cx="12" cy="15.3" r="4.3"/>',
  bop: '<rect x="4.5" y="4.5" width="11" height="11"/><rect x="8.5" y="8.5" width="11" height="11" transform="rotate(45 14 14)"/>',
  hwatai: '<circle cx="12" cy="12" r="2.6"/><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5M20.5 12a8.5 8.5 0 0 1-8.5 8.5M12 20.5A8.5 8.5 0 0 1 3.5 12M3.5 12A8.5 8.5 0 0 1 12 3.5"/>',
  taipeistar: '<circle cx="12" cy="12" r="8.5"/><path d="M12 6.8l1.6 3.4 3.7.5-2.7 2.6.7 3.7-3.3-1.8-3.3 1.8.7-3.7-2.7-2.6 3.7-.5z"/>',
  ubot: '<rect x="2.8" y="9" width="10.5" height="6" rx="3" transform="rotate(-32 8 12)"/><rect x="10.7" y="9" width="10.5" height="6" rx="3" transform="rotate(-32 16 12)"/>',
  feib: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M5 7.5h14M5 16.5h14M12 3.5c3 2.4 3 14.6 0 17-3-2.4-3-14.6 0-17z"/>',
  yuantabank: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="6.2"/><rect x="9.2" y="9.2" width="5.6" height="5.6"/>',
  sinopac: '<path d="M17.5 5.5c-4.5-2.5-10 .5-9.5 4.5.4 3.4 5 3.2 7.5 4.8 2 1.3 1.8 4-1 5.2"/><path d="M6.5 18.5c4.5 2.5 10-.5 9.5-4.5-.4-3.4-5-3.2-7.5-4.8-2-1.3-1.8-4 1-5.2" opacity=".55"/>',
  esun: '<path d="M2.5 19.5L10 6l3.2 4.6L16 7l5.5 12.5z"/><path d="M7.8 10.2L10 12l2.2-1.8M14.2 9.8L16 11.2l1.8-1.4"/>',
  kgibank: '<path d="M12 4l8.5 15.5h-17z"/><path d="M12 10l3.8 7H8.2z"/>',
  dbs: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 7l1.3 3.7L17 12l-3.7 1.3L12 17l-1.3-3.7L7 12l3.7-1.3z"/>',
  taishin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a4.25 4.25 0 0 1 0 8.5 4.25 4.25 0 0 0 0 8.5"/><circle cx="12" cy="7.7" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="16.3" r="1" fill="currentColor" stroke="none"/>',
  entie: '<path d="M12 3l7 2.5V11c0 4.8-3 8.4-7 10-4-1.6-7-5.2-7-10V5.5z"/><path d="M9 9v6M12 8v7.5M15 9v6"/>',
  ctbc: '<path d="M18.5 6.5A8 8 0 1 0 18.5 17.5"/><path d="M16.8 9A5 5 0 1 0 16.8 15"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>',
  nextbank: '<path d="M4.5 5l7 7-7 7M11.5 5l7 7-7 7"/>',
  linebank: '<path d="M4 4.5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H9.5L4 20z"/><circle cx="8.3" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15.7" cy="10" r="1" fill="currentColor" stroke="none"/>',
  rakuten: '<circle cx="11" cy="13.5" r="6"/><path d="M3.5 10.5a10.5 10.5 0 0 1 15-5.5"/><circle cx="20" cy="4.5" r="1.5"/>',
  eximbank: '<path d="M12 13V4M8.8 7L12 3.8 15.2 7"/><path d="M4 14.5h16l-2.2 3.5H6.2z"/><path d="M4 21c2.7-1.6 5.3-1.6 8 0s5.3 1.6 8 0"/>',
  agribank: '<path d="M12 20.5v-7"/><path d="M12 13.5c0-3.8 2.7-6 7.5-6 0 4.8-2.7 7.5-7.5 6zm0-3.2C12 7 9.7 5 5 5c0 4.3 2.4 6.8 7 5.3z"/><path d="M4 20.5h16"/>',
  post: '<path d="M2.5 15.5c5-1 8.5-4 10.5-9.5 1 3.5.5 6.5-1.5 9 3-.5 6-2.5 8-5.5-.5 5.5-4 9.5-9.5 10.5-2.8.5-5.5-.8-7.5-4.5z"/><circle cx="17.8" cy="5.2" r="1.3"/>',
  farmers: '<path d="M12 21v-9.5"/><path d="M12 11.5c-2.7-.3-4.3-2.2-4.6-5.2 2.8.3 4.6 2.2 4.6 5.2zm0 0c2.7-.3 4.3-2.2 4.6-5.2-2.8.3-4.6 2.2-4.6 5.2zm0-5C9.8 6 9.1 4 9.4 1.8c2.2.9 3.1 2.7 2.6 4.7zm0 0c2.2-.5 2.9-2.5 2.6-4.7-2.2.9-3.1 2.7-2.6 4.7z"/>',
  creditunion: '<circle cx="12" cy="8" r="3.2"/><path d="M3.5 13.5c2.5 4 5.5 6 8.5 6s6-2 8.5-6"/><path d="M6 20.5h12"/>'
};
function bankMarkSVG(bankId) {
  var body = BANK_MARKS[bankId] || BANK_MARKS.bot;
  return '<svg class="bank-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    body + "</svg>";
}
function bankById(id) {
  return TAIWAN_BANKS.find(function (b) { return b[0] === id; }) || null;
}
function bankBadgeHTML(bank, small) {
  if (!bank) return "";
  return '<span class="bank-badge' + (small ? " small" : "") + '" aria-hidden="true">' +
    bankMarkSVG(bank[0]) + "</span>";
}
/* 帳戶徽章：選了銀行顯示該銀行的原創圖形標誌，否則顯示帳戶圖示 */
function accountBadgeHTML(account, small) {
  var bank = account && account.bank ? bankById(account.bank) : null;
  if (bank) return bankBadgeHTML(bank, small);
  return icon(accountIconName(account));
}

function normalizeAccounts(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(function (a) { return a && typeof a.name === "string" && a.name.trim(); })
    .map(function (a) {
      return {
        id: a.id || uid(),
        name: a.name.trim(),
        initialBalance: Number(a.initialBalance) || 0,
        icon: (a.icon && ICON_PATHS[a.icon]) ? a.icon : recommendAccountIcon(a.name),
        bank: (a.bank && bankById(a.bank)) ? a.bank : ""
      };
    });
}


/* 關鍵字 → [type, category]，自然語言自動分類用（順序即優先序） */
var KEYWORD_RULES = [
  /* 先攔「送女友禮物」這類支出，避免被下面的「女友」誤判成協助還款收入 */
  [["女友生日", "女友禮物", "送女友", "請女友"], "expense", "人情往來"],
  [["薪水", "薪資", "工資"], "income", "薪資"],
  [["分紅", "紅利"], "income", "分紅"],
  [["三節", "獎金", "年終"], "income", "三節獎金"],
  [["女友", "協助還款"], "income", "女友協助還款"],
  [["股息", "配息", "利息收入"], "income", "投資收益"],
  [["還貸款", "還本金", "提前還款", "還一般貸款"], "transfer", "還一般貸款本金"],
  [["預備金"], "transfer", "存預備金"],
  [["etf", "0050", "006208"], "transfer", "ETF投入"],
  [["信託自提", "持股信託"], "transfer", "持股信託自提"],
  [["公司提撥", "公提"], "company", "公司信託提撥"],
  [["房貸利息", "貸款利息"], "expense", "房貸利息"],
  [["公費"], "expense", "公費"],
  [["管理費", "房屋稅", "地價稅", "修繕", "水電", "瓦斯"], "expense", "房屋持有成本"],
  [["午餐", "晚餐", "早餐", "便當", "咖啡", "飲料", "餐", "吃", "超商", "便利商店", "外送", "酒"], "expense", "食品酒水"],
  [["捷運", "公車", "高鐵", "台鐵", "計程車", "uber", "加油", "停車", "悠遊卡"], "expense", "行車交通"],
  [["手機費", "電信", "網路費", "電話費"], "expense", "交流通訊"],
  [["羽球", "羽毛球", "健身", "球場", "運動", "穿線", "球拍"], "expense", "運動健身"],
  [["訂閱", "netflix", "spotify", "youtube", "icloud", "串流"], "expense", "訂閱服務"],
  [["電影", "遊戲", "唱歌", "ktv", "展覽", "娛樂"], "expense", "休閒娛樂"],
  [["課程", "書", "學費", "進修", "講座"], "expense", "進修學習"],
  [["紅包", "禮物", "請客", "人情", "喜酒"], "expense", "人情往來"],
  [["看醫生", "診所", "藥", "牙醫", "醫療", "健檢"], "expense", "醫療保健"],
  [["保險", "保費", "手續費"], "expense", "金融保險"],
  [["代墊", "先付", "分攤"], "expense", "共同支出/代墊"],
  [["日用品", "衛生紙", "清潔", "家具", "家電"], "expense", "居家物業"]
];

/* 通用範例值（開源版不放任何個人數字）；第一次使用請到「設定」改成自己的，
   或匯入自己的備份 JSON。個人備份檔已被 .gitignore 排除，不要推上 GitHub。 */
var DEFAULT_SETTINGS = {
  salary: 50000,
  household: 5000,
  etf: 5000,
  trustOwn: 10000,
  trustCompany: 5000,
  partner: 5000,
  mortgageInterest: 15000,
  loanInitial: 1000000,
  reserveTargetPerYear: 120000,
  trustStartDate: "2026-01-01"
};

var state = loadState();

function loadState() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.entries)) {
        parsed.settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {});
        parsed.accounts = normalizeAccounts(parsed.accounts);
        if (!parsed.accounts.some(function (a) { return a.id === parsed.defaultAccountId; })) {
          parsed.defaultAccountId = parsed.accounts.length ? parsed.accounts[0].id : "";
        }
        return parsed;
      }
    }
  } catch (e) { /* 損壞則用預設 */ }
  return { entries: [], accounts: [], defaultAccountId: "", settings: Object.assign({}, DEFAULT_SETTINGS) };
}
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function todayStr(d) {
  d = d || new Date();
  var m = String(d.getMonth() + 1).padStart(2, "0");
  var day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
}
function monthStr(d) { return todayStr(d).slice(0, 7); }
function fmt(n) {
  return "NT$" + Math.round(n).toLocaleString("zh-TW");
}
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function sum(entries, type, category) {
  return entries.reduce(function (acc, e) {
    if (type && e.type !== type) return acc;
    if (category && e.category !== category) return acc;
    return acc + (Number(e.amount) || 0);
  }, 0);
}
function entriesInMonth(ym) {
  return state.entries.filter(function (e) { return e.date && e.date.slice(0, 7) === ym; });
}
function sortedEntries(list) {
  return list.slice().sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

function defaultAccountId() {
  if (state.accounts.some(function (a) { return a.id === state.defaultAccountId; })) {
    return state.defaultAccountId;
  }
  return state.accounts.length ? state.accounts[0].id : "";
}
function accountById(id) {
  return state.accounts.find(function (a) { return a.id === id; }) || null;
}
/* 餘額影響：收入加、支出與轉移（錢離開帳戶）減、公司提撥不影響現金帳戶 */
function entryAccountEffect(e) {
  var amount = Number(e.amount) || 0;
  if (e.type === "income") return amount;
  if (e.type === "expense" || e.type === "transfer") return -amount;
  return 0;
}
function accountBalance(account, entries) {
  entries = entries || state.entries;
  return (Number(account.initialBalance) || 0) + entries.reduce(function (acc, e) {
    return acc + (e.accountId === account.id ? entryAccountEffect(e) : 0);
  }, 0);
}
function totalAssets() {
  return state.accounts.reduce(function (acc, a) { return acc + accountBalance(a); }, 0);
}

function addEntry(data) {
  var accountId = data.accountId !== undefined ? data.accountId
    : (data.type === "company" ? "" : defaultAccountId());
  if (accountId && !accountById(accountId)) accountId = "";
  var entry = {
    id: uid(),
    date: data.date || todayStr(),
    type: data.type,
    category: data.category,
    amount: Number(data.amount) || 0,
    note: data.note || "",
    necessity: data.necessity || "",
    tags: data.tags || [],
    accountId: accountId,
    createdAt: Date.now()
  };
  if (accountId) state.defaultAccountId = accountId;
  state.entries.push(entry);
  saveState();
  renderAll();
  return entry;
}

/* ---------- 自然語言解析 ---------- */
function parseNaturalLanguage(text) {
  var raw = String(text || "").trim();
  if (!raw) return null;
  /* 金額取最後一個數字，避免「12/18 午餐 120」「買2杯咖啡 120」抓到日期或數量 */
  var cleaned = raw.replace(/,/g, "");
  var matches = Array.from(cleaned.matchAll(/(\d+(?:\.\d+)?)\s*(萬|千|k|K)?/g));
  var amountMatch = matches.length ? matches[matches.length - 1] : null;
  if (!amountMatch) return null;
  var amount = parseFloat(amountMatch[1]);
  if (amountMatch[2] === "萬") amount *= 10000;
  else if (amountMatch[2] === "千" || amountMatch[2] === "k" || amountMatch[2] === "K") amount *= 1000;
  if (!(amount > 0)) return null;

  var lower = raw.toLowerCase();
  var type = "expense", category = "其他雜項";
  for (var i = 0; i < KEYWORD_RULES.length; i++) {
    var rule = KEYWORD_RULES[i];
    var hit = rule[0].some(function (kw) { return lower.indexOf(kw.toLowerCase()) !== -1; });
    if (hit) { type = rule[1]; category = rule[2]; break; }
  }
  var note = raw.replace(amountMatch[0], "").trim();
  return { type: type, category: category, amount: amount, note: note || category };
}

/* ---------- 範本 ---------- */
function templates() {
  var s = state.settings;
  return [
    { label: "薪資 " + fmt(s.salary), type: "income", category: "薪資", amount: s.salary },
    { label: "公費 " + fmt(s.household), type: "expense", category: "公費", amount: s.household },
    { label: "房貸利息 " + fmt(s.mortgageInterest), type: "expense", category: "房貸利息", amount: s.mortgageInterest },
    { label: "ETF " + fmt(s.etf), type: "transfer", category: "ETF投入", amount: s.etf },
    { label: "信託自提 " + fmt(s.trustOwn), type: "transfer", category: "持股信託自提", amount: s.trustOwn },
    { label: "公司提撥 " + fmt(s.trustCompany), type: "company", category: "公司信託提撥", amount: s.trustCompany },
    { label: "女友協助 " + fmt(s.partner), type: "income", category: "女友協助還款", amount: s.partner }
  ];
}

/* ---------- 還款計畫計算 ---------- */
function vestingPercent(trustStartDate, now) {
  var start = new Date(trustStartDate + "T00:00:00");
  if (isNaN(start)) return 0;
  var months = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (now.getDate() < start.getDate()) months -= 1;
  if (months < 0) return 0; /* 尚未開始參加 */
  if (months < 24) return 20;
  if (months < 48) return 40;
  if (months < 72) return 80;
  return 100;
}
function planStats(now) {
  now = now || new Date();
  var s = state.settings;
  /* 女友協助還款依計畫直接沖一般貸款，自動計入已還本金，不要再另外記一筆轉移 */
  var repaid = sum(state.entries, "transfer", "還一般貸款本金")
    + sum(state.entries, "income", "女友協助還款");
  var loanBalance = Math.max(0, s.loanInitial - repaid);
  var reserveTotal = sum(state.entries, "transfer", "存預備金");
  var year = String(now.getFullYear());
  var reserveThisYear = state.entries.reduce(function (acc, e) {
    return acc + (e.type === "transfer" && e.category === "存預備金" && e.date.slice(0, 4) === year
      ? Number(e.amount) || 0 : 0);
  }, 0);
  var trustOwn = sum(state.entries, "transfer", "持股信託自提");
  var trustCompany = sum(state.entries, "company", "公司信託提撥");
  var vest = vestingPercent(s.trustStartDate, now);
  return {
    repaid: repaid, loanBalance: loanBalance,
    reserveTotal: reserveTotal, reserveThisYear: reserveThisYear,
    reserveRemainingThisYear: Math.max(0, s.reserveTargetPerYear - reserveThisYear),
    trustOwn: trustOwn, trustCompany: trustCompany, vesting: vest,
    trustVestedValue: trustOwn + trustCompany * vest / 100
  };
}

/* ---------- 畫面渲染 ---------- */
function entryListItem(e) {
  var sign = e.type === "income" ? "+" : (e.type === "expense" ? "−" : "");
  var cls = e.type === "income" ? "income" : (e.type === "expense" ? "expense" : "");
  var sub = [e.date, TYPE_LABELS[e.type] + "・" + e.category];
  var acct = e.accountId ? accountById(e.accountId) : null;
  if (acct) sub.push(acct.name);
  if (e.necessity) sub.push(e.necessity);
  if (e.tags && e.tags.length) sub.push(e.tags.join("、"));
  return '<li><span class="entry-icon">' + categoryIcon(e.category) + '</span><div class="entry-main">' +
    '<div class="entry-title">' + esc(e.note || e.category) + "</div>" +
    '<div class="entry-sub">' + esc(sub.join("　")) + "</div></div>" +
    '<span class="entry-amount ' + cls + '">' + sign + fmt(e.amount) + "</span>" +
    '<span class="entry-actions">' +
    '<button data-action="edit" data-id="' + e.id + '" title="編輯" aria-label="編輯">' + icon("pen") + '</button>' +
    '<button data-action="delete" data-id="' + e.id + '" title="刪除" aria-label="刪除">' + icon("trash") + '</button>' +
    "</span></li>";
}

function accountRow(a, withActions) {
  var balance = accountBalance(a);
  var sub = balance !== (Number(a.initialBalance) || 0)
    ? '<div class="entry-sub">起始 ' + fmt(a.initialBalance) + "</div>" : "";
  var actions = withActions
    ? '<span class="entry-actions">' +
      '<button data-account-action="edit" data-id="' + a.id + '" title="編輯" aria-label="編輯帳戶">' + icon("pen") + "</button>" +
      '<button data-account-action="delete" data-id="' + a.id + '" title="刪除" aria-label="刪除帳戶">' + icon("trash") + "</button></span>"
    : "";
  var isBank = !!(a.bank && bankById(a.bank));
  var amountText = isBank
    ? Math.round(balance).toLocaleString("zh-TW") : fmt(balance);
  return '<li><span class="entry-icon">' + accountBadgeHTML(a) + '</span>' +
    '<div class="entry-main"><div class="entry-title">' + esc(a.name) +
    (isBank ? "：" : "") + "</div>" + sub + "</div>" +
    '<span class="entry-amount' + (balance < 0 ? " expense" : "") + '">' + amountText + "</span>" +
    actions + "</li>";
}
function renderAssets() {
  var has = state.accounts.length > 0;
  document.getElementById("assets-empty").hidden = has;
  document.getElementById("assets-content").hidden = !has;
  document.getElementById("assets-total").textContent = fmt(totalAssets());
  document.getElementById("assets-list").innerHTML =
    state.accounts.map(function (a) { return accountRow(a, false); }).join("");
}
function renderAccounts() {
  document.getElementById("accounts-total").textContent = fmt(totalAssets());
  document.getElementById("accounts-list").innerHTML =
    state.accounts.map(function (a) { return accountRow(a, true); }).join("");
  document.getElementById("accounts-empty").hidden = state.accounts.length > 0;
  renderAccountGrid();
}
/* 記一筆表單的帳戶選擇 chips */
function renderAccountGrid(selected) {
  var grid = document.getElementById("f-account-grid");
  if (!grid) return;
  if (selected === undefined) selected = document.getElementById("f-account").value;
  if (selected && !accountById(selected)) selected = "";
  if (!selected && state.accounts.length && !document.getElementById("f-id").value) {
    selected = defaultAccountId();
  }
  document.getElementById("f-account").value = selected || "";
  document.getElementById("f-account-hint").hidden = state.accounts.length > 0;
  grid.innerHTML = "";
  state.accounts.forEach(function (a) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (a.id === selected ? " selected" : "");
    btn.innerHTML = accountBadgeHTML(a, true) + "<span>" + esc(a.name) + "</span>";
    btn.setAttribute("aria-pressed", a.id === selected ? "true" : "false");
    btn.addEventListener("click", function () { renderAccountGrid(a.id); });
    grid.appendChild(btn);
  });
  var none = document.createElement("button");
  none.type = "button";
  none.className = "chip" + (!selected ? " selected" : "");
  none.innerHTML = icon("dots") + "<span>不指定</span>";
  none.setAttribute("aria-pressed", !selected ? "true" : "false");
  none.addEventListener("click", function () { renderAccountGrid(""); });
  grid.appendChild(none);
}
function syncAccountFieldVisibility() {
  var type = document.getElementById("f-type").value;
  document.getElementById("f-account-field").hidden = type === "company";
}
/* 新增/編輯帳戶的圖示選擇器 */
var accountIconManual = false;
function syncBankFieldVisibility() {
  var isBank = document.getElementById("a-icon").value === "landmark";
  document.getElementById("a-bank-field").hidden = !isBank;
  if (isBank) renderBankSelector(document.getElementById("a-bank-search").value);
}
function renderBankSelector(filter) {
  var q = String(filter || "").trim().toLowerCase();
  var selected = document.getElementById("a-bank").value;
  var list = document.getElementById("a-bank-list");
  list.innerHTML = "";
  var shown = 0;
  TAIWAN_BANKS.forEach(function (bank) {
    var hay = (bank[1] + " " + bank[2]).toLowerCase();
    if (q && hay.indexOf(q) === -1) return;
    shown++;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bank-option" + (bank[0] === selected ? " selected" : "");
    btn.setAttribute("role", "option");
    btn.setAttribute("aria-selected", bank[0] === selected ? "true" : "false");
    btn.innerHTML = bankBadgeHTML(bank) + "<span>" + esc(bank[1]) + "</span>";
    btn.addEventListener("click", function () { selectBank(bank[0]); });
    list.appendChild(btn);
  });
  document.getElementById("a-bank-empty").hidden = shown > 0;
}
function selectBank(bankId) {
  var bank = bankById(bankId);
  if (!bank) return;
  var prev = bankById(document.getElementById("a-bank").value);
  document.getElementById("a-bank").value = bankId;
  accountIconManual = true;
  document.getElementById("a-icon").value = "landmark";
  /* 名稱自動帶入銀行名；已有自訂後綴（如「銀行名-薪轉」）換銀行時保留後綴 */
  var nameInput = document.getElementById("a-name");
  var current = nameInput.value.trim();
  if (!current || TAIWAN_BANKS.some(function (b) { return b[1] === current; })) {
    nameInput.value = bank[1];
  } else if (prev && current.indexOf(prev[1]) === 0) {
    nameInput.value = bank[1] + current.slice(prev[1].length);
  }
  renderAccountIconGrid("landmark");
}
function renderAccountIconGrid(selected) {
  if (selected) document.getElementById("a-icon").value = selected;
  var current = document.getElementById("a-icon").value;
  var grid = document.getElementById("a-icon-grid");
  grid.innerHTML = "";
  ACCOUNT_ICON_OPTIONS.forEach(function (opt) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cat-chip" + (opt[0] === current ? " selected" : "");
    btn.innerHTML = icon(opt[0]) + "<span>" + opt[1] + "</span>";
    btn.setAttribute("aria-pressed", opt[0] === current ? "true" : "false");
    btn.addEventListener("click", function () {
      accountIconManual = true;
      if (opt[0] !== "landmark") document.getElementById("a-bank").value = "";
      renderAccountIconGrid(opt[0]);
    });
    grid.appendChild(btn);
  });
  syncBankFieldVisibility();
}
function resetAccountForm() {
  document.getElementById("account-form").reset();
  document.getElementById("a-id").value = "";
  document.getElementById("a-bank").value = "";
  document.getElementById("a-bank-search").value = "";
  accountIconManual = false;
  renderAccountIconGrid("wallet");
  document.getElementById("account-form-title").textContent = "新增帳戶";
  document.getElementById("a-submit").textContent = "新增帳戶";
  document.getElementById("a-cancel").hidden = true;
}
function editAccount(id) {
  var a = accountById(id);
  if (!a) return;
  switchTab("settings");
  document.getElementById("a-id").value = a.id;
  document.getElementById("a-name").value = a.name;
  /* 編輯欄位顯示目前餘額，存檔時反推起始金額，符合直覺 */
  document.getElementById("a-balance").value = Math.round(accountBalance(a));
  accountIconManual = true;
  document.getElementById("a-bank").value = (a.bank && bankById(a.bank)) ? a.bank : "";
  document.getElementById("a-bank-search").value = "";
  renderAccountIconGrid(a.bank ? "landmark" : accountIconName(a));
  document.getElementById("account-form-title").textContent = "編輯帳戶";
  document.getElementById("a-submit").textContent = "儲存修改";
  document.getElementById("a-cancel").hidden = false;
  document.getElementById("a-name").focus();
}

function renderHome() {
  renderAssets();
  var ym = monthStr();
  var list = entriesInMonth(ym);
  var income = sum(list, "income"), expense = sum(list, "expense"), transfer = sum(list, "transfer");
  document.getElementById("header-month").textContent = ym.replace("-", " 年 ") + " 月";
  document.getElementById("sum-income").textContent = fmt(income);
  document.getElementById("sum-expense").textContent = fmt(expense);
  document.getElementById("sum-balance").textContent = fmt(income - expense);
  document.getElementById("sum-transfer").textContent = fmt(transfer);

  var recent = sortedEntries(state.entries).slice(0, 10);
  document.getElementById("recent-list").innerHTML = recent.map(entryListItem).join("");
  document.getElementById("recent-empty").hidden = recent.length > 0;
}

function renderPlan() {
  var s = state.settings, p = planStats();
  document.getElementById("plan-loan-balance").textContent = fmt(p.loanBalance);
  var loanPct = s.loanInitial > 0 ? Math.min(100, p.repaid / s.loanInitial * 100) : 0;
  document.getElementById("plan-loan-bar").style.width = loanPct + "%";
  document.getElementById("plan-loan-detail").textContent =
    "初始 " + fmt(s.loanInitial) + "，已提前還本金 " + fmt(p.repaid) +
    "（" + loanPct.toFixed(1) + "%）。女友協助還款自動計入，勿重複記。";

  document.getElementById("plan-reserve-total").textContent = fmt(p.reserveTotal);
  var reservePct = s.reserveTargetPerYear > 0
    ? Math.min(100, p.reserveThisYear / s.reserveTargetPerYear * 100) : 0;
  document.getElementById("plan-reserve-bar").style.width = reservePct + "%";
  document.getElementById("plan-reserve-detail").textContent =
    "今年已存 " + fmt(p.reserveThisYear) + " / 目標 " + fmt(s.reserveTargetPerYear) +
    "，還差 " + fmt(p.reserveRemainingThisYear) + "。";

  document.getElementById("plan-trust-total").textContent = fmt(p.trustOwn + p.trustCompany);
  document.getElementById("plan-trust-detail").textContent =
    "自提累積 " + fmt(p.trustOwn) + "，公司提撥累積 " + fmt(p.trustCompany) +
    "，目前年資比例 " + p.vesting + "%，可領估計 " + fmt(p.trustVestedValue) +
    "（未計股價漲跌）。起始日 " + s.trustStartDate + "，滿 6 年 100%。";

  var advice;
  if (p.loanBalance <= 0) {
    advice = "一般貸款已還清，之後的獎金/分紅可轉去預備金或投資。";
  } else if (p.reserveRemainingThisYear > 0) {
    advice = "下一筆分紅先補預備金 " + fmt(p.reserveRemainingThisYear) +
      "，超出的部分還一般貸款；三節獎金與協助還款全數還一般貸款。";
  } else {
    advice = "今年預備金已達標，之後的分紅、三節獎金與協助還款全數還一般貸款（餘額 " +
      fmt(p.loanBalance) + "）。";
  }
  document.getElementById("plan-advice").textContent = advice;
}

function renderReport() {
  var input = document.getElementById("report-month");
  if (!input.value) input.value = monthStr();
  var list = entriesInMonth(input.value);
  document.getElementById("r-income").textContent = fmt(sum(list, "income"));
  document.getElementById("r-expense").textContent = fmt(sum(list, "expense"));
  document.getElementById("r-transfer").textContent = fmt(sum(list, "transfer"));

  var need = 0, want = 0;
  list.forEach(function (e) {
    if (e.type !== "expense") return;
    if (e.necessity === "必要") need += Number(e.amount) || 0;
    if (e.necessity === "想要") want += Number(e.amount) || 0;
  });
  document.getElementById("r-necessity").textContent =
    (need || want) ? ("必要 " + fmt(need) + "，想要 " + fmt(want) + "。") : "";

  var byCat = {};
  list.forEach(function (e) {
    if (e.type !== "expense") return;
    byCat[e.category] = (byCat[e.category] || 0) + (Number(e.amount) || 0);
  });
  var cats = Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; });
  var max = cats.length ? byCat[cats[0]] : 0;
  document.getElementById("r-categories").innerHTML = cats.map(function (c) {
    var pct = max > 0 ? byCat[c] / max * 100 : 0;
    return '<div class="cat-row"><div class="cat-head"><span class="cat-name">' + categoryIcon(c) + esc(c) + "</span><span>" +
      fmt(byCat[c]) + '</span></div><div class="progress"><div class="bar" style="width:' +
      pct + '%"></div></div></div>';
  }).join("");
  document.getElementById("r-empty").hidden = cats.length > 0;
  document.getElementById("r-list").innerHTML = sortedEntries(list).map(entryListItem).join("");
}

function renderSettings() {
  var s = state.settings;
  document.getElementById("s-salary").value = s.salary;
  document.getElementById("s-household").value = s.household;
  document.getElementById("s-etf").value = s.etf;
  document.getElementById("s-trust-own").value = s.trustOwn;
  document.getElementById("s-trust-company").value = s.trustCompany;
  document.getElementById("s-partner").value = s.partner;
  document.getElementById("s-mortgage-interest").value = s.mortgageInterest;
  document.getElementById("s-loan-initial").value = s.loanInitial;
  document.getElementById("s-reserve-target").value = s.reserveTargetPerYear;
  document.getElementById("s-trust-start").value = s.trustStartDate;
}

function renderAll() {
  renderHome(); renderPlan(); renderReport(); renderAccounts();
}

/* ---------- 表單與互動 ---------- */
function renderTypeGrid() {
  var grid = document.getElementById("f-type-grid");
  var current = document.getElementById("f-type").value;
  grid.innerHTML = "";
  Object.keys(TYPE_LABELS).forEach(function (type) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg" + (type === current ? " selected" : "");
    btn.innerHTML = icon(TYPE_ICONS[type]) + "<span>" + TYPE_LABELS[type] + "</span>";
    btn.addEventListener("click", function () {
      document.getElementById("f-type").value = type;
      renderTypeGrid();
      fillCategories(type);
      syncAccountFieldVisibility();
    });
    grid.appendChild(btn);
  });
}
function fillCategories(type, selected) {
  var cats = CATEGORIES[type] || [];
  if (!selected || cats.indexOf(selected) === -1) selected = cats[0] || "";
  document.getElementById("f-category").value = selected;
  var grid = document.getElementById("f-category-grid");
  grid.innerHTML = "";
  cats.forEach(function (c) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cat-chip" + (c === selected ? " selected" : "");
    btn.innerHTML = categoryIcon(c) + "<span>" + esc(c) + "</span>";
    btn.setAttribute("aria-pressed", c === selected ? "true" : "false");
    btn.addEventListener("click", function () { fillCategories(type, c); });
    grid.appendChild(btn);
  });
}
var toastTimer = null;
function showToast(msg) {
  var toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { toast.hidden = true; }, 2600);
}
function setNecessity(value) {
  document.querySelectorAll("#f-necessity-grid .seg").forEach(function (b) {
    b.classList.toggle("selected", b.dataset.necessity === (value || ""));
  });
}
function getNecessity() {
  var sel = document.querySelector("#f-necessity-grid .seg.selected");
  return sel ? sel.dataset.necessity : "";
}
function selectedTags() {
  var out = [];
  document.querySelectorAll("#f-tags .chip.selected").forEach(function (chip) {
    out.push(chip.dataset.tag);
  });
  return out;
}
function setSelectedTags(tags) {
  document.querySelectorAll("#f-tags .chip").forEach(function (chip) {
    chip.classList.toggle("selected", (tags || []).indexOf(chip.dataset.tag) !== -1);
  });
}
function resetForm() {
  document.getElementById("entry-form").reset();
  document.getElementById("f-id").value = "";
  document.getElementById("f-type").value = "expense";
  renderTypeGrid();
  fillCategories("expense");
  renderAccountGrid(defaultAccountId());
  syncAccountFieldVisibility();
  setNecessity("");
  document.getElementById("f-date").value = todayStr();
  setSelectedTags([]);
  document.getElementById("form-title").innerHTML = icon("pen") + "手動記一筆";
  document.getElementById("f-submit").textContent = "儲存";
  document.getElementById("f-cancel").hidden = true;
}
function editEntry(id) {
  var e = state.entries.find(function (x) { return x.id === id; });
  if (!e) return;
  switchTab("add");
  document.getElementById("f-id").value = e.id;
  document.getElementById("f-type").value = e.type;
  renderTypeGrid();
  fillCategories(e.type, e.category);
  renderAccountGrid(e.accountId || "");
  syncAccountFieldVisibility();
  document.getElementById("f-amount").value = e.amount;
  document.getElementById("f-date").value = e.date;
  document.getElementById("f-note").value = e.note || "";
  setNecessity(e.necessity || "");
  setSelectedTags(e.tags || []);
  document.getElementById("form-title").innerHTML = icon("pen") + "編輯紀錄";
  document.getElementById("f-submit").textContent = "更新";
  document.getElementById("f-cancel").hidden = false;
}
function switchTab(name) {
  document.querySelectorAll(".tab-panel").forEach(function (p) {
    p.classList.toggle("active", p.id === "tab-" + name);
  });
  document.querySelectorAll(".tab-bar button").forEach(function (b) {
    b.classList.toggle("active", b.dataset.tab === name);
  });
  window.scrollTo(0, 0);
}

function initAccountForm() {
  ["assets-setup-btn", "assets-manage-btn"].forEach(function (id) {
    var btn = document.getElementById(id);
    if (btn) btn.addEventListener("click", function () {
      switchTab("settings");
      setTimeout(function () { document.getElementById("a-name").focus(); }, 50);
    });
  });
  resetAccountForm();
  document.getElementById("a-name").addEventListener("input", function (ev) {
    if (!accountIconManual) renderAccountIconGrid(recommendAccountIcon(ev.target.value));
  });
  document.getElementById("a-cancel").addEventListener("click", resetAccountForm);
  document.getElementById("a-bank-search").addEventListener("input", function (ev) {
    renderBankSelector(ev.target.value);
  });
  document.getElementById("account-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var id = document.getElementById("a-id").value;
    var name = document.getElementById("a-name").value.trim();
    var balance = Number(document.getElementById("a-balance").value);
    var feedback = document.getElementById("account-feedback");
    if (!name || isNaN(balance)) {
      feedback.textContent = "請填帳戶名稱和目前金額。";
      return;
    }
    var iconName = document.getElementById("a-icon").value;
    var bankId = iconName === "landmark" ? document.getElementById("a-bank").value : "";
    if (bankId && !bankById(bankId)) bankId = "";
    if (id) {
      var a = accountById(id);
      if (a) {
        var effects = accountBalance(a) - (Number(a.initialBalance) || 0);
        a.name = name;
        a.initialBalance = balance - effects;
        a.icon = iconName;
        a.bank = bankId;
      }
      feedback.textContent = "帳戶已更新：" + name + " " + fmt(balance);
    } else {
      var created = { id: uid(), name: name, initialBalance: balance, icon: iconName, bank: bankId };
      state.accounts.push(created);
      if (!state.defaultAccountId) state.defaultAccountId = created.id;
      feedback.textContent = "已新增帳戶：" + name + " " + fmt(balance);
    }
    saveState(); renderAll(); resetAccountForm();
    showToast("總財產 " + fmt(totalAssets()));
  });
}

function init() {
  document.querySelectorAll("[data-icon]").forEach(function (el) {
    el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon));
  });
  var homeAdd = document.getElementById("home-add-btn");
  if (homeAdd) homeAdd.addEventListener("click", function () {
    switchTab("add");
    setTimeout(function () { document.getElementById("nl-input").focus(); }, 50);
  });
  document.querySelectorAll(".tab-bar button").forEach(function (b) {
    b.addEventListener("click", function () { switchTab(b.dataset.tab); });
  });
  initAccountForm();

  var tagsBox = document.getElementById("f-tags");
  PROJECT_TAGS.forEach(function (tag) {
    var chip = document.createElement("button");
    chip.type = "button"; chip.className = "chip"; chip.dataset.tag = tag;
    chip.innerHTML = icon(TAG_ICONS[tag] || "dots") + "<span>" + esc(tag) + "</span>";
    chip.addEventListener("click", function () { chip.classList.toggle("selected"); });
    tagsBox.appendChild(chip);
  });

  document.querySelectorAll("#f-necessity-grid .seg").forEach(function (b) {
    b.addEventListener("click", function () { setNecessity(b.dataset.necessity); });
  });
  resetForm();

  document.getElementById("nl-submit").addEventListener("click", submitNL);
  document.getElementById("nl-input").addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") submitNL();
  });
  function submitNL() {
    var input = document.getElementById("nl-input");
    var feedback = document.getElementById("nl-feedback");
    var parsed = parseNaturalLanguage(input.value);
    if (!parsed) {
      feedback.textContent = "看不懂金額，試試「午餐 120」這種格式。";
      return;
    }
    var entry = addEntry(parsed);
    var acct = entry.accountId ? accountById(entry.accountId) : null;
    feedback.textContent = "已入帳：" + TYPE_LABELS[entry.type] + "・" + entry.category +
      " " + fmt(entry.amount) + "（" + entry.note + "）" +
      (acct ? "，帳戶：" + acct.name + " 餘額 " + fmt(accountBalance(acct)) : "");
    input.value = "";
  }


  function normalizeDate(v) {
    v = String(v || "").trim().replace(/\//g, "-");
    var m = v.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) v = m[1] + "-" + m[2] + "-" + m[3];
    var parts = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!parts) return todayStr();
    var d = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
    var valid = d.getFullYear() === Number(parts[1]) &&
      d.getMonth() === Number(parts[2]) - 1 && d.getDate() === Number(parts[3]);
    return valid ? v : todayStr();
  }

  document.getElementById("entry-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var id = document.getElementById("f-id").value;
    var data = {
      type: document.getElementById("f-type").value,
      category: document.getElementById("f-category").value,
      amount: Number(document.getElementById("f-amount").value) || 0,
      date: normalizeDate(document.getElementById("f-date").value),
      note: document.getElementById("f-note").value.trim(),
      necessity: getNecessity(),
      tags: selectedTags(),
      accountId: document.getElementById("f-type").value === "company"
        ? "" : document.getElementById("f-account").value
    };
    if (!(data.amount > 0)) {
      document.getElementById("form-feedback").textContent = "請先輸入金額。";
      document.getElementById("f-amount").focus();
      return;
    }
    if (data.accountId) state.defaultAccountId = data.accountId;
    if (id) {
      var e = state.entries.find(function (x) { return x.id === id; });
      if (e) Object.assign(e, data);
      saveState(); renderAll();
    } else {
      addEntry(data);
    }
    resetForm();
    switchTab("home");
    showToast((id ? "已更新：" : "已入帳：") + TYPE_LABELS[data.type] + "・" + data.category + " " + fmt(data.amount));
  });
  document.getElementById("f-cancel").addEventListener("click", resetForm);

  document.body.addEventListener("click", function (ev) {
    var abtn = ev.target.closest("button[data-account-action]");
    if (abtn) {
      if (abtn.dataset.accountAction === "edit") editAccount(abtn.dataset.id);
      if (abtn.dataset.accountAction === "delete") {
        var acct = accountById(abtn.dataset.id);
        if (acct && confirm("刪除帳戶「" + acct.name + "」？紀錄會保留，只是不再計入財產。")) {
          state.accounts = state.accounts.filter(function (a) { return a.id !== acct.id; });
          if (state.defaultAccountId === acct.id) {
            state.defaultAccountId = state.accounts.length ? state.accounts[0].id : "";
          }
          if (document.getElementById("a-id").value === acct.id) resetAccountForm();
          saveState(); renderAll();
        }
      }
      return;
    }
    var btn = ev.target.closest("button[data-action]");
    if (!btn) return;
    if (btn.dataset.action === "edit") editEntry(btn.dataset.id);
    if (btn.dataset.action === "delete") {
      if (confirm("刪除這筆紀錄？")) {
        state.entries = state.entries.filter(function (x) { return x.id !== btn.dataset.id; });
        saveState(); renderAll();
      }
    }
  });

  document.getElementById("report-month").addEventListener("change", renderReport);

  document.getElementById("settings-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var num = function (id) { return Number(document.getElementById(id).value) || 0; };
    state.settings = {
      salary: num("s-salary"), household: num("s-household"), etf: num("s-etf"),
      trustOwn: num("s-trust-own"), trustCompany: num("s-trust-company"),
      partner: num("s-partner"), mortgageInterest: num("s-mortgage-interest"),
      loanInitial: num("s-loan-initial"), reserveTargetPerYear: num("s-reserve-target"),
      trustStartDate: document.getElementById("s-trust-start").value ? normalizeDate(document.getElementById("s-trust-start").value) : DEFAULT_SETTINGS.trustStartDate
    };
    saveState(); renderSettings(); renderAll();
    document.getElementById("settings-feedback").textContent = "設定已儲存。";
  });

  document.getElementById("btn-export").addEventListener("click", function () {
    var payload = {
      app: "bookkeeping-pwa", version: 2, exportedAt: new Date().toISOString(),
      settings: state.settings, entries: state.entries,
      accounts: state.accounts, defaultAccountId: state.defaultAccountId
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "bookkeeping-" + todayStr() + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById("file-import").addEventListener("change", function (ev) {
    var file = ev.target.files[0];
    var feedback = document.getElementById("data-feedback");
    if (!file) return;
    file.text().then(function (text) {
      var data = JSON.parse(text);
      if (!data || !Array.isArray(data.entries)) throw new Error("格式不符");
      if (!confirm("匯入將覆蓋目前 " + state.entries.length + " 筆紀錄，確定？")) return;
      state.entries = data.entries;
      state.accounts = normalizeAccounts(data.accounts);
      state.defaultAccountId = state.accounts.some(function (a) { return a.id === data.defaultAccountId; })
        ? data.defaultAccountId : (state.accounts.length ? state.accounts[0].id : "");
      state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
      saveState(); renderSettings(); renderAll(); resetForm(); resetAccountForm();
      feedback.textContent = "已匯入 " + state.entries.length + " 筆紀錄、" +
        state.accounts.length + " 個帳戶。";
    }).catch(function () {
      feedback.textContent = "匯入失敗：檔案不是有效的備份 JSON。";
    });
    ev.target.value = "";
  });

  document.getElementById("btn-clear").addEventListener("click", function () {
    if (!confirm("確定清除全部紀錄與設定？此動作無法復原。")) return;
    state = { entries: [], accounts: [], defaultAccountId: "", settings: Object.assign({}, DEFAULT_SETTINGS) };
    saveState(); renderSettings(); renderAll(); resetForm(); resetAccountForm();
  });

  renderSettings();
  renderAll();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* 離線功能失敗不影響記帳 */ });
  }
}

document.addEventListener("DOMContentLoaded", init);
