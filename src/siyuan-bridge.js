/* SiYuan Kernel API bridge (fetchSyncPost + native block attrs + SQL) + standalone preview mock */

import { todayISO, formatLocalSiYuanTimestamp } from "./utils/date.js";
import { parseIAL } from "./utils/format.js";

export const DEFAULT_DAILY_NOTEBOOK_NAME = "Daily Note";

function escapeSql(str) {
  return String(str || "").replace(/'/g, "''");
}

function getParentHpath(hpath = "") {
  const parts = String(hpath || "").split("/").filter(Boolean);
  if (parts.length <= 1) return "";
  parts.pop();
  return `/${parts.join("/")}`;
}

function getLeafHpathName(doc) {
  const parts = String(doc?.hpath || "").split("/").filter(Boolean);
  return parts.length ? parts[parts.length - 1] : String(doc?.content || doc?.id || "未命名文档").replace(/[\\/]+/g, "-");
}

/* Pure validation helper for Drag-and-Drop doc/folder classification */
export function canDropDocsOnTarget(docs = [], target = null) {
  const list = (Array.isArray(docs) ? docs : []).filter((d) => d && d.id);
  if (!list.length || !target) return { allowed: false, reason: "empty", movableDocs: [] };

  const targetBox = String(target.toNotebookId || "");
  const targetParentId = String(target.toParentDocId || "");
  const targetHpath = String(target.toParentHpath || "").replace(/\/+$/, "");
  if (!targetBox && !targetParentId) return { allowed: false, reason: "no_target", movableDocs: [] };

  // Never allow dropping a folder into itself or into one of its own descendants
  for (const d of list) {
    if (targetParentId && d.id === targetParentId) {
      return { allowed: false, reason: "self", movableDocs: [] };
    }
    const docHpath = String(d.hpath || "").replace(/\/+$/, "");
    if (
      docHpath &&
      targetHpath &&
      (!targetBox || !d.box || d.box === targetBox) &&
      (targetHpath === docHpath || targetHpath.startsWith(`${docHpath}/`))
    ) {
      return { allowed: false, reason: "descendant", movableDocs: [] };
    }
  }

  // Filter out docs already sitting at the exact target (box + parentHpath)
  const movableDocs = list.filter((d) => {
    const sameBox = targetBox ? d.box === targetBox : true;
    const curParent = getParentHpath(d.hpath || "");
    return !(sameBox && curParent === targetHpath);
  });

  if (!movableDocs.length) {
    return { allowed: false, reason: "same_location", movableDocs: [] };
  }
  return { allowed: true, reason: "ok", movableDocs };
}

function getPreviewMockData() {
  const now = new Date();
  const fmt = (daysAgo) => {
    const d = new Date(now.getTime() - daysAgo * 86400000);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}00`;
  };
  return {
    notebooks: [
      { id: "demo-nb-lit", name: "参考论文阅读笔记", icon: "📚", closed: false },
      { id: "demo-nb-paper", name: "论文", icon: "📝", closed: false },
      { id: "demo-nb-course", name: "Python 教学", icon: "🐍", closed: false },
      { id: "demo-nb-notes", name: "My Notebook", icon: "📒", closed: false },
      { id: "demo-nb-life", name: "个人记录", icon: "🌿", closed: false },
    ],
    docs: [
      {
        id: "demo-lit-1",
        box: "demo-nb-lit",
        content: "数字基础设施建设、区域创新溢出与全要素生产率",
        hpath: "/数字基础设施建设、区域创新溢出与全要素生产率",
        updated: fmt(0.6),
        ial: '{: custom-lit-status="reading" custom-lit-journal="经济研究" custom-lit-year="2025" custom-lit-authors="示例作者 A, 示例作者 B" custom-lit-method="移位份额 IV + 空间面板" custom-lit-rating="5" custom-lit-tags="数字经济, 区域创新" custom-lit-takeaway="数字基础设施通过上下游供应链外溢显著提升区域企业协同创新效率"}',
      },
      {
        id: "demo-lit-2",
        box: "demo-nb-lit",
        content: "Digital Transformation and Bank Credit Allocation",
        hpath: "/Digital Transformation and Bank Credit Allocation",
        updated: fmt(2.2),
        ial: '{: custom-lit-status="done" custom-lit-journal="Journal of Financial Economics" custom-lit-year="2024" custom-lit-authors="Chen et al." custom-lit-method="Staggered DID" custom-lit-rating="5" custom-lit-tags="银行数字化, 信贷结构" custom-lit-takeaway="数字化投入显著降低中小微企业信息不对称，提升信用贷占比"}',
      },
      {
        id: "demo-lit-3",
        box: "demo-nb-lit",
        content: "Green Finance Policy and Corporate Carbon Transition",
        hpath: "/Green Finance Policy and Corporate Carbon Transition",
        updated: fmt(4.5),
        ial: '{: custom-lit-status="cited" custom-lit-journal="Journal of Empirical Finance" custom-lit-year="2023" custom-lit-authors="Wang & Liu" custom-lit-method="Panel FE + IV" custom-lit-rating="4" custom-lit-tags="绿色金融, 企业转型" custom-lit-takeaway="绿色信贷政策通过融资约束渠道推动高耗能企业加速低碳技术改造"}',
      },
      {
        id: "demo-lit-4",
        box: "demo-nb-lit",
        content: "Causal Mediation Analysis with Continuous Treatments",
        hpath: "/Causal Mediation Analysis with Continuous Treatments",
        updated: fmt(6.1),
        ial: '{: custom-lit-status="to_read" custom-lit-journal="Review of Economics and Statistics" custom-lit-year="2024" custom-lit-authors="Imai & Kim" custom-lit-method="因果中介识别" custom-lit-rating="4" custom-lit-tags="方法论, 因果推断" custom-lit-takeaway="待精读第三节敏感性分析推导"}',
      },
      {
        id: "demo-paper-1",
        box: "demo-nb-paper",
        content: "制造业数字化转型与绿色创新绩效研究（示例稿）",
        hpath: "/制造业数字化转型与绿色创新绩效研究（示例稿）",
        updated: fmt(0.2),
        ial: "",
      },
      {
        id: "demo-paper-2",
        box: "demo-nb-paper",
        content: "商业银行数字化转型对信贷结构的影响研究",
        hpath: "/商业银行数字化转型对信贷结构的影响研究",
        updated: fmt(1.1),
        ial: "",
      },
      {
        id: "demo-paper-sub-1",
        box: "demo-nb-paper",
        content: "实证模型设定与基准回归结果",
        hpath: "/商业银行数字化转型对信贷结构的影响研究/实证模型设定与基准回归结果",
        updated: fmt(0.5),
        ial: "",
      },
      {
        id: "demo-paper-sub-2",
        box: "demo-nb-paper",
        content: "工具变量与稳健性检验说明",
        hpath: "/商业银行数字化转型对信贷结构的影响研究/工具变量与稳健性检验说明",
        updated: fmt(0.9),
        ial: "",
      },
      {
        id: "demo-course-1",
        box: "demo-nb-course",
        content: "期末作业提交与评分标准",
        hpath: "/作业与考核/期末作业提交与评分标准",
        updated: fmt(2.4),
        ial: "",
      },
      {
        id: "demo-course-ch1",
        box: "demo-nb-course",
        content: "第01讲 Python 环境与基础语法",
        hpath: "/课件讲义/第01讲 Python 环境与基础语法",
        updated: fmt(1.5),
        ial: "",
      },
      {
        id: "demo-course-ch2",
        box: "demo-nb-course",
        content: "第02讲 Pandas 财务数据清洗实战",
        hpath: "/课件讲义/第02讲 Pandas 财务数据清洗实战",
        updated: fmt(0.7),
        ial: "",
      },
      {
        id: "demo-note-1",
        box: "demo-nb-notes",
        content: "机制检验与异质性分析写作备忘",
        hpath: "/机制检验与异质性分析写作备忘",
        updated: fmt(5),
        ial: "",
      },
      {
        id: "demo-life-1",
        box: "demo-nb-life",
        content: "2026 年度学术规划与个人复盘清单",
        hpath: "/2026 年度学术规划与个人复盘清单",
        updated: fmt(0.8),
        ial: "",
      },
      {
        id: "demo-life-2",
        box: "demo-nb-life",
        content: "高校科研经费报销注意事项速记",
        hpath: "/高校科研经费报销注意事项速记",
        updated: fmt(3.2),
        ial: "",
      },
    ],
    todos: [
      { id: "demo-todo-1", root_id: "demo-paper-1", box: "demo-nb-paper", hpath: "/制造业数字化转型与绿色创新绩效研究（示例稿）", content: "补做分样本稳健性检验与机制检验图示", markdown: "- [ ] 补做分样本稳健性检验与机制检验图示", checked: false, updated: fmt(0.4) },
      { id: "demo-todo-2", root_id: "demo-course-1", box: "demo-nb-course", hpath: "/作业与考核/期末作业提交与评分标准", content: "整理本学期学生 Python 期末提交名单", markdown: "- [ ] 整理本学期学生 Python 期末提交名单", checked: false, updated: fmt(1.2) },
      { id: "demo-todo-3", root_id: "demo-paper-2", box: "demo-nb-paper", hpath: "/商业银行数字化转型对信贷结构的影响研究", content: "核对银行年报词频构造口径", markdown: "- [ ] 核对银行年报词频构造口径", checked: false, updated: fmt(2.1) },
    ],
    dailyNotes: {
      [todayISO()]: { id: "demo-daily-today", title: todayISO() },
    },
  };
}

export const SCENE_TEMPLATES = [
  {
    key: "teaching",
    label: "教学课次 / 通知",
    badge: "教学",
    desc: "自动归入「Python 教学」本子，含教学目标、课前准备、课堂要点与课后作业模板",
    nbMatch: /python|教学|课程/i,
    defaultTitle: (iso) => `第X讲 课堂讲义与作业通知 (${iso})`,
    buildMd: (title, iso) => [
      `# ${title}`,
      ``,
      `> **授课日期**：${iso} ｜ **课程**：Python 编程与数据分析`,
      ``,
      `## 一、本节教学目标`,
      `- `,
      ``,
      `## 二、课前下载 / 预习通知`,
      `- [ ] 提前确认环境与素材下载`,
      ``,
      `## 三、课堂演示与实操步骤`,
      `1. `,
      ``,
      `## 四、课后必做作业与提交要求`,
      `- **提交截止**：`,
      `- **评分要点**：`,
    ].join("\n"),
  },
  {
    key: "literature",
    label: "文献精读卡",
    badge: "文献",
    desc: "打开文献精读弹窗（支持 AI 粘贴摘要自动填表），直连「参考论文阅读笔记」",
    action: "literature",
  },
  {
    key: "paper_comp",
    label: "论文 / 竞赛进展",
    badge: "科研",
    desc: "自动归入「论文」本子，含当前阶段、核心论点/原型、卡点与下步行动",
    nbMatch: /^论文$|论文|竞赛|课题/i,
    defaultTitle: (iso) => `项目阶段进展记录 (${iso})`,
    buildMd: (title, iso) => [
      `# ${title}`,
      ``,
      `> **记录日期**：${iso} ｜ **当前阶段**：初稿 / 实证检验 / 原型打磨`,
      ``,
      `## 本次推进核心进展`,
      `- `,
      ``,
      `## 当前卡点与待核查问题`,
      `- [ ] `,
      ``,
      `## 下一步行动清单`,
      `- [ ] `,
    ].join("\n"),
  },
  {
    key: "column",
    label: "方法论 / 专栏草稿",
    badge: "写作",
    desc: "自动归入「My Notebook」，含痛点引入、结构拆解与实操清单骨架",
    nbMatch: /my notebook|专栏|随笔|写作|方法/i,
    defaultTitle: (iso) => `方法论笔记草稿 (${iso})`,
    buildMd: (title, iso) => [
      `# ${title}`,
      ``,
      `> **起草日期**：${iso} ｜ **备选标题**：`,
      ``,
      `## 一、反直觉痛点引入`,
      `- `,
      ``,
      `## 二、核心框架拆解`,
      `1. `,
      ``,
      `## 三、可直接照做的操作清单`,
      `- [ ] `,
    ].join("\n"),
  },
  {
    key: "grant",
    label: "科研报销 / 材料核验",
    badge: "经费",
    desc: "打开科研支出登记与 AI 识票核验（自动匹配 7 大科目佐证材料清单）",
    action: "grant",
  },
  {
    key: "blank",
    label: "自定义空白笔记",
    badge: "通用",
    desc: "自由选择笔记本与子目录创建空白思源文档",
    action: "blank",
  },
];

