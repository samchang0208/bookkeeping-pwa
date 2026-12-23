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
  ["landmark", "銀行"], ["cash", "現金"], ["card", "信用卡"],
  ["smartphone", "手機支付"], ["chart", "證券"]
];
/* 舊版帳戶圖示（錢包/存錢筒/保險箱）與現金同性質，統一對應到現金 */
var LEGACY_ACCOUNT_ICONS = { wallet: "cash", piggy: "cash", safe: "cash" };
function recommendAccountIcon(name) {
  var n = String(name || "").toLowerCase();
  if (/信用卡|credit/.test(n)) return "card";
  if (/證券|股票|投資|securities|broker/.test(n)) return "chart";
  if (/line\s?pay|街口|全支付|ipass|悠遊|一卡通|icash|全盈|拍錢包|橘子支付|簡單付|歐付寶|台灣pay|px\s?pay|famipay|open錢包|hami|friday|玉山wallet|中信錢包|愛金卡|支付|pay/.test(n)) return "smartphone";
  if (/現金|錢包|存錢筒|保險箱|cash/.test(n)) return "cash";
  if (/銀行|郵局|農會|金庫|bank/.test(n)) return "landmark";
  return "cash";
}
function normalizeAccountIcon(iconName, name) {
  if (iconName && LEGACY_ACCOUNT_ICONS[iconName]) return LEGACY_ACCOUNT_ICONS[iconName];
  var valid = ACCOUNT_ICON_OPTIONS.some(function (opt) { return opt[0] === iconName; });
  return valid ? iconName : recommendAccountIcon(name);
}
function accountIconName(account) {
  return normalizeAccountIcon(account && account.icon, account && account.name);
}

/* 台灣銀行清單：[id, 名稱, 搜尋關鍵字]。徽章圖形見 BANK_MARKS：
   依各家網銀 App 圖示的徽記形狀以黑金線條重繪，不嵌入商標圖檔，離線可用。 */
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
/* 每家銀行一個圖形標誌（inline SVG，24x24，金色描邊）：
   形狀依各家網銀 App 圖示的徽記輪廓（鯨魚、C 環抱方塊、山稜、大樹、
   六角形、貓頭鷹、飛鴿等），只保留黑金配色手繪重製，不用原廠圖檔。 */
