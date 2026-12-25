"use strict";
/* 記帳 PWA v1 — 資料存 localStorage，可匯出/匯入 JSON。
   帳務模型四類：income 收入 / expense 支出 / transfer 轉移（不算支出）/ company 公司提撥（獨立追蹤）。 */

var STORAGE_KEY = "bookkeeping-pwa-v1";

var CATEGORIES = {
  expense: ["食品酒水", "居家物業", "行車交通", "休閒娛樂", "進修學習", "醫療保健",
    "金融保險", "運動健身", "購物", "送禮", "稅金", "其他雜項"],
  income: ["薪資", "分紅", "三節獎金", "女友協助還款", "投資收益", "其他收入"],
  transfer: ["還一般貸款本金", "存預備金", "ETF投入", "持股信託自提", "帳戶轉帳", "其他轉移"],
  company: ["公司信託提撥"]
};
/* 每個分類的子選項（選填，點分類後出現 chips，再點一次取消；公費是居家物業的子選項） */
var SUBCATEGORIES = {
  expense: {
    "食品酒水": ["早餐", "午餐", "晚餐", "宵夜", "咖啡廳", "飲料", "酒類", "零食", "食材採買", "聚餐"],
    "居家物業": ["房租", "房貸", "管理費", "公費", "水電瓦斯", "網路電信", "修繕", "家具家電", "清潔用品"],
    "行車交通": ["加油", "停車", "大眾運輸", "計程車", "維修保養", "過路費"],
    "休閒娛樂": ["電影", "遊戲", "旅遊", "展覽演出", "串流訂閱", "書籍音樂"],
    "進修學習": ["課程", "書籍", "考試證照", "語言", "研討會"],
    "醫療保健": ["門診", "藥品", "健檢", "牙科", "眼科", "保健品"],
    "金融保險": ["保險費", "信用卡費", "貸款利息", "手續費", "投資損失"],
    "運動健身": ["羽球", "健身房", "器材裝備", "課程教練", "賽事報名"],
    "購物": ["服飾", "鞋包", "3C家電", "美妝保養", "網購", "日用品"],
    "送禮": ["生日禮物", "紅包禮金", "節日送禮", "請客", "彌月婚禮"],
    "稅金": ["房屋稅", "地價稅", "所得稅", "牌照稅", "燃料稅", "其他稅費"],
    "其他雜項": ["通訊費", "訂閱", "代墊分攤", "其他"]
  },
  income: {
    "薪資": ["月薪", "加班費", "津貼"],
    "分紅": ["季度分紅", "年度分紅"],
    "三節獎金": ["春節", "端午", "中秋"],
    "女友協助還款": ["每月協助", "額外協助"],
    "投資收益": ["股息", "利息", "價差"],
    "其他收入": ["租金", "兼職", "補助", "其他"]
  },
  transfer: {
    "還一般貸款本金": ["每月還款", "提前還款"],
    "存預備金": ["每月存入", "額外存入"],
    "ETF投入": ["定期定額", "單筆投入"],
    "持股信託自提": ["每月自提", "額外自提"],
    "帳戶轉帳": ["自己帳戶", "他人轉帳"],
    "其他轉移": ["其他"]
  },
  company: { "公司信託提撥": ["每月提撥"] }
};
/* 使用者自訂子分類：state.customSubcategories {type:{category:[names]}}，與內建子分類合併顯示。
   CUSTOM_SUBCATEGORIES 與 state 指向同一物件，讓 loadState 正規化紀錄前就能先載入。 */
