/* Dual-Mode AI Engine:
   1. Real LLM (OpenAI-compatible via SiYuan /api/network/forwardProxy — zero CORS!)
   2. Built-in Zero-Config Chinese Local NLP Fallback (works out of the box even before API key setup) */

import { todayISO, addDaysISO } from "./utils/date.js";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, ACCOUNTS, uid } from "./store.js";
import { createMaterialsForCategory, autoTickMaterialsFromText } from "./grant-compliance.js";
import { detectReimburseInfo, normalizeReimburseStatus } from "./accounting-engine.js";
import { parseMarkdownToXhsDeck, cleanSiYuanMarkdown } from "./creator-engine.js";

export const XHS_REWRITE_ANGLES = [
  {
    key: "faithful",
    label: "忠实提炼",
    desc: "先抓全文核心结论与主线，保留原文具体主体/数字/人话金句，去重不注水",
    instruction:
      "忠实还原原文核心论点、因果逻辑与作者原生表达口吻：先讲清全文最核心的判断，再按原文真实结构逐页展开具体机制、案例、数字或对比；保留原文抓人钩子与大白话金句，严禁改写成干瘪AI八股文，绝不为了凑页数跨页重复。",
  },
  {
    key: "howto",
    label: "干货实操",
    desc: "按「痛点场景 → 关键步骤 → 避坑清单」组织，让读者划完就能照着做",
    instruction:
      "以「读者划完就能立刻照着做」为导向：P2 直击真实使用痛点，中段拆解具体可执行的步骤与工具用法（优先 steps），最后给一份高频踩坑与核查清单（优先 compare/keynote），每步写具体动作不写空话。",
  },
  {
    key: "compare",
    label: "对比拆解",
    desc: "提炼多方案/多模块差异与真实指标，优先产出清晰易扫的表格对比卡",
    instruction:
      "重点梳理文章中的多方案、多模块、前后差异或实验数据对照：至少 1–2 页主动使用 layout:\"table\" 并给出结构紧凑的 tableData（表头简短、每格 4–18 字、最多 6 行），用表格一眼讲清差异，其余页只补充表格没说完的结论与选型建议。",
  },
  {
    key: "insight",
    label: "爆款观点",
    desc: "强钩子破题 + 反常识判断 + 原文硬证据，适合小红书/公众号高收藏传播",
    instruction:
      "强化认知反差与观点穿透力：封面与 P2 直接抛出最反直觉的核心判断或痛点冲突，中段用原文具体事实/数据/机制作为硬证据撑住观点，适度搭配 quote / keynote / dark 强视觉强调卡，严禁空洞鸡汤。",
  },
];

function extractMarkdownOutline(cleanMd = "") {
  const lines = String(cleanMd || "").split("\n");
  const headings = [];
  let tableCount = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (/^#{1,3}\s+/.test(l)) {
      headings.push(l.replace(/^#{1,3}\s+/, "").replace(/[*`]/g, "").trim());
    } else if (/^\|.+\|$/.test(l) && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
      tableCount++;
    }
  }
  const parts = [];
  if (headings.length) parts.push(`原文一级/二级小标题顺序：\n${headings.slice(0, 14).map((h, i) => `${i + 1}. ${h}`).join("\n")}`);
  if (tableCount > 0) parts.push(`原文包含 ${tableCount} 个 Markdown 表格，适合提炼为 table 卡片。`);
  return parts.join("\n");
}

function extractTablesFromMarkdown(md = "") {
  const lines = String(md || "").split("\n");
  const tables = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (/^\|.+\|$/.test(l) && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
      const start = i;
      i += 2;
      while (i < lines.length && /^\|.+\|$/.test(lines[i].trim())) i++;
      tables.push(lines.slice(start, i).join("\n"));
      i--;
    }
  }
  return tables;
}

function compressSectionToBudget(text = "", budget = 1400) {
  const s = String(text || "").trim();
  if (s.length <= budget) return s;
  const blocks = s.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  if (blocks.length <= 2) {
    const head = Math.round(budget * 0.65);
    const tail = Math.max(120, budget - head - 20);
    return `${s.slice(0, head)}\n[…中段已压缩…]\n${s.slice(-tail)}`;
  }

  // Always prioritize: opening paragraph, tables, bullet/numbered/bold/quote highlights, and closing paragraph!
  const chosen = new Set([0, blocks.length - 1]);
  const scored = [];
  for (let i = 1; i < blocks.length - 1; i++) {
    const b = blocks[i];
    let score = 0;
    if (/^\|.+\|\n\|[\s:|-]+\|/m.test(b)) score += 100; // Markdown table
    if (/^#{1,4}\s+/.test(b)) score += 80;              // Subheading
    if (/^[-*+]\s+|^\d+\.\s+/m.test(b)) score += 50;    // Structured list
    if (/\*\*[^*]{2,30}\*\*|【[^】]{2,16}】/.test(b)) score += 35; // Highlighted terms
    if (/^>\s*/.test(b)) score += 30;                   // Callout/quote
    if (/\d+(?:\.\d+)?%|\d+倍|\d+个/.test(b)) score += 25; // Concrete metrics
    scored.push({ idx: i, score, len: b.length });
  }
  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);

  let used = blocks[0].length + blocks[blocks.length - 1].length + 20;
  for (const item of scored) {
    if (used + Math.min(item.len, 520) <= budget) {
      chosen.add(item.idx);
      used += Math.min(item.len, 520) + 2;
    }
  }
  const ordered = [...chosen].sort((a, b) => a - b);
  const out = [];
  let prev = -1;
  for (const idx of ordered) {
    if (prev >= 0 && idx > prev + 1) out.push("…");
    const blk = blocks[idx];
    const isTable = /^\|.+\|\n\|[\s:|-]+\|/m.test(blk);
    out.push(!isTable && blk.length > 520 ? `${blk.slice(0, 480)}…` : blk);
    prev = idx;
  }
  const joined = out.join("\n\n");
  return joined.length > budget + 180 ? `${joined.slice(0, budget)}…` : joined;
}

/* Smart Complex-Document Preprocessor:
   1. Compacts verbose code blocks, base64/asset images, and HTML noise
   2. Splits entire article into S1..Sn sections (even headingless long essays!)
   3. Builds a full-span proportional digest that NEVER silently chops off the second half! */