var BANK_MARKS = {
  bot: '<path d="M3 14.5c1-4.5 5-7 9.5-6.8 2.8.1 4.8 1.4 6.3 3.7l2.7-2.2c.2 2.7-.7 5-2.6 6.6-2.6 2.2-6.7 3-10.4 2C5.6 17 3.7 16 3 14.5z"/><path d="M5.5 18.5c4.5 1.8 9.5 1.5 13.5-.8"/><circle cx="7.2" cy="12.3" r=".9" fill="currentColor" stroke="none"/><path d="M8.6 6.2c-1.5-1.7-4.2-.4-3.6 1.6.4 1.3 2 2.1 3.6 3 1.6-.9 3.2-1.7 3.6-3 .6-2-2.1-3.3-3.6-1.6z"/>',
  landbank: '<circle cx="12" cy="12" r="8.7"/><path d="M7 7.2h6.2L10 15.8h6.8"/>',
  tcb: '<path d="M19.6 7.2A8.6 8.6 0 1 0 19.6 16.8"/><rect x="13.2" y="9.2" width="5.6" height="5.6"/>',
  firstbank: '<path d="M17.8 5.4A8.6 8.6 0 0 0 6.2 18.6"/><path d="M6.2 18.6A8.6 8.6 0 0 0 17.8 5.4" opacity=".55"/><path d="M12 8.6l2.7 3.4L12 15.4 9.3 12z"/>',
  hncb: '<path d="M9.5 4.2A8.4 8.4 0 0 0 9.5 19.8"/><path d="M14.5 4.2a8.4 8.4 0 0 1 0 15.6"/><path d="M9.8 8v8M14.2 8v8M9.8 12h4.4M11 9.4v5.2M13 9.4v5.2"/>',
  chb: '<rect x="3" y="6.5" width="18" height="11"/><path d="M7 9.5v5M10.2 9.5v5M7 12h3.2M13.4 9.5v5M16.8 9.5v5M13.4 12h3.4"/>',
  scsb: '<circle cx="12" cy="12" r="8.7"/><path d="M12 3.3v17.4M5.2 7.2c2.3 1.3 4.5 1.3 6.8 0 2.3 1.3 4.5 1.3 6.8 0M5.2 16.8c2.3-1.3 4.5-1.3 6.8 0 2.3-1.3 4.5-1.3 6.8 0M7 9.8c1.7.8 3.3.8 5 0 1.7.8 3.3.8 5 0M7 14.2c1.7-.8 3.3-.8 5 0 1.7-.8 3.3-.8 5 0"/>',
  fubon: '<path d="M6 4.5h11.5a3.2 3.2 0 0 1 .6 6.3H11"/><path d="M6 4.5v15h12a3.4 3.4 0 0 0 .4-6.8H11"/><path d="M6 12.2h5"/>',
  cathay: '<path d="M6.8 12.5a4.3 4.3 0 0 1 .8-8.4A5.4 5.4 0 0 1 17.4 5a4.4 4.4 0 0 1-.4 7.8c-3.4 1.5-6.8 1.4-10.2-.3z"/><path d="M10.6 20.5l.9-6h1l.9 6zM7 20.5h10"/>',
  bok: '<path d="M6 4.5h7.5a3.6 3.6 0 0 1 0 7.2H6zM6 11.7h8.5a3.9 3.9 0 0 1 0 7.8H6z"/><path d="M17.5 7.5L12.5 12l5 4.5"/><ellipse cx="12" cy="12" rx="10.2" ry="3.4" transform="rotate(-8 12 12)"/>',
  megabank: '<circle cx="12" cy="12" r="8.7"/><path d="M17.2 6.2c-3.8-2.3-8.8-.4-8.9 3-.1 3.1 4 3.4 6.4 4.7 2.2 1.2 2 3.9-.6 5"/>',
  citibank: '<path d="M4 10.5a9 6.5 0 0 1 16 0"/><circle cx="6" cy="15.5" r="1" fill="currentColor" stroke="none"/><circle cx="10" cy="15.5" r="1" fill="currentColor" stroke="none"/><circle cx="14" cy="15.5" r="1" fill="currentColor" stroke="none"/><circle cx="18" cy="15.5" r="1" fill="currentColor" stroke="none"/><path d="M3.5 19.5h17"/>',
  obank: '<path d="M5.2 6.4A8.6 8.6 0 1 1 3.6 12"/><path d="M6.8 4.6l1.8 1.5M10.2 3.7l1.4 1.9"/><circle cx="8.7" cy="10.2" r="1" fill="currentColor" stroke="none"/><circle cx="15.3" cy="10.2" r="1" fill="currentColor" stroke="none"/><path d="M7.5 14.8a6 6 0 0 0 9 0"/>',
  tbb: '<circle cx="12" cy="12" r="8.7"/><path d="M7.5 8.2a4.8 3.2 0 0 1 9 0"/><ellipse cx="12" cy="7.6" rx="1.7" ry=".9"/><path d="M6.8 11.8h8.4M8.8 14.2h8.4M5.8 17.2c2-.8 4.2-.8 6.2 0 2-.8 4.2-.8 6.2 0M12 17.2v2.3"/>',
  sc: '<path d="M18.5 4.5L8 10l10.5 5.5"/><path d="M5.5 13.5L16 19.5"/><circle cx="19" cy="10.8" r="1" fill="currentColor" stroke="none"/><circle cx="5" cy="19.2" r="1" fill="currentColor" stroke="none"/>',
  tcbbank: '<circle cx="12" cy="12" r="9"/><rect x="8.6" y="4.8" width="6.8" height="14.4" rx="3.4"/><rect x="4.8" y="8.6" width="14.4" height="6.8" rx="3.4"/>',
  ktb: '<ellipse cx="7" cy="7.5" rx="3.2" ry="1.9"/><ellipse cx="12" cy="6" rx="3.6" ry="2"/><ellipse cx="17" cy="7.5" rx="3.2" ry="1.9"/><ellipse cx="9.5" cy="10" rx="3" ry="1.7"/><ellipse cx="14.5" cy="10" rx="3" ry="1.7"/><path d="M12 11v6M12 13.5L8.5 10.5M12 13.5l3.5-3M9.8 20.5l.8-3.5h2.8l.8 3.5M4 20.5h16"/>',
  hsbc: '<path d="M3 12l4.5-6h9L21 12l-4.5 6h-9z"/><path d="M7.5 6v12M16.5 6v12M7.5 6l9 12M16.5 6l-9 12"/>',
  mizuho: '<path d="M4.5 16V5l7.5 6.5L19.5 5v11"/><path d="M4 19.5a14 5 0 0 0 16 0"/>',
  boa: '<path d="M4 18.5c2.5-4 5-7.5 7.5-10.5M7 19.5c2.7-4.3 5.4-8.2 8-11.5M10 20.3c3-4.7 6-9 9-12.8M13.5 20.5c2.3-3.6 4.6-6.9 7-9.8M16.8 6.8l3.7-2.3M13.8 5.2l3.4-2"/>',
  bnp: '<path d="M16.5 3.5l1 2.8 2.8 1-2.8 1-1 2.8-1-2.8-2.8-1 2.8-1z"/><path d="M8.5 6.8l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z"/><path d="M6.8 13.5l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6z"/><path d="M11.5 17.8l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z"/>',
  bbl: '<path d="M12 3c4.5 4.8 4.5 13.2 0 18-4.5-4.8-4.5-13.2 0-18z"/><path d="M12 21v-5.5M12 15.5L7.6 11M12 15.5L16.4 11"/>',
  metrobank: '<path d="M3.5 9.5L12 4l8.5 5.5L12 14z"/><path d="M12 4v10M6.8 6.8L17.2 12M17.2 6.8L6.8 12"/><path d="M4.5 12.5v7.5h15v-7.5L12 17.5z"/>',
  sbi: '<circle cx="12" cy="12" r="8.7"/><circle cx="12" cy="11" r="2.3"/><path d="M10.9 13v7.4M13.1 13v7.4"/>',
  skbank: '<ellipse cx="12" cy="12" rx="9.5" ry="6.8"/><path d="M12 6.8v7.4M8.8 10h6.4"/><circle cx="9.2" cy="8.6" r=".9" fill="currentColor" stroke="none"/><circle cx="14.8" cy="8.6" r=".9" fill="currentColor" stroke="none"/><path d="M9.5 14.2c-1 1.6-2.2 2.6-3.8 3M14.5 14.2l2.3 2.8"/>',
  sunnybank: '<circle cx="12" cy="12" r="8.7"/><path d="M12 3.3v17.4M12 3.3a13 13 0 0 0 0 17.4M12 5.5a10 10 0 0 0 0 13M3.5 12H12"/><circle cx="17.2" cy="12" r="1.2"/>',
  cota: '<path d="M17.8 6.8A7.8 7.8 0 1 0 17.8 17.2"/><ellipse cx="14.8" cy="12" rx="3.4" ry="5" transform="rotate(28 14.8 12)"/>',
  bop: '<rect x="4" y="4" width="6.5" height="6.5"/><rect x="13.5" y="4" width="6.5" height="6.5"/><rect x="4" y="13.5" width="6.5" height="6.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5"/><path d="M12 9.2l2.8 2.8-2.8 2.8L9.2 12z"/>',
  hwatai: '<rect x="2.5" y="6" width="19" height="12" rx="6"/><path d="M8.5 17.5L11 6.5M15.5 17.5L18 6.5M4.8 12h14.4"/>',
  taipeistar: '<path d="M12 3v5M15.5 4.2l-1.8 4.6M18.6 6.8l-3.8 3.2M20.3 10.8l-4.8 1.2M20.3 14.8l-4.8-1.2M18.6 18.2l-3.8-3.2M15.5 20.8l-1.8-4.6M12 21v-5M8.5 20.8l1.8-4.6M5.4 18.2l3.8-3.2M3.7 14.8l4.8-1.2M3.7 10.8l4.8 1.2M5.4 6.8l3.8 3.2M8.5 4.2l1.8 4.6"/>',
  ubot: '<path d="M5 4.5v9a4.5 4.5 0 0 0 9 0v-9"/><path d="M14 4.5h3.2L20 8l-2.8 3.5H14M14 11.5h3.2L20 15l-2.8 3.5H14"/>',
  feib: '<path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5h-4.2a4.3 4.3 0 0 0-4.3-4.3z"/><path d="M20.5 12a8.5 8.5 0 0 1-8.5 8.5v-4.2a4.3 4.3 0 0 0 4.3-4.3z"/><path d="M12 20.5A8.5 8.5 0 0 1 3.5 12h4.2a4.3 4.3 0 0 0 4.3 4.3z"/><path d="M3.5 12A8.5 8.5 0 0 1 12 3.5v4.2a4.3 4.3 0 0 0-4.3 4.3z"/>',
  yuantabank: '<path d="M5.5 7.5A8.7 8.7 0 0 1 10 3.8L12 9zM14 3.8a8.7 8.7 0 0 1 4.5 3.7L12 9zM19.8 10.5a8.7 8.7 0 0 1-.8 5.8L14.5 12zM16.5 18.5a8.7 8.7 0 0 1-9 0L12 12.5zM5 16.3a8.7 8.7 0 0 1-.8-5.8L9.5 12z"/>',
  sinopac: '<circle cx="12" cy="12" r="8.7"/><path d="M12 7v10M12 7H7.5"/><rect x="15.2" y="6.2" width="2.6" height="2.6"/><path d="M6.5 15.5h3v3M14.5 12.5h3v4"/>',
  esun: '<circle cx="12" cy="12" r="8.7"/><path d="M3.8 13.5c2.8-4.8 5.8-7.3 8.7-7.5 2.5-.2 4.8 1.8 7.7 5.5-2.4-.8-4.2-2-5.5-3.6-1.5 2-3.4 3.4-5.7 4.2-1.8.6-3.5 1-5.2 1.4z"/>',
  kgibank: '<rect x="4" y="4" width="16" height="16"/><path d="M12 4v16M4 4l8 8-8 8M12 12h8M20 4l-8 8 8 8"/>',
  dbs: '<path d="M7 3.5h10a3.5 3.5 0 0 1 3.5 3.5v10a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5z"/><path d="M5.5 5.5l13 13M18.5 5.5l-13 13M12 7l1.2 3.8L17 12l-3.8 1.2L12 17l-1.2-3.8L7 12l3.8-1.2z"/>',
  taishin: '<path d="M4.5 5.5h9M9 5.5v13"/><path d="M17.8 7.2c-1.2-1.8-4.3-2.2-6-.6-1.5 1.4-.8 3.4 1.2 4.4l3.4 1.7c2 1 2.4 3 .8 4.4-1.8 1.6-5 .9-6.2-1"/>',
  entie: '<path d="M5 10h14"/><path d="M5 15h14" stroke-width="3.2"/>',
  ctbc: '<path d="M6 20v-6.5A6 6 0 0 1 18 13.5V20"/><path d="M8.5 8L7.8 5.5M12 7.2V4.5M15.5 8l.7-2.5"/><circle cx="9.3" cy="12.5" r="1.7"/><path d="M13.4 12.5a1.7 1.7 0 0 0 3.4 0"/><path d="M10.8 15.8l1.2 1.4 1.2-1.4M5.5 20h13"/>',
  nextbank: '<path d="M6.5 4.5h3.2l4.3 8.5V4.5h3.5v15h-3.2L10 11v8.5H6.5z"/><path d="M10 11c1.5 1.2 2.8 1.2 4.3 0"/>',
  linebank: '<path d="M7 4h6.5a4 4 0 0 1 .8 7.9A4.4 4.4 0 0 1 13.8 20H7z"/><path d="M7 11.8h7.3"/>',
  rakuten: '<path d="M7 20V4h6a4.2 4.2 0 0 1 .7 8.3L17.5 20M7 12.2h6"/><path d="M13.5 20.8l6-1.2-4.8 1.6z"/>',
  eximbank: '<path d="M3 13.5c2.8 1 4.8 2.8 6.2 5.2 2.5-5.8 6.3-10.3 11.8-13.2-3.2 5.5-7.3 9.8-12.3 12.7-2.2-1.6-4-3.2-5.7-4.7z"/>',
  agribank: '<path d="M6.5 17.5c-.5-5.5 3.8-10.3 11-12-.5 7.2-4.3 11.5-11 12z"/><path d="M6.5 17.5c3-3.8 6.2-7 9.5-9.5"/><ellipse cx="12" cy="13.5" rx="9.5" ry="3.6" transform="rotate(-18 12 13.5)"/>',
  post: '<path d="M13.5 15.5c3.8-.3 6.8-2.8 8-7-2 .8-3.5 2-4.5 3.7.3-2.7-.5-5-2.5-7-.8 3.2-2.5 5.5-5.2 7 1.7.8 3 1.8 4.2 3.3z"/><path d="M2.5 9h4M2.5 12.5h5.5M2.5 16h4"/><circle cx="16.8" cy="7.2" r=".8" fill="currentColor" stroke="none"/>',
  farmers: '<ellipse cx="12" cy="12" rx="7.5" ry="5" transform="rotate(-32 12 12)"/><path d="M12 8.8l2.4 3.2L12 15.2 9.6 12z"/><path d="M5 6.5A10 7 0 0 1 18.5 5M19 17.5A10 7 0 0 1 5.5 19M3.5 8.5h3M17.5 15.5h3"/>',
  creditunion: '<path d="M5 5.5A8.5 8.5 0 0 1 19 5.5M5 18.5a8.5 8.5 0 0 0 14 0"/><path d="M4.5 11l4.5-2.2 3.2 2.4 3.3-2.4L20 11l-2.8 4.2a3.4 3.4 0 0 1-4.7.6l-2-1.7M9 8.8l3.5 3.4M11 15.8l1.8 1.5M13.2 15.2l1.6 1.3"/>'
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
/* 帳戶徽章：選了銀行/行動支付顯示其 App 圖示形狀的黑金標誌，否則顯示帳戶圖示 */
function accountBadgeHTML(account, small) {
  var bank = account && account.bank ? bankById(account.bank) : null;
  if (bank) return bankBadgeHTML(bank, small);
  var pay = account && account.pay ? payById(account.pay) : null;
  if (pay) return payBadgeHTML(pay, small);
  /* 一般帳戶圖示也包進與銀行徽章同尺寸的圓框，各帳戶 icon 大小統一 */
  return '<span class="account-badge' + (small ? " small" : "") + '" aria-hidden="true">' +
    icon(accountIconName(account)) + "</span>";
}

/* 台灣行動支付清單：[id, 名稱, 搜尋關鍵字]。徽章圖形見 PAY_MARKS：
   依各家 App 圖示的徽記形狀以黑金線條重繪，不嵌入商標圖檔，離線可用。
   2026 年金管會電子支付排名前段（街口、全支付、iPASS MONEY、LINE Pay、
   悠遊付、玉山Wallet、全盈+PAY、icash Pay 等）與常見錢包皆納入；
   Apple/Google/Samsung Pay 為信用卡感應、無儲值餘額，不列入帳戶。 */
var TAIWAN_PAY_PROVIDERS = [
  ["linepay", "LINE Pay", "line 連加 linepaymoney"],
  ["jkopay", "街口支付", "街口 jko jkopay"],
  ["pxpayplus", "全支付", "全支付 全聯 pxpayplus"],
  ["ipassmoney", "iPASS MONEY", "ipass money ipassmoney"],
  ["easywallet", "悠遊付", "悠遊付 easywallet"],
  ["icashpay", "icash Pay", "icashpay"],
  ["pluspay", "全盈+PAY", "全盈 plus 全盈pay"],
  ["esunwallet", "玉山Wallet", "玉山 wallet esun"],
  ["piwallet", "Pi 拍錢包", "pi 拍錢包 piwallet"],
  ["gamapay", "橘子支付", "橘子 gamapay"],
  ["ezpay", "簡單付", "簡單付 ezpay"],
  ["opay", "歐付寶", "歐付寶 opay"],
  ["taiwanpay", "台灣Pay", "台灣pay taiwan twqr"],
  ["pxpay", "PX Pay", "px 全聯 pxpay"],
  ["famipay", "FamiPay", "famipay 全家 myfamipay"],
  ["openwallet", "OPEN錢包", "open 錢包 7-eleven 統一超商"],
  ["hamipay", "Hami Pay", "hami 中華電信"],
  ["fridaywallet", "friDay錢包", "friday 錢包 遠傳"],
  ["ctbcwallet", "中信錢包", "中信 錢包 ctbc"],
  ["easycard", "悠遊卡", "悠遊卡 easycard"],
  ["ipasscard", "一卡通", "一卡通 ipass"],
  ["icashcard", "愛金卡 icash", "愛金卡 icash"]
];
/* 每家支付一個圖形標誌（inline SVG，24x24，金色描邊）：形狀依各家
   App 圖示徽記輪廓（對話泡泡、加號、橘子、笑臉弧、錢包、卡片等）
   黑金手繪重製，不用原廠圖檔、無文字。 */
var PAY_MARKS = {
  linepay: '<path d="M4.5 5.5A2.5 2.5 0 0 1 7 3h10a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 17 17h-6.5L6 20.8v-3.8A2.5 2.5 0 0 1 4.5 14.5z"/><circle cx="8.5" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="10" r="1" fill="currentColor" stroke="none"/>',
  jkopay: '<path d="M15.5 3.5v10a5.5 5.5 0 0 1-11 0"/><path d="M4.5 8.5h7M15.5 3.5h4M8 20.5h8"/><circle cx="19" cy="8.5" r="1.1" fill="currentColor" stroke="none"/>',
  pxpayplus: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M12 8v8M8 12h8"/>',
  ipassmoney: '<path d="M4 16.5c4.5.5 8.5-1 11.5-4.5 1.8-2.1 3-4.8 3.5-8-3 .8-5.5 2.3-7.5 4.5C9.3 11 6.8 13.8 4 16.5z"/><circle cx="7" cy="7" r="1.4"/><path d="M4 20c3.5-1 7-1 10.5 0"/>',
  easywallet: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M17.8 3.8v3.4h-3.4"/><circle cx="12" cy="12" r="2.2"/>',
  icashpay: '<circle cx="12" cy="12" r="8.7"/><circle cx="9" cy="9.5" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="9.5" r="1" fill="currentColor" stroke="none"/><path d="M7.5 13.8a6 6 0 0 0 9 0"/>',
  pluspay: '<path d="M20 9.5A8.7 8.7 0 1 0 20 14.5"/><path d="M12 8.5v7M8.5 12h7"/>',
  esunwallet: '<rect x="6.5" y="3" width="11" height="18" rx="2.5"/><path d="M8.5 15.5l2.8-4.5 2 2.8 1.7-2 1.5 3.7z"/><path d="M10.8 18.5h2.4"/>',
  piwallet: '<path d="M4.5 7h15M8 7c0 4.5-.8 8.5-2.8 12M16 7c0 4.5.8 8.5 2.8 12M8 7v5M16 7v5"/>',
  gamapay: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 6c0-1.8 1.2-3 3-3.2.2 1.8-1 3-3 3.2zM12 6V4.5"/><circle cx="9.5" cy="12.5" r=".9" fill="currentColor" stroke="none"/><circle cx="14.5" cy="12.5" r=".9" fill="currentColor" stroke="none"/><path d="M9.8 15.8a3.4 3.4 0 0 0 4.4 0"/>',
  ezpay: '<path d="M19 8.5A8 8 0 1 0 19.5 14"/><path d="M5.5 12.5h13"/><path d="M9 16.5l2.2 2.2L16 14"/>',
  opay: '<circle cx="11" cy="12" r="7.5"/><path d="M15.5 7.5L20 3.5M20 3.5h-4M20 3.5v4"/>',
  taiwanpay: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><rect x="8.5" y="8.5" width="7" height="7"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  pxpay: '<path d="M5 8.5h14l-1.2 11a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z"/><path d="M8.5 8.5a3.5 3.5 0 0 1 7 0"/><path d="M9.5 13.5h5M12 11v5"/>',
  famipay: '<path d="M4 11l8-6.5L20 11"/><path d="M6.5 9.5V20h11V9.5"/><path d="M10 20v-5.5h4V20M10 14.5h4"/>',
  openwallet: '<path d="M18.5 6.5A8.5 8.5 0 1 0 18.5 17.5"/><path d="M18.5 6.5L21 4M18.5 17.5L21 20"/><circle cx="11.5" cy="12" r="2.4"/>',
  hamipay: '<path d="M6 4v16M18 4v16M6 12h12"/><circle cx="12" cy="12" r="2.6"/><path d="M3.5 20h17"/>',
  fridaywallet: '<path d="M5.5 8h13l-1 12h-11z"/><path d="M9 8a3 3 0 0 1 6 0"/><circle cx="9.8" cy="13" r=".9" fill="currentColor" stroke="none"/><circle cx="14.2" cy="13" r=".9" fill="currentColor" stroke="none"/><path d="M9.8 16a3.2 3.2 0 0 0 4.4 0"/>',
  ctbcwallet: '<rect x="3.5" y="6" width="17" height="13" rx="2.5"/><path d="M3.5 10h17"/><circle cx="9.5" cy="14.8" r="1.5"/><path d="M13.2 14.8a1.5 1.5 0 0 0 3 0"/>',
  easycard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M6.5 15c2-2.5 4-2.5 6 0s4 2.5 5.5.5M6.5 11.5c2-2.5 4-2.5 6 0"/>',
  ipasscard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M6 15.5c3.5.3 6.5-1.2 9-4.2 1.4-1.7 2.3-3.6 2.7-5.8-2.2.7-4 1.9-5.5 3.6-1.7 2-3.7 4.2-6.2 6.4z"/>',
  icashcard: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="9" cy="10.8" r=".9" fill="currentColor" stroke="none"/><circle cx="15" cy="10.8" r=".9" fill="currentColor" stroke="none"/><path d="M8.5 13.8a4.8 4.8 0 0 0 7 0"/>'
};
function payMarkSVG(payId) {
  var body = PAY_MARKS[payId] || PAY_MARKS.linepay;
  return '<svg class="bank-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    body + "</svg>";
}
function payById(id) {
  return TAIWAN_PAY_PROVIDERS.find(function (b) { return b[0] === id; }) || null;
}
function payBadgeHTML(pay, small) {
  if (!pay) return "";
  return '<span class="bank-badge' + (small ? " small" : "") + '" aria-hidden="true">' +
    payMarkSVG(pay[0]) + "</span>";
}
/* 依帳戶名稱比對行動支付業者（名稱開頭或包含業者名/關鍵字） */
function payByName(name) {
  var n = String(name || "").trim().toLowerCase();
  if (!n || /銀行|郵局|bank/.test(n)) return null;
  return TAIWAN_PAY_PROVIDERS.find(function (b) {
    if (n.indexOf(b[1].toLowerCase()) === 0) return true;
    return b[2].split(" ").some(function (k) {
      return (k.length >= 3 || /[^\x00-\x7F]/.test(k)) && n.indexOf(k.toLowerCase()) !== -1;
    });
  }) || null;
}

function normalizeAccounts(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(function (a) { return a && typeof a.name === "string" && a.name.trim(); })
    .map(function (a) {
      return {
        id: a.id || uid(),
        name: a.name.trim(),
        initialBalance: Number(a.initialBalance) || 0,
        icon: normalizeAccountIcon(a.icon, a.name),
        bank: (a.bank && bankById(a.bank)) ? a.bank : "",
        pay: (a.pay && payById(a.pay)) ? a.pay : ""
      };
    });
}

/* 持股：代號/名稱、股數、成本均價、現價（手動更新）；可關聯證券帳戶或填券商 */
function normalizeHoldings(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(function (h) {
    return h && (String(h.code || "").trim() || String(h.name || "").trim());
  }).map(function (h) {
    var cost = Math.max(0, Number(h.costPrice) || 0);
    var price = h.currentPrice == null || h.currentPrice === ""
      ? cost : Math.max(0, Number(h.currentPrice) || 0);
    return {
      id: h.id || uid(),
      code: String(h.code || "").trim().toUpperCase(),
      name: String(h.name || "").trim(),
      shares: Math.max(0, Number(h.shares) || 0),
      costPrice: cost,
      currentPrice: price,
      accountId: typeof h.accountId === "string" ? h.accountId : "",
      broker: String(h.broker || "").trim()
    };
  });
}
function holdingStats(h) {
  var shares = Number(h.shares) || 0;
  var cost = shares * (Number(h.costPrice) || 0);
  var value = shares * (Number(h.currentPrice) || 0);
  var pnl = value - cost;
  return { cost: cost, value: value, pnl: pnl, pct: cost > 0 ? pnl / cost * 100 : null };
}
function holdingsTotals() {
  return (state.holdings || []).reduce(function (acc, h) {
    var st = holdingStats(h);
    acc.cost += st.cost; acc.value += st.value; acc.pnl += st.pnl;
    return acc;
  }, { cost: 0, value: 0, pnl: 0 });
}
function fmtSigned(n) {
  return (n > 0 ? "+" : (n < 0 ? "−" : "")) + fmt(Math.abs(n));
}
function fmtPct(pct) {
  if (pct == null || !isFinite(pct)) return "—";
  return (pct > 0 ? "+" : "") + pct.toFixed(2) + "%";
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
        parsed.holdings = normalizeHoldings(parsed.holdings);
        if (!parsed.accounts.some(function (a) { return a.id === parsed.defaultAccountId; })) {
          parsed.defaultAccountId = parsed.accounts.length ? parsed.accounts[0].id : "";
        }
        return parsed;
      }
    }
  } catch (e) { /* 損壞則用預設 */ }
  return { entries: [], accounts: [], holdings: [], defaultAccountId: "", settings: Object.assign({}, DEFAULT_SETTINGS) };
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
  /* 總財產 = 各帳戶餘額（證券帳戶只算交割現金）＋持股市值，避免重複計算 */
  return state.accounts.reduce(function (acc, a) { return acc + accountBalance(a); }, 0)
    + holdingsTotals().value;
}