var CUSTOM_SUBCATEGORIES = {};
var CUSTOM_SUBCATEGORY_MAX_LENGTH = 20;
function normalizeCustomSubcategories(input) {
  var out = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  Object.keys(CATEGORIES).forEach(function (type) {
    var byCategory = input[type];
    if (!byCategory || typeof byCategory !== "object" || Array.isArray(byCategory)) return;
    CATEGORIES[type].forEach(function (category) {
      var list = byCategory[category];
      if (!Array.isArray(list)) return;
      var builtin = (SUBCATEGORIES[type] || {})[category] || [];
      var seen = {};
      var names = [];
      list.forEach(function (value) {
        var name = String(value == null ? "" : value).trim();
        if (!name || Array.from(name).length > CUSTOM_SUBCATEGORY_MAX_LENGTH) return;
        if (builtin.indexOf(name) !== -1 || seen[name]) return;
        seen[name] = true;
        names.push(name);
      });
      if (names.length) {
        if (!out[type]) out[type] = {};
        out[type][category] = names;
      }
    });
  });
  return out;
}
function customSubcategoriesFor(type, category) {
  return (((CUSTOM_SUBCATEGORIES || {})[type] || {})[category] || []).slice();
}
function isCustomSubcategory(type, category, subcategory) {
  return customSubcategoriesFor(type, category).indexOf(String(subcategory || "").trim()) !== -1;
}
function subcategoriesFor(type, category) {
  return ((SUBCATEGORIES[type] || {})[category] || []).concat(customSubcategoriesFor(type, category));
}
function validSubcategory(type, category, subcategory) {
  var sub = String(subcategory || "").trim();
  if (!sub || Array.from(sub).length > CUSTOM_SUBCATEGORY_MAX_LENGTH) return "";
  /* 內建與自訂子分類都有效；已刪除的自訂子分類若仍在舊紀錄裡，也保留名稱不洗掉。 */
  return sub;
}
function addCustomSubcategory(type, category, name) {
  var clean = String(name == null ? "" : name).trim();
  if (!CATEGORIES[type] || CATEGORIES[type].indexOf(category) === -1) {
    return { ok: false, error: "請先選擇分類。" };
  }
  if (!clean) return { ok: false, error: "請輸入子分類名稱。" };
  if (Array.from(clean).length > CUSTOM_SUBCATEGORY_MAX_LENGTH) {
    return { ok: false, error: "子分類名稱最多 " + CUSTOM_SUBCATEGORY_MAX_LENGTH + " 個字。" };
  }
  if (subcategoriesFor(type, category).indexOf(clean) !== -1) {
    return { ok: false, error: "「" + clean + "」已經是這個分類的子分類了。" };
  }
  if (!CUSTOM_SUBCATEGORIES[type]) CUSTOM_SUBCATEGORIES[type] = {};
  if (!Array.isArray(CUSTOM_SUBCATEGORIES[type][category])) CUSTOM_SUBCATEGORIES[type][category] = [];
  CUSTOM_SUBCATEGORIES[type][category].push(clean);
  if (typeof state !== "undefined" && state) state.customSubcategories = CUSTOM_SUBCATEGORIES;
  return { ok: true, name: clean };
}
function deleteCustomSubcategory(type, category, name) {
  var clean = String(name || "").trim();
  var list = ((CUSTOM_SUBCATEGORIES[type] || {})[category] || []);
  var index = list.indexOf(clean);
  if (index === -1) return false;
  list.splice(index, 1);
  if (!list.length) delete CUSTOM_SUBCATEGORIES[type][category];
  if (CUSTOM_SUBCATEGORIES[type] && !Object.keys(CUSTOM_SUBCATEGORIES[type]).length) {
    delete CUSTOM_SUBCATEGORIES[type];
  }
  if (typeof state !== "undefined" && state) state.customSubcategories = CUSTOM_SUBCATEGORIES;
  return true;
}
function categoryLabel(category, subcategory) {
  return category + (subcategory ? "・" + subcategory : "");
}
var TYPE_LABELS = { income: "收入", expense: "支出", transfer: "轉移", company: "公司提撥" };
/* 已移除的舊支出分類 → 新分類（舊紀錄/匯入備份載入時自動遷移，不遺失） */
var LEGACY_EXPENSE_CATEGORY_MAP = {
  "交流通訊": "其他雜項", "人情往來": "送禮", "房屋持有成本": "居家物業",
  "訂閱服務": "其他雜項", "共同支出/代墊": "其他雜項", "房貸利息": "居家物業",
  "公費": "居家物業"
};
/* 舊分類遷移時一併帶的子分類（公費→居家物業・公費） */
var LEGACY_EXPENSE_SUBCATEGORY_MAP = {
  "交流通訊": "通訊費", "訂閱服務": "訂閱", "共同支出/代墊": "代墊分攤",
  "房貸利息": "房貸", "公費": "公費"
};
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
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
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
  chevron: '<path d="M6 9.5l6 6 6-6"/>',
  scale: '<path d="M12 4v16M6 20h12"/><path d="M12 6H5m7 0h7"/><path d="M5 6l-2.5 6a3.8 3.8 0 0 0 5 0zM19 6l-2.5 6a3.8 3.8 0 0 0 5 0z"/>',
  zap: '<path d="M13 2L4.5 13.5H11L9.5 22 19 10h-6.5z"/>',
  wifi: '<path d="M2.5 9a15 15 0 0 1 19 0M5.5 12.5a10.5 10.5 0 0 1 13 0M8.6 16a6 6 0 0 1 6.8 0"/><circle cx="12" cy="19.5" r="1.1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  bag: '<path d="M5 8h14l-1.2 12.2a1.8 1.8 0 0 1-1.8 1.8H8a1.8 1.8 0 0 1-1.8-1.8z"/><path d="M8.5 10V6.5a3.5 3.5 0 0 1 7 0V10"/>',
  receipt: '<path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z"/><path d="M9 8h6M9 12h6"/>',
  parking: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M10 17V7h3.5a3 3 0 0 1 0 6H10"/>'
};
var CATEGORY_ICONS = {
  "食品酒水": "utensils", "居家物業": "home", "行車交通": "car",
  "休閒娛樂": "ticket", "進修學習": "book", "醫療保健": "heart",
  "金融保險": "shield", "公費": "users", /* 公費為居家物業子選項，圖示供每月定期用 */ "運動健身": "dumbbell",
  "購物": "bag", "送禮": "gift", "稅金": "receipt", "其他雜項": "grid",
  "訂閱服務": "repeat", /* 定期專屬分類仍用此圖示 */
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
var RECURRING_CATEGORY_ICONS = {
  "房貸": "home", "信貸": "percent", "車貸": "car", "信用卡費": "card",
  "保險費": "shield", "房租": "key", "管理費": "building", "水電瓦斯": "zap",
  "電信費": "smartphone", "網路費": "wifi", "學費/補習": "book",
  "健身房": "dumbbell", "停車費": "parking", "定期定額投資": "pie",
  "孝親費": "heart", "其他定期": "grid",
  "租金收入": "key", "股息/利息": "coin", "兼職收入": "clock",
  "補助": "gift", "其他定期收入": "plus"
};
function categoryIcon(category, cls) {
  return icon(CATEGORY_ICONS[category] || RECURRING_CATEGORY_ICONS[category] || "dots", cls);
}

/* ---------- 帳戶圖示：依名稱自動推薦，使用者可自選 ---------- */
var ACCOUNT_ICON_OPTIONS = [
  ["landmark", "銀行"], ["cash", "現金"], ["card", "信用卡"],
  ["smartphone", "手機支付"]
];
/* 舊版帳戶圖示對應：錢包/存錢筒/保險箱與現金同性質 → 現金；
   證券帳戶已由「我的持股」區取代，交割現金本來就在銀行 → 銀行 */
var LEGACY_ACCOUNT_ICONS = { wallet: "cash", piggy: "cash", safe: "cash", chart: "landmark" };
function recommendAccountIcon(name) {
  var n = String(name || "").toLowerCase();
  if (/信用卡|credit/.test(n)) return "card";
  if (/證券|securities|broker/.test(n)) return "landmark";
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

/* 持股：選完標的後填庫存股數與成本均價；現價依重新整理抓取為準、不可手動修改（新增後未抓取前暫以成本均價計算，編輯同標的保留已抓取現價）；券商自由填寫（舊資料的 accountId 仍保留顯示） */
function normalizeEntries(list) {
  if (!Array.isArray(list)) return [];
  var seen = {};
  return list.filter(function (e) { return e && typeof e === "object"; }).map(function (e) {
    var type = TYPE_LABELS[e.type] ? e.type : "expense";
    var cats = CATEGORIES[type] || [];
    var id = typeof e.id === "string" && e.id && !seen[e.id] ? e.id : uid();
    seen[id] = true;
    var category = cats.indexOf(e.category) !== -1 ? e.category
      : (type === "expense" && LEGACY_EXPENSE_CATEGORY_MAP[e.category]
        ? LEGACY_EXPENSE_CATEGORY_MAP[e.category] : (cats[cats.length - 1] || ""));
    var subcategory = validSubcategory(type, category, e.subcategory);
    if (!subcategory && type === "expense" && LEGACY_EXPENSE_SUBCATEGORY_MAP[e.category]) {
      subcategory = validSubcategory(type, category, LEGACY_EXPENSE_SUBCATEGORY_MAP[e.category]);
    }
    return {
      id: id,
      date: /^\d{4}-\d{2}-\d{2}$/.test(e.date || "") ? e.date : todayStr(),
      type: type,
      category: category,
      subcategory: subcategory,
      amount: Math.abs(Number(e.amount) || 0),
      note: String(e.note || ""),
      necessity: e.necessity === "必要" || e.necessity === "想要" ? e.necessity : "",
      tags: Array.isArray(e.tags) ? e.tags.filter(function (t) { return typeof t === "string"; }) : [],
      accountId: type === "company" ? "" : (typeof e.accountId === "string" ? e.accountId : ""),
      createdAt: Number(e.createdAt) || 0
    };
  });
}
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
/* 計劃目標：使用者自訂還款/存錢目標，進度手動維護（快速加金額），不與記帳紀錄連動，避免重複計算 */
var GOAL_TYPE_LABELS = { repay: "還款", save: "存錢" };
function validDateStr(v) {
  var m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var ok = d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
  return ok ? v : "";
}
function normalizeGoals(list) {
  if (!Array.isArray(list)) return [];
  var seen = {};
  return list.filter(function (g) {
    return g && typeof g.name === "string" && g.name.trim() && (Number(g.targetAmount) || 0) > 0;
  }).map(function (g) {
    var id = typeof g.id === "string" && g.id && !seen[g.id] ? g.id : uid();
    seen[id] = true;
    return {
      id: id,
      name: g.name.trim(),
      type: GOAL_TYPE_LABELS[g.type] ? g.type : "save",
      targetAmount: Math.max(0, Number(g.targetAmount) || 0),
      currentAmount: Math.max(0, Number(g.currentAmount) || 0),
      targetDate: validDateStr(g.targetDate),
      monthlyAmount: Math.max(0, Number(g.monthlyAmount) || 0),
      createdAt: Number(g.createdAt) || 0
    };
  });
}

/* 每月定期收入/支出：在記一筆頁設定、首頁顯示；一鍵入帳本月，postedMonths 防重複 */
var RECURRING_TYPE_LABELS = { income: "收入", expense: "支出" };
/* 定期專屬分類：跟一般記帳分類區隔（房貸/信貸/保險等固定項目），入帳時再對應回一般分類讓月報一致 */
var RECURRING_CATEGORIES = {
  expense: ["房貸", "信貸", "車貸", "信用卡費", "保險費", "房租", "管理費", "水電瓦斯",
    "電信費", "網路費", "訂閱服務", "學費/補習", "健身房", "停車費", "定期定額投資",
    "孝親費", "公費", "其他定期"],
  income: ["薪資", "租金收入", "股息/利息", "兼職收入", "補助", "其他定期收入"]
};
/* 入帳對應：定期分類 → [紀錄類型, 一般分類]。定期定額投資屬轉移（不算支出），其餘維持收入/支出 */
var RECURRING_POST_MAP = {
  "房貸": ["expense", "居家物業", "房貸"], "信貸": ["expense", "金融保險", ""],
  "車貸": ["expense", "行車交通", ""], "信用卡費": ["expense", "金融保險", "信用卡費"],
  "保險費": ["expense", "金融保險", "保險費"], "房租": ["expense", "居家物業", "房租"],
  "管理費": ["expense", "居家物業", "管理費"], "水電瓦斯": ["expense", "居家物業", "水電瓦斯"],
  "電信費": ["expense", "其他雜項", "通訊費"], "網路費": ["expense", "居家物業", "網路電信"],
  "訂閱服務": ["expense", "其他雜項", "訂閱"], "學費/補習": ["expense", "進修學習", "課程"],
  "健身房": ["expense", "運動健身", "健身房"], "停車費": ["expense", "行車交通", "停車"],
  "定期定額投資": ["transfer", "ETF投入", "定期定額"], "孝親費": ["expense", "其他雜項", ""],
  "公費": ["expense", "居家物業", "公費"], "其他定期": ["expense", "其他雜項", "其他"],
  "薪資": ["income", "薪資", "月薪"], "租金收入": ["income", "其他收入", "租金"],
  "股息/利息": ["income", "投資收益", ""], "兼職收入": ["income", "其他收入", "兼職"],
  "補助": ["income", "其他收入", "補助"], "其他定期收入": ["income", "其他收入", "其他"]
};
/* 舊版定期項目用一般分類，遷移到定期分類：先看名稱關鍵字，再看舊分類對應，最後其他定期 */
var LEGACY_RECURRING_CATEGORY_MAP = {
  expense: { "交流通訊": "電信費", "進修學習": "學費/補習", "金融保險": "保險費",
    "房屋持有成本": "管理費", "房貸利息": "房貸", "公費": "公費",
    "運動健身": "健身房", "訂閱服務": "訂閱服務" },
  income: { "薪資": "薪資", "分紅": "股息/利息", "投資收益": "股息/利息" }
};
function inferRecurringCategory(type, name) {
  var n = String(name || "");
  var rules = type === "income" ? [
    [/薪資|薪水|工資/, "薪資"], [/租金|房租收入/, "租金收入"],
    [/股息|配息|利息|分紅/, "股息/利息"], [/兼職|外快|打工/, "兼職收入"],
    [/補助|津貼/, "補助"]
  ] : [
    [/房貸/, "房貸"], [/信貸|信用貸款/, "信貸"], [/車貸/, "車貸"],
    [/信用卡/, "信用卡費"], [/保險|保費/, "保險費"], [/房租|租金/, "房租"],
    [/管理費/, "管理費"], [/水電|電費|水費|瓦斯/, "水電瓦斯"],
    [/電信|手機費|電話費/, "電信費"], [/網路|寬頻/, "網路費"],
    [/訂閱|netflix|spotify|icloud/i, "訂閱服務"], [/學費|補習|課程/, "學費/補習"],
    [/健身/, "健身房"], [/停車/, "停車費"], [/定期定額|etf|投資/i, "定期定額投資"],
    [/孝親|給爸媽|給父母/, "孝親費"], [/公費/, "公費"]
  ];
  for (var i = 0; i < rules.length; i++) if (rules[i][0].test(n)) return rules[i][1];
  return "";
}
function migrateRecurringCategory(type, category, name) {
  var cats = RECURRING_CATEGORIES[type] || [];
  if (cats.indexOf(category) !== -1) return category;
  var inferred = inferRecurringCategory(type, name);
  if (inferred) return inferred;
  var legacy = (LEGACY_RECURRING_CATEGORY_MAP[type] || {})[category];
  if (legacy) return legacy;
  return type === "income" ? "其他定期收入" : "其他定期";
}
function normalizeRecurring(list) {
  if (!Array.isArray(list)) return [];
  var seen = {};
  return list.filter(function (r) {
    return r && typeof r.name === "string" && r.name.trim() && Math.abs(Number(r.amount) || 0) > 0;
  }).map(function (r) {
    var type = RECURRING_TYPE_LABELS[r.type] ? r.type : "expense";
    var id = typeof r.id === "string" && r.id && !seen[r.id] ? r.id : uid();
    seen[id] = true;
    var posted = [];
    (Array.isArray(r.postedMonths) ? r.postedMonths : []).forEach(function (ym) {
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(ym || "") && posted.indexOf(ym) === -1) posted.push(ym);
    });
    return {
      id: id,
      name: r.name.trim(),
      type: type,
      amount: Math.abs(Number(r.amount) || 0),
      day: Math.min(31, Math.max(1, Math.round(Number(r.day) || 1))),
      category: migrateRecurringCategory(type, r.category, r.name),
      accountId: typeof r.accountId === "string" ? r.accountId : "",
      postedMonths: posted.sort(),
      createdAt: Number(r.createdAt) || 0
    };
  });
}
function recurringById(id) {
  return (state.recurring || []).find(function (r) { return r.id === id; }) || null;
}
function recurringTotals(list) {
  return (list || state.recurring || []).reduce(function (acc, r) {
    if (r.type === "income") acc.income += Number(r.amount) || 0;
    else acc.expense += Number(r.amount) || 0;
    acc.net = acc.income - acc.expense;
    return acc;
  }, { income: 0, expense: 0, net: 0 });
}
function recurringDueDate(item, year, monthIndex) {
  var last = new Date(year, monthIndex + 1, 0).getDate();
  return new Date(year, monthIndex, Math.min(item.day, last));
}
function recurringPosted(item, ym) {
  return (item.postedMonths || []).indexOf(ym) !== -1;
}
function nextRecurringDue(item, now) {
  now = now || new Date();
  var due = recurringDueDate(item, now.getFullYear(), now.getMonth());
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (due < today || recurringPosted(item, monthStr(now))) {
    due = recurringDueDate(item, now.getFullYear(), now.getMonth() + 1);
  }
  return due;
}
function sortedRecurring(list) {
  return (list || state.recurring || []).slice().sort(function (a, b) {
    if (a.day !== b.day) return a.day - b.day;
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
}
/* 一鍵入帳本月：已入帳回 null（防重複）；日期用本月到期日（月底自動 clamp） */
function postRecurring(id, now) {
  var item = recurringById(id);
  if (!item) return null;
  now = now || new Date();
  var ym = monthStr(now);
  if (recurringPosted(item, ym)) return null;
  var mapped = RECURRING_POST_MAP[item.category] || [item.type, item.category];
  var entry = addEntry({
    type: mapped[0],
    category: mapped[1],
    subcategory: mapped[2] || "",
    amount: item.amount,
    date: todayStr(recurringDueDate(item, now.getFullYear(), now.getMonth())),
    note: item.name,
    accountId: item.accountId
  });
  item.postedMonths = (item.postedMonths || []).concat([ym]).sort();
  saveState();
  renderAll();
  return entry;
}
function goalStats(g, now) {
  now = now || new Date();
  var target = Math.max(0, Number(g.targetAmount) || 0);
  var current = Math.max(0, Number(g.currentAmount) || 0);
  var remaining = Math.max(0, target - current);
  var pct = target > 0 ? Math.min(100, current / target * 100) : 0;
  var monthly = Math.max(0, Number(g.monthlyAmount) || 0);
  var monthsToFinish = remaining <= 0 ? 0 : (monthly > 0 ? Math.ceil(remaining / monthly) : null);
  var requiredMonthly = null, monthsLeft = null, overdue = false;
  if (g.targetDate && remaining > 0) {
    var td = new Date(g.targetDate + "T00:00:00");
    if (!isNaN(td)) {
      monthsLeft = (td.getFullYear() - now.getFullYear()) * 12 + (td.getMonth() - now.getMonth());
      if (td.getDate() < now.getDate()) monthsLeft -= 1;
      if (monthsLeft < 0) { overdue = true; requiredMonthly = remaining; }
      else requiredMonthly = Math.ceil(remaining / Math.max(1, monthsLeft));
    }
  }
  return {
    target: target, current: current, remaining: remaining, pct: pct,
    done: remaining <= 0, monthly: monthly, monthsToFinish: monthsToFinish,
    requiredMonthly: requiredMonthly, monthsLeft: monthsLeft, overdue: overdue
  };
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
function fmtPrice(n) {
  /* 每股價格保留小數（台股報價至多 2 位），金額欄位仍用 fmt() 取整 */
  return "NT$" + (Number(n) || 0).toLocaleString("zh-TW", { maximumFractionDigits: 2 });
}

/* 關鍵字 → [type, category, subcategory]，自然語言自動分類用（順序即優先序，子分類可留空） */
var KEYWORD_RULES = [
  /* 先攔「送女友禮物」這類支出，避免被下面的「女友」誤判成協助還款收入 */
  [["女友生日", "女友禮物", "送女友"], "expense", "送禮", "生日禮物"],
  [["請女友"], "expense", "送禮", "請客"],
  [["加班費", "加班"], "income", "薪資", "加班費"],
  [["津貼"], "income", "薪資", "津貼"],
  [["薪水", "薪資", "工資"], "income", "薪資", "月薪"],
  [["分紅", "紅利"], "income", "分紅", ""],
  [["春節", "過年獎金", "年終獎金"], "income", "三節獎金", "春節"],
  [["端午"], "income", "三節獎金", "端午"],
  [["中秋"], "income", "三節獎金", "中秋"],
  [["三節", "獎金", "年終"], "income", "三節獎金", ""],
  [["女友", "協助還款"], "income", "女友協助還款", "每月協助"],
  [["股息", "配息"], "income", "投資收益", "股息"],
  [["利息收入"], "income", "投資收益", "利息"],
  [["租金收入", "收租"], "income", "其他收入", "租金"],
  [["兼職", "外快"], "income", "其他收入", "兼職"],
  [["補助", "津貼收入"], "income", "其他收入", "補助"],
  [["提前還款"], "transfer", "還一般貸款本金", "提前還款"],
  [["還貸款", "還本金", "還一般貸款"], "transfer", "還一般貸款本金", ""],
  [["預備金"], "transfer", "存預備金", ""],
  [["定期定額"], "transfer", "ETF投入", "定期定額"],
  [["etf投入", "etf ", "0050", "006208"], "transfer", "ETF投入", "單筆投入"], /* 裸 "etf" 會誤判 netflix */
  [["信託自提", "持股信託"], "transfer", "持股信託自提", "每月自提"],
  [["公司提撥", "公提"], "company", "公司信託提撥", "每月提撥"],
  [["房屋稅"], "expense", "稅金", "房屋稅"],
  [["地價稅"], "expense", "稅金", "地價稅"],
  [["所得稅"], "expense", "稅金", "所得稅"],
  [["牌照稅"], "expense", "稅金", "牌照稅"],
  [["燃料稅"], "expense", "稅金", "燃料稅"],
  [["稅金", "繳稅"], "expense", "稅金", "其他稅費"],
  [["房貸利息", "房貸"], "expense", "居家物業", "房貸"],
  [["貸款利息", "信貸利息"], "expense", "金融保險", "貸款利息"],
  [["房租"], "expense", "居家物業", "房租"],
  [["公費"], "expense", "居家物業", "公費"],
  [["管理費"], "expense", "居家物業", "管理費"],
  [["修繕", "維修房子"], "expense", "居家物業", "修繕"],
  [["水電", "電費", "水費", "瓦斯"], "expense", "居家物業", "水電瓦斯"],
  [["網路費", "寬頻"], "expense", "居家物業", "網路電信"],
  /* 送禮排在食品/購物前：「買禮物」「請客吃飯」不被購物或食品搶走 */
  [["生日禮物"], "expense", "送禮", "生日禮物"],
  [["紅包", "禮金"], "expense", "送禮", "紅包禮金"],
  [["彌月", "喜酒", "婚禮"], "expense", "送禮", "彌月婚禮"],
  [["請客"], "expense", "送禮", "請客"],
  [["節日送禮", "送禮"], "expense", "送禮", "節日送禮"],
  [["禮物"], "expense", "送禮", ""],
  /* 食品子分類先於泛用「餐/吃」 */
  [["早餐"], "expense", "食品酒水", "早餐"],
  [["午餐"], "expense", "食品酒水", "午餐"],
  [["晚餐"], "expense", "食品酒水", "晚餐"],
  [["宵夜"], "expense", "食品酒水", "宵夜"],
  [["咖啡廳", "咖啡"], "expense", "食品酒水", "咖啡廳"],
  [["飲料", "手搖", "珍奶", "奶茶"], "expense", "食品酒水", "飲料"],
  [["啤酒", "紅酒", "酒類"], "expense", "食品酒水", "酒類"],
  [["零食", "餅乾", "糖果"], "expense", "食品酒水", "零食"],
  [["食材", "買菜", "採買"], "expense", "食品酒水", "食材採買"],
  [["聚餐"], "expense", "食品酒水", "聚餐"],
  [["便當", "餐", "吃", "超商", "便利商店", "外送", "酒"], "expense", "食品酒水", ""],
  [["加油", "油錢"], "expense", "行車交通", "加油"],
  [["停車"], "expense", "行車交通", "停車"],
  [["計程車", "uber"], "expense", "行車交通", "計程車"],
  [["過路費", "etc"], "expense", "行車交通", "過路費"],
  [["維修保養", "保養車", "修車"], "expense", "行車交通", "維修保養"],
  [["捷運", "公車", "高鐵", "台鐵", "悠遊卡"], "expense", "行車交通", "大眾運輸"],
  /* 購物不放裸「買」，避免「買午餐/買咖啡」被搶 */
  [["網購", "蝦皮", "momo", "pchome"], "expense", "購物", "網購"],
  [["衣服", "服飾", "褲子", "外套"], "expense", "購物", "服飾"],
  [["鞋", "包包"], "expense", "購物", "鞋包"],
  [["化妝品", "保養品", "美妝"], "expense", "購物", "美妝保養"],
  [["電腦", "平板", "耳機", "3c"], "expense", "購物", "3C家電"],
  [["日用品", "衛生紙"], "expense", "購物", "日用品"],
  [["購物"], "expense", "購物", ""],
  [["手機費", "電信", "電話費"], "expense", "其他雜項", "通訊費"],
  [["netflix", "spotify", "youtube", "串流"], "expense", "休閒娛樂", "串流訂閱"],
  [["訂閱", "icloud"], "expense", "其他雜項", "訂閱"],
  [["代墊", "先付", "分攤"], "expense", "其他雜項", "代墊分攤"],
  /* 運動：器材先於羽球，避免「羽球拍」只歸羽球 */
  [["穿線", "球拍", "球鞋", "器材", "裝備"], "expense", "運動健身", "器材裝備"],
  [["羽球", "羽毛球", "球場"], "expense", "運動健身", "羽球"],
  [["健身房", "健身"], "expense", "運動健身", "健身房"],
  [["教練"], "expense", "運動健身", "課程教練"],
  [["賽事", "比賽報名"], "expense", "運動健身", "賽事報名"],
  [["運動"], "expense", "運動健身", ""],
  [["電影"], "expense", "休閒娛樂", "電影"],
  [["遊戲"], "expense", "休閒娛樂", "遊戲"],
  [["旅遊", "旅行", "機票", "飯店"], "expense", "休閒娛樂", "旅遊"],
  [["展覽", "演出", "演唱會"], "expense", "休閒娛樂", "展覽演出"],
  [["音樂", "專輯"], "expense", "休閒娛樂", "書籍音樂"],
  [["唱歌", "ktv", "娛樂"], "expense", "休閒娛樂", ""],
  [["考試", "證照"], "expense", "進修學習", "考試證照"],
  [["英文", "日文", "語言"], "expense", "進修學習", "語言"],
  [["研討會", "講座"], "expense", "進修學習", "研討會"],
  [["課程", "學費", "進修"], "expense", "進修學習", "課程"],
  [["書"], "expense", "進修學習", "書籍"],
  [["牙醫", "牙科"], "expense", "醫療保健", "牙科"],
  [["眼科"], "expense", "醫療保健", "眼科"],
  [["健檢"], "expense", "醫療保健", "健檢"],
  [["保健品", "維他命"], "expense", "醫療保健", "保健品"],
  [["看醫生", "診所", "門診", "醫療"], "expense", "醫療保健", "門診"],
  [["藥"], "expense", "醫療保健", "藥品"],
  [["信用卡費", "卡費"], "expense", "金融保險", "信用卡費"],
  [["保險", "保費"], "expense", "金融保險", "保險費"],
  [["投資損失", "虧損"], "expense", "金融保險", "投資損失"],
  [["手續費"], "expense", "金融保險", "手續費"],
  [["清潔"], "expense", "居家物業", "清潔用品"],
  [["家具", "家電"], "expense", "居家物業", "家具家電"]
];

/* 通用範例值（開源版不放任何個人數字）；舊版設定資料仍保留在 state 供匯入相容，但已無設定介面；定期收支請到記一筆頁「每月定期」設定。個人備份檔已被 .gitignore 排除，不要推上 GitHub。 */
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
        parsed.customSubcategories = normalizeCustomSubcategories(parsed.customSubcategories);
        CUSTOM_SUBCATEGORIES = parsed.customSubcategories;
        parsed.entries = normalizeEntries(parsed.entries);
        parsed.settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {});
        parsed.accounts = normalizeAccounts(parsed.accounts);
        parsed.holdings = normalizeHoldings(parsed.holdings);
        parsed.goals = normalizeGoals(parsed.goals);
        parsed.recurring = normalizeRecurring(parsed.recurring);
        if (!parsed.accounts.some(function (a) { return a.id === parsed.defaultAccountId; })) {
          parsed.defaultAccountId = parsed.accounts.length ? parsed.accounts[0].id : "";
        }
        return parsed;
      }
    }
  } catch (e) { /* 損壞則用預設 */ }
  CUSTOM_SUBCATEGORIES = {};
  return { entries: [], accounts: [], holdings: [], goals: [], recurring: [], customSubcategories: CUSTOM_SUBCATEGORIES, defaultAccountId: "", settings: Object.assign({}, DEFAULT_SETTINGS) };
}
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    if (typeof showToast === "function") showToast("儲存失敗：裝置儲存空間可能已滿，請先匯出備份。");
  }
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
/* 日曆選日期：純函式（月份格子計算），供 modal 與測試共用。month 為 0-11。 */
function formatDateStr(year, month, day) {
  return String(year).padStart(4, "0") + "-" +
    String(month + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
}
function dateParts(v) {
  var ok = validDateStr(v);
  if (!ok) return null;
  var p = ok.split("-");
  return { year: Number(p[0]), month: Number(p[1]) - 1, day: Number(p[2]) };
}
function shiftMonth(year, month, delta) {
  var d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}
/* 回傳 6 週共 42 格（週日起），含上下月補格，date 一律 YYYY-MM-DD。 */
function calendarMonthCells(year, month) {
  var first = new Date(year, month, 1);
  var start = new Date(year, month, 1 - first.getDay());
  var cells = [];
  for (var i = 0; i < 42; i++) {
    var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    cells.push({
      date: formatDateStr(d.getFullYear(), d.getMonth(), d.getDate()),
      day: d.getDate(),
      inMonth: d.getMonth() === month && d.getFullYear() === year
    });
  }
  return cells;
}
/* 日期欄位是按鈕＋hidden input：值存 hidden input（格式不變），按鈕顯示同步。 */
function syncDateField(id) {
  var input = document.getElementById(id);
  var label = document.getElementById(id + "-label");
  var btn = document.getElementById(id + "-btn");
  if (!input || !label) return;
  var v = validDateStr(input.value);
  label.textContent = v || (id === "g-date" ? "未設定" : "選擇日期");
  label.classList.toggle("is-placeholder", !v);
  if (btn) {
    btn.setAttribute("aria-label",
      (id === "g-date" ? "目標日期" : "日期") + "：" + (v || "未設定") + "，點選開啟日曆");
  }
}
function setDateField(id, value) {
  var input = document.getElementById(id);
  if (!input) return;
  input.value = validDateStr(value);
  syncDateField(id);
}
function fmt(n) {
  var v = Math.round(Number(n) || 0);
  return (v < 0 ? "-NT$" : "NT$") + Math.abs(v).toLocaleString("zh-TW");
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
function accountsTotal() {
  /* 帳戶總財產：只算各帳戶餘額，不含持股 */
  return state.accounts.reduce(function (acc, a) { return acc + accountBalance(a); }, 0);
}
function holdingsTotalAssets() {
  /* 持股總財產：只算持股現值總計，不含帳戶餘額 */
  return holdingsTotals().value;
}
function totalAssets() {
  /* 總財產 = 帳戶總財產＋持股總財產（分開計算後加總；交割現金放銀行帳戶即可，避免重複計算） */
  return accountsTotal() + holdingsTotalAssets();
}

function addEntry(data) {
  var accountId = data.type === "company" ? ""
    : (data.accountId && accountById(data.accountId) ? data.accountId : defaultAccountId());
  var entry = {
    id: uid(),
    date: data.date || todayStr(),
    type: data.type,
    category: data.category,
    subcategory: validSubcategory(data.type, data.category, data.subcategory),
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
  /* 日期片段（12/18、2026/12/18、12月18日）與已知 ETF 代號（0050、006208）
     不是金額：只打代號或日期、沒寫金額時回傳 null，不入帳。金額取其餘
     數字的最後一個，避免「買2杯咖啡 120」抓到數量；note 只移除選中的
     金額，代號與日期文字保留。 */
  var dateSpans = [];
  Array.from(raw.matchAll(/(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})|(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?|(\d{1,2})月(\d{1,2})日/g))
    .forEach(function (m) {
      var month = Number(m[2] || m[4] || m[7]);
      var day = Number(m[3] || m[5] || m[8]);
      if (month < 1 || month > 12 || day < 1 || day > 31) return;
      if (!m[7]) { /* 斜線/連字號日期不可是更長數字串的一部分 */
        var before = m.index > 0 ? raw.charAt(m.index - 1) : "";
        var after = raw.charAt(m.index + m[0].length);
        if (/[\d\/-]/.test(before) || /[\d\/-]/.test(after)) return;
      }
      dateSpans.push([m.index, m.index + m[0].length]);
    });
  var matches = Array.from(raw.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(萬|千|k|K)?/g))
    .filter(function (m) {
      var start = m.index, end = m.index + m[0].length;
      var inDate = dateSpans.some(function (s) { return start < s[1] && end > s[0]; });
      if (inDate) return false;
      var digits = m[1].replace(/,/g, "");
      if (!m[2] && (digits === "0050" || digits === "006208")) return false;
      return true;
    });
  var amountMatch = matches.length ? matches[matches.length - 1] : null;
  if (!amountMatch) return null;
  var amount = parseFloat(amountMatch[1].replace(/,/g, ""));
  if (amountMatch[2] === "萬") amount *= 10000;
  else if (amountMatch[2] === "千" || amountMatch[2] === "k" || amountMatch[2] === "K") amount *= 1000;
  if (!(amount > 0)) return null;

  var lower = raw.toLowerCase();
  var type = "expense", category = "其他雜項", subcategory = "";
  for (var i = 0; i < KEYWORD_RULES.length; i++) {
    var rule = KEYWORD_RULES[i];
    var hit = rule[0].some(function (kw) { return lower.indexOf(kw.toLowerCase()) !== -1; });
    if (hit) { type = rule[1]; category = rule[2]; subcategory = rule[3] || ""; break; }
  }
  var note = (raw.slice(0, amountMatch.index) +
    raw.slice(amountMatch.index + amountMatch[0].length)).trim();
  return { type: type, category: category, subcategory: subcategory, amount: amount, note: note || category };
}


/* ---------- 畫面渲染 ---------- */
function entryListItem(e) {
  var sign = e.type === "income" ? "+" : (e.type === "expense" ? "−" : "");
  var cls = e.type === "income" ? "income" : (e.type === "expense" ? "expense" : "");
  var sub = [e.date, TYPE_LABELS[e.type] + "・" + categoryLabel(e.category, e.subcategory)];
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
  /* 首頁精簡摘要 */
  document.getElementById("home-assets-empty").hidden = has;
  document.getElementById("home-assets-content").hidden = !has;
  document.getElementById("home-assets-total").textContent = fmt(totalAssets());
  document.getElementById("home-assets-accounts-row").hidden = !state.accounts.length;
  document.getElementById("home-assets-accounts-total").textContent = fmt(accountsTotal());
  document.getElementById("home-assets-holdings-row").hidden = !(state.holdings || []).length;
  document.getElementById("home-assets-holdings-total").textContent = fmt(holdingsTotalAssets());
  /* 帳戶分頁完整摘要（明細在下方我的帳戶／我的持股） */
  document.getElementById("assets-empty").hidden = has;
  document.getElementById("assets-content").hidden = !has;
  document.getElementById("assets-total").textContent = fmt(totalAssets());
  document.getElementById("assets-accounts-section").hidden = !state.accounts.length;
  document.getElementById("assets-accounts-total").textContent = fmt(accountsTotal());
  document.getElementById("assets-holdings-section").hidden = !(state.holdings || []).length;
  document.getElementById("assets-holdings").textContent = fmt(holdingsTotalAssets());
}
var expandedHoldingId = "";
function holdingRow(h) {
  var st = holdingStats(h);
  var cls = st.pnl > 0 ? "pnl-up" : (st.pnl < 0 ? "pnl-down" : "");
  var acct = h.accountId ? accountById(h.accountId) : null;
  var where = acct ? acct.name : (h.broker || "");
  var shares = Number(h.shares) || 0;
  var expanded = expandedHoldingId === h.id;
  function cell(label, valueHTML, extraCls) {
    return '<div class="holding-field"><span class="holding-field-label">' + label + "</span>" +
      '<span class="holding-field-value' + (extraCls ? " " + extraCls : "") + '">' + valueHTML + "</span></div>";
  }
  return '<li class="holding-item' + (expanded ? " is-expanded" : "") + '" data-holding-item="' + h.id + '">' +
    '<button type="button" class="holding-summary" data-holding-toggle="' + h.id + '" aria-expanded="' + expanded + '" aria-label="展開或收合持股明細">' +
    '<span class="entry-icon"><span class="account-badge">' + icon("chart") + "</span></span>" +
    '<span class="holding-summary-main">' +
    '<span class="entry-title"><span class="holding-code">' + esc(h.code || "—") + "</span> " + esc(h.name || "") + "</span>" +
    '<span class="holding-summary-sub">現值 ' + fmt(st.value) + "</span></span>" +
    '<span class="holding-summary-pnl ' + cls + '">' + fmtSigned(st.pnl) +
    '<span class="holding-summary-pct">（' + fmtPct(st.pct) + "）</span></span>" +
    '<span class="holding-chevron">' + icon("chevron") + "</span></button>" +
    '<div class="holding-detail"><div class="holding-detail-inner">' +
    '<div class="entry-sub holding-detail-sub">股票代碼 ' + esc(h.code || "—") + "・股票名稱 " + esc(h.name || "—") +
    "・庫存股數 " + shares.toLocaleString("zh-TW") + " 股" + (where ? "・券商 " + esc(where) : "") + "</div>" +
    '<div class="holding-grid">' +
    cell("現價", fmtPrice(h.currentPrice)) +
    cell("現值", fmt(st.value)) +
    cell("成本均價", fmtPrice(h.costPrice)) +
    cell("付出成本", fmt(st.cost)) +
    cell("損益試算", fmtSigned(st.pnl), cls) +
    cell("報酬率", fmtPct(st.pct), cls) +
    "</div>" +
    '<div class="holding-detail-actions"><span class="entry-actions">' +
    '<button data-holding-action="edit" data-id="' + h.id + '" title="編輯" aria-label="編輯持股">' + icon("pen") + "編輯</button>" +
    '<button data-holding-action="delete" data-id="' + h.id + '" title="刪除" aria-label="刪除持股">' + icon("trash") + "刪除</button>" +
    "</span></div></div></div></li>";
}

/* 即時股價：先試證交所 MIS 即時行情（盤中最新成交）；該來源未開放跨來源讀取時，
   瀏覽器會擋下，自動改用證交所 STOCK_DAY_ALL（上市/ETF 最近收盤，開放跨來源）
   與櫃買中心每日行情（上櫃）。全部失敗則保留目前現價。 */
function parsePriceNum(v) {
  if (v == null) return null;
  var n = Number(String(v).replace(/,/g, "").trim());
  return isFinite(n) && n > 0 ? n : null;
}
function parseMisPrices(json) {
  var out = {};
  ((json && json.msgArray) || []).forEach(function (m) {
    var code = String(m.c || "").trim();
    if (!code) return;
    var price = parsePriceNum(m.z);
    if (price == null) {
      var bid = parsePriceNum(String(m.b || "").split("_")[0]);
      var ask = parsePriceNum(String(m.a || "").split("_")[0]);
      if (bid != null && ask != null) price = (bid + ask) / 2;
      else price = bid != null ? bid : ask;
    }
    if (price == null) price = parsePriceNum(m.y);
    if (price != null) out[code] = { price: price, time: (m.d || "") + " " + (m.t || "") };
  });
  return out;
}
function parseTwseDayAllCsv(text) {
  var out = {};
  String(text || "").split(/\r?\n/).slice(1).forEach(function (line) {
    var cols = line.match(/"([^"]*)"|[^,]+/g);
    if (!cols || cols.length < 9) return;
    cols = cols.map(function (c) { return c.replace(/^"|"$/g, "").trim(); });
    var price = parsePriceNum(cols[8]);
    if (cols[1] && price != null) out[cols[1]] = { price: price, time: cols[0] };
  });
  return out;
}
function parseTpexDaily(json) {
  var out = {};
  var tables = (json && json.tables) || [];
  tables.forEach(function (t) {
    (t.data || []).forEach(function (row) {
      var price = parsePriceNum(row[2]);
      if (row[0] && price != null) out[String(row[0]).trim()] = { price: price, time: t.date || "" };
    });
  });
  return out;
}
function fetchWithTimeout(url, ms) {
  var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 8000) : null;
  return fetch(url, { cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
    .then(function (res) {
      if (timer) clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res;
    })
    .catch(function (err) { if (timer) clearTimeout(timer); throw err; });
}
var priceRefreshBusy = false;
function refreshHoldingPrices() {
  if (priceRefreshBusy) return;
  var btn = document.getElementById("btn-refresh-prices");
  var status = document.getElementById("holdings-price-status");
  var holdings = state.holdings || [];
  var codes = [];
  holdings.forEach(function (h) {
    var c = String(h.code || "").trim().toUpperCase();
    if (c && codes.indexOf(c) < 0) codes.push(c);
  });
  if (!codes.length) {
    status.textContent = "還沒有持股，先新增一檔再重新整理。";
    return;
  }
  priceRefreshBusy = true;
  btn.disabled = true;
  btn.textContent = "抓取中…";
  status.textContent = "正在抓取最新股價…";
  var found = {};
  var source = "";
  var exCh = codes.map(function (c) {
    return "tse_" + c.toLowerCase() + ".tw|otc_" + c.toLowerCase() + ".tw";
  }).join("|");
  function remaining() { return codes.filter(function (c) { return !found[c]; }); }
  fetchWithTimeout("https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=" +
      encodeURIComponent(exCh) + "&json=1&delay=0", 6000)
    .then(function (res) { return res.json(); })
    .then(function (json) {
      var map = parseMisPrices(json);
      Object.keys(map).forEach(function (c) { found[c.toUpperCase()] = map[c]; });
      if (Object.keys(found).length) source = "證交所即時行情";
    })
    .catch(function () { /* MIS 未開放跨來源，改用收盤資料 */ })
    .then(function () {
      if (!remaining().length) return null;
      return fetchWithTimeout("https://www.twse.com.tw/exchangeReport/STOCK_DAY_ALL?response=json", 10000)
        .then(function (res) { return res.text(); })
        .then(function (text) {
          var map = parseTwseDayAllCsv(text);
          remaining().forEach(function (c) { if (map[c]) found[c] = map[c]; });
          if (!source && Object.keys(found).length) source = "證交所最近收盤";
        })
        .catch(function () { /* 繼續試櫃買 */ });
    })
    .then(function () {
      if (!remaining().length) return null;
      var now = new Date();
      var ymd = now.getFullYear() + "/" +
        String(now.getMonth() + 1).padStart(2, "0") + "/" +
        String(now.getDate()).padStart(2, "0");
      return fetchWithTimeout("https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=" +
          encodeURIComponent(ymd) + "&response=json", 10000)
        .then(function (res) { return res.json(); })
        .then(function (json) {
          var map = parseTpexDaily(json);
          var added = 0;
          remaining().forEach(function (c) { if (map[c]) { found[c] = map[c]; added++; } });
          if (added && source.indexOf("櫃買") < 0) {
            source = source ? source + "＋櫃買收盤" : "櫃買最近收盤";
          }
        })
        .catch(function () { /* 全部來源失敗，保留目前現價 */ });
    })
    .then(function () {
      var okCount = 0;
      holdings.forEach(function (h) {
        var hit = found[String(h.code || "").trim().toUpperCase()];
        if (hit) { h.currentPrice = hit.price; okCount++; }
      });
      var now = new Date();
      var stamp = now.toLocaleString("zh-TW", { hour12: false });
      if (okCount > 0) {
        saveState();
        renderAll();
        status.textContent = "已更新 " + okCount + "/" + holdings.length +
          " 檔（" + source + "）・" + stamp;
        showToast("股價已更新 " + okCount + " 檔，持股總財產 " + fmt(holdingsTotalAssets()));
      } else {
        status.textContent = "抓不到股價（來源未開放或網路問題），保留目前現價・" + stamp;
        showToast("股價抓取失敗，保留目前現價");
      }
    })
    .catch(function () {
      status.textContent = "抓取失敗，保留目前現價。";
    })
    .then(function () {
      priceRefreshBusy = false;
      btn.disabled = false;
      btn.textContent = "重新整理股價";
    });
}
function renderHoldings() {
  var ht = holdingsTotals();
  document.getElementById("holdings-total-value").textContent = fmt(ht.value);
  document.getElementById("holdings-total-cost").textContent = fmt(ht.cost);
  var pnlEl = document.getElementById("holdings-total-pnl");
  pnlEl.innerHTML = "<span>" + fmtSigned(ht.pnl) + '</span> <span class="holdings-total-pct">（' +
    fmtPct(ht.cost > 0 ? ht.pnl / ht.cost * 100 : null) + "）</span>";
  pnlEl.className = ht.pnl > 0 ? "pnl-up" : (ht.pnl < 0 ? "pnl-down" : "");
  document.getElementById("holdings-list").innerHTML =
    (state.holdings || []).slice().sort(function (a, b) {
      return holdingStats(b).value - holdingStats(a).value;
    }).map(holdingRow).join("");
  document.getElementById("holdings-empty").hidden = (state.holdings || []).length > 0;
}
function renderAccounts() {
  document.getElementById("accounts-total").textContent = fmt(accountsTotal());
  document.getElementById("accounts-list").innerHTML =
    state.accounts.map(function (a) { return accountRow(a, true); }).join("");
  document.getElementById("accounts-empty").hidden = state.accounts.length > 0;
  renderAccountGrid();
  renderRecurringAccountGrid();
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
  switchTab("accounts");
  document.getElementById("a-id").value = a.id;
  document.getElementById("a-name").value = a.name;
  /* 編輯欄位顯示目前餘額，存檔時反推起始金額，符合直覺 */
  document.getElementById("a-balance").value = accountBalance(a);
  accountIconManual = true;
  document.getElementById("a-bank").value = (a.bank && bankById(a.bank)) ? a.bank : "";
  document.getElementById("a-bank-search").value = "";
  document.getElementById("a-pay").value = (a.pay && payById(a.pay)) ? a.pay : "";
  document.getElementById("a-pay-search").value = "";
  renderAccountIconGrid(a.bank ? "landmark" : (a.pay ? "smartphone" : accountIconName(a)));
  document.getElementById("account-form-title").textContent = "編輯帳戶";
  document.getElementById("a-submit").textContent = "儲存修改";
  document.getElementById("a-cancel").hidden = false;
  document.getElementById("account-form").scrollIntoView({ behavior: "smooth", block: "center" });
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

function goalById(id) {
  return (state.goals || []).find(function (g) { return g.id === id; }) || null;
}
function renderGoalTypeGrid() {
  var grid = document.getElementById("g-type-grid");
  if (!grid) return;
  var current = document.getElementById("g-type").value;
  grid.innerHTML = "";
  Object.keys(GOAL_TYPE_LABELS).forEach(function (type) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg" + (type === current ? " selected" : "");
    btn.innerHTML = icon(type === "repay" ? "landmark" : "piggy") + "<span>" + GOAL_TYPE_LABELS[type] + "</span>";
    btn.setAttribute("aria-pressed", type === current ? "true" : "false");
    btn.addEventListener("click", function () {
      document.getElementById("g-type").value = type;
      renderGoalTypeGrid();
    });
    grid.appendChild(btn);
  });
  document.getElementById("g-current-label").textContent =
    current === "repay" ? "目前已還（NT$）" : "目前已存（NT$）";
}
function goalListItem(g) {
  var st = goalStats(g);
  var verb = g.type === "repay" ? "已還" : "已存";
  var lines = [];
  lines.push(verb + " " + fmt(st.current) + " / 目標 " + fmt(st.target) +
    (st.done ? "，已達成 🎉" : "，還差 " + fmt(st.remaining)));
  if (!st.done && st.monthsToFinish != null) {
    lines.push("每月 " + fmt(st.monthly) + "，約 " + st.monthsToFinish + " 個月完成");
  }
  if (!st.done && g.targetDate) {
    lines.push(st.overdue
      ? "目標日期 " + g.targetDate + " 已過期，還差 " + fmt(st.remaining)
      : "目標日期 " + g.targetDate + "，每月需 " + fmt(st.requiredMonthly));
  }
  return '<div class="goal-item">' +
    '<div class="goal-head"><span class="goal-name">' + icon(g.type === "repay" ? "landmark" : "piggy") +
    esc(g.name) + '</span><span class="goal-badge">' + GOAL_TYPE_LABELS[g.type] + "</span>" +
    '<span class="goal-pct">' + st.pct.toFixed(1) + "%</span>" +
    '<span class="entry-actions">' +
    '<button data-goal-action="edit" data-id="' + g.id + '" title="編輯" aria-label="編輯目標">' + icon("pen") + "</button>" +
    '<button data-goal-action="delete" data-id="' + g.id + '" title="刪除" aria-label="刪除目標">' + icon("trash") + "</button>" +
    "</span></div>" +
    '<div class="progress"><div class="bar" style="width:' + st.pct + '%"></div></div>' +
    '<p class="hint goal-detail">' + esc(lines.join("；")) + "</p>" +
    (st.done ? "" :
      '<div class="goal-quick"><input type="number" inputmode="decimal" min="0" step="1" placeholder="快速加金額" ' +
      'data-goal-add-input="' + g.id + '" aria-label="快速加金額">' +
      '<button type="button" class="ghost small-btn" data-goal-action="add" data-id="' + g.id + '">+' +
      (g.type === "repay" ? "還款" : "存入") + "</button></div>") +
    "</div>";
}
function renderGoals() {
  var goals = state.goals || [];
  document.getElementById("goal-list").innerHTML = goals.map(goalListItem).join("");
  document.getElementById("goal-empty").hidden = goals.length > 0;
}
function resetGoalForm() {
  document.getElementById("goal-form").reset();
  syncDateField("g-date");
  document.getElementById("g-id").value = "";
  document.getElementById("g-type").value = "save";
  renderGoalTypeGrid();
  document.getElementById("goal-form-title").innerHTML = icon("plus") + "新增目標";
  document.getElementById("g-submit").textContent = "新增目標";
  document.getElementById("g-cancel").hidden = true;
}
function editGoal(id) {
  var g = goalById(id);
  if (!g) return;
  switchTab("settings");
  document.getElementById("g-id").value = g.id;
  document.getElementById("g-name").value = g.name;
  document.getElementById("g-type").value = g.type;
  renderGoalTypeGrid();
  document.getElementById("g-target").value = g.targetAmount;
  document.getElementById("g-current").value = g.currentAmount;
  setDateField("g-date", g.targetDate || "");
  document.getElementById("g-monthly").value = g.monthlyAmount || "";
  document.getElementById("goal-form-title").innerHTML = icon("pen") + "編輯目標";
  document.getElementById("g-submit").textContent = "儲存修改";
  document.getElementById("g-cancel").hidden = false;
  document.getElementById("goal-form").scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById("g-name").focus();
}


function recurringListItem(r, opts) {
  opts = opts || {};
  var ym = monthStr();
  var posted = recurringPosted(r, ym);
  var due = nextRecurringDue(r);
  var acct = r.accountId ? accountById(r.accountId) : null;
  var sub = ["每月 " + r.day + " 號", TYPE_LABELS[r.type] + "・" + r.category];
  if (acct) sub.push(acct.name);
  sub.push("下次 " + (due.getMonth() + 1) + "/" + due.getDate());
  if (posted) sub.push("本月已入帳");
  var sign = r.type === "income" ? "+" : "−";
  var cls = r.type === "income" ? "income" : "expense";
  var actions = "";
  if (opts.post) {
    actions += '<button type="button" class="ghost small-btn recurring-post" data-recurring-action="post" data-id="' +
      r.id + '"' + (posted ? " disabled" : "") + ">" + (posted ? "已入帳" : "入帳") + "</button>";
  }
  if (opts.manage) {
    actions += '<span class="entry-actions">' +
      '<button data-recurring-action="edit" data-id="' + r.id + '" title="編輯" aria-label="編輯每月定期">' + icon("pen") + "</button>" +
      '<button data-recurring-action="delete" data-id="' + r.id + '" title="刪除" aria-label="刪除每月定期">' + icon("trash") + "</button></span>";
  }
  return '<li class="recurring-item' + (opts.next ? " is-next" : "") + '">' +
    '<span class="entry-icon">' + categoryIcon(r.category) + '</span><div class="entry-main">' +
    '<div class="entry-title">' + esc(r.name) +
    (opts.next ? ' <span class="goal-badge">下次到期</span>' : "") + "</div>" +
    '<div class="entry-sub">' + esc(sub.join("　")) + "</div></div>" +
    '<span class="entry-amount ' + cls + '">' + sign + fmt(r.amount) + "</span>" + actions + "</li>";
}
function renderRecurring() {
  var list = sortedRecurring();
  var totals = recurringTotals(list);
  var homeList = document.getElementById("home-recurring-list");
  if (homeList) {
    document.getElementById("home-recurring-content").hidden = !list.length;
    document.getElementById("home-recurring-empty").hidden = list.length > 0;
    document.getElementById("home-recurring-income").textContent = fmt(totals.income);
    document.getElementById("home-recurring-expense").textContent = fmt(totals.expense);
    var netEl = document.getElementById("home-recurring-net");
    netEl.textContent = fmt(totals.net);
    netEl.className = totals.net > 0 ? "income" : (totals.net < 0 ? "expense" : "");
    var nextTime = list.length ? Math.min.apply(null, list.map(function (r) {
      return nextRecurringDue(r).getTime();
    })) : null;
    homeList.innerHTML = list.map(function (r) {
      return recurringListItem(r, { post: true, next: nextRecurringDue(r).getTime() === nextTime });
    }).join("");
  }
  var manageList = document.getElementById("recurring-list");
  if (manageList) {
    manageList.innerHTML = list.map(function (r) {
      return recurringListItem(r, { manage: true });
    }).join("");
    document.getElementById("recurring-empty").hidden = list.length > 0;
  }
}
function renderRecurringTypeGrid() {
  var grid = document.getElementById("r-type-grid");
  if (!grid) return;
  var current = document.getElementById("r-type").value;
  grid.innerHTML = "";
  Object.keys(RECURRING_TYPE_LABELS).forEach(function (type) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg" + (type === current ? " selected" : "");
    btn.innerHTML = icon(type === "income" ? "trending" : "wallet") + "<span>" + RECURRING_TYPE_LABELS[type] + "</span>";
    btn.setAttribute("aria-pressed", type === current ? "true" : "false");
    btn.addEventListener("click", function () {
      document.getElementById("r-type").value = type;
      renderRecurringTypeGrid();
      fillRecurringCategories(type);
      document.getElementById("r-account-label").textContent =
        type === "income" ? "存款帳戶" : "扣款帳戶";
    });
    grid.appendChild(btn);
  });
}
function fillRecurringCategories(type, selected) {
  var cats = RECURRING_CATEGORIES[type] || [];
  if (!selected || cats.indexOf(selected) === -1) selected = cats[0] || "";
  document.getElementById("r-category").value = selected;
  var grid = document.getElementById("r-category-grid");
  grid.innerHTML = "";
  cats.forEach(function (c) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cat-chip" + (c === selected ? " selected" : "");
    btn.innerHTML = categoryIcon(c) + "<span>" + esc(c) + "</span>";
    btn.setAttribute("aria-pressed", c === selected ? "true" : "false");
    btn.addEventListener("click", function () {
      fillRecurringCategories(type, c);
      /* 名稱空白（或還是上一個分類名）時自動帶入分類名，方便直接填金額 */
      var nameInput = document.getElementById("r-name");
      if (!nameInput.value.trim() || cats.indexOf(nameInput.value.trim()) !== -1) {
        nameInput.value = c === "其他定期" || c === "其他定期收入" ? "" : c;
      }
    });
    grid.appendChild(btn);
  });
}
function renderRecurringAccountGrid(selected) {
  var grid = document.getElementById("r-account-grid");
  if (!grid) return;
  if (arguments.length === 0) selected = document.getElementById("r-account").value;
  if (!selected || !accountById(selected)) selected = defaultAccountId();
  document.getElementById("r-account").value = selected || "";
  grid.innerHTML = "";
  grid.hidden = !state.accounts.length;
  document.getElementById("r-account-empty").hidden = state.accounts.length > 0;
  state.accounts.forEach(function (a) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip account-chip" + (a.id === selected ? " selected" : "");
    btn.innerHTML = accountBadgeHTML(a, true) +
      '<span class="account-chip-text"><span class="account-chip-name">' + esc(a.name) + "</span>" +
      '<small class="account-chip-balance">餘額 ' + fmt(accountBalance(a)) + "</small></span>";
    btn.setAttribute("aria-pressed", a.id === selected ? "true" : "false");
    btn.addEventListener("click", function () { renderRecurringAccountGrid(a.id); });
    grid.appendChild(btn);
  });
}
function resetRecurringForm() {
  document.getElementById("recurring-form").reset();
  document.getElementById("r-id").value = "";
  document.getElementById("r-type").value = "expense";
  renderRecurringTypeGrid();
  fillRecurringCategories("expense");
  document.getElementById("r-account-label").textContent = "扣款帳戶";
  renderRecurringAccountGrid(defaultAccountId());
  document.getElementById("recurring-form-title").textContent = "新增每月定期";
  document.getElementById("r-submit").textContent = "新增每月定期";
  document.getElementById("r-cancel").hidden = true;
}
function editRecurring(id) {
  var r = recurringById(id);
  if (!r) return;
  switchTab("add");
  document.getElementById("recurring-details").open = true;
  document.getElementById("r-id").value = r.id;
  document.getElementById("r-name").value = r.name;
  document.getElementById("r-type").value = r.type;
  renderRecurringTypeGrid();
  fillRecurringCategories(r.type, r.category);
  document.getElementById("r-account-label").textContent =
    r.type === "income" ? "存款帳戶" : "扣款帳戶";
  renderRecurringAccountGrid(r.accountId || "");
  document.getElementById("r-amount").value = r.amount;
  document.getElementById("r-day").value = r.day;
  document.getElementById("recurring-form-title").textContent = "編輯每月定期";
  document.getElementById("r-submit").textContent = "儲存修改";
  document.getElementById("r-cancel").hidden = false;
  document.getElementById("recurring-form").scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById("r-name").focus();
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

  var byCat = {}, bySub = {};
  list.forEach(function (e) {
    if (e.type !== "expense") return;
    byCat[e.category] = (byCat[e.category] || 0) + (Number(e.amount) || 0);
    bySub[e.category] = bySub[e.category] || {};
    var subKey = e.subcategory || "未分類";
    bySub[e.category][subKey] = (bySub[e.category][subKey] || 0) + (Number(e.amount) || 0);
  });
  var cats = Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; });
  var max = cats.length ? byCat[cats[0]] : 0;
  document.getElementById("r-categories").innerHTML = cats.map(function (c) {
    var pct = max > 0 ? byCat[c] / max * 100 : 0;
    var subs = Object.keys(bySub[c] || {}).filter(function (k) { return k !== "未分類"; })
      .sort(function (a, b) { return bySub[c][b] - bySub[c][a]; });
    var subHTML = "";
    if (subs.length) {
      var rows = subs.map(function (k) {
        return '<div class="subcat-row"><span>' + esc(k) + "</span><span>" + fmt(bySub[c][k]) + "</span></div>";
      });
      if (bySub[c]["未分類"]) {
        rows.push('<div class="subcat-row subcat-none"><span>未分類</span><span>' + fmt(bySub[c]["未分類"]) + "</span></div>");
      }
      subHTML = '<div class="subcat-list">' + rows.join("") + "</div>";
    }
    return '<div class="cat-row"><div class="cat-head"><span class="cat-name">' + categoryIcon(c) + esc(c) + "</span><span>" +
      fmt(byCat[c]) + '</span></div><div class="progress"><div class="bar" style="width:' +
      pct + '%"></div></div>' + subHTML + "</div>";
  }).join("");
  document.getElementById("r-empty").hidden = cats.length > 0;
  document.getElementById("r-list").innerHTML = sortedEntries(list).map(entryListItem).join("");
}

