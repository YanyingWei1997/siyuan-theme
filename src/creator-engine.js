/* Creator Studio Engine — Zero-Dependency WeChat & Xiaohongshu Publishing Pipeline
   - Direct SiYuan Markdown cleanup & smart card pagination (max 18 cards, varied editorial layouts)
   - True 1080x1440 (3:4 Xiaohongshu) & 1800x766 / 1080x1080 (WeChat Cover) Retina Canvas PNG renderer
   - 100% Inline-Styled WeChat Official Account Rich-Text HTML renderer (with automatic footnote links)
   - Zero-dependency pure-JS standard ZIP (STORE + CRC32) packer for 1-click multi-card batch download */

export const CREATOR_THEMES = {
  "404-editorial": {
    key: "404-editorial",
    label: "404NotBoring 极简白",
    desc: "纯粹白底 #FFFFFF + 深海藏青 #1C314A + 暖铜金 #B57628（1:1 还原你的公众号与贴图风格）",
    isDark: false,
    editorialMinimal: true,
    noGrid: true,
    bg: "#FFFFFF",
    bgAlt: "#F5F7FA",
    surface: "#FDF4E6",
    darkBg: "#16212E",
    darkInk: "#F6F4EE",
    ink: "#1C314A",
    bodyInk: "#2C3540",
    muted: "#7A8694",
    accent: "#065279",
    gold: "#B57628",
    red: "#C84B4B",
    rule: "#EAECEF",
    coverBorder: "#B57628",
    gridLine: "transparent",
    pillBg: "#FDF4E6",
    pillInk: "#9B6E23",
    quoteBg: "#FDF4E6",
    wxBg: "#ffffff",
    wxAccent: "#065279",
    wxHighlight: "#fbc024",
    wxTint: "#f7f5f2",
  },
  "ying-brand": {
    key: "ying-brand",
    label: "暖米靛蓝",
    desc: "暖米纸面 #F6E4C8 + 深靛蓝 #065279 + 琥珀金 #FBC024",
    isDark: false,
    noGrid: true,
    bg: "#F6E4C8",
    bgAlt: "#FFF6E5",
    surface: "#FFFDF7",
    darkBg: "#090304",
    darkInk: "#F6E4C8",
    ink: "#065279",
    bodyInk: "#153D52",
    muted: "#5A6F79",
    accent: "#065279",
    gold: "#FBC024",
    red: "#E84A5F",
    rule: "rgba(6, 82, 121, 0.22)",
    coverBorder: "#FBC024",
    gridLine: "rgba(6, 82, 121, 0.055)",
    pillBg: "#065279",
    pillInk: "#F6E4C8",
    quoteBg: "#FFF8EA",
    wxBg: "#fffdf8",
    wxAccent: "#065279",
    wxHighlight: "#fbc024",
    wxTint: "#f7eedc",
  },
  "kami-paper": {
    key: "kami-paper",
    label: "Flexoki 暖石松青",
    desc: "暖棉纸 #FAF9F5 + 炭墨 #1C1B18 + 松烟青 #2F5D50",
    isDark: false,
    noGrid: true,
    bg: "#FAF9F5",
    bgAlt: "#F2EFE8",
    surface: "#FFFFFF",
    darkBg: "#1C1B18",
    darkInk: "#F3F1EA",
    ink: "#1C1B18",
    bodyInk: "#36342F",
    muted: "#706D65",
    accent: "#2F5D50",
    gold: "#B88A3B",
    red: "#A93F3F",
    rule: "rgba(28, 27, 24, 0.14)",
    coverBorder: "#2F5D50",
    gridLine: "rgba(28, 27, 24, 0.038)",
    pillBg: "#2F5D50",
    pillInk: "#FAF9F5",
    quoteBg: "#F2EFE8",
    wxBg: "#faf9f5",
    wxAccent: "#2f5d50",
    wxHighlight: "#b88a3b",
    wxTint: "#f2efe8",
  },
  "warm-oat": {
    key: "warm-oat",
    label: "燕麦拿铁画册",
    desc: "燕麦奶咖 #F5EFE6 + 浓缩棕 #382B24 + 焦糖铜 #9E6334",
    isDark: false,
    noGrid: true,
    bg: "#F5EFE6",
    bgAlt: "#EFE6D8",
    surface: "#FFFDF9",
    darkBg: "#261E19",
    darkInk: "#F5EFE6",
    ink: "#382B24",
    bodyInk: "#4E3E35",
    muted: "#847267",
    accent: "#9E6334",
    gold: "#C98B4B",
    red: "#B54944",
    rule: "rgba(56, 43, 36, 0.16)",
    coverBorder: "#9E6334",
    gridLine: "rgba(56, 43, 36, 0.04)",
    pillBg: "#382B24",
    pillInk: "#F5EFE6",
    quoteBg: "#F0E7D8",
    wxBg: "#fffdf9",
    wxAccent: "#8b5429",
    wxHighlight: "#c98b4b",
    wxTint: "#f5efe6",
  },
  "morandi-sage": {
    key: "morandi-sage",
    label: "莫兰迪烟青",
    desc: "薄雾灰绿 #EDF2EE + 深松墨 #1E322B + 雾松绿 #4A7563",
    isDark: false,
    noGrid: true,
    bg: "#EDF2EE",
    bgAlt: "#E3ECE6",
    surface: "#FBFDFB",
    darkBg: "#192621",
    darkInk: "#EDF2EE",
    ink: "#1E322B",
    bodyInk: "#344C43",
    muted: "#647B71",
    accent: "#4A7563",
    gold: "#B8934A",
    red: "#B04E52",
    rule: "rgba(30, 50, 43, 0.16)",
    coverBorder: "#4A7563",
    gridLine: "rgba(30, 50, 43, 0.04)",
    pillBg: "#34594B",
    pillInk: "#F4F8F5",
    quoteBg: "#E6EFE9",
    wxBg: "#fbfdfb",
    wxAccent: "#34594b",
    wxHighlight: "#b8934a",
    wxTint: "#edf2ee",
  },
  "swiss-minimal": {
    key: "swiss-minimal",
    label: "瑞士极简白蓝",
    desc: "纯粹雪白 #FFFFFF + 炭黑 #141414 + 克莱因蓝 #1D4ED8",
    isDark: false,
    noGrid: true,
    bg: "#FFFFFF",
    bgAlt: "#F4F6FA",
    surface: "#F9FAFB",
    darkBg: "#111827",
    darkInk: "#F9FAFB",
    ink: "#111827",
    bodyInk: "#374151",
    muted: "#6B7280",
    accent: "#1D4ED8",
    gold: "#1D4ED8",
    red: "#DC2626",
    rule: "rgba(17, 24, 39, 0.13)",
    coverBorder: "#1D4ED8",
    gridLine: "rgba(17, 24, 39, 0.038)",
    pillBg: "#1D4ED8",
    pillInk: "#FFFFFF",
    quoteBg: "#EFF4FF",
    wxBg: "#ffffff",
    wxAccent: "#1d4ed8",
    wxHighlight: "#3b82f6",
    wxTint: "#eff4ff",
  },
  "terracotta-rose": {
    key: "terracotta-rose",
    label: "豆沙陶土杂志",
    desc: "暖杏陶纸 #F9F1EC + 深栗褐 #3B2323 + 干枯玫瑰 #A44A4C",
    isDark: false,
    noGrid: true,
    bg: "#F9F1EC",
    bgAlt: "#F3E5DF",
    surface: "#FFFDFB",
    darkBg: "#2B1B1B",
    darkInk: "#F9F1EC",
    ink: "#3B2323",
    bodyInk: "#573939",
    muted: "#8A6D6D",
    accent: "#A44A4C",
    gold: "#C88A56",
    red: "#B83B3E",
    rule: "rgba(59, 35, 35, 0.16)",
    coverBorder: "#A44A4C",
    gridLine: "rgba(59, 35, 35, 0.04)",
    pillBg: "#8F3D40",
    pillInk: "#FFF9F6",
    quoteBg: "#F5E9E4",
    wxBg: "#fffdfb",
    wxAccent: "#8f3d40",
    wxHighlight: "#c88a56",
    wxTint: "#f9f1ec",
  },
  "dark-scholar": {
    key: "dark-scholar",
    label: "深炭学术黑板",
    desc: "深炭黑板 #14181F + 暖象牙白 + 琥珀金点亮",
    isDark: true,
    bg: "#14181F",
    bgAlt: "#1B222C",
    surface: "#1E2530",
    darkBg: "#0C0F14",
    darkInk: "#F4EFE4",
    ink: "#F4EFE4",
    bodyInk: "#D8D4C9",
    muted: "#95A1B0",
    accent: "#FBC024",
    gold: "#FBC024",
    red: "#F26B7A",
    rule: "rgba(244, 239, 228, 0.16)",
    coverBorder: "#FBC024",
    gridLine: "rgba(255, 255, 255, 0.04)",
    pillBg: "#FBC024",
    pillInk: "#14181F",
    quoteBg: "#1E2633",
    wxBg: "#ffffff",
    wxAccent: "#1f3d56",
    wxHighlight: "#e6a817",
    wxTint: "#f1f4f7",
  },
  "midnight-ink": {
    key: "midnight-ink",
    label: "午夜靛蓝研报",
    desc: "深海靛黑 #0F1D2C + 冰白文字 + 冰青点缀 #52B2BF",
    isDark: true,
    bg: "#0F1D2C",
    bgAlt: "#16293D",
    surface: "#1A2E44",
    darkBg: "#0A141F",
    darkInk: "#EDF3F7",
    ink: "#EDF3F7",
    bodyInk: "#CBD8E3",
    muted: "#87A1B8",
    accent: "#52B2BF",
    gold: "#52B2BF",
    red: "#EE727A",
    rule: "rgba(237, 243, 247, 0.16)",
    coverBorder: "#52B2BF",
    gridLine: "rgba(255, 255, 255, 0.04)",
    pillBg: "#52B2BF",
    pillInk: "#0A141F",
    quoteBg: "#172A3E",
    wxBg: "#ffffff",
    wxAccent: "#163b56",
    wxHighlight: "#52b2bf",
    wxTint: "#edf4f7",
  },
};

export const XHS_LAYOUT_OPTIONS = [
  { key: "points", label: "要点卡片" },
  { key: "steps", label: "大号步骤" },
  { key: "table", label: "数据表格" },
  { key: "keynote", label: "手绘批注" },
  { key: "dark", label: "深色强调" },
  { key: "quote", label: "金句洞察" },
  { key: "compare", label: "对照清单" },
];

export function cleanSiYuanMarkdown(raw = "") {
  let txt = String(raw || "").replace(/\r\n/g, "\n");
  // Strip YAML frontmatter if present
  txt = txt.replace(/^---\n[\s\S]*?\n---\n+/, "");
  // Strip SiYuan block IAL lines or trailing IAL attributes {: id="..." ...}
  txt = txt.replace(/^\s*\{:[^}\n]+\}\s*$/gm, "");
  txt = txt.replace(/\s*\{:[^}\n]*id="[^"]+"[^}\n]*\}/g, "");
  // Convert SiYuan block refs ((id "Title")) -> Title
  txt = txt.replace(/\(\([0-9a-zA-Z-]{10,}\s+["']([^"']+)["']\)\)/g, "$1");
  // Convert GitHub/SiYuan callout markers `> [!tip] Title` -> `> Title`
  txt = txt.replace(/^>\s*\[!(?:info|tip|note|warning|important|caution|abstract|summary|question|quote)\]\s*/gim, "> ");
  // Strip inline HTML break/span/kbd tags while preserving text
  txt = txt.replace(/<br\s*\/?>/gi, "\n");
  txt = txt.replace(/<\/?(?:span|kbd|mark|u|sup|sub|font|div|p|center|small)[^>]*>/gi, "");
  // Strip zero-width spaces
  txt = txt.replace(/\u200B/g, "");
  return txt.trim();
}