export function prepareComplexArticleForAI(docTitle = "", rawMarkdown = "", { maxDigestChars = 11500 } = {}) {
  const clean = cleanSiYuanMarkdown(rawMarkdown || "");
  const rawChars = clean.length;

  let compactedCodeBlocks = 0;
  let strippedImages = 0;

  // Compact long fenced code blocks (>6 lines or >260 chars) so code syntax doesn't eat 80% of the LLM budget
  let sanitized = clean.replace(/```([^\n`]*)\n([\s\S]*?)```/g, (match, lang, code) => {
    const codeLines = String(code || "").split("\n");
    if (codeLines.length <= 6 && code.length <= 260) return match;
    compactedCodeBlocks++;
    const preview = codeLines
      .map((l) => l.trim())
      .filter((l) => l && !/^(\/\/|#\s|--|\/\*|\*)/.test(l))
      .slice(0, 2)
      .join(" ; ")
      .slice(0, 90);
    return `\n[代码块(${(lang || "code").trim() || "code"}, 共${codeLines.length}行)${preview ? `：${preview}` : ""}]\n`;
  });

  // Replace markdown images (keep meaningful alt text >= 4 chars, drop raw paths / base64 URIs)
  sanitized = sanitized.replace(/!\[([^\]]*)\]\([^)]+\)/g, (_, alt) => {
    strippedImages++;
    const a = String(alt || "").trim();
    if (a.length >= 4 && !/^image|img|screenshot|微信图片|截屏|paste/i.test(a)) {
      return `[配图：${a.slice(0, 40)}]`;
    }
    return "";
  });

  // Strip raw HTML <img> tags and base64 blobs
  sanitized = sanitized.replace(/<img[^>]*>/gi, () => {
    strippedImages++;
    return "";
  });
  sanitized = sanitized.replace(/data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+/gi, "[内嵌图片]");
  sanitized = sanitized.replace(/\n{3,}/g, "\n\n").trim();

  // Split into sections by H1-H3 headings
  const lines = sanitized.split("\n");
  const rawSections = [];
  let curHeading = "开头引入";
  let curBuf = [];
  let inCode = false;

  const pushSec = () => {
    const text = curBuf.join("\n").trim();
    if (text) {
      rawSections.push({ heading: curHeading, text });
    }
    curBuf = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (/^\s*```/.test(ln)) inCode = !inCode;
    if (!inCode && /^#{1,3}\s+/.test(ln.trim())) {
      const h = ln.trim().replace(/^#{1,3}\s+/, "").replace(/[*`]/g, "").trim();
      // Skip duplicate H1 identical to docTitle at very top
      if (rawSections.length === 0 && !curBuf.join("").trim() && h === String(docTitle || "").trim()) {
        continue;
      }
      pushSec();
      curHeading = h || `章节 ${rawSections.length + 1}`;
      continue;
    }
    curBuf.push(ln);
  }
  pushSec();

  // Fallback for headingless long complex essays (>1400 chars with <=1 section): chunk evenly by paragraphs!
  let finalRawSections = rawSections;
  if (rawSections.length <= 1 && sanitized.length > 1400) {
    const paras = sanitized.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    const targetChunkChars = Math.max(850, Math.ceil(sanitized.length / Math.min(8, Math.max(3, Math.ceil(sanitized.length / 1100)))));
    finalRawSections = [];
    let chunk = [];
    let chunkLen = 0;
    for (const p of paras) {
      if (chunkLen >= targetChunkChars && chunk.length) {
        finalRawSections.push({ heading: `段落组 ${finalRawSections.length + 1}`, text: chunk.join("\n\n") });
        chunk = [];
        chunkLen = 0;
      }
      chunk.push(p);
      chunkLen += p.length;
    }
    if (chunk.length) {
      finalRawSections.push({ heading: `段落组 ${finalRawSections.length + 1}`, text: chunk.join("\n\n") });
    }
  }

  // Merge overly tiny trailing stub sections or cap extreme section counts (>16) cleanly
  if (finalRawSections.length > 16) {
    const merged = [];
    const step = Math.ceil(finalRawSections.length / 12);
    for (let i = 0; i < finalRawSections.length; i += step) {
      const group = finalRawSections.slice(i, i + step);
      merged.push({
        heading: group.map((g) => g.heading).join(" / ").slice(0, 42),
        text: group.map((g) => `### ${g.heading}\n${g.text}`).join("\n\n"),
      });
    }
    finalRawSections = merged;
  }

  let tableCount = 0;
  const sections = finalRawSections.map((s, idx) => {
    const tables = extractTablesFromMarkdown(s.text);
    tableCount += tables.length;
    return {
      id: `S${idx + 1}`,
      heading: s.heading,
      rawText: s.text,
      charCount: s.text.length,
      tables,
      hasCode: /```|\[代码块\(/.test(s.text),
    };
  });

  const cleanedChars = sections.reduce((sum, s) => sum + s.charCount, 0);
  const outlineSummary = sections
    .map((s) => `- [${s.id}] ${s.heading}（约${s.charCount}字${s.tables.length ? ` · 含${s.tables.length}个表格` : ""}${s.hasCode ? " · 含代码" : ""}）`)
    .join("\n");

  // Build full-span proportional digest: EVERY section S1..Sn gets representation (ZERO tail amputation!)
  let digestParts = [];
  if (cleanedChars <= maxDigestChars) {
    digestParts = sections.map((s) => `=== [${s.id}] ${s.heading} ===\n${s.rawText}`);
  } else {
    const totalWeight = sections.reduce((sum, s, i) => {
      const bonus = i === 0 || i === sections.length - 1 ? 1.25 : s.tables.length ? 1.2 : 1.0;
      return sum + Math.max(250, s.charCount) * bonus;
    }, 0) || 1;
    digestParts = sections.map((s, i) => {
      const bonus = i === 0 || i === sections.length - 1 ? 1.25 : s.tables.length ? 1.2 : 1.0;
      const budget = Math.max(420, Math.floor((Math.max(250, s.charCount) * bonus / totalWeight) * maxDigestChars));
      const body = compressSectionToBudget(s.rawText, budget);
      return `=== [${s.id}] ${s.heading} ===\n${body}`;
    });
  }

  const isComplex = rawChars >= 2200 || sections.length >= 4 || tableCount >= 1 || compactedCodeBlocks >= 1;

  return {
    rawChars,
    cleanedChars,
    isComplex,
    sectionCount: sections.length,
    tableCount,
    compactedCodeBlocks,
    strippedImages,
    sections,
    outlineSummary,
    digestText: digestParts.join("\n\n"),
  };
}

function collectSectionEvidence(prepared, sourceRefs = [], budgetPerSlide = 2400) {
  const refs = Array.isArray(sourceRefs)
    ? sourceRefs
    : String(sourceRefs || "").match(/S\d+/gi) || [];
  const normRefs = [...new Set(refs.map((r) => String(r).toUpperCase().trim()))];
  const matched = normRefs
    .map((id) => (prepared?.sections || []).find((s) => s.id === id))
    .filter(Boolean);
  if (!matched.length) return "";
  const perBudget = Math.max(500, Math.floor(budgetPerSlide / matched.length));
  return matched
    .map((s) => `[${s.id} ${s.heading}]\n${compressSectionToBudget(s.rawText, perBudget)}`)
    .join("\n\n");
}

function cleanCardText(s = "") {
  return String(s || "")
    .replace(/^#{1,6}\s+/, "")
    .replace(/^>\s*/, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

export const AI_PROVIDER_PRESETS = [
  {
    key: "deepseek",
    label: "DeepSeek",
    apiUrl: "https://api.deepseek.com/v1",
    modelPlaceholder: "deepseek-chat",
  },
  {
    key: "minimax",
    label: "MiniMax",
    apiUrl: "https://api.minimaxi.com/v1",
    modelPlaceholder: "MiniMax-M4",
  },
  {
    key: "zhipu",
    label: "智谱 GLM",
    apiUrl: "https://open.bigmodel.cn/api/paas/v4",
    modelPlaceholder: "glm-4.5",
  },
  {
    key: "moonshot",
    label: "Kimi / Moonshot",
    apiUrl: "https://api.moonshot.cn/v1",
    modelPlaceholder: "kimi-k2-0711-preview",
  },
  {
    key: "openai",
    label: "OpenAI / 兼容中转",
    apiUrl: "https://api.openai.com/v1",
    modelPlaceholder: "gpt-4o-mini",
  },
  {
    key: "ollama",
    label: "本地 Ollama",
    apiUrl: "http://127.0.0.1:11434/v1",
    modelPlaceholder: "qwen2.5:7b",
  },
];

export function detectApiKeyProviderHint(apiKey = "", apiUrl = "", currentProvider = "") {
  const key = String(apiKey || "").trim();
  const url = String(apiUrl || "").trim();
  if (!key) return null;
  const rules = [
    {
      prefix: "sk-cp-",
      provider: "minimax",
      label: "MiniMax",
      apiUrl: "https://api.minimaxi.com/v1",
      hostRe: /minimaxi?\.com/i,
      reason: "检测到 MiniMax Coding Plan 专用 Key（sk-cp-...）",
    },
    {
      prefix: "sk-kimi-",
      provider: "moonshot",
      label: "Kimi Code",
      apiUrl: "https://api.kimi.com/coding/v1",
      hostRe: /kimi\.com/i,
      reason: "检测到 Kimi Code 专用 Key（sk-kimi-...）",
    },
    {
      prefix: "sk-ant-",
      provider: "openai",
      label: "Anthropic / Claude",
      apiUrl: "https://api.anthropic.com/v1",
      hostRe: /anthropic\.com/i,
      reason: "检测到 Anthropic 专用 Key（sk-ant-...）",
    },
  ];
  for (const r of rules) {
    if (key.startsWith(r.prefix)) {
      if (!url || !r.hostRe.test(url)) {
        return {
          mismatch: true,
          provider: r.provider,
          label: r.label,
          apiUrl: r.apiUrl,
          currentProvider: currentProvider || "",
          reason: r.reason,
        };
      }
      return null;
    }
  }
  return null;
}

function stripThinkAndFences(raw) {
  let s = String(raw || "").trim();
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  return s;
}

function safeParseJson(raw) {
  const cleaned = stripThinkAndFences(raw);
  const tryParse = (str) => {
    try {
      return JSON.parse(str);
    } catch {
      try {
        // Tolerate trailing commas before } or ] occasionally emitted by LLMs
        return JSON.parse(str.replace(/,\s*([}\]])/g, "$1"));
      } catch {
        return null;
      }
    }
  };
  const direct = tryParse(cleaned);
  if (direct !== null) return direct;
  const startObj = cleaned.indexOf("{");
  const startArr = cleaned.indexOf("[");
  let start = -1;
  let end = -1;
  if (startArr >= 0 && (startObj < 0 || startArr < startObj)) {
    start = startArr;
    end = cleaned.lastIndexOf("]");
  } else if (startObj >= 0) {
    start = startObj;
    end = cleaned.lastIndexOf("}");
  }
  if (start >= 0 && end > start) {
    return tryParse(cleaned.slice(start, end + 1));
  }
  return null;
}

/* ===== Smart Chinese Local NLP Helpers (Fallback & Instant Offline Parsing) ===== */
function parseChineseAmount(text) {
  const wanMatch = text.match(/(\d+(?:\.\d+)?)\s*万/);
  if (wanMatch) return Math.round(Number(wanMatch[1]) * 10000 * 100) / 100;
  const numMatch = text.match(/(?:¥|￥|人民币|金额[:：]?\s*)?(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:元|块|rmb|RMB)?/);
  if (numMatch) {
    const val = Number(numMatch[1].replace(/,/g, ""));
    if (!Number.isNaN(val) && val > 0) return val;
  }
  return 0;
}

function parseChineseDate(text, defaultDate = todayISO()) {
  const today = todayISO();
  const iso = text.match(/(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${String(iso[2]).padStart(2, "0")}-${String(iso[3]).padStart(2, "0")}`;
  }
  const md = text.match(/(\d{1,2})月(\d{1,2})[日号]?/);
  if (md) {
    const now = new Date();
    let y = now.getFullYear();
    const cand = `${y}-${String(md[1]).padStart(2, "0")}-${String(md[2]).padStart(2, "0")}`;
    // If parsed date is >180 days in the past (e.g., Dec writing "1月10日"), roll over to next year
    if (cand < addDaysISO(today, -180)) {
      return `${y + 1}-${String(md[1]).padStart(2, "0")}-${String(md[2]).padStart(2, "0")}`;
    }
    return cand;
  }
  if (/大后天/.test(text)) return addDaysISO(today, 3);
  if (/前天/.test(text)) return addDaysISO(today, -2);
  if (/昨天|昨日/.test(text)) return addDaysISO(today, -1);
  if (/后天/.test(text)) return addDaysISO(today, 2);
  if (/明天|明日/.test(text)) return addDaysISO(today, 1);
  if (/月底|本月底/.test(text)) {
    const now = new Date();
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`;
  }

  const wdMap = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 };
  const nextWdM = text.match(/下(?:周|星期)([一二三四五六日天])/);
  if (nextWdM) {
    const target = wdMap[nextWdM[1]];
    const now = new Date();
    const cur = now.getDay() === 0 ? 7 : now.getDay();
    const delta = (7 - cur) + target;
    return addDaysISO(today, delta);
  }
  const wdM = text.match(/(?:本周|这周|周|星期)([一二三四五六日天])/);
  if (wdM) {
    const target = wdMap[wdM[1]];
    const now = new Date();
    const cur = now.getDay() === 0 ? 7 : now.getDay();
    let delta = target - cur;
    if (delta < 0) delta += 7;
    return addDaysISO(today, delta);
  }
  if (/下周/.test(text)) return addDaysISO(today, 7);
  if (/今天|今日/.test(text)) return today;
  return defaultDate;
}

function buildCalendarReferenceForLLM() {
  const today = todayISO();
  const names = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const now = new Date(`${today}T00:00:00`);
  const refs = [];
  for (let i = 0; i <= 10; i++) {
    const iso = addDaysISO(today, i);
    const d = new Date(`${iso}T00:00:00`);
    const tag = i === 0 ? "今天" : i === 1 ? "明天" : i === 2 ? "后天" : "";
    refs.push(`${iso}(${names[d.getDay()]}${tag ? `/${tag}` : ""})`);
  }
  return `今天是 ${today}（${names[now.getDay()]}）。近期日历对照：${refs.join("、")}`;
}

function detectAccount(text) {
  for (const acc of ACCOUNTS) {
    if (text.includes(acc)) return acc;
  }
  if (/刷卡|储蓄卡|信用卡|招行|工行|建行|农行|中行/.test(text)) return "银行卡";
  return "微信";
}

function detectAccountingCategory(text, type) {
  if (type === "income") {
    if (/工资|薪资|津贴|绩效|补贴/.test(text)) return "工资津贴";
    if (/课时|上课|授课|讲座|培训/.test(text)) return "课时与授课";
    if (/审稿|稿费|劳务|科研|评审/.test(text)) return "科研劳务/稿费";
    if (/咨询|项目|尾款|顾问/.test(text)) return "项目咨询";
    if (/理财|分红|利息|基金/.test(text)) return "理财收益";
    return "其他收入";
  }
  if (/饭|餐|吃|咖啡|拿铁|奶茶|外卖|早餐|午餐|晚餐|夜宵|水果|超市|面包|烧烤|火锅/.test(text)) return "餐饮美食";
  if (/ai|gpt|claude|会员|订阅|软件|服务器|域名|数据|wind|csmar|云盘|打印|复印|论文/i.test(text)) return "科研与软件";
  if (/书|教材|课程|专栏|网课|培训|学习|文具/.test(text)) return "书籍与学习";
  if (/车|打车|滴滴|高铁|火车|机票|地铁|公交|加油|停车|出行/.test(text)) return "交通出行";
  if (/水电|物业|房租|话费|宽带|燃气|网费/.test(text)) return "居家水电";
  if (/红包|礼金|送礼|请客|聚餐/.test(text)) return "人情往来";
  if (/电影|旅游|游戏|健身|运动|门票/.test(text)) return "休闲娱乐";
  if (/买|淘宝|京东|拼多多|日用|衣服|鞋|护肤/.test(text)) return "日用购物";
  return "其他支出";
}

export function localParseAccountingBatch(rawText) {
  const chunks = String(rawText || "")
    .split(/[\n；;，,]+/)
    .map((s) => s.trim())
    .filter((s) => /\d/.test(s));

  const items = [];
  for (const line of chunks) {
    const type = /^(收|入账|收入)|收到|进账|工资|课酬|稿费|审稿费|补贴|奖金|退税/.test(line) ? "income" : "expense";
    const amount = parseChineseAmount(line);
    if (!amount) continue;
    const account = detectAccount(line);
    const date = parseChineseDate(line, todayISO());
    const category = detectAccountingCategory(line, type);
    const reimb = type === "income" ? { reimburseStatus: "none", invoiceReady: false } : detectReimburseInfo(line, account);
    const note = line
      .replace(/^(支出|收入|支|收|记账|记一笔)\s*/i, "")
      .replace(/(?:¥|￥)?\d+(?:,\d{3})*(?:\.\d{1,2})?\s*(?:万元|万|元|块)?/g, "")
      .replace(/(微信|支付宝|银行卡|公务卡|现金)/g, "")
      .replace(/(今天|昨天|前天|明天|20\d{2}[-/.年]\d{1,2}[-/.月]\d{1,2}[日号]?|\d{1,2}月\d{1,2}[日号]?)/g, "")
      .replace(/(可报销|待报销|已报销|报销中|可报账|待报账|已报账|有发票|已开票|电子发票|待开票)/g, "")
      .replace(/\s+/g, " ")
      .trim() || category;

    items.push({
      type,
      amount,
      category,
      account,
      date,
      note,
      reimburseStatus: reimb.reimburseStatus,
      invoiceReady: reimb.invoiceReady,
    });
  }
  return items;
}

export function localParseLiterature(rawText) {
  const text = String(rawText || "").trim();
  const out = {
    title: "",
    authors: "",
    journal: "",
    year: "",
    status: "to_read",
    method: "",
    rating: 4,
    tags: "",
    takeaway: "",
  };

  // BibTeX detection
  if (/@\w+\s*\{/.test(text)) {
    const pick = (field) => {
      const m = text.match(new RegExp(`${field}\\s*=\\s*[{\"]([^}\"]+)[}\"]`, "i"));
      return m ? m[1].replace(/[{}]/g, "").trim() : "";
    };
    out.title = pick("title");
    out.authors = pick("author");
    out.journal = pick("journal") || pick("booktitle");
    out.year = pick("year");
  } else {
    const yearM = text.match(/\b(199\d|20[0-3]\d)\b/);
    if (yearM) out.year = yearM[1];

    // GB/T 7714 pattern: Author. Title[J]. Journal, Year...
    const gb = text.match(/^([^.\n]+)\.\s*([^[\n]+)\[[A-Z]+\]\.\s*([^,，\n]+)/);
    if (gb) {
      out.authors = gb[1].trim();
      out.title = gb[2].trim();
      out.journal = gb[3].trim();
    } else {
      // Quoted / book-mark title《...》
      const bookM = text.match(/《([^》]+)》/);
      if (bookM) out.title = bookM[1].trim();
      else {
        const firstLine = text.split(/\r?\n/)[0].replace(/^#+\s*/, "").replace(/^读\s+/, "").trim();
        out.title = firstLine.slice(0, 80);
      }

      const journals = ["经济研究", "管理世界", "经济学(季刊)", "经济学季刊", "金融研究", "中国工业经济", "世界经济", "数量经济技术经济研究", "中国社会科学", "会计研究", "统计研究", "AER", "QJE", "JPE", "Econometrica", "JFE", "JF", "RFS", "REStat", "Journal of Financial Economics", "Management Science", "MIS Quarterly"];
      for (const j of journals) {
        if (text.toLowerCase().includes(j.toLowerCase())) {
          out.journal = j;
          break;
        }
      }
    }
  }

  // Extract common empirical / CS methods
  const methodList = ["Staggered DID", "双重差分", "DID", "工具变量", "IV", "RDD", "断点回归", "合成控制", "PSM", "ARMA-GARCH", "GARCH", "空间面板", "面板固定效应", "中介效应", "调节效应", "结构方程", "随机实验", "RCT", "机器学习", "LLM", "大语言模型"];
  const foundMethods = methodList.filter((m) => text.toLowerCase().includes(m.toLowerCase()));
  if (foundMethods.length) out.method = [...new Set(foundMethods)].slice(0, 3).join(" + ");

  // Extract takeaway sentence if explicitly mentioned
  const takeawayM = text.match(/(?:结论|发现|核心观点|主要发现|takeaway)[:：是]?\s*([^\n。！？]+[。！？]?)/i);
  if (takeawayM) out.takeaway = takeawayM[1].trim();
  else if (text.length > 60) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 18 && !l.startsWith("@"));
    if (lines.length > 1) out.takeaway = lines[lines.length - 1].slice(0, 120);
  }

  if (/已引用|引用/.test(text)) out.status = "cited";
  else if (/读完|已读/.test(text)) out.status = "done";
  else if (/精读|在读/.test(text)) out.status = "reading";

  return out;
}

export function localParseGrantExpense(rawText, grants = []) {
  const text = String(rawText || "").trim();
  const amount = parseChineseAmount(text);
  const date = parseChineseDate(text, todayISO());

  // Match grant by name/source/code keyword
  let matchedGrant = grants[0] || null;
  for (const g of grants) {
    const keys = [g.name, g.source, g.code].filter(Boolean);
    if (keys.some((k) => k.length >= 2 && (text.includes(k) || text.includes(k.slice(0, 4))))) {
      matchedGrant = g;
      break;
    }
  }

  let categoryId = matchedGrant?.categories?.[0]?.id || "";
  if (matchedGrant?.categories?.length) {
    const rules = [
      [/差旅|高铁|火车|机票|住宿|酒店|打车|滴滴|调研/, /差旅|调研/],
      [/数据|csmar|wind|书|图书|资料|文献|问卷/i, /资料|数据/],
      [/版面|审稿|出版|印刷|翻译|润色/, /出版|版面/],
      [/劳务|助研|咨询|专家|评审/, /劳务|咨询/],
      [/设备|电脑|软件|算力|gpu|服务器/i, /设备|软件/],
      [/会议|会务|注册费/, /会议|其他/],
    ];
    for (const [textRe, catRe] of rules) {
      if (textRe.test(text)) {
        const hit = matchedGrant.categories.find((c) => catRe.test(c.name));
        if (hit) { categoryId = hit.id; break; }
      }
    }
  }

  const status = /已报销|已到账/.test(text) ? "reimbursed" : /审核中|已提交/.test(text) ? "reviewing" : "pending";
  const cleanTitle = text
    .replace(/^(报销|经费|支出)\s*/i, "")
    .replace(/(?:¥|￥)?\d+(?:,\d{3})*(?:\.\d{1,2})?\s*(?:万元|万|元|块)?/g, "")
    .replace(/(今天|昨天|前天|20\d{2}[-/.年]\d{1,2}[-/.月]\d{1,2}[日号]?)/g, "")
    .replace(/(待报销|已报销|报销中|审核中)/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48) || "经费支出";

  return {
    grantId: matchedGrant?.id || "",
    categoryId,
    title: cleanTitle,
    amount,
    date,
    status,
    note: text.length > 48 ? text.slice(0, 120) : "",
  };
}

export function localParseGrantProject(rawText) {
  const text = String(rawText || "").trim();
  const totalBudget = parseChineseAmount(text) || 50000;
  const codeM = text.match(/\b([A-Z]{1,6}\d{2,4}[-_]?[A-Z0-9]{2,8}|\d{2,4}[A-Z]{2,6}\d{2,6})\b/);
  const sourceList = ["国家社科基金", "国家自然科学基金", "国社科", "国自然", "教育部人文社科", "省哲社", "省社科", "省自然科学基金", "校级教改", "横向课题"];
  const source = sourceList.find((s) => text.includes(s)) || "科研项目";
  const titleM = text.match(/《([^》]+)》/) || text.match(/[“"]([^”"]+)[”"]/);
  const name = titleM ? titleM[1] : text.split(/[，,。\n]/)[0].slice(0, 48);
  const dates = [...text.matchAll(/(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/g)].map(
    (m) => `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`
  );
  return {
    name: name || "新科研课题",
    code: codeM ? codeM[1] : "",
    source,
    totalBudget,
    startDate: dates[0] || todayISO(),
    endDate: dates[1] || addDaysISO(todayISO(), 365),
  };
}

export function localParseReceivable(rawText) {
  const text = String(rawText || "").trim();
  const totalAmount = parseChineseAmount(text) || 10000;
  const today = todayISO();

  const clientM = text.match(/(?:客户|甲方|与|跟|给)([\u4e00-\u9fa5A-Za-z0-9]{2,18}?)(?:签|合作|项目|合同|内训|咨询|开发|，|,|\s)/);
  const client = clientM ? clientM[1] : "";
  const titleM = text.match(/《([^》]+)》/) || text.match(/(?:签了|签约|合同|项目)[:：]?\s*([\u4e00-\u9fa5A-Za-z0-9\s]{3,26}?)(?:，|,|。|总价|金额|合同额|$)/);
  const projectName = titleM ? titleM[1].trim() : text.split(/[，,。\n]/)[0].slice(0, 32);

  // Extract percentage splits like 40% / 30% / 30% or 50% / 50%
  const pctMatches = [...text.matchAll(/(\d{1,3})\s*%/g)].map((m) => Number(m[1])).filter((n) => n > 0 && n <= 100);
  let installments = [];
  if (pctMatches.length >= 2 && pctMatches.reduce((a, b) => a + b, 0) <= 105) {
    const names = pctMatches.length === 2 ? ["首付款", "尾款"] : ["首付款", "中期款", "结题尾款", "质保金"];
    installments = pctMatches.map((pct, i) => ({
      id: uid("inst"),
      label: `${names[i] || `第${i + 1}期`} (${pct}%)`,
      amount: Math.round((totalAmount * pct) / 100),
      dueDate: addDaysISO(today, i * 30),
      paidDate: "",
      status: "pending",
    }));
  } else if (pctMatches.length === 1 && pctMatches[0] < 100) {
    const p1 = pctMatches[0];
    const p2 = 100 - p1;
    installments = [
      { id: uid("inst"), label: `首付款 (${p1}%)`, amount: Math.round((totalAmount * p1) / 100), dueDate: today, paidDate: "", status: "pending" },
      { id: uid("inst"), label: `尾款 (${p2}%)`, amount: totalAmount - Math.round((totalAmount * p1) / 100), dueDate: addDaysISO(today, 30), paidDate: "", status: "pending" },
    ];
  } else {
    installments = [
      { id: uid("inst"), label: "首付款 (50%)", amount: Math.round(totalAmount * 0.5), dueDate: today, paidDate: "", status: "pending" },
      { id: uid("inst"), label: "尾款 (50%)", amount: totalAmount - Math.round(totalAmount * 0.5), dueDate: addDaysISO(today, 30), paidDate: "", status: "pending" },
    ];
  }

  return {
    projectName: projectName || "新回款项目",
    client,
    totalAmount,
    signedDate: parseChineseDate(text, today),
    note: text.slice(0, 120),
    installments,
  };
}

export function localParseTask(rawText, categories = [], projects = []) {
  const text = String(rawText || "").trim();
  const priority = /高优|高优先级|紧急|马上|立刻|务必|加急|重要|!!!/.test(text)
    ? "high"
    : /低优|不急|有空|顺手/.test(text)
    ? "low"
    : "medium";
  const hasDateHint = /今天|今日|明天|明日|后天|大后天|月底|下周|本周|这周|周[一二三四五六日天]|星期[一二三四五六日天]|\d{1,2}月\d{1,2}|20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}/.test(text);
  const dueDate = hasDateHint ? parseChineseDate(text, "") : "";
  const scheduledDate = dueDate ? (/今天|明天/.test(text) ? dueDate : todayISO()) : "";

  let categoryId = "";
  for (const c of categories) {
    if (text.includes(c.name) || (c.name.length >= 2 && text.includes(c.name.slice(0, 2)))) {
      categoryId = c.id;
      break;
    }
  }
  if (!categoryId) {
    if (/论文|文献|回归|数据|模型|实证|咨政|课题|申报|开题/.test(text)) categoryId = categories.find((c) => /科研|论文|课题/.test(c.name))?.id || "";
    else if (/课|作业|试卷|学生|教案|成绩|点名|Python/i.test(text)) categoryId = categories.find((c) => /教学|课程/.test(c.name))?.id || "";
    else if (/报销|发票|回款|尾款|合同|开票|经费/.test(text)) categoryId = categories.find((c) => /财务|报销|经费/.test(c.name))?.id || "";
  }

  let projectId = "";
  for (const p of projects || []) {
    if (p.status === "archived" || !p.name) continue;
    if (text.includes(p.name) || (p.name.length >= 3 && text.includes(p.name.slice(0, 3)))) {
      projectId = p.id;
      break;
    }
  }

  const cleaned = text
    .replace(/^[-*+•]\s*(?:\[[ xX]\]\s*)?/, "")
    .replace(/^(?:[\(（]?\d{1,2}[\)）.、:：\s]+|[①②③④⑤⑥⑦⑧⑨⑩]\s*)/, "")
    .replace(/^(?:待办|任务|todo|帮我记一下|帮我加|还要|另外|顺便|还有|以及)[:：\s]*/i, "")
    .replace(/(高优先级|高优先|高优|低优先级|低优先|低优|紧急)/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const title = (cleaned || text).slice(0, 44);
  const notes = cleaned.length > 44 ? cleaned.slice(0, 180) : "";

  return { title, priority, dueDate, scheduledDate, categoryId, projectId, status: "open", notes };
}

export function localParseTaskBatch(rawText, categories = [], projects = []) {
  const raw = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!raw) return [];

  // 1. Split by lines, numbered markers ("1. ", "2、", "①"), semicolons, or strong Chinese clause separators
  let normalized = raw
    .replace(/(?<=[^\n])\s+(?=(?:\d{1,2}[.、\)）]|[①②③④⑤⑥⑦⑧⑨⑩]|-\s*\[\s*\]))/g, "\n")
    .replace(/[；;]+/g, "\n")
    .replace(/(?:，|,)\s*(?=(?:另外|还有|顺便|再就是|此外|同时还要|以及))/g, "\n");

  let chunks = normalized
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && !/^(?:待办清单|今日待办|任务列表|需要做的事)[:：]?$/.test(s));

  // 2. If still 1 long sentence with commas separating multiple dated/actionable tasks, split smartly!
  if (chunks.length === 1 && chunks[0].length >= 18 && /[，,]/.test(chunks[0])) {
    const sub = chunks[0].split(/[，,]+/).map((s) => s.trim()).filter((s) => s.length >= 3);
    const hasTaskSignal = (s) =>
      /今天|明天|后天|下周|本周|这周|周[一二三四五六日天]|星期[一二三四五六日天]|\d{1,2}月\d{1,2}|完成|提交|整理|修改|报销|开票|核对|准备|写|发|联系|跟进|确认|审核|打印|回复|预约/.test(s);
    if (sub.length >= 2 && sub.filter(hasTaskSignal).length >= 2) {
      chunks = sub;
    }
  }

  const seen = new Set();
  const out = [];
  for (const chunk of chunks.slice(0, 20)) {
    const item = localParseTask(chunk, categories, projects);
    if (!item.title || seen.has(item.title)) continue;
    seen.add(item.title);
    out.push(item);
  }
  return out;
}

export class AIEngine {
  constructor(bridge, store) {
    this.bridge = bridge;
    this.store = store;
  }

  getConfig() {
    return this.store.state.settings.ai || { enabled: true, apiUrl: "", apiKey: "", model: "" };
  }

  isConfigured() {
    const cfg = this.getConfig();
    return Boolean(cfg.enabled !== false && cfg.apiUrl && cfg.model && (cfg.apiKey || /127\.0\.0\.1|localhost/.test(cfg.apiUrl)));
  }

  async callLLM(systemPrompt, userPrompt, opts = {}) {
    const cfg = this.getConfig();
    if (!this.isConfigured()) {
      this._lastError = "未配置 API 地址、Key 或模型名称";
      return null;
    }

    this._lastError = "";
    const timeoutMs = Number(opts.timeoutMs) || 35000;
    const base = cfg.apiUrl.replace(/\/+$/, "");
    const url = /\/chat\/completions$/i.test(base) ? base : `${base}/chat/completions`;
    const bodyObj = {
      model: cfg.model,
      temperature: opts.temperature ?? 0.15,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    };
    if (opts.maxTokens) bodyObj.max_tokens = opts.maxTokens;

    const extractApiErr = (rawBody) => {
      try {
        const j = typeof rawBody === "string" ? JSON.parse(rawBody) : rawBody;
        const msg = j?.error?.message || j?.base_resp?.status_msg || j?.message || j?.msg || "";
        return String(msg || "").trim().slice(0, 120);
      } catch {
        return String(rawBody || "").replace(/<[^>]+>/g, " ").trim().slice(0, 100);
      }
    };

    const withTimeout = (promise, ms) => {
      let timer;
      return Promise.race([
        promise.finally(() => clearTimeout(timer)),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`请求超时（>${Math.round(ms / 1000)}s）`)), ms);
        }),
      ]);
    };

    try {
      let parsed = null;
      if (this.bridge.isSiYuan) {
        const headers = [
          { "Content-Type": "application/json" },
          { Accept: "application/json" },
        ];
        if (cfg.apiKey) headers.push({ Authorization: `Bearer ${cfg.apiKey}` });
        // NOTE: Do NOT pass payloadEncoding:"text" to SiYuan /api/network/forwardProxy!
        // SiYuan kernel/api/network.go has `case "text":` without fallthrough, which silently drops POST bodies.
        // Omitting payloadEncoding falls into default -> request.SetBody(...) and sends JSON intact.
        const proxyRes = await withTimeout(
          this.bridge.post("/api/network/forwardProxy", {
            url,
            method: "POST",
            timeout: timeoutMs,
            contentType: "application/json",
            headers,
            redirect: true,
            payload: JSON.stringify(bodyObj),
            responseEncoding: "text",
          }),
          timeoutMs + 3000
        );
        const status = proxyRes?.data?.status;
        const bodyStr = typeof proxyRes?.data?.body === "string"
          ? proxyRes.data.body
          : JSON.stringify(proxyRes?.data?.body || "");
        if (proxyRes?.code === 0 && status >= 200 && status < 300) {
          parsed = JSON.parse(bodyStr);
        } else {
          const detail = extractApiErr(bodyStr || proxyRes?.msg);
          throw new Error(`HTTP ${status || proxyRes?.code || "网络错误"}${detail ? `：${detail}` : ""}`);
        }
      } else {
        // Direct fetch in browser preview with AbortController timeout
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const headers = { "Content-Type": "application/json" };
        if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
        const res = await withTimeout(
          fetch(url, { method: "POST", headers, body: JSON.stringify(bodyObj), signal: ctrl?.signal }),
          timeoutMs
        ).catch((err) => {
          try { ctrl?.abort(); } catch {}
          throw err;
        });
        const text = await res.text();
        if (!res.ok) {
          const detail = extractApiErr(text);
          throw new Error(`HTTP ${res.status}${detail ? `：${detail}` : ""}`);
        }
        parsed = JSON.parse(text);
      }

      if (parsed?.base_resp?.status_code && parsed.base_resp.status_code !== 0) {
        throw new Error(`接口错误 ${parsed.base_resp.status_code}：${parsed.base_resp.status_msg || "请检查模型权限或额度"}`);
      }
      const msg = parsed?.choices?.[0]?.message;
      const content = typeof msg?.content === "string" ? msg.content : "";
      if (content.trim()) return content;
      if (opts.allowReasoningFallback && typeof msg?.reasoning_content === "string" && msg.reasoning_content.trim()) {
        return msg.reasoning_content;
      }
      return content;
    } catch (err) {
      this._lastError = err?.message || String(err || "未知网络错误");
      console.warn("[carrot-home AI] LLM call failed, falling back to local NLP:", err);
      return null;
    }
  }

  async fetchAvailableModels(overrideCfg = null) {
    const cfg = { ...this.getConfig(), ...(overrideCfg || {}) };
    const rawBase = String(cfg.apiUrl || "").trim().replace(/\/+$/, "");
    const base = rawBase.replace(/\/(?:chat\/completions|completions|models)$/i, "");
    const apiKey = String(cfg.apiKey || "").trim();
    const isOllama = cfg.provider === "ollama" || /(?:127\.0\.0\.1|localhost):11434/i.test(base);
    const isAnthropic = /anthropic\.com/i.test(base);

    if (!base) {
      return { ok: false, source: "idle", endpoint: "", models: [], message: "请先填写 API Base URL" };
    }
    if (!apiKey && !isOllama) {
      return {
        ok: false,
        source: "idle",
        endpoint: `${base}/models`,
        models: [],
        message: "请先填写 API Key，再点击「↻ 拉取模型」从接口实时获取可用模型",
      };
    }

    const extractErrorDetail = (bodyText) => {
      try {
        const j = typeof bodyText === "string" ? JSON.parse(bodyText) : bodyText;
        const msg = j?.error?.message || j?.base_resp?.status_msg || j?.message || j?.msg || "";
        return String(msg || "").trim().slice(0, 100);
      } catch {
        return String(bodyText || "").replace(/<[^>]+>/g, " ").trim().slice(0, 80);
      }
    };

    const withTimeout = (promise, ms) => {
      let timer;
      return Promise.race([
        promise.finally(() => clearTimeout(timer)),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`请求超时（>${Math.round(ms / 1000)}s）`)), ms);
        }),
      ]);
    };

    const requestJson = async (url) => {
      if (this.bridge.isSiYuan) {
        const headers = [{ Accept: "application/json" }];
        if (apiKey) {
          if (isAnthropic) {
            headers.push({ "x-api-key": apiKey });
            headers.push({ "anthropic-version": "2023-06-01" });
          } else {
            headers.push({ Authorization: `Bearer ${apiKey}` });
          }
        }
        const proxyRes = await withTimeout(
          this.bridge.post("/api/network/forwardProxy", {
            url,
            method: "GET",
            timeout: 15000,
            contentType: "application/json",
            headers,
            redirect: true,
            responseEncoding: "text",
          }),
          18000
        );
        const status = proxyRes?.data?.status;
        const rawBody = proxyRes?.data?.body;
        if (proxyRes?.code === 0 && status >= 200 && status < 300) {
          if (rawBody && typeof rawBody === "object") return rawBody;
          const str = String(rawBody || "").trim();
          if (!str) throw new Error("接口返回空内容");
          return JSON.parse(str);
        }
        const detail = extractErrorDetail(rawBody || proxyRes?.msg);
        const err = new Error(`HTTP ${status || proxyRes?.code || "网络错误"}${detail ? `：${detail}` : ""}`);
        err.status = status || 0;
        throw err;
      }
      const headers = { Accept: "application/json" };
      if (apiKey) {
        if (isAnthropic) {
          headers["x-api-key"] = apiKey;
          headers["anthropic-version"] = "2023-06-01";
        } else {
          headers.Authorization = `Bearer ${apiKey}`;
        }
      }
      const res = await withTimeout(fetch(url, { method: "GET", headers }), 18000);
      const text = await res.text();
      if (!res.ok) {
        const detail = extractErrorDetail(text);
        const err = new Error(`HTTP ${res.status}${detail ? `：${detail}` : ""}`);
        err.status = res.status;
        throw err;
      }
      return JSON.parse(text);
    };

    const extractIds = (json) => {
      const list = Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json?.models)
        ? json.models
        : Array.isArray(json?.data?.data)
        ? json.data.data
        : Array.isArray(json?.result)
        ? json.result
        : Array.isArray(json)
        ? json
        : [];
      const allIds = [...new Set(
        list
          .map((m) => (typeof m === "string" ? m : m?.id || m?.name || m?.model || ""))
          .map((s) => String(s || "").trim())
          .filter(Boolean)
      )];
      const chatIds = allIds.filter((id) => !/(?:^|[-_/])(embedding|whisper|tts|dall-e|moderation|rerank|bge|text-embedding)(?:$|[-_/.])/i.test(id));
      return chatIds.length ? chatIds : allIds;
    };

    // Build candidate endpoints in priority order (never fabricate fake models!)
    const candidates = [];
    if (isOllama) {
      const ollamaRoot = base.replace(/\/v1$/i, "");
      candidates.push(`${ollamaRoot}/api/tags`, `${base}/models`);
    } else {
      candidates.push(rawBase.endsWith("/models") ? rawBase : `${base}/models`);
      if (!/\/v\d+(?:beta)?(?:\/openai)?$/i.test(base) && !rawBase.endsWith("/models")) {
        candidates.push(`${base}/v1/models`);
      }
    }

    let lastErr = null;
    let lastUrl = candidates[0] || "";
    for (const url of [...new Set(candidates)]) {
      lastUrl = url;
      try {
        const json = await requestJson(url);
        const ids = extractIds(json);
        if (ids.length) {
          this._modelsCache = { key: `${base}|${apiKey.slice(-6)}`, endpoint: url, models: ids };
          return {
            ok: true,
            source: "remote",
            endpoint: url,
            models: ids,
            message: `已从接口实时拉取 ${ids.length} 个可用模型 ✓`,
          };
        }
        return {
          ok: false,
          source: "empty",
          endpoint: url,
          models: [],
          message: `接口已响应但未返回模型列表（GET ${url}），请在上方手动输入模型名`,
        };
      } catch (err) {
        lastErr = err;
        if (err?.status === 401 || err?.status === 403) break;
      }
    }

    const keyHint = (lastErr?.status === 401 || lastErr?.status === 403)
      ? detectApiKeyProviderHint(apiKey, base, cfg.provider)
      : null;

    return {
      ok: false,
      source: "error",
      endpoint: lastUrl,
      models: [],
      keyHint,
      message: keyHint
        ? `鉴权不匹配（HTTP ${lastErr.status}）：${keyHint.reason}，但当前请求的是 ${base}。请点下方按钮一键切到 ${keyHint.label}，或换用当前服务商对应的 API Key`
        : `拉取模型失败（${lastErr?.message || "未知错误"}），请核对 API Key / Base URL，或直接在上方手动填写模型名`,
    };
  }

  async testConnection() {
    if (!this.isConfigured()) {
      return { ok: false, message: "请先填写 API 地址、Key 与模型名称" };
    }
    const cfg = this.getConfig();
    const t0 = Date.now();
    const reply = await this.callLLM(
      "Reply with OK only.",
      "ping",
      { timeoutMs: 20000, maxTokens: 128, allowReasoningFallback: true }
    );
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    if (reply && reply.trim()) {
      return { ok: true, message: `AI 接口连接成功 ✓（${cfg.model} · ${sec}s）` };
    }
    if (reply === "") {
      return { ok: true, message: `AI 接口已连通 ✓（${cfg.model} · ${sec}s）` };
    }
    return {
      ok: false,
      message: `连接失败：${this._lastError || "请检查 API 地址、Key、模型名或网络"}`,
    };
  }

  /* 1. Accounting Single / Batch Parse */
  async parseAccounting(rawText) {
    const today = todayISO();
    if (this.isConfigured()) {
      const sys = `你是个人记账解析助手。今天是 ${today}。把用户输入的一笔或多笔收支解析为 JSON 数组（只输出纯 JSON，不要任何解释）。
每项字段：type("expense"|"income"), amount(正数), category(支出必须选自:${EXPENSE_CATEGORIES.join("/")}; 收入必须选自:${INCOME_CATEGORIES.join("/")}), account(选自:${ACCOUNTS.join("/")}), date("YYYY-MM-DD"), note(简短中文备注), reimburseStatus("none"|"pending"|"submitted"|"reimbursed"，自费填"none"，提到可报销/待报销/报账/公务卡/走经费填"pending"，已提单/报销中填"submitted"，已报销填"reimbursed"), invoiceReady(boolean，提到有发票/已开票/电子发票为true否则false)。`;
      const raw = await this.callLLM(sys, rawText);
      const parsed = safeParseJson(raw);
      const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : parsed?.amount ? [parsed] : null;
      if (arr && arr.length) {
        const clean = arr
          .filter((x) => Number(x.amount) > 0)
          .map((x) => {
            const type = x.type === "income" ? "income" : "expense";
            const account = ACCOUNTS.includes(x.account) ? x.account : "微信";
            const localHint = type === "expense" ? detectReimburseInfo(`${x.note || ""} ${rawText}`, account) : { reimburseStatus: "none", invoiceReady: false };
            const rStatus = type === "income"
              ? "none"
              : normalizeReimburseStatus(x.reimburseStatus || (account === "公务卡" ? "pending" : localHint.reimburseStatus));
            return {
              type,
              amount: Number(x.amount),
              category: x.category || (type === "income" ? "其他收入" : "其他支出"),
              account,
              date: /^\d{4}-\d{2}-\d{2}$/.test(x.date || "") ? x.date : today,
              note: String(x.note || "").trim(),
              reimburseStatus: rStatus,
              invoiceReady: type === "income" ? false : Boolean(x.invoiceReady ?? localHint.invoiceReady),
            };
          });
        if (clean.length) return { source: "ai", items: clean };
      }
    }
    return { source: "local", items: localParseAccountingBatch(rawText) };
  }

  /* 2. Literature Citation / Doc Content Autofill */
  async parseLiterature(rawText) {
    if (this.isConfigured()) {
      const sys = `你是经管学术文献助手。从用户粘贴的引文、BibTeX、摘要或阅读笔记中提取结构化信息，只输出纯 JSON：
{"title":"论文标题","authors":"作者","journal":"期刊或会议","year":"4位年份","status":"to_read|reading|done|cited","method":"核心研究方法/识别策略","rating":4,"tags":"2-4个逗号分隔标签","takeaway":"40字以内一句话核心结论"}`;
      const raw = await this.callLLM(sys, String(rawText || "").slice(0, 4000));
      const parsed = safeParseJson(raw);
      if (parsed && typeof parsed === "object" && (parsed.title || parsed.journal || parsed.takeaway || parsed.method)) {
        return { source: "ai", data: parsed };
      }
    }
    return { source: "local", data: localParseLiterature(rawText) };
  }

  /* 3. Research Grant Expense Autofill (with auto-matched compliance materials!) */
  async parseGrantExpense(rawText) {
    const grants = this.store.state.grants || [];
    const today = todayISO();
    const attachMaterials = (data) => {
      const g = grants.find((x) => x.id === data.grantId) || grants[0];
      const catName = (g?.categories || []).find((c) => c.id === data.categoryId)?.name || "";
      let mats = createMaterialsForCategory(catName);
      mats = autoTickMaterialsFromText(mats, rawText);
      if (Array.isArray(data.readyMaterials) && data.readyMaterials.length) {
        const joined = data.readyMaterials.join(" ");
        mats = autoTickMaterialsFromText(mats, joined);
      }
      return { ...data, materials: mats };
    };

    if (this.isConfigured() && grants.length) {
      const grantSummary = grants.map((g) => ({
        id: g.id,
        name: g.name,
        source: g.source,
        categories: (g.categories || []).map((c) => ({ id: c.id, name: c.name })),
      }));
      const sys = `你是高校科研项目报销与合规助手。今天是 ${today}。已有课题与科目列表：${JSON.stringify(grantSummary)}。
请解析用户的票据或报销描述，只输出纯 JSON：{"grantId":"匹配的课题id","categoryId":"匹配的科目id","title":"简明支出事由","amount":数字,"date":"YYYY-MM-DD","status":"pending|reviewing|reimbursed","note":"备注","readyMaterials":["文本中已明确具备的单据关键词如发票/高铁票/公务卡/审批单/录用通知"]}`;
      const raw = await this.callLLM(sys, rawText);
      const parsed = safeParseJson(raw);
      if (parsed && typeof parsed === "object" && (parsed.title || parsed.amount)) {
        return { source: "ai", data: attachMaterials(parsed) };
      }
    }
    return { source: "local", data: attachMaterials(localParseGrantExpense(rawText, grants)) };
  }

  /* 4. Research Grant Project Autofill */
  async parseGrantProject(rawText) {
    const today = todayISO();
    if (this.isConfigured()) {
      const sys = `你是科研立项信息提取助手。今天是 ${today}。从立项通知或描述中提取 JSON：
{"name":"课题全称","code":"编号","source":"资助来源","totalBudget":数字,"startDate":"YYYY-MM-DD","endDate":"YYYY-MM-DD","categories":[{"name":"科目名","budget":数字}]}`;
      const raw = await this.callLLM(sys, rawText);
      const parsed = safeParseJson(raw);
      if (parsed && typeof parsed === "object" && parsed.name) {
        return { source: "ai", data: parsed };
      }
    }
    return { source: "local", data: localParseGrantProject(rawText) };
  }

  /* 5. Receivable Contract Autofill */
  async parseReceivable(rawText) {
    const today = todayISO();
    if (this.isConfigured()) {
      const sys = `你是项目合同与分期回款拆解助手。今天是 ${today}。从合同条款或聊天记录中提取 JSON：
{"projectName":"项目名","client":"甲方客户","totalAmount":数字,"signedDate":"YYYY-MM-DD","note":"备注","installments":[{"label":"阶段名","amount":数字,"dueDate":"YYYY-MM-DD","status":"pending|paid"}]}`;
      const raw = await this.callLLM(sys, rawText);
      const parsed = safeParseJson(raw);
      if (parsed && typeof parsed === "object" && parsed.projectName) {
        if (Array.isArray(parsed.installments)) {
          parsed.installments = parsed.installments.map((i) => ({
            id: uid("inst"),
            label: i.label || "回款节点",
            amount: Number(i.amount) || 0,
            dueDate: i.dueDate || today,
            paidDate: i.status === "paid" ? today : "",
            status: i.status === "paid" ? "paid" : "pending",
          }));
        }
        return { source: "ai", data: parsed };
      }
    }
    return { source: "local", data: localParseReceivable(rawText) };
  }

  /* 6. Multi-Task & Single-Task Smart Batch Autofill */
  async parseTasksBatch(rawText) {
    const categories = this.store.state.categories || [];
    const projects = (this.store.state.projects || []).filter((p) => p.status !== "archived");
    const catIds = new Set(categories.map((c) => c.id));
    const projIds = new Set(projects.map((p) => p.id));
    const validPrio = new Set(["high", "medium", "low", "none"]);

    const normalizeItem = (x) => {
      const title = String(x?.title || "").replace(/^(?:\d+[.、\)）]\s*|[-*]\s*)/, "").trim().slice(0, 60);
      if (!title) return null;
      const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(x?.dueDate || "")) ? x.dueDate : "";
      const scheduledDate = /^\d{4}-\d{2}-\d{2}$/.test(String(x?.scheduledDate || ""))
        ? x.scheduledDate
        : dueDate
        ? todayISO()
        : "";
      return {
        title,
        priority: validPrio.has(x?.priority) ? x.priority : "medium",
        scheduledDate,
        dueDate,
        categoryId: catIds.has(x?.categoryId) ? x.categoryId : "",
        projectId: projIds.has(x?.projectId) ? x.projectId : "",
        status: "open",
        notes: String(x?.notes || "").trim().slice(0, 200),
      };
    };

    if (this.isConfigured()) {
      const calRef = buildCalendarReferenceForLLM();
      const sys = `你是高效率待办任务拆解与排期助手。${calRef}。
可用分类：${JSON.stringify(categories.map((c) => ({ id: c.id, name: c.name })))}
可用项目：${JSON.stringify(projects.map((p) => ({ id: p.id, name: p.name })))}

【拆解规则（必须严格遵守）】
1. **精准拆条、绝不粘连**：用户输入可能是一句话、微信群通知、会议纪要或多条待办。有几项独立行动就拆成几条任务（1 项返回 1 个元素，多项按独立事件拆清；严禁把 3 件事合并成 1 条，也严禁把同一件事的细节硬拆成 2 条）。
2. **标题短而清晰**：\`title\` 用动宾短语写清核心动作（6–28 字，去掉「1.」「帮我记一下」「明天前」「高优先」等前缀和日期标签），具体要求/人名/地点/材料清单写进 \`notes\`。
3. **日期严格对照日历**：根据上方近期日历准确换算「明天/后天/本周五/下周二/X月X日」为 \`YYYY-MM-DD\`；截止日放 \`dueDate\`，未提日期则留空 \`""\`。
4. **准确匹配优先级、分类与项目**：含紧急/务必/加急/DDL临近→\`high\`，普通→\`medium\`，不急→\`low\`；优先匹配最贴切的 \`categoryId\` 与 \`projectId\`（不匹配留空 \`""\`）。

只输出纯 JSON：{"items":[{"title":"精炼任务标题","priority":"high|medium|low|none","scheduledDate":"YYYY-MM-DD或空","dueDate":"YYYY-MM-DD或空","categoryId":"","projectId":"","notes":"补充细节或空"}]}`;
      const raw = await this.callLLM(sys, String(rawText || "").slice(0, 6000), { timeoutMs: 60000, temperature: 0.15 });
      const parsed = safeParseJson(raw);
      const rawArr = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.items)
        ? parsed.items
        : Array.isArray(parsed?.tasks)
        ? parsed.tasks
        : parsed?.title
        ? [parsed]
        : null;
      if (rawArr && rawArr.length) {
        const seen = new Set();
        const items = [];
        for (const row of rawArr.slice(0, 25)) {
          const item = normalizeItem(row);
          if (item && !seen.has(item.title)) {
            seen.add(item.title);
            items.push(item);
          }
        }
        if (items.length) return { source: "ai", items, data: items[0] };
      }
    }
    const localItems = localParseTaskBatch(rawText, categories, projects);
    const items = localItems.length ? localItems : [localParseTask(rawText, categories, projects)];
    return { source: "local", items, data: items[0] };
  }

  async parseTask(rawText) {
    return this.parseTasksBatch(rawText);
  }

  /* 7. Overview Omnibox Router — automatically detects intent across all 5 domains! */
  async parseOmnibox(rawText) {
    const text = String(rawText || "").trim();
    if (!text) return null;

    if (this.isConfigured()) {
      const calRef = buildCalendarReferenceForLLM();
      const categories = (this.store.state.categories || []).map((c) => ({ id: c.id, name: c.name }));
      const grants = (this.store.state.grants || []).map((g) => ({ id: g.id, name: g.name, source: g.source, cats: (g.categories || []).map((c) => ({ id: c.id, name: c.name })) }));
      const recs = (this.store.state.receivables || []).map((r) => ({
        id: r.id,
        projectName: r.projectName,
        client: r.client,
        pending: (r.installments || []).filter((i) => i.status !== "paid").map((i) => ({ id: i.id, label: i.label, amount: i.amount })),
      }));
      const sys = `你是思源个人工作台的智能路由器。${calRef}。
根据用户输入判断意图 module，只能是：accounting(个人记账)、grant_expense(科研课题报销)、receivable_paid(确认某笔货款到账)、literature(新增文献阅读)、task(新建一条或多条待办任务)。
已有任务分类：${JSON.stringify(categories)}
已有科研课题：${JSON.stringify(grants)}
已有待收回款：${JSON.stringify(recs)}
只输出纯 JSON：
- 记账：{"module":"accounting","items":[{"type":"expense|income","amount":数字,"category":"分类","account":"微信|支付宝|银行卡|公务卡|现金","date":"YYYY-MM-DD","note":"备注"}]}
- 科研报销：{"module":"grant_expense","grantId":"","categoryId":"","title":"","amount":数字,"date":"YYYY-MM-DD","status":"pending|reviewing|reimbursed","note":""}
- 货款到账：{"module":"receivable_paid","recId":"","instId":"","summary":"说明"}
- 文献：{"module":"literature","title":"","authors":"","journal":"","year":"","method":"","takeaway":"","status":"to_read|reading"}
- 任务（支持多条拆解）：{"module":"task","items":[{"title":"精炼动作标题","priority":"high|medium|low","dueDate":"YYYY-MM-DD或空","scheduledDate":"YYYY-MM-DD或空","categoryId":"","notes":""}]}`;
      const raw = await this.callLLM(sys, text, { timeoutMs: 45000 });
      const parsed = safeParseJson(raw);
      if (parsed && parsed.module) {
        if (parsed.module === "task") {
          const items = Array.isArray(parsed.items) && parsed.items.length
            ? parsed.items.filter((x) => x && x.title)
            : parsed.title
            ? [parsed]
            : [];
          if (items.length) return { source: "ai", module: "task", items, ...items[0] };
        } else {
          return { source: "ai", ...parsed };
        }
      }
    }

    // Smart local intent routing
    // 1) Receivable paid check
    if (/回款|尾款|首付款|中期款|到账/.test(text)) {
      for (const r of this.store.state.receivables || []) {
        const hitRec = (r.client && text.includes(r.client.slice(0, 3))) || text.includes(r.projectName.slice(0, 4));
        if (hitRec) {
          const pend = (r.installments || []).find((i) => i.status !== "paid" && (text.includes(i.label.slice(0, 2)) || true));
          if (pend) {
            return {
              source: "local",
              module: "receivable_paid",
              recId: r.id,
              instId: pend.id,
              summary: `${r.projectName} · ${pend.label} (¥${pend.amount})`,
            };
          }
        }
      }
    }

    // 2) Grant expense check
    if (/报销|科研经费|课题|版面费|审稿费|差旅费|助研|劳务费/.test(text) && /\d/.test(text)) {
      const data = localParseGrantExpense(text, this.store.state.grants || []);
      if (data.grantId && data.amount > 0) {
        return { source: "local", module: "grant_expense", ...data };
      }
    }

    // 3) Literature check
    if (/^读\s+|@\w+\{|\[J\]|经济研究|管理世界|金融研究|AER|JFE|DID|工具变量|论文|文献/.test(text) && !/\d+(?:\.\d+)?\s*(?:元|块)/.test(text)) {
      const data = localParseLiterature(text);
      return { source: "local", module: "literature", ...data };
    }

    // 4) Accounting check (contains money or expense/income keywords + number)
    if (/(?:^支|^收|元|块|¥|￥|微信|支付宝|银行卡|午饭|晚饭|早饭|咖啡|奶茶|打车|高铁|买书|订阅|工资|课酬)/.test(text) && /\d/.test(text)) {
      const items = localParseAccountingBatch(text);
      if (items.length) return { source: "local", module: "accounting", items };
    }

    // 5) Default: Task (supports multi-task batch split!)
    const taskItems = localParseTaskBatch(text, this.store.state.categories || [], this.store.state.projects || []);
    const first = taskItems[0] || localParseTask(text, this.store.state.categories || [], this.store.state.projects || []);
    return { source: "local", module: "task", items: taskItems.length ? taskItems : [first], ...first };
  }

  /* 8A. Stage 1 — Deep Structural Outline Analysis for Complex / Long Articles */
  async analyzeArticleForXhs(docTitle, rawMarkdown, { angle = "faithful", focusNote = "", onProgress = null } = {}) {
    const prepared = prepareComplexArticleForAI(docTitle, rawMarkdown);
    const angleObj = XHS_REWRITE_ANGLES.find((a) => a.key === angle) || XHS_REWRITE_ANGLES[0];
    const userFocus = String(focusNote || "").trim();

    if (!this.isConfigured() || prepared.rawChars < 20) {
      const localDeck = parseMarkdownToXhsDeck(docTitle, cleanSiYuanMarkdown(rawMarkdown || ""));
      const localSections = localDeck.cards
        .filter((c) => c.type === "content")
        .map((c, idx) => ({
          id: `sec-${idx + 1}`,
          keep: true,
          role: c.badge || `要点 ${idx + 1}`,
          title: c.heading || `核心要点 ${idx + 1}`,
          lead: c.subtitle || "",
          keyFacts: (c.bullets || []).slice(0, 3),
          preferLayout: c.layout || "points",
          sourceRefs: prepared.sections[idx] ? [prepared.sections[idx].id] : [],
        }));
      return {
        ok: true,
        source: "local",
        prepared,
        outline: {
          articleType: "笔记拆解",
          articleThesis: localDeck.coverSubtitle || docTitle || "核心要点拆解",
          coreHook: localDeck.cards[0]?.heading || docTitle || "核心拆解",
          coverSubtitle: localDeck.coverSubtitle || "",
          sections: localSections,
          dropNoise: [],
          outroResource: "",
        },
      };
    }

    onProgress?.(
      `① 正在深度通读全文结构（${prepared.rawChars} 字 · ${prepared.sectionCount} 节${prepared.tableCount ? ` · ${prepared.tableCount} 表格` : ""}${prepared.compactedCodeBlocks ? ` · 已压缩 ${prepared.compactedCodeBlocks} 段长代码` : ""}）...`
    );

    const targetSlideHint =
      prepared.cleanedChars >= 5000 || prepared.sectionCount >= 6
        ? "5–7 页（长复杂文可以多给 1–2 页，把真正重要的内容拆透，不要硬塞成 3 页）"
        : "3–5 页（精炼不注水，每页讲透一件事）";

    const sys = `你是顶级知识博主主编，正在执行【两阶段贴图制作的第 1 步：复杂长文深度拆纲】。
现在你不需要写最终文案或标签，只需要把这篇可能很长、很复杂的文章彻底读懂，分离「核心干货 vs 铺垫噪音」，产出一份**结构极清、零遗漏、零跨页重复**的贴图大纲。

【拆纲铁律】
1. **通读 S1 到最后一节**：文章已被按章节切成 [S1]..[Sn] 并保留了全文首尾与表格。绝不能只看开头，必须把中后段的关键机制、实验/对比结果、实操与避坑全部纳入主线！
2. **明确分离噪音**：把开场铺垫、重复举例、冗长代码细节、文末求点赞/求在看归入 \`dropNoise\`，不要让它们占页。
3. **每页唯一职责（零重复）**：规划 ${targetSlideHint}，每页必须对应完全不同的叙事职责（如：痛点冲突 / 核心原理 / 方案对比表 / 实操步骤 / 真实案例 / 关键避坑），并用 \`sourceRefs\` 精确标出它来自原文哪几节（如 ["S2","S3"]）。
4. **提取原文硬证据 (\`keyFacts\`)**：每页列出 2–4 条**原文里的具体事实、数字、工具名、原话或表格要点**（说人话、严禁 AI 官腔四字词如失守/失配/赋能/抓手），供第 2 步高保真成图。
5. **保留封面真钩子**：\`coreHook\` 必须保留原文最抓人的具体主体、痛点或反差（用【】标出 1 个核心实体/关键词）。
6. **当前提炼视角（${angleObj.label}）**：${angleObj.instruction}
${userFocus ? `7. **用户特别指定的重点方向（最高优先级）**：${userFocus}` : ""}

请严格输出纯 JSON：
{
  "articleType": "2-6字文章类型，如 工具教程 / 论文拆解 / 深度评测 / 方法论复盘",
  "articleThesis": "20-45字一句话大白话讲透全文最核心的判断或价值",
  "coreHook": "12-24字保留原文主体与痛点钩子的封面主标题（含1个【关键词】）",
  "coverSubtitle": "14-32字说人话的副标题",
  "sections": [
    {
      "role": "2-5字板块标签（如 痛点直击 / 核心原理 / 方案对比 / 实操顺序 / 关键避坑）",
      "title": "8-18字带结论的本页主标题（说人话）",
      "lead": "16-38字一句话点透这页的核心观点",
      "keyFacts": ["原文硬事实/数字/步骤/原话1", "原文硬事实2"],
      "preferLayout": "points|steps|table|compare|keynote|quote|dark",
      "sourceRefs": ["S1"]
    }
  ],
  "dropNoise": ["简述已剔除的铺垫/重复/长代码/推广话术"],
  "outroResource": "原文里的论文/开源仓库/工具地址（没有留空）"
}`;

    const userPrompt = [
      `文章标题：${docTitle || "未命名"}`,
      `原文规模：${prepared.rawChars} 字，共 ${prepared.sectionCount} 个章节${prepared.tableCount ? `，含 ${prepared.tableCount} 个表格` : ""}`,
      `\n全文目录结构：\n${prepared.outlineSummary}`,
      userFocus ? `\n用户重点要求：${userFocus}` : "",
      `\n全文结构化正文（已覆盖 S1 至最后一节）：\n${prepared.digestText}`,
    ].filter(Boolean).join("\n");

    const raw = await this.callLLM(sys, userPrompt, { timeoutMs: 110000, temperature: 0.18 });
    const parsed = safeParseJson(raw);
    if (!parsed || !Array.isArray(parsed.sections) || !parsed.sections.length) {
      return {
        ok: false,
        source: "error",
        prepared,
        message: this._lastError || "AI 大纲解析未返回有效结构",
      };
    }

    const validLayouts = ["points", "steps", "dark", "quote", "compare", "table", "keynote"];
    const sections = parsed.sections.slice(0, 10).map((sec, idx) => ({
      id: `sec-${idx + 1}`,
      keep: true,
      role: cleanCardText(sec.role || `要点 ${idx + 1}`).slice(0, 10),
      title: cleanCardText(sec.title || `核心要点 ${idx + 1}`),
      lead: cleanCardText(sec.lead || ""),
      keyFacts: Array.isArray(sec.keyFacts) ? sec.keyFacts.map((x) => cleanCardText(x)).filter(Boolean).slice(0, 5) : [],
      preferLayout: validLayouts.includes(sec.preferLayout) ? sec.preferLayout : "points",
      sourceRefs: Array.isArray(sec.sourceRefs)
        ? sec.sourceRefs.map((r) => String(r).toUpperCase().trim()).filter(Boolean)
        : String(sec.sourceRefs || "").match(/S\d+/gi)?.map((r) => r.toUpperCase()) || [],
    }));

    return {
      ok: true,
      source: "ai",
      prepared,
      outline: {
        articleType: cleanCardText(parsed.articleType || "深度拆解"),
        articleThesis: cleanCardText(parsed.articleThesis || parsed.coverSubtitle || docTitle),
        coreHook: cleanCardText(parsed.coreHook || docTitle),
        coverSubtitle: cleanCardText(parsed.coverSubtitle || parsed.articleThesis || ""),
        sections,
        dropNoise: Array.isArray(parsed.dropNoise) ? parsed.dropNoise.map((x) => cleanCardText(x)).filter(Boolean).slice(0, 5) : [],
        outroResource: cleanCardText(parsed.outroResource || ""),
      },
    };
  }

  /* 8B. Stage 2 — High-Fidelity Card Generation Strictly Grounded in Confirmed Outline & Exact Source Sections */
  async generateDeckFromOutline(docTitle, rawMarkdown, outline, { angle = "faithful", focusNote = "", prepared = null, onProgress = null } = {}) {
    const prep = prepared || prepareComplexArticleForAI(docTitle, rawMarkdown);
    const creator = this.store.state.creator || {};
    const authorName = creator.authorName || "创作者";
    const authorBio = creator.authorBio || "教学 · 科研 · AI 效率实践";
    const angleObj = XHS_REWRITE_ANGLES.find((a) => a.key === angle) || XHS_REWRITE_ANGLES[0];
    const userFocus = String(focusNote || "").trim();

    const keptSections = (outline?.sections || []).filter((s) => s && s.keep !== false);
    if (!keptSections.length) {
      return { source: "error", fallbackReason: "大纲中至少需要勾选 1 页重点内容" };
    }

    // Helper: direct deterministic card builder from Stage 1 outline (resilient fallback if Stage 2 ever times out!)
    const materializeFromOutline = () => {
      const coverHl = keptSections.slice(0, 2).map((s) => s.title || s.lead).filter(Boolean);
      const cards = [
        {
          id: "card-cover",
          type: "cover",
          layout: "cover",
          badge: outline.articleType || "笔记卡片",
          heading: cleanCardText(outline.coreHook || docTitle || "核心拆解"),
          subtitle: cleanCardText(outline.coverSubtitle || outline.articleThesis || ""),
          bullets: coverHl,
          takeaway: coverHl.join(" · "),
        },
        ...keptSections.map((sec, idx) => ({
          id: `card-${idx + 1}`,
          type: "content",
          layout: sec.preferLayout === "table" ? "compare" : (sec.preferLayout || "points"),
          badge: cleanCardText(sec.role || `PART ${String(idx + 1).padStart(2, "0")}`),
          heading: cleanCardText(sec.title || `要点 ${idx + 1}`),
          subtitle: cleanCardText(sec.lead || ""),
          bullets: (sec.keyFacts || []).slice(0, 4),
          tableData: null,
          takeaway: "",
        })),
        {
          id: "card-outro",
          type: "outro",
          layout: "outro",
          badge: "总结与延伸",
          heading: cleanCardText(outline.articleThesis || "把核心逻辑理清，复杂问题也能一页看透。"),
          subtitle: `关注 ${authorName} · ${authorBio}`,
          bullets: [],
          takeaway: cleanCardText(outline.outroResource || "觉得有启发欢迎收藏备用，评论区交流你的实践经验"),
        },
      ];
      return {
        title: String(outline.coreHook || docTitle || "").replace(/[【】]/g, ""),
        coverSubtitle: cleanCardText(outline.coverSubtitle || outline.articleThesis || ""),
        thesis: cleanCardText(outline.articleThesis || ""),
        slidePlan: keptSections.map((s, i) => `P${i + 2} ${s.role || s.title}`),
        outline,
        cards,
        xhsCaption: `${outline.coreHook || docTitle}\n\n${outline.articleThesis || ""}\n\n${keptSections.map((s, i) => `${i + 1}. ${s.title}`).join("\n")}\n\n#干货分享 #知识管理 #思源笔记`,
        hashtags: ["#干货分享", "#知识管理", "#思源笔记"],
      };
    };

    if (!this.isConfigured()) {
      return { source: "local", deck: materializeFromOutline() };
    }

    onProgress?.(`② 主线已定，正在对照原文证据精写 ${keptSections.length} 张内容卡片与配文...`);

    const perSlideBudget = Math.max(900, Math.min(2400, Math.floor(11000 / Math.max(1, keptSections.length))));
    const slideBriefs = keptSections.map((sec, idx) => {
      const evidence = collectSectionEvidence(prep, sec.sourceRefs, perSlideBudget);
      return [
        `### 第 ${idx + 1} 页计划（必须严格对应，不得合并或漏掉）`,
        `- 标签：${sec.role || `要点 ${idx + 1}`}`,
        `- 建议版式：${sec.preferLayout || "points"}`,
        `- 核心标题：${sec.title}`,
        sec.lead ? `- 核心结论句：${sec.lead}` : "",
        sec.keyFacts?.length ? `- 必含硬事实：${sec.keyFacts.join("；")}` : "",
        evidence ? `- 对应原文段落与原始表格：\n${evidence}` : "",
      ].filter(Boolean).join("\n");
    }).join("\n\n");

    const sys = `你是爆款知识类小红书与公众号贴图号资深主编，正在执行【两阶段贴图制作的第 2 步：按确认大纲与原文证据高保真成图】。

【严格执行标准】
1. **1 对 1 忠实执行大纲**：\`pages\` 数组必须严格对应下面给定的 ${keptSections.length} 个计划页（数量一致、顺序一致、每页只讲该页指定的重点，严禁跨页复读）。
2. **用对应原文段落写出高信息密度人话**：对照每页附带的「对应原文段落与原始表格」，保留具体数字、工具/模块名、真实案例和作者原生犀利表达；**严禁编造原文没有的内容，严禁使用 AI 官腔四字词（如失守/失配/赋能/抓手/生态闭环）**。
3. **短而狠、3 秒可读完**：
   - \`heading\`（8–18字）：带结论的短标题；
   - \`lead\`（16–38字）：1 句话把本页核心观点讲穿；
   - \`bullets\`：**2–3 条**（确实并列 4 点时最多 4 条），每条 **14–36 字**，优先「关键词：具体说明」格式；
   - \`table\` 页：若该页建议版式为 \`table\` 或原文段落含 Markdown 表格，严格填写 \`tableData\`（2–4 列、最多 6 行、每格 4–18 字清晰易扫），\`bullets\` 留空数组 \`[]\`。
4. **零原始符号**：严禁残留 \`#\`、\`##\`、\`**\`、\`>\`、\`[!info]\` 等 Markdown 符号。
5. **当前风格视角（${angleObj.label}）**：${angleObj.instruction}
${userFocus ? `6. **用户特别要求**：${userFocus}` : ""}

请严格输出纯 JSON：
{
  "coverTitle": "12-24字保留原文主体与钩子的封面主标题，含1个【关键词】",
  "coverSubtitle": "14-32字说人话的副标题",
  "coverHighlights": ["14-26字具体看点1", "14-26字具体看点2"],
  "pages": [
    {
      "badge": "2-5字真实板块标签",
      "heading": "8-18字带结论的本页主标题",
      "lead": "16-38字一句话讲透本页核心观点",
      "layout": "points|steps|table|compare|keynote|quote|dark",
      "bullets": ["2-3条高密度短要点，每条14-36字；table页留空[]"],
      "tableData": {"headers": ["维度", "核心内容"], "rows": [["项A", "简明说明"]]},
      "takeaway": "可选：14-32字一句原文金句或关键边界提醒（不与bullets重复）"
    }
  ],
  "outroQuote": "14-32字紧扣全文主线的一句话总结金句",
  "outroResource": "原文里的论文/代码/工具链接（没有留空）",
  "xhsCaption": "120-260字真人博主口吻配文，自然分段、克制用 Emoji",
  "hashtags": ["#标签1", "#标签2", "#标签3", "#标签4", "#标签5"]
}`;

    const userPrompt = [
      `文章标题：${docTitle || "未命名"}`,
      `已确认全文主线：${outline.articleThesis || ""}`,
      `已确认封面钩子：${outline.coreHook || docTitle}`,
      outline.outroResource ? `已提取原文资源链接：${outline.outroResource}` : "",
      `\n已确认逐页大纲与对应原文证据：\n${slideBriefs}`,
    ].filter(Boolean).join("\n");

    const raw = await this.callLLM(sys, userPrompt, { timeoutMs: 120000, temperature: 0.2 });
    const parsed = safeParseJson(raw);
    if (parsed && Array.isArray(parsed.pages) && parsed.pages.length) {
      const coverBullets = Array.isArray(parsed.coverHighlights)
        ? parsed.coverHighlights.map((x) => cleanCardText(x)).filter(Boolean).slice(0, 2)
        : [];
      const validLayouts = ["points", "steps", "dark", "quote", "compare", "table", "keynote"];
      const cards = [
        {
          id: "card-cover",
          type: "cover",
          layout: "cover",
          badge: outline.articleType || "笔记卡片",
          heading: cleanCardText(parsed.coverTitle || outline.coreHook || docTitle || "核心拆解"),
          subtitle: cleanCardText(parsed.coverSubtitle || outline.coverSubtitle || outline.articleThesis || ""),
          bullets: coverBullets,
          takeaway: coverBullets.join(" · "),
        },
        ...parsed.pages.slice(0, 15).map((p, idx) => {
          const rawTable = p?.tableData;
          const hasTable =
            rawTable &&
            Array.isArray(rawTable.headers) &&
            rawTable.headers.length >= 2 &&
            Array.isArray(rawTable.rows) &&
            rawTable.rows.length >= 1;
          const tableData = hasTable
            ? {
                headers: rawTable.headers.slice(0, 4).map((h) => cleanCardText(h)),
                rows: rawTable.rows.slice(0, 6).map((r) => (Array.isArray(r) ? r.slice(0, 4).map((c) => cleanCardText(c)) : [cleanCardText(r)])),
              }
            : null;
          let layout = validLayouts.includes(p.layout) ? p.layout : (keptSections[idx]?.preferLayout || "points");
          if (layout === "table" && !tableData) layout = "compare";
          if (tableData && (!Array.isArray(p.bullets) || !p.bullets.length)) layout = "table";
          const cleanLead = cleanCardText(p.lead || p.subtitle || keptSections[idx]?.lead || "");
          const cleanHeading = cleanCardText(p.heading || keptSections[idx]?.title || `核心要点 ${idx + 1}`);
          return {
            id: `card-${idx + 1}`,
            type: "content",
            layout,
            badge: cleanCardText(p.badge || keptSections[idx]?.role || `PART ${String(idx + 1).padStart(2, "0")}`),
            heading: cleanHeading,
            subtitle: cleanLead && cleanLead !== cleanHeading ? cleanLead : "",
            bullets: Array.isArray(p.bullets) ? p.bullets.map((x) => cleanCardText(x)).filter(Boolean).slice(0, 4) : [],
            tableData,
            takeaway: cleanCardText(p.takeaway || ""),
          };
        }),
        {
          id: "card-outro",
          type: "outro",
          layout: "outro",
          badge: "总结与延伸",
          heading: cleanCardText(parsed.outroQuote || outline.articleThesis || "把关键问题想透，工具才能真正替你省时间。"),
          subtitle: `关注 ${authorName} · ${authorBio}`,
          bullets: [],
          takeaway: cleanCardText(parsed.outroResource || outline.outroResource || "觉得有启发欢迎收藏备用，评论区交流你的实践经验"),
        },
      ];
      const hashtags = Array.isArray(parsed.hashtags) && parsed.hashtags.length ? parsed.hashtags : ["#知识分享", "#思源笔记", "#干货"];
      const caption = parsed.xhsCaption
        ? `${parsed.xhsCaption.trim()}\n\n${hashtags.join(" ")}`
        : `${parsed.coverTitle || docTitle}\n\n${hashtags.join(" ")}`;
      const slidePlan = keptSections.map((s, idx) => `P${idx + 2} ${cleanCardText(parsed.pages[idx]?.badge || s.role || s.title)}`);
      return {
        source: "ai",
        twoStage: true,
        angle: angleObj.key,
        deck: {
          title: String(parsed.coverTitle || docTitle || "").replace(/[【】]/g, ""),
          coverSubtitle: cleanCardText(parsed.coverSubtitle || outline.coverSubtitle || ""),
          thesis: cleanCardText(outline.articleThesis || ""),
          slidePlan,
          outline,
          cards,
          xhsCaption: caption,
          hashtags,
        },
      };
    }

    // Resilient fallback: use Stage 1 outline directly instead of discarding all AI work!
    return {
      source: "ai",
      twoStage: true,
      partialFallback: this._lastError || "第 2 步精写超时，已直接按第 1 步 AI 大纲生成卡片",
      deck: materializeFromOutline(),
    };
  }

  /* 8. Adapt Academic / Teaching SiYuan Note into Xiaohongshu Swipe Cards + Caption + Hashtags
     Automatically uses Two-Stage Deep Pipeline (Outline -> Evidence-Grounded Slides) for complex/long notes! */
  async adaptForXiaohongshu(docTitle, rawMarkdown, { angle = "faithful", focusNote = "", outline = null, onProgress = null } = {}) {
    const clean = cleanSiYuanMarkdown(rawMarkdown || "");
    const creator = this.store.state.creator || {};
    const authorName = creator.authorName || "创作者";
    const authorBio = creator.authorBio || "教学 · 科研 · AI 效率实践";
    const angleObj = XHS_REWRITE_ANGLES.find((a) => a.key === angle) || XHS_REWRITE_ANGLES[0];
    const userFocus = String(focusNote || "").trim();
    let fallbackReason = "";

    // Explicit confirmed outline -> run Stage 2 directly!
    if (outline && Array.isArray(outline.sections) && outline.sections.length) {
      return this.generateDeckFromOutline(docTitle, rawMarkdown, outline, { angle, focusNote, onProgress });
    }

    if (this.isConfigured() && clean.length >= 20) {
      const prepared = prepareComplexArticleForAI(docTitle, clean);

      // Complex / long / multi-section / table-heavy / code-heavy article -> automatic 2-Stage Deep Pipeline!
      if (prepared.isComplex) {
        const stage1 = await this.analyzeArticleForXhs(docTitle, clean, { angle, focusNote, onProgress });
        if (stage1.ok && stage1.outline?.sections?.length) {
          return this.generateDeckFromOutline(docTitle, clean, stage1.outline, {
            angle,
            focusNote,
            prepared: stage1.prepared,
            onProgress,
          });
        }
        fallbackReason = stage1.message || this._lastError || "";
      }

      onProgress?.("正在提炼文章核心重点并生成贴图卡片...");
      const outlineText = prepared.outlineSummary || extractMarkdownOutline(clean);
      const bodyBudget = prepared.digestText || clean.slice(0, 12000);
      const sys = `你是爆款知识类小红书与公众号贴图号资深主理人（对标 404NotBoring 等高信息密度极简图文风格），擅长把长笔记提炼成「3 秒看懂重点、一页讲透一件事、完全说人话」的 3:4 滑动贴图。

【铁律（必须严格遵守，否则判定失败）】
1. **先抓全文真主线再分页（严禁跨页复读）**：
   - 先用 1 句话总结全文核心主旨（articleThesis），再在 slidePlan 里明确每页负责回答什么问题。
   - **每一页必须承担完全不重叠的叙事职责**（例如：痛点冲突 / 核心结论 / 机制或模块对比表 / 实操步骤 / 避坑与适用边界）。
   - **宁精勿滥**：按原文真实信息量决定页数，通常 **3–5 页内容页**最耐看（长干货最多 6 页），**绝不为了凑页数把同一组意思换个说法反复写两三页**！
2. **保留原文主语、钩子与人话表达（严禁 AI 官腔黑话）**：
   - 封面标题必须保留原文最抓人的具体主体、痛点或反差钩子（例如机构名/工具名/人群/核心数字），绝不要把活生生的原标题改写成干瘪死板的汇报题！
   - **禁止生造 AI 腔四字黑话**（如「失守 / 失配 / 赋能 / 抓手 / 全景 / 矩阵 / 底层逻辑 / 生态闭环」——除非原文自己明确用了这个词）；优先直接保留或精简原文最戳人的大白话原句、具体数字和真实案例。
3. **每页一硬结论，短而狠（拒绝大段文字墙）**：
   - \`heading\`（8–18字）：本身就是一句**带判断/动作的完整短标题**（让读者只扫标题就能串起全文主线，不要写「核心机制」「存在问题」这种空标题）。
   - \`lead\`（16–38字）：紧跟标题的 **1 句话核心结论/解读**，直接把这一页最想让读者记住的重点说穿。
   - \`bullets\`：控制在 **2–3 条**（确实有 4 个并列硬点时最多 4 条），每条 **14–36 字**，尽量用「具体关键词：精炼事实/动作」格式，把重点放前半句，绝不写 50 字一大坨！
4. **善用表格与视觉节奏**：
   - 只要原文包含 3 个以上模块/工具/方案/指标对照，主动做成 \`layout: "table"\`，表头 2–4 列、单元格精简到 **4–18 字**、最多 6 行，保证手机端一眼扫清。
   - 相邻两页版式尽量错开（如 \`points\` → \`table\` → \`keynote\` / \`steps\` → \`compare\` / \`dark\` / \`quote\`）。
5. **自动清噪音、零编造、零原始符号**：
   - 自动剔除开场客套、结尾「点个在看/转发/评论区互动」以及孤立链接页；原文里的论文/开源仓库/工具地址统一收入 \`outroResource\`。
   - 严禁编造原文未提及的数字或结论；所有字段严禁残留 \`#\`、\`##\`、\`**\`、\`>\` 等原始 Markdown 符号。
6. **当前提炼视角（${angleObj.label}）**：${angleObj.instruction}
${userFocus ? `7. **用户特别指定的重点方向（最高优先级，务必围绕它组织主线）**：${userFocus}` : ""}

请严格输出纯 JSON（不要任何解释或代码块以外文字）：
{
  "articleThesis": "1句大白话讲透本文最核心的结论或价值（20-45字）",
  "slidePlan": ["P2 这一页讲清什么重点", "P3 这一页讲清什么重点"],
  "coverTitle": "12-24字保留原文主体与钩子的封面主标题，用【】包住1个最关键的实体或核心词",
  "coverSubtitle": "14-32字说人话的副标题，直接点破痛点、价值或反常识结论",
  "coverHighlights": ["14-26字具体看点1（来自原文硬干货）", "14-26字具体看点2（来自原文硬干货）"],
  "pages": [
    {
      "badge": "2-5字真实板块标签，如 痛点直击 / 核心对比 / 实操顺序 / 关键避坑",
      "heading": "8-18字带结论的本页主标题（说人话）",
      "lead": "16-38字一句话讲透本页核心观点",
      "layout": "points|steps|table|compare|keynote|quote|dark",
      "bullets": ["每条14-36字，2-3条高密度具体事实/步骤；table页留空数组[]"],
      "tableData": {"headers": ["维度", "核心内容"], "rows": [["模块A", "简明作用"]]},
      "takeaway": "可选：14-32字一句最值得记住的原文金句或边界提醒（不与bullets重复）"
    }
  ],
  "outroQuote": "14-32字紧扣本文主题的一句话收束金句（说人话、不要泛泛鸡汤）",
  "outroResource": "可选：原文若有开源仓库/论文/工具名或关键链接在此精炼列出，否则留空",
  "xhsCaption": "120-260字像真人博主写的发布配文，自然分段、忠实概括亮点、克制使用 Emoji",
  "hashtags": ["#标签1", "#标签2", "#标签3", "#标签4", "#标签5"]
}`;

      const userPrompt = [
        `文章标题：${docTitle || "未命名"}`,
        outlineText ? `\n全文目录结构：\n${outlineText}` : "",
        userFocus ? `\n用户重点要求：${userFocus}` : "",
        `\n文章完整正文：\n${bodyBudget}`,
      ].filter(Boolean).join("\n");

      const raw = await this.callLLM(sys, userPrompt, { timeoutMs: 120000, temperature: 0.22 });
      const parsed = safeParseJson(raw);
      if (parsed && Array.isArray(parsed.pages) && parsed.pages.length) {
        const coverBullets = Array.isArray(parsed.coverHighlights)
          ? parsed.coverHighlights.map((x) => cleanCardText(x)).filter(Boolean).slice(0, 2)
          : [];
        const validLayouts = ["points", "steps", "dark", "quote", "compare", "table", "keynote"];
        const cards = [
          {
            id: "card-cover",
            type: "cover",
            layout: "cover",
            badge: "笔记卡片",
            heading: cleanCardText(parsed.coverTitle || docTitle || "核心拆解"),
            subtitle: cleanCardText(parsed.coverSubtitle || parsed.articleThesis || ""),
            bullets: coverBullets,
            takeaway: coverBullets.join(" · "),
          },
          ...parsed.pages.slice(0, 15).map((p, idx) => {
            const rawTable = p?.tableData;
            const hasTable =
              rawTable &&
              Array.isArray(rawTable.headers) &&
              rawTable.headers.length >= 2 &&
              Array.isArray(rawTable.rows) &&
              rawTable.rows.length >= 1;
            const tableData = hasTable
              ? {
                  headers: rawTable.headers.slice(0, 4).map((h) => cleanCardText(h)),
                  rows: rawTable.rows.slice(0, 6).map((r) => (Array.isArray(r) ? r.slice(0, 4).map((c) => cleanCardText(c)) : [cleanCardText(r)])),
                }
              : null;
            let layout = validLayouts.includes(p.layout) ? p.layout : "points";
            if (layout === "table" && !tableData) layout = "compare";
            if (tableData && (!Array.isArray(p.bullets) || !p.bullets.length)) layout = "table";
            const cleanLead = cleanCardText(p.lead || p.subtitle || "");
            const cleanHeading = cleanCardText(p.heading || `核心要点 ${idx + 1}`);
            return {
              id: `card-${idx + 1}`,
              type: "content",
              layout,
              badge: cleanCardText(p.badge || `PART ${String(idx + 1).padStart(2, "0")}`),
              heading: cleanHeading,
              subtitle: cleanLead && cleanLead !== cleanHeading ? cleanLead : "",
              bullets: Array.isArray(p.bullets) ? p.bullets.map((x) => cleanCardText(x)).filter(Boolean).slice(0, 4) : [],
              tableData,
              takeaway: cleanCardText(p.takeaway || ""),
            };
          }),
          {
            id: "card-outro",
            type: "outro",
            layout: "outro",
            badge: "总结与延伸",
            heading: cleanCardText(parsed.outroQuote || parsed.articleThesis || "把关键问题想透，工具才能真正替你省时间。"),
            subtitle: `关注 ${authorName} · ${authorBio}`,
            bullets: [],
            takeaway: cleanCardText(parsed.outroResource || "觉得有启发欢迎收藏备用，评论区交流你的实践经验"),
          },
        ];
        const hashtags = Array.isArray(parsed.hashtags) && parsed.hashtags.length ? parsed.hashtags : ["#知识分享", "#思源笔记", "#干货"];
        const caption = parsed.xhsCaption
          ? `${parsed.xhsCaption.trim()}\n\n${hashtags.join(" ")}`
          : `${parsed.coverTitle || docTitle}\n\n${hashtags.join(" ")}`;
        const thesis = cleanCardText(parsed.articleThesis || parsed.coverSubtitle || "");
        const slidePlan = Array.isArray(parsed.slidePlan)
          ? parsed.slidePlan.map((x) => cleanCardText(x)).filter(Boolean)
          : parsed.pages.map((p, idx) => `P${idx + 2} ${cleanCardText(p.badge || p.heading || "")}`);
        return {
          source: "ai",
          angle: angleObj.key,
          deck: {
            title: String(parsed.coverTitle || docTitle || "").replace(/[【】]/g, ""),
            coverSubtitle: cleanCardText(parsed.coverSubtitle || ""),
            thesis,
            slidePlan,
            cards,
            xhsCaption: caption,
            hashtags,
          },
        };
      }
      fallbackReason = this._lastError || "AI 返回内容未解析为有效卡片 JSON";
    }

    // Smart local editorial adaptation fallback
    const deck = parseMarkdownToXhsDeck(docTitle, clean, { authorName, authorBio });
    return { source: "local", deck, fallbackReason };
  }

  /* 8.5 Rewrite / Refine a SINGLE Xiaohongshu card against the full article (non-destructive!) */
  async rewriteSingleXhsCard({ docTitle = "", rawMarkdown = "", cards = [], cardIndex = 0, instruction = "" } = {}) {
    if (!this.isConfigured()) {
      return { ok: false, message: "请先在「AI 配置」填写 API Key 与模型后再使用单页 AI 重写" };
    }
    const target = cards[cardIndex];
    if (!target) return { ok: false, message: "未选中有效卡片" };
    const clean = cleanSiYuanMarkdown(rawMarkdown || "").slice(0, 10000);
    const siblings = cards
      .map((c, i) => `P${i + 1}(${c.type === "cover" ? "封面" : c.type === "outro" ? "尾页" : c.layout}): ${c.heading || ""}`)
      .join("\n");

    const sys = `你是资深知识博主内容编辑。现在只精修这一套小红书/公众号贴图中的【第 ${cardIndex + 1} 页】，不要改动其他页，也不要与其他页内容重复。
请结合文章完整原文与用户要求，用说人话、高信息密度、零AI官腔的方式输出这一页修订后的纯 JSON：
{
  "badge": "2-5字真实板块标签（如 痛点直击 / 核心对比 / 实操步骤）",
  "heading": "修订后的本页带结论标题（8-18字；封面可用【】高亮1个核心实体/关键词）",
  "lead": "16-38字一句话讲透本页核心观点（封面即副标题）",
  "layout": "steps|points|dark|quote|compare|table|keynote（封面保持cover，尾页保持outro）",
  "bullets": ["2-3条紧扣原文核心干货的短要点，每条14-36字（封面填2条具体看点；table页留空[]）"],
  "tableData": {"headers": ["列1", "列2"], "rows": [["行1", "简明说明"]]},
  "takeaway": "可选：一句原文金句或关键提醒（14-32字，不与bullets重复）"
}
严禁出现原始 Markdown 符号（#、**、>），严禁生造AI四字黑话，内容必须忠实于原文。`;

    const userPrompt = [
      `文章标题：${docTitle}`,
      `\n整套卡片目录（避免与其他页重复）：\n${siblings}`,
      `\n当前第 ${cardIndex + 1} 页原内容：\n${JSON.stringify({ type: target.type, badge: target.badge, layout: target.layout, heading: target.heading, lead: target.subtitle, bullets: target.bullets, tableData: target.tableData, takeaway: target.takeaway })}`,
      instruction ? `\n用户对本页的具体修改要求：${instruction}` : "\n请重新抓准这一页最核心、最有信息量的原文重点，说人话讲清楚、去掉废话。",
      `\n文章原文：\n${clean}`,
    ].join("\n");

    const raw = await this.callLLM(sys, userPrompt, { timeoutMs: 60000, temperature: 0.25 });
    const parsed = safeParseJson(raw);
    if (!parsed || typeof parsed !== "object") {
      return { ok: false, message: `单页重写失败：${this._lastError || "未解析出有效内容"}` };
    }

    const patch = {
      heading: cleanCardText(parsed.heading || target.heading),
      takeaway: cleanCardText(parsed.takeaway !== undefined ? parsed.takeaway : target.takeaway),
    };
    if (parsed.badge) patch.badge = cleanCardText(parsed.badge);
    if (target.type === "cover") {
      patch.subtitle = cleanCardText(parsed.lead || parsed.subtitle || target.subtitle);
      if (Array.isArray(parsed.bullets) && parsed.bullets.length) {
        patch.bullets = parsed.bullets.map((x) => cleanCardText(x)).filter(Boolean).slice(0, 2);
      }
    } else if (target.type === "content") {
      const validLayouts = ["points", "steps", "dark", "quote", "compare", "table", "keynote"];
      const rawTable = parsed.tableData;
      const hasTable =
        rawTable &&
        Array.isArray(rawTable.headers) &&
        rawTable.headers.length >= 2 &&
        Array.isArray(rawTable.rows) &&
        rawTable.rows.length >= 1;
      patch.tableData = hasTable
        ? {
            headers: rawTable.headers.slice(0, 4).map((h) => cleanCardText(h)),
            rows: rawTable.rows.slice(0, 6).map((r) => (Array.isArray(r) ? r.slice(0, 4).map((c) => cleanCardText(c)) : [cleanCardText(r)])),
          }
        : target.tableData || null;
      patch.layout = validLayouts.includes(parsed.layout) ? parsed.layout : target.layout;
      if (patch.layout === "table" && !patch.tableData) patch.layout = "compare";
      if (parsed.lead !== undefined || parsed.subtitle !== undefined) {
        patch.subtitle = cleanCardText(parsed.lead || parsed.subtitle || "");
      }
      if (Array.isArray(parsed.bullets)) {
        patch.bullets = parsed.bullets.map((x) => cleanCardText(x)).filter(Boolean).slice(0, 4);
      }
    }
    return { ok: true, patch };
  }

  /* 9. Deep Paper Reading Studio (Combines paper-reading-companion + kelip-paper-reading + cns-figure-gallery!)
     Generates structured analysis + visual figure palette critiques + reusable academic phrase templates */
  async deepReadPaper({
    title = "",
    authors = "",
    journal = "",
    year = "",
    abstract = "",
    textDigest = "",
    figures = [],
    annotations = [],
    localPhrases = [],
    zoteroUri = "",
  } = {}) {
    const cleanText = String(textDigest || abstract || "").trim();
    const figSummary = (figures || [])
      .slice(0, 8)
      .map((f, i) => `Fig ${i + 1} (p.${f.page || "?"}): ${f.caption || ""} | 色卡: ${(f.palette || []).map((c) => `${c.hex}(${c.pct}%)`).join(", ")}`)
      .join("\n");
    const annSummary = (annotations || [])
      .slice(0, 8)
      .map((a) => `- [p.${a.page || "?"}] ${a.text}${a.comment ? `（批注：${a.comment}）` : ""}`)
      .join("\n");

    if (this.isConfigured() && cleanText.length >= 60) {
      const sys = `你是经管、教育与计算社会科学顶刊审稿人兼论文精读导师（融合 paper-reading-companion 五维评估、kelip 六站精读与 CNS 图表拆解方法论）。
请基于论文原文、提取图表与色卡、以及 Zotero 批注，严格输出纯 JSON（不要 markdown 代码块包裹）：
{
  "method": "15字内凝练核心方法，如：多期 DID + 工具变量 / fsQCA 混合研究",
  "rating": 4,
  "tags": ["标签1", "标签2", "标签3"],
  "takeaway": "40字内一句话核心结论（可直接写入文献矩阵）",
  "quickRead": {
    "researchQuestion": "核心研究问题",
    "contribution": "相对既有文献的边际贡献（凭什么能发表）",
    "methodSummary": "数据、识别策略与实证设计摘要",
    "keyFindings": ["核心发现1", "核心发现2", "核心发现3"],
    "surprisingInsight": "一个反直觉或最值得警惕的细节/边界条件"
  },
  "deepAnalysis": {
    "theoreticalLens": "理论框架与传导假说链（A → M → Y）",
    "identificationCheck": "因果识别强度判断与潜在内生性/审稿人质询点",
    "qualityScores": [
      {"dim": "理论新颖性", "score": "4/5", "note": "简评"},
      {"dim": "识别与方法严谨度", "score": "4/5", "note": "简评"},
      {"dim": "现实与政策穿透力", "score": "4/5", "note": "简评"},
      {"dim": "图表表达与可视化", "score": "4/5", "note": "简评"},
      {"dim": "与我研究的对接价值", "score": "4/5", "note": "简评"}
    ],
    "strengths": ["最值得学习的优点1", "优点2", "优点3"],
    "extensions": ["可延伸/改进的后续研究切入点1", "切入点2"]
  },
  "figureNotes": [
    {"index": 1, "chartType": "图表类型，如：事件研究动态图 / 理论框架图", "designTakeaway": "构图、视觉层级与配色值得学习之处", "reuseTip": "在自己论文中如何复用这种画法"}
  ],
  "phrases": [
    {"category": "motivation|gap|method|results|mechanism|hedging", "categoryLabel": "分类中文名", "sentence": "论文中精彩的高级学术原句", "template": "抽离出的填空式可复用写作模板（用【】标出可替换槽位）", "whyGood": "为什么这句写法高级"}
  ]
}
要求：phrases 至少 5 条覆盖不同写作功能；严禁编造论文中不存在的数据或结论。`;
      const userPrompt = `标题：${title}\n作者：${authors}\n期刊/年份：${journal} ${year}\n摘要：${abstract}\n\n提取的图表与色卡：\n${figSummary || "（无自动提取图表）"}\n\nZotero 高亮批注：\n${annSummary || "（无）"}\n\n正文摘录：\n${cleanText.slice(0, 7200)}`;
      const raw = await this.callLLM(sys, userPrompt);
      const parsed = safeParseJson(raw);
      if (parsed && parsed.quickRead) {
        return {
          source: "ai",
          analysis: parsed,
        };
      }
    }

    // Rich zero-config local deep-reading synthesis using extracted PDF text, Zotero annotations, real figures & mined phrases
    const parsedMeta = localParseLiterature(`${title}\n${authors}\n${journal} ${year}\n${abstract}\n${cleanText.slice(0, 1200)}`);
    const abstractClean = (abstract || cleanText.slice(0, 320)).replace(/\s+/g, " ").trim();
    const minedPhrases = (localPhrases && localPhrases.length ? localPhrases : []).map((p) => ({
      category: p.category || "method",
      categoryLabel: p.categoryLabel || "学术表达",
      sentence: p.sentence,
      template: p.template || p.sentence,
      whyGood: p.trigger ? `核心学术衔接词：「${p.trigger}」` : "结构规范、学术语气克制",
    }));

    return {
      source: "local",
      analysis: {
        method: parsedMeta.method || "实证 / 混合研究方法",
        rating: parsedMeta.rating || 4,
        tags: (parsedMeta.tags || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean).slice(0, 4),
        takeaway: parsedMeta.takeaway || abstractClean.slice(0, 68),
        quickRead: {
          researchQuestion: `围绕「${title || "本文主题"}」探讨核心驱动机制与经验证据。`,
          contribution: abstractClean.slice(0, 150) || "从新视角或新数据切入，补齐既有文献在机制识别与情境边界上的空白。",
          methodSummary: parsedMeta.method ? `主要采用 ${parsedMeta.method} 进行识别与检验（已读取 PDF 文本与图表）。` : "结合理论建构与实证样本检验，展开基准分析与稳健性验证。",
          keyFindings: annotations.length
            ? annotations.slice(0, 3).map((a) => `${a.text}${a.comment ? `（批注：${a.comment}）` : ""}`)
            : [
                abstractClean.slice(0, 120) || "核心解释变量对结果变量具有显著正向/结构性影响。",
                "在多维情境与异质性子样本中，作用路径呈现差异化传导特征。",
                "配置 AI API Key 后，可自动对全篇实证表、回归系数与理论推导做逐节深度拆解。",
              ],
          surprisingInsight: "建议重点核查内生性处理边界、样本外推条件及核心结论对关键控制变量的敏感性。",
        },
        deepAnalysis: {
          theoreticalLens: "请在阅读中重点梳理本文的「核心构念 → 中介/传导机制 → 结果变量」因果链条，并对照自身课题提炼可迁移变量。",
          identificationCheck: `当前识别方法标签：${parsedMeta.method || "待补充"}。核查重点：平行趋势 / 外生冲击排他性 / 替代性解释排除。`,
          qualityScores: [
            { dim: "理论新颖性", score: "4/5", note: "聚焦前沿问题，具备明确理论切入点" },
            { dim: "识别与方法严谨度", score: "4/5", note: "方法路径清晰（可在精读时补充检验细节）" },
            { dim: "现实与政策穿透力", score: "4/5", note: "对经管/教育实践与政策制定具有启发意义" },
            { dim: "图表表达与可视化", score: figures.length ? "4.5/5" : "3.5/5", note: figures.length ? `已自动提取 ${figures.length} 张关键图表与像素级色卡` : "正文以表格与文字为主" },
            { dim: "与我研究的对接价值", score: "4/5", note: "可借鉴其引言破题结构、指标测度与图表配色" },
          ],
          strengths: [
            "问题意识紧扣现实痛点，摘要与引言结构紧凑。",
            figures.length ? `包含 ${figures.length} 张信息密度较高的核心图表，色卡与版式可直接沉淀学习。` : "论证结构规整，适合作为文献综述对标样本。",
            minedPhrases.length ? `已自动提炼 ${minedPhrases.length} 条可复用学术句式模板。` : "学术表达克制规范，适合积累顶刊过渡句式。",
          ],
          extensions: [
            "将本文的核心机制或指标测度迁移到自己的研究样本与政策情境中做对比验证。",
            "检查本文在异质性分组或动态演化维度上尚未充分展开的边界条件，作为后续切入点。",
          ],
        },
        figureNotes: (figures || []).map((f, idx) => ({
          index: idx + 1,
          chartType: /模型|框架|路径|架构|framework|architecture/i.test(f.caption || "") ? "理论框架 / 机制路径图" : "实证结果 / 统计可视化图",
          designTakeaway: (f.palette || []).length
            ? `主辅色聚焦 ${(f.palette || []).slice(0, 3).map((c) => `${c.hex}(${c.pct}%)`).join(" / ")}，留白与层级清晰，适合科研顶刊排版。`
            : "线条清晰克制、结构对齐工整，适合学术论文直接对标学习。",
          reuseTip: "可直接复制下方自动提取的 Matplotlib 配色数组，在 Python 科研绘图中复刻同款低饱和高级质感。",
        })),
        phrases: minedPhrases,
      },
    };
  }

  /* 12. Smart Notebook Document Clustering (LLM + instant zero-config local rules) */
  async suggestDocClusters(docs = [], notebookName = "") {
    const cleanDocs = (docs || []).filter((d) => d && d.id && d.content);
    if (!cleanDocs.length) return { source: "local", groups: [] };

    if (this.isConfigured() && cleanDocs.length >= 2) {
      const compactList = cleanDocs.slice(0, 80).map((d, idx) => `${idx + 1}. [${d.id}] ${d.content}`).join("\n");
      const raw = await this.callLLM(
        `你是知识库整理专家。请将用户的思源笔记按主题归类为 2-6 个清晰、简洁的中文笔记本/合集名称（每个名称 3-10 字，避免“其他”过多）。严格返回 JSON：{"groups":[{"name":"分组名","docIds":["id1","id2"]}]}。每篇文档最多归入一个分组，只包含输入中存在的 docId。`,
        `当前笔记本：${notebookName || "未命名"}\n待归类文档列表：\n${compactList}`
      );
      const parsed = safeParseJson(raw);
      if (Array.isArray(parsed?.groups) && parsed.groups.length) {
        const byId = new Map(cleanDocs.map((d) => [d.id, d]));
        const used = new Set();
        const groups = [];
        for (const g of parsed.groups) {
          const name = String(g.name || "").trim().slice(0, 18);
          const members = [];
          for (const id of Array.isArray(g.docIds) ? g.docIds : []) {
            if (byId.has(id) && !used.has(id)) {
              used.add(id);
              members.push(byId.get(id));
            }
          }
          if (name && members.length) groups.push({ name, docs: members });
        }
        const leftovers = cleanDocs.filter((d) => !used.has(d.id));
        if (leftovers.length) {
          groups.push({ name: `${notebookName ? `${notebookName}·` : ""}其他笔记`, docs: leftovers });
        }
        if (groups.length) return { source: "ai", groups };
      }
    }

    return { source: "local", groups: localClusterNotebookDocs(cleanDocs, notebookName) };
  }
}