function renderAll() {
  renderHome(); renderGoals(); renderReport(); renderAccounts(); renderRecurring();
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
function fillCategories(type, selected, selectedSub) {
  hideSubcategoryAddForm();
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
  fillSubcategories(type, selected, selectedSub);
}
function hideSubcategoryAddForm() {
  var box = document.getElementById("f-subcategory-add");
  var input = document.getElementById("f-subcategory-new");
  var feedback = document.getElementById("f-subcategory-feedback");
  if (box) box.hidden = true;
  if (input) input.value = "";
  if (feedback) feedback.textContent = "";
}
function fillSubcategories(type, category, selectedSub) {
  var subs = subcategoriesFor(type, category);
  var current = validSubcategory(type, category, selectedSub);
  /* 舊紀錄用了已刪除的自訂子分類時，仍顯示一個已選 chip，編輯儲存不會把名稱洗掉。 */
  if (current && subs.indexOf(current) === -1) subs = subs.concat([current]);
  document.getElementById("f-subcategory").value = current;
  var label = document.getElementById("f-subcategory-label");
  var grid = document.getElementById("f-subcategory-grid");
  if (label) label.hidden = false;
  if (!grid) return;
  grid.hidden = false;
  grid.innerHTML = "";
  subs.forEach(function (sub) {
    var custom = isCustomSubcategory(type, category, sub);
    if (!custom) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip sub-chip" + (sub === current ? " selected" : "");
      btn.innerHTML = "<span>" + esc(sub) + "</span>";
      btn.setAttribute("aria-pressed", sub === current ? "true" : "false");
      btn.addEventListener("click", function () {
        /* 再點一次已選子分類即取消（選填，不拖慢記帳） */
        hideSubcategoryAddForm();
        fillSubcategories(type, category, sub === current ? "" : sub);
      });
      grid.appendChild(btn);
      return;
    }
    var wrap = document.createElement("span");
    wrap.className = "chip sub-chip custom-sub-chip" + (sub === current ? " selected" : "");
    var mainBtn = document.createElement("button");
    mainBtn.type = "button";
    mainBtn.className = "sub-chip-main";
    mainBtn.textContent = sub;
    mainBtn.setAttribute("aria-pressed", sub === current ? "true" : "false");
    mainBtn.addEventListener("click", function () {
      hideSubcategoryAddForm();
      fillSubcategories(type, category, sub === current ? "" : sub);
    });
    var deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "sub-chip-delete";
    deleteBtn.textContent = "×";
    deleteBtn.title = "刪除自訂子分類";
    deleteBtn.setAttribute("aria-label", "刪除自訂子分類「" + sub + "」");
    deleteBtn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (!confirm("刪除自訂子分類「" + sub + "」？已使用它的紀錄會保留這個名稱。")) return;
      if (deleteCustomSubcategory(type, category, sub)) {
        saveState();
        hideSubcategoryAddForm();
        fillSubcategories(type, category, sub === current ? "" : current);
        showToast("已刪除自訂子分類：" + sub);
      }
    });
    wrap.appendChild(mainBtn);
    wrap.appendChild(deleteBtn);
    grid.appendChild(wrap);
  });
  var addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "chip sub-chip sub-chip-add";
  addBtn.textContent = "＋ 新增";
  addBtn.setAttribute("aria-label", "新增自訂子分類");
  addBtn.addEventListener("click", function () {
    var box = document.getElementById("f-subcategory-add");
    var input = document.getElementById("f-subcategory-new");
    var feedback = document.getElementById("f-subcategory-feedback");
    if (feedback) feedback.textContent = "";
    if (box) box.hidden = false;
    if (input) { input.value = ""; input.focus(); }
  });
  grid.appendChild(addBtn);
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
  setDateField("f-date", todayStr());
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
  fillCategories(e.type, e.category, e.subcategory);
  renderAccountGrid(e.accountId || "");
  syncAccountFieldVisibility();
  document.getElementById("f-amount").value = e.amount;
  setDateField("f-date", e.date);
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
  if (name === "accounts") { renderAssets(); renderAccounts(); }
  if (name === "settings") { renderGoals(); }
  if (name === "add") { renderRecurring(); }
  /* 進入記一筆頁時，確保選中的帳戶 chip 在橫向捲動可視範圍內 */
  if (name === "add") {
    requestAnimationFrame(function () { scrollSelectedAccountChip("auto"); });
  }
}

