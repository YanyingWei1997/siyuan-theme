/* Fast Personal Bookkeeping Engine:
   - Safe inline amount expression evaluator ("18+12.5" -> 30.5, "35*2" -> 70)
   - Visual category metadata (crisp emoji/monochrome icon + refined muted accent)
   - Zero-dependency WeChat Pay & Alipay CSV bill parser (supports UTF-8 + GB18030/GBK!)
   - Smart merchant-to-category classification + deterministic duplicate detection */

import { todayISO } from "./utils/date.js";

export const DEFAULT_ACCOUNTING_PRESETS = [
  { id: "pre-coffee", label: "咖啡茶饮", type: "expense", amount: 18, category: "餐饮美食", account: "微信", note: "咖啡", reimburseStatus: "none" },
  { id: "pre-lunch", label: "食堂简餐", type: "expense", amount: 22, category: "餐饮美食", account: "微信", note: "午饭", reimburseStatus: "none" },
  { id: "pre-commute", label: "通勤打车", type: "expense", amount: 15, category: "交通出行", account: "支付宝", note: "打车/地铁", reimburseStatus: "none" },
  { id: "pre-grocery", label: "日用超市", type: "expense", amount: 38, category: "日用购物", account: "微信", note: "日用品采购", reimburseStatus: "none" },
  { id: "pre-ai", label: "科研/AI 工具", type: "expense", amount: 68, category: "科研与软件", account: "支付宝", note: "工具订阅", reimburseStatus: "pending" },
];

export const REIMBURSE_STATUS_META = {
  none: { key: "none", label: "自费", shortLabel: "自费", next: "pending", tone: "neutral" },
  pending: { key: "pending", label: "待报销", shortLabel: "待报销", next: "submitted", tone: "amber" },
  submitted: { key: "submitted", label: "报销中", shortLabel: "报销中", next: "reimbursed", tone: "teal" },
  reimbursed: { key: "reimbursed", label: "已报销", shortLabel: "已报销", next: "pending", tone: "accent" },
};

export function normalizeReimburseStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "pending" || s === "reimbursable" || s === "待报销" || s === "可报销") return "pending";
  if (s === "submitted" || s === "reviewing" || s === "报销中" || s === "审核中") return "submitted";
  if (s === "reimbursed" || s === "done" || s === "已报销") return "reimbursed";
  return "none";
}

export function detectReimburseInfo(text = "", account = "") {
  const s = String(text || "");
  let reimburseStatus = "none";
  if (/已报销|已报账|报销已到账|报销到账/.test(s)) {
    reimburseStatus = "reimbursed";
  } else if (/报销中|已提报|已提交报销|财务审核中/.test(s)) {
    reimburseStatus = "submitted";
  } else if (/可报销|待报销|要报销|能报销|可报账|待报账|报账|走报销|走经费|走课题|走项目|公费|单位报销|科研报销/.test(s) || account === "公务卡") {
    reimburseStatus = "pending";
  }
  const invoiceReady = /有发票|已开票|电子发票|专票|普票|发票已开|含发票|行程单/.test(s);
  return { reimburseStatus, invoiceReady };
}

export function suggestGrantCategoryForAccounting(entry, grant) {
  const cats = grant?.categories || [];
  if (!cats.length) return null;
  const text = `${entry?.category || ""} ${entry?.note || ""}`;
  const rules = [
    [/差旅|高铁|火车|机票|住宿|酒店|打车|滴滴|交通出行|调研|出差/, /差旅|调研/],
    [/版面|审稿|出版|印刷|翻译|润色|期刊/, /出版|版面/],
    [/劳务|助研|咨询|专家|评审/, /劳务|咨询/],
    [/会议|会务|注册费|论坛|年会/, /会议|其他/],
    [/设备|硬件|电脑|软件|算力|gpu|服务器|订阅|ai|claude|openai|cursor|科研与软件/i, /设备|软件/],
    [/书|图书|教材|文献|知网|wind|csmar|数据|问卷|书籍与学习|资料|软件|订阅|ai|科研与软件/i, /资料|数据/],
  ];
  for (const [textRe, catRe] of rules) {
    if (textRe.test(text)) {
      const hit = cats.find((c) => catRe.test(c.name));
      if (hit) return hit;
    }
  }
  return cats[0];
}

