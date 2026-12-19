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
        return parsed;
      }
    }
  } catch (e) { /* 損壞則用預設 */ }
  return { entries: [], settings: Object.assign({}, DEFAULT_SETTINGS) };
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

function addEntry(data) {
  var entry = {
    id: uid(),
    date: data.date || todayStr(),
    type: data.type,
    category: data.category,
    amount: Number(data.amount) || 0,
    note: data.note || "",
    necessity: data.necessity || "",
    tags: data.tags || [],
    createdAt: Date.now()
  };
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
  if (e.necessity) sub.push(e.necessity);
  if (e.tags && e.tags.length) sub.push(e.tags.join("、"));
  return '<li><div class="entry-main">' +
    '<div class="entry-title">' + esc(e.note || e.category) + "</div>" +
    '<div class="entry-sub">' + esc(sub.join("　")) + "</div></div>" +
    '<span class="entry-amount ' + cls + '">' + sign + fmt(e.amount) + "</span>" +
    '<span class="entry-actions">' +
    '<button data-action="edit" data-id="' + e.id + '">改</button>' +
    '<button data-action="delete" data-id="' + e.id + '">刪</button>' +
    "</span></li>";
}

function renderHome() {
  var ym = monthStr();
  var list = entriesInMonth(ym);
  var income = sum(list, "income"), expense = sum(list, "expense"), transfer = sum(list, "transfer");
  document.getElementById("header-month").textContent = ym.replace("-", " 年 ") + " 月";
  document.getElementById("sum-income").textContent = fmt(income);
  document.getElementById("sum-expense").textContent = fmt(expense);
  document.getElementById("sum-balance").textContent = fmt(income - expense);
  document.getElementById("sum-transfer").textContent = fmt(transfer);

  var tpl = document.getElementById("templates");
  tpl.innerHTML = "";
  templates().forEach(function (t) {
    var btn = document.createElement("button");
    btn.className = "chip"; btn.type = "button"; btn.textContent = t.label;
    btn.addEventListener("click", function () {
      addEntry({ type: t.type, category: t.category, amount: t.amount, note: t.category });
    });
    tpl.appendChild(btn);
  });

  var recent = sortedEntries(state.entries).slice(0, 20);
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
    "（" + loanPct.toFixed(1) + "%）。自己還款記「轉移・還一般貸款本金」；女友協助還款會自動計入，不要重複記轉移。";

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
    return '<div class="cat-row"><div class="cat-head"><span>' + esc(c) + "</span><span>" +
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
  renderHome(); renderPlan(); renderReport();
}

/* ---------- 表單與互動 ---------- */
function fillCategories(type, selected) {
  var sel = document.getElementById("f-category");
  sel.innerHTML = "";
  (CATEGORIES[type] || []).forEach(function (c) {
    var opt = document.createElement("option");
    opt.value = c; opt.textContent = c;
    if (c === selected) opt.selected = true;
    sel.appendChild(opt);
  });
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
  fillCategories("expense");
  document.getElementById("f-date").value = todayStr();
  setSelectedTags([]);
  document.getElementById("form-title").textContent = "手動記一筆";
  document.getElementById("f-submit").textContent = "儲存";
  document.getElementById("f-cancel").hidden = true;
}
function editEntry(id) {
  var e = state.entries.find(function (x) { return x.id === id; });
  if (!e) return;
  switchTab("add");
  document.getElementById("f-id").value = e.id;
  document.getElementById("f-type").value = e.type;
  fillCategories(e.type, e.category);
  document.getElementById("f-amount").value = e.amount;
  document.getElementById("f-date").value = e.date;
  document.getElementById("f-note").value = e.note || "";
  document.querySelectorAll('input[name="f-necessity"]').forEach(function (r) {
    r.checked = r.value === (e.necessity || "");
  });
  setSelectedTags(e.tags || []);
  document.getElementById("form-title").textContent = "編輯紀錄";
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

function init() {
  document.querySelectorAll(".tab-bar button").forEach(function (b) {
    b.addEventListener("click", function () { switchTab(b.dataset.tab); });
  });

  var tagsBox = document.getElementById("f-tags");
  PROJECT_TAGS.forEach(function (tag) {
    var chip = document.createElement("button");
    chip.type = "button"; chip.className = "chip"; chip.textContent = tag; chip.dataset.tag = tag;
    chip.addEventListener("click", function () { chip.classList.toggle("selected"); });
    tagsBox.appendChild(chip);
  });

  document.getElementById("f-type").addEventListener("change", function (ev) {
    fillCategories(ev.target.value);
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
    feedback.textContent = "已入帳：" + TYPE_LABELS[entry.type] + "・" + entry.category +
      " " + fmt(entry.amount) + "（" + entry.note + "）";
    input.value = "";
  }

  document.getElementById("entry-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var id = document.getElementById("f-id").value;
    var data = {
      type: document.getElementById("f-type").value,
      category: document.getElementById("f-category").value,
      amount: Number(document.getElementById("f-amount").value) || 0,
      date: document.getElementById("f-date").value || todayStr(),
      note: document.getElementById("f-note").value.trim(),
      necessity: (document.querySelector('input[name="f-necessity"]:checked') || {}).value || "",
      tags: selectedTags()
    };
    if (!(data.amount > 0)) return;
    if (id) {
      var e = state.entries.find(function (x) { return x.id === id; });
      if (e) Object.assign(e, data);
      saveState(); renderAll();
    } else {
      addEntry(data);
    }
    resetForm();
    switchTab("home");
  });
  document.getElementById("f-cancel").addEventListener("click", resetForm);

  document.body.addEventListener("click", function (ev) {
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
      trustStartDate: document.getElementById("s-trust-start").value || DEFAULT_SETTINGS.trustStartDate
    };
    saveState(); renderAll();
    document.getElementById("settings-feedback").textContent = "設定已儲存。";
  });

  document.getElementById("btn-export").addEventListener("click", function () {
    var payload = {
      app: "bookkeeping-pwa", version: 1, exportedAt: new Date().toISOString(),
      settings: state.settings, entries: state.entries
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
      state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
      saveState(); renderSettings(); renderAll();
      feedback.textContent = "已匯入 " + state.entries.length + " 筆紀錄。";
    }).catch(function () {
      feedback.textContent = "匯入失敗：檔案不是有效的備份 JSON。";
    });
    ev.target.value = "";
  });

  document.getElementById("btn-clear").addEventListener("click", function () {
    if (!confirm("確定清除全部紀錄與設定？此動作無法復原。")) return;
    state = { entries: [], settings: Object.assign({}, DEFAULT_SETTINGS) };
    saveState(); renderSettings(); renderAll(); resetForm();
  });

  renderSettings();
  renderAll();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* 離線功能失敗不影響記帳 */ });
  }
}

document.addEventListener("DOMContentLoaded", init);