/* 台灣上市/上櫃股票與 ETF 代號名稱清單（離線內嵌，2026-12-23 整理自證交所與櫃買中心公開資料，共 2411 檔）。格式："代號 名稱;代號 名稱;…" */
var TW_SECURITIES_RAW =
  "00400A 主動國泰動能高息;00401A 主動摩根台灣鑫收;00402A 主動安聯美國科技;00403A 主動統一升級50;00404A 主動聯博動能50;00405A 主動富邦台灣龍耀;00406A 主動中信台灣收益;00407A 主動凱基台灣;00408A 主動第一金優股息;00409A 主動復華全球50;00410A 主動永豐科技趨勢;00411A" +
  " 主動統一前沿科技;00412A 主動安聯亞半導體;00413A 主動玉山關鍵科技;00415A 主動群益核心50;00416A 主動台新臺灣中小;00418A 主動復華台灣新星;00419A 主動施羅德AI台股;00420A 主動野村亞洲科技;00421A 主動摩根日本鑫收;00422A 主動摩根歐洲鑫收;00423A 主動聯博全球高息;00425A 主動" +
  "聯博未來龍頭;0050 元大台灣50;0051 元大中型100;0052 富邦科技;0053 元大科技市值(原:元大電子);0054 元大台商50;0055 元大MSCI金融;0056 元大高股息;0057 富邦摩台;0058 富邦發達;0059 富邦金融;0060 新台灣;0061 元大寶滬深;006201 元大富櫃50;006203 元大MSCI台灣;0" +
  "06204 永豐臺灣加權;006205 富邦上証;006206 元大上證50;006207 復華滬深;006208 富邦台50;00625K 富邦上証+R;00631L 元大台灣50正2;00632R 元大台灣50反1;00633L 富邦上証正2;00634R 富邦上証反1;00635U 期元大S&ampP黃金(原名：元大S&ampP黃金);00636 國泰" +
  "中國A50;00636K 國泰中國A50+U;00637L 元大滬深300正2;00638R 元大滬深300反1;00639 富邦深100;00640L 富邦日本正2;00641R 富邦日本反1;00642U 期元大S&ampP石油(原名：元大S&ampP石油);00643 群益深証中小;00643K 群益深証中小+R;00645 富邦日本;00646 元大" +
  "S&ampP500;00647L 元大S&ampP500正2;00648R 元大S&ampP500反1;00649 FH香港;00650L 復華香港正2;00651R 復華香港反1;00652 富邦印度;00653L 富邦印度正2;00654R 富邦印度反1;00655L 國泰中國A50正2;00656R 國泰中國A50反1;00657 國泰日經225;00" +
  "657K 國泰日經225+U;00658L 國泰日本正2;00659R 國泰日本反1;00660 元大歐洲50;00661 元大日經225;00662 富邦NASDAQ;00663L 國泰臺灣加權正2;00664R 國泰臺灣加權反1;00665L 富邦恒生國企正2;00666R 富邦恒生國企反1;00667 元大韓國;00668 國泰美國道瓊;00668K " +
  "國泰美國道瓊+U;00669R 國泰美國道瓊反1;00670L 富邦NASDAQ正2;00671R 富邦NASDAQ反1;00672L 元大S&ampP原油正2;00673R 期元大S&ampP原油反1(原名：元大S&ampP原油反1);00674R 期元大S&ampP黃金反1(原名：元大S&ampP黃金反1);00675L FB臺灣加權正2;00676R " +
  "富邦臺灣加權反1;00677U 期富邦VIX;00678 群益那斯達克生技;00679B 元大美債20年;00680L 元大美債20正2;00681R 元大美債20反1;00682U 期元大美元指數(原名：元大美元指數);00683L 期元大美元指正2(原名：元大美元指數正2);00684R 期元大美元指反1(原名：元大美元指數反1);00685L 群益臺灣" +
  "加權正2;00686R 群益臺灣加權反1;00687B 國泰20年美債;00687C 國泰20年美債+櫃U;00688L 國泰20年美債正2;00689R 國泰20年美債反1;00690 兆豐藍籌30;00691R 兆豐藍籌反一;00692 富邦公司治理;00693U 期街口S&ampP黃豆;00694B 富邦美債1-3;00695B 富邦美債7-10;00" +
  "696B 富邦美債20年;00697B 元大美債7-10;00698L 元大美債7-10正2;00699R 元大美債7-10反1;00700 富邦恒生國企;00701 國泰股利精選30;00702 國泰標普低波高息;00703 台新MSCI中國;00704L 台新MSCI台灣正2;00705R 台新MSCI台灣反1;00706L 期元大S&ampP日圓正2(" +
  "原名：元大S&ampP日圓正2);00707R 期元大S&ampP日圓反1(原名：元大S&ampP日圓反1);00708L 期元大S&ampP黃金正2(原名：元大S&ampP黃金正2);00709 富邦歐洲;00710B 復華彭博非投等債;00711B 復華彭博新興債;00712 復華富時不動產;00713 元大台灣高息低波;00714 群益道瓊美國地產;0" +
  "0715L 期街口布蘭特正2;00716R 華頓S&ampP布蘭特反1;00717 富邦美國特別股;00719B 元大美債1-3;00720B 元大投資級公司債;00722B 群益投資級電信債;00723B 群益投資級科技債;00724B 群益投資級金融債;00725B 國泰投資級公司債;00726B 國泰新興投等債;00727B 國泰優選非投等債;0072" +
  "8 第一金工業30;00729R 第一金工業30反一;00730 富邦臺灣優質高息;00731 復華富時高息低波;00732 國泰RMB短期報酬;00733 臺灣中小A級動能50ETF基金;00734B 台新JPM新興債;00735 國泰臺韓科技;00736 國泰新興市場;00737 國泰AI機器人;00738U 期元大道瓊白銀(原名：元大道瓊白銀);007" +
  "39 元大MSCIA股;00740B 富邦全球投等債;00741B 富邦全球非投等債;00742 新光內需收益;00743 國泰中國A150;00746B 富邦A級公司債;00749B 凱基新興債10+;00750B 凱基科技債10+;00751B 元大AAA至A公司債;00752 中信中國50;00753L 中信中國50正2;00754B 群益AAA-AA" +
  "公司債;00755B 群益投資級公用債;00756B 群益投等新興公債;00757 統一FANG+;00758B 復華能源債;00759B 復華製藥債;00760B 復華新興企業債;00761B 國泰A級公司債;00762 元大全球AI;00763U 期街口道瓊銅;00764B 群益25年美債;00766L 台新MSCI中國正2;00767 FH美國金融股;" +
  "00768B 復華20年美債;00770 國泰標普北美科技ETF基金;00771 元大US高息特別股;00772B 中信高評級公司債;00773B 中信優先金融債;00774B 新光中國政金綠債;00774C 00774C;00775B 台新投等債15+;00776 新光ICE美國權值;00777B 凱基AAA至A公司債;00778B 凱基金融債20+;00" +
  "779B 凱基美債25+;00780B 國泰A級金融債;00781B 國泰A級科技債;00782B 國泰A級公用債;00783 富邦中証500;00785B 富邦金融投等債;00786B 元大10年IG銀行債;00787B 元大10年IG醫療債;00788B 元大10年IG電能債;00789B 復華公司債A3;00791B 復華信用債1-5;00792B 群" +
  "益A級公司債;00795B 中信美國公債20年;00799B 國泰A級醫療債;0080 恒中國;0081 恒香港;008201 BP上證50;00830 國泰費城半導體;00834B 第一金金融債10+;00836B 永豐10年A公司債;00840B 凱基IG精選15+;00841B 凱基AAA-AA公司債;00842B 台新美元銀行債;00844B 台新1" +
  "5年IG金融債;00845B 富邦新興投等債;00846B 富邦歐洲銀行債;00848B 中信新興亞洲債;00849B 中信EM主權債0-5;00850 元大臺灣ESG永續;00851 台新全球AI;00852L 國泰美國道瓊正2;00853B 統一美債10年Aa-A;00856B 永豐1-3年美公債;00857B 永豐20年美公債;00858 永豐美國50" +
  "0大;00859B 群益0-1年美債;00860B 群益1-5Y投資級債;00861 元大全球未來通訊;00862B 中信投資級公司債;00863B 中信全球電信債;00864B 中信美國公債0-1;00865B 國泰US短期公債;00866 新光ShillerCAPE;00867B 台新A-BBB電信債;00870B 元大15年EM主權債;00875 國泰" +
  "網路資安ETF;00876 元大全球5G(原名:元大未來關鍵科技);00877 復華中國5G;00878 國泰永續高股息;00881 國泰台灣科技龍頭;00882 中信中國高股息;00884B 中信低碳新興債;00885 富邦越南;00886 永豐美國科技;00887 永豐中國科技50大;00888 永豐台灣ESG;00890B 凱基ESGBBB債15+;0" +
  "0891 中信關鍵半導體;00892 富邦台灣半導體;00893 國泰智能電動車;00894 中信小資高價30;00895 富邦未來車;00896 中信綠能及電動車;00897 富邦基因免疫生技;00898 國泰全球基因免疫與醫療革命ETF基金;00899 FT潔淨能源(原名:富蘭克林潔淨能源);00900 富邦特選高股息30;00901 永豐智能車供應鏈;" +
  "00902 中信電池及儲能;00903 富邦元宇宙;00904 台新臺灣半導體30;00905 FT臺灣Smart;00906 大華元宇宙科技50;00907 永豐優息存股;00908 富邦入息REITs+;00909 國泰全球數位支付服務ETF基金;00910 第一金太空衛星;00911 兆豐洲際半導體;00912 中信臺灣智慧50;00913 兆豐台灣晶" +
  "圓製造ETF;00915 凱基優選高股息30;00916 國泰全球品牌50;00917 中信特選金融;00918 大華優利高填息30ETF;00919 群益台灣精選高息;00920 富邦ESG綠色電力;00921 兆豐龍頭等權重;00922 國泰台灣領袖50ETF基金;00923 群益台ESG低碳50;00924 復華S&ampP500成長;00925 新光" +
  "標普電動車;00926 凱基全球菁英55;00927 群益半導體收益;00928 中信上櫃ESG30;00929 復華台灣科技優息;00930 永豐ESG低碳高息;00931B 統一美債20年;00932 兆豐永續高息等權;00933B 國泰10Y+金融債;00934 中信成長高股息;00935 野村臺灣新科技50;00936 台新永續高息中小型ETF;00" +
  "937B 群益ESG投等債20+;00938 凱基優選30;00939 統一台灣高息動能ETF基金;00940 元大台灣價值高息;00941 中信上游半導體;00942B 台新美A公司債20+;00943 兆豐電子高息等權;00944 野村趨勢動能高息;00945B 凱基美國非投等債;00946 群益科技高息成長;00947 台新臺灣IC設計動能ETF基金;" +
  "00948B 中信優息投資級債;00949 復華日本龍頭;00950B 凱基A級公司債;00951 台新日本半導體ETF;00952 凱基台灣AI50;00953B 群益優選非投等債;00954 中信日本半導體;00955 中信日本商社;00956 中信日經高股息;00957B 兆豐US優選投等債;00958B 永豐ESG銀行債15+;00959B 大華投等" +
  "美債15Y+;00960 野村全球航運龍頭;00961 FT臺灣永續高息;00962 台新AI優息動能基金;00963 中信全球高股息;00964 中信亞太高股息;00965 元大航太防衛科技;00966B 統一ESG投等債15+;00967B 元大優息美債;00968B 元大優息投等債;00969B 元大零息超長美債;00970B 台新BBB投等債20+;" +
  "00971 野村美國研發龍頭;00972 野村日本動能高息;009800 中信NASDAQ;009801 中信美國創新科技;009802 富邦旗艦50;009803 玉山市值動能50;009804 聯邦台灣精彩50ETF基金;009805 台新美國電力基建;009806 台新標普500;009807 台新標普科技精選;009808 華南永昌優選50;0098" +
  "09 富邦淨零ESG50;00980A 主動野村臺灣優選;00980B 台新特選IG債10+;00980D 主動聯博投等入息;00980T 平衡凱基美國TOP;009810 玉山全球藍籌100;009811 統一美國50ETF基金;009812 野村日本東證;009813 貝萊德標普卓越50;009814 富邦標普500;009815 大華美國MAG7+;0" +
  "09816 凱基台灣TOP50;009817 國泰大和日本不動產收息ETF基金;009818 華南永昌NASDAQxT;009819 中信數據及電力;00981A 主動統一台股增長;00981B 第一金優選非投債;00981D 主動中信非投等債;00981T 平衡凱基雙核收息;009820 元大納斯達克精選;009821 野村稀土關鍵資源;009822 華南" +
  "永昌未來金融;009823 群益S&P500;009824 群益美國科技巨頭ETF基金;009825 聯邦美國金融創新;009826 貝萊德世界股票;009827 玉山未來全球算力;009828 中信台日韓PCB;009829 大華韓國KOSPI50;00982A 主動群益台灣強棒;00982B FT投資級債20+;00982D 主動富邦動態入息;00982" +
  "T 平衡兆豐台美動能;009830 中信金屬及礦業;009831 FT核心AI電力算力;009832 兆豐美國黃金;009833 野村韓國科技30;009834 貝萊德世界黃金;009835 貝萊德世界礦業;009836 華南永昌娛樂科技;00983A 主動中信ARK創新;00983B 大華優利美公債20;00983D 主動富邦複合收益;00984A 主動安" +
  "聯台灣高息;00984B 大華優利美A債15;00984D 主動聯博全球非投;00985A 主動野村台灣50;00985B 群益ESG投等債0-5;00985D 主動貝萊德優投等;00986A 主動台新龍頭成長;00986D 主動復華金融債息;00987A 主動台新優勢成長;00987B 野村10+澳洲公債;00987D 主動統一美債量化;00988A 主動" +
  "統一全球創新;00988B 玉山嚴選非投債;00989A 主動摩根美國科技;00989B 台新美國非投等債;00990A 主動元大AI新經濟;00990B 國泰收益非投等債;00991A 主動復華未來50;00991B 貝萊德A級公司債;00992A 主動群益科技創新;00992B 街口優息非投債;00993A 主動安聯台灣;00993B 匯理A級公司債;0" +
  "0994A 主動第一金台股優;00995A 主動中信台灣卓越;00996A 主動兆豐台灣豐收;00997A 主動群益美國增長;00998A 主動復華金融股息;00999A 主動野村臺灣高息;1101 台泥;1102 亞泥;1103 嘉泥;1104 環泥;1108 幸福;1109 信大;1110 東泥;1201 味全;1203 味王;1210 大成;1213 " +
  "大飲;1215 卜蜂;1216 統一;1217 愛之味;1218 泰山;1219 福壽;1220 台榮;1225 福懋油;1227 佳格;1229 聯華;1231 聯華食;1232 大統益;1233 天仁;1234 黑松;1235 興泰;1236 宏亞;1240 茂生農經;1256 鮮活果汁-KY;1259 安心;1264 德麥;1268 漢來美食;1294" +
  " 漢田生技;1295 生合;1301 台塑;1303 南亞;1304 台聚;1305 華夏;1307 三芳;1308 亞聚;1309 台達化;1310 台苯;1312 國喬;1313 聯成;1314 中石化;1315 達新;1316 上曜;1319 東陽;1321 大洋;1323 永裕;1324 地球;1325 恆大;1326 台化;1336 台翰;1337" +
  " 再生-KY;1338 廣華-KY;1339 昭輝;1340 勝悅-KY;1341 富林-KY;1342 八貫;1402 遠東新;1409 新纖;1410 南染;1413 宏洲;1414 東和;1416 廣豐;1417 嘉裕;1418 東華;1419 新紡;1423 利華;1432 大魯閣;1434 福懋;1435 中福;1436 華友聯;1437 勤益控;" +
  "1438 三地開發;1439 雋揚;1440 南紡;1441 大東;1442 名軒;1443 立益物流;1444 力麗;1445 大宇;1446 宏和;1447 力鵬;1449 佳和;1451 年興;1452 宏益;1453 大將;1454 台富;1455 集盛;1456 怡華;1457 宜進;1459 聯發;1460 宏遠;1463 強盛新;1464 得力" +
  ";1465 偉全;1466 聚隆;1467 南緯;1468 昶和;1470 大統新創;1471 首利;1472 三洋實業;1473 台南;1474 弘裕;1475 業旺;1476 儒鴻;1477 聚陽;1503 士電;1504 東元;1506 正道;1512 瑞利;1513 中興電;1514 亞力;1515 力山;1516 川飛;1517 利奇;1519 華" +
  "城;1521 大億;1522 堤維西;1524 耿鼎;1525 江申;1526 日馳;1527 鑽全;1528 恩德;1529 樂事綠能;1530 亞崴;1531 高林股;1532 勤美;1533 車王電;1535 中宇;1536 和大;1537 廣隆;1538 正峰;1539 巨庭;1540 喬福;1541 錩泰;1558 伸興;1560 中砂;1563 " +
  "巧新;1565 精華;1568 倉佑;1569 濱川;1570 力肯;1580 新麥;1582 信錦;1583 程泰;1584 精剛;1586 和勤;1587 吉茂;1590 亞德客-KY;1591 駿吉-KY;1593 祺驊;1595 川寶;1597 直得;1598 岱宇;1599 宏佳騰;1603 華電;1604 聲寶;1605 華新;1608 華榮;1" +
  "609 大亞;1611 中電;1612 宏泰;1614 三洋電;1615 大山;1616 億泰;1617 榮星;1618 合機;1623 大東電;1626 艾美特-KY;1702 南僑;1707 葡萄王;1708 東鹼;1709 和益;1710 東聯;1711 永光;1712 興農;1713 國化;1714 和桐;1717 長興;1718 中纖;1720 生" +
  "達;1721 國慶科技;1722 台肥;1723 中碳;1725 元禎;1726 永記;1727 中華化;1730 花仙子;1731 美吾華;1732 毛寶;1733 五鼎;1734 杏輝;1735 日勝化;1736 喬山;1737 臺鹽;1742 台蠟;1752 南光;1760 寶齡富錦;1762 中化生;1773 勝一;1776 展宇;1777 生泰;1" +
  "780 立弘;1781 合世;1783 和康生;1784 訊聯;1785 光洋科;1786 科妍;1788 杏昌;1789 神隆;1795 美時;1796 金穎生技;1799 易威;1802 台玻;1805 寶徠;1806 冠軍;1808 潤隆;1809 中釉;1810 和成;1813 寶利徠;1815 富喬;1817 凱撒衛;1903 士紙;1904 正隆" +
  ";1905 華紙;1906 寶隆;1907 永豐餘;1909 榮成;2002 中鋼;2006 東和鋼鐵;2007 燁興;2008 高興昌;2009 第一銅;2010 春源;2012 春雨;2013 中鋼構;2014 中鴻;2015 豐興;2017 官田鋼;2020 美亞;2022 聚亨;2023 燁輝;2024 志聯;2025 千興;2027 大成鋼;202" +
  "8 威致;2029 盛餘;2030 彰源;2031 新光鋼;2032 新鋼;2033 佳大;2034 允強;2035 唐榮公司;2038 海光;2049 上銀;2059 川湖;2061 風青;2062 橋椿;2063 世鎧精密;2064 晉椿;2065 世豐;2066 世德;2067 嘉鋼;2069 運錩;2070 精湛;2072 世紀能源;2073 雄順;" +
  "2101 南港;2102 泰豐;2103 台橡;2104 國際中橡;2105 正新;2106 建大;2107 厚生;2108 南帝;2109 華豐;2114 鑫永銓;2115 六暉-KY;2201 裕隆;2204 中華;2206 三陽工業;2207 和泰車;2208 台船;2211 長榮鋼;2221 大甲;2227 裕日車;2228 劍麟;2230 泰茂;2" +
  "231 為升;2233 宇隆;2235 謚源;2236 百達-KY;2237 華德動能-創;2239 英利-KY;2241 艾姆勒;2243 宏旭-KY;2247 汎德永業;2248 華勝-KY;2249 湧盛;2250 IKKA-KY;2254 巨鎧精密-創;2258 鴻華先進-創;2301 光寶科;2302 麗正;2303 聯電;2305 全友;2308" +
  " 台達電;2312 金寶;2313 華通;2316 楠梓電;2317 鴻海;2321 東訊;2323 中環;2324 仁寶;2327 國巨*;2328 廣宇;2329 華泰;2330 台積電;2331 精英;2332 友訊;2337 旺宏;2338 光罩;2340 台亞;2342 茂矽;2344 華邦電;2345 智邦;2347 聯強;2348 海悅;234" +
  "9 錸德;2351 順德;2352 佳世達;2353 宏碁;2354 鴻準;2355 敬鵬;2356 英業達;2357 華碩;2359 所羅門;2360 致茂;2362 藍天;2363 矽統;2364 倫飛;2365 昆盈;2367 燿華;2368 金像電;2369 菱生;2371 大同;2373 震旦行;2374 佳能;2375 凱美;2376 技嘉;23" +
  "77 微星;2379 瑞昱;2380 虹光;2382 廣達;2383 台光電;2385 群光;2387 精元;2388 威盛;2390 云辰;2392 正崴;2393 億光;2395 研華;2397 友通;2399 映泰;2401 凌陽;2402 毅嘉;2404 漢唐;2405 輔信;2406 國碩;2408 南亞科;2409 友達;2412 中華電;241" +
  "3 環科;2414 精技;2415 錩新;2417 圓剛;2419 仲琦;2420 新巨;2421 建準;2423 固緯;2424 隴華;2425 承啟;2426 鼎元;2427 三商電;2428 興勤;2429 銘旺科;2430 燦坤;2431 聯昌;2432 倚天酷碁-創;2433 互盛電;2434 統懋;2436 偉詮電;2438 翔耀;2439 美律" +
  ";2440 太空梭;2441 超豐;2442 新美齊;2444 兆勁;2449 京元電子;2450 神腦;2451 創見;2453 凌群;2454 聯發科;2455 全新;2457 飛宏;2458 義隆;2459 敦吉;2460 建通;2461 光群雷;2462 良得電;2464 盟立;2465 麗臺;2466 冠西電;2467 志聖;2468 華經;247" +
  "1 資通;2472 立隆電;2474 可成;2476 鉅祥;2477 美隆電;2478 大毅;2480 敦陽科;2481 強茂;2482 連宇;2483 百容;2484 希華;2485 兆赫;2486 一詮;2488 漢平;2489 瑞軒;2491 吉祥全;2492 華新科;2493 揚博;2495 普安;2496 卓越;2497 怡利電;2498 宏達電;" +
  "2501 國建;2504 國產;2505 國揚;2506 太設;2509 全坤建;2511 太子;2514 龍邦;2515 中工;2516 新建;2520 冠德;2524 京城;2527 宏璟;2528 皇普;2530 華建;2534 宏盛;2535 達欣工;2536 宏普;2537 聯上發;2538 基泰;2539 櫻花建;2540 愛山林;2542 興富" +
  "發;2543 皇昌;2545 皇翔;2546 根基;2547 日勝生;2548 華固;2596 綠意;2597 潤弘;2601 益航;2603 長榮;2605 新興;2606 裕民;2607 榮運;2608 嘉里大榮;2609 陽明;2610 華航;2611 志信;2612 中航;2613 中櫃;2614 東森;2615 萬海;2616 山隆;2617 台航" +
  ";2618 長榮航;2630 亞航;2633 台灣高鐵;2634 漢翔;2636 台驊控股;2637 慧洋-KY;2640 大車隊;2641 正德;2642 宅配通;2643 捷迅;2645 長榮航太;2646 星宇航空;2701 萬企;2702 華園;2704 國賓;2705 六福;2706 第一店;2707 晶華;2712 遠雄來;2718 全心投控;2" +
  "719 燦星旅;2722 夏都;2723 美食-KY;2724 藝舍-KY;2726 雅茗-KY;2727 王品;2729 瓦城;2731 雄獅;2732 六角;2734 易飛網;2736 富野;2739 寒舍;2740 華軒;2743 山富;2745 五福;2748 雲品;2751 王座;2752 豆府;2753 八方雲集;2754 亞洲藏壽司;2755 " +
  "揚秦;2756 聯發國際;2762 世界健身-KY;2801 彰銀;2812 台中銀;2816 旺旺保;2820 華票;2832 台產;2834 臺企銀;2836 高雄銀;2838 聯邦銀;2845 遠東銀;2849 安泰銀;2850 新產;2851 中再保;2852 第一保;2855 統一證;2880 華南金;2881 富邦金;2882 國泰金;2883 " +
  "凱基金;2884 玉山金;2885 元大金;2886 兆豐金;2887 台新新光金;2889 國票金;2890 永豐金;2891 中信金;2892 第一金;2897 王道銀行;2901 欣欣;2903 遠百;2904 匯僑;2905 三商;2906 高林;2908 特力;2910 統領;2911 麗嬰房;2912 統一超;2913 農林;2915 潤泰全;2" +
  "916 滿心;2923 鼎固-KY;2924 宏太-KY;2926 誠品生活;2929 淘帝-KY;2937 集雅社;2938 床的世界;2939 永邑-KY;2941 米斯特;2945 三商家購;2947 振宇五金;2948 寶陞;2949 欣新網;3002 歐格;3003 健和興;3004 豐達科;3005 神基;3006 晶豪科;3008 大立光;30" +
  "10 華立;3011 今皓;3013 晟銘電;3014 聯陽;3015 全漢;3016 嘉晶;3017 奇鋐;3018 隆銘綠能;3019 亞光;3021 鴻名;3022 威強電;3023 信邦;3024 憶聲;3025 星通;3026 禾伸堂;3027 盛達;3028 增你強;3029 零壹;3030 德律;3031 佰鴻;3032 偉訓;3033 威健;" +
  "3034 聯詠;3035 智原;3036 文曄;3037 欣興;3038 全台;3040 遠見;3041 揚智;3042 晶技;3043 科風;3044 健鼎;3045 台灣大;3046 建碁;3047 訊舟;3048 益登;3049 精金;3050 鈺德;3051 力特;3052 夆典;3054 立萬利;3055 蔚華科;3056 富華新;3057 喬鼎;" +
  "3058 立德;3059 華晶科;3060 銘異;3062 建漢;3064 泰偉;3066 李洲;3067 全域;3071 協禧;3073 天方能源;3078 僑威;3081 聯亞;3083 網龍;3085 新零售;3086 華義*;3088 艾訊;3090 日電貿;3092 鴻碩;3093 港建*;3094 聯傑;3095 及成;3105 穩懋;3114 " +
  "好德;3115 富榮綱;3118 進階;3122 笙泉;3128 昇銳;3130 一零四;3131 弘塑;3135 凌航;3138 耀登;3141 晶宏;3147 大綜;3149 正達;3150 鈺寶-創;3152 璟德;3158 嘉實;3162 精確;3163 波若威;3164 景岳;3167 大量;3168 眾福科;3169 亞信;3171 炎洲流通;3" +
  "176 基亞;3178 公準;3188 鑫龍騰;3189 景碩;3191 雲嘉南;3205 佰研;3206 志豐;3207 耀勝;3209 全科;3211 順達;3213 茂訊;3217 優群;3218 大學光;3219 倚強科;3221 台嘉碩;3224 三顧;3226 龍鋒;3227 原相;3228 金麗科;3229 晟鈦;3230 錦明;3231 緯創" +
  ";3232 昱捷;3234 光環;3236 千如;3252 海灣;3257 虹冠電;3259 鑫創;3260 威剛;3264 欣銓;3265 台星科;3266 昇陽;3268 海德威;3272 東碩;3276 宇環;3284 太普高;3285 微端;3287 廣寰科;3288 點晶;3289 宜特;3290 東浦;3293 鈊象;3294 英濟;3296 勝" +
  "德;3297 杭特;3303 岱稜;3305 昇貿;3306 鼎天;3308 聯德;3310 佳穎;3311 閎暉;3312 弘憶股;3313 斐成;3317 尼克森;3321 同泰;3322 建舜電;3323 加百裕;3324 雙鴻;3325 旭品;3332 幸康;3338 泰碩;3339 泰谷;3346 麗清;3349 寶德;3354 律勝;3356 奇" +
  "偶;3357 臺慶科;3360 尚立;3362 先進光;3363 上詮;3372 典範;3373 熱映;3374 精材;3376 新日興;3379 彬台;3380 明泰;3388 崇越電;3390 旭軟;3402 漢科;3406 玉晶光;3413 京鼎;3416 融程電;3419 譁裕;3430 奇鈦科;3432 台端;3434 哲固;3437 榮創;343" +
  "8 類比科;3441 聯一光電;3443 創意;3444 利機;3447 展達;3450 聯鈞;3455 由田;3465 進泰電子;3466 德晉;3467 台灣精材;3479 安勤;3481 群創;3483 力致;3484 崧騰;3485 敘豐;3489 長耀地產;3490 單井;3491 昇達科;3492 長盛;3494 誠研;3498 陽程;3499 " +
  "環天科;3501 維熹;3504 揚明光;3508 位速;3511 矽瑪;3512 皇龍;3515 華擎;3516 亞帝歐;3518 柏騰;3520 華盈;3521 台鋼建設;3522 御嵿;3523 迎輝;3526 凡甲;3527 聚積;3528 安馳;3529 力旺;3530 晶相光;3531 先益;3532 台勝科;3533 嘉澤;3535 晶彩科;3" +
  "537 堡達;3540 曜越;3541 西柏;3543 州巧;3545 敦泰;3546 宇峻;3548 兆利;3550 聯穎;3551 世禾;3552 同致;3555 博士旺;3556 禾瑞亞;3557 嘉威;3558 神準;3563 牧德;3564 其陽;3567 逸昌;3570 大塚;3576 聯合再生;3577 泓格;3580 友威科;3581 博磊;" +
  "3583 辛耘;3587 閎康;3588 通嘉;3591 艾笛森;3592 瑞鼎;3593 力銘;3594 磐儀;3596 智易;3597 映興;3605 宏致;3607 谷崧;3609 三一東林;3611 鼎翰;3615 安可;3617 碩天;3622 洋華;3623 富晶通;3624 光頡;3625 西勝;3628 盈正;3629 地心引力;3630 新" +
  "鉅科;3631 晟楠;3632 研勤;3645 達邁;3646 艾恩特;3652 精聯;3653 健策;3661 世芯-KY;3663 鑫科;3664 安瑞-KY;3665 貿聯-KY;3666 光耀;3669 圓展;3672 康聯訊;3673 TPK-KY;3675 德微;3679 新至陞;3680 家登;3684 榮昌;3685 元創精密;3686 達能" +
  ";3687 歐買尬;3689 湧德;3691 碩禾;3693 營邦;3694 海華;3701 大眾控;3702 大聯大;3703 欣陸;3704 合勤控;3705 永信;3706 神達;3707 漢磊;3708 上緯控股;3709 鑫聯大投控;3710 連展投控;3711 日月光投控;3712 永崴投控;3713 新晶投控;3714 富采;3715 定穎投控" +
  ";3716 中化控股;3717 聯嘉投控;3718 中光電投控;4102 永日;4104 佳醫;4105 東洋;4106 雃博;4107 邦特;4108 懷特;4109 加捷生醫;4111 濟生;4113 聯上;4114 健喬;4116 明基醫;4119 旭富;4120 友華;4121 優盛;4123 晟德;4126 太醫;4127 天良;4128 中天;4" +
  "129 聯合;4131 浩泰;4133 亞諾法;4137 麗豐-KY;4138 曜亞;4139 馬光-KY;4142 國光生;4147 中裕;4148 全宇生技-KY;4153 鈺緯;4154 樂威科-KY;4155 訊映;4157 太景*-KY;4160 訊聯基因;4161 聿新科;4162 智擎;4163 鐿鈦;4164 承業醫;4166 友霖;4167" +
  " 松瑞藥;4168 醣聯;4169 泰宗;4171 瑞基;4173 久裕;4174 浩鼎;4175 杏一;4178 永笙-KY;4183 福永生技;4188 安克;4190 佐登-KY;4192 杏國;4195 基米-創;4198 欣大健康;4205 中華食;4207 環泰;4303 信立;4304 勝昱;4305 世坤;4306 炎洲;4401 東隆興;4" +
  "402 郡都開發;4406 新昕纖;4413 飛寶企業;4414 如興;4416 三圓;4417 金洲;4419 皇家美食;4420 光明;4426 利勤;4430 耀億;4432 銘旺實;4433 興采;4438 廣越;4439 冠星-KY;4440 宜新實業;4441 振大環球;4442 竣邦-KY;4502 健信;4503 金雨;4506 崇友;451" +
  "0 高鋒;4513 福裕;4523 永彰;4526 東台;4527 方方土霖;4528 江興鍛;4529 淳紳;4530 天意能創;4532 瑞智;4533 協易機;4534 慶騰;4535 至興;4536 拓凱;4538 大詠城;4540 全球傳動;4541 晟田;4542 科嶠;4543 萬在;4545 銘鈺;4549 桓達;4550 長佳;4551 智" +
  "伸科;4552 力達-KY;4554 橙的;4555 氣立;4556 旭然;4557 永新-KY;4558 寶緯;4560 強信-KY;4561 健椿;4562 穎漢;4563 百德;4564 元翎;4565 宏偉;4566 時碩工業;4568 科際精密;4569 六方科-KY;4571 鈞興-KY;4572 駐龍;4576 大銀微系統;4577 達航科技;" +
  "4580 捷流閥業;4581 光隆精密-KY;4582 聚恆-創;4583 台灣精銳;4584 君帆;4585 達明;4588 玖鼎電力;4590 富田-創;4609 唐鋒;4702 中美實;4706 大恭;4707 磐亞;4711 永純;4714 永捷;4716 大立;4720 德淵;4721 美琪瑪;4722 國精化;4726 永昕;4728 雙美;47" +
  "29 熒茂;4735 豪展;4736 泰博;4737 華廣;4739 康普;4741 泓瀚;4743 合一;4744 皇將;4745 合富-KY;4746 台耀;4747 強生*;4749 新應材;4754 國碳科;4755 三福化;4760 勤凱科技;4763 材料*-KY;4764 雙鍵;4766 南寶;4767 誠泰科技;4768 晶呈科技;4770 " +
  "上品;4771 望隼;4772 台特化;4804 大略-KY;4806 桂田文創;4807 日成-KY;4903 聯光通;4904 遠傳;4905 台聯電;4906 正文;4907 富宇;4908 前鼎;4909 新復興;4911 德英;4912 聯德控股-KY;4915 致伸;4916 事欣科;4919 新唐;4923 力士;4924 欣厚-KY;4927" +
  " 泰鼎-KY;4930 燦星網;4931 新盛力;4933 友輝;4934 太極;4935 茂林-KY;4938 和碩;4939 亞電;4942 嘉彰;4943 康控-KY;4946 辣椒;4949 有成精密;4950 金耘國際;4951 精拓科;4952 凌通;4953 緯致;4956 光鋐;4958 臻鼎-KY;4960 誠美材;4961 天鈺;4966" +
  " 譜瑞-KY;4967 十銓;4968 立積;4971 IET-KY;4972 湯石照明;4973 廣穎電通;4974 亞泰;4976 佳凌;4977 眾達-KY;4979 華星光;4989 榮科;4991 環宇-KY;4994 傳奇;4995 晶達;4999 鑫禾;5007 三星;5009 榮剛;5011 久陽;5013 強新;5014 建錩;5015 華" +
  "祺;5016 松和;5201 凱衛;5202 力新;5203 訊連;5205 中茂;5206 坤悅;5209 新鼎;5210 寶碩;5211 蒙恬;5212 凌網;5213 亞昕;5215 科嘉-KY;5220 萬達光電;5222 全訊;5223 安力-KY;5225 東科-KY;5227 立凱-KY;5228 鈺鎧;5230 雷笛克光學;5234 達興材料" +
  ";5236 凌陽創新;5243 乙盛-KY;5244 弘凱;5245 智晶;5251 天鉞電;5258 虹堡;5263 智崴;5269 祥碩;5272 笙科;5274 信驊;5276 達輝-KY;5278 尚凡*;5283 禾聯碩;5284 jpp-KY;5285 界霖;5287 數字;5288 豐祥-KY;5289 宜鼎;5291 邑昇;5292 華懋;5" +
  "299 杰力;5301 寶得利;5302 太欣;5306 桂盟;5309 系統電;5310 天剛;5312 寶島科;5314 世紀*;5315 光聯;5321 美而快;5324 士開;5328 華容;5340 建榮;5344 立衛;5345 馥鴻;5347 世界;5348 正能量智能;5351 鈺創;5353 台林;5355 佳總;5356 協益;5364 " +
  "力麗店;5381 光譜;5386 青雲;5388 中磊;5392 能率;5398 慕康生醫;5403 中菲;5410 國眾;5425 台半;5426 振發;5432 新門;5434 崇越;5438 東友;5439 高技;5443 均豪;5450 南良;5452 佶優;5455 昇益;5457 宣德;5460 同協;5464 霖宏;5465 富驊;5468 凱" +
  "鈺;5469 瀚宇博;5471 松翰;5474 聰泰;5475 德宏;5478 智冠;5481 新華;5483 中美晶;5484 慧友;5487 通泰;5488 松普;5489 彩富;5490 同亨;5493 三聯;5498 凱崴;5508 永信建;5511 德昌;5512 力麒;5514 三豐;5515 建國;5516 雙喜;5519 隆大;5520 力泰" +
  ";5521 工信;5522 遠雄;5523 豐謙;5525 順天;5529 鉅陞;5530 龍巖;5531 鄉林;5533 皇鼎;5534 長虹;5536 聖暉*;5538 東明-KY;5543 桓鼎-KY;5546 永固-KY;5547 久舜;5548 安倉;5601 台聯櫃;5603 陸海;5604 中連;5607 遠雄港;5608 四維航;5609 中" +
  "菲行;5701 劍湖山;5703 亞都麗緻;5704 老爺知;5706 鳳凰;5864 致和證;5871 中租-KY;5876 上海商銀;5878 台名;5880 合庫金;5902 德記;5903 全家;5904 寶雅*;5905 南仁湖;5906 台南-KY;5907 大洋-KY;6005 群益證;6015 宏遠證;6016 康和證;6020 大展證;60" +
  "21 美好證;6023 元大期貨;6024 群益期;6026 福邦證;6028 公勝保經;6101 寬魚國際;6103 合邦;6104 創惟;6108 競國;6109 亞元;6111 光聚晶電;6112 邁達特;6113 亞矽;6114 久威;6115 鎰勝;6116 彩晶;6117 迎廣;6118 建達;6120 達運;6121 新普;6122 擎邦;61" +
  "23 上奇;6124 業強;6125 廣運;6126 信音;6127 九豪;6128 上福;6129 普誠;6130 上亞科技;6133 金橋;6134 萬旭;6136 富爾特;6138 茂達;6139 亞翔;6140 訊達電腦;6141 柏承;6142 友勁;6143 振曜;6144 得利影;6146 耕興;6147 頎邦;6148 驊宏資;6150 撼訊" +
  ";6151 晉倫;6152 百一;6153 嘉聯益;6154 順發;6155 鈞寶;6156 松上;6158 禾昌;6160 欣技;6161 捷波;6163 華電網;6164 華興;6165 浪凡;6166 凌華;6167 久正;6168 宏齊;6169 昱泉;6170 統振;6171 大城地產;6173 信昌電;6174 安碁;6175 立敦;6176 瑞" +
  "儀;6177 達麗;6179 亞通;6180 橘子;6182 合晶;6183 關貿;6184 大豐電;6185 幃翔;6186 新潤;6187 萬潤;6188 廣明;6189 豐藝;6190 萬泰科;6191 精成科;6192 巨路;6194 育富;6195 詩肯;6196 帆宣;6197 佳必琪;6198 瑞築;6199 天品;6201 亞弘電;6202 " +
  "盛群;6203 海韻電;6204 艾華;6205 詮欣;6206 飛捷;6207 雷科;6208 日揚;6209 今國光;6210 慶生;6212 理銘;6213 聯茂;6214 精誠;6215 和椿;6216 居易;6217 中探針;6218 豪勉;6219 富旺;6220 岳豐;6221 晉泰;6222 立軒;6223 旺矽;6224 聚鼎;6225 天" +
  "瀚;6226 光鼎;6227 茂綸;6228 全譜;6229 研通;6230 尼得科超眾;6231 系微;6233 旺玖;6234 高僑;6235 華孚;6236 中湛;6237 驊訊;6239 力成;6240 松崗;6241 鑫永洋;6242 立康;6243 迅杰;6244 茂迪;6245 立端;6246 臺龍;6248 沛波;6257 矽格;6259 百" +
  "徽;6261 久元;6263 普萊德;6264 富裔;6265 方土昶;6266 泰詠;6269 台郡;6270 倍微;6271 同欣電;6272 驊陞;6274 台燿;6275 元山;6276 安鈦克;6277 宏正;6278 台表科;6279 胡連;6281 全國電;6282 康舒;6283 淳安;6284 佳邦;6285 啟碁;6290 良維;6291" +
  " 沛亨;6292 迅德;6294 智基;6405 悅城;6409 旭隼;6411 晶焱;6412 群電;6414 樺漢;6415 矽力*-KY;6416 瑞祺電通;6417 韋僑;6418 詠昇;6419 京晨科;6423 億而得;6425 易發;6426 統新;6431 光麗-KY;6432 今展科;6435 大中;6438 迅得;6441 廣錠;6442" +
  " 光聖;6443 元晶;6446 藥華藥;6449 鈺邦;6451 訊芯-KY;6456 GIS-KY;6461 益得;6462 神盾;6464 台數科;6465 威潤;6467 泰合;6469 大樹;6470 宇智;6472 保瑞;6474 維夫拉克控股;6477 安集;6482 弘煜科;6485 點序;6486 互動;6488 環球晶;6491 晶碩;6" +
  "492 生華科;6494 九齊;6496 科懋;6498 久禾光;6499 益安;6504 南六;6505 台塑化;6506 雙邦;6508 惠光;6509 聚和;6510 精測;6512 啟發電;6515 穎崴;6516 勤崴國際;6517 保勝光學;6523 達爾膚;6525 捷敏-KY;6526 達發;6527 明達醫;6530 創威;6531 愛普*" +
  ";6532 瑞耘;6533 晶心科;6534 正瀚-創;6535 順藥;6538 倉和;6541 泰福-KY;6542 隆中;6546 正基;6547 高端疫苗;6548 長科*;6550 北極星藥業-KY;6552 易華電;6556 勝品;6558 興能高;6560 欣普羅;6561 是方;6568 宏觀;6569 醫揚;6570 維田;6573 虹揚-K" +
  "Y;6574 霈方;6576 逸達;6577 勁豐;6578 達邦蛋白;6579 研揚;6581 鋼聯;6582 申豐;6584 南俊國際;6585 鼎基;6588 東典光電;6589 台康生技;6590 普鴻;6591 動力-KY;6592 和潤企業;6593 台灣銘板;6596 寬宏藝術;6597 立誠;6598 ABC-KY;6603 富強鑫;6604" +
  " 儒億;6605 帝寶;6606 建德工業;6609 瀧澤科;6612 奈米醫材;6613 朋億*;6614 資拓宏宇;6615 慧智;6616 特昇-KY;6617 共信-KY;6620 漢達;6624 萬年清;6625 必應;6629 泰金-KY;6637 醫影;6640 均華;6641 基士德-KY;6642 富致;6643 M31;6645 金萬林-" +
  "創;6649 台生材;6651 全宇昕;6654 天正國際;6655 科定;6657 華安;6658 聯策;6661 威健生技;6662 樂斯科;6664 群翊;6666 羅麗芬-KY;6667 信紘科;6668 中揚光;6669 緯穎;6670 復盛應用;6671 三能-KY;6672 騰輝電子-KY;6674 鋐寶科技;6679 鈺太;6680 鑫創電子" +
  ";6683 雍智科技;6684 安格;6689 伊雲谷;6690 安碁資訊;6691 洋基工程;6692 進能服;6693 廣閎科;6695 芯鼎;6697 東捷資訊;6698 旭暉應材;6703 軒郁;6706 惠特;6708 天擎;6712 長聖;6715 嘉基;6716 應廣;6719 力智;6720 久昌;6721 信實;6722 輝創;6725 矽" +
  "科宏晟;6727 亞泰金屬;6728 上洋;6730 常廣;6732 昇佳電子;6733 博晟生醫;6735 美達科技;6739 竹陞科技;6741 91APP*-KY;6742 澤米;6743 安普新;6751 智聯服務;6752 叡揚;6753 龍德造船;6754 匯僑設計;6756 威鋒電子;6757 台灣虎航;6761 穩得;6762 達亞;6763" +
  " 綠界科技*;6767 台微醫;6768 志強-KY;6770 力積電;6771 平和環保-創;6776 展碁國際;6781 AES-KY;6782 視陽;6785 昱展新藥;6788 華景電;6789 采鈺;6790 永豐實;6791 虎門科技;6792 詠業;6794 向榮生技;6796 晉弘;6799 來頡;6803 崑鼎;6804 明係;6805 富" +
  "世達;6807 峰源-KY;6811 宏碁資訊;6821 聯寶;6823 濾能;6825 和暢科技;6829 千附精密;6830 汎銓;6831 邁科;6834 天二科技;6835 圓裕;6838 台新藥;6840 東研信超;6841 長佳智能;6843 進典;6844 諾貝兒;6846 綠茵;6854 錼創科技-KY創;6855 數泓科;6856 鑫傳;6" +
  "859 伯特光;6861 睿生光電;6862 三集瑞-KY;6863 永道-KY;6865 偉康科技;6869 雲豹能源;6870 騰雲;6872 浩宇生醫;6873 泓德能源;6874 倍力;6875 國邑*;6877 鏵友益;6881 潤德;6884 海柏特;6885 全福生技;6887 寶綠特-KY;6890 來億-KY;6894 衛司特;6895 宏" +
  "碩系統;6898 程曦資訊;6899 創為精密;6901 鑽石投資;6902 GOGOLOOK;6903 巨漢;6904 伯鑫;6906 現觀科;6907 雅特力-KY;6908 宏碁遊戲-創;6909 創控;6910 德鴻;6913 鴻呈;6914 阜爾運通;6916 華凌;6918 愛派司;6919 康霈*;6921 嘉雨思-創;6922 宸曜;6923" +
  " 中台;6924 榮惠-KY創;6925 意藍;6928 攸泰科技;6929 佑全;6931 青松健康;6933 AMAX-KY;6934 心誠鎂;6936 永鴻生技;6937 天虹;6938 藍新資訊;6944 兆聯實業;6945 圓祥生技;6947 台鎔科技;6949 沛爾*-創;6951 青新-創;6952 大武山;6953 家碩;6955 邦睿生技-" +
  "創;6957 裕慶-KY;6958 日盛台駿;6961 旅天下;6962 奕力-KY;6965 中傑-KY;6967 汎瑋材料;6968 萬達寵物;6969 成信實業*-創;6971 惠民實業;6982 大井泵浦;6983 華洋精機;6986 和迅;6988 威力暘-創;6994 富威電力;6996 力領科技;6997 博弘;7402 邑錡;7547 碩網;" +
  "7556 意德士科技;7584 樂意;7610 聯友金屬-創;7631 聚賢研發-創;7642 昶瑞機電;7689 大鵬科CLMX;7703 銳澤;7704 明遠精密;7705 三商餐飲;7708 全家餐飲;7709 榮田;7710 東擎科技;7711 永擎;7712 博盛半導體;7713 威力德生醫;7714 創泓科技;7715 裕山;7716 昱臺國際;" +
  "7717 萊德光電-KY;7718 友鋮;7721 微程式;7722 LINEPAY;7723 築間;7728 光焱科技;7730 暉盛-創;7732 金興精密;7734 印能科技;7736 虎山;7738 東聯互動;7740 熙特爾-創;7743 金利食安;7744 崴寶;7747 昕奇雲端;7749 意騰-KY;7750 新代;7751 竑騰;7753 " +
  "星亞;7757 金色三麥;7760 享溫馨;7765 中華資安;7767 仁大資訊;7768 頌勝科技;7769 鴻勁;7770 君曜;7772 耀穎;7777 能率亞洲;7780 大研生醫*;7782 光速火箭;7786 東方風能;7788 松川精密;7791 皇家可口;7792 安葆;7794 宏碁智新;7795 長廣;7799 禾榮科;7801 華芸科" +
  "技;7803 雲象科技-創;7805 威聯通;7806 精華生醫;7810 捷創科技;7811 民盛;7812 稜研科技*-創;7814 海昌生技;7818 溢泰實業;7819 精誠金融;7820 立盈;7821 神數;7822 倍利科;7823 奧義賽博-KY創;7825 和亞智慧;7827 漢康-KY創;7828 創新服務;7835 永悅健康-創;783" +
  "9 達人網;7842 天能綠電;7843 英柏得;7848 騏億鑫;7855 和運租車;7856 漢測;7861 貝爾威勒;7867 特力屋;7869 宏于電機;7872 登豐;7889 騰勢;7901 大大寬頻;8011 台通;8016 矽創;8021 尖點;8024 佑華;8027 鈦昇;8028 昇陽半導體;8032 光菱;8033 雷虎;8034 榮" +
  "群;8038 長園科;8039 台虹;8040 九暘;8042 金山電;8043 蜜望實;8044 網家;8045 達運光電;8046 南電;8047 星雲;8048 德勝;8049 晶采;8050 廣積;8054 安國;8058 耐特;8059 凱碩;8064 東捷;8066 來思達;8067 志旭;8068 全達;8069 元太;8070 長華*;807" +
  "1 能率網通;8072 陞泰;8074 鉅橡;8076 伍豐;8077 洛碁;8080 泰霖;8081 致新;8083 瑞穎;8084 巨虹;8085 福華;8086 宏捷科;8087 麗升能源;8088 品安;8089 康全電訊;8091 翔名;8092 建暐;8093 保銳;8096 擎亞;8097 常珵;8099 大世科;8101 華冠;8102 傑霖" +
  "科技;8103 瀚荃;8104 錸寶;8105 凌巨;8107 大億金茂;8109 博大;8110 華東;8111 立碁;8112 至上;8114 振樺電;8121 越峰;8131 福懋科;8147 正淩;8150 南茂;8155 博智;8162 微矽電子-創;8163 達方;8171 天宇;8176 智捷;8182 加高;8201 無敵;8210 勤誠;8" +
  "213 志超;8215 明基材;8222 寶一;8227 巨有科技;8234 新漢;8240 華宏;8249 菱光;8255 朋程;8261 富鼎;8271 宇瞻;8272 全景軟體;8277 商丞;8279 生展;8284 三竹;8289 泰藝;8291 尚茂;8299 群聯;8341 日友;8342 益張;8349 恒耀國際;8354 冠好;8358 金" +
  "居;8367 建新國際;8374 羅昇;8383 千附;8390 金益鼎;8401 白紗科;8403 盛弘;8404 百和興業-KY;8409 商之器;8410 森田;8411 福貞-KY;8415 大國鋼;8416 實威;8421 旭源;8422 可寧衛*;8423 保綠-KY;8424 惠普;8426 紅木-KY;8429 金麗-KY;8431 匯鑽科;" +
  "8432 東生華;8433 弘帆;8435 鉅邁;8436 大江;8437 大地-KY;8438 昶昕;8440 綠電;8442 威宏-KY;8443 阿瘦;8444 綠河-KY;8446 華研;8450 霹靂;8454 富邦媒;8455 大拓-KY;8462 柏文;8463 潤泰材;8464 億豐;8466 美吉吉-KY;8467 波力-KY;8472 納" +
  "維康;8473 山林水;8476 台境*;8477 創業家;8478 東哥遊艇;8481 政伸;8482 商億-KY;8487 愛爾達-創;8488 吉源-KY;8489 三貝德;8499 鼎炫-KY;8905 裕國;8906 花王;8908 欣雄;8916 光隆;8917 欣泰;8921 沈氏;8923 時報;8924 大田;8926 台汽電;8927 北" +
  "基;8928 鉅明;8929 富堡;8930 青鋼;8931 大汽電;8932 智通*;8933 愛地雅;8935 邦泰;8936 國統;8937 合騏*;8938 明安;8940 新天地;8941 關中;8942 森鉅;8996 高力;9103 美德醫療-DR;910322 康師傅-DR;9105 泰金寶-DR;910861 神州-DR;9110 越南控-" +
  "DR;911608 明輝-DR;911622 泰聚亨-DR;911868 同方友友-DR;912000 晨訊科-DR;9136 巨騰-DR;9802 鈺齊-KY;9902 台火;9904 寶成;9905 大華;9906 欣巴巴;9907 統一實;9908 大台北;9910 豐泰;9911 櫻花;9912 偉聯;9914 美利達;9917 中保科;9918 欣" +
  "天然;9919 康那香;9921 巨大;9924 福興;9925 新保;9926 新海;9927 泰銘;9928 中視;9929 秋雨;9930 中聯資源;9931 欣高;9933 中鼎;9934 成霖;9935 慶豐富;9937 全國;9938 百和;9939 宏全;9940 信義;9941 裕融;9942 茂順;9943 好樂迪;9944 新麗;9945" +
  " 潤泰新;9946 三發地產;9949 琉園;9950 萬國通;9951 皇田;9955 佳龍;9958 世紀鋼;9960 邁達康;9962 有益";