function addEntry(data) {
  var accountId = data.type === "company" ? ""
    : (data.accountId && accountById(data.accountId) ? data.accountId : defaultAccountId());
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
  var subParts = [];
  if (balance !== (Number(a.initialBalance) || 0)) subParts.push("起始 " + fmt(a.initialBalance));
  if (accountIconName(a) === "chart") subParts.push("交割現金（持股另計）");
  var sub = subParts.length ? '<div class="entry-sub">' + esc(subParts.join("　")) + "</div>" : "";
  var actions = withActions
    ? '<span class="entry-actions">' +
      '<button data-account-action="edit" data-id="' + a.id + '" title="編輯" aria-label="編輯帳戶">' + icon("pen") + "</button>" +
      '<button data-account-action="delete" data-id="' + a.id + '" title="刪除" aria-label="刪除帳戶">' + icon("trash") + "</button></span>"
    : "";
  return '<li><span class="entry-icon">' + accountBadgeHTML(a) + '</span>' +
    '<div class="entry-main"><div class="entry-title">' + esc(a.name) + "</div>" + sub + "</div>" +
    '<span class="entry-amount' + (balance < 0 ? " expense" : "") + '">' + fmt(balance) + "</span>" +
    actions + "</li>";
}
function renderAssets() {
  var has = state.accounts.length > 0 || (state.holdings || []).length > 0;
  document.getElementById("assets-empty").hidden = has;
  document.getElementById("assets-content").hidden = !has;
  document.getElementById("assets-total").textContent = fmt(totalAssets());
  var ht = holdingsTotals();
  document.getElementById("assets-holdings-row").hidden = !(state.holdings || []).length;
  document.getElementById("assets-holdings").textContent = fmt(ht.value);
  document.getElementById("assets-list").innerHTML =
    state.accounts.map(function (a) { return accountRow(a, false); }).join("");
}
function holdingRow(h) {
  var st = holdingStats(h);
  var cls = st.pnl > 0 ? "income" : (st.pnl < 0 ? "expense" : "");
  var acct = h.accountId ? accountById(h.accountId) : null;
  var where = acct ? acct.name : (h.broker || "");
  var title = [h.code, h.name].filter(Boolean).join(" ");
  var sub = (Number(h.shares) || 0).toLocaleString("zh-TW") + " 股・成本 " +
    fmt(h.costPrice) + (where ? "・" + where : "");
  return '<li><span class="entry-icon"><span class="account-badge">' + icon("chart") + "</span></span>" +
    '<div class="entry-main"><div class="entry-title">' + esc(title) + "</div>" +
    '<div class="entry-sub">' + esc(sub) + "</div>" +
    '<label class="holding-price-label">現價 NT$' +
    '<input class="holding-price-input" type="number" inputmode="decimal" min="0" step="0.01" ' +
    'data-holding-price="' + h.id + '" value="' + (Number(h.currentPrice) || 0) +
    '" aria-label="更新現價"></label></div>' +
    '<span class="holding-amounts"><span class="entry-amount">' + fmt(st.value) + "</span>" +
    '<small class="holding-pnl ' + cls + '">' + fmtSigned(st.pnl) +
    "（" + fmtPct(st.pct) + "）</small></span>" +
    '<span class="entry-actions">' +
    '<button data-holding-action="edit" data-id="' + h.id + '" title="編輯" aria-label="編輯持股">' + icon("pen") + "</button>" +
    '<button data-holding-action="delete" data-id="' + h.id + '" title="刪除" aria-label="刪除持股">' + icon("trash") + "</button></span></li>";
}
function renderHoldings() {
  var ht = holdingsTotals();
  document.getElementById("holdings-total-value").textContent = fmt(ht.value);
  document.getElementById("holdings-total-cost").textContent = fmt(ht.cost);
  var pnlEl = document.getElementById("holdings-total-pnl");
  pnlEl.textContent = fmtSigned(ht.pnl) + "（" +
    fmtPct(ht.cost > 0 ? ht.pnl / ht.cost * 100 : null) + "）";
  pnlEl.className = ht.pnl > 0 ? "income" : (ht.pnl < 0 ? "expense" : "");
  document.getElementById("holdings-list").innerHTML =
    (state.holdings || []).map(holdingRow).join("");
  document.getElementById("holdings-empty").hidden = (state.holdings || []).length > 0;
  /* 持股表單的證券帳戶選單：只列證券圖示帳戶，保留目前選擇 */
  var sel = document.getElementById("h-account");
  if (sel) {
    var prev = sel.value;
    sel.innerHTML = '<option value="">不指定（下方填券商）</option>' +
      state.accounts.filter(function (a) { return accountIconName(a) === "chart"; })
        .map(function (a) {
          return '<option value="' + a.id + '">' + esc(a.name) + "</option>";
        }).join("");
    sel.value = accountById(prev) ? prev : "";
  }
}
function renderAccounts() {
  document.getElementById("accounts-total").textContent = fmt(totalAssets());
  document.getElementById("accounts-list").innerHTML =
    state.accounts.map(function (a) { return accountRow(a, true); }).join("");
  document.getElementById("accounts-empty").hidden = state.accounts.length > 0;
  renderAccountGrid();
  renderHoldings();
}
/* 記一筆帳戶選擇：頁面最上方單一選擇器，快速記帳與手動表單共用（#f-account） */
function accountFieldLabel(type) {
  return type === "income" ? "存款帳戶" : "扣款帳戶";
}
function buildAccountChips(grid, selected) {
  grid.innerHTML = "";
  state.accounts.forEach(function (a) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip account-chip" + (a.id === selected ? " selected" : "");
    btn.innerHTML = accountBadgeHTML(a, true) +
      '<span class="account-chip-text"><span class="account-chip-name">' + esc(a.name) + "</span>" +
      '<small class="account-chip-balance">餘額 ' + fmt(accountBalance(a)) + "</small></span>";
    btn.setAttribute("aria-pressed", a.id === selected ? "true" : "false");
    btn.addEventListener("click", function () { renderAccountGrid(a.id); });
    grid.appendChild(btn);
  });
}
/* 橫向捲動邊緣漸層：依捲動位置標記左右是否還有更多帳戶 */
function updateAccountGridFade() {
  var grid = document.getElementById("entry-account-grid");
  if (!grid) return;
  var max = grid.scrollWidth - grid.clientWidth;
  grid.classList.toggle("can-scroll-left", max > 4 && grid.scrollLeft > 4);
  grid.classList.toggle("can-scroll-right", max > 4 && grid.scrollLeft < max - 4);
}
/* 選中的 chip 若不在可視範圍，橫向捲到看得見（只捲選擇器本身，不捲頁面） */
function scrollSelectedAccountChip(behavior) {
  var grid = document.getElementById("entry-account-grid");
  if (!grid || grid.hidden || !grid.clientWidth) return;
  var chip = grid.querySelector(".account-chip.selected");
  if (!chip) { updateAccountGridFade(); return; }
  var gridRect = grid.getBoundingClientRect();
  var chipRect = chip.getBoundingClientRect();
  if (chipRect.left < gridRect.left || chipRect.right > gridRect.right) {
    var target = grid.scrollLeft + (chipRect.left - gridRect.left) -
      (grid.clientWidth - chip.offsetWidth) / 2;
    grid.scrollTo({ left: Math.max(0, target), behavior: behavior || "auto" });
  }
  updateAccountGridFade();
}
function renderAccountGrid(selected) {
  var prevSelected = document.getElementById("f-account").value;
  if (arguments.length === 0) selected = prevSelected;
  /* 必選帳戶：未選/舊紀錄無帳戶/帳戶已刪除時，自動選上次使用（或第一個）帳戶 */
  if (!selected || !accountById(selected)) selected = defaultAccountId();
  document.getElementById("f-account").value = selected || "";
  var hasAccounts = state.accounts.length > 0;
  var grid = document.getElementById("entry-account-grid");
  var empty = document.getElementById("entry-account-empty");
  if (grid) {
    var prevScrollLeft = grid.scrollLeft;
    grid.hidden = !hasAccounts;
    buildAccountChips(grid, selected);
    /* 重建 chips 會重置捲動位置，還原後再視需要捲到選中 chip */
    grid.scrollLeft = prevScrollLeft;
    updateAccountGridFade();
    if (selected && selected !== prevSelected) {
      requestAnimationFrame(function () { scrollSelectedAccountChip("smooth"); });
    }
  }
  if (empty) empty.hidden = hasAccounts;
  syncAccountFieldVisibility();
}
function syncAccountFieldVisibility() { updateEntryAccountLabel(); }
/* 單一帳戶選擇器標籤：自然語言有輸入時依推測類型，否則依手動表單類型；
   公司提撥不影響現金帳戶，選擇器變淡並顯示說明（不隱藏，避免頁面跳動） */