export class SiYuanBridge {
  constructor(plugin = null, siyuanApi = null) {
    this.plugin = plugin;
    this.siyuanApi = siyuanApi;
    this.isSiYuan = Boolean(plugin && typeof fetch === "function" && typeof window !== "undefined" && (window.siyuan || siyuanApi));
    this.mock = this.isSiYuan ? null : getPreviewMockData();
    this._notebookMap = new Map();
    // Short-TTL tombstones & created/moved-doc overlays prevent SiYuan's async SQLite lag (~150-900ms) from flickering UI
    this._deletedDocs = new Map(); // id -> { box, hpath, expiresAt }
    this._deletedNotebooks = new Map(); // nbId -> expiresAt
    this._pendingCreatedDocs = new Map(); // id -> { doc, expiresAt }
    this._pendingMovedDocs = new Map(); // id -> { fromBox, fromHpath, toBox, toHpath, doc, expiresAt }
  }

  _pruneTombstones() {
    const now = Date.now();
    for (const [k, v] of this._deletedDocs.entries()) {
      if (!v || v.expiresAt <= now) this._deletedDocs.delete(k);
    }
    for (const [k, exp] of this._deletedNotebooks.entries()) {
      if (!exp || exp <= now) this._deletedNotebooks.delete(k);
    }
    for (const [k, v] of this._pendingCreatedDocs.entries()) {
      if (!v || v.expiresAt <= now) this._pendingCreatedDocs.delete(k);
    }
    for (const [k, v] of this._pendingMovedDocs.entries()) {
      if (!v || v.expiresAt <= now) this._pendingMovedDocs.delete(k);
    }
  }

  recordMovedDocs(docs = [], { toNotebookId = "", toParentHpath = "" } = {}, ttlMs = 12000) {
    const cleanTargetHpath = String(toParentHpath || "").replace(/\/+$/, "");
    const stamp = formatLocalSiYuanTimestamp();
    const expiresAt = Date.now() + ttlMs;
    for (const d of docs || []) {
      if (!d?.id) continue;
      const toBox = toNotebookId || d.box || "";
      const leaf = getLeafHpathName(d);
      const nextHpath = `${cleanTargetHpath}/${leaf}`;
      const movedDoc = {
        ...d,
        box: toBox,
        hpath: nextHpath,
        updated: d.updated || stamp,
        notebookName: this.getNotebookName(toBox),
      };
      this._pendingCreatedDocs.delete(d.id);
      this._pendingMovedDocs.set(d.id, {
        fromBox: d.box || "",
        fromHpath: String(d.hpath || "").replace(/\/+$/, ""),
        toBox,
        toHpath: nextHpath,
        doc: movedDoc,
        expiresAt,
      });
    }
  }

  _reconcileMovedRow(row) {
    if (!row || !this._pendingMovedDocs.size) return row;
    const direct = this._pendingMovedDocs.get(row.id);
    if (direct) {
      const rowHpath = String(row.hpath || "").replace(/\/+$/, "");
      if (row.box === direct.toBox && rowHpath === direct.toHpath) {
        // SQLite has caught up! Retire pending move entry cleanly
        this._pendingMovedDocs.delete(row.id);
        return row;
      }
      return {
        ...row,
        box: direct.toBox,
        hpath: direct.toHpath,
        notebookName: this.getNotebookName(direct.toBox),
      };
    }
    // Check if row is a descendant of a moved parent folder
    const rowHpath = String(row.hpath || "").replace(/\/+$/, "");
    for (const mv of this._pendingMovedDocs.values()) {
      if (mv.fromHpath && (!mv.fromBox || row.box === mv.fromBox) && rowHpath.startsWith(`${mv.fromHpath}/`)) {
        const suffix = rowHpath.slice(mv.fromHpath.length);
        return {
          ...row,
          box: mv.toBox,
          hpath: `${mv.toHpath}${suffix}`,
          notebookName: this.getNotebookName(mv.toBox),
        };
      }
    }
    return row;
  }

  rememberCreatedDoc(doc, ttlMs = 12000) {
    if (!doc?.id) return;
    this._deletedDocs.delete(doc.id);
    this._pendingCreatedDocs.set(doc.id, { doc: { ...doc }, expiresAt: Date.now() + ttlMs });
  }

  patchPendingCreatedDoc(data) {
    if (!data || typeof data !== "object") {
      this._pendingCreatedDocs.clear();
      return;
    }
    const id = data.id || data.rootID || "";
    const nextTitle = String(data.title || data.name || "").trim();
    if (!id) {
      this._pendingCreatedDocs.clear();
      return;
    }
    const entry = this._pendingCreatedDocs.get(id);
    if (!entry) return;
    const prev = entry.doc;
    let nextHpath = String(data.hpath || prev.hpath || "");
    if (!data.hpath && nextTitle && prev.hpath) {
      const parts = String(prev.hpath).split("/").filter(Boolean);
      if (parts.length) {
        parts[parts.length - 1] = nextTitle.replace(/[\\/]+/g, "-");
        nextHpath = `/${parts.join("/")}`;
      }
    }
    entry.doc = {
      ...prev,
      content: nextTitle || prev.content,
      hpath: nextHpath,
      updated: formatLocalSiYuanTimestamp(),
    };
  }