var TW_SECURITIES = TW_SECURITIES_RAW.split(";").map(function (s) {
  var i = s.indexOf(" ");
  return [s.slice(0, i), s.slice(i + 1)];
});
function searchSecurities(query, limit) {
  var q = String(query || "").trim().toUpperCase();
  if (!q) return [];
  var max = limit || 30;
  var exact = [], codePrefix = [], namePrefix = [], namePart = [], codePart = [];
  TW_SECURITIES.forEach(function (sec) {
    var code = sec[0], name = sec[1];
    if (code === q) exact.push(sec);
    else if (code.indexOf(q) === 0) codePrefix.push(sec);
    else if (name.toUpperCase().indexOf(q) === 0) namePrefix.push(sec);
    else if (name.toUpperCase().indexOf(q) !== -1) namePart.push(sec);
    else if (code.indexOf(q) !== -1) codePart.push(sec);
  });
  /* 名稱搜尋（如打「台」）：一般股票（4 碼）優先、短名稱優先，
     台積電/台達電才不會被一堆台新 ETF 擠出前 30 筆 */
  var POPULAR = ["2330", "2317", "2454", "2308", "2382", "2412", "2881", "2882",
    "2891", "2303", "3711", "3034", "0050", "0056", "00878", "006208"];
  function byName(a, b) {
    var pa = POPULAR.indexOf(a[0]), pb = POPULAR.indexOf(b[0]);
    if (pa !== -1 || pb !== -1) return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb);
    var sa = /^\d{4}$/.test(a[0]) ? 0 : 1, sb = /^\d{4}$/.test(b[0]) ? 0 : 1;
    if (sa !== sb) return sa - sb;
    if (a[1].length !== b[1].length) return a[1].length - b[1].length;
    return a[0] < b[0] ? -1 : 1;
  }
  namePrefix.sort(byName); namePart.sort(byName);
  codePrefix.sort(function (a, b) { return a[0].length - b[0].length || (a[0] < b[0] ? -1 : 1); });
  return exact.concat(codePrefix, namePrefix, namePart, codePart).slice(0, max);
}
function securityByCode(code) {
  var c = String(code || "").trim().toUpperCase();
  for (var i = 0; i < TW_SECURITIES.length; i++) {
    if (TW_SECURITIES[i][0] === c) return TW_SECURITIES[i];
  }
  return null;
}