export function localClusterNotebookDocs(docs = [], notebookName = "") {
  const rules = [
    { name: "AI 实战练手", re: /AI\s*练手|练手\s*\d+|实战|fork|工作台设计|综合项目|实操/i },
    { name: "期末考核与试卷", re: /期末|试卷|考试|测试卷|作业提交|评分|考核|答辩|期中/i },
    { name: "科普与工具指南", re: /科普|扫盲|词条|速查|指南|用法|教程|Gitee|Git|MCP|Skill|环境|安装|配置/i },
    { name: "课堂讲义与通知", re: /第[一二三四五六七八九十\d]+[讲节课次章]|上课内容|课前|课后|必做通知|课件|讲义|课堂|教学大纲/i },
    { name: "论文与实证研究", re: /论文|文献|实证|回归|模型|检验|GARCH|DID|工具变量|稳健性|审稿|摘要|中介|调节/i },
    { name: "科研课题与申报", re: /课题|基金|社科|申报|开题|预算|结题|汇报|立项|方案/i },
    { name: "公众号与内容创作", re: /公众号|小红书|推文|贴图|封面|选题|爆款|写作|文案/i },
  ];

  const buckets = new Map();
  const leftovers = [];

  for (const doc of docs || []) {
    const title = String(doc.content || "").trim();
    let matchedName = "";
    for (const r of rules) {
      if (r.re.test(title)) {
        matchedName = r.name;
        break;
      }
    }
    if (matchedName) {
      if (!buckets.has(matchedName)) buckets.set(matchedName, []);
      buckets.get(matchedName).push(doc);
    } else {
      leftovers.push(doc);
    }
  }

  // Try grouping remaining docs by shared prefix (e.g. "Python：xxx", "【实验】xxx")
  const prefixMap = new Map();
  const stillUnmatched = [];
  for (const doc of leftovers) {
    const title = String(doc.content || "").trim();
    const pm = title.match(/^(?:【([^】]{2,8})】|([^\s:：\-—/]{2,7})[:：\-—])/);
    const key = pm ? (pm[1] || pm[2] || "").trim() : "";
    if (key) {
      if (!prefixMap.has(key)) prefixMap.set(key, []);
      prefixMap.get(key).push(doc);
    } else {
      stillUnmatched.push(doc);
    }
  }
  for (const [k, arr] of prefixMap.entries()) {
    if (arr.length >= 2) {
      buckets.set(`${k}专题`, arr);
    } else {
      stillUnmatched.push(...arr);
    }
  }

  if (stillUnmatched.length) {
    const fallbackName = buckets.size ? `${notebookName ? `${notebookName}·` : ""}其他整理` : `${notebookName || "精选"}笔记合集`;
    buckets.set(fallbackName, stillUnmatched);
  }

  return [...buckets.entries()]
    .map(([name, groupDocs]) => ({ name, docs: groupDocs }))
    .sort((a, b) => b.docs.length - a.docs.length);
}