  clearPendingCreatedDocs(docId = "") {
    if (docId) this._pendingCreatedDocs.delete(docId);
    else this._pendingCreatedDocs.clear();
  }

  markDocDeleted(doc, ttlMs = 12000) {
    const id = typeof doc === "string" ? doc : doc?.id;
    if (!id) return;
    this._pendingCreatedDocs.delete(id);
    this._deletedDocs.set(id, {
      box: typeof doc === "object" ? (doc.box || "") : "",
      hpath: typeof doc === "object" ? (doc.hpath || "") : "",
      expiresAt: Date.now() + ttlMs,
    });
  }

  markNotebookDeleted(nbId, ttlMs = 12000) {
    if (!nbId) return;
    this._deletedNotebooks.set(nbId, Date.now() + ttlMs);
  }

  isNotebookTombstoned(nbId) {
    this._pruneTombstones();
    return Boolean(nbId && this._deletedNotebooks.has(nbId));
  }

  isDocTombstoned(row) {
    this._pruneTombstones();
    if (!row) return false;
    const id = row.id || row.docId || "";
    const rootId = row.root_id || "";
    const box = row.box || "";
    const hpath = String(row.hpath || "");
    if (box && this._deletedNotebooks.has(box)) return true;
    if ((id && this._deletedDocs.has(id)) || (rootId && this._deletedDocs.has(rootId))) return true;
    for (const tomb of this._deletedDocs.values()) {
      if (tomb.hpath && (!tomb.box || tomb.box === box) && (hpath === tomb.hpath || hpath.startsWith(`${tomb.hpath}/`))) {
        return true;
      }
    }
    return false;
  }

  buildTombstoneSqlFilter() {
    this._pruneTombstones();
    const parts = [];
    if (this._deletedDocs.size) {
      const ids = [...this._deletedDocs.keys()].map((id) => `'${escapeSql(id)}'`).join(", ");
      parts.push(`AND id NOT IN (${ids}) AND root_id NOT IN (${ids})`);
      for (const tomb of this._deletedDocs.values()) {
        if (tomb.hpath) {
          const escPath = escapeSql(tomb.hpath);
          if (tomb.box) {
            parts.push(`AND NOT (box = '${escapeSql(tomb.box)}' AND (hpath = '${escPath}' OR hpath LIKE '${escPath}/%'))`);
          } else {
            parts.push(`AND NOT (hpath = '${escPath}' OR hpath LIKE '${escPath}/%')`);
          }
        }
      }
    }
    if (this._deletedNotebooks.size) {
      const boxes = [...this._deletedNotebooks.keys()].map((b) => `'${escapeSql(b)}'`).join(", ");
      parts.push(`AND box NOT IN (${boxes})`);
    }
    return parts.join(" ");
  }

  getThemeMode() {
    if (typeof document !== "undefined") {
      const mode = document.documentElement.getAttribute("data-theme-mode");
      if (mode === "dark" || mode === "light") return mode;
      if (window.siyuan?.config?.appearance?.mode === 1) return "dark";
    }
    return "light";
  }