function setSelectedSecurity(code, name) {
  document.getElementById("h-code").value = code || "";
  document.getElementById("h-name").value = name || "";
  var input = document.getElementById("h-search");
  input.value = [code, name].filter(Boolean).join(" ");
  input.classList.toggle("is-selected", !!(code || name));
  document.getElementById("h-search-clear").hidden = !(code || name);
}
function clearSelectedSecurity(clearInput) {
  document.getElementById("h-code").value = "";
  document.getElementById("h-name").value = "";
  var input = document.getElementById("h-search");
  if (clearInput) input.value = "";
  input.classList.remove("is-selected");
  document.getElementById("h-search-clear").hidden = true;
}
function resetHoldingForm() {
  document.getElementById("holding-form").reset();
  document.getElementById("h-id").value = "";
  clearSelectedSecurity(true);
  document.getElementById("holding-form-title").textContent = "新增持股";
  document.getElementById("h-submit").textContent = "新增持股";
  document.getElementById("h-cancel").hidden = true;
  hideSecurityResults();
  renderHoldings();
}
function editHolding(id) {
  var h = (state.holdings || []).find(function (x) { return x.id === id; });
  if (!h) return;
  switchTab("accounts");
  renderHoldings();
  document.getElementById("h-id").value = h.id;
  setSelectedSecurity(h.code, h.name);
  hideSecurityResults();
  document.getElementById("h-shares").value = h.shares;
  document.getElementById("h-cost").value = h.costPrice;
  /* 舊資料若關聯證券帳戶，把帳戶名稱帶入券商欄，存檔後改以券商文字保存 */
  var legacyAcct = h.accountId ? accountById(h.accountId) : null;
  document.getElementById("h-broker").value = h.broker || (legacyAcct ? legacyAcct.name : "");
  document.getElementById("holding-form-title").textContent = "編輯持股";
  document.getElementById("h-submit").textContent = "儲存修改";
  document.getElementById("h-cancel").hidden = false;
  document.getElementById("holding-form").scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById("h-shares").focus();
}
var securityActiveIndex = -1;
var securityOptions = [];
function hideSecurityResults() {
  var box = document.getElementById("h-search-results");
  if (box) { box.hidden = true; box.innerHTML = ""; }
  securityActiveIndex = -1;
  securityOptions = [];
}
function selectSecurity(sec) {
  setSelectedSecurity(sec[0], sec[1]);
  hideSecurityResults();
  document.getElementById("h-shares").focus();
}
function selectCustomSecurity(text) {
  var q = String(text || "").trim();
  if (!q) return;
  /* 代號型自訂（如未上市代號）存代號；名稱型自訂存名稱，代號欄留同值供顯示 */
  if (/^[A-Za-z0-9.\-]+$/.test(q)) setSelectedSecurity(q.toUpperCase(), "");
  else setSelectedSecurity(q, "");
  hideSecurityResults();
  document.getElementById("h-shares").focus();
}
function renderSecurityResults() {
  var input = document.getElementById("h-search");
  var q = input.value;
  var box = document.getElementById("h-search-results");
  var results = searchSecurities(q, 30);
  box.innerHTML = "";
  securityOptions = results.slice();
  securityActiveIndex = results.length ? 0 : -1;
  results.forEach(function (sec, idx) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bank-option security-option" + (idx === 0 ? " selected" : "");
    btn.setAttribute("role", "option");
    btn.innerHTML = "<span class=\"security-code\">" + esc(sec[0]) + "</span><span>" + esc(sec[1]) + "</span>";
    btn.addEventListener("mousedown", function (ev) { ev.preventDefault(); selectSecurity(sec); });
    btn.addEventListener("click", function () { selectSecurity(sec); });
    box.appendChild(btn);
  });
  if (q.trim() && !results.length) {
    var custom = document.createElement("button");
    custom.type = "button";
    custom.className = "bank-option security-option selected";
    custom.setAttribute("role", "option");
    custom.innerHTML = "<span class=\"security-code\">自訂</span><span>使用自訂標的：" + esc(q.trim()) + "</span>";
    custom.addEventListener("mousedown", function (ev) { ev.preventDefault(); selectCustomSecurity(q); });
    custom.addEventListener("click", function () { selectCustomSecurity(q); });
    box.appendChild(custom);
    securityOptions = [["__custom__", q.trim()]];
    securityActiveIndex = 0;
  }
  box.hidden = !box.children.length;
}
/* 送出時解析單一搜尋欄：已選定 > 代號/名稱完全符合 > 查無清單時自訂；只有部分關鍵字則要求點選 */
function resolveHoldingSelection() {
  var code = document.getElementById("h-code").value.trim();
  var name = document.getElementById("h-name").value.trim();
  if (code || name) return { code: code.toUpperCase(), name: name };
  var q = document.getElementById("h-search").value.trim();
  if (!q) return null;
  var byCode = securityByCode(q);
  if (byCode) return { code: byCode[0], name: byCode[1] };
  var exactName = TW_SECURITIES.filter(function (sec) { return sec[1] === q; });
  if (exactName.length === 1) return { code: exactName[0][0], name: exactName[0][1] };
  if (searchSecurities(q, 1).length) return null;
  return /^[A-Za-z0-9.\-]+$/.test(q) ? { code: q.toUpperCase(), name: "" } : { code: q, name: "" };
}
function initSecuritySearch() {
  var input = document.getElementById("h-search");
  input.addEventListener("input", function () {
    /* 改動已選定的文字即取消選定，重新搜尋 */
    var selected = [document.getElementById("h-code").value,
      document.getElementById("h-name").value].filter(Boolean).join(" ");
    if (selected && input.value !== selected) clearSelectedSecurity(false);
    renderSecurityResults();
  });
  input.addEventListener("focus", function () {
    if (input.value.trim() && !input.classList.contains("is-selected")) renderSecurityResults();
  });
  input.addEventListener("blur", function () { setTimeout(hideSecurityResults, 150); });
  document.getElementById("h-search-clear").addEventListener("click", function () {
    clearSelectedSecurity(true);
    hideSecurityResults();
    input.focus();
  });
  input.addEventListener("keydown", function (ev) {
    var box = document.getElementById("h-search-results");
    var options = box.querySelectorAll(".security-option");
    if (ev.key === "Escape") { hideSecurityResults(); return; }
    if (!options.length) return;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      securityActiveIndex = ev.key === "ArrowDown"
        ? Math.min(securityActiveIndex + 1, options.length - 1)
        : Math.max(securityActiveIndex - 1, 0);
      options.forEach(function (o, i) { o.classList.toggle("selected", i === securityActiveIndex); });
      options[securityActiveIndex].scrollIntoView({ block: "nearest" });
    } else if (ev.key === "Enter" && !box.hidden) {
      ev.preventDefault();
      var sec = securityOptions[securityActiveIndex];
      if (!sec) return;
      if (sec[0] === "__custom__") selectCustomSecurity(sec[1]);
      else selectSecurity(sec);
    }
  });
}
function initHoldingForm() {
  initSecuritySearch();
  document.getElementById("btn-refresh-prices").addEventListener("click", refreshHoldingPrices);
  document.getElementById("h-cancel").addEventListener("click", resetHoldingForm);
  document.getElementById("holding-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var feedback = document.getElementById("holding-feedback");
    var picked = resolveHoldingSelection();
    var code = picked ? picked.code : "";
    var name = picked ? picked.name : "";
    var sharesRaw = document.getElementById("h-shares").value.trim();
    var costRaw = document.getElementById("h-cost").value.trim();
    var shares = Number(sharesRaw);
    var cost = Number(costRaw);
    if (!code) {
      feedback.textContent = "請先在搜尋欄打代號或名稱，並從清單點選標的。";
      document.getElementById("h-search").focus();
      return;
    }
    if (sharesRaw === "" || isNaN(shares) || !(shares > 0)) {
      feedback.textContent = "請填庫存股數（需大於 0）。";
      document.getElementById("h-shares").focus();
      return;
    }
    if (costRaw === "" || isNaN(cost) || cost < 0) {
      feedback.textContent = "請填成本均價（NT$，不可小於 0）。";
      document.getElementById("h-cost").focus();
      return;
    }
    var id = document.getElementById("h-id").value;
    var existing = id ? (state.holdings || []).find(function (x) { return x.id === id; }) : null;
    /* 現價不可手動改：編輯同一標的保留已抓取現價；新增或換標的先以成本均價計算，按重新整理後更新 */
    var price = (existing && String(existing.code || "").toUpperCase() === code)
      ? (Number(existing.currentPrice) || 0) : cost;
    var data = {
      code: code, name: name, shares: shares, costPrice: cost, currentPrice: price,
      accountId: "",
      broker: document.getElementById("h-broker").value.trim()
    };
    if (id) {
      if (existing) Object.assign(existing, data);
      feedback.textContent = "持股已更新：" + code + " 現值 " + fmt(shares * price);
    } else {
      state.holdings = state.holdings || [];
      state.holdings.push(Object.assign({ id: uid() }, data));
      feedback.textContent = "已新增持股：" + code + " 現值 " + fmt(shares * price);
    }
    saveState(); renderAll(); resetHoldingForm();
    showToast("持股總財產 " + fmt(holdingsTotalAssets()) + "，總財產 " + fmt(totalAssets()));
  });
}