export function buildDeepReadSiYuanMarkdown({ meta = {}, analysis = {}, figures = [], annotations = [], source = "local" } = {}) {
  const qr = analysis.quickRead || {};
  const da = analysis.deepAnalysis || {};
  const figNotes = analysis.figureNotes || [];
  const phrases = analysis.phrases || [];

  const lines = [
    `> [!info] 📚 论文深度精读卡 · ${meta.journal || "学术文献"} ${meta.year || ""}`,
    `> - **作者**：${meta.authors || "待补"}`,
    `> - **核心方法**：${analysis.method || meta.method || "待补"}`,
    `> - **一句话结论**：${analysis.takeaway || "—"}`,
    meta.zoteroUri ? `> - **Zotero 原文直达**：[在 Zotero 中打开并高亮 PDF](${meta.zoteroUri})` : null,
    `> - **精读引擎**：${source === "ai" ? "✨ AI 深度学术精读（paper-reading-companion × 图表配色 × 句式库）" : "⚡ 本地结构化精读 + PyMuPDF 真实裁图与像素色卡（配置 AI Key 可进一步深度剖析）"}`,
    ``,
    `## 一、一页纸核心拆解（Quick Read）`,
    ``,
    `- **研究问题**：${qr.researchQuestion || "—"}`,
    `- **边际贡献（凭什么能发表）**：${qr.contribution || "—"}`,
    `- **数据与方法摘要**：${qr.methodSummary || "—"}`,
    `- **核心发现**：`,
    ...(Array.isArray(qr.keyFindings) ? qr.keyFindings.map((f) => `  - ${f}`) : [`  - ${qr.keyFindings || "—"}`]),
    `- **值得警惕的细节 / 边界条件**：${qr.surprisingInsight || "—"}`,
    ``,
    `## 二、深度论证与审稿人五维评估`,
    ``,
    `- **理论框架与传导链**：${da.theoreticalLens || "—"}`,
    `- **因果识别与稳健性核查**：${da.identificationCheck || "—"}`,
    ``,
  ].filter((x) => x !== null);

  if (Array.isArray(da.qualityScores) && da.qualityScores.length) {
    lines.push(`| 评估维度 | 评分 | 审稿视角简评 |`, `| --- | :---: | --- |`);
    da.qualityScores.forEach((q) => {
      lines.push(`| ${q.dim} | **${q.score}** | ${q.note} |`);
    });
    lines.push(``);
  }

  if (Array.isArray(da.strengths) && da.strengths.length) {
    lines.push(`### 最值得学习的亮点`);
    da.strengths.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
    lines.push(``);
  }

  if (Array.isArray(da.extensions) && da.extensions.length) {
    lines.push(`### 可延伸与改进的研究切入点`);
    da.extensions.forEach((e, i) => lines.push(`${i + 1}. ${e}`));
    lines.push(``);
  }

  /* Section 3: Extracted Figures + Pixel-Level HEX Palette & Matplotlib Code */
  lines.push(`## 三、高颜值图表拆解与像素级配色色卡`);
  lines.push(``);
  if (!figures.length) {
    lines.push(`> 本文未自动检测到独立图表（或无本地 PDF 附件），可在「文献阅读 → Zotero 文献库」重新关联 PDF 提取。`, ``);
  } else {
    figures.forEach((fig, idx) => {
      const note = figNotes.find((n) => Number(n.index) === idx + 1) || figNotes[idx] || {};
      lines.push(`### 图 ${idx + 1}（第 ${fig.page || "?"} 页）：${fig.caption || fig.fileName || "核心图表"}`);
      lines.push(``);
      if (fig.assetPath) {
        lines.push(`![${fig.caption || `Figure ${idx + 1}`}](${fig.assetPath})`, ``);
      }
      if (note.chartType || note.designTakeaway) {
        lines.push(`- **图表类型**：${note.chartType || "学术图表"}`);
        if (note.designTakeaway) lines.push(`- **构图与视觉亮点**：${note.designTakeaway}`);
        if (note.reuseTip) lines.push(`- **复刻迁移建议**：${note.reuseTip}`);
        lines.push(``);
      }
      if (Array.isArray(fig.palette) && fig.palette.length) {
        lines.push(`| 视觉角色 | HEX 色值 | 前景像素占比 |`, `| --- | :---: | :---: |`);
        fig.palette.forEach((c) => {
          lines.push(`| ${c.role || "Palette"} | \`${c.hex}\` | ${c.pct}% |`);
        });
        const hexArr = fig.palette.map((c) => `"${c.hex}"`).join(", ");
        lines.push(
          ``,
          "```python",
          `# 图 ${idx + 1} 像素级提取色卡（可直接粘贴用于 Matplotlib / Seaborn 科研绘图）`,
          `PALETTE_FIG${idx + 1} = [${hexArr}]`,
          "```",
          ``
        );
      }
    });
  }

  /* Section 4: Reusable Academic Sentence & Phrasebank */
  lines.push(`## 四、可复用顶刊学术句式库`);
  lines.push(``);
  if (!phrases.length) {
    lines.push(`> 暂未提取到可复用句式，可在下方手动摘录本篇最打动你的引言与讨论表达。`, ``);
  } else {
    phrases.forEach((p, idx) => {
      lines.push(`### ${idx + 1}. 【${p.categoryLabel || "学术句式"}】`);
      lines.push(`> **原句摘录**：${p.sentence}`);
      if (p.template && p.template !== p.sentence) {
        lines.push(`- **可复用写作模板**：${p.template}`);
      }
      if (p.whyGood) {
        lines.push(`- **修辞与结构亮点**：${p.whyGood}`);
      }
      lines.push(``);
    });
  }

  if (annotations.length) {
    lines.push(`## 五、来自 Zotero 的原始高亮与批注`, ``);
    annotations.forEach((a) => {
      lines.push(`- **p.${a.page || "?"}**：${a.text}${a.comment ? ` —— *${a.comment}*` : ""}`);
    });
    lines.push(``);
  }

  return lines.join("\n");
}