function updateEntryAccountLabel() {
  var field = document.getElementById("entry-account-field");
  if (!field) return;
  var input = document.getElementById("nl-input");
  var parsed = input && input.value.trim() ? parseNaturalLanguage(input.value) : null;
  var type = parsed ? parsed.type : document.getElementById("f-type").value;
  var isCompany = type === "company";
  field.classList.toggle("is-disabled", isCompany);
  document.getElementById("entry-account-label").textContent =
    isCompany ? "扣款／存款帳戶" : accountFieldLabel(type);
  document.getElementById("entry-account-note").hidden = !isCompany;
  document.querySelectorAll("#entry-account-grid .chip").forEach(function (chip) {
    chip.disabled = isCompany;
  });
}
function updateNLAccountLabel() { updateEntryAccountLabel(); }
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
function syncPayFieldVisibility() {
  var isPay = document.getElementById("a-icon").value === "smartphone";
  document.getElementById("a-pay-field").hidden = !isPay;
  if (isPay) renderPaySelector(document.getElementById("a-pay-search").value);
}
function renderPaySelector(filter) {
  var q = String(filter || "").trim().toLowerCase();
  var selected = document.getElementById("a-pay").value;
  var list = document.getElementById("a-pay-list");
  list.innerHTML = "";
  var shown = 0;
  TAIWAN_PAY_PROVIDERS.forEach(function (pay) {
    var hay = (pay[1] + " " + pay[2]).toLowerCase();
    if (q && hay.indexOf(q) === -1) return;
    shown++;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bank-option" + (pay[0] === selected ? " selected" : "");
    btn.setAttribute("role", "option");
    btn.setAttribute("aria-selected", pay[0] === selected ? "true" : "false");
    btn.innerHTML = payBadgeHTML(pay) + "<span>" + esc(pay[1]) + "</span>";
    btn.addEventListener("click", function () { selectPay(pay[0]); });
    list.appendChild(btn);
  });
  document.getElementById("a-pay-empty").hidden = shown > 0;
}
function selectPay(payId) {
  var pay = payById(payId);
  if (!pay) return;
  var prev = payById(document.getElementById("a-pay").value);
  document.getElementById("a-pay").value = payId;
  accountIconManual = true;
  document.getElementById("a-icon").value = "smartphone";
  /* 名稱自動帶入業者名；已有自訂後綴（如「LINE Pay-日常」）換業者時保留後綴 */
  var nameInput = document.getElementById("a-name");
  var current = nameInput.value.trim();
  if (!current || TAIWAN_PAY_PROVIDERS.some(function (b) { return b[1] === current; })) {
    nameInput.value = pay[1];
  } else if (prev && current.indexOf(prev[1]) === 0) {
    nameInput.value = pay[1] + current.slice(prev[1].length);
  }
  renderAccountIconGrid("smartphone");
}
function renderAccountIconGrid(selected) {
  if (selected) document.getElementById("a-icon").value = normalizeAccountIcon(selected);
  var current = normalizeAccountIcon(document.getElementById("a-icon").value);
  document.getElementById("a-icon").value = current;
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
      if (opt[0] !== "smartphone") document.getElementById("a-pay").value = "";
      renderAccountIconGrid(opt[0]);
    });
    grid.appendChild(btn);
  });
  syncBankFieldVisibility();
  syncPayFieldVisibility();
}
function resetAccountForm() {
  document.getElementById("account-form").reset();
  document.getElementById("a-id").value = "";
  document.getElementById("a-bank").value = "";
  document.getElementById("a-bank-search").value = "";
  document.getElementById("a-pay").value = "";
  document.getElementById("a-pay-search").value = "";
  accountIconManual = false;
  renderAccountIconGrid("cash");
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
  document.getElementById("a-pay").value = (a.pay && payById(a.pay)) ? a.pay : "";
  document.getElementById("a-pay-search").value = "";
  renderAccountIconGrid(a.bank ? "landmark" : (a.pay ? "smartphone" : accountIconName(a)));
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
  /* 進入記一筆頁時，確保選中的帳戶 chip 在橫向捲動可視範圍內 */
  if (name === "add") {
    requestAnimationFrame(function () { scrollSelectedAccountChip("auto"); });
  }
}