function initAccountForm() {
  ["assets-setup-btn", "home-assets-setup-btn"].forEach(function (id) {
    var btn = document.getElementById(id);
    if (btn) btn.addEventListener("click", goAccountSetup);
  });
  var homeManage = document.getElementById("home-assets-manage-btn");
  if (homeManage) homeManage.addEventListener("click", function () { switchTab("accounts"); });
  document.querySelectorAll(".account-setup-btn").forEach(function (btn) {
    btn.addEventListener("click", goAccountSetup);
  });
  function goAccountSetup() {
    switchTab("accounts");
    setTimeout(function () {
      document.getElementById("account-form").scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById("a-name").focus();
    }, 50);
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
    showToast("帳戶總財產 " + fmt(accountsTotal()) + "，總財產 " + fmt(totalAssets()));
  });
}

/* ---------- 日曆選日期 modal（黑金，自製避免 iOS 原生 date input 溢出） ---------- */
var datePickerState = {
  targetId: "", allowClear: false, year: 0, month: 0, selected: "", returnFocus: null
};
function renderDatePicker() {
  var st = datePickerState;
  document.getElementById("date-picker-title").textContent =
    st.year + " 年 " + (st.month + 1) + " 月";
  document.getElementById("date-picker-clear").hidden = !st.allowClear;
  var today = todayStr();
  document.getElementById("date-picker-grid").innerHTML =
    calendarMonthCells(st.year, st.month).map(function (cell) {
      var parts = dateParts(cell.date);
      var cls = "date-picker-day" +
        (cell.inMonth ? "" : " other-month") +
        (cell.date === today ? " is-today" : "") +
        (cell.date === st.selected ? " selected" : "");
      return '<button type="button" class="' + cls + '" data-date="' + cell.date + '"' +
        ' aria-label="' + parts.year + " 年 " + (parts.month + 1) + " 月 " + parts.day + " 日" +
        (cell.date === today ? "（今天）" : "") + '"' +
        ' aria-pressed="' + (cell.date === st.selected) + '">' + cell.day + "</button>";
    }).join("");
}
function openDatePicker(targetId, allowClear, trigger) {
  var input = document.getElementById(targetId);
  if (!input) return;
  var selected = validDateStr(input.value);
  var base = dateParts(selected) || dateParts(todayStr());
  datePickerState = {
    targetId: targetId, allowClear: !!allowClear,
    year: base.year, month: base.month, selected: selected,
    returnFocus: trigger || document.activeElement
  };
  renderDatePicker();
  document.getElementById("date-picker").hidden = false;
  document.body.classList.add("modal-open");
  var focusCell = document.querySelector(
    '#date-picker-grid .date-picker-day[data-date="' + (selected || todayStr()) + '"]');
  (focusCell || document.getElementById("date-picker-next")).focus();
}
function closeDatePicker() {
  document.getElementById("date-picker").hidden = true;
  document.body.classList.remove("modal-open");
  var back = datePickerState.returnFocus;
  datePickerState.targetId = "";
  if (back && typeof back.focus === "function") back.focus();
}
function pickDate(value) {
  if (datePickerState.targetId) setDateField(datePickerState.targetId, value);
  closeDatePicker();
}
function initDatePicker() {
  var backdrop = document.getElementById("date-picker");
  if (!backdrop) return;
  var entryBtn = document.getElementById("f-date-btn");
  if (entryBtn) entryBtn.addEventListener("click", function () {
    openDatePicker("f-date", false, entryBtn);
  });
  var goalBtn = document.getElementById("g-date-btn");
  if (goalBtn) goalBtn.addEventListener("click", function () {
    openDatePicker("g-date", true, goalBtn);
  });
  syncDateField("f-date");
  syncDateField("g-date");
  document.getElementById("date-picker-prev").addEventListener("click", function () {
    var m = shiftMonth(datePickerState.year, datePickerState.month, -1);
    datePickerState.year = m.year; datePickerState.month = m.month;
    renderDatePicker();
  });
  document.getElementById("date-picker-next").addEventListener("click", function () {
    var m = shiftMonth(datePickerState.year, datePickerState.month, 1);
    datePickerState.year = m.year; datePickerState.month = m.month;
    renderDatePicker();
  });
  document.getElementById("date-picker-grid").addEventListener("click", function (ev) {
    var day = ev.target.closest("button[data-date]");
    if (day) pickDate(day.dataset.date);
  });
  document.getElementById("date-picker-today").addEventListener("click", function () {
    pickDate(todayStr());
  });
  document.getElementById("date-picker-clear").addEventListener("click", function () {
    pickDate("");
  });
  document.getElementById("date-picker-cancel").addEventListener("click", closeDatePicker);
  backdrop.addEventListener("click", function (ev) {
    if (ev.target === backdrop) closeDatePicker();
  });
  backdrop.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") { ev.preventDefault(); closeDatePicker(); return; }
    if (ev.key !== "Tab") return;
    var focusable = Array.prototype.filter.call(
      backdrop.querySelectorAll("button"),
      function (b) { return !b.hidden && !b.disabled; });
    if (!focusable.length) return;
    var first = focusable[0], last = focusable[focusable.length - 1];
    if (ev.shiftKey && document.activeElement === first) {
      ev.preventDefault(); last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault(); first.focus();
    }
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
  initDatePicker();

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
    feedback.textContent = "已入帳：" + TYPE_LABELS[entry.type] + "・" + categoryLabel(entry.category, entry.subcategory) +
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

  function submitCustomSubcategory() {
    var type = document.getElementById("f-type").value;
    var category = document.getElementById("f-category").value;
    var input = document.getElementById("f-subcategory-new");
    var feedback = document.getElementById("f-subcategory-feedback");
    var result = addCustomSubcategory(type, category, input ? input.value : "");
    if (!result.ok) {
      if (feedback) feedback.textContent = result.error;
      if (input) input.focus();
      return;
    }
    saveState();
    hideSubcategoryAddForm();
    fillSubcategories(type, category, result.name);
    showToast("已新增子分類：" + category + "・" + result.name);
  }
  var subAddConfirm = document.getElementById("f-subcategory-add-confirm");
  if (subAddConfirm) subAddConfirm.addEventListener("click", submitCustomSubcategory);
  var subAddCancel = document.getElementById("f-subcategory-add-cancel");
  if (subAddCancel) subAddCancel.addEventListener("click", hideSubcategoryAddForm);
  var subAddInput = document.getElementById("f-subcategory-new");
  if (subAddInput) subAddInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") { ev.preventDefault(); submitCustomSubcategory(); }
    if (ev.key === "Escape") hideSubcategoryAddForm();
  });

  document.getElementById("entry-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var id = document.getElementById("f-id").value;
    var data = {
      type: document.getElementById("f-type").value,
      category: document.getElementById("f-category").value,
      subcategory: document.getElementById("f-subcategory").value,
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
    showToast((id ? "已更新：" : "已入帳：") + TYPE_LABELS[data.type] + "・" + categoryLabel(data.category, validSubcategory(data.type, data.category, data.subcategory)) + " " + fmt(data.amount) +
      (savedAcct ? "，" + accountFieldLabel(data.type) + " " + savedAcct.name +
        " 餘額 " + fmt(accountBalance(savedAcct)) : ""));
  });
  document.getElementById("f-cancel").addEventListener("click", resetForm);

  document.body.addEventListener("click", function (ev) {
    var htoggle = ev.target.closest("button[data-holding-toggle]");
    if (htoggle) {
      var tid = htoggle.dataset.holdingToggle;
      expandedHoldingId = expandedHoldingId === tid ? "" : tid;
      document.querySelectorAll(".holding-item").forEach(function (item) {
        var open = item.dataset.holdingItem === expandedHoldingId;
        item.classList.toggle("is-expanded", open);
        var btn = item.querySelector("button[data-holding-toggle]");
        if (btn) btn.setAttribute("aria-expanded", String(open));
      });
      return;
    }
    var hbtn = ev.target.closest("button[data-holding-action]");
    if (hbtn) {
      if (hbtn.dataset.holdingAction === "edit") editHolding(hbtn.dataset.id);
      if (hbtn.dataset.holdingAction === "delete") {
        var holding = (state.holdings || []).find(function (x) { return x.id === hbtn.dataset.id; });
        if (holding && confirm("刪除持股「" + [holding.code, holding.name].filter(Boolean).join(" ") + "」？")) {
          state.holdings = state.holdings.filter(function (x) { return x.id !== holding.id; });
          if (expandedHoldingId === holding.id) expandedHoldingId = "";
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
    var rbtn = ev.target.closest("button[data-recurring-action]");
    if (rbtn) {
      var rec = recurringById(rbtn.dataset.id);
      if (rec && rbtn.dataset.recurringAction === "post") {
        var postedEntry = postRecurring(rec.id);
        if (postedEntry) {
          showToast("已入帳：" + rec.name + " " + fmt(rec.amount) + "（" + postedEntry.date + "）");
        } else {
          showToast("「" + rec.name + "」本月已入帳，不重複建立。");
          renderRecurring();
        }
      }
      if (rec && rbtn.dataset.recurringAction === "edit") editRecurring(rec.id);
      if (rec && rbtn.dataset.recurringAction === "delete") {
        if (confirm("刪除每月定期「" + rec.name + "」？已入帳的紀錄會保留。")) {
          state.recurring = state.recurring.filter(function (x) { return x.id !== rec.id; });
          if (document.getElementById("r-id").value === rec.id) resetRecurringForm();
          saveState(); renderAll();
        }
      }
      return;
    }
    var gbtn = ev.target.closest("button[data-goal-action]");
    if (gbtn) {
      var goal = goalById(gbtn.dataset.id);
      if (goal && gbtn.dataset.goalAction === "edit") editGoal(goal.id);
      if (goal && gbtn.dataset.goalAction === "delete") {
        if (confirm("刪除目標「" + goal.name + "」？")) {
          state.goals = state.goals.filter(function (x) { return x.id !== goal.id; });
          if (document.getElementById("g-id").value === goal.id) resetGoalForm();
          saveState(); renderGoals();
        }
      }
      if (goal && gbtn.dataset.goalAction === "add") {
        var input = document.querySelector('[data-goal-add-input="' + goal.id + '"]');
        var add = Math.max(0, Number(input && input.value) || 0);
        if (!(add > 0)) { if (input) input.focus(); return; }
        goal.currentAmount = Math.max(0, (Number(goal.currentAmount) || 0) + add);
        saveState(); renderGoals();
        showToast("「" + goal.name + "」" + (goal.type === "repay" ? "已還" : "已存") +
          " " + fmt(goal.currentAmount) + " / " + fmt(goal.targetAmount));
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

  renderGoalTypeGrid();
  document.getElementById("g-cancel").addEventListener("click", resetGoalForm);
  document.getElementById("goal-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var feedback = document.getElementById("goal-feedback");
    var name = document.getElementById("g-name").value.trim();
    var target = Math.max(0, Number(document.getElementById("g-target").value) || 0);
    if (!name || !(target > 0)) {
      feedback.textContent = "請填目標名稱和大於 0 的目標金額。";
      return;
    }
    var rawDate = document.getElementById("g-date").value.trim();
    var data = {
      name: name,
      type: GOAL_TYPE_LABELS[document.getElementById("g-type").value]
        ? document.getElementById("g-type").value : "save",
      targetAmount: target,
      currentAmount: Math.max(0, Number(document.getElementById("g-current").value) || 0),
      targetDate: rawDate ? validDateStr(normalizeDate(rawDate)) : "",
      monthlyAmount: Math.max(0, Number(document.getElementById("g-monthly").value) || 0)
    };
    var id = document.getElementById("g-id").value;
    if (id && goalById(id)) {
      Object.assign(goalById(id), data);
      feedback.textContent = "目標已更新：" + name;
    } else {
      if (!Array.isArray(state.goals)) state.goals = [];
      state.goals.push(Object.assign({ id: uid(), createdAt: Date.now() }, data));
      feedback.textContent = "已新增目標：" + name;
    }
    saveState(); renderGoals(); resetGoalForm();
  });

  var homeRecurringSetup = document.getElementById("home-recurring-setup-btn");
  if (homeRecurringSetup) homeRecurringSetup.addEventListener("click", function () {
    switchTab("add");
    document.getElementById("recurring-details").open = true;
    setTimeout(function () {
      document.getElementById("recurring-form").scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById("r-name").focus();
    }, 50);
  });
  resetRecurringForm();
  document.getElementById("r-cancel").addEventListener("click", resetRecurringForm);
  document.getElementById("recurring-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var feedback = document.getElementById("recurring-feedback");
    var name = document.getElementById("r-name").value.trim();
    var amount = Math.abs(Number(document.getElementById("r-amount").value) || 0);
    var day = Math.round(Number(document.getElementById("r-day").value) || 0);
    if (!name || !(amount > 0) || day < 1 || day > 31) {
      feedback.textContent = "請填名稱、大於 0 的金額，每月日期 1–31。";
      return;
    }
    var type = RECURRING_TYPE_LABELS[document.getElementById("r-type").value]
      ? document.getElementById("r-type").value : "expense";
    var data = {
      name: name, type: type, amount: amount, day: day,
      category: migrateRecurringCategory(type, document.getElementById("r-category").value, name),
      accountId: document.getElementById("r-account").value
    };
    var id = document.getElementById("r-id").value;
    if (id && recurringById(id)) {
      Object.assign(recurringById(id), data);
      feedback.textContent = "每月定期已更新：" + name;
    } else {
      if (!Array.isArray(state.recurring)) state.recurring = [];
      state.recurring.push(Object.assign({ id: uid(), postedMonths: [], createdAt: Date.now() }, data));
      feedback.textContent = "已新增每月定期：" + name + "，首頁下方可看到。";
    }
    saveState(); renderAll(); resetRecurringForm();
  });

  document.getElementById("btn-export").addEventListener("click", function () {
    var payload = {
      app: "bookkeeping-pwa", version: 7, exportedAt: new Date().toISOString(),
      settings: state.settings, entries: state.entries,
      accounts: state.accounts, holdings: state.holdings || [], goals: state.goals || [],
      recurring: state.recurring || [], customSubcategories: state.customSubcategories || {},
      defaultAccountId: state.defaultAccountId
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
      state.customSubcategories = normalizeCustomSubcategories(data.customSubcategories);
      CUSTOM_SUBCATEGORIES = state.customSubcategories;
      state.entries = normalizeEntries(data.entries);
      state.accounts = normalizeAccounts(data.accounts);
      state.holdings = normalizeHoldings(data.holdings);
      state.goals = normalizeGoals(data.goals);
      state.recurring = normalizeRecurring(data.recurring);
      state.defaultAccountId = state.accounts.some(function (a) { return a.id === data.defaultAccountId; })
        ? data.defaultAccountId : (state.accounts.length ? state.accounts[0].id : "");
      state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
      saveState(); renderAll(); resetForm(); resetAccountForm(); resetHoldingForm(); resetGoalForm(); resetRecurringForm();
      feedback.textContent = "已匯入 " + state.entries.length + " 筆紀錄、" +
        state.accounts.length + " 個帳戶、" + state.holdings.length + " 檔持股、" + state.goals.length + " 個目標、" + state.recurring.length + " 項每月定期。";
    }).catch(function () {
      feedback.textContent = "匯入失敗：檔案不是有效的備份 JSON。";
    });
    ev.target.value = "";
  });

  document.getElementById("btn-clear").addEventListener("click", function () {
    if (!confirm("確定清除全部紀錄與設定？此動作無法復原。")) return;
    CUSTOM_SUBCATEGORIES = {};
    state = { entries: [], accounts: [], holdings: [], goals: [], recurring: [], customSubcategories: CUSTOM_SUBCATEGORIES, defaultAccountId: "", settings: Object.assign({}, DEFAULT_SETTINGS) };
    expandedHoldingId = "";
    saveState(); renderAll(); resetForm(); resetAccountForm(); resetHoldingForm(); resetGoalForm(); resetRecurringForm();
  });

  renderAll();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* 離線功能失敗不影響記帳 */ });
  }
}

document.addEventListener("DOMContentLoaded", init);