export const CATEGORY_VISUALS = {
  // Expense categories (calm, legible, color-harmonized tokens)
  餐饮美食: { short: "餐饮", color: "#c26d3a", glyph: "🍜" },
  交通出行: { short: "交通", color: "#2d6a8e", glyph: "🚇" },
  科研与软件: { short: "科研", color: "#2f5d50", glyph: "💻" },
  书籍与学习: { short: "学习", color: "#575592", glyph: "📚" },
  日用购物: { short: "购物", color: "#9c6b3b", glyph: "🛍" },
  居家水电: { short: "居家", color: "#4f7368", glyph: "🏠" },
  休闲娱乐: { short: "娱乐", color: "#8a5a7a", glyph: "🎬" },
  医疗健康: { short: "医疗", color: "#b44b4b", glyph: "🩺" },
  人情往来: { short: "人情", color: "#a86446", glyph: "🎁" },
  其他支出: { short: "其他", color: "#6b7280", glyph: "📌" },
  // Income categories
  工资津贴: { short: "工资", color: "#2f5d50", glyph: "💼" },
  课时与授课: { short: "授课", color: "#065279", glyph: "🎓" },
  "科研劳务/稿费": { short: "稿费", color: "#3d6b59", glyph: "✍️" },
  项目咨询: { short: "咨询", color: "#2b4c7e", glyph: "📊" },
  理财收益: { short: "理财", color: "#b57628", glyph: "📈" },
  其他收入: { short: "其他", color: "#64748b", glyph: "💰" },
};

export function getCategoryVisual(catName) {
  return CATEGORY_VISUALS[catName] || { short: String(catName || "其他").slice(0, 2), color: "#6b7280", glyph: "•" };
}

/* Safe calculator expression evaluator (no eval/Function): supports +, -, *, /, parentheses */
export function evalQuickAmountExpr(raw) {
  const cleaned = String(raw || "")
    .replace(/[¥￥,\s]/g, "")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/（/g, "(")
    .replace(/）/g, ")");
  if (!cleaned) return { ok: false, value: 0, isExpr: false };
  if (/^\d+(?:\.\d+)?$/.test(cleaned)) {
    const val = Math.round(Number(cleaned) * 100) / 100;
    return { ok: val > 0 && Number.isFinite(val), value: val, isExpr: false };
  }
  if (!/^[0-9.+\-*/()]+$/.test(cleaned)) {
    return { ok: false, value: 0, isExpr: true };
  }
  // Tokenize & Shunting-Yard evaluate
  const tokens = cleaned.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens) return { ok: false, value: 0, isExpr: true };

  const out = [];
  const ops = [];
  const prec = { "+": 1, "-": 1, "*": 2, "/": 2 };

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^\d/.test(t)) {
      out.push(Number(t));
    } else if (t === "(") {
      ops.push(t);
    } else if (t === ")") {
      while (ops.length && ops[ops.length - 1] !== "(") out.push(ops.pop());
      if (!ops.length) return { ok: false, value: 0, isExpr: true };
      ops.pop();
    } else {
      // Handle leading unary minus like -5+10
      if (t === "-" && (i === 0 || tokens[i - 1] === "(" || prec[tokens[i - 1]])) {
        out.push(0);
      }
      while (ops.length && prec[ops[ops.length - 1]] >= prec[t]) {
        out.push(ops.pop());
      }
      ops.push(t);
    }
  }
  while (ops.length) {
    const op = ops.pop();
    if (op === "(") return { ok: false, value: 0, isExpr: true };
    out.push(op);
  }

  const stack = [];
  for (const item of out) {
    if (typeof item === "number") {
      stack.push(item);
    } else {
      if (stack.length < 2) return { ok: false, value: 0, isExpr: true };
      const b = stack.pop();
      const a = stack.pop();
      if (item === "+") stack.push(a + b);
      else if (item === "-") stack.push(a - b);
      else if (item === "*") stack.push(a * b);
      else if (item === "/") {
        if (b === 0) return { ok: false, value: 0, isExpr: true };
        stack.push(a / b);
      }
    }
  }
  if (stack.length !== 1 || !Number.isFinite(stack[0])) {
    return { ok: false, value: 0, isExpr: true };
  }
  const rounded = Math.round(stack[0] * 100) / 100;
  return { ok: rounded > 0, value: rounded, isExpr: true };
}

/* RFC4180 CSV line parser (handles quoted commas cleanly) */
function parseCsvLines(text) {
  const rows = [];
  const rawLines = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  for (const line of rawLines) {
    if (!line.trim()) continue;
    const cols = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        cols.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    rows.push(cols);
  }
  return rows;
}