function stripInlineMdForCanvas(str = "") {
  return String(str || "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/==([^=]+)==/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/^>\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function plainTitleFromBracketed(str = "") {
  return stripInlineMdForCanvas(str)
    .replace(/【([^】]+)】\s*([：:])?/g, (_, kw, colon) => `${kw}${colon || "："}`)
    .replace(/[：:]\s*$/, "")
    .trim();
}

function pickCoverHighlight(title = "") {
  const clean = stripInlineMdForCanvas(title).replace(/^#\s*/, "").trim();
  if (!clean) return { main: "把复杂问题讲透", highlight: "干货笔记" };
  // Respect explicit 【...】 marker
  const explicit = clean.match(/【([^】]+)】/);
  if (explicit) {
    return { main: clean, highlight: explicit[1] };
  }
  // If colon/dash exists, highlight the punchier front or back phrase
  const sep = clean.match(/^(.{2,14})[：:｜|—-]\s*(.+)$/);
  if (sep) {
    return { main: `【${sep[1].trim()}】${sep[2].trim()}`, highlight: sep[1].trim() };
  }
  return { main: clean, highlight: "" };
}

function inferHashtags(title = "", md = "") {
  const hay = `${title} ${md}`.toLowerCase();
  const tags = [];
  const rules = [
    [/python|pandas|代码|编程|工作流/, ["#Python学习", "#数据分析", "#效率工具"]],
    [/ai|大模型|claude|gpt|prompt|skill|mcp|智能体/, ["#AI实战", "#AI工具", "#效率提升"]],
    [/论文|实证|did|中介效应|调节效应|回归|计量|期刊|学术|博士|申博/, ["#论文写作", "#学术干货", "#计量经济学", "#科研日常"]],
    [/基金|经费|课题|报销|社科|教改/, ["#科研项目管理", "#高校教师日常"]],
    [/金融|银行|经济|碳排放|通道|贸易/, ["#金融科技", "#经济学研究"]],
    [/教学|课程|期末|作业|讲义|学生/, ["#高校教学", "#备课日常"]],
  ];
  for (const [re, list] of rules) {
    if (re.test(hay)) tags.push(...list);
  }
  tags.push("#思源笔记", "#知识管理", "#干货分享");
  return [...new Set(tags)].slice(0, 7);
}

function isTableSeparatorLine(line = "") {
  const t = String(line || "").trim();
  return t.includes("|") && /^\|?[\s:-]+(\|[\s:-]+)+\|?$/.test(t);
}

function splitTableRowCells(line = "") {
  return String(line || "")
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => stripInlineMdForCanvas(c));
}

export function parsePipeTextToTable(pipeText = "") {
  const rawLines = String(pipeText || "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !isTableSeparatorLine(l));
  if (!rawLines.length) return { headers: [], rows: [] };
  const headers = splitTableRowCells(rawLines[0]);
  const colLen = Math.max(1, headers.length);
  const rows = rawLines.slice(1).map((ln) => {
    const cells = splitTableRowCells(ln);
    while (cells.length < colLen) cells.push("");
    return cells.slice(0, colLen);
  });
  return { headers, rows };
}

export function tableDataToPipeText(tableData) {
  if (!tableData || !Array.isArray(tableData.headers) || !tableData.headers.length) return "";
  const lines = [tableData.headers.join(" | ")];
  (tableData.rows || []).forEach((r) => lines.push((r || []).join(" | ")));
  return lines.join("\n");
}

function parseTableAt(lines, startIdx) {
  if (startIdx + 1 >= lines.length) return null;
  const headerLine = (lines[startIdx] || "").trim();
  const sepLine = (lines[startIdx + 1] || "").trim();
  if (!headerLine.includes("|") || !isTableSeparatorLine(sepLine)) return null;

  const headers = splitTableRowCells(headerLine);
  if (headers.length < 2) return null;

  const rows = [];
  let idx = startIdx + 2;
  while (idx < lines.length) {
    const cur = (lines[idx] || "").trim();
    if (!cur || !cur.includes("|") || /^#{1,6}\s/.test(cur)) break;
    if (!isTableSeparatorLine(cur)) {
      const cells = splitTableRowCells(cur);
      while (cells.length < headers.length) cells.push("");
      rows.push(cells.slice(0, headers.length));
    }
    idx++;
  }
  return { tableData: { headers, rows }, nextIdx: idx };
}

function isWeChatCtaFluff(text = "") {
  const s = String(text || "").trim();
  if (!s) return true;
  return /^(?:如果这篇对你有用|觉得有帮助|欢迎点个.?在看|点个.?在看|点赞|关注我|评论区说说|评论区聊聊|转发给|一键三连|往期推荐|点击阅读原文)/.test(s) ||
    (/(?:在看|点赞|转发|收藏|关注)/.test(s) && /评论区|朋友|下期|欢迎/.test(s) && s.length < 90);
}

function isBareResourceChunk(chunk) {
  if (!chunk || chunk.tableData) return false;
  const items = chunk.bullets || [];
  if (!items.length || items.length > 3) return false;
  return items.every((b) => /https?:\/\/|github\.com|arxiv\.org/i.test(b) || isWeChatCtaFluff(b));
}

export function parseMarkdownToXhsDeck(docTitle = "", rawMarkdown = "", { authorName = "创作者", authorBio = "教学 · 科研 · AI 效率方法论" } = {}) {
  const md = cleanSiYuanMarkdown(rawMarkdown);
  const lines = md.split("\n");

  // Extract H1 if title wasn't provided
  let title = (docTitle || "").trim();
  const bodyLines = [];
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (!title && /^#\s+(.+)/.test(ln)) {
      title = ln.replace(/^#\s+/, "").trim();
      continue;
    }
    if (i === 0 && /^#\s+(.+)/.test(ln) && stripInlineMdForCanvas(ln.replace(/^#\s+/, "")) === stripInlineMdForCanvas(title)) {
      continue;
    }
    bodyLines.push(ln);
  }
  if (!title) title = "一篇值得收藏的方法论笔记";

  const bodyText = bodyLines.join("\n").trim();

  // Check for explicit manual horizontal rule separators (---)
  const hasManualSplits = /\n\s*---+\s*\n/.test(bodyText);
  const rawChunks = [];

  const pushTableChunks = (heading, tableData, quoteText = "") => {
    const maxRowsPerCard = 6;
    const allRows = tableData.rows || [];
    if (allRows.length <= maxRowsPerCard) {
      rawChunks.push({ heading: heading || "数据与方案对比", bullets: [], quoteText, tableData });
      return;
    }
    for (let r = 0; r < allRows.length; r += maxRowsPerCard) {
      const slice = allRows.slice(r, r + maxRowsPerCard);
      const suffix = r === 0 ? "" : `（续 ${Math.floor(r / maxRowsPerCard) + 1}）`;
      rawChunks.push({
        heading: `${heading || "数据与方案对比"}${suffix}`,
        bullets: [],
        quoteText: r + maxRowsPerCard >= allRows.length ? quoteText : "",
        tableData: { headers: tableData.headers, rows: slice },
      });
    }
  };

  if (hasManualSplits) {
    const segs = bodyText.split(/\n\s*---+\s*\n/).map((s) => s.trim()).filter(Boolean);
    segs.forEach((seg, idx) => {
      const segLines = seg.split("\n");
      let heading = `要点 ${idx + 1}`;
      const bullets = [];
      let quoteText = "";
      let foundTable = null;
      for (let li = 0; li < segLines.length; li++) {
        const l = segLines[li].trim();
        if (!l) continue;
        const tbl = parseTableAt(segLines, li);
        if (tbl) {
          foundTable = tbl.tableData;
          li = tbl.nextIdx - 1;
          continue;
        }
        if (/^#{1,4}\s+/.test(l) && heading === `要点 ${idx + 1}`) {
          heading = stripInlineMdForCanvas(l.replace(/^#{1,4}\s+/, ""));
        } else if (/^>\s*/.test(l)) {
          quoteText += (quoteText ? " " : "") + stripInlineMdForCanvas(l);
        } else if (/^([-*+]|\d+\.)\s+/.test(l)) {
          const t = stripInlineMdForCanvas(l.replace(/^([-*+]|\d+\.)\s+/, ""));
          if (t) bullets.push(t);
        } else if (!/^```/.test(l)) {
          const t = stripInlineMdForCanvas(l.replace(/^#{1,6}\s+/, ""));
          if (t) bullets.push(t);
        }
      }
      if (foundTable) pushTableChunks(heading, foundTable, quoteText || bullets[0] || "");
      else rawChunks.push({ heading, bullets, quoteText, tableData: null });
    });
  } else {
    // Auto-slice by headings (H2/H3), tables, and density (max ~4 concise points per card)
    let cur = { heading: "", bullets: [], quoteText: "", tableData: null };
    let inCode = false;
    const flush = () => {
      if (cur.heading || cur.bullets.length || cur.quoteText || cur.tableData) {
        rawChunks.push({ ...cur, bullets: [...cur.bullets] });
      }
      cur = { heading: "", bullets: [], quoteText: "", tableData: null };
    };

    for (let li = 0; li < bodyLines.length; li++) {
      const l = bodyLines[li].trim();
      if (/^```/.test(l)) {
        inCode = !inCode;
        continue;
      }
      if (inCode || !l) continue;

      // Detect Markdown Table natively -> dedicated Table Card!
      const tbl = parseTableAt(bodyLines, li);
      if (tbl) {
        const tblHeading = cur.heading || "对比一览表";
        const tblQuote = cur.bullets.length ? "" : cur.quoteText;
        if (cur.bullets.length) {
          flush();
        } else {
          cur = { heading: "", bullets: [], quoteText: "", tableData: null };
        }
        pushTableChunks(tblHeading, tbl.tableData, tblQuote);
        li = tbl.nextIdx - 1;
        continue;
      }

      if (/^#{1,3}\s+/.test(l)) {
        flush();
        cur.heading = stripInlineMdForCanvas(l.replace(/^#{1,3}\s+/, ""));
        continue;
      }
      if (/^>\s*/.test(l)) {
        const qt = stripInlineMdForCanvas(l);
        if (qt) cur.quoteText = cur.quoteText ? `${cur.quoteText} ${qt}` : qt;
        continue;
      }
      const cleaned = stripInlineMdForCanvas(l.replace(/^([-*+]|\d+\.)\s+/, ""));
      if (!cleaned) continue;

      // Split overly long paragraph cleanly by sentences if > 110 chars
      if (cleaned.length > 115) {
        const sents = cleaned.split(/(?<=[。！？；])/).map((x) => x.trim()).filter(Boolean);
        let buf = "";
        for (const s of sents) {
          if ((buf + s).length > 88 && buf) {
            cur.bullets.push(buf);
            buf = s;
          } else {
            buf += s;
          }
        }
        if (buf) cur.bullets.push(buf);
      } else {
        cur.bullets.push(cleaned);
      }

      if (cur.bullets.length >= 4) {
        const prevHeading = cur.heading;
        flush();
        cur.heading = prevHeading ? `${prevHeading}（续）` : "";
      }
    }
    flush();
  }

  // Filter trailing WeChat CTA fluff & merge standalone resource-link chunks into previous card takeaway / outro
  let trailingResourceNote = "";
  const cleanedChunks = [];
  for (const ch of rawChunks) {
    const cleanBullets = (ch.bullets || []).filter((b) => !isWeChatCtaFluff(b));
    const cleanQuote = isWeChatCtaFluff(ch.quoteText) ? "" : (ch.quoteText || "");
    const nextCh = { ...ch, bullets: cleanBullets, quoteText: cleanQuote };
    if (!nextCh.tableData && !nextCh.bullets.length && !nextCh.quoteText) continue;
    if (isBareResourceChunk(nextCh) && cleanedChunks.length > 0) {
      trailingResourceNote = nextCh.bullets.join(" ｜ ").slice(0, 90);
      continue;
    }
    cleanedChunks.push(nextCh);
  }

  // Enforce Xiaohongshu card budget (1 cover + up to 15 content + 1 outro <= 18)
  const contentChunks = (cleanedChunks.length ? cleanedChunks : rawChunks).slice(0, 15);
  if (!contentChunks.length) {
    contentChunks.push({
      heading: "核心要点提炼",
      bullets: ["在左侧选择思源笔记或粘贴正文，即可自动拆分生成 1080×1440 小红书贴图卡片。"],
      quoteText: "支持手动输入 --- 分页，或点「AI 改写贴图」按重点自动提炼。",
    });
  }

  // Pick subtitle from first quote or first bullet (cleanly trimmed at natural clause)
  const firstPreview = contentChunks[0]?.quoteText || contentChunks[0]?.bullets?.[0] || "核心要点与实操拆解";
  const coverSubtitle = firstPreview.length > 36 ? `${firstPreview.slice(0, 34).replace(/[，、：:]$/, "")}…` : firstPreview;
  const coverInfo = pickCoverHighlight(title);
  const coverHighlights = contentChunks
    .map((ch) => (ch.heading && !/^要点\s*\d+$/.test(ch.heading) ? ch.heading : ch.bullets?.[0] || ""))
    .filter(Boolean)
    .slice(0, 2);

  // Alternate editorial layouts so consecutive cards stay visually varied
  const layoutCycle = ["steps", "points", "dark", "compare", "quote"];
  const cards = [
    {
      id: "card-cover",
      type: "cover",
      layout: "cover",
      badge: "笔记卡片",
      heading: coverInfo.main,
      subtitle: coverSubtitle,
      bullets: coverHighlights,
      takeaway: coverHighlights.join(" · "),
    },
  ];

  contentChunks.forEach((chunk, idx) => {
    let layout = layoutCycle[idx % layoutCycle.length];
    if (chunk.tableData && chunk.tableData.headers?.length >= 2) layout = "table";
    else if (chunk.quoteText && chunk.bullets.length <= 1) layout = "quote";
    else if (chunk.bullets.length >= 3 && layout === "quote") layout = "points";

    cards.push({
      id: `card-${idx + 1}`,
      type: "content",
      layout,
      badge: `PART ${String(idx + 1).padStart(2, "0")}`,
      heading: chunk.heading || `核心拆解 ${idx + 1}`,
      subtitle: "",
      bullets: (chunk.bullets || []).slice(0, 5),
      tableData: chunk.tableData || null,
      takeaway: chunk.quoteText || "",
    });
  });

  const outroQuote =
    contentChunks[contentChunks.length - 1]?.quoteText ||
    "把每一次研究与实践沉淀下来，复利会替你说话。";

  cards.push({
    id: "card-outro",
    type: "outro",
    layout: "outro",
    badge: "总结与关注",
    heading: outroQuote,
    subtitle: `关注 ${authorName} · ${authorBio}`,
    bullets: [],
    takeaway: trailingResourceNote || "觉得有帮助欢迎点赞收藏，评论区交流你的做法",
  });

  const hashtags = inferHashtags(title, md);
  const captionLines = [
    `✨ ${stripInlineMdForCanvas(title)}`,
    ``,
    coverSubtitle,
    ``,
    ...contentChunks.slice(0, 4).map((c, i) => `${i + 1}️⃣ ${c.heading || c.bullets[0]?.slice(0, 24) || ""}`),
    ``,
    `📌 完整要点都整理在滑动卡片里了，建议先收藏慢慢看～`,
    ``,
    hashtags.join(" "),
  ];

  return {
    title: stripInlineMdForCanvas(title),
    coverSubtitle,
    cards,
    xhsCaption: captionLines.join("\n"),
    hashtags,
  };
}

/* ==========================================================================
   Retina Canvas Typography & Geometry Helpers (100% Offline, Crisp CJK)
   ========================================================================== */

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapMixedText(ctx, text, maxWidth, maxLines = 10) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const lines = [];
  let line = "";

  // Tokenize keeping English words intact (allowing clean breaks after hyphens/slashes) while splitting CJK individually
  const tokens = clean.match(/[A-Za-z0-9._%+]+[-/]?|\s+|./gu) || [];
  for (const tok of tokens) {
    if (!line && /^\s+$/.test(tok)) continue;
    const test = line + tok;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      if (line) {
        lines.push(line.trimEnd());
        if (lines.length >= maxLines) break;
      }
      if (ctx.measureText(tok).width > maxWidth) {
        // Hard break very long single Latin token
        let part = "";
        for (const ch of tok) {
          if (ctx.measureText(part + ch).width > maxWidth && part) {
            lines.push(part);
            if (lines.length >= maxLines) break;
            part = ch;
          } else {
            part += ch;
          }
        }
        line = part;
      } else {
        line = tok.trimStart();
      }
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line.trimEnd());
  } else if (line && lines.length === maxLines) {
    const last = lines[maxLines - 1];
    if (last && !last.endsWith("…")) {
      lines[maxLines - 1] = `${last.slice(0, Math.max(1, last.length - 1))}…`;
    }
  }
  return lines;
}

function drawSignatureBadge(ctx, x, y, { theme, authorName = "创作者", authorBio = "", avatarImg = null, isDark = false }) {
  const avatarR = 44;
  const cx = x + avatarR;
  const cy = y + avatarR;

  ctx.save();
  // Outer ring matching YING brand DNA (cream sticker rim + gold/accent ring)
  ctx.beginPath();
  ctx.arc(cx, cy, avatarR, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? theme.gold : "#FFF8EC";
  ctx.fill();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = theme.gold;
  ctx.stroke();

  if (avatarImg && avatarImg.complete && avatarImg.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, avatarR - 3, 0, Math.PI * 2);
    ctx.clip();
    const scale = Math.max((avatarR * 2) / avatarImg.naturalWidth, (avatarR * 2) / avatarImg.naturalHeight);
    const dw = avatarImg.naturalWidth * scale;
    const dh = avatarImg.naturalHeight * scale;
    ctx.drawImage(avatarImg, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, avatarR - 2, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? theme.gold : theme.pillBg;
    ctx.fill();
    ctx.fillStyle = isDark ? theme.darkBg : theme.pillInk;
    ctx.font = '700 34px "Inter Variable", Inter, "PingFang SC", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((authorName || "Y").slice(0, 1).toUpperCase(), cx, cy + 2);
  }

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = isDark ? theme.darkInk : theme.ink;
  ctx.font = '700 34px "Inter Variable", Inter, "PingFang SC", sans-serif';
  ctx.fillText(authorName || "创作者", x + avatarR * 2 + 24, y + 38);

  if (authorBio) {
    ctx.fillStyle = isDark ? "rgba(246,228,200,0.74)" : theme.muted;
    ctx.font = '500 24px "PingFang SC", "Noto Sans CJK SC", sans-serif';
    ctx.fillText(authorBio.slice(0, 26), x + avatarR * 2 + 24, y + 74);
  }
  ctx.restore();
}

function drawSubtleGrid(ctx, w, h, color, step = 44) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
}

/* ==========================================================================
   1080 x 1440 Xiaohongshu 3:4 Card Canvas Renderer
   ========================================================================== */

/* ===== 1:1 404NotBoring 极简白 Editorial Card Renderer (Matches published 404NotBoring slides) ===== */
function renderEditorialMinimalCard(ctx, card, { theme, pageIndex, totalPages, authorName, authorBio, avatarImg }) {
  const W = 1080;
  const H = 1440;
  const padX = 92;
  const fontSans = '"PingFang SC", "Noto Sans CJK SC", "Hiragino Sans GB", -apple-system, sans-serif';
  const fontNum = '"Inter Variable", Inter, "PingFang SC", sans-serif';
  const bronze = theme.gold || "#B57628";
  const navy = theme.ink || "#1C314A";
  const bodyInk = theme.bodyInk || "#2C3540";
  const muted = theme.muted || "#7A8694";
  const creamFill = theme.surface || "#FDF4E6";
  const mistFill = theme.bgAlt || "#F5F7FA";

  // Crisp pure white canvas — zero borders, zero grid noise, generous editorial breathing room
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  // Top-left fractional counter "01 / 06" + crisp bronze underline
  const fracStr = `${String(pageIndex + 1).padStart(2, "0")} / ${String(totalPages).padStart(2, "0")}`;
  ctx.font = `700 28px ${fontNum}`;
  ctx.fillStyle = bronze;
  ctx.fillText(fracStr, padX, 114);
  const fracW = Math.max(82, ctx.measureText(fracStr).width);
  ctx.fillRect(padX, 126, fracW, 4);

  // Muted category kicker directly beneath fraction
  const kickerText = card.type === "cover"
    ? (card.badge && card.badge !== "笔记卡片" && card.badge !== "YING 笔记卡片" ? card.badge : "深度方法笔记")
    : card.type === "outro"
    ? "要点收束 · 行动提醒"
    : (card.badge && !/^PART\s+\d+$/i.test(card.badge) ? card.badge : "核心拆解与实操");
  ctx.font = `500 28px ${fontSans}`;
  ctx.fillStyle = muted;
  ctx.fillText(kickerText, padX, 182);

  // Helper: Quiet editorial footer (left brand tag, right subtle avatar on cover/outro)
  const drawQuietFooter = (showAvatar = false) => {
    ctx.fillStyle = "#9CA3AF";
    ctx.font = `500 24px ${fontSans}`;
    ctx.fillText(`${authorName} · 404NotBoring`, padX, 1368);
    if (showAvatar && avatarImg && avatarImg.complete && avatarImg.naturalWidth > 0) {
      const avSize = 54;
      const ax = W - padX - avSize;
      const ay = 1330;
      ctx.save();
      ctx.beginPath();
      ctx.arc(ax + avSize / 2, ay + avSize / 2, avSize / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      const sw = avatarImg.naturalWidth;
      const sh = avatarImg.naturalHeight;
      const side = Math.min(sw, sh);
      ctx.drawImage(avatarImg, (sw - side) / 2, (sh - side) / 2, side, side, ax, ay, avSize, avSize);
      ctx.restore();
      ctx.strokeStyle = "#E5E7EB";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ax + avSize / 2, ay + avSize / 2, avSize / 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  /* --- COVER (P1) --- */
  if (card.type === "cover") {
    const rawHeading = String(card.heading || "一篇值得收藏的方法论笔记").trim();
    const mHi = rawHeading.match(/【([^】]+)】/);
    const hiWord = mHi ? mHi[1].trim() : "";
    const restTitle = mHi ? rawHeading.replace(/【[^】]+】\s*([：:])?/, "").trim() : plainTitleFromBracketed(rawHeading);
    const cleanTitle = plainTitleFromBracketed(rawHeading);

    let curY = 264;
    if (hiWord) {
      ctx.font = `700 32px ${fontSans}`;
      const pillW = Math.min(W - padX * 2, ctx.measureText(hiWord).width + 44);
      roundRectPath(ctx, padX, curY - 40, pillW, 56, 14);
      ctx.fillStyle = creamFill;
      ctx.fill();
      ctx.strokeStyle = bronze;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = bronze;
      ctx.fillText(hiWord, padX + 22, curY - 2);
      curY += 86;
    }

    const displayTitle = restTitle || cleanTitle;
    let titleFs = displayTitle.length > 22 ? 62 : 70;
    ctx.font = `700 ${titleFs}px ${fontSans}`;
    let tLines = wrapMixedText(ctx, displayTitle, W - padX * 2, 4);
    if (tLines.length >= 4 && titleFs > 56) {
      titleFs = 56;
      ctx.font = `700 ${titleFs}px ${fontSans}`;
      tLines = wrapMixedText(ctx, displayTitle, W - padX * 2, 4);
    }
    const titleLH = Math.round(titleFs * 1.36);
    ctx.fillStyle = navy;
    tLines.forEach((tl) => {
      ctx.fillText(tl, padX, curY);
      curY += titleLH;
    });

    // Signature short warm bronze bar directly beneath cover headline
    ctx.fillStyle = bronze;
    roundRectPath(ctx, padX, curY - Math.round(titleLH * 0.48), 134, 6, 3);
    ctx.fill();
    curY += 18;

    // Calm lead summary paragraph
    if (card.subtitle) {
      ctx.font = `500 33px ${fontSans}`;
      ctx.fillStyle = "#3E4A56";
      const sLines = wrapMixedText(ctx, card.subtitle, W - padX * 2, 3);
      sLines.forEach((sl) => {
        ctx.fillText(sl, padX, curY);
        curY += 52;
      });
      curY += 22;
    }

    // Soft alternating cream / mist preview blocks (auto-fit so both highlights always show cleanly!)
    const realHighlights = Array.isArray(card.bullets) ? card.bullets.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 2) : [];
    const previewItems = realHighlights.length
      ? realHighlights
      : [
          `核心主线：把「${cleanTitle.slice(0, 20)}」拆成可直接照做的关键要点。`,
          `共 ${totalPages} 页结构化卡片，含核心结论、对比梳理与避坑清单。`,
        ];
    const coverAvail = Math.max(240, 1210 - curY);
    const hlFs = coverAvail < 320 ? 28 : 32;
    const hlLH = Math.round(hlFs * 1.5);
    const hlPadY = coverAvail < 320 ? 22 : 28;
    previewItems.forEach((txt, idx) => {
      if (curY > 1130) return;
      ctx.font = `500 ${hlFs}px ${fontSans}`;
      const lines = wrapMixedText(ctx, txt, W - padX * 2 - 110, 3);
      const bh = Math.max(96, lines.length * hlLH + hlPadY * 2);
      roundRectPath(ctx, padX, curY, W - padX * 2, bh, 22);
      ctx.fillStyle = idx % 2 === 0 ? creamFill : mistFill;
      ctx.fill();

      ctx.font = `700 ${hlFs}px ${fontNum}`;
      ctx.fillStyle = bronze;
      ctx.fillText(String(idx + 1), padX + 34, curY + hlPadY + hlFs * 0.85);

      ctx.font = `500 ${hlFs}px ${fontSans}`;
      ctx.fillStyle = bodyInk;
      lines.forEach((ln, li) => ctx.fillText(ln, padX + 80, curY + hlPadY + hlFs * 0.85 + li * hlLH));
      curY += bh + 20;
    });

    ctx.font = `500 26px ${fontSans}`;
    ctx.fillStyle = muted;
    ctx.fillText("左右滑动阅读完整卡片 · 建议收藏备用", padX, Math.min(curY + 32, 1278));
    drawQuietFooter(true);
    return;
  }

  /* --- OUTRO (FINAL SLIDE) --- */
  if (card.type === "outro") {
    let curY = 286;
    ctx.font = `700 58px ${fontSans}`;
    ctx.fillStyle = navy;
    ctx.fillText("写在最后", padX, curY);
    ctx.fillStyle = bronze;
    roundRectPath(ctx, padX, curY + 26, 110, 5, 2.5);
    ctx.fill();
    curY += 94;

    // Warm cream Key Insight quote card
    ctx.font = `700 40px ${fontSans}`;
    const qLines = wrapMixedText(ctx, card.heading || "把关键问题想透，工具才能真正替你省时间。", W - padX * 2 - 84, 4);
    const qh = Math.max(220, qLines.length * 64 + 124);
    roundRectPath(ctx, padX, curY, W - padX * 2, qh, 24);
    ctx.fillStyle = creamFill;
    ctx.fill();

    ctx.font = `700 26px ${fontNum}`;
    ctx.fillStyle = bronze;
    ctx.fillText("Key Insight", padX + 42, curY + 60);

    ctx.font = `700 40px ${fontSans}`;
    ctx.fillStyle = navy;
    qLines.forEach((ql, qi) => ctx.fillText(ql, padX + 42, curY + 124 + qi * 64));
    curY += qh + 34;

    // Resource / Closing Note block (show real paper/repo links or takeaway instead of fixed generic slogan!)
    if (card.takeaway) {
      ctx.font = `500 28px ${fontSans}`;
      const rLines = wrapMixedText(ctx, card.takeaway, W - padX * 2 - 80, 3);
      const rh = Math.max(106, rLines.length * 44 + 62);
      roundRectPath(ctx, padX, curY, W - padX * 2, rh, 20);
      ctx.fillStyle = "#F8F9FB";
      ctx.fill();
      ctx.strokeStyle = "#E5E8EE";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = bodyInk;
      rLines.forEach((rl, ri) => ctx.fillText(rl, padX + 40, curY + 52 + ri * 44));
      curY += rh + 32;
    }

    // Author signature block
    roundRectPath(ctx, padX, curY, W - padX * 2, 168, 22);
    ctx.fillStyle = mistFill;
    ctx.fill();
    drawSignatureBadge(ctx, padX + 40, curY + 40, {
      theme,
      authorName,
      authorBio: authorBio || "知识管理 · 科研写作 · AI 效率实践",
      avatarImg,
      isDark: false,
    });

    drawQuietFooter(false);
    return;
  }

  /* --- CONTENT CARDS (P2..Pn) --- */
  let curY = 266;
  ctx.font = `700 54px ${fontSans}`;
  ctx.fillStyle = navy;
  const hLines = wrapMixedText(ctx, card.heading || `要点 ${pageIndex}`, W - padX * 2, 2);
  hLines.forEach((hl) => {
    ctx.fillText(hl, padX, curY);
    curY += 72;
  });

  // Short subtle bronze accent line under heading
  ctx.fillStyle = bronze;
  roundRectPath(ctx, padX, curY - 40, 88, 5, 2.5);
  ctx.fill();
  curY += 8;

  // One-sentence Core Lead (lets reader grasp the slide's key point in 3 seconds!)
  if (card.subtitle) {
    ctx.font = `600 30px ${fontSans}`;
    const leadLines = wrapMixedText(ctx, card.subtitle, W - padX * 2 - 28, 2);
    const leadH = leadLines.length * 44;
    ctx.fillStyle = bronze;
    roundRectPath(ctx, padX, curY - 22, 5, leadH + 4, 2.5);
    ctx.fill();
    ctx.fillStyle = navy;
    leadLines.forEach((ll, li) => {
      ctx.fillText(ll, padX + 22, curY + 8 + li * 44);
    });
    curY += leadH + 24;
  } else {
    curY += 12;
  }

  const bullets = (card.bullets || []).filter(Boolean);
  const skipTakeaway = card.layout === "quote" || (card.layout === "keynote" && (!bullets.length || bullets.includes(card.takeaway)));
  const hasTakeaway = Boolean(card.takeaway && !skipTakeaway);
  const contentBottomLimit = hasTakeaway ? 1148 : 1296;

  if (card.layout === "table" && card.tableData?.headers?.length >= 2) {
    const headers = card.tableData.headers;
    const rows = card.tableData.rows || [];
    const colCount = headers.length;
    const tableW = W - padX * 2;
    const availH = Math.max(320, contentBottomLimit - curY);

    // Auto-scale table typography so ALL rows (up to 6) fit cleanly without silent clipping!
    const baseCellFs = colCount <= 3 ? 26 : colCount === 4 ? 23 : 20;
    let chosenTable = null;
    for (const delta of [0, -2, -4, -6]) {
      const cellFs = Math.max(17, baseCellFs + delta);
      const headerFs = Math.max(19, cellFs + 2);
      const lineH = Math.round(cellFs * 1.44);
      const cellPadX = colCount <= 3 ? 22 : 16;
      const cellPadY = delta <= -4 ? 12 : delta <= -2 ? 15 : 19;

      ctx.font = `700 ${headerFs}px ${fontSans}`;
      const headerMinWidths = headers.map((h) => ctx.measureText(h || "").width + cellPadX * 2 + 8);
      ctx.font = `500 ${cellFs}px ${fontSans}`;
      const weights = headers.map((h, ci) => {
        let bodyMax = 0;
        rows.forEach((r) => {
          const w = ctx.measureText(r?.[ci] || "").width + cellPadX * 2;
          if (w > bodyMax) bodyMax = w;
        });
        return Math.max(Math.min(240, headerMinWidths[ci]), Math.min(360, bodyMax) * 0.88, 106);
      });
      const sumW = weights.reduce((a, b) => a + b, 0) || 1;
      let colWidths = weights.map((w) => (w / sumW) * tableW);
      const minColW = Math.min(126, tableW / (colCount + 0.5));
      colWidths = colWidths.map((w, ci) => Math.max(minColW, headerMinWidths[ci] <= 210 ? Math.max(w, headerMinWidths[ci]) : w));
      const normSum = colWidths.reduce((a, b) => a + b, 0);
      colWidths = colWidths.map((w) => (w / normSum) * tableW);

      ctx.font = `700 ${headerFs}px ${fontSans}`;
      const wrappedHeader = headers.map((h, ci) => wrapMixedText(ctx, h || "", colWidths[ci] - cellPadX * 2, 2));
      const headerH = Math.max(60, Math.max(...wrappedHeader.map((ls) => Math.max(1, ls.length))) * Math.round(headerFs * 1.36) + cellPadY * 2);

      const measuredRows = [];
      let totalRowsH = headerH;
      let allFit = true;
      for (const r of rows) {
        const wrappedCells = headers.map((_, ci) => {
          ctx.font = `${ci === 0 ? 700 : 500} ${cellFs}px ${fontSans}`;
          return wrapMixedText(ctx, r?.[ci] || "—", colWidths[ci] - cellPadX * 2, 4);
        });
        const maxLines = Math.max(1, ...wrappedCells.map((ls) => Math.max(1, ls.length)));
        const rowH = Math.max(54, maxLines * lineH + cellPadY * 2);
        if (totalRowsH + rowH > availH) {
          allFit = false;
          break;
        }
        measuredRows.push({ cells: wrappedCells, h: rowH });
        totalRowsH += rowH;
      }
      chosenTable = { cellFs, headerFs, lineH, cellPadX, colWidths, wrappedHeader, headerH, measuredRows, totalRowsH };
      if (allFit) break;
    }

    const { cellFs, headerFs, lineH, cellPadX, colWidths, wrappedHeader, headerH, measuredRows, totalRowsH } = chosenTable;
    const tableY = curY;
    ctx.save();
    roundRectPath(ctx, padX, tableY, tableW, totalRowsH, 20);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.clip();

    // Soft cool-mist header bar + bronze underline (light editorial journal table)
    ctx.fillStyle = mistFill;
    ctx.fillRect(padX, tableY, tableW, headerH);
    ctx.fillStyle = bronze;
    ctx.fillRect(padX, tableY + headerH - 3, tableW, 3);

    ctx.fillStyle = navy;
    ctx.font = `700 ${headerFs}px ${fontSans}`;
    let colX = padX;
    wrappedHeader.forEach((lines, ci) => {
      const blockH = lines.length * Math.round(headerFs * 1.36);
      let ty = tableY + (headerH - blockH) / 2 + headerFs * 0.86;
      lines.forEach((ln) => {
        ctx.fillText(ln, colX + cellPadX, ty);
        ty += Math.round(headerFs * 1.36);
      });
      colX += colWidths[ci];
    });

    let ry = tableY + headerH;
    measuredRows.forEach((rowObj, rIdx) => {
      ctx.fillStyle = rIdx % 2 === 1 ? "#FDF9F2" : "#FFFFFF";
      ctx.fillRect(padX, ry, tableW, rowObj.h);
      ctx.strokeStyle = "#ECEEF2";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, ry);
      ctx.lineTo(padX + tableW, ry);
      ctx.stroke();

      let cx = padX;
      rowObj.cells.forEach((lines, ci) => {
        ctx.font = `${ci === 0 ? 700 : 500} ${cellFs}px ${fontSans}`;
        ctx.fillStyle = ci === 0 ? navy : bodyInk;
        const blockH = lines.length * lineH;
        let ty = ry + (rowObj.h - blockH) / 2 + cellFs * 0.86;
        lines.forEach((ln) => {
          ctx.fillText(ln, cx + cellPadX, ty);
          ty += lineH;
        });
        cx += colWidths[ci];
      });
      ry += rowObj.h;
    });
    ctx.restore();

    roundRectPath(ctx, padX, tableY, tableW, totalRowsH, 20);
    ctx.strokeStyle = "#E6E9EF";
    ctx.lineWidth = 2;
    ctx.stroke();
    curY = tableY + totalRowsH + 24;
  } else if (card.layout === "quote") {
    const quoteMain = card.takeaway || bullets[0] || card.heading;
    ctx.font = `700 40px ${fontSans}`;
    const qls = wrapMixedText(ctx, quoteMain, W - padX * 2 - 84, 5);
    const qh = Math.max(230, qls.length * 64 + 122);
    roundRectPath(ctx, padX, curY, W - padX * 2, qh, 24);
    ctx.fillStyle = creamFill;
    ctx.fill();

    ctx.font = `700 26px ${fontNum}`;
    ctx.fillStyle = bronze;
    ctx.fillText("Key Insight", padX + 42, curY + 60);

    ctx.font = `700 40px ${fontSans}`;
    ctx.fillStyle = navy;
    qls.forEach((ql, qi) => ctx.fillText(ql, padX + 42, curY + 122 + qi * 64));
    curY += qh + 28;

    const restBullets = bullets.filter((b) => b !== quoteMain).slice(0, 3);
    if (restBullets.length) {
      const remH = Math.max(180, 1270 - curY);
      const bFs = restBullets.length >= 3 || remH < 360 ? 28 : 31;
      const bLH = Math.round(bFs * 1.5);
      restBullets.forEach((b, idx) => {
        if (curY > 1220) return;
        ctx.font = `500 ${bFs}px ${fontSans}`;
        const bl = wrapMixedText(ctx, b, W - padX * 2 - 76, 3);
        const bh = bl.length * bLH + 44;
        roundRectPath(ctx, padX, curY, W - padX * 2, bh, 20);
        ctx.fillStyle = idx % 2 === 0 ? mistFill : creamFill;
        ctx.fill();
        ctx.fillStyle = bodyInk;
        bl.forEach((line, li) => ctx.fillText(line, padX + 38, curY + 22 + bFs * 0.88 + li * bLH));
        curY += bh + 18;
      });
    }
  } else if (card.layout === "keynote") {
    // Esther #3 Key Insight Dashed Editorial Note Card (auto-fit so every note shows in full!)
    const noteItems = (bullets.length ? bullets : [card.takeaway || card.heading]).slice(0, 4);
    const availH = Math.max(300, contentBottomLimit - curY);
    let chosenNotes = null;
    for (const cfg of [
      { fs: 32, gap: 36, padY: 32 },
      { fs: 28, gap: 28, padY: 24 },
      { fs: 25, gap: 22, padY: 18 },
    ]) {
      const lh = Math.round(cfg.fs * 1.52);
      const measured = noteItems.map((item, idx) => {
        const splitM = item.match(/^([^：:]{2,18})[：:]\s*(.+)$/);
        const badgeTxt = splitM ? splitM[1] : `Key Note 0${idx + 1}`;
        const bodyTxt = splitM ? splitM[2] : item;
        ctx.font = `500 ${cfg.fs}px ${fontSans}`;
        const lines = wrapMixedText(ctx, bodyTxt, W - padX * 2 - 84, 4);
        const boxH = Math.max(116, lines.length * lh + cfg.padY * 2 + 24);
        return { badgeTxt, lines, boxH };
      });
      const totalH = measured.reduce((s, m) => s + m.boxH + cfg.gap, 0);
      chosenNotes = { ...cfg, lh, measured };
      if (totalH <= availH) break;
    }
    chosenNotes.measured.forEach((m, idx) => {
      if (curY + m.boxH > contentBottomLimit + 24) return;
      ctx.save();
      roundRectPath(ctx, padX, curY + 16, W - padX * 2, m.boxH, 20);
      ctx.fillStyle = idx % 2 === 0 ? "#FFFFFF" : "#FCFBF7";
      ctx.fill();
      ctx.setLineDash([12, 8]);
      ctx.strokeStyle = idx % 2 === 0 ? bronze : theme.accent;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      ctx.font = `700 ${Math.max(22, chosenNotes.fs - 6)}px ${fontSans}`;
      const bw = ctx.measureText(m.badgeTxt).width + 30;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(padX + 26, curY - 4, bw, 38);
      ctx.fillStyle = idx % 2 === 0 ? bronze : theme.accent;
      ctx.fillText(m.badgeTxt, padX + 40, curY + 24);

      ctx.font = `500 ${chosenNotes.fs}px ${fontSans}`;
      ctx.fillStyle = bodyInk;
      m.lines.forEach((ln, li) => ctx.fillText(ln, padX + 42, curY + 16 + chosenNotes.padY + chosenNotes.fs + li * chosenNotes.lh));
      curY += m.boxH + chosenNotes.gap;
    });
  } else {
    // Borderless alternating warm-cream & cool-mist blocks with AUTO-FIT sizing (ZERO dropped bullets!)
    const isSteps = card.layout === "steps";
    const availH = Math.max(300, contentBottomLimit - curY);
    let chosenLayout = null;
    for (const cfg of [
      { fs: 32, leadFs: 30, gap: 20, padY: 26 },
      { fs: 29, leadFs: 28, gap: 16, padY: 22 },
      { fs: 26, leadFs: 26, gap: 14, padY: 18 },
      { fs: 24, leadFs: 24, gap: 12, padY: 15 },
    ]) {
      const lh = Math.round(cfg.fs * 1.52);
      const leadH = Math.round(cfg.leadFs * 1.48);
      const maxW = W - padX * 2 - (isSteps ? 114 : 76);
      const measured = bullets.map((item) => {
        const splitM = item.match(/^([^：:]{2,18})[：:]\s*(.+)$/);
        const lead = splitM ? splitM[1] : "";
        const rest = splitM ? splitM[2] : item;
        ctx.font = `500 ${cfg.fs}px ${fontSans}`;
        const bodyLines = wrapMixedText(ctx, rest, maxW, lead ? 3 : 4);
        const cardH = Math.max(88, cfg.padY * 2 + (lead ? leadH : 0) + bodyLines.length * lh);
        return { lead, bodyLines, cardH };
      });
      const totalH = measured.reduce((s, m) => s + m.cardH + cfg.gap, 0);
      chosenLayout = { ...cfg, lh, leadH, measured };
      if (totalH <= availH) break;
    }

    const textX = isSteps ? padX + 78 : padX + 38;
    chosenLayout.measured.forEach((m, idx) => {
      if (curY + m.cardH > contentBottomLimit + 28) return;
      roundRectPath(ctx, padX, curY, W - padX * 2, m.cardH, 20);
      ctx.fillStyle = idx % 2 === 0 ? creamFill : mistFill;
      ctx.fill();

      let ty = curY + chosenLayout.padY + chosenLayout.fs * 0.88;
      if (isSteps) {
        ctx.font = `700 ${chosenLayout.fs}px ${fontNum}`;
        ctx.fillStyle = bronze;
        ctx.fillText(String(idx + 1), padX + 34, ty);
      }
      if (m.lead) {
        ctx.font = `700 ${chosenLayout.leadFs}px ${fontSans}`;
        ctx.fillStyle = card.layout === "compare" ? navy : bronze;
        ctx.fillText(card.layout === "compare" ? `✓ ${m.lead}` : m.lead, textX, ty);
        ty += chosenLayout.leadH;
      }
      ctx.font = `500 ${chosenLayout.fs}px ${fontSans}`;
      ctx.fillStyle = bodyInk;
      m.bodyLines.forEach((ln) => {
        ctx.fillText(ln, textX, ty);
        ty += chosenLayout.lh;
      });
      curY += m.cardH + chosenLayout.gap;
    });
  }

  // Clean bottom takeaway callout (NO forced "检查：" prefix!)
  if (hasTakeaway) {
    ctx.font = `600 28px ${fontSans}`;
    const tkLines = wrapMixedText(ctx, card.takeaway, W - padX * 2 - 48, 2);
    const tkH = Math.max(82, tkLines.length * 42 + 34);
    const tkY = Math.min(Math.max(curY + 8, contentBottomLimit + 10), 1300 - tkH);
    roundRectPath(ctx, padX, tkY, W - padX * 2, tkH, 16);
    ctx.fillStyle = "#F8F6F1";
    ctx.fill();
    ctx.fillStyle = bronze;
    roundRectPath(ctx, padX, tkY + 14, 6, tkH - 28, 3);
    ctx.fill();
    ctx.fillStyle = navy;
    tkLines.forEach((tl, ti) => {
      ctx.fillText(tl, padX + 28, tkY + 42 + ti * 42);
    });
  }

  drawQuietFooter(false);
}

export function renderXhsCardCanvas(
  canvas,
  card,
  { themeKey = "404-editorial", pageIndex = 0, totalPages = 1, authorName = "创作者", authorBio = "知识管理 · 科研写作 · AI 效率实践", avatarImg = null } = {}
) {
  const W = 1080;
  const H = 1440;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const theme = CREATOR_THEMES[themeKey] || CREATOR_THEMES["404-editorial"];
  if (theme.editorialMinimal && card.layout !== "dark") {
    renderEditorialMinimalCard(ctx, card, { theme, pageIndex, totalPages, authorName, authorBio, avatarImg });
    return;
  }
  const isThemeDark = Boolean(theme.isDark);
  const isDarkCard = card.layout === "dark" || isThemeDark;
  const fontDisplay = '"STDongGuanTi", "上图东观体", "CooperZhengKai", "汇迹正楷", "Songti SC", serif';
  const fontHeading = '"CooperZhengKai", "汇迹正楷", "PingFang SC", "Noto Sans CJK SC", serif';
  const fontBody = '"PingFang SC", "Noto Sans CJK SC", "Inter Variable", -apple-system, sans-serif';
  const fontNum = '"Inter Variable", Inter, "PingFang SC", sans-serif';

  ctx.clearRect(0, 0, W, H);

  /* ===== COVER CARD (P1) ===== */
  if (card.type === "cover") {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
    if (!theme.noGrid) drawSubtleGrid(ctx, W, H, theme.gridLine, 44);

    // Signature YING 28px gold/accent frame border
    const frameW = themeKey === "ying-brand" ? 28 : 18;
    ctx.strokeStyle = theme.coverBorder;
    ctx.lineWidth = frameW;
    ctx.strokeRect(frameW / 2, frameW / 2, W - frameW, H - frameW);

    // Top kicker pill + slide count
    const padX = 92;
    let curY = 136;
    const badgeText = card.badge || "干货笔记";
    ctx.font = `700 26px ${fontBody}`;
    const bw = ctx.measureText(badgeText).width + 44;
    roundRectPath(ctx, padX, curY, bw, 52, 26);
    ctx.fillStyle = theme.pillBg;
    ctx.fill();
    ctx.fillStyle = theme.pillInk;
    ctx.textBaseline = "middle";
    ctx.fillText(badgeText, padX + 22, curY + 27);

    // Slide count pill at top right
    const countLbl = `共 ${totalPages} 张 · 左右滑动`;
    ctx.font = `600 24px ${fontBody}`;
    ctx.fillStyle = theme.muted;
    ctx.textAlign = "right";
    ctx.fillText(countLbl, W - padX, curY + 27);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    // Parse optional 【highlighted keyword】 in cover title
    curY = 278;
    const rawHeading = card.heading || "一篇值得收藏的方法论笔记";
    const mHi = rawHeading.match(/【([^】]+)】/);
    const hiWord = mHi ? mHi[1] : "";
    const restHeading = mHi ? rawHeading.replace(/【[^】]+】/, "").trim() : rawHeading;

    if (hiWord) {
      const hiFs = hiWord.length > 8 ? 56 : 68;
      ctx.font = `700 ${hiFs}px ${fontDisplay}`;
      const hiLines = wrapMixedText(ctx, hiWord, W - padX * 2 - 48, 2);
      const hiLH = Math.round(hiFs * 1.48);
      hiLines.forEach((hl) => {
        const hw = Math.min(W - padX * 2, ctx.measureText(hl).width + 44);
        roundRectPath(ctx, padX, curY - Math.round(hiFs * 0.88), hw, Math.round(hiFs * 1.28), 16);
        ctx.fillStyle = theme.pillBg;
        ctx.fill();
        ctx.fillStyle = theme.pillInk;
        ctx.fillText(hl, padX + 22, curY + 4);
        curY += hiLH;
      });
      curY += 10;
    }

    if (restHeading) {
      let tFs = restHeading.length > 20 ? 60 : 72;
      ctx.font = `700 ${tFs}px ${fontDisplay}`;
      let tLines = wrapMixedText(ctx, restHeading, W - padX * 2, 4);
      if (tLines.length >= 4 && tFs > 56) {
        tFs = 56;
        ctx.font = `700 ${tFs}px ${fontDisplay}`;
        tLines = wrapMixedText(ctx, restHeading, W - padX * 2, 4);
      }
      const tLH = Math.round(tFs * 1.36);
      ctx.fillStyle = theme.ink;
      tLines.forEach((tl) => {
        ctx.fillText(tl, padX, curY);
        curY += tLH;
      });
    }

    // Accent bar under title
    curY += 14;
    roundRectPath(ctx, padX, curY, 132, 10, 5);
    ctx.fillStyle = theme.gold;
    ctx.fill();
    curY += 68;

    // Subtitle
    if (card.subtitle) {
      ctx.font = `500 38px ${fontBody}`;
      ctx.fillStyle = theme.bodyInk;
      const subLines = wrapMixedText(ctx, card.subtitle, W - padX * 2, 3);
      subLines.forEach((sl) => {
        ctx.fillText(sl, padX, curY);
        curY += 58;
      });
    }

    // Decorative editorial reading card in lower-middle space
    const boxY = Math.max(curY + 34, 920);
    const boxH = 176;
    if (boxY + boxH < 1200) {
      roundRectPath(ctx, padX, boxY, W - padX * 2, boxH, 20);
      ctx.fillStyle = theme.surface;
      ctx.fill();
      ctx.strokeStyle = theme.rule;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = theme.muted;
      ctx.font = `600 24px ${fontBody}`;
      ctx.fillText("本期看点速览", padX + 34, boxY + 52);

      ctx.fillStyle = theme.bodyInk;
      ctx.font = `600 30px ${fontBody}`;
      const coverHl = Array.isArray(card.bullets) ? card.bullets.map((x) => String(x || "").trim()).filter(Boolean) : [];
      const previewTxt = coverHl.length
        ? coverHl.slice(0, 2).join("  ·  ")
        : (card.takeaway || `划开卡片，完整拆解「${plainTitleFromBracketed(rawHeading).slice(0, 22)}」核心要点 →`);
      const pLines = wrapMixedText(ctx, previewTxt, W - padX * 2 - 68, 2);
      pLines.forEach((pl, pi) => ctx.fillText(pl, padX + 34, boxY + 102 + pi * 44));
    }

    // Footer Signature
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, 1228);
    ctx.lineTo(W - padX, 1228);
    ctx.stroke();

    drawSignatureBadge(ctx, padX, 1254, { theme, authorName, authorBio, avatarImg, isDark: isThemeDark });
    return;
  }

  /* ===== OUTRO CARD (FINAL SLIDE) ===== */
  if (card.type === "outro") {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
    if (!theme.noGrid) drawSubtleGrid(ctx, W, H, theme.gridLine, 48);

    const padX = 96;
    // Oversized faint quotation mark
    ctx.fillStyle = isThemeDark ? "rgba(251, 192, 36, 0.2)" : "rgba(6, 82, 121, 0.13)";
    ctx.font = `700 240px Georgia, serif`;
    ctx.fillText("“", padX - 18, 350);

    // Quote Card
    roundRectPath(ctx, padX, 340, W - padX * 2, 430, 26);
    ctx.fillStyle = theme.surface;
    ctx.fill();
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.ink;
    ctx.font = `700 50px ${fontHeading}`;
    const qLines = wrapMixedText(ctx, card.heading || "把每一次思考与实践沉淀成方法论。", W - padX * 2 - 96, 4);
    let qy = 468;
    qLines.forEach((ql) => {
      ctx.fillText(ql, padX + 48, qy);
      qy += 76;
    });

    // Centered Signature + CTA Pill
    drawSignatureBadge(ctx, padX, 875, { theme, authorName, authorBio, avatarImg, isDark: isThemeDark });

    const ctaText = `关注 ${authorName} · 持续更新干货`;
    ctx.font = `700 32px ${fontBody}`;
    const cw = ctx.measureText(ctaText).width + 72;
    roundRectPath(ctx, padX, 1018, cw, 78, 39);
    ctx.fillStyle = theme.pillBg;
    ctx.fill();
    ctx.fillStyle = theme.pillInk;
    ctx.textBaseline = "middle";
    ctx.fillText(ctaText, padX + 36, 1058);
    ctx.textBaseline = "alphabetic";

    if (card.takeaway) {
      ctx.fillStyle = theme.muted;
      ctx.font = `500 26px ${fontBody}`;
      const tkLines = wrapMixedText(ctx, card.takeaway, W - padX * 2, 3);
      tkLines.forEach((tl, ti) => ctx.fillText(tl, padX, 1156 + ti * 40));
    }

    // Iconic 3-color bottom brand bar
    const barY = H - 22;
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, barY, W * 0.68, 22);
    ctx.fillStyle = theme.gold;
    ctx.fillRect(W * 0.68, barY, W * 0.24, 22);
    ctx.fillStyle = theme.red;
    ctx.fillRect(W * 0.92, barY, W * 0.08, 22);
    return;
  }

  /* ===== CONTENT CARDS (P2..Pn, Varied Editorial Layouts) ===== */
  const padX = 84;
  ctx.fillStyle = isDarkCard ? theme.darkBg : theme.bg;
  ctx.fillRect(0, 0, W, H);
  if (!isDarkCard && !theme.noGrid) drawSubtleGrid(ctx, W, H, theme.gridLine, 52);

  // Oversized subtle page number watermark at top right
  const numStr = String(pageIndex).padStart(2, "0");
  ctx.save();
  ctx.fillStyle = isDarkCard ? "rgba(251, 192, 36, 0.14)" : "rgba(6, 82, 121, 0.09)";
  ctx.font = `800 170px ${fontNum}`;
  ctx.textAlign = "right";
  ctx.fillText(numStr, W - padX + 10, 212);
  ctx.restore();

  // Top Header Row: Badge Pill + Page Fraction
  const badgeLbl = card.badge || `PART ${numStr}`;
  ctx.font = `700 24px ${fontNum}`;
  const bW = ctx.measureText(badgeLbl).width + 38;
  roundRectPath(ctx, padX, 86, bW, 44, 22);
  ctx.fillStyle = isDarkCard ? theme.gold : theme.pillBg;
  ctx.fill();
  ctx.fillStyle = isDarkCard ? theme.darkBg : theme.pillInk;
  ctx.textBaseline = "middle";
  ctx.fillText(badgeLbl, padX + 19, 109);
  ctx.textBaseline = "alphabetic";

  // Page Heading
  let curY = 210;
  ctx.fillStyle = isDarkCard ? theme.darkInk : theme.ink;
  ctx.font = `700 54px ${fontHeading}`;
  const hLines = wrapMixedText(ctx, card.heading || `要点 ${pageIndex}`, W - padX * 2 - 140, 2);
  hLines.forEach((hl) => {
    ctx.fillText(hl, padX, curY);
    curY += 74;
  });

  // Clean horizontal divider
  curY += 6;
  ctx.fillStyle = isDarkCard ? theme.gold : theme.rule;
  ctx.fillRect(padX, curY, isDarkCard ? 120 : W - padX * 2, isDarkCard ? 6 : 2);
  curY += 34;

  // One-sentence Core Lead (lets reader grasp the slide's key point immediately!)
  if (card.subtitle) {
    ctx.font = `600 30px ${fontBody}`;
    const leadLines = wrapMixedText(ctx, card.subtitle, W - padX * 2 - 28, 2);
    const leadH = leadLines.length * 44;
    ctx.fillStyle = theme.gold;
    roundRectPath(ctx, padX, curY - 12, 5, leadH + 4, 2.5);
    ctx.fill();
    ctx.fillStyle = isDarkCard ? theme.gold : theme.ink;
    leadLines.forEach((ll, li) => ctx.fillText(ll, padX + 22, curY + 18 + li * 44));
    curY += leadH + 26;
  } else {
    curY += 14;
  }

  const bullets = (card.bullets || []).filter(Boolean);
  const skipTakeawayStd = card.layout === "quote" || (card.layout === "keynote" && (!bullets.length || bullets.includes(card.takeaway)));
  const hasTakeawayStd = Boolean(card.takeaway && !skipTakeawayStd);
  const contentBottomLimit = hasTakeawayStd ? 1126 : 1296;

  if (card.layout === "table" && card.tableData?.headers?.length >= 2) {
    /* ===== PUBLICATION-GRADE NATIVE CANVAS TABLE CARD (Auto-Fit) ===== */
    const headers = card.tableData.headers;
    const rows = card.tableData.rows || [];
    const colCount = headers.length;
    const tableW = W - padX * 2;
    const availH = Math.max(320, contentBottomLimit - curY);
    const baseCellFs = colCount <= 3 ? 26 : colCount === 4 ? 23 : 20;

    let chosenTable = null;
    for (const delta of [0, -2, -4, -6]) {
      const cellFs = Math.max(17, baseCellFs + delta);
      const headerFs = Math.max(19, cellFs + 2);
      const lineH = Math.round(cellFs * 1.44);
      const cellPadX = colCount <= 3 ? 22 : 16;
      const cellPadY = delta <= -4 ? 12 : delta <= -2 ? 15 : 18;

      ctx.font = `700 ${headerFs}px ${fontBody}`;
      const headerMinWidths = headers.map((h) => ctx.measureText(h || "").width + cellPadX * 2 + 8);
      ctx.font = `600 ${cellFs}px ${fontBody}`;
      const weights = headers.map((h, ci) => {
        let bodyMax = 0;
        rows.forEach((r) => {
          const w = ctx.measureText(r?.[ci] || "").width + cellPadX * 2;
          if (w > bodyMax) bodyMax = w;
        });
        return Math.max(Math.min(240, headerMinWidths[ci]), Math.min(360, bodyMax) * 0.88, 106);
      });
      const sumW = weights.reduce((a, b) => a + b, 0) || 1;
      let colWidths = weights.map((w) => (w / sumW) * tableW);
      const minColW = Math.min(126, tableW / (colCount + 0.5));
      colWidths = colWidths.map((w, ci) =>
        Math.max(minColW, headerMinWidths[ci] <= 210 ? Math.max(w, headerMinWidths[ci]) : w)
      );
      const normSum = colWidths.reduce((a, b) => a + b, 0);
      colWidths = colWidths.map((w) => (w / normSum) * tableW);

      ctx.font = `700 ${headerFs}px ${fontBody}`;
      const wrappedHeader = headers.map((h, ci) => wrapMixedText(ctx, h || "", colWidths[ci] - cellPadX * 2, 2));
      const headerH = Math.max(58, Math.max(...wrappedHeader.map((ls) => Math.max(1, ls.length))) * Math.round(headerFs * 1.36) + cellPadY * 2);

      const measuredRows = [];
      let totalRowsH = headerH;
      let allFit = true;
      for (const r of rows) {
        const wrappedCells = headers.map((_, ci) => {
          ctx.font = `${ci === 0 ? 700 : 500} ${cellFs}px ${fontBody}`;
          return wrapMixedText(ctx, r?.[ci] || "—", colWidths[ci] - cellPadX * 2, 4);
        });
        const maxLines = Math.max(1, ...wrappedCells.map((ls) => Math.max(1, ls.length)));
        const rowH = Math.max(52, maxLines * lineH + cellPadY * 2);
        if (totalRowsH + rowH > availH) {
          allFit = false;
          break;
        }
        measuredRows.push({ cells: wrappedCells, h: rowH });
        totalRowsH += rowH;
      }
      chosenTable = { cellFs, headerFs, lineH, cellPadX, colWidths, wrappedHeader, headerH, measuredRows, totalRowsH };
      if (allFit) break;
    }

    const { cellFs, headerFs, lineH, cellPadX, colWidths, wrappedHeader, headerH, measuredRows, totalRowsH } = chosenTable;

    // Draw outer rounded table container with clipping
    const tableY = curY;
    ctx.save();
    roundRectPath(ctx, padX, tableY, tableW, totalRowsH, 18);
    ctx.fillStyle = isDarkCard ? "#181F2A" : theme.surface;
    ctx.fill();
    ctx.clip();

    // Header Row Fill
    ctx.fillStyle = theme.pillBg;
    ctx.fillRect(padX, tableY, tableW, headerH);

    // Header Text
    ctx.fillStyle = theme.pillInk;
    ctx.font = `700 ${headerFs}px ${fontBody}`;
    let colX = padX;
    wrappedHeader.forEach((lines, ci) => {
      const blockH = lines.length * Math.round(headerFs * 1.38);
      let ty = tableY + (headerH - blockH) / 2 + headerFs * 0.88;
      lines.forEach((ln) => {
        ctx.fillText(ln, colX + cellPadX, ty);
        ty += Math.round(headerFs * 1.38);
      });
      colX += colWidths[ci];
    });

    // Body Rows (Alternating zebra wash + subtle horizontal/vertical hairlines)
    let ry = tableY + headerH;
    measuredRows.forEach((rowObj, rIdx) => {
      if (rIdx % 2 === 1) {
        ctx.fillStyle = isDarkCard ? "#1E2634" : theme.bgAlt;
        ctx.fillRect(padX, ry, tableW, rowObj.h);
      }
      // Horizontal top hairline
      ctx.strokeStyle = theme.rule;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, ry);
      ctx.lineTo(padX + tableW, ry);
      ctx.stroke();

      let cx = padX;
      rowObj.cells.forEach((lines, ci) => {
        if (ci > 0) {
          ctx.strokeStyle = theme.rule;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx, ry);
          ctx.lineTo(cx, ry + rowObj.h);
          ctx.stroke();
        }
        ctx.font = `${ci === 0 ? 700 : 500} ${cellFs}px ${fontBody}`;
        ctx.fillStyle = ci === 0 ? (isDarkCard ? theme.gold : theme.ink) : (isDarkCard ? theme.darkInk : theme.bodyInk);
        const blockH = lines.length * lineH;
        let ty = ry + (rowObj.h - blockH) / 2 + cellFs * 0.88;
        lines.forEach((ln) => {
          ctx.fillText(ln, cx + cellPadX, ty);
          ty += lineH;
        });
        cx += colWidths[ci];
      });
      ry += rowObj.h;
    });
    ctx.restore();

    // Crisp outer border stroke
    roundRectPath(ctx, padX, tableY, tableW, totalRowsH, 18);
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 2;
    ctx.stroke();

    curY = tableY + totalRowsH + 20;
  } else if (card.layout === "quote") {
    // Editorial Pull-Quote Centerpiece
    roundRectPath(ctx, padX, curY + 20, W - padX * 2, 540, 26);
    ctx.fillStyle = isDarkCard ? "#181C24" : theme.surface;
    ctx.fill();
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.gold;
    ctx.font = `700 140px Georgia, serif`;
    ctx.fillText("“", padX + 38, curY + 148);

    const quoteMain = card.takeaway || bullets[0] || card.heading;
    ctx.fillStyle = isDarkCard ? theme.darkInk : theme.ink;
    ctx.font = `700 44px ${fontHeading}`;
    const qls = wrapMixedText(ctx, quoteMain, W - padX * 2 - 104, 5);
    let qy = curY + 215;
    qls.forEach((ql) => {
      ctx.fillText(ql, padX + 52, qy);
      qy += 68;
    });

    if (bullets.length > 1) {
      let by = curY + 620;
      ctx.font = `500 32px ${fontBody}`;
      ctx.fillStyle = isDarkCard ? "rgba(246,228,200,0.85)" : theme.bodyInk;
      bullets.slice(1, 3).forEach((b) => {
        const bl = wrapMixedText(ctx, `→  ${b}`, W - padX * 2, 2);
        bl.forEach((line) => {
          ctx.fillText(line, padX, by);
          by += 48;
        });
        by += 18;
      });
    }
  } else if (card.layout === "keynote") {
    // Esther #3 Key Insight Dashed Editorial Note Card (works across ALL 9 creator palettes)
    const noteItems = bullets.length ? bullets : [card.takeaway || card.heading];
    noteItems.slice(0, 3).forEach((item, idx) => {
      if (curY > contentBottomLimit - 140) return;
      const splitM = item.match(/^([^：:]{2,18})[：:]\s*(.+)$/);
      const badgeTxt = splitM ? splitM[1] : `KEY NOTE 0${idx + 1}`;
      const bodyTxt = splitM ? splitM[2] : item;

      ctx.font = `500 33px ${fontBody}`;
      const lines = wrapMixedText(ctx, bodyTxt, W - padX * 2 - 84, 4);
      const boxH = Math.max(166, lines.length * 52 + 88);

      ctx.save();
      roundRectPath(ctx, padX, curY + 18, W - padX * 2, boxH, 20);
      ctx.fillStyle = isDarkCard ? (idx % 2 === 0 ? "#1C222E" : "#181E28") : (idx % 2 === 0 ? theme.surface : theme.bgAlt);
      ctx.fill();
      ctx.setLineDash([12, 8]);
      ctx.strokeStyle = idx % 2 === 0 ? theme.gold : theme.accent;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      // Floating eyebrow badge overlapping top dashed border
      ctx.font = `700 25px ${fontBody}`;
      const bw = ctx.measureText(badgeTxt).width + 32;
      ctx.fillStyle = isDarkCard ? theme.darkBg : theme.bg;
      roundRectPath(ctx, padX + 26, curY - 4, bw, 40, 10);
      ctx.fill();
      ctx.fillStyle = idx % 2 === 0 ? (isDarkCard ? theme.gold : theme.ink) : (isDarkCard ? theme.gold : theme.accent);
      ctx.fillText(badgeTxt, padX + 42, curY + 25);

      ctx.font = `500 33px ${fontBody}`;
      ctx.fillStyle = isDarkCard ? theme.darkInk : theme.bodyInk;
      lines.forEach((ln, li) => ctx.fillText(ln, padX + 42, curY + 86 + li * 52));
      curY += boxH + 40;
    });
  } else if (card.layout === "steps") {
    // Numbered Editorial Step Cards with Auto-Fit & Bold Lead Split (ZERO clipped steps!)
    const availH = Math.max(300, contentBottomLimit - curY);
    let chosenSteps = null;
    for (const cfg of [
      { fs: 33, leadFs: 32, gap: 20, padY: 26 },
      { fs: 29, leadFs: 29, gap: 16, padY: 20 },
      { fs: 26, leadFs: 26, gap: 14, padY: 16 },
      { fs: 24, leadFs: 24, gap: 12, padY: 14 },
    ]) {
      const lh = Math.round(cfg.fs * 1.5);
      const leadH = Math.round(cfg.leadFs * 1.46);
      const measured = bullets.map((item) => {
        const splitM = item.match(/^([^：:]{2,18})[：:]\s*(.+)$/);
        const lead = splitM ? splitM[1] : "";
        const rest = splitM ? splitM[2] : item;
        ctx.font = `500 ${cfg.fs}px ${fontBody}`;
        const lines = wrapMixedText(ctx, rest, W - padX * 2 - 148, lead ? 3 : 4);
        const cardH = Math.max(96, cfg.padY * 2 + (lead ? leadH : 0) + lines.length * lh);
        return { lead, lines, cardH };
      });
      const totalH = measured.reduce((s, m) => s + m.cardH + cfg.gap, 0);
      chosenSteps = { ...cfg, lh, leadH, measured };
      if (totalH <= availH) break;
    }

    chosenSteps.measured.forEach((m, idx) => {
      if (curY + m.cardH > contentBottomLimit + 28) return;
      roundRectPath(ctx, padX, curY, W - padX * 2, m.cardH, 20);
      ctx.fillStyle = isDarkCard ? "#1C212A" : theme.surface;
      ctx.fill();
      ctx.strokeStyle = theme.rule;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      const badgeSize = chosenSteps.fs <= 26 ? 52 : 60;
      roundRectPath(ctx, padX + 26, curY + Math.min(26, Math.round((m.cardH - badgeSize) / 2)), badgeSize, badgeSize, 14);
      ctx.fillStyle = idx === 0 ? theme.gold : isDarkCard ? "rgba(255,255,255,0.12)" : theme.bgAlt;
      ctx.fill();
      ctx.fillStyle = idx === 0 ? "#090304" : isDarkCard ? theme.darkInk : theme.ink;
      ctx.font = `800 ${chosenSteps.fs <= 26 ? 25 : 28}px ${fontNum}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(idx + 1).padStart(2, "0"), padX + 26 + badgeSize / 2, curY + Math.min(26, Math.round((m.cardH - badgeSize) / 2)) + badgeSize / 2 + 1);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";

      let ty = curY + chosenSteps.padY + chosenSteps.fs * 0.88;
      if (m.lead) {
        ctx.fillStyle = isDarkCard ? theme.gold : theme.ink;
        ctx.font = `700 ${chosenSteps.leadFs}px ${fontBody}`;
        ctx.fillText(m.lead, padX + 108, ty);
        ty += chosenSteps.leadH;
      }
      ctx.fillStyle = isDarkCard ? theme.darkInk : theme.bodyInk;
      ctx.font = `500 ${chosenSteps.fs}px ${fontBody}`;
      m.lines.forEach((ln) => {
        ctx.fillText(ln, padX + 108, ty);
        ty += chosenSteps.lh;
      });

      curY += m.cardH + chosenSteps.gap;
    });
  } else {
    // Clean Alternating Bento Rows ("points" | "compare" | "dark") with AUTO-FIT sizing!
    const availH = Math.max(300, contentBottomLimit - curY);
    let chosenRows = null;
    for (const cfg of [
      { fs: 33, leadFs: 33, gap: 20, padY: 24 },
      { fs: 29, leadFs: 29, gap: 16, padY: 20 },
      { fs: 26, leadFs: 26, gap: 14, padY: 16 },
      { fs: 24, leadFs: 24, gap: 12, padY: 14 },
    ]) {
      const lh = Math.round(cfg.fs * 1.5);
      const leadH = Math.round(cfg.leadFs * 1.48);
      const measured = bullets.map((item) => {
        const splitM = item.match(/^([^：:]{2,18})[：:]\s*(.+)$/);
        const lead = splitM ? splitM[1] : "";
        const rest = splitM ? splitM[2] : item;
        ctx.font = `500 ${cfg.fs}px ${fontBody}`;
        const bodyLines = wrapMixedText(ctx, rest, W - padX * 2 - 76, lead ? 3 : 4);
        const cardH = Math.max(84, cfg.padY * 2 + (lead ? leadH : 0) + bodyLines.length * lh);
        return { lead, bodyLines, cardH };
      });
      const totalH = measured.reduce((s, m) => s + m.cardH + cfg.gap, 0);
      chosenRows = { ...cfg, lh, leadH, measured };
      if (totalH <= availH) break;
    }

    chosenRows.measured.forEach((m, idx) => {
      if (curY + m.cardH > contentBottomLimit + 28) return;
      const isAlt = idx % 2 === 1;
      roundRectPath(ctx, padX, curY, W - padX * 2, m.cardH, 18);
      if (isDarkCard) {
        ctx.fillStyle = isAlt ? "#1F2633" : "#181E28";
      } else {
        ctx.fillStyle = isAlt ? theme.bgAlt : theme.surface;
      }
      ctx.fill();
      ctx.strokeStyle = theme.rule;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      let ty = curY + chosenRows.padY + chosenRows.fs * 0.88;
      if (m.lead) {
        ctx.fillStyle = isDarkCard ? theme.gold : theme.ink;
        ctx.font = `700 ${chosenRows.leadFs}px ${fontBody}`;
        ctx.fillText(card.layout === "compare" ? `✓ ${m.lead}` : m.lead, padX + 36, ty);
        ty += chosenRows.leadH;
      }

      ctx.fillStyle = isDarkCard ? theme.darkInk : theme.bodyInk;
      ctx.font = `500 ${chosenRows.fs}px ${fontBody}`;
      m.bodyLines.forEach((ln) => {
        ctx.fillText(ln, padX + 36, ty);
        ty += chosenRows.lh;
      });

      curY += m.cardH + chosenRows.gap;
    });
  }

  // Optional Bottom Takeaway Highlight Strip (anchored safely below rendered content!)
  if (hasTakeawayStd) {
    const tkH = 136;
    const tkY = Math.min(Math.max(curY + 12, contentBottomLimit + 18), 1320 - tkH);
    roundRectPath(ctx, padX, tkY, W - padX * 2, tkH, 18);
    ctx.fillStyle = isDarkCard ? "rgba(251, 192, 36, 0.14)" : theme.quoteBg;
    ctx.fill();
    ctx.strokeStyle = theme.gold;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = isDarkCard ? theme.gold : theme.ink;
    ctx.font = `700 22px ${fontBody}`;
    ctx.fillText("KEY NOTE", padX + 30, tkY + 38);

    ctx.fillStyle = isDarkCard ? theme.darkInk : theme.bodyInk;
    ctx.font = `600 29px ${fontBody}`;
    const tkLines = wrapMixedText(ctx, card.takeaway, W - padX * 2 - 60, 2);
    tkLines.forEach((tl, ti) => ctx.fillText(tl, padX + 30, tkY + 78 + ti * 40));
  }

  // Consistent Editorial Footer
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, 1344);
  ctx.lineTo(W - padX, 1344);
  ctx.stroke();

  ctx.fillStyle = isDarkCard ? "rgba(246,228,200,0.68)" : theme.muted;
  ctx.font = `600 24px ${fontNum}`;
  ctx.fillText(`${authorName} · 思源内容工坊`, padX, 1392);
  ctx.textAlign = "right";
  ctx.fillText(`${pageIndex + 1} / ${totalPages}`, W - padX, 1392);
  ctx.textAlign = "left";
}

/* ==========================================================================
   WeChat Official Account Cover Canvas Renderer (2.35:1 Headline / 1:1 Sub)
   ========================================================================== */

export function renderWeChatCoverCanvas(
  canvas,
  { title = "", subtitle = "", kicker = "深度笔记", ratio = "2.35:1", themeKey = "404-editorial", authorName = "创作者", avatarImg = null } = {}
) {
  const isSquare = ratio === "1:1";
  const W = isSquare ? 1080 : 1800;
  const H = isSquare ? 1080 : 766;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const theme = CREATOR_THEMES[themeKey] || CREATOR_THEMES["404-editorial"];
  const fontDisplay = theme.editorialMinimal
    ? '"PingFang SC", "Noto Sans CJK SC", "Hiragino Sans GB", sans-serif'
    : '"STDongGuanTi", "上图东观体", "CooperZhengKai", "汇迹正楷", serif';
  const fontBody = '"PingFang SC", "Noto Sans CJK SC", "Inter Variable", sans-serif';

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);
  if (!theme.noGrid) drawSubtleGrid(ctx, W, H, theme.gridLine, 48);

  if (theme.editorialMinimal) {
    // 404NotBoring Minimalist Pure-White WeChat Cover (zero loud border!)
    const padX = isSquare ? 96 : 136;
    const textMaxW = isSquare ? W - padX * 2 : W - padX * 2 - 140;
    ctx.fillStyle = theme.surface;
    ctx.fillRect(W - (isSquare ? 0 : 280), 0, isSquare ? 0 : 280, H);

    ctx.font = `700 28px ${fontBody}`;
    ctx.fillStyle = theme.gold;
    ctx.fillText(kicker || "查阅笔记 · 404NotBoring", padX, isSquare ? 148 : 118);
    ctx.fillRect(padX, isSquare ? 162 : 132, 92, 4);

    let curY = isSquare ? 310 : 262;
    ctx.fillStyle = theme.ink;
    ctx.font = `700 ${isSquare ? 78 : 84}px ${fontDisplay}`;
    const tLines = wrapMixedText(ctx, plainTitleFromBracketed(title) || "公众号文章标题", textMaxW, 3);
    tLines.forEach((tl) => {
      ctx.fillText(tl, padX, curY);
      curY += isSquare ? 106 : 112;
    });

    roundRectPath(ctx, padX, curY - 24, 136, 7, 3.5);
    ctx.fillStyle = theme.gold;
    ctx.fill();
    curY += 46;

    if (subtitle) {
      ctx.fillStyle = theme.muted;
      ctx.font = `500 ${isSquare ? 34 : 36}px ${fontBody}`;
      const sLines = wrapMixedText(ctx, subtitle, textMaxW, 2);
      sLines.forEach((sl) => {
        ctx.fillText(sl, padX, curY);
        curY += 54;
      });
    }

    drawSignatureBadge(ctx, padX, H - (isSquare ? 168 : 140), {
      theme,
      authorName,
      authorBio: "404NotBoring · 公众号原创",
      avatarImg,
      isDark: false,
    });
    return;
  }

  // Outer Frame
  const bw = themeKey === "ying-brand" ? 24 : 14;
  ctx.strokeStyle = theme.coverBorder;
  ctx.lineWidth = bw;
  ctx.strokeRect(bw / 2, bw / 2, W - bw, H - bw);

  // Decorative Right Accent Panel on 2.35:1 wide cover (keeps WeChat center-crop safe!)
  if (!isSquare) {
    ctx.save();
    ctx.fillStyle = theme.isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(6, 82, 121, 0.055)";
    ctx.beginPath();
    ctx.arc(W - 150, H / 2, 320, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const padX = isSquare ? 96 : 124;
  const textMaxW = isSquare ? W - padX * 2 : W - padX * 2 - 120;

  // Kicker pill
  ctx.font = `700 30px ${fontBody}`;
  const kw = ctx.measureText(kicker || "深度长文").width + 52;
  roundRectPath(ctx, padX, isSquare ? 132 : 96, kw, 58, 29);
  ctx.fillStyle = theme.pillBg;
  ctx.fill();
  ctx.fillStyle = theme.pillInk;
  ctx.textBaseline = "middle";
  ctx.fillText(kicker || "深度长文", padX + 26, (isSquare ? 132 : 96) + 30);
  ctx.textBaseline = "alphabetic";

  // Main Cover Title
  let curY = isSquare ? 320 : 272;
  ctx.fillStyle = theme.ink;
  ctx.font = `700 ${isSquare ? 82 : 88}px ${fontDisplay}`;
  const tLines = wrapMixedText(ctx, plainTitleFromBracketed(title) || "公众号文章标题", textMaxW, 3);
  tLines.forEach((tl) => {
    ctx.fillText(tl, padX, curY);
    curY += isSquare ? 114 : 118;
  });

  // Amber highlight underline
  roundRectPath(ctx, padX, curY - 14, 156, 12, 6);
  ctx.fillStyle = theme.gold;
  ctx.fill();
  curY += 54;

  // Subtitle
  if (subtitle) {
    ctx.fillStyle = theme.bodyInk;
    ctx.font = `500 ${isSquare ? 38 : 40}px ${fontBody}`;
    const sLines = wrapMixedText(ctx, subtitle, textMaxW, 2);
    sLines.forEach((sl) => {
      ctx.fillText(sl, padX, curY);
      curY += 58;
    });
  }

  // Author Signature Bottom
  drawSignatureBadge(ctx, padX, H - (isSquare ? 174 : 146), {
    theme,
    authorName,
    authorBio: "微信公众号 · 原创精选",
    avatarImg,
    isDark: Boolean(theme.isDark),
  });
}

/* ==========================================================================
   WeChat Official Account Inline-Styled HTML Renderer
   (100% inline styles so Cmd+C -> Cmd+V into mp.weixin.qq.com preserves style!)
   ========================================================================== */

function escapeHtmlBasic(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderWeChatHtml(title = "", rawMarkdown = "", { themeKey = "404-editorial", authorName = "创作者" } = {}) {
  const theme = CREATOR_THEMES[themeKey] || CREATOR_THEMES["404-editorial"];
  const is404 = Boolean(theme.editorialMinimal);
  const md = cleanSiYuanMarkdown(rawMarkdown);
  const accent = theme.wxAccent || "#065279";
  const hi = theme.wxHighlight || "#fbc024";
  const tint = theme.wxTint || "#f7f5f2";
  const fontBody = is404
    ? 'Optima, "LXGW WenKai", "霞鹜文楷", KaiTi, STKaiti, "Songti SC", "PingFang SC", serif'
    : '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  const footnotes = [];
  const formatInline = (text) => {
    let out = escapeHtmlBasic(text);
    // Links -> WeChat-safe superscript numbered references
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, (_, label, url) => {
      footnotes.push({ label, url });
      const idx = footnotes.length;
      return `<span style="color:${accent};border-bottom:1px solid ${accent};padding-bottom:1px;">${label}</span><sup style="color:${accent};font-size:11px;font-weight:700;">[${idx}]</sup>`;
    });
    if (is404) {
      // 404NotBoring signature inline term pill (#FFF5E3 / #9B6E23) & half-height amber marker
      out = out.replace(/`([^`]+)`/g, `<span style="color:#9B6E23;background-color:#FFF5E3;padding:2px 5px;border-radius:3px;">$1</span>`);
      out = out.replace(/==([^=]+)==/g, `<span style="font-weight:700;color:#3A3A3A;background:linear-gradient(transparent 55%,rgba(251,192,36,0.55) 55%);">$1</span>`);
      out = out.replace(/\*\*([^*]+)\*\*/g, `<strong style="color:#3A3A3A;font-weight:700;background:linear-gradient(transparent 58%,rgba(251,192,36,0.45) 58%);">$1</strong>`);
      out = out.replace(/\*([^*]+)\*/g, `<em style="color:#7A8694;">$1</em>`);
      return out;
    }
    // Inline code
    out = out.replace(/`([^`]+)`/g, `<code style="background:#edf2f5;color:${accent};padding:2px 6px;border-radius:4px;font-size:13.5px;font-family:Menlo,Consolas,monospace;">$1</code>`);
    // Highlight ==text==
    out = out.replace(/==([^=]+)==/g, `<span style="background:rgba(251,192,36,0.34);padding:1px 4px;border-radius:3px;">$1</span>`);
    // Bold
    out = out.replace(/\*\*([^*]+)\*\*/g, `<strong style="color:${accent};font-weight:700;">$1</strong>`);
    // Italic
    out = out.replace(/\*([^*]+)\*/g, `<em style="color:#4b5c66;">$1</em>`);
    return out;
  };

  const lines = md.split("\n");
  const blocks = [];
  let i = 0;
  let inList = null; // "ul" | "ol"
  let listItems = [];
  let h2Seq = 0;
  let leadSummary = "";

  const flushList = () => {
    if (!inList || !listItems.length) return;
    const tag = inList;
    const itemsHtml = listItems
      .map((item, idx) =>
        tag === "ol"
          ? `<li style="margin:${is404 ? "8px 0" : "6px 0"};line-height:${is404 ? "1.92" : "1.82"};color:${is404 ? "#666666" : "#223038"};"><span style="color:${accent};font-weight:700;margin-right:6px;">${idx + 1}.</span>${formatInline(item)}</li>`
          : `<li style="margin:${is404 ? "8px 0" : "6px 0"};line-height:${is404 ? "1.92" : "1.82"};color:${is404 ? "#666666" : "#223038"};">${formatInline(item)}</li>`
      )
      .join("");
    blocks.push(
      `<${tag} style="margin:${is404 ? "0 22px 22px" : "12px 0 16px"};padding-left:${tag === "ol" ? "4px" : "22px"};list-style:${tag === "ol" ? "none" : "disc"};">${itemsHtml}</${tag}>`
    );
    inList = null;
    listItems = [];
  };

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      flushList();
      i++;
      continue;
    }

    // Fenced code block (404NotBoring uses calm warm-stone #F7F5F2 box; other themes use macOS dark panel)
    if (trimmed.startsWith("```")) {
      flushList();
      const lang = trimmed.slice(3).trim() || "code";
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      if (is404) {
        blocks.push(
          `<section style="margin:0 22px 22px;padding:14px 16px;background-color:#F7F5F2;border-radius:4px;font-size:13.5px;line-height:1.8;letter-spacing:0.4px;color:#3A3A3A;">` +
            `<pre style="margin:0;white-space:pre-wrap;word-break:break-word;font-family:Menlo,Consolas,monospace;font-size:13px;color:#3A3A3A;">${escapeHtmlBasic(codeLines.join("\n"))}</pre>` +
          `</section>`
        );
      } else {
        blocks.push(
          `<section style="margin:18px 0;border-radius:10px;overflow:hidden;background:#1a1b26;box-shadow:0 6px 18px rgba(0,0,0,0.12);">` +
            `<section style="background:#2d2d3a;padding:8px 14px;display:flex;align-items:center;justify-content:space-between;">` +
              `<span style="letter-spacing:4px;font-size:12px;"><span style="color:#ff5f56;">●</span><span style="color:#ffbd2e;">●</span><span style="color:#27c93f;">●</span></span>` +
              `<span style="color:#9aa5ce;font-size:11px;font-family:Menlo,Consolas,monospace;">${escapeHtmlBasic(lang)}</span>` +
            `</section>` +
            `<pre style="margin:0;padding:14px 16px;overflow-x:auto;color:#c0caf5;font-size:13px;line-height:1.72;font-family:Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-word;">${escapeHtmlBasic(codeLines.join("\n"))}</pre>` +
          `</section>`
        );
      }
      continue;
    }

    // Markdown Table
    if (trimmed.includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
      flushList();
      const parseCells = (row) => row.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const headers = parseCells(trimmed);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        rows.push(parseCells(lines[i].trim()));
        i++;
      }
      const thHtml = headers
        .map((h) => `<th style="padding:9px 11px;background:${is404 ? "#F7F5F2" : tint};color:${accent};font-weight:700;border:1px solid ${is404 ? "#E6E0D6" : "#d9d6cc"};text-align:left;font-size:13.5px;">${formatInline(h)}</th>`)
        .join("");
      const trHtml = rows
        .map(
          (r) =>
            `<tr>${r.map((c, ci) => `<td style="padding:9px 11px;border:1px solid ${is404 ? "#ECE8E0" : "#e4e1d7"};color:${is404 ? (ci === 0 ? "#3A3A3A" : "#666666") : "#223038"};font-weight:${is404 && ci === 0 ? "600" : "400"};font-size:13.5px;line-height:1.7;">${formatInline(c)}</td>`).join("")}</tr>`
        )
        .join("");
      blocks.push(
        `<section style="margin:${is404 ? "0 22px 24px" : "16px 0"};overflow-x:auto;">` +
          `<table style="width:100%;border-collapse:collapse;font-size:14px;"><thead><tr>${thHtml}</tr></thead><tbody>${trHtml}</tbody></table>` +
        `</section>`
      );
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      flushList();
      blocks.push(
        is404
          ? `<section style="margin:32px 22px;border-top:1px solid #EEEEEE;"></section>`
          : `<section style="width:72px;height:2px;background:${hi};margin:26px auto;border-radius:2px;"></section>`
      );
      i++;
      continue;
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      flushList();
      const lvl = hMatch[1].length;
      const hTxt = hMatch[2].trim();
      if (lvl === 1) {
        blocks.push(
          `<h1 style="margin:${is404 ? "28px 22px 16px" : "24px 0 14px"};padding-bottom:8px;border-bottom:${is404 ? "1px solid #EEEEEE" : `2px solid ${hi}`};font-size:${is404 ? "22px" : "21px"};font-weight:700;color:${is404 ? "#3A3A3A" : accent};line-height:1.45;">${formatInline(hTxt)}</h1>`
        );
      } else if (lvl === 2) {
        h2Seq++;
        if (is404) {
          const cleanH2 = hTxt.replace(/^[一二三四五六七八九十\d]+[、.．]\s*/, "");
          const seqStr = String(h2Seq).padStart(2, "0");
          blocks.push(
            `<section style="margin:46px 22px 20px;text-align:left;">` +
              `<h2 style="margin:0;font-size:19.5px;line-height:1.5;font-weight:700;color:#3A3A3A;">` +
                `<span style="margin-right:10px;color:#065279;font-weight:900;">${seqStr}</span>` +
                `<span style="background:linear-gradient(#FFFFFF 60%,#FBC024 30%);">${formatInline(cleanH2)}</span>` +
              `</h2>` +
            `</section>`
          );
        } else {
          blocks.push(
            `<h2 style="margin:28px 0 12px;padding:4px 0 6px;border-bottom:1px solid #e2ddd2;font-size:18px;font-weight:700;color:${accent};line-height:1.45;">` +
              `<span style="display:inline-block;width:6px;height:16px;background:${hi};border-radius:3px;margin-right:8px;vertical-align:-2px;"></span>${formatInline(hTxt)}` +
            `</h2>`
          );
        }
      } else {
        blocks.push(
          `<h3 style="margin:${is404 ? "24px 22px 12px" : "20px 0 10px"};font-size:16px;font-weight:700;color:${is404 ? "#9B6E23" : accent};line-height:1.5;">${formatInline(hTxt)}</h3>`
        );
      }
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      flushList();
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      // In 404NotBoring mode, the very first top blockquote becomes the muted lead intro summary under H1!
      if (is404 && !blocks.length && !leadSummary) {
        leadSummary = qLines.join(" ");
        continue;
      }
      if (is404) {
        blocks.push(
          `<section style="margin:30px 22px 32px;padding:6px 0 6px 18px;border-left:3px solid #FBC024;">` +
            `<p style="margin:0 0 6px;color:#065279;font-size:12px;font-weight:700;letter-spacing:2px;">Key Insight</p>` +
            `<p style="margin:0;color:#3A3A3A;font-size:16px;font-weight:700;line-height:1.75;">${qLines.map(formatInline).join("<br/>")}</p>` +
          `</section>`
        );
      } else {
        blocks.push(
          `<blockquote style="margin:16px 0;padding:12px 16px;background:${tint};border-left:3px solid ${accent};border-radius:0 8px 8px 0;color:#2b3d46;font-size:14.5px;line-height:1.8;">${qLines.map(formatInline).join("<br/>")}</blockquote>`
        );
      }
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      if (inList && inList !== "ul") flushList();
      inList = "ul";
      listItems.push(trimmed.replace(/^[-*+]\s+/, ""));
      i++;
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      if (inList && inList !== "ol") flushList();
      inList = "ol";
      listItems.push(trimmed.replace(/^\d+\.\s+/, ""));
      i++;
      continue;
    }

    // Normal paragraph
    flushList();
    blocks.push(
      is404
        ? `<p style="margin:0 22px 22px;font-size:15.5px;line-height:1.95;color:#666666;letter-spacing:0.8px;">${formatInline(trimmed)}</p>`
        : `<p style="margin:12px 0;font-size:15.5px;line-height:1.86;color:#223038;letter-spacing:0.03em;text-align:justify;">${formatInline(trimmed)}</p>`
    );
    i++;
  }
  flushList();

  // Append automatic WeChat footnote links block
  if (footnotes.length) {
    const fnRows = footnotes
      .map(
        (fn, idx) =>
          `<p style="margin:4px 0;font-size:12.5px;color:#7A8694;word-break:break-all;">[${idx + 1}] ${escapeHtmlBasic(fn.label)}：${escapeHtmlBasic(fn.url)}</p>`
      )
      .join("");
    blocks.push(
      `<section style="margin:${is404 ? "28px 22px 0" : "28px 0 0"};padding-top:14px;border-top:1px dashed ${is404 ? "#E6E0D6" : "#d4d0c5"};">` +
        `<p style="margin:0 0 6px;font-size:13px;font-weight:700;color:${accent};">参考链接</p>${fnRows}` +
      `</section>`
    );
  }

  // Brand footer card
  if (is404) {
    blocks.push(
      `<section style="margin:56px 22px 32px;padding:28px 0 0;border-top:1px solid #EEEEEE;">` +
        `<p style="margin:0 0 4px;color:#065279;font-size:15px;font-weight:700;">${escapeHtmlBasic(authorName || "创作者")}</p>` +
        `<p style="margin:0;color:#999999;font-size:12px;line-height:1.7;">高校青年教师 · 每天学一点 AI、用一点 AI</p>` +
        `<p style="margin:16px 0 0;color:#3A3A3A;font-size:16px;font-weight:700;">愿你我都成为发光发热之人！</p>` +
      `</section>`
    );
  } else {
    blocks.push(
      `<section style="margin-top:30px;padding:14px 16px;background:${tint};border-radius:10px;border:1px solid rgba(6,82,121,0.14);text-align:center;">` +
        `<p style="margin:0;font-size:13.5px;font-weight:700;color:${accent};">文 / ${escapeHtmlBasic(authorName || "创作者")}</p>` +
        `<p style="margin:5px 0 0;font-size:12.5px;color:#5a6b73;">如果这篇笔记对你有启发，欢迎点个「赞」与「在看」，转发给需要的朋友。</p>` +
      `</section>`
    );
  }

  const cleanHeaderTitle = title ? plainTitleFromBracketed(title) : "";
  const headerHtml = cleanHeaderTitle
    ? is404
      ? `<section style="margin:28px 22px 34px;padding:0 0 24px;border-bottom:1px solid #EEEEEE;">` +
          `<p style="margin:0 0 10px;color:#065279;font-size:12px;font-weight:700;letter-spacing:4px;">查阅笔记</p>` +
          `<h1 style="margin:0;color:#3A3A3A;font-size:25px;line-height:1.5;font-weight:700;">${escapeHtmlBasic(cleanHeaderTitle)}</h1>` +
          (leadSummary ? `<p style="margin:14px 0 0;color:#999999;font-size:14px;line-height:1.8;">${escapeHtmlBasic(leadSummary)}</p>` : "") +
        `</section>`
      : `<section style="margin-bottom:20px;padding-bottom:12px;border-bottom:1.5px solid #e4dfd2;">` +
          `<p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:0.08em;color:${accent};">YING 原创笔记</p>` +
          `<h1 style="margin:0;font-size:22px;font-weight:700;color:#14232b;line-height:1.42;">${escapeHtmlBasic(cleanHeaderTitle)}</h1>` +
        `</section>`
    : "";

  return is404
    ? `<section style="max-width:677px;margin:0 auto;padding:8px 0;background-color:#FFFFFF;color:#666666;font-family:${fontBody};font-size:15.5px;line-height:1.95;letter-spacing:0.8px;">${headerHtml}${blocks.join("")}</section>`
    : `<section style="max-width:680px;margin:0 auto;padding:18px 16px;background:${theme.wxBg};font-family:${fontBody};color:#223038;">${headerHtml}${blocks.join("")}</section>`;
}

/* ==========================================================================
   Zero-Dependency Pure-JS Standard PKZIP Builder (STORE Method + CRC32)
   Packs multiple PNG Uint8Arrays into ONE standard .zip file offline!
   ========================================================================== */

const ZIP_CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32Bytes(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = ZIP_CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipBytes(files = []) {
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const data = file.bytes instanceof Uint8Array ? file.bytes : new Uint8Array(file.bytes);
    const crc = crc32Bytes(data);
    const size = data.length;

    // Local File Header (30 bytes + filename)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); // local header signature
    lv.setUint16(4, 20, true);         // version needed
    lv.setUint16(6, 0x0800, true);     // UTF-8 filename flag
    lv.setUint16(8, 0, true);          // compression method: STORE (0)
    lv.setUint16(10, 0, true);         // mod time
    lv.setUint16(12, 0, true);         // mod date
    lv.setUint32(14, crc, true);       // crc-32
    lv.setUint32(18, size, true);      // compressed size
    lv.setUint32(22, size, true);      // uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, data);

    // Central Directory Header (46 bytes + filename)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); // central dir signature
    cv.setUint16(4, 20, true);         // version made by
    cv.setUint16(6, 20, true);         // version needed
    cv.setUint16(8, 0x0800, true);     // UTF-8 flag
    cv.setUint16(10, 0, true);         // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);    // relative offset of local header
    ch.set(nameBytes, 46);

    centralParts.push(ch);
    offset += lh.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);          // EOCD signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) { out.set(p, pos); pos += p.length; }
  for (const p of centralParts) { out.set(p, pos); pos += p.length; }
  out.set(eocd, pos);
  return out;
}