function resetHoldingForm() {
  document.getElementById("holding-form").reset();
  document.getElementById("h-id").value = "";
  document.getElementById("holding-form-title").textContent = "新增持股";
  document.getElementById("h-submit").textContent = "新增持股";
  document.getElementById("h-cancel").hidden = true;
  renderHoldings();
}
function editHolding(id) {
  var h = (state.holdings || []).find(function (x) { return x.id === id; });
  if (!h) return;
  switchTab("settings");
  renderHoldings();
  document.getElementById("h-id").value = h.id;
  document.getElementById("h-code").value = h.code;
  document.getElementById("h-name").value = h.name;
  document.getElementById("h-shares").value = h.shares;
  document.getElementById("h-cost").value = h.costPrice;
  document.getElementById("h-price").value = h.currentPrice;
  document.getElementById("h-account").value = accountById(h.accountId) ? h.accountId : "";
  document.getElementById("h-broker").value = h.broker || "";
  document.getElementById("holding-form-title").textContent = "編輯持股";
  document.getElementById("h-submit").textContent = "儲存修改";
  document.getElementById("h-cancel").hidden = false;
  document.getElementById("h-code").focus();
}
function initHoldingForm() {
  document.getElementById("h-cancel").addEventListener("click", resetHoldingForm);
  document.getElementById("holding-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var feedback = document.getElementById("holding-feedback");
    var code = document.getElementById("h-code").value.trim().toUpperCase();
    var name = document.getElementById("h-name").value.trim();
    var shares = Number(document.getElementById("h-shares").value);
    var cost = Number(document.getElementById("h-cost").value);
    var priceRaw = document.getElementById("h-price").value;
    var price = priceRaw === "" ? cost : Number(priceRaw);
    if (!code || !(shares > 0) || isNaN(cost) || cost < 0 || isNaN(price) || price < 0) {
      feedback.textContent = "請填股票代號、股數（大於 0）、成本均價與現價。";
      return;
    }
    var data = {
      code: code, name: name, shares: shares, costPrice: cost, currentPrice: price,
      accountId: document.getElementById("h-account").value || "",
      broker: document.getElementById("h-broker").value.trim()
    };
    if (!accountById(data.accountId)) data.accountId = "";
    var id = document.getElementById("h-id").value;
    if (id) {
      var h = (state.holdings || []).find(function (x) { return x.id === id; });
      if (h) Object.assign(h, data);
      feedback.textContent = "持股已更新：" + code + " 市值 " + fmt(shares * price);
    } else {
      state.holdings = state.holdings || [];
      state.holdings.push(Object.assign({ id: uid() }, data));
      feedback.textContent = "已新增持股：" + code + " 市值 " + fmt(shares * price);
    }
    saveState(); renderAll(); resetHoldingForm();
    showToast("持股市值 " + fmt(holdingsTotals().value) + "，總財產 " + fmt(totalAssets()));
  });
  /* 持股列現價 inline 快速更新：改完離開欄位即存檔重算 */
  document.body.addEventListener("change", function (ev) {
    var input = ev.target.closest ? ev.target.closest("[data-holding-price]") : null;
    if (!input) return;
    var h = (state.holdings || []).find(function (x) { return x.id === input.dataset.holdingPrice; });
    if (!h) return;
    var price = Number(input.value);
    if (isNaN(price) || price < 0) { renderHoldings(); return; }
    h.currentPrice = price;
    saveState(); renderAll();
    showToast(h.code + " 現價 " + fmt(price) + "，市值 " + fmt(holdingStats(h).value));
  });
}