export function classifyBillMerchant(text, type = "expense") {
  const s = String(text || "");
  if (type === "income") {
    if (/工资|薪资|薪酬|代发|社保|津贴|补贴/.test(s)) return "工资津贴";
    if (/课时|授课|讲课|教学|讲座|培训/.test(s)) return "课时与授课";
    if (/审稿|稿费|评审|劳务|专家/.test(s)) return "科研劳务/稿费";
    if (/咨询|项目|尾款|合同/.test(s)) return "项目咨询";
    if (/余额宝|理财|基金|分红|利息|收益/.test(s)) return "理财收益";
    return "其他收入";
  }
  if (/餐饮|美食|饭|餐|面|粉|奶茶|咖啡|瑞幸|星巴克|霸王茶姬|喜茶|麦当劳|肯德基|美团外卖|饿了么|食堂|水果|面包|火锅|烧烤|茶饮|小食/.test(s)) return "餐饮美食";
  if (/交通|出行|滴滴|高德打车|打车|地铁|公交|铁路|12306|高铁|航空|机票|停车|加油|中石化|中石油|哈啰|青桔|共享单车/.test(s)) return "交通出行";
  if (/claude|openai|cursor|deepseek|github|apple\.com|icloud|云盘|百度网盘|知网|wind|csmar|打印|复印|文印|软件|会员|服务器|域名|ai/i.test(s)) return "科研与软件";
  if (/书店|当当|图书|教材|书|课程|专栏|得到|极客时间|知乎|文具|学习|教育/.test(s)) return "书籍与学习";
  if (/水电|电费|水费|燃气|物业|房租|宽带|话费|中国移动|中国联通|中国电信|充值/.test(s)) return "居家水电";
  if (/医院|药房|药店|诊所|挂号|体检|医疗|大药房/.test(s)) return "医疗健康";
  if (/电影|猫眼|淘票票|演出|门票|旅游|酒店|民宿|携程|去哪儿|游戏|健身|运动/.test(s)) return "休闲娱乐";
  if (/红包|转账|礼金|鲜花|礼物|蛋糕/.test(s)) return "人情往来";
  if (/超市|便利店|京东|淘宝|天猫|拼多多|盒马|山姆|沃尔玛|永辉|屈臣氏|名创|日用|百货|服饰|美妆/.test(s)) return "日用购物";
  return "其他支出";
}

export function buildEntryFingerprint({ date, type, amount, note }) {
  const normNote = String(note || "").replace(/\s+/g, "").toLowerCase().slice(0, 24);
  return `${date || ""}|${type || "expense"}|${Number(amount || 0).toFixed(2)}|${normNote}`;
}

export function decodeBillBytes(uint8Array) {
  // Try strict UTF-8 first; if invalid UTF-8 sequences exist (Alipay GBK/GB18030!), fall back cleanly to GB18030
  try {
    const utf8 = new TextDecoder("utf-8", { fatal: true }).decode(uint8Array);
    return utf8.replace(/^\uFEFF/, "");
  } catch {
    try {
      return new TextDecoder("gb18030").decode(uint8Array);
    } catch {
      return new TextDecoder("utf-8").decode(uint8Array).replace(/^\uFEFF/, "");
    }
  }
}