  notify(msg, isError = false) {
    if (this.siyuanApi?.showMessage) {
      this.siyuanApi.showMessage(msg, isError ? 5000 : 2800, isError ? "error" : "info");
      return;
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("carrot-home-toast", { detail: { msg, isError } }));
    }
  }

  async post(url, payload = {}) {
    if (!this.isSiYuan) return { code: 0, data: null };
    try {
      if (this.siyuanApi?.fetchSyncPost) {
        const res = await this.siyuanApi.fetchSyncPost(url, payload);
        if (res && typeof res === "object") return res;
      }
      const headers = { "Content-Type": "application/json" };
      const token = window.siyuan?.config?.api?.token;
      if (token) headers.Authorization = `Token ${token}`;
      const res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      return await res.json();
    } catch (err) {
      console.error("[carrot-home] API error:", url, err);
      return { code: -1, msg: String(err), data: null };
    }
  }

  async loadStorage(fileName) {
    if (this.isSiYuan && this.plugin?.loadData) {
      try {
        const data = await this.plugin.loadData(fileName);
        if (data && typeof data === "object") return data;
        if (typeof data === "string" && data.trim()) return JSON.parse(data);
      } catch (err) {
        console.warn("[carrot-home] loadData failed:", err);
      }
      return null;
    }
    try {
      const raw = localStorage.getItem(`carrot-home:${fileName}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async saveStorage(fileName, data) {
    if (this.isSiYuan && this.plugin?.saveData) {
      try {
        await this.plugin.saveData(fileName, data);
        return true;
      } catch (err) {
        console.error("[carrot-home] saveData failed:", err);
        return false;
      }
    }
    try {
      localStorage.setItem(`carrot-home:${fileName}`, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  async lsAllNotebooks() {
    if (!this.isSiYuan) {
      return this.mock.notebooks.filter((nb) => !this.isNotebookTombstoned(nb.id));
    }
    const res = await this.post("/api/notebook/lsNotebooks", {});
    const list = Array.isArray(res?.data?.notebooks) ? res.data.notebooks : [];
    return list.filter((nb) => !this.isNotebookTombstoned(nb.id));
  }

  async lsNotebooks() {
    if (!this.isSiYuan) {
      const list = this.mock.notebooks.filter((nb) => !nb.closed);
      this._notebookMap = new Map(list.map((n) => [n.id, n]));
      return list;
    }
    const all = await this.lsAllNotebooks();
    const list = all.filter((nb) => !nb.closed);
    this._notebookMap = new Map(list.map((n) => [n.id, n]));
    return list;
  }

  async ensureDailyNoteNotebook(configuredBoxId = "", preferredName = DEFAULT_DAILY_NOTEBOOK_NAME) {
    const all = await this.lsAllNotebooks();

    // 1. Respect explicitly configured notebook if it still exists
    if (configuredBoxId) {
      const existing = all.find((nb) => nb.id === configuredBoxId);
      if (existing) {
        if (existing.closed && this.isSiYuan) {
          await this.post("/api/notebook/openNotebook", { notebook: existing.id });
        }
        return { id: existing.id, name: existing.name, created: false };
      }
    }

    // 2. Reuse an existing dedicated Daily Note notebook if already present
    const byName = all.find((nb) => /^(daily\s*note|每日日记|日记本|日常日记)$/i.test(String(nb.name || "").trim()));
    if (byName) {
      if (byName.closed && this.isSiYuan) {
        await this.post("/api/notebook/openNotebook", { notebook: byName.id });
      }
      return { id: byName.id, name: byName.name, created: false };
    }

    // 3. Create a brand-new dedicated notebook so daily notes NEVER mix into existing folders
    if (!this.isSiYuan) {
      const nb = { id: `mock-nb-daily-${Date.now()}`, name: preferredName, icon: "📅", closed: false };
      this.mock.notebooks.push(nb);
      this._notebookMap.set(nb.id, nb);
      return { id: nb.id, name: nb.name, created: true };
    }

    const res = await this.post("/api/notebook/createNotebook", { name: preferredName });
    const created = res?.data?.notebook;
    if (created?.id) {
      // Best-effort: configure clean /YYYY/MM/YYYY-MM-DD save path on the new notebook
      try {
        const confRes = await this.post("/api/notebook/getNotebookConf", { notebook: created.id });
        const conf = confRes?.data?.conf;
        if (conf) {
          conf.dailyNoteSavePath = '/{{now | date "2006/01"}}/{{now | date "2006-01-02"}}';
          await this.post("/api/notebook/setNotebookConf", { notebook: created.id, conf });
        }
      } catch {
        // Non-fatal if conf update fails
      }
      await this.lsNotebooks();
      this.notify(`已自动新建专用日记本「${created.name}」`);
      return { id: created.id, name: created.name, created: true };
    }
    this.notify(`创建专用日记本失败：${res?.msg || "未知错误"}`, true);
    return null;
  }

  getNotebookName(boxId) {
    return this._notebookMap.get(boxId)?.name || "";
  }

  async setBlockAttrs(blockId, attrs) {
    if (!blockId) return false;
    if (!this.isSiYuan) {
      const doc = this.mock.docs.find((d) => d.id === blockId);
      if (doc) {
        const merged = { ...parseIAL(doc.ial), ...attrs };
        const pairs = Object.entries(merged)
          .filter(([, v]) => v !== "" && v !== null && v !== undefined)
          .map(([k, v]) => `${k}="${String(v).replace(/"/g, "&quot;")}"`);
        doc.ial = `{: ${pairs.join(" ")}}`;
      }
      return true;
    }
    const clean = {};
    for (const [k, v] of Object.entries(attrs || {})) {
      clean[k] = String(v ?? "");
    }
    const res = await this.post("/api/attr/setBlockAttrs", { id: blockId, attrs: clean });
    return res?.code === 0;
  }

  async queryRecentDocs(limit = 16, boxId = "") {
    if (!this.isSiYuan) {
      const filtered = boxId ? this.mock.docs.filter((d) => d.box === boxId) : this.mock.docs;
      return filtered.slice(0, limit).map((d) => ({
        ...d,
        notebookName: this.getNotebookName(d.box),
      }));
    }
    const whereBox = boxId ? `AND box = '${escapeSql(boxId)}'` : "";
    const tombSql = this.buildTombstoneSqlFilter();
    const sql = `SELECT id, box, content, hpath, path, updated, ial FROM blocks WHERE type = 'd' ${whereBox} ${tombSql} ORDER BY updated DESC LIMIT ${Number(limit) || 16}`;
    const res = await this.post("/api/query/sql", { stmt: sql });
    const rows = (Array.isArray(res?.data) ? res.data : []).filter((r) => !this.isDocTombstoned(r));
    this._pruneTombstones();
    const mapped = rows
      .map((r) => this._reconcileMovedRow({
        id: r.id,
        box: r.box,
        content: r.content || r.hpath?.split("/").pop() || "未命名文档",
        hpath: r.hpath || "",
        path: r.path || "",
        updated: r.updated || "",
        ial: r.ial || "",
        notebookName: this.getNotebookName(r.box),
      }))
      .filter((r) => !boxId || r.box === boxId);
    // Merge freshly created or freshly moved docs not yet flushed into SiYuan SQLite index (zero-flicker!)
    const seenIds = new Set(mapped.map((m) => m.id));
    for (const id of seenIds) this._pendingCreatedDocs.delete(id);
    for (const mv of this._pendingMovedDocs.values()) {
      if (seenIds.has(mv.doc.id) || this.isDocTombstoned(mv.doc)) continue;
      if (boxId && mv.toBox !== boxId) continue;
      mapped.unshift({ ...mv.doc, notebookName: this.getNotebookName(mv.toBox) });
      seenIds.add(mv.doc.id);
    }
    for (const { doc } of this._pendingCreatedDocs.values()) {
      if (seenIds.has(doc.id) || this.isDocTombstoned(doc)) continue;
      if (boxId && doc.box !== boxId) continue;
      mapped.unshift({ ...doc, notebookName: this.getNotebookName(doc.box) });
    }
    return mapped.slice(0, Number(limit) || 16);
  }

  async queryNotebookDocs(boxId, keyword = "", limit = 100) {
    const q = (keyword || "").trim();
    if (!this.isSiYuan) {
      const lower = q.toLowerCase();
      return this.mock.docs
        .filter((d) => !this.isDocTombstoned(d) && (!boxId || d.box === boxId) && (!lower || d.content.toLowerCase().includes(lower)))
        .slice(0, limit)
        .map((d) => ({ ...d, notebookName: this.getNotebookName(d.box) }));
    }
    const whereBox = boxId ? `AND box = '${escapeSql(boxId)}'` : "";
    const whereQ = q ? `AND (content LIKE '%${escapeSql(q)}%' OR hpath LIKE '%${escapeSql(q)}%')` : "";
    const tombSql = this.buildTombstoneSqlFilter();
    const sql = `SELECT id, box, content, hpath, path, updated, ial FROM blocks WHERE type = 'd' ${whereBox} ${whereQ} ${tombSql} ORDER BY updated DESC LIMIT ${Number(limit) || 100}`;
    const res = await this.post("/api/query/sql", { stmt: sql });
    const rows = (Array.isArray(res?.data) ? res.data : []).filter((r) => !this.isDocTombstoned(r));
    this._pruneTombstones();
    const mapped = rows
      .map((r) => this._reconcileMovedRow({
        id: r.id,
        box: r.box,
        content: r.content || r.hpath?.split("/").pop() || "未命名文档",
        hpath: r.hpath || "",
        path: r.path || "",
        updated: r.updated || "",
        ial: r.ial || "",
        notebookName: this.getNotebookName(r.box),
      }))
      .filter((r) => !boxId || r.box === boxId);
    // Merge freshly created or freshly moved docs not yet flushed into SiYuan SQLite index (zero-flicker!)
    const seenIds = new Set(mapped.map((m) => m.id));
    for (const id of seenIds) this._pendingCreatedDocs.delete(id);
    const lowerQ = q.toLowerCase();
    for (const mv of this._pendingMovedDocs.values()) {
      if (seenIds.has(mv.doc.id) || this.isDocTombstoned(mv.doc)) continue;
      if (boxId && mv.toBox !== boxId) continue;
      if (lowerQ && !`${mv.doc.content} ${mv.doc.hpath}`.toLowerCase().includes(lowerQ)) continue;
      mapped.unshift({ ...mv.doc, notebookName: this.getNotebookName(mv.toBox) });
      seenIds.add(mv.doc.id);
    }
    for (const { doc } of this._pendingCreatedDocs.values()) {
      if (seenIds.has(doc.id) || this.isDocTombstoned(doc)) continue;
      if (boxId && doc.box !== boxId) continue;
      if (lowerQ && !`${doc.content} ${doc.hpath}`.toLowerCase().includes(lowerQ)) continue;
      mapped.unshift({ ...doc, notebookName: this.getNotebookName(doc.box) });
    }
    return mapped;
  }

  /* Fast aggregated overview for ALL open notebooks: doc count, lastUpdated, and top N recent docs per notebook */
  async queryNotebooksOverview(recentPerBox = 3) {
    const notebooks = await this.lsNotebooks();
    if (!notebooks.length) return [];

    if (!this.isSiYuan) {
      return notebooks.map((nb) => {
        const docs = this.mock.docs
          .filter((d) => d.box === nb.id)
          .sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")));
        return {
          ...nb,
          docCount: docs.length,
          lastUpdated: docs[0]?.updated || "",
          recentDocs: docs.slice(0, recentPerBox).map((d) => ({
            id: d.id,
            box: d.box,
            content: d.content,
            hpath: d.hpath || "",
            updated: d.updated || "",
          })),
        };
      });
    }

    const tombSql = this.buildTombstoneSqlFilter();
    const [statsRes, recentRes] = await Promise.all([
      this.post("/api/query/sql", {
        stmt: `SELECT box, COUNT(*) AS cnt, MAX(updated) AS last_upd FROM blocks WHERE type = 'd' ${tombSql} GROUP BY box`,
      }),
      this.post("/api/query/sql", {
        stmt: `SELECT id, box, content, hpath, updated FROM blocks WHERE type = 'd' ${tombSql} ORDER BY updated DESC LIMIT 180`,
      }),
    ]);

    const statMap = new Map();
    for (const row of Array.isArray(statsRes?.data) ? statsRes.data : []) {
      statMap.set(row.box, {
        docCount: Number(row.cnt) || 0,
        lastUpdated: row.last_upd || "",
      });
    }

    const recentMap = new Map();
    const seenRecentIds = new Set();
    const rawRecentRows = (Array.isArray(recentRes?.data) ? recentRes.data : []).filter((row) => !this.isDocTombstoned(row));
    this._pruneTombstones();

    // Detect stale cross-notebook moves still lingering in SQLite stats before re-indexing finishes
    const sqlRowBoxById = new Map(rawRecentRows.map((r) => [r.id, r.box]));
    for (const mv of this._pendingMovedDocs.values()) {
      if (!mv.fromBox || !mv.toBox || mv.fromBox === mv.toBox) continue;
      const sqlBox = sqlRowBoxById.get(mv.doc.id);
      if (sqlBox === mv.toBox) {
        // SQLite already reflects destination notebook — retire cleanly
        this._pendingMovedDocs.delete(mv.doc.id);
        continue;
      }
      // Adjust counts immediately while SQLite still holds the old notebook
      const fromSt = statMap.get(mv.fromBox);
      if (fromSt) fromSt.docCount = Math.max(0, fromSt.docCount - 1);
      const toSt = statMap.get(mv.toBox) || { docCount: 0, lastUpdated: "" };
      toSt.docCount += 1;
      if (String(mv.doc.updated || "") > String(toSt.lastUpdated || "")) toSt.lastUpdated = mv.doc.updated || "";
      statMap.set(mv.toBox, toSt);
    }

    for (const rawRow of rawRecentRows) {
      const r = this._reconcileMovedRow(rawRow);
      seenRecentIds.add(r.id);
      const list = recentMap.get(r.box) || [];
      if (list.length < recentPerBox) {
        list.push({
          id: r.id,
          box: r.box,
          content: r.content || r.hpath?.split("/").pop() || "未命名文档",
          hpath: r.hpath || "",
          updated: r.updated || "",
        });
        recentMap.set(r.box, list);
      }
    }

    // Ensure freshly moved docs not in recentRes still appear in destination notebook's preview list
    for (const mv of this._pendingMovedDocs.values()) {
      if (!mv.toBox || seenRecentIds.has(mv.doc.id) || this.isDocTombstoned(mv.doc)) continue;
      const list = recentMap.get(mv.toBox) || [];
      list.unshift({
        id: mv.doc.id,
        box: mv.toBox,
        content: mv.doc.content || mv.doc.hpath?.split("/").pop() || "未命名文档",
        hpath: mv.toHpath || "",
        updated: mv.doc.updated || "",
      });
      recentMap.set(mv.toBox, list.slice(0, recentPerBox));
      seenRecentIds.add(mv.doc.id);
    }

    // Merge freshly created docs (e.g. brand-new Daily Notes / sub-books) before SiYuan's async SQLite index catches up
    for (const { doc } of this._pendingCreatedDocs.values()) {
      if (!doc?.box || seenRecentIds.has(doc.id) || this.isDocTombstoned(doc)) continue;
      const st = statMap.get(doc.box) || { docCount: 0, lastUpdated: "" };
      st.docCount += 1;
      if (String(doc.updated || "") > String(st.lastUpdated || "")) st.lastUpdated = doc.updated || "";
      statMap.set(doc.box, st);
      const list = recentMap.get(doc.box) || [];
      list.unshift({
        id: doc.id,
        box: doc.box,
        content: doc.content || doc.hpath?.split("/").pop() || "未命名文档",
        hpath: doc.hpath || "",
        updated: doc.updated || "",
      });
      recentMap.set(doc.box, list.slice(0, recentPerBox));
    }

    return notebooks.map((nb) => {
      const st = statMap.get(nb.id) || { docCount: 0, lastUpdated: "" };
      return {
        ...nb,
        docCount: st.docCount,
        lastUpdated: st.lastUpdated,
        recentDocs: recentMap.get(nb.id) || [],
      };
    });
  }

  /* Native Literature Docs: reads real SiYuan docs + custom-lit-* block attributes */
  async queryLiteratureDocs(boxId) {
    const rows = await this.queryNotebookDocs(boxId, "", 160);
    return rows.map((r) => {
      const attrs = parseIAL(r.ial);
      return {
        id: r.id,
        box: r.box,
        notebookName: r.notebookName,
        title: r.content,
        hpath: r.hpath,
        updated: r.updated,
        status: attrs["custom-lit-status"] || "to_read",
        journal: attrs["custom-lit-journal"] || "",
        year: attrs["custom-lit-year"] || "",
        authors: attrs["custom-lit-authors"] || "",
        method: attrs["custom-lit-method"] || "",
        rating: Number(attrs["custom-lit-rating"] || 0),
        tags: (attrs["custom-lit-tags"] || "")
          .split(/[,，、]/)
          .map((t) => t.trim())
          .filter(Boolean),
        takeaway: attrs["custom-lit-takeaway"] || "",
      };
    });
  }

  async createLiteratureDoc(boxId, data) {
    const title = (data.title || "").trim() || "未命名文献阅读笔记";
    const statusMap = { to_read: "待读", reading: "精读中", done: "已读完", cited: "已引用" };
    const md = [
      `## 基本信息`,
      `- **作者**：${data.authors || "待补充"}`,
      `- **期刊 / 会议**：${data.journal || "待补充"}`,
      `- **年份**：${data.year || new Date().getFullYear()}`,
      `- **研究方法**：${data.method || "待补充"}`,
      `- **阅读状态**：${statusMap[data.status] || "待读"}`,
      `- **关键词**：${data.tags || ""}`,
      ``,
      `## 一句话核心结论`,
      `${data.takeaway || "> 用一句话概括这篇文章解决的核心问题、识别策略与主要发现。"}`,
      ``,
      `## 研究问题与边际贡献`,
      `- `,
      ``,
      `## 数据、变量与识别策略`,
      `- `,
      ``,
      `## 启发与可借鉴之处`,
      `- `,
    ].join("\n");

    const docId = await this.createDoc(boxId, title, md, { openAfter: false });
    if (!docId) return null;

    await this.setBlockAttrs(docId, {
      "custom-lit-status": data.status || "to_read",
      "custom-lit-journal": data.journal || "",
      "custom-lit-year": data.year || "",
      "custom-lit-authors": data.authors || "",
      "custom-lit-method": data.method || "",
      "custom-lit-rating": String(data.rating || 0),
      "custom-lit-tags": data.tags || "",
      "custom-lit-takeaway": data.takeaway || "",
    });
    return docId;
  }

  async searchDocs(keyword, limit = 16) {
    const q = (keyword || "").trim();
    if (!q) return this.queryRecentDocs(limit);
    if (!this.isSiYuan) {
      const lower = q.toLowerCase();
      return this.mock.docs
        .filter((d) => d.content.toLowerCase().includes(lower) || d.hpath.toLowerCase().includes(lower))
        .slice(0, limit)
        .map((d) => ({ ...d, notebookName: this.getNotebookName(d.box) }));
    }
    const safe = escapeSql(q);
    const tombSql = this.buildTombstoneSqlFilter();
    const sql = `SELECT id, box, content, hpath, updated, type, root_id FROM blocks WHERE ((type = 'd' AND (content LIKE '%${safe}%' OR hpath LIKE '%${safe}%')) OR (type IN ('p', 'h') AND content LIKE '%${safe}%')) ${tombSql} ORDER BY CASE WHEN type = 'd' THEN 0 ELSE 1 END, updated DESC LIMIT ${Number(limit) || 16}`;
    const res = await this.post("/api/query/sql", { stmt: sql });
    const rows = (Array.isArray(res?.data) ? res.data : []).filter((r) => !this.isDocTombstoned(r));
    const seen = new Set();
    const out = [];
    for (const r of rows) {
      const targetId = r.type === "d" ? r.id : r.root_id || r.id;
      if (seen.has(targetId) && r.type !== "d") continue;
      seen.add(targetId);
      const title = r.type === "d" ? r.content : (r.hpath || "").split("/").filter(Boolean).pop() || r.content;
      out.push({
        id: r.id,
        docId: targetId,
        box: r.box,
        content: title || "未命名文档",
        excerpt: r.type === "d" ? "" : (r.content || "").slice(0, 88),
        hpath: r.hpath || "",
        updated: r.updated || "",
        notebookName: this.getNotebookName(r.box),
      });
    }
    return out;
  }

  async getSiYuanBookmarks() {
    if (!this.isSiYuan) return [];
    const res = await this.post("/api/query/sql", {
      stmt: `SELECT id, root_id, box, type, content, hpath, ial FROM blocks WHERE ial LIKE '%bookmark=%' ORDER BY updated DESC LIMIT 40`,
    });
    const rows = Array.isArray(res?.data) ? res.data : [];
    return rows.map((r) => {
      const m = String(r.ial || "").match(/bookmark="([^"]+)"/);
      return {
        id: r.id,
        docId: r.root_id || r.id,
        box: r.box,
        title: r.content || (r.hpath || "").split("/").filter(Boolean).pop() || "书签块",
        hpath: r.hpath || "",
        bookmarkLabel: m ? m[1] : "书签",
        notebookName: this.getNotebookName(r.box),
        native: true,
      };
    });
  }

  async getDailyNoteDatesForMonth(year, monthIndex, dailyBoxId = "") {
    const ym = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
    const ymSlash = `${year}/${String(monthIndex + 1).padStart(2, "0")}`;
    if (!this.isSiYuan) {
      const map = new Map();
      for (const [iso, val] of Object.entries(this.mock.dailyNotes)) {
        if (iso.startsWith(ym)) map.set(iso, val.id);
      }
      return map;
    }
    const whereBox = dailyBoxId ? `AND box = '${escapeSql(dailyBoxId)}'` : "";
    const tombSql = this.buildTombstoneSqlFilter();
    const sql = `SELECT id, box, content, hpath FROM blocks WHERE type = 'd' ${whereBox} ${tombSql} AND (content LIKE '${escapeSql(ym)}-%' OR hpath LIKE '%${escapeSql(ymSlash)}/%') LIMIT 60`;
    const res = await this.post("/api/query/sql", { stmt: sql });
    const map = new Map();
    for (const r of (res?.data || []).filter((row) => !this.isDocTombstoned(row))) {
      const m = `${r.content || ""} ${r.hpath || ""}`.match(/(\d{4}-\d{2}-\d{2})/);
      if (m) map.set(m[1], r.id);
    }
    // Also merge freshly created Daily Notes not yet committed to SiYuan's async SQLite index
    this._pruneTombstones();
    for (const { doc } of this._pendingCreatedDocs.values()) {
      if (this.isDocTombstoned(doc)) continue;
      if (dailyBoxId && doc.box !== dailyBoxId) continue;
      const hay = `${doc.content || ""} ${doc.hpath || ""}`;
      const m = hay.match(/(\d{4}-\d{2}-\d{2})/);
      if (m && m[1].startsWith(ym) && !map.has(m[1])) {
        map.set(m[1], doc.id);
      }
    }
    return map;
  }

  async exportDocMarkdown(docId) {
    if (!docId) return "";
    if (!this.isSiYuan) {
      const doc = this.mock.docs.find((d) => d.id === docId);
      if (!doc) return "";
      const attrs = parseIAL(doc.ial);
      return `# ${doc.content}\n\n作者：${attrs["custom-lit-authors"] || "张明, 李华"}\n期刊：${attrs["custom-lit-journal"] || "经济研究"} ${attrs["custom-lit-year"] || "2025"}\n研究方法：${attrs["custom-lit-method"] || "双重差分 DID"}\n核心结论：${attrs["custom-lit-takeaway"] || "本文基于微观面板数据检验了核心机制与异质性效应。"}`;
    }
    const res = await this.post("/api/export/exportMdContent", { id: docId });
    if (res?.code === 0 && res?.data?.content) {
      return String(res.data.content);
    }
    const kRes = await this.post("/api/block/getBlockKramdown", { id: docId });
    return String(kRes?.data?.kramdown || "");
  }

  async openDoc(blockId) {
    if (!blockId) return;
    if (this.isSiYuan && this.siyuanApi?.openTab) {
      this.siyuanApi.openTab({
        app: this.plugin.app,
        doc: { id: blockId },
      });
      return;
    }
    const found = this.mock?.docs.find((d) => d.id === blockId);
    this.notify(`预览模式：打开思源文档「${found ? found.content : blockId}」`);
  }

  async createDoc(notebookId, title, markdown = "", { openAfter = true, subDir = "" } = {}) {
    const cleanTitle = (title || "").trim() || `未命名笔记 ${todayISO()}`;
    const safeName = cleanTitle.replace(/[\\/]+/g, "-");
    const prefix = subDir ? `/${subDir.replace(/^\/+|\/+$/g, "")}` : "";
    const safePath = `${prefix}/${safeName}`;

    if (!this.isSiYuan) {
      const box = notebookId || this.mock.notebooks[0].id;
      const newDoc = {
        id: `mock-doc-${Date.now()}`,
        box,
        content: cleanTitle,
        hpath: safePath,
        updated: `${todayISO().replace(/-/g, "")}120000`,
        ial: "",
      };
      this.mock.docs.unshift(newDoc);
      this.notify(`已新建思源文档「${cleanTitle}」`);
      return newDoc.id;
    }
    let box = notebookId;
    if (!box) {
      const nbs = await this.lsNotebooks();
      box = nbs[0]?.id;
    }
    if (!box) {
      this.notify("请先在思源中打开至少一个笔记本", true);
      return null;
    }
    const res = await this.post("/api/filetree/createDocWithMd", {
      notebook: box,
      path: safePath,
      markdown: markdown || "",
    });
    if (res?.code === 0 && res?.data) {
      const stamp = formatLocalSiYuanTimestamp();
      this.rememberCreatedDoc({
        id: res.data,
        box,
        content: cleanTitle,
        hpath: safePath,
        path: "",
        updated: stamp,
        ial: "",
      });
      if (openAfter) await this.openDoc(res.data);
      return res.data;
    }
    this.notify(`新建文档失败：${res?.msg || "未知错误"}`, true);
    return null;
  }

  /* Create a real nested sub-notebook / folder document inside an existing notebook (or subfolder path) */
  async createFolderDoc(notebookId, folderName, { subDir = "", subtitle = "", firstDocTitle = "" } = {}) {
    const cleanName = String(folderName || "").trim();
    if (!notebookId || !cleanName) return null;
    const safeName = cleanName.replace(/[\\/]+/g, "-");
    const prefix = subDir ? `/${String(subDir).replace(/^\/+|\/+$/g, "")}` : "";
    const folderHpath = `${prefix}/${safeName}`;
    const introMd = subtitle ? `> ${subtitle.trim()}\n` : "";

    const folderId = await this.createDoc(notebookId, cleanName, introMd, { openAfter: false, subDir });
    if (!folderId) return null;

    await this.setBlockAttrs(folderId, { "custom-ch-folder": "1" });
    const stamp = formatLocalSiYuanTimestamp();
    const folderDoc = {
      id: folderId,
      box: notebookId,
      content: cleanName,
      hpath: folderHpath,
      path: "",
      updated: stamp,
      ial: '{: custom-ch-folder="1"}',
      notebookName: this.getNotebookName(notebookId),
    };
    this.rememberCreatedDoc(folderDoc);

    let firstDoc = null;
    if (String(firstDocTitle || "").trim()) {
      const fTitle = String(firstDocTitle).trim();
      const firstId = await this.createDoc(notebookId, fTitle, "", { openAfter: false, subDir: folderHpath });
      if (firstId) {
        firstDoc = {
          id: firstId,
          box: notebookId,
          content: fTitle,
          hpath: `${folderHpath}/${fTitle.replace(/[\\/]+/g, "-")}`,
          path: "",
          updated: stamp,
          ial: "",
          notebookName: this.getNotebookName(notebookId),
        };
        this.rememberCreatedDoc(firstDoc);
      }
    }
    return { folderDoc, firstDoc };
  }

  async removeDoc(doc) {
    const id = typeof doc === "string" ? doc : doc?.id;
    const title = (typeof doc === "object" ? doc?.content : "") || "该文档";
    if (!id) return false;

    if (!this.isSiYuan) {
      const target = this.mock.docs.find((d) => d.id === id);
      const prefix = target?.hpath ? `${target.hpath}/` : "";
      this.mock.docs = this.mock.docs.filter((d) => d.id !== id && !(prefix && d.box === target.box && String(d.hpath || "").startsWith(prefix)));
      this.notify(`已删除文档「${title}」（预览模式）`);
      return true;
    }

    let res = await this.post("/api/filetree/removeDocByID", { id });
    if (res?.code !== 0 && typeof doc === "object" && doc?.box && doc?.path) {
      res = await this.post("/api/filetree/removeDoc", { notebook: doc.box, path: doc.path });
    }
    if (res?.code === 0) {
      this.markDocDeleted(doc);
      this.notify(`已删除文档「${title}」（可在思源数据历史中恢复）`);
      return true;
    }
    this.notify(`删除文档失败：${res?.msg || "未知错误"}`, true);
    return false;
  }

  async createNotebook(name, { reuseExisting = true } = {}) {
    const cleanName = String(name || "").trim();
    if (!cleanName) return null;

    const existingList = await this.lsNotebooks();
    if (reuseExisting) {
      const hit = existingList.find((n) => String(n.name || "").trim().toLowerCase() === cleanName.toLowerCase());
      if (hit) return { ...hit, created: false };
    }

    if (!this.isSiYuan) {
      const nb = { id: `mock-nb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: cleanName, icon: "📓", closed: false };
      this.mock.notebooks.push(nb);
      this._notebooksCache = null;
      return { ...nb, created: true };
    }

    const res = await this.post("/api/notebook/createNotebook", { name: cleanName });
    const created = res?.data?.notebook;
    if (res?.code === 0 && created?.id) {
      this._notebooksCache = null;
      return { id: created.id, name: created.name || cleanName, icon: created.icon || "", closed: false, created: true };
    }
    this.notify(`创建笔记本「${cleanName}」失败：${res?.msg || "未知错误"}`, true);
    return null;
  }

  async renameNotebook(notebookId, newName) {
    const cleanName = String(newName || "").trim();
    if (!notebookId || !cleanName) return false;
    if (!this.isSiYuan) {
      const nb = this.mock.notebooks.find((n) => n.id === notebookId);
      if (nb) nb.name = cleanName;
      this._notebooksCache = null;
      return true;
    }
    const res = await this.post("/api/notebook/renameNotebook", { notebook: notebookId, name: cleanName });
    if (res?.code === 0) {
      this._notebooksCache = null;
      return true;
    }
    this.notify(`重命名笔记本失败：${res?.msg || "未知错误"}`, true);
    return false;
  }

  async removeNotebook(notebookId) {
    if (!notebookId) return false;
    if (!this.isSiYuan) {
      this.mock.notebooks = this.mock.notebooks.filter((n) => n.id !== notebookId);
      this.mock.docs = this.mock.docs.filter((d) => d.box !== notebookId);
      this._notebooksCache = null;
      return true;
    }
    const res = await this.post("/api/notebook/removeNotebook", { notebook: notebookId });
    if (res?.code === 0) {
      this.markNotebookDeleted(notebookId);
      this._notebooksCache = null;
      return true;
    }
    this.notify(`删除笔记本失败：${res?.msg || "未知错误"}`, true);
    return false;
  }

  async moveDocsToTarget(docs = [], { toNotebookId = "", toParentDocId = "", toParentHpath = "", toPath = "/" } = {}) {
    const validDocs = (docs || []).filter((d) => d && d.id && d.id !== toParentDocId);
    if (!validDocs.length || (!toNotebookId && !toParentDocId)) {
      return { ok: false, moved: 0, message: "缺少目标本子或待移动文档" };
    }

    if (!this.isSiYuan) {
      const targetParent = toParentDocId ? this.mock.docs.find((d) => d.id === toParentDocId) : null;
      const targetBox = toNotebookId || targetParent?.box || validDocs[0].box;
      const baseHpath = (toParentHpath || targetParent?.hpath || "").replace(/\/+$/, "");
      for (const moved of validDocs) {
        const oldBox = moved.box;
        const oldHpath = String(moved.hpath || "").replace(/\/+$/, "");
        const leaf = getLeafHpathName(moved);
        const newHpath = `${baseHpath}/${leaf}`;
        for (const d of this.mock.docs) {
          if (d.id === moved.id) {
            d.box = targetBox;
            d.hpath = newHpath;
          } else if (oldHpath && d.box === oldBox && String(d.hpath || "").startsWith(`${oldHpath}/`)) {
            const suffix = String(d.hpath).slice(oldHpath.length);
            d.box = targetBox;
            d.hpath = `${newHpath}${suffix}`;
          }
        }
      }
      return { ok: true, moved: validDocs.length, message: `已移动 ${validDocs.length} 篇文档` };
    }

    const fromIDs = validDocs.map((d) => d.id);
    const toID = toParentDocId || toNotebookId;

    // SiYuan v3 native API: moveDocsByID accepts notebook ID or parent doc ID directly!
    let res = await this.post("/api/filetree/moveDocsByID", { fromIDs, toID });
    if (res?.code !== 0 && toNotebookId) {
      const fromPaths = validDocs.map((d) => d.path || `/${d.id}.sy`);
      let resolvedToPath = toPath || "/";
      if (toParentDocId && resolvedToPath === "/") {
        const q = await this.post("/api/query/sql", { stmt: `SELECT path FROM blocks WHERE id = '${escapeSql(toParentDocId)}' AND type = 'd' LIMIT 1` });
        if (q?.data?.[0]?.path) resolvedToPath = q.data[0].path;
      }
      res = await this.post("/api/filetree/moveDocs", {
        fromPaths,
        toNotebook: toNotebookId,
        toPath: resolvedToPath,
      });
    }

    if (res?.code === 0) {
      let resolvedParentHpath = String(toParentHpath || "").replace(/\/+$/, "");
      if (!resolvedParentHpath && toParentDocId) {
        const q = await this.post("/api/query/sql", { stmt: `SELECT hpath FROM blocks WHERE id = '${escapeSql(toParentDocId)}' AND type = 'd' LIMIT 1` });
        if (q?.data?.[0]?.hpath) resolvedParentHpath = String(q.data[0].hpath).replace(/\/+$/, "");
      }
      this.recordMovedDocs(validDocs, {
        toNotebookId: toNotebookId || validDocs[0]?.box || "",
        toParentHpath: resolvedParentHpath,
      });
      return { ok: true, moved: validDocs.length, message: `已移动 ${validDocs.length} 篇文档 ✓` };
    }
    return { ok: false, moved: 0, message: `移动文档失败：${res?.msg || "未知错误"}` };
  }

  async organizeDocGroups(sourceNotebookId, groups = [], { mode = "notebook", currentHpath = "" } = {}) {
    const validGroups = (groups || [])
      .map((g) => ({
        name: String(g.name || "").trim().replace(/[\\/]/g, "-"),
        docs: (g.docs || []).filter((d) => d && d.id),
      }))
      .filter((g) => g.name && g.docs.length > 0);

    if (!validGroups.length) {
      return { ok: false, createdTargets: 0, movedDocs: 0, message: "没有可归类的有效分组" };
    }

    let createdTargets = 0;
    let movedDocs = 0;
    const errors = [];

    for (const grp of validGroups) {
      if (mode === "folder") {
        const cleanParent = String(currentHpath || "").replace(/\/+$/, "");
        const folderMd = [
          `# ${grp.name}`,
          ``,
          `> 本目录由工作台一键归类整理，包含 **${grp.docs.length}** 篇笔记：`,
          ...grp.docs.map((d) => `- ((${d.id} "${String(d.content || "未命名").replace(/"/g, "'")}"))`),
        ].join("\n");
        const parentId = await this.createDoc(sourceNotebookId, grp.name, folderMd, {
          openAfter: false,
          subDir: cleanParent,
        });
        if (!parentId) {
          errors.push(`创建目录「${grp.name}」失败`);
          continue;
        }
        createdTargets++;
        const mv = await this.moveDocsToTarget(grp.docs, { toNotebookId: sourceNotebookId, toParentDocId: parentId });
        if (mv.ok) movedDocs += mv.moved;
        else errors.push(`${grp.name}：${mv.message}`);
      } else {
        // Default: "notebook" — create or reuse a standalone SiYuan notebook for each group!
        const nb = await this.createNotebook(grp.name, { reuseExisting: true });
        if (!nb?.id) {
          errors.push(`创建本子「${grp.name}」失败`);
          continue;
        }
        createdTargets++;
        const mv = await this.moveDocsToTarget(grp.docs, { toNotebookId: nb.id });
        if (mv.ok) movedDocs += mv.moved;
        else errors.push(`${grp.name}：${mv.message}`);
      }
    }

    this._notebooksCache = null;
    if (errors.length && movedDocs === 0) {
      return { ok: false, createdTargets, movedDocs, message: errors.join("；") };
    }
    const unit = mode === "folder" ? "个合集文件夹" : "个笔记本";
    return {
      ok: true,
      createdTargets,
      movedDocs,
      message: `已整理 ${createdTargets} ${unit}、归类移动 ${movedDocs} 篇笔记${errors.length ? `（部分提示：${errors[0]}）` : " ✓"}`,
    };
  }

  async openOrCreateDailyNote(notebookId, dateISO = todayISO(), { onBoundNotebook } = {}) {
    const [y, m] = dateISO.split("-");
    const targetNb = await this.ensureDailyNoteNotebook(notebookId);
    if (!targetNb?.id) return null;
    if (onBoundNotebook && targetNb.id !== notebookId) {
      onBoundNotebook(targetNb.id);
    }

    if (!this.isSiYuan) {
      if (!this.mock.dailyNotes[dateISO]) {
        const docId = `mock-daily-${dateISO}`;
        this.mock.dailyNotes[dateISO] = { id: docId, title: dateISO, box: targetNb.id };
        this.mock.docs.unshift({
          id: docId,
          box: targetNb.id,
          content: dateISO,
          hpath: `/${y}/${m}/${dateISO}`,
          updated: `${dateISO.replace(/-/g, "")}090000`,
          ial: "",
        });
      }
      this.notify(`预览模式：打开「${targetNb.name}」日记 ${dateISO}`);
      return this.mock.dailyNotes[dateISO].id;
    }

    // 1. Check freshly created Daily Note overlay first (prevents duplicates during SQLite flush lag!)
    this._pruneTombstones();
    for (const { doc } of this._pendingCreatedDocs.values()) {
      if (
        !this.isDocTombstoned(doc) &&
        doc.box === targetNb.id &&
        (doc.content === dateISO || String(doc.hpath || "").endsWith(`/${dateISO}`))
      ) {
        await this.openDoc(doc.id);
        return doc.id;
      }
    }

    // 2. Look strictly inside the dedicated Daily Note notebook
    const tombSql = this.buildTombstoneSqlFilter();
    const findSql = `SELECT id FROM blocks WHERE type = 'd' AND box = '${escapeSql(targetNb.id)}' ${tombSql} AND (content = '${escapeSql(dateISO)}' OR hpath LIKE '%/${escapeSql(dateISO)}') LIMIT 1`;
    const found = await this.post("/api/query/sql", { stmt: findSql });
    if (found?.data?.[0]?.id && !this.isDocTombstoned(found.data[0])) {
      await this.openDoc(found.data[0].id);
      return found.data[0].id;
    }

    // 3. Clean /YYYY/MM/YYYY-MM-DD path directly inside the dedicated Daily Note notebook
    const path = `/${y}/${m}/${dateISO}`;
    const starterMd = `## 今日三件事\n\n- [ ] \n\n## 随手记录\n\n`;
    const res = await this.post("/api/filetree/createDocWithMd", {
      notebook: targetNb.id,
      path,
      markdown: starterMd,
    });
    if (res?.code === 0 && res?.data) {
      const stamp = formatLocalSiYuanTimestamp();
      this.rememberCreatedDoc({
        id: res.data,
        box: targetNb.id,
        content: dateISO,
        hpath: path,
        path: "",
        updated: stamp,
        ial: "",
      });
      await this.openDoc(res.data);
      return res.data;
    }
    this.notify(`创建日记失败：${res?.msg || "未知错误"}`, true);
    return null;
  }

  async queryTodayModifiedDocs(dateISO = todayISO(), limit = 12, excludeBoxId = "") {
    const compactDay = String(dateISO || todayISO()).replace(/-/g, "");
    if (!this.isSiYuan) {
      return this.mock.docs
        .filter((d) => d.box !== excludeBoxId)
        .slice(0, Math.min(limit, 5))
        .map((d) => ({ ...d, notebookName: this.getNotebookName(d.box) }));
    }
    const whereExcl = excludeBoxId ? `AND box != '${escapeSql(excludeBoxId)}'` : "";
    const sql = `SELECT id, box, content, hpath, updated FROM blocks WHERE type = 'd' ${whereExcl} AND updated LIKE '${escapeSql(compactDay)}%' ORDER BY updated DESC LIMIT ${Number(limit) || 12}`;
    const res = await this.post("/api/query/sql", { stmt: sql });
    const rows = Array.isArray(res?.data) ? res.data : [];
    return rows.map((r) => ({
      id: r.id,
      box: r.box,
      content: r.content || "未命名文档",
      hpath: r.hpath || "",
      updated: r.updated || "",
      notebookName: this.getNotebookName(r.box),
    }));
  }

  async appendToDailyNote(notebookId, dateISO = todayISO(), markdown = "", { onBoundNotebook, openAfter = true } = {}) {
    const [y, m] = dateISO.split("-");
    const targetNb = await this.ensureDailyNoteNotebook(notebookId);
    if (!targetNb?.id) return null;
    if (onBoundNotebook && targetNb.id !== notebookId) {
      onBoundNotebook(targetNb.id);
    }

    if (!this.isSiYuan) {
      if (!this.mock.dailyNotes[dateISO]) {
        const docId = `mock-daily-${dateISO}`;
        this.mock.dailyNotes[dateISO] = { id: docId, title: dateISO, box: targetNb.id, appended: [] };
        this.mock.docs.unshift({
          id: docId,
          box: targetNb.id,
          content: dateISO,
          hpath: `/${y}/${m}/${dateISO}`,
          updated: `${dateISO.replace(/-/g, "")}180000`,
          ial: "",
        });
      }
      this.mock.dailyNotes[dateISO].appended = this.mock.dailyNotes[dateISO].appended || [];
      this.mock.dailyNotes[dateISO].appended.push(markdown);
      this.notify(`已将今日工作台复盘追加写入「${targetNb.name} / ${dateISO}」✓`);
      return this.mock.dailyNotes[dateISO].id;
    }

    this._pruneTombstones();
    let docId = "";
    for (const { doc } of this._pendingCreatedDocs.values()) {
      if (
        !this.isDocTombstoned(doc) &&
        doc.box === targetNb.id &&
        (doc.content === dateISO || String(doc.hpath || "").endsWith(`/${dateISO}`))
      ) {
        docId = doc.id;
        break;
      }
    }
    if (!docId) {
      const tombSql = this.buildTombstoneSqlFilter();
      const findSql = `SELECT id FROM blocks WHERE type = 'd' AND box = '${escapeSql(targetNb.id)}' ${tombSql} AND (content = '${escapeSql(dateISO)}' OR hpath LIKE '%/${escapeSql(dateISO)}') LIMIT 1`;
      const found = await this.post("/api/query/sql", { stmt: findSql });
      docId = found?.data?.[0]?.id || "";
    }

    if (docId) {
      const appRes = await this.post("/api/block/appendBlock", {
        dataType: "markdown",
        data: `\n---\n\n${markdown}`,
        parentID: docId,
      });
      if (appRes?.code !== 0) {
        this.notify(`追加写入今日日记失败：${appRes?.msg || "未知错误"}`, true);
        return null;
      }
    } else {
      const path = `/${y}/${m}/${dateISO}`;
      const res = await this.post("/api/filetree/createDocWithMd", {
        notebook: targetNb.id,
        path,
        markdown,
      });
      if (res?.code === 0 && res?.data) {
        docId = res.data;
        const stamp = formatLocalSiYuanTimestamp();
        this.rememberCreatedDoc({
          id: docId,
          box: targetNb.id,
          content: dateISO,
          hpath: path,
          path: "",
          updated: stamp,
          ial: "",
        });
      } else {
        this.notify(`创建今日日记失败：${res?.msg || "未知错误"}`, true);
        return null;
      }
    }

    this.notify(`已把今日复盘写入「${targetNb.name} / ${dateISO}」✓`);
    if (openAfter) await this.openDoc(docId);
    return docId;
  }

  async scanSiYuanTodos(limit = 100) {
    if (!this.isSiYuan) {
      return this.mock.todos.map((t) => ({
        ...t,
        notebookName: this.getNotebookName(t.box),
      }));
    }
    const sql = `SELECT id, root_id, box, hpath, content, markdown, updated FROM blocks WHERE type = 'i' AND subtype = 't' ORDER BY updated DESC LIMIT ${Number(limit) || 100}`;
    const res = await this.post("/api/query/sql", { stmt: sql });
    const rows = Array.isArray(res?.data) ? res.data : [];
    const results = [];
    for (const r of rows) {
      const firstLine = String(r.markdown || "").split("\n")[0].trim();
      const match = firstLine.match(/^[-*]\s+\[([ xX])\]\s*(.*)$/);
      if (!match) continue;
      const checked = match[1].toLowerCase() === "x";
      const text = (match[2] || r.content || "").replace(/\{:[^}]*\}\s*$/, "").trim();
      if (!text) continue;
      results.push({
        id: r.id,
        root_id: r.root_id,
        box: r.box,
        hpath: r.hpath || "",
        docTitle: (r.hpath || "").split("/").filter(Boolean).pop() || "未命名文档",
        notebookName: this.getNotebookName(r.box),
        content: text,
        markdown: r.markdown,
        checked,
        updated: r.updated,
      });
    }
    return results;
  }

  async toggleSiYuanTodoBlock(todoItem, nextChecked) {
    if (!this.isSiYuan) {
      const target = this.mock.todos.find((t) => t.id === todoItem.id);
      if (target) {
        target.checked = nextChecked;
        target.markdown = target.markdown.replace(/^([-*]\s+\[)[ xX](\])/, `$1${nextChecked ? "x" : " "}$2`);
      }
      return true;
    }
    const updatedMd = String(todoItem.markdown || "").replace(
      /^([-*]\s+\[)[ xX](\])/,
      `$1${nextChecked ? "x" : " "}$2`
    );
    const res = await this.post("/api/block/updateBlock", {
      dataType: "markdown",
      data: updatedMd,
      id: todoItem.id,
    });
    return res?.code === 0;
  }

  async uploadWallpaperFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("读取图片失败"));
      reader.onload = async () => {
        const dataUrl = String(reader.result || "");
        if (!this.isSiYuan) {
          resolve(dataUrl);
          return;
        }
        try {
          const ext = (file.name?.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
          const fileName = `wallpaper-${Date.now()}.${ext}`;
          const path = `/data/assets/carrot-home/${fileName}`;
          const form = new FormData();
          form.append("path", path);
          form.append("isDir", "false");
          form.append("file", file, fileName);
          const res = await fetch("/api/file/putFile", { method: "POST", body: form });
          const json = await res.json();
          if (json?.code === 0) {
            resolve(`assets/carrot-home/${fileName}`);
            return;
          }
        } catch (err) {
          console.warn("[carrot-home] putFile fallback to dataUrl:", err);
        }
        resolve(dataUrl);
      };
      reader.readAsDataURL(file);
    });
  }

  async exportCreatorPngsToFolder(folderName, files = []) {
    const safeFolder = String(folderName || "latest").replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 32) || "latest";
    const relDir = `data/assets/carrot-home-exports/${safeFolder}`;
    if (!this.isSiYuan) {
      return { ok: false, isPreview: true, relDir, absDir: "", openedFinder: false };
    }
    let written = 0;
    for (const f of files) {
      const safeName = String(f.name || "card.png").replace(/[\\/:*?"<>|]+/g, "_");
      const form = new FormData();
      form.append("path", `/${relDir}/${safeName}`);
      form.append("isDir", "false");
      const mime = safeName.endsWith(".txt") ? "text/plain" : "image/png";
      form.append("file", new Blob([f.bytes], { type: mime }), safeName);
      const res = await fetch("/api/file/putFile", { method: "POST", body: form });
      const json = await res.json().catch(() => null);
      if (json?.code === 0) written++;
    }
    const wsDir = String(window.siyuan?.config?.system?.workspaceDir || "").replace(/\/+$/, "");
    const absDir = wsDir ? `${wsDir}/${relDir}` : "";
    let openedFinder = false;
    if (absDir && typeof window !== "undefined" && typeof window.require === "function") {
      try {
        const electron = window.require("electron");
        if (electron?.shell?.openPath) {
          const err = await electron.shell.openPath(absDir);
          openedFinder = !err;
        }
      } catch {
        // Sandboxed renderer — fall back to path toast / clipboard
      }
    }
    return { ok: written > 0, written, relDir, absDir, openedFinder };
  }
}