function initAccountForm() {
  ["assets-setup-btn", "assets-manage-btn"].forEach(function (id) {
    var btn = document.getElementById(id);
    if (btn) btn.addEventListener("click", goAccountSetup);
  });
  document.querySelectorAll(".account-setup-btn").forEach(function (btn) {
    btn.addEventListener("click", goAccountSetup);
  });
  function goAccountSetup() {
    switchTab("settings");
    setTimeout(function () { document.getElementById("a-name").focus(); }, 50);
  }
  resetAccountForm();
  document.getElementById("a-name").addEventListener("input", function (ev) {
    if (accountIconManual) return;
    var pay = payByName(ev.target.value);
    document.getElementById("a-pay").value = pay ? pay[0] : "";
    renderAccountIconGrid(recommendAccountIcon(ev.target.value));
  });
  document.getElementById("a-cancel").addEventListener("click", resetAccountForm);
  document.getElementById("a-bank-search").addEventListener("input", function (ev) {
    renderBankSelector(ev.target.value);
  });
  document.getElementById("a-pay-search").addEventListener("input", function (ev) {
    renderPaySelector(ev.target.value);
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
    var iconName = normalizeAccountIcon(document.getElementById("a-icon").value, name);
    var bankId = iconName === "landmark" ? document.getElementById("a-bank").value : "";
    if (bankId && !bankById(bankId)) bankId = "";
    var payId = iconName === "smartphone" ? document.getElementById("a-pay").value : "";
    if (payId && !payById(payId)) payId = "";
    if (id) {
      var a = accountById(id);
      if (a) {
        var effects = accountBalance(a) - (Number(a.initialBalance) || 0);
        a.name = name;
        a.initialBalance = balance - effects;
        a.icon = iconName;
        a.bank = bankId;
        a.pay = payId;
      }
      feedback.textContent = "帳戶已更新：" + name + " " + fmt(balance);
    } else {
      var created = { id: uid(), name: name, initialBalance: balance, icon: iconName, bank: bankId, pay: payId };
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
  var accountGrid = document.getElementById("entry-account-grid");
  if (accountGrid) {
    accountGrid.addEventListener("scroll", updateAccountGridFade, { passive: true });
  }
  window.addEventListener("resize", updateAccountGridFade);
  initAccountForm();
  initHoldingForm();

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
  document.getElementById("nl-input").addEventListener("input", updateNLAccountLabel);
  function submitNL() {
    var input = document.getElementById("nl-input");
    var feedback = document.getElementById("nl-feedback");
    var parsed = parseNaturalLanguage(input.value);
    if (!parsed) {
      feedback.textContent = "看不懂金額，試試「午餐 120」這種格式。";
      return;
    }
    parsed.accountId = parsed.type === "company"
      ? "" : document.getElementById("f-account").value;
    var entry = addEntry(parsed);
    var acct = entry.accountId ? accountById(entry.accountId) : null;
    feedback.textContent = "已入帳：" + TYPE_LABELS[entry.type] + "・" + entry.category +
      " " + fmt(entry.amount) + "（" + entry.note + "）" +
      (acct ? "，" + accountFieldLabel(entry.type) + "：" + acct.name +
        "，餘額 " + fmt(accountBalance(acct)) : "");
    input.value = "";
    updateNLAccountLabel();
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
    if (data.type !== "company" && !(data.accountId && accountById(data.accountId))) {
      data.accountId = defaultAccountId();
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
    var savedAcct = data.accountId ? accountById(data.accountId) : null;
    showToast((id ? "已更新：" : "已入帳：") + TYPE_LABELS[data.type] + "・" + data.category + " " + fmt(data.amount) +
      (savedAcct ? "，" + accountFieldLabel(data.type) + " " + savedAcct.name +
        " 餘額 " + fmt(accountBalance(savedAcct)) : ""));
  });
  document.getElementById("f-cancel").addEventListener("click", resetForm);

  document.body.addEventListener("click", function (ev) {
    var hbtn = ev.target.closest("button[data-holding-action]");
    if (hbtn) {
      if (hbtn.dataset.holdingAction === "edit") editHolding(hbtn.dataset.id);
      if (hbtn.dataset.holdingAction === "delete") {
        var holding = (state.holdings || []).find(function (x) { return x.id === hbtn.dataset.id; });
        if (holding && confirm("刪除持股「" + [holding.code, holding.name].filter(Boolean).join(" ") + "」？")) {
          state.holdings = state.holdings.filter(function (x) { return x.id !== holding.id; });
          if (document.getElementById("h-id").value === holding.id) resetHoldingForm();
          saveState(); renderAll();
        }
      }
      return;
    }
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
      app: "bookkeeping-pwa", version: 3, exportedAt: new Date().toISOString(),
      settings: state.settings, entries: state.entries,
      accounts: state.accounts, holdings: state.holdings || [], defaultAccountId: state.defaultAccountId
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
      state.holdings = normalizeHoldings(data.holdings);
      state.defaultAccountId = state.accounts.some(function (a) { return a.id === data.defaultAccountId; })
        ? data.defaultAccountId : (state.accounts.length ? state.accounts[0].id : "");
      state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
      saveState(); renderSettings(); renderAll(); resetForm(); resetAccountForm(); resetHoldingForm();
      feedback.textContent = "已匯入 " + state.entries.length + " 筆紀錄、" +
        state.accounts.length + " 個帳戶、" + state.holdings.length + " 檔持股。";
    }).catch(function () {
      feedback.textContent = "匯入失敗：檔案不是有效的備份 JSON。";
    });
    ev.target.value = "";
  });

  document.getElementById("btn-clear").addEventListener("click", function () {
    if (!confirm("確定清除全部紀錄與設定？此動作無法復原。")) return;
    state = { entries: [], accounts: [], holdings: [], defaultAccountId: "", settings: Object.assign({}, DEFAULT_SETTINGS) };
    saveState(); renderSettings(); renderAll(); resetForm(); resetAccountForm(); resetHoldingForm();
  });

  renderSettings();
  renderAll();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* 離線功能失敗不影響記帳 */ });
  }
}

document.addEventListener("DOMContentLoaded", init);