export function parseBillCsvText(text, existingEntries = []) {
  const rows = parseCsvLines(text);
  if (!rows.length) {
    return { ok: false, source: "unknown", error: "账单内容为空", items: [], skippedCount: 0 };
  }

  // Locate actual header row (WeChat skips ~16 summary rows; Alipay skips ~4-24 summary rows)
  let headerIdx = -1;
  let source = "generic";
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const joined = rows[i].join(",");
    if (joined.includes("交易时间") && (joined.includes("金额(元)") || joined.includes("交易类型"))) {
      headerIdx = i;
      source = joined.includes("支付方式") || joined.includes("金额(元)") ? "wechat" : "alipay";
      break;
    }
    if (joined.includes("交易时间") && (joined.includes("商品说明") || joined.includes("交易分类") || joined.includes("收/付款方式"))) {
      headerIdx = i;
      source = "alipay";
      break;
    }
    if ((joined.includes("日期") || joined.includes("时间")) && joined.includes("金额")) {
      headerIdx = i;
      source = "generic";
      break;
    }
  }

  if (headerIdx < 0) {
    return {
      ok: false,
      source: "unknown",
      error: "未识别到标准账单表头（支持微信支付 CSV、支付宝账单 CSV 或含「日期、金额」列的通用 CSV）。",
      items: [],
      skippedCount: 0,
    };
  }

  const headers = rows[headerIdx].map((h) => h.replace(/^\uFEFF/, "").trim());
  const findCol = (...patterns) => {
    for (const p of patterns) {
      const idx = headers.findIndex((h) => h.includes(p));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const colTime = findCol("交易时间", "日期", "时间");
  const colDir = findCol("收/支", "收支", "类型");
  const colAmt = findCol("金额(元)", "金额");
  const colParty = findCol("交易对方", "商户");
  const colGoods = findCol("商品说明", "商品", "备注");
  const colCat = findCol("交易分类", "分类");
  const colMethod = findCol("支付方式", "收/付款方式", "账户");
  const colStatus = findCol("当前状态", "交易状态", "状态");
  const colNote = findCol("备注");

  const existingFps = new Set((existingEntries || []).map((e) => buildEntryFingerprint(e)));
  const items = [];
  let skippedCount = 0;

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const cols = rows[r];
    if (!cols || cols.length < 3) continue;

    const rawTime = cols[colTime] || "";
    const dateM = rawTime.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (!dateM) continue;
    const date = `${dateM[1]}-${String(dateM[2]).padStart(2, "0")}-${String(dateM[3]).padStart(2, "0")}`;

    const rawStatus = colStatus >= 0 ? (cols[colStatus] || "") : "";
    if (/关闭|失败|已全额退款|退款成功|撤销/.test(rawStatus)) {
      skippedCount++;
      continue;
    }

    const rawDir = colDir >= 0 ? (cols[colDir] || "") : "";
    if (/不计收支|^\/$|^中性交易$/.test(rawDir)) {
      skippedCount++;
      continue;
    }
    const type = /收入|转入/.test(rawDir) ? "income" : "expense";

    const rawAmt = String(cols[colAmt] || "").replace(/[¥￥,\s+]/g, "");
    const amtNum = Math.abs(Number(rawAmt));
    if (!amtNum || Number.isNaN(amtNum)) {
      skippedCount++;
      continue;
    }

    const party = colParty >= 0 ? (cols[colParty] || "").replace(/^\/$/, "") : "";
    const goods = colGoods >= 0 ? (cols[colGoods] || "").replace(/^\/$/, "") : "";
    const extraNote = colNote >= 0 && colNote !== colGoods ? (cols[colNote] || "").replace(/^\/$/, "") : "";
    const rawCat = colCat >= 0 ? (cols[colCat] || "") : "";
    const rawMethod = colMethod >= 0 ? (cols[colMethod] || "") : "";

    const noteParts = [party, goods && goods !== party ? goods : "", extraNote && extraNote !== goods ? extraNote : ""].filter(Boolean);
    const note = noteParts.join(" · ").slice(0, 64) || rawCat || "账单导入";

    let account = source === "alipay" ? "支付宝" : source === "wechat" ? "微信" : "微信";
    if (/公务卡/.test(rawMethod)) account = "公务卡";
    else if (/支付宝|花呗|余额宝/.test(rawMethod)) account = "支付宝";
    else if (/微信|零钱/.test(rawMethod)) account = "微信";
    else if (/银行|储蓄卡|信用卡|招行|工行|建行|农行|中行/.test(rawMethod)) account = "银行卡";
    else if (/现金/.test(rawMethod)) account = "现金";

    const category = classifyBillMerchant(`${rawCat} ${party} ${goods}`, type);
    const fp = buildEntryFingerprint({ date, type, amount: amtNum, note });
    const isDuplicate = existingFps.has(fp);

    items.push({
      date,
      type,
      amount: Math.round(amtNum * 100) / 100,
      category,
      account,
      note,
      reimburseStatus: type === "expense" && account === "公务卡" ? "pending" : "none",
      invoiceReady: false,
      selected: !isDuplicate,
      isDuplicate,
    });
  }

  return {
    ok: items.length > 0,
    source,
    sourceLabel: source === "wechat" ? "微信支付账单" : source === "alipay" ? "支付宝账单" : "通用 CSV 账单",
    error: items.length ? "" : "未在文件中解析到有效收支记录（已过滤不计收支与关闭交易）。",
    items,
    skippedCount,
  };
}
