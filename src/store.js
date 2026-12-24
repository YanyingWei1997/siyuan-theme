/* Centralized reactive state store for SiYuan-Native Workbench v2
   Supports: Overview, Literature (SiYuan docs), Research Grants, Receivables, Personal Accounting, Tasks */

import { todayISO, addDaysISO } from "./utils/date.js";
import {
  createDefaultGrantArchives,
  createMaterialsForCategory,
  getExpenseMaterialStats,
  getGrantArchiveStats,
} from "./grant-compliance.js";
import {
  DEFAULT_ACCOUNTING_PRESETS,
  normalizeReimburseStatus,
  suggestGrantCategoryForAccounting,
} from "./accounting-engine.js";
import {
  createDefaultProposalCategories,
  createDefaultProposals,
} from "./proposal-engine.js";

export const SCHEMA_VERSION = 4;

export const THEME_PALETTES = {
  "kami-ink": {
    key: "kami-ink",
    label: "Claude 桌面 · 浅石素白（推荐）",
    desc: "纯白卡片 #FFFFFF + Claude 浅石底 #F5F4EF + 赤陶主色，支持 12 套主题同步",
    accentColor: "#c96442",
    previewBg: "#f5f4ef",
    previewCard: "#ffffff",
    previewInk: "#141413",
    previewAccent: "#c96442",
    previewHighlight: "#7e7c74",
  },
  "ying-brand": {
    key: "ying-brand",
    label: "暖米靛蓝",
    desc: "暖米纸面 + 深靛蓝文字 #065279 + 琥珀金焦点",
    accentColor: "#065279",
    previewBg: "#f5ebd7",
    previewCard: "#fffaf0",
    previewInk: "#065279",
    previewAccent: "#065279",
    previewHighlight: "#eab308",
  },
};

export const FONT_PROFILES = [
  {
    key: "ying-crisp",
    label: "跟随主题书刊标题 + 清晰无衬线（推荐）",
    desc: "默认随 Claude 书刊衬线（Charter + 思源宋体）切换标题字体，苹方/Inter 做界面正文，清晰耐看",
  },
  {
    key: "wenkai-bold",
    label: "护眼加粗版霞鹜文楷",
    desc: "保留全站霞鹜文楷书卷感，修复加粗锁死并加深墨色与字号",
  },
  {
    key: "modern-sans",
    label: "极简现代无衬线",
    desc: "全站苹方 / 思源黑体 / Inter，接近原生桌面端效率软件质感",
  },
  {
    key: "siyuan",
    label: "跟随思源当前主题字体",
    desc: "直接继承思源编辑器的 --b3-font-family 设置",
  },
];

export const PRESET_THEMES = {
  carrot: {
    label: "Carrot Home",
    accentColor: "#729467",
    wallpaperMode: "gradient",
    cardOpacity: 0.88,
    cardBlur: 14,
  },
  kami: {
    label: "Kami 白纸",
    accentColor: "#2f5d50",
    wallpaperMode: "kami-paper",
    cardOpacity: 0.99,
    cardBlur: 0,
  },
};

export const ACCENT_SWATCHES = [
  { name: "Claude 赤陶", color: "#c96442" },
  { name: "松烟青", color: "#2f5d50" },
  { name: "深炭墨", color: "#2c2a26" },
  { name: "深靛蓝", color: "#065279" },
  { name: "Linear 暮紫", color: "#5e6ad2" },
  { name: "干玫瑰红", color: "#a34e63" },
  { name: "Apple 琥珀", color: "#c98a1a" },
  { name: "普鲁士蓝", color: "#2b4c7e" },
];

export const NOTEBOOK_PALETTES = [
  { key: "sage", label: "松烟青", spine: "#2f5d50", cover: "#f2f4f1", ink: "#1f3b33" },
  { key: "slate", label: "炭岩灰", spine: "#4a5659", cover: "#f2f3f2", ink: "#262e30" },
  { key: "amber", label: "暖陶褐", spine: "#786855", cover: "#f5f2ec", ink: "#3e352b" },
  { key: "lilac", label: "石墨灰", spine: "#575551", cover: "#f3f2ee", ink: "#292825" },
  { key: "rose", label: "浅胡桃", spine: "#827165", cover: "#f5f1ee", ink: "#40362f" },
  { key: "ink", label: "霜云灰", spine: "#7c7970", cover: "#f4f3ef", ink: "#373530" },
];

export const PROJECT_COLORS = [
  "#2f5d50",
  "#4a5659",
  "#786855",
  "#575551",
  "#827165",
  "#3e6358",
  "#68655d",
];

export const EXPENSE_CATEGORIES = [
  "餐饮美食",
  "科研与软件",
  "书籍与学习",
  "交通出行",
  "日用购物",
  "居家水电",
  "人情往来",
  "休闲娱乐",
  "其他支出",
];

export const INCOME_CATEGORIES = [
  "工资津贴",
  "课时与授课",
  "科研劳务/稿费",
  "项目咨询",
  "理财收益",
  "其他收入",
];

export const ACCOUNTS = ["微信", "支付宝", "银行卡", "公务卡", "现金"];

export const DEFAULT_GRANT_BUDGET_CATS = [
  "差旅调研费",
  "资料与数据费",
  "出版/版面费",
  "劳务与专家咨询",
  "设备与软件费",
  "会议及其他",
];

export function uid(prefix = "id") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultState() {
  const today = todayISO();
  const ym = today.slice(0, 7);

  return {
    version: SCHEMA_VERSION,
    seededSample: true,
    activeWorkspaceTab: "overview", // "overview" | "literature" | "grants" | "receivables" | "accounting" | "tasks"
    settings: {
      title: "我的工作台",
      tabTitle: "我的工作台",
      themePreset: "kami",
      colorTheme: "kami-ink",   // "kami-ink" | "ying-brand"
      fontProfile: "ying-crisp", // "ying-crisp" | "wenkai-bold" | "modern-sans" | "siyuan"
      colorMode: "auto",     // "auto" | "light" | "dark"
      accentColor: "#2f5d50",
      wallpaperMode: "kami-paper", // "kami-paper" | "custom"
      wallpaperUrl: "",
      wallpaperBlur: 0,
      cardOpacity: 0.99,
      cardBlur: 0,
      titleProtect: false,
      autoOpenOnStartup: true,
      dailyNoteNotebookId: "",
      defaultNewDocNotebookId: "",
      literatureNotebookId: "", // auto-resolves to "参考论文阅读笔记" if blank
      monthlyBudget: 5000,
      hiddenModules: {
        accounting: false,
        literature: false,
        proposals: false,
        grants: false,
        receivables: false,
        creator: false,
        notebooksShelf: false,
        focusTasks: false,
        utilityDock: false,
      },
      zotero: {
        dataDir: "", // blank = auto-detect ~/Zotero
        localApiUrl: "http://127.0.0.1:23119",
        maxFigs: 8,
      },
      ai: {
        enabled: true,
        provider: "deepseek",
        apiUrl: "https://api.deepseek.com/v1",
        apiKey: "",
        model: "deepseek-chat",
        providerConfigs: {},
      },
      showStickyNotes: true,
      stickyNotesFolded: false,
      showFocusDial: true,
      showFloatingReturnBtn: true,
      sidebarCollapsed: false,
      overviewUtilityTab: "calendar", // "calendar" | "sticky" | "bookmarks" | "recent"
      focusDialFolded: false,
      notebookShelf: {
        viewMode: "cards", // "cards" | "covers"
        customMeta: {}, // { [notebookId]: { palette, subtitle, pinned, hidden } }
      },
      focusDurationMin: 25,
      breakDurationMin: 5,
      cards: {
        clock: true,
        calendar: true,
        bookmarks: true,
        recent: true,
      },
    },

    /* 1. Personal Accounting */
    accounting: {
      viewMonth: ym,
      lastAccount: "微信",
      lastCategory: "餐饮美食",
      presets: DEFAULT_ACCOUNTING_PRESETS.map((p) => ({ ...p })),
      entries: [
        { id: "acc-1", type: "expense", amount: 42.5, category: "餐饮美食", account: "微信", date: today, note: "午餐与咖啡", reimburseStatus: "none", invoiceReady: false, reimburseGrantId: "", linkedGrantExpenseId: "", docId: "", docTitle: "", createdAt: Date.now() - 3600000 },
        { id: "acc-2", type: "expense", amount: 168, category: "科研与软件", account: "支付宝", date: addDaysISO(today, -1), note: "AI 科研工具月度订阅", reimburseStatus: "pending", invoiceReady: false, reimburseGrantId: "grant-1", linkedGrantExpenseId: "", docId: "", docTitle: "", createdAt: Date.now() - 86400000 },
        { id: "acc-3", type: "expense", amount: 96, category: "书籍与学习", account: "微信", date: addDaysISO(today, -3), note: "计量经济学专业参考书", reimburseStatus: "none", invoiceReady: false, reimburseGrantId: "", linkedGrantExpenseId: "", docId: "", docTitle: "", createdAt: Date.now() - 86400000 * 3 },
        { id: "acc-4", type: "expense", amount: 235, category: "交通出行", account: "公务卡", date: addDaysISO(today, -5), note: "学术会议高铁往返", reimburseStatus: "pending", invoiceReady: true, reimburseGrantId: "grant-1", linkedGrantExpenseId: "", docId: "", docTitle: "", createdAt: Date.now() - 86400000 * 5 },
        { id: "acc-5", type: "income", amount: 6800, category: "工资津贴", account: "银行卡", date: `${ym}-05`, note: "本月基础薪资", reimburseStatus: "none", invoiceReady: false, reimburseGrantId: "", linkedGrantExpenseId: "", docId: "", docTitle: "", createdAt: Date.now() - 86400000 * 10 },
        { id: "acc-6", type: "income", amount: 1500, category: "课时与授课", account: "银行卡", date: `${ym}-12`, note: "专题讲座课酬", reimburseStatus: "none", invoiceReady: false, reimburseGrantId: "", linkedGrantExpenseId: "", docId: "", docTitle: "", createdAt: Date.now() - 86400000 * 4 },
      ],
    },

    /* 2. Project Receivables (货款/尾款回收) */
    receivables: [
      {
        id: "rec-1",
        projectName: "区域金融数字化咨询项目",
        client: "星河金融研究院",
        totalAmount: 48000,
        signedDate: addDaysISO(today, -45),
        status: "active",
        docId: "",
        docTitle: "",
        note: "分三期验收付款，尾款随结题报告提交支付",
        installments: [
          { id: "inst-1a", label: "首付款 (40%)", amount: 19200, dueDate: addDaysISO(today, -35), paidDate: addDaysISO(today, -34), status: "paid" },
          { id: "inst-1b", label: "中期款 (30%)", amount: 14400, dueDate: addDaysISO(today, -3), paidDate: "", status: "pending" },
          { id: "inst-1c", label: "结题尾款 (30%)", amount: 14400, dueDate: addDaysISO(today, 25), paidDate: "", status: "pending" },
        ],
      },
      {
        id: "rec-2",
        projectName: "Python 数据分析企业内训",
        client: "青云数科咨询",
        totalAmount: 16000,
        signedDate: addDaysISO(today, -20),
        status: "active",
        docId: "",
        docTitle: "",
        note: "培训结束后 7 个工作日内结清尾款",
        installments: [
          { id: "inst-2a", label: "预付款 (50%)", amount: 8000, dueDate: addDaysISO(today, -15), paidDate: addDaysISO(today, -15), status: "paid" },
          { id: "inst-2b", label: "结课尾款 (50%)", amount: 8000, dueDate: addDaysISO(today, 4), paidDate: "", status: "pending" },
        ],
      },
      {
        id: "rec-3",
        projectName: "行业政策专题研究报告",
        client: "区域经济研究协会",
        totalAmount: 12000,
        signedDate: addDaysISO(today, -80),
        status: "settled",
        docId: "",
        docTitle: "",
        note: "已全额到账并归档结项",
        installments: [
          { id: "inst-3a", label: "一次性全款", amount: 12000, dueDate: addDaysISO(today, -20), paidDate: addDaysISO(today, -22), status: "paid" },
        ],
      },
    ],

    /* 3. Research Grants & Budgets (科研项目经费管理) */
    grants: [
      {
        id: "grant-1",
        name: "数字金融发展对中小银行信贷结构的影响机制研究",
        code: "2026SK001",
        source: "省哲社一般项目",
        pi: "课题负责人",
        totalBudget: 50000,
        startDate: addDaysISO(today, -120),
        endDate: addDaysISO(today, 240),
        status: "active",
        docId: "",
        docTitle: "",
        categories: [
          { id: "gc-1", name: "差旅调研费", budget: 14000 },
          { id: "gc-2", name: "资料与数据费", budget: 12000 },
          { id: "gc-3", name: "出版/版面费", budget: 10000 },
          { id: "gc-4", name: "劳务与专家咨询", budget: 8000 },
          { id: "gc-5", name: "设备与软件费", budget: 6000 },
        ],
        archives: createDefaultGrantArchives().map((a) => ({
          ...a,
          done: ["approval_notice", "proposal_contract", "budget_plan", "kickoff_log"].includes(a.key),
        })),
        expenses: [
          {
            id: "gexp-1",
            categoryId: "gc-2",
            title: "CSMAR 与 Wind 补充数据采购",
            amount: 5200,
            date: addDaysISO(today, -30),
            status: "reimbursed",
            docId: "",
            docTitle: "",
            note: "电子发票已入账",
            materials: createMaterialsForCategory("资料与数据费").map((m) => ({ ...m, done: m.required })),
          },
          {
            id: "gexp-2",
            categoryId: "gc-1",
            title: "华东—华南企业样本调研差旅",
            amount: 3480,
            date: addDaysISO(today, -12),
            status: "reimbursed",
            docId: "",
            docTitle: "",
            note: "高铁票+住宿费",
            materials: createMaterialsForCategory("差旅调研费").map((m) => ({ ...m, done: m.required })),
          },
          {
            id: "gexp-3",
            categoryId: "gc-3",
            title: "核心期刊审稿与版面预支",
            amount: 4200,
            date: addDaysISO(today, -4),
            status: "reviewing",
            docId: "",
            docTitle: "",
            note: "财务处审核中",
            materials: createMaterialsForCategory("出版/版面费").map((m) => ({
              ...m,
              done: ["notice", "invoice", "payment"].includes(m.key),
            })),
          },
          {
            id: "gexp-4",
            categoryId: "gc-4",
            title: "助研数据清洗劳务费",
            amount: 1800,
            date: today,
            status: "pending",
            docId: "",
            docTitle: "",
            note: "待提交签字单",
            materials: createMaterialsForCategory("劳务与专家咨询").map((m) => ({
              ...m,
              done: ["identity", "workload"].includes(m.key),
            })),
          },
        ],
      },
      {
        id: "grant-2",
        name: "Python 编程与财经数据分析混合式课程建设",
        code: "JG2026-09",
        source: "校级教改重点项目",
        pi: "课题负责人",
        totalBudget: 15000,
        startDate: addDaysISO(today, -90),
        endDate: addDaysISO(today, 95),
        status: "active",
        docId: "",
        docTitle: "",
        categories: [
          { id: "gc-21", name: "资料与数据费", budget: 5000 },
          { id: "gc-22", name: "出版/版面费", budget: 5000 },
          { id: "gc-23", name: "会议及其他", budget: 5000 },
        ],
        archives: createDefaultGrantArchives().map((a) => ({
          ...a,
          done: ["approval_notice", "proposal_contract", "budget_plan"].includes(a.key),
        })),
        expenses: [
          {
            id: "gexp-21",
            categoryId: "gc-21",
            title: "教学案例数据集与参考教材",
            amount: 1860,
            date: addDaysISO(today, -18),
            status: "reimbursed",
            docId: "",
            docTitle: "",
            note: "",
            materials: createMaterialsForCategory("资料与数据费").map((m) => ({ ...m, done: m.required })),
          },
        ],
      },
    ],

    /* 4. Lightweight Tasks & Categories */
    categories: [
      { id: "cat-research", name: "科研论文", color: "#3ea4b8" },
      { id: "cat-teaching", name: "课程教学", color: "#78a65a" },
      { id: "cat-finance", name: "财务与报销", color: "#d68949" },
    ],
    projects: [
      { id: "proj-paper", name: "实证论文推进", color: "#78a65a", categoryId: "cat-research", status: "active" },
      { id: "proj-course", name: "课程讲义与期末整理", color: "#3ea4b8", categoryId: "cat-teaching", status: "active" },
    ],
    tasks: [
      {
        id: "task-1",
        title: "核对实证模型稳健性检验结果",
        status: "in_progress",
        priority: "high",
        projectId: "proj-paper",
        categoryId: "",
        scheduledDate: today,
        dueDate: addDaysISO(today, 1),
        docId: "",
        docTitle: "",
        sourceBlockId: "",
        notes: "",
        pomodoroCount: 1,
        createdAt: Date.now() - 86400000 * 2,
        updatedAt: Date.now() - 3600000,
      },
      {
        id: "task-2",
        title: "跟进星河金融项目中期回款开票",
        status: "open",
        priority: "high",
        projectId: "",
        categoryId: "cat-finance",
        scheduledDate: today,
        dueDate: addDaysISO(today, 1),
        docId: "",
        docTitle: "",
        sourceBlockId: "",
        notes: "",
        pomodoroCount: 0,
        createdAt: Date.now() - 86400000,
        updatedAt: Date.now() - 5000000,
      },
      {
        id: "task-3",
        title: "整理期末作业提交清单与评分模板",
        status: "in_progress",
        priority: "medium",
        projectId: "proj-course",
        categoryId: "",
        scheduledDate: today,
        dueDate: addDaysISO(today, 2),
        docId: "",
        docTitle: "",
        sourceBlockId: "",
        notes: "",
        pomodoroCount: 0,
        createdAt: Date.now() - 86400000,
        updatedAt: Date.now() - 4000000,
      },
      {
        id: "task-4",
        title: "提交省哲社项目助研劳务费报销签字单",
        status: "open",
        priority: "medium",
        projectId: "",
        categoryId: "cat-finance",
        scheduledDate: addDaysISO(today, 1),
        dueDate: addDaysISO(today, 3),
        docId: "",
        docTitle: "",
        sourceBlockId: "",
        notes: "",
        pomodoroCount: 0,
        createdAt: Date.now() - 60000000,
        updatedAt: Date.now() - 2000000,
      },
      {
        id: "task-5",
        title: "精读《数字基础设施与区域创新溢出》实证部分",
        status: "done",
        priority: "medium",
        projectId: "proj-paper",
        categoryId: "",
        scheduledDate: addDaysISO(today, -1),
        dueDate: today,
        docId: "",
        docTitle: "",
        sourceBlockId: "",
        notes: "",
        pomodoroCount: 2,
        createdAt: Date.now() - 86400000 * 3,
        updatedAt: Date.now() - 1800000,
      },
    ],

    stickyNotes: [
      {
        id: "note-1",
        title: "本周重点",
        content: "- 跟进星河金融中期回款\n- 核对论文稳健性检验\n- 报销版面费发票整理",
        color: "cream",
        order: 0,
        archived: false,
        updatedAt: Date.now() - 3600000,
      },
      {
        id: "note-2",
        title: "思源工作台提示",
        content: "文献阅读直连你的「参考论文阅读笔记」文档；记账/货款/经费均可关联思源单据并一键导出月报。",
        color: "sage",
        order: 1,
        archived: false,
        updatedAt: Date.now() - 1800000,
      },
    ],

    /* 5. Strategic Milestones / Important Countdown Deadlines (clickable -> SiYuan doc) */
    milestones: [
      { id: "ms-1", title: "Python 期末考核归档", date: addDaysISO(today, 14), tag: "教学", tone: "teal", docId: "", docTitle: "" },
      { id: "ms-2", title: "竞赛初稿截稿打磨", date: addDaysISO(today, 28), tag: "竞赛", tone: "amber", docId: "", docTitle: "" },
      { id: "ms-3", title: "2027 申博材料准备", date: addDaysISO(today, 90), tag: "规划", tone: "indigo", docId: "", docTitle: "" },
      { id: "ms-4", title: "省哲社课题结题", date: addDaysISO(today, 240), tag: "科研", tone: "sage", docId: "", docTitle: "" },
    ],

    pinnedDocs: [],
    creator: {
      themeKey: "404-editorial", // 9 curated palettes (default: 404NotBoring 极简白)
      outputMode: "xhs",      // "xhs" | "wechat" | "cover"
      coverRatio: "2.35:1",   // "2.35:1" | "1:1"
      authorName: "创作者",
      authorBio: "知识管理 · 科研写作 · AI 效率实践",
      avatarUrl: "",
      wechatApi: {
        appId: "",
        appSecret: "",
      },
      publishStatus: {},      // { [docId]: { wechat: boolean, xhs: boolean, updatedAt: number } }
    },
    literatureUI: {
      viewMode: "board", // "board" | "table" | "zotero" | "gallery"
      statusFilter: "all",
      yearFilter: "all",
      searchQuery: "",
      zoteroCollection: "all",
      zoteroOnlyPdf: false,
      zoteroQuery: "",
      phraseCategory: "all",
    },

    literatureStudy: {
      figures: [],
      phrases: [],
    },
    proposalCategories: createDefaultProposalCategories(),
    proposals: createDefaultProposals(createDefaultProposalCategories()),
    tasksUI: {
      viewMode: "kanban",
      focusFilter: "all",
      categoryFilter: "all",
      projectFilter: "all",
      priorityFilter: "all",
      sortBy: "smart",
      searchQuery: "",
      showCompleted: true,
      cardSize: "md",
      activeViewName: "默认",
      savedViews: [
        { name: "默认", focusFilter: "all", categoryFilter: "all", projectFilter: "all", priorityFilter: "all", showCompleted: true },
        { name: "今日聚焦", focusFilter: "today", categoryFilter: "all", projectFilter: "all", priorityFilter: "all", showCompleted: false },
      ],
    },
    focus: {
      taskId: "task-1",
      mode: "focus",
      durationSec: 25 * 60,
      remainingSec: 25 * 60,
      running: false,
      lastTickAt: null,
      sessionsToday: 0,
      sessionsDate: today,
    },
  };
}

function deepMerge(defaults, saved) {
  if (!saved || typeof saved !== "object") return defaults;
  if (Array.isArray(defaults)) return Array.isArray(saved) ? saved : defaults;
  const out = { ...defaults };
  for (const key of Object.keys(saved)) {
    if (saved[key] === undefined) continue;
    if (
      defaults[key] &&
      typeof defaults[key] === "object" &&
      !Array.isArray(defaults[key]) &&
      typeof saved[key] === "object" &&
      !Array.isArray(saved[key])
    ) {
      out[key] = deepMerge(defaults[key], saved[key]);
    } else {
      out[key] = saved[key];
    }
  }
  return out;
}

export class WorkbenchStore {
  constructor(bridge) {
    this.bridge = bridge;
    this.state = createDefaultState();
    this.listeners = new Set();
    this._saveTimer = null;
    this.tabHistory = [];
  }

  async init() {
    const saved = await this.bridge.loadStorage("state.json");
    if (saved && typeof saved === "object") {
      const prevVersion = Number(saved.version || 1);
      this.state = deepMerge(createDefaultState(), saved);
      // Migrate earlier v1/v2 configs cleanly to pure YING Kami style
      if (prevVersion < 3) {
        this.state.settings.themePreset = "kami";
        if (this.state.settings.wallpaperMode !== "custom") {
          this.state.settings.wallpaperMode = "kami-paper";
        }
        this.state.settings.cardOpacity = 0.99;
        this.state.settings.cardBlur = 0;
        this.state.activeWorkspaceTab = "overview";
      }
      // Migrate v3 -> v4: upgrade thin WenKai UI font & pale sage to crisp high-contrast Kami Ink
      if (prevVersion < 4) {
        if (!this.state.settings.fontProfile || this.state.settings.fontProfile === "ying") {
          this.state.settings.fontProfile = "ying-crisp";
        } else if (this.state.settings.fontProfile === "system") {
          this.state.settings.fontProfile = "modern-sans";
        }
        if (!this.state.settings.colorTheme) {
          this.state.settings.colorTheme = "kami-ink";
        }
        if (["#5f8474", "#729467", "#2d6454"].includes(String(this.state.settings.accentColor || "").toLowerCase())) {
          this.state.settings.accentColor = THEME_PALETTES[this.state.settings.colorTheme]?.accentColor || "#2f5d50";
        }
      }
      if (this.state.settings.colorTheme === "kami-ink" && String(this.state.settings.accentColor || "").toLowerCase() === "#2d6454") {
        this.state.settings.accentColor = "#2f5d50";
      }
      if (["我的思源工作台", "我的创作工作台", ""].includes(String(this.state.settings.title || "").trim())) {
        this.state.settings.title = "我的工作台";
      }
      if (this.state.settings.tabTitle === "工作台主页") {
        this.state.settings.tabTitle = "我的工作台";
      }
      if (!this.state.settings.hiddenModules || typeof this.state.settings.hiddenModules !== "object") {
        this.state.settings.hiddenModules = createDefaultState().settings.hiddenModules;
      }
      if (!this.state.settings.zotero || typeof this.state.settings.zotero !== "object") {
        this.state.settings.zotero = createDefaultState().settings.zotero;
      }
      if (!this.state.settings.ai || typeof this.state.settings.ai !== "object") {
        this.state.settings.ai = createDefaultState().settings.ai;
      }
      if (!this.state.settings.ai.providerConfigs || typeof this.state.settings.ai.providerConfigs !== "object") {
        this.state.settings.ai.providerConfigs = {};
      }
      if (this.state.settings.ai.provider && (this.state.settings.ai.apiKey || this.state.settings.ai.model)) {
        const curProv = this.state.settings.ai.provider;
        if (!this.state.settings.ai.providerConfigs[curProv]) {
          this.state.settings.ai.providerConfigs[curProv] = {
            apiUrl: this.state.settings.ai.apiUrl || "",
            apiKey: this.state.settings.ai.apiKey || "",
            model: this.state.settings.ai.model || "",
          };
        }
      }
      if (!this.state.literatureStudy || typeof this.state.literatureStudy !== "object") {
        this.state.literatureStudy = { figures: [], phrases: [] };
      }
      if (!Array.isArray(this.state.proposalCategories) || !this.state.proposalCategories.length) {
        this.state.proposalCategories = createDefaultProposalCategories();
      }
      if (!Array.isArray(this.state.proposals)) {
        this.state.proposals = createDefaultProposals(this.state.proposalCategories);
      }
      if (!Array.isArray(this.state.accounting?.presets) || !this.state.accounting.presets.length) {
        this.state.accounting.presets = DEFAULT_ACCOUNTING_PRESETS.map((p) => ({ ...p }));
      }
      if (!this.state.accounting.lastAccount) this.state.accounting.lastAccount = "微信";
      if (!this.state.accounting.lastCategory) this.state.accounting.lastCategory = "餐饮美食";
      for (const e of this.state.accounting.entries || []) {
        e.reimburseStatus = e.type === "income" ? "none" : normalizeReimburseStatus(e.reimburseStatus);
        e.invoiceReady = e.type === "income" ? false : Boolean(e.invoiceReady);
        if (typeof e.reimburseGrantId !== "string") e.reimburseGrantId = "";
        if (typeof e.linkedGrantExpenseId !== "string") e.linkedGrantExpenseId = "";
      }
      for (const p of this.state.accounting.presets || []) {
        p.reimburseStatus = p.type === "income" ? "none" : normalizeReimburseStatus(p.reimburseStatus);
      }
      if (!Array.isArray(this.state.milestones)) {
        this.state.milestones = createDefaultState().milestones;
      }
      this.state.version = SCHEMA_VERSION;
      // Hydrate compliance archives & expense voucher checklists for pre-existing grants
      for (const g of this.state.grants || []) {
        if (!Array.isArray(g.archives) || !g.archives.length) {
          g.archives = createDefaultGrantArchives();
        }
        const catMap = Object.fromEntries((g.categories || []).map((c) => [c.id, c.name]));
        for (const exp of g.expenses || []) {
          if (!Array.isArray(exp.materials) || !exp.materials.length) {
            exp.materials = createMaterialsForCategory(catMap[exp.categoryId] || "").map((m) => ({
              ...m,
              done: exp.status === "reimbursed" ? m.required : false,
            }));
          }
        }
      }
      const today = todayISO();
      if (this.state.focus.sessionsDate !== today) {
        this.state.focus.sessionsDate = today;
        this.state.focus.sessionsToday = 0;
      }
      if (this.state.focus.running && this.state.focus.lastTickAt) {
        const elapsed = Math.floor((Date.now() - this.state.focus.lastTickAt) / 1000);
        this.state.focus.remainingSec = Math.max(0, this.state.focus.remainingSec - elapsed);
        if (this.state.focus.remainingSec === 0) this.state.focus.running = false;
        this.state.focus.lastTickAt = Date.now();
      }
    } else {
      await this.saveNow();
    }
    return this.state;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(scope = "all") {
    for (const fn of this.listeners) {
      try {
        fn(scope, this.state);
      } catch (err) {
        console.error("[carrot-home] listener error:", err);
      }
    }
  }

  scheduleSave() {
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.saveNow();
    }, 240);
  }

  async saveNow() {
    await this.bridge.saveStorage("state.json", this.state);
  }

  mutate(updater, scope = "all") {
    updater(this.state);
    this.scheduleSave();
    this.emit(scope);
  }

  updateAiConfig(patch = {}) {
    this.mutate((st) => {
      st.settings.ai = st.settings.ai || createDefaultState().settings.ai;
      if (!st.settings.ai.providerConfigs || typeof st.settings.ai.providerConfigs !== "object") {
        st.settings.ai.providerConfigs = {};
      }
      Object.assign(st.settings.ai, patch);
      const prov = st.settings.ai.provider || "custom";
      st.settings.ai.providerConfigs[prov] = {
        apiUrl: st.settings.ai.apiUrl || "",
        apiKey: st.settings.ai.apiKey || "",
        model: st.settings.ai.model || "",
      };
    }, "settings");
  }

  switchAiProvider(nextProvider, defaultApiUrl = "") {
    this.mutate((st) => {
      st.settings.ai = st.settings.ai || createDefaultState().settings.ai;
      if (!st.settings.ai.providerConfigs || typeof st.settings.ai.providerConfigs !== "object") {
        st.settings.ai.providerConfigs = {};
      }
      const prev = st.settings.ai.provider;
      if (prev) {
        st.settings.ai.providerConfigs[prev] = {
          apiUrl: st.settings.ai.apiUrl || "",
          apiKey: st.settings.ai.apiKey || "",
          model: st.settings.ai.model || "",
        };
      }
      const saved = st.settings.ai.providerConfigs[nextProvider];
      st.settings.ai.provider = nextProvider;
      st.settings.ai.apiUrl = (saved && saved.apiUrl) ? saved.apiUrl : (defaultApiUrl || "");
      st.settings.ai.apiKey = (saved && saved.apiKey) ? saved.apiKey : "";
      st.settings.ai.model = (saved && saved.model) ? saved.model : "";
    }, "settings");
  }

  applyDetectedAiProvider(targetProvider, targetApiUrl) {
    this.mutate((st) => {
      st.settings.ai = st.settings.ai || createDefaultState().settings.ai;
      if (!st.settings.ai.providerConfigs || typeof st.settings.ai.providerConfigs !== "object") {
        st.settings.ai.providerConfigs = {};
      }
      const prev = st.settings.ai.provider;
      const movingKey = String(st.settings.ai.apiKey || "").trim();
      if (prev && prev !== targetProvider && st.settings.ai.providerConfigs[prev]?.apiKey === movingKey) {
        st.settings.ai.providerConfigs[prev] = {
          ...st.settings.ai.providerConfigs[prev],
          apiKey: "",
        };
      }
      const existing = st.settings.ai.providerConfigs[targetProvider] || {};
      st.settings.ai.provider = targetProvider;
      st.settings.ai.apiUrl = targetApiUrl || existing.apiUrl || "";
      st.settings.ai.apiKey = movingKey || existing.apiKey || "";
      st.settings.ai.model = existing.model || "";
      st.settings.ai.providerConfigs[targetProvider] = {
        apiUrl: st.settings.ai.apiUrl,
        apiKey: st.settings.ai.apiKey,
        model: st.settings.ai.model,
      };
    }, "settings");
  }

  setNotebookShelfMode(mode) {
    this.mutate((s) => {
      s.settings.notebookShelf = s.settings.notebookShelf || { viewMode: "cards", customMeta: {} };
      s.settings.notebookShelf.viewMode = mode === "covers" ? "covers" : "cards";
    }, "overview");
  }

  updateNotebookMeta(nbId, patch) {
    if (!nbId) return;
    this.mutate((s) => {
      s.settings.notebookShelf = s.settings.notebookShelf || { viewMode: "cards", customMeta: {} };
      s.settings.notebookShelf.customMeta = s.settings.notebookShelf.customMeta || {};
      s.settings.notebookShelf.customMeta[nbId] = {
        ...(s.settings.notebookShelf.customMeta[nbId] || {}),
        ...patch,
      };
    }, "overview");
  }

  setWorkspaceTab(tabKey, { recordHistory = true } = {}) {
    const prev = this.state.activeWorkspaceTab || "overview";
    if (prev === tabKey) return;
    if (recordHistory) {
      if (tabKey === "overview") {
        this.tabHistory = [];
      } else {
        this.tabHistory.push(prev);
        if (this.tabHistory.length > 20) this.tabHistory.shift();
      }
    }
    this.mutate((s) => {
      s.activeWorkspaceTab = tabKey;
    }, "tab");
  }

  goBackTab() {
    const cur = this.state.activeWorkspaceTab || "overview";
    if (cur === "overview") return false;
    const prev = this.tabHistory.pop() || "overview";
    this.mutate((s) => {
      s.activeWorkspaceTab = prev;
    }, "tab");
    return true;
  }

  getPreviousTabLabel() {
    const map = {
      overview: "首页",
      notebooks: "我的本子",
      literature: "文献阅读",
      proposals: "课题写作",
      grants: "科研经费",
      receivables: "货款回收",
      accounting: "个人记账",
      tasks: "任务待办",
    };
    const prev = this.tabHistory.length ? this.tabHistory[this.tabHistory.length - 1] : "overview";
    return map[prev] || "首页";
  }

  applyThemePreset(presetKey) {
    const preset = PRESET_THEMES[presetKey];
    if (!preset) return;
    this.mutate((s) => {
      s.settings.themePreset = presetKey;
      s.settings.accentColor = preset.accentColor;
      if (s.settings.wallpaperMode !== "custom") {
        s.settings.wallpaperMode = preset.wallpaperMode;
      }
      s.settings.cardOpacity = preset.cardOpacity;
      s.settings.cardBlur = preset.cardBlur;
    }, "theme");
  }

  /* ===== Accounting CRUD & Summary ===== */
  getMonthlyAccountingSummary(ym = this.state.accounting.viewMonth || todayISO().slice(0, 7)) {
    const entries = (this.state.accounting.entries || []).filter((e) => (e.date || "").startsWith(ym));
    let income = 0;
    let expense = 0;
    let reimburseOnlyPending = 0;
    let reimburseSubmitted = 0;
    let reimburseDone = 0;
    let reimbursePendingCount = 0;
    let reimburseDoneCount = 0;
    let reimburseMissingInvoice = 0;
    const byCategory = new Map();
    const byAccount = new Map();
    const byDate = new Map();
    for (const e of entries) {
      const amt = Number(e.amount) || 0;
      const d = e.date || "";
      if (d) {
        const curDay = byDate.get(d) || { expense: 0, income: 0, count: 0 };
        if (e.type === "income") curDay.income += amt;
        else curDay.expense += amt;
        curDay.count += 1;
        byDate.set(d, curDay);
      }
      if (e.type === "income") {
        income += amt;
      } else {
        expense += amt;
        byCategory.set(e.category || "其他支出", (byCategory.get(e.category || "其他支出") || 0) + amt);
        const rst = normalizeReimburseStatus(e.reimburseStatus);
        if (rst === "pending") {
          reimburseOnlyPending += amt;
          reimbursePendingCount += 1;
          if (!e.invoiceReady) reimburseMissingInvoice += 1;
        } else if (rst === "submitted") {
          reimburseSubmitted += amt;
          reimbursePendingCount += 1;
          if (!e.invoiceReady) reimburseMissingInvoice += 1;
        } else if (rst === "reimbursed") {
          reimburseDone += amt;
          reimburseDoneCount += 1;
        }
      }
      const acct = e.account || "其他";
      byAccount.set(acct, (byAccount.get(acct) || 0) + (e.type === "income" ? amt : -amt));
    }
    const reimbursePending = Math.round((reimburseOnlyPending + reimburseSubmitted) * 100) / 100;
    reimburseOnlyPending = Math.round(reimburseOnlyPending * 100) / 100;
    reimburseSubmitted = Math.round(reimburseSubmitted * 100) / 100;
    reimburseDone = Math.round(reimburseDone * 100) / 100;
    const reimburseTotal = Math.round((reimbursePending + reimburseDone) * 100) / 100;
    const selfExpense = Math.max(0, Math.round((expense - reimburseTotal) * 100) / 100);
    const categoryList = [...byCategory.entries()]
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total);
    return {
      ym,
      entries,
      income,
      expense,
      selfExpense,
      reimbursePending,
      reimburseOnlyPending,
      reimburseSubmitted,
      reimburseDone,
      reimburseTotal,
      reimbursePendingCount,
      reimburseDoneCount,
      reimburseMissingInvoice,
      net: income - expense,
      budget: this.state.settings.monthlyBudget || 5000,
      categoryList,
      byAccount,
      byDate,
    };
  }

  getAllPendingReimbursements() {
    const entries = (this.state.accounting.entries || [])
      .filter((e) => {
        if (e.type === "income") return false;
        const st = normalizeReimburseStatus(e.reimburseStatus);
        return st === "pending" || st === "submitted";
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || 0) - (a.createdAt || 0));
    let pendingAmount = 0;
    let submittedAmount = 0;
    let missingInvoiceCount = 0;
    for (const e of entries) {
      const amt = Number(e.amount) || 0;
      const st = normalizeReimburseStatus(e.reimburseStatus);
      if (st === "submitted") submittedAmount += amt;
      else pendingAmount += amt;
      if (!e.invoiceReady) missingInvoiceCount += 1;
    }
    pendingAmount = Math.round(pendingAmount * 100) / 100;
    submittedAmount = Math.round(submittedAmount * 100) / 100;
    return {
      entries,
      count: entries.length,
      pendingAmount,
      submittedAmount,
      totalAmount: Math.round((pendingAmount + submittedAmount) * 100) / 100,
      missingInvoiceCount,
    };
  }

  addAccountingEntry(data) {
    const isInc = data.type === "income";
    const entry = {
      id: uid("acc"),
      type: isInc ? "income" : "expense",
      amount: Math.max(0, Math.round((Number(data.amount) || 0) * 100) / 100),
      category: data.category || (isInc ? "其他收入" : "其他支出"),
      account: data.account || this.state.accounting.lastAccount || "微信",
      date: data.date || todayISO(),
      note: (data.note || "").trim(),
      reimburseStatus: isInc ? "none" : normalizeReimburseStatus(data.reimburseStatus),
      invoiceReady: isInc ? false : Boolean(data.invoiceReady),
      reimburseGrantId: isInc ? "" : String(data.reimburseGrantId || ""),
      linkedGrantExpenseId: isInc ? "" : String(data.linkedGrantExpenseId || ""),
      docId: data.docId || "",
      docTitle: data.docTitle || "",
      createdAt: Date.now(),
    };
    this.mutate((s) => {
      s.accounting.entries.unshift(entry);
      s.accounting.lastAccount = entry.account;
      if (entry.type === "expense") s.accounting.lastCategory = entry.category;
    }, "accounting");
    return entry;
  }

  addAccountingEntriesBatch(items = []) {
    const now = Date.now();
    const created = [];
    this.mutate((s) => {
      items.forEach((data, idx) => {
        const amt = Math.max(0, Math.round((Number(data.amount) || 0) * 100) / 100);
        if (!amt) return;
        const isInc = data.type === "income";
        const entry = {
          id: uid("acc"),
          type: isInc ? "income" : "expense",
          amount: amt,
          category: data.category || (isInc ? "其他收入" : "其他支出"),
          account: data.account || s.accounting.lastAccount || "微信",
          date: data.date || todayISO(),
          note: (data.note || "").trim(),
          reimburseStatus: isInc ? "none" : normalizeReimburseStatus(data.reimburseStatus),
          invoiceReady: isInc ? false : Boolean(data.invoiceReady),
          reimburseGrantId: isInc ? "" : String(data.reimburseGrantId || ""),
          linkedGrantExpenseId: isInc ? "" : String(data.linkedGrantExpenseId || ""),
          docId: data.docId || "",
          docTitle: data.docTitle || "",
          createdAt: now - idx,
        };
        s.accounting.entries.unshift(entry);
        created.push(entry);
      });
    }, "accounting");
    return created;
  }

  addAccountingPreset(data) {
    const isInc = data.type === "income";
    const preset = {
      id: uid("pre"),
      label: (data.label || data.note || data.category || "快捷记账").trim().slice(0, 14),
      type: isInc ? "income" : "expense",
      amount: Math.max(0, Math.round((Number(data.amount) || 0) * 100) / 100),
      category: data.category || "餐饮美食",
      account: data.account || "微信",
      note: (data.note || "").trim(),
      reimburseStatus: isInc ? "none" : normalizeReimburseStatus(data.reimburseStatus),
    };
    this.mutate((s) => {
      if (!Array.isArray(s.accounting.presets)) s.accounting.presets = [];
      s.accounting.presets.unshift(preset);
      s.accounting.presets = s.accounting.presets.slice(0, 12);
    }, "accounting");
    return preset;
  }

  updateAccountingPreset(id, patch = {}) {
    this.mutate((s) => {
      const target = (s.accounting.presets || []).find((p) => p.id === id);
      if (!target) return;
      if (patch.label !== undefined) target.label = String(patch.label || target.category || "快捷记账").trim().slice(0, 14);
      if (patch.type !== undefined) target.type = patch.type === "income" ? "income" : "expense";
      if (patch.amount !== undefined) target.amount = Math.max(0, Math.round((Number(patch.amount) || 0) * 100) / 100);
      if (patch.category !== undefined) target.category = patch.category || target.category;
      if (patch.account !== undefined) target.account = patch.account || target.account;
      if (patch.note !== undefined) target.note = String(patch.note || "").trim();
      if (patch.reimburseStatus !== undefined) {
        target.reimburseStatus = target.type === "income" ? "none" : normalizeReimburseStatus(patch.reimburseStatus);
      }
    }, "accounting");
  }

  deleteAccountingPreset(id) {
    this.mutate((s) => {
      s.accounting.presets = (s.accounting.presets || []).filter((p) => p.id !== id);
    }, "accounting");
  }

  updateAccountingEntry(id, patch) {
    this.mutate((s) => {
      const target = s.accounting.entries.find((e) => e.id === id);
      if (!target) return;
      const cleanPatch = { ...patch };
      const finalType = cleanPatch.type !== undefined ? cleanPatch.type : target.type;
      if (finalType === "income") {
        cleanPatch.reimburseStatus = "none";
        cleanPatch.invoiceReady = false;
        cleanPatch.reimburseGrantId = "";
      } else if (cleanPatch.reimburseStatus !== undefined) {
        cleanPatch.reimburseStatus = normalizeReimburseStatus(cleanPatch.reimburseStatus);
      }
      Object.assign(target, cleanPatch);
      // Sync status to linked Research Grant expense if connected
      if (target.linkedGrantExpenseId && cleanPatch.reimburseStatus !== undefined && target.reimburseStatus !== "none") {
        const mappedGrantStatus =
          target.reimburseStatus === "reimbursed"
            ? "reimbursed"
            : target.reimburseStatus === "submitted"
              ? "reviewing"
              : "pending";
        for (const g of s.grants || []) {
          const exp = (g.expenses || []).find((x) => x.id === target.linkedGrantExpenseId);
          if (exp) {
            exp.status = mappedGrantStatus;
            break;
          }
        }
      }
    }, "all");
  }

  setAccountingReimburseStatus(id, nextStatus) {
    this.updateAccountingEntry(id, { reimburseStatus: normalizeReimburseStatus(nextStatus) });
  }

  transferAccountingEntryToGrant(entryId, grantId = "", categoryId = "") {
    let result = { ok: false, error: "未找到对应记账记录" };
    this.mutate((s) => {
      const entry = (s.accounting.entries || []).find((e) => e.id === entryId);
      if (!entry || entry.type === "income") {
        result = { ok: false, error: "仅支出记录可转入科研经费台账" };
        return;
      }
      const grants = s.grants || [];
      if (!grants.length) {
        result = { ok: false, error: "暂无科研课题，请先在「科研经费」新建课题" };
        return;
      }
      const targetGrant =
        grants.find((g) => g.id === (grantId || entry.reimburseGrantId)) ||
        grants.find((g) => g.status !== "concluded") ||
        grants[0];
      if (!targetGrant) {
        result = { ok: false, error: "未找到目标科研课题" };
        return;
      }
      // If already linked, return existing link cleanly
      if (entry.linkedGrantExpenseId) {
        for (const g of grants) {
          const exist = (g.expenses || []).find((x) => x.id === entry.linkedGrantExpenseId);
          if (exist) {
            const catName = (g.categories || []).find((c) => c.id === exist.categoryId)?.name || "";
            result = { ok: true, alreadyLinked: true, grant: g, expense: exist, categoryName: catName };
            return;
          }
        }
      }

      const matchedCat =
        (targetGrant.categories || []).find((c) => c.id === categoryId) ||
        suggestGrantCategoryForAccounting(entry, targetGrant) ||
        targetGrant.categories?.[0];
      const catId = matchedCat?.id || "";
      const catName = matchedCat?.name || "";

      const curStatus = normalizeReimburseStatus(entry.reimburseStatus);
      const grantStatus =
        curStatus === "reimbursed" ? "reimbursed" : curStatus === "submitted" ? "reviewing" : "pending";

      const materials = createMaterialsForCategory(catName).map((m) => {
        let done = m.done;
        if (entry.invoiceReady && (m.key === "invoice" || (m.key === "transport" && /交通|高铁|火车|机票/.test(`${entry.category} ${entry.note}`)))) {
          done = true;
        }
        if (entry.account === "公务卡" && m.key === "payment") {
          done = true;
        }
        return { ...m, done };
      });

      const expObj = {
        id: uid("gexp"),
        categoryId: catId,
        title: (entry.note || entry.category || "科研垫付支出").slice(0, 48),
        amount: Math.max(0, Number(entry.amount) || 0),
        date: entry.date || todayISO(),
        status: grantStatus,
        docId: entry.docId || "",
        docTitle: entry.docTitle || "",
        note: `来自个人记账（${entry.account}垫付${entry.invoiceReady ? " · 已有发票" : " · 待补发票"}）`,
        sourceAccountingId: entry.id,
        materials,
      };
      targetGrant.expenses = targetGrant.expenses || [];
      targetGrant.expenses.unshift(expObj);

      entry.reimburseGrantId = targetGrant.id;
      entry.linkedGrantExpenseId = expObj.id;
      if (curStatus === "none") entry.reimburseStatus = "pending";

      result = { ok: true, alreadyLinked: false, grant: targetGrant, expense: expObj, categoryName: catName };
    }, "all");
    return result;
  }

  deleteAccountingEntry(id) {
    this.mutate((s) => {
      s.accounting.entries = s.accounting.entries.filter((e) => e.id !== id);
    }, "accounting");
  }

  /* ===== Receivables CRUD & Summary ===== */
  getReceivablesSummary() {
    const today = todayISO();
    const soonLimit = addDaysISO(today, 7);
    let totalContract = 0;
    let totalPaid = 0;
    let overdueCount = 0;
    let soonCount = 0;
    const pendingInstallments = [];

    for (const r of this.state.receivables || []) {
      const insts = r.installments || [];
      const paid = insts.filter((i) => i.status === "paid").reduce((a, b) => a + (Number(b.amount) || 0), 0);
      totalContract += Number(r.totalAmount) || 0;
      totalPaid += paid;
      for (const inst of insts) {
        if (inst.status !== "paid") {
          const isOverdue = Boolean(inst.dueDate && inst.dueDate < today);
          const isSoon = Boolean(!isOverdue && inst.dueDate && inst.dueDate <= soonLimit);
          if (isOverdue) overdueCount++;
          if (isSoon) soonCount++;
          pendingInstallments.push({ receivable: r, installment: inst, isOverdue, isSoon });
        }
      }
    }
    pendingInstallments.sort((a, b) => (a.installment.dueDate || "9999").localeCompare(b.installment.dueDate || "9999"));
    return {
      totalContract,
      totalPaid,
      totalPending: Math.max(0, totalContract - totalPaid),
      overdueCount,
      soonCount,
      pendingInstallments,
    };
  }

  addReceivable(data) {
    const item = {
      id: uid("rec"),
      projectName: (data.projectName || "新项目合同").trim(),
      client: (data.client || "").trim(),
      totalAmount: Number(data.totalAmount) || 0,
      signedDate: data.signedDate || todayISO(),
      status: data.status || "active",
      docId: data.docId || "",
      docTitle: data.docTitle || "",
      note: data.note || "",
      installments: Array.isArray(data.installments) && data.installments.length
        ? data.installments
        : [{ id: uid("inst"), label: "全款 / 尾款", amount: Number(data.totalAmount) || 0, dueDate: addDaysISO(todayISO(), 15), paidDate: "", status: "pending" }],
    };
    this.mutate((s) => {
      s.receivables.unshift(item);
    }, "receivables");
    return item;
  }

  updateReceivable(id, patch) {
    this.mutate((s) => {
      const r = s.receivables.find((x) => x.id === id);
      if (r) Object.assign(r, patch);
    }, "receivables");
  }

  deleteReceivable(id) {
    this.mutate((s) => {
      s.receivables = s.receivables.filter((x) => x.id !== id);
    }, "receivables");
  }

  toggleInstallmentPaid(recId, instId) {
    this.mutate((s) => {
      const r = s.receivables.find((x) => x.id === recId);
      const inst = r?.installments?.find((i) => i.id === instId);
      if (!inst) return;
      if (inst.status === "paid") {
        inst.status = "pending";
        inst.paidDate = "";
      } else {
        inst.status = "paid";
        inst.paidDate = todayISO();
      }
      const allPaid = r.installments.every((i) => i.status === "paid");
      r.status = allPaid ? "settled" : "active";
    }, "receivables");
  }

  /* ===== Research Grants CRUD & Summary ===== */
  getGrantsSummary() {
    let totalBudget = 0;
    let totalSpent = 0;
    let activeCount = 0;
    let pendingReimburse = 0;
    let incompleteExpenseCount = 0;
    let archiveReqDone = 0;
    let archiveReqTotal = 0;
    let nearestDeadline = null;

    for (const g of this.state.grants || []) {
      const catMap = Object.fromEntries((g.categories || []).map((c) => [c.id, c.name]));
      const arc = getGrantArchiveStats(g);
      archiveReqDone += arc.reqDone;
      archiveReqTotal += arc.reqTotal;

      if (g.status !== "concluded") {
        activeCount++;
        if (g.endDate && (!nearestDeadline || g.endDate < nearestDeadline.endDate)) {
          nearestDeadline = g;
        }
      }
      totalBudget += Number(g.totalBudget) || 0;
      for (const exp of g.expenses || []) {
        const amt = Number(exp.amount) || 0;
        totalSpent += amt;
        if (exp.status !== "reimbursed") pendingReimburse += amt;
        const mStats = getExpenseMaterialStats(exp, catMap[exp.categoryId] || "");
        if (!mStats.isComplete) incompleteExpenseCount++;
      }
    }
    return {
      activeCount,
      totalBudget,
      totalSpent,
      remaining: Math.max(0, totalBudget - totalSpent),
      pendingReimburse,
      incompleteExpenseCount,
      archiveReqDone,
      archiveReqTotal,
      nearestDeadline,
    };
  }

  addGrant(data) {
    const grant = {
      id: uid("grant"),
      name: (data.name || "新科研课题").trim(),
      code: (data.code || "").trim(),
      source: (data.source || "").trim(),
      pi: (data.pi || "课题负责人").trim(),
      totalBudget: Number(data.totalBudget) || 0,
      startDate: data.startDate || todayISO(),
      endDate: data.endDate || addDaysISO(todayISO(), 365),
      status: data.status || "active",
      docId: data.docId || "",
      docTitle: data.docTitle || "",
      categories: Array.isArray(data.categories) && data.categories.length
        ? data.categories
        : DEFAULT_GRANT_BUDGET_CATS.slice(0, 4).map((n) => ({
            id: uid("gc"),
            name: n,
            budget: Math.round((Number(data.totalBudget) || 0) / 4),
          })),
      archives: createDefaultGrantArchives(data.archives),
      expenses: data.expenses || [],
    };
    this.mutate((s) => {
      s.grants.unshift(grant);
    }, "grants");
    return grant;
  }

  updateGrant(id, patch) {
    this.mutate((s) => {
      const g = s.grants.find((x) => x.id === id);
      if (g) Object.assign(g, patch);
    }, "grants");
  }

  deleteGrant(id) {
    this.mutate((s) => {
      s.grants = s.grants.filter((x) => x.id !== id);
    }, "grants");
  }

  toggleGrantArchiveDone(grantId, archiveId) {
    this.mutate((s) => {
      const g = s.grants.find((x) => x.id === grantId);
      if (!g) return;
      if (!Array.isArray(g.archives) || !g.archives.length) g.archives = createDefaultGrantArchives();
      const item = g.archives.find((a) => a.id === archiveId);
      if (item) item.done = !item.done;
    }, "grants");
  }

  updateGrantArchive(grantId, archiveId, patch) {
    this.mutate((s) => {
      const g = s.grants.find((x) => x.id === grantId);
      if (!g) return;
      if (!Array.isArray(g.archives) || !g.archives.length) g.archives = createDefaultGrantArchives();
      const item = g.archives.find((a) => a.id === archiveId);
      if (item) Object.assign(item, patch);
    }, "grants");
  }

  addGrantExpense(grantId, expData) {
    this.mutate((s) => {
      const g = s.grants.find((x) => x.id === grantId);
      if (!g) return;
      g.expenses = g.expenses || [];
      const catId = expData.categoryId || g.categories?.[0]?.id || "";
      const catName = (g.categories || []).find((c) => c.id === catId)?.name || "";
      g.expenses.unshift({
        id: uid("gexp"),
        categoryId: catId,
        title: (expData.title || "经费支出").trim(),
        amount: Math.max(0, Number(expData.amount) || 0),
        date: expData.date || todayISO(),
        status: expData.status || "pending", // "pending" | "reviewing" | "reimbursed"
        docId: expData.docId || "",
        docTitle: expData.docTitle || "",
        note: (expData.note || "").trim(),
        materials: createMaterialsForCategory(catName, expData.materials),
      });
    }, "grants");
  }

  updateGrantExpense(grantId, expId, patch) {
    this.mutate((s) => {
      const g = s.grants.find((x) => x.id === grantId);
      const exp = g?.expenses?.find((e) => e.id === expId);
      if (!exp) return;
      Object.assign(exp, patch);
      // Reverse-sync status to linked personal accounting entry
      if (patch && patch.status !== undefined) {
        const linkedEntry = (s.accounting?.entries || []).find(
          (ae) => ae.linkedGrantExpenseId === expId || (exp.sourceAccountingId && ae.id === exp.sourceAccountingId)
        );
        if (linkedEntry && linkedEntry.type !== "income") {
          linkedEntry.reimburseStatus =
            exp.status === "reimbursed" ? "reimbursed" : exp.status === "reviewing" ? "submitted" : "pending";
        }
      }
    }, "all");
  }

  toggleExpenseMaterial(grantId, expId, materialId) {
    this.mutate((s) => {
      const g = s.grants.find((x) => x.id === grantId);
      const exp = g?.expenses?.find((e) => e.id === expId);
      if (!exp) return;
      const catName = (g.categories || []).find((c) => c.id === exp.categoryId)?.name || "";
      if (!Array.isArray(exp.materials) || !exp.materials.length) {
        exp.materials = createMaterialsForCategory(catName);
      }
      const m = exp.materials.find((x) => x.id === materialId);
      if (m) m.done = !m.done;
    }, "grants");
  }

  deleteGrantExpense(grantId, expId) {
    this.mutate((s) => {
      const g = s.grants.find((x) => x.id === grantId);
      if (g) g.expenses = (g.expenses || []).filter((e) => e.id !== expId);
      for (const ae of s.accounting?.entries || []) {
        if (ae.linkedGrantExpenseId === expId) ae.linkedGrantExpenseId = "";
      }
    }, "all");
  }

  /* ===== Tasks / Projects / Sticky / Bookmarks ===== */
  getProjectById(id) {
    return (this.state.projects || []).find((p) => p.id === id) || null;
  }

  getCategoryById(id) {
    return (this.state.categories || []).find((c) => c.id === id) || null;
  }

  resolveTaskCategory(task) {
    if (task.categoryId) {
      const cat = this.getCategoryById(task.categoryId);
      return cat ? { ...cat, inherited: false } : null;
    }
    if (task.projectId) {
      const proj = this.getProjectById(task.projectId);
      if (proj?.categoryId) {
        const cat = this.getCategoryById(proj.categoryId);
        return cat ? { ...cat, inherited: true } : null;
      }
    }
    return null;
  }

  addTask(data) {
    const task = {
      id: uid("task"),
      title: (data.title || "新任务").trim(),
      status: data.status || "open",
      priority: data.priority || "medium",
      projectId: data.projectId || "",
      categoryId: data.categoryId || "",
      scheduledDate: data.scheduledDate || "",
      dueDate: data.dueDate || "",
      docId: data.docId || "",
      docTitle: data.docTitle || "",
      sourceBlockId: data.sourceBlockId || "",
      notes: data.notes || "",
      pomodoroCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    this.mutate((s) => {
      s.tasks.unshift(task);
    }, "tasks");
    return task;
  }

  updateTask(id, patch) {
    this.mutate((s) => {
      const t = s.tasks.find((item) => item.id === id);
      if (t) Object.assign(t, patch, { updatedAt: Date.now() });
    }, "tasks");
  }

  deleteTask(id) {
    this.mutate((s) => {
      s.tasks = s.tasks.filter((t) => t.id !== id);
      if (s.focus.taskId === id) {
        s.focus.taskId = s.tasks.find((t) => t.status !== "done")?.id || "";
      }
    }, "tasks");
  }

  toggleTaskDone(id) {
    this.mutate((s) => {
      const t = s.tasks.find((item) => item.id === id);
      if (!t) return;
      t.status = t.status === "done" ? "open" : "done";
      t.updatedAt = Date.now();
    }, "tasks");
  }

  getVisibleStickyNotes() {
    return (this.state.stickyNotes || [])
      .filter((n) => !n.archived)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  addStickyNote(data) {
    const visible = this.getVisibleStickyNotes();
    const note = {
      id: uid("note"),
      title: (data.title || "").trim(),
      content: (data.content || "").trim(),
      color: data.color || "cream",
      order: visible.length ? Math.min(...visible.map((n) => n.order ?? 0)) - 1 : 0,
      archived: false,
      updatedAt: Date.now(),
    };
    this.mutate((s) => {
      s.stickyNotes.unshift(note);
    }, "sticky");
    return note;
  }

  updateStickyNote(id, patch) {
    this.mutate((s) => {
      const n = s.stickyNotes.find((item) => item.id === id);
      if (n) Object.assign(n, patch, { updatedAt: Date.now() });
    }, "sticky");
  }

  deleteStickyNote(id) {
    this.mutate((s) => {
      s.stickyNotes = s.stickyNotes.filter((n) => n.id !== id);
    }, "sticky");
  }

  reorderStickyNotes(orderedIds) {
    this.mutate((s) => {
      orderedIds.forEach((id, idx) => {
        const n = s.stickyNotes.find((item) => item.id === id);
        if (n) n.order = idx;
      });
    }, "sticky");
  }

  applyColorTheme(themeKey) {
    const pal = THEME_PALETTES[themeKey] || THEME_PALETTES["kami-ink"];
    this.mutate((s) => {
      s.settings.colorTheme = pal.key;
      s.settings.accentColor = pal.accentColor;
    }, "theme");
  }

  addMilestone(data) {
    const ms = {
      id: uid("ms"),
      title: (data.title || "重要节点").trim(),
      date: data.date || addDaysISO(todayISO(), 30),
      tag: (data.tag || "节点").trim(),
      tone: data.tone || "teal",
      docId: data.docId || "",
      docTitle: data.docTitle || "",
    };
    this.mutate((s) => {
      if (!Array.isArray(s.milestones)) s.milestones = [];
      s.milestones.push(ms);
    }, "overview");
    return ms;
  }

  updateMilestone(id, patch) {
    this.mutate((s) => {
      const m = (s.milestones || []).find((x) => x.id === id);
      if (m) Object.assign(m, patch);
    }, "overview");
  }

  deleteMilestone(id) {
    this.mutate((s) => {
      s.milestones = (s.milestones || []).filter((x) => x.id !== id);
    }, "overview");
  }

  updateCreatorSettings(patch) {
    this.mutate((s) => {
      s.creator = { ...(s.creator || {}), ...patch };
    }, "creator");
  }

  toggleCreatorPublish(docId, channel) {
    if (!docId || !["wechat", "xhs"].includes(channel)) return;
    this.mutate((s) => {
      s.creator = s.creator || { publishStatus: {} };
      s.creator.publishStatus = s.creator.publishStatus || {};
      const cur = s.creator.publishStatus[docId] || { wechat: false, xhs: false };
      cur[channel] = !cur[channel];
      cur.updatedAt = Date.now();
      s.creator.publishStatus[docId] = cur;
    }, "creator");
  }

  togglePinDoc(doc) {
    this.mutate((s) => {
      const idx = s.pinnedDocs.findIndex((p) => p.id === doc.id);
      if (idx >= 0) {
        s.pinnedDocs.splice(idx, 1);
      } else {
        s.pinnedDocs.unshift({
          id: doc.id,
          title: doc.title || doc.content || "未命名文档",
          box: doc.box || "",
          notebookName: doc.notebookName || "",
        });
      }
    }, "bookmarks");
  }

  isModuleHidden(key) {
    return Boolean(this.state.settings?.hiddenModules?.[key]);
  }

  setModuleHidden(key, hidden) {
    this.mutate((s) => {
      s.settings.hiddenModules = { ...(s.settings.hiddenModules || {}), [key]: Boolean(hidden) };
      if (hidden && s.activeWorkspaceTab === key) {
        s.activeWorkspaceTab = "overview";
      }
    }, "all");
  }

  addLiteratureStudyItems({ figures = [], phrases = [] } = {}) {
    this.mutate((s) => {
      s.literatureStudy = s.literatureStudy || { figures: [], phrases: [] };
      if (!Array.isArray(s.literatureStudy.figures)) s.literatureStudy.figures = [];
      if (!Array.isArray(s.literatureStudy.phrases)) s.literatureStudy.phrases = [];
      for (const fig of figures) {
        const key = `${fig.paperTitle || ""}|${fig.caption || ""}|${fig.page || ""}`;
        const idx = s.literatureStudy.figures.findIndex(
          (x) => `${x.paperTitle || ""}|${x.caption || ""}|${x.page || ""}` === key
        );
        const item = { id: fig.id || uid("fig"), addedAt: Date.now(), ...fig };
        if (idx >= 0) s.literatureStudy.figures[idx] = item;
        else s.literatureStudy.figures.unshift(item);
      }
      for (const ph of phrases) {
        const norm = String(ph.sentence || "").trim().slice(0, 64);
        if (!norm) continue;
        const exists = s.literatureStudy.phrases.some((x) => String(x.sentence || "").trim().slice(0, 64) === norm);
        if (!exists) {
          s.literatureStudy.phrases.unshift({ id: ph.id || uid("phr"), addedAt: Date.now(), ...ph });
        }
      }
      s.literatureStudy.figures = s.literatureStudy.figures.slice(0, 120);
      s.literatureStudy.phrases = s.literatureStudy.phrases.slice(0, 200);
    }, "literature");
  }

  removeStudyFigure(id) {
    this.mutate((s) => {
      if (!s.literatureStudy?.figures) return;
      s.literatureStudy.figures = s.literatureStudy.figures.filter((f) => f.id !== id);
    }, "literature");
  }

  removeStudyPhrase(id) {
    this.mutate((s) => {
      if (!s.literatureStudy?.phrases) return;
      s.literatureStudy.phrases = s.literatureStudy.phrases.filter((p) => p.id !== id);
    }, "literature");
  }

  /* ===== Proposal Writing & Category Prompt Library CRUD ===== */
  getProposalsSummary() {
    const proposals = this.state.proposals || [];
    const categories = this.state.proposalCategories || [];
    const active = proposals.filter((p) => p.stage !== "funded");
    const totalPrompts = categories.reduce((sum, c) => sum + (c.prompts?.length || 0), 0);
    let totalSections = 0;
    let doneSections = 0;
    for (const p of proposals) {
      for (const sec of p.sections || []) {
        totalSections++;
        if (sec.status === "done") doneSections++;
      }
    }
    const today = todayISO();
    const upcoming = active
      .filter((p) => p.deadline && p.deadline >= today)
      .sort((a, b) => a.deadline.localeCompare(b.deadline))[0] || null;
    return {
      totalProposals: proposals.length,
      activeCount: active.length,
      categoryCount: categories.length,
      totalPrompts,
      totalSections,
      doneSections,
      nearestDeadline: upcoming,
    };
  }

  addProposalCategory(data = {}) {
    const cat = {
      id: uid("pcat"),
      name: String(data.name || "新课题类别").trim().slice(0, 28),
      shortName: String(data.shortName || data.name || "新类别").trim().slice(0, 8),
      color: data.color || "#c96442",
      fundLevel: String(data.fundLevel || "省部级").trim(),
      redlines: Array.isArray(data.redlines)
        ? data.redlines.map((x) => String(x).trim()).filter(Boolean)
        : String(data.redlines || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean),
      prompts: Array.isArray(data.prompts) && data.prompts.length
        ? data.prompts
        : [
            {
              id: uid("pp"),
              sectionName: "核心立项论证",
              wordLimit: 1500,
              roleTag: "主干写作",
              skeleton: "背景定位 → 现实痛点 → 研究问题 → 理论与方法闭环 → 预期产出。",
              prompt: "请围绕课题《{{题目}}》撰写本节论证：\n- 研究对象：{{研究对象}}\n- 核心困境：{{核心困境}}\n- 理论与方法：{{理论基础}}｜{{研究方法}}\n- {{字数限制}}",
              checklist: "逻辑递进；避免空话；紧扣本类课题评审重点",
            },
          ],
    };
    this.mutate((s) => {
      if (!Array.isArray(s.proposalCategories)) s.proposalCategories = [];
      s.proposalCategories.push(cat);
    }, "proposals");
    return cat;
  }

  updateProposalCategory(id, patch = {}) {
    this.mutate((s) => {
      const cat = (s.proposalCategories || []).find((c) => c.id === id);
      if (!cat) return;
      if (patch.name !== undefined) cat.name = String(patch.name || cat.name).trim().slice(0, 28);
      if (patch.shortName !== undefined) cat.shortName = String(patch.shortName || cat.shortName).trim().slice(0, 8);
      if (patch.color !== undefined) cat.color = patch.color;
      if (patch.fundLevel !== undefined) cat.fundLevel = String(patch.fundLevel || "").trim();
      if (patch.redlines !== undefined) {
        cat.redlines = Array.isArray(patch.redlines)
          ? patch.redlines.map((x) => String(x).trim()).filter(Boolean)
          : String(patch.redlines || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      }
    }, "proposals");
  }

  deleteProposalCategory(id) {
    this.mutate((s) => {
      if ((s.proposalCategories || []).length <= 1) return;
      s.proposalCategories = (s.proposalCategories || []).filter((c) => c.id !== id);
    }, "proposals");
  }

  addCategoryPrompt(categoryId, data = {}) {
    const item = {
      id: uid("pp"),
      sectionName: String(data.sectionName || "新写作章节").trim().slice(0, 40),
      wordLimit: Math.max(0, Math.round(Number(data.wordLimit) || 0)),
      roleTag: String(data.roleTag || "章节写作").trim().slice(0, 12),
      skeleton: String(data.skeleton || "").trim(),
      prompt: String(data.prompt || "").trim(),
      checklist: String(data.checklist || "").trim(),
    };
    this.mutate((s) => {
      const cat = (s.proposalCategories || []).find((c) => c.id === categoryId);
      if (!cat) return;
      if (!Array.isArray(cat.prompts)) cat.prompts = [];
      cat.prompts.push(item);
    }, "proposals");
    return item;
  }

  updateCategoryPrompt(categoryId, promptId, patch = {}) {
    this.mutate((s) => {
      const cat = (s.proposalCategories || []).find((c) => c.id === categoryId);
      const item = cat?.prompts?.find((p) => p.id === promptId);
      if (!item) return;
      if (patch.sectionName !== undefined) item.sectionName = String(patch.sectionName || item.sectionName).trim().slice(0, 40);
      if (patch.wordLimit !== undefined) item.wordLimit = Math.max(0, Math.round(Number(patch.wordLimit) || 0));
      if (patch.roleTag !== undefined) item.roleTag = String(patch.roleTag || "").trim().slice(0, 12);
      if (patch.skeleton !== undefined) item.skeleton = String(patch.skeleton || "").trim();
      if (patch.prompt !== undefined) item.prompt = String(patch.prompt || "").trim();
      if (patch.checklist !== undefined) item.checklist = String(patch.checklist || "").trim();
    }, "proposals");
  }

  deleteCategoryPrompt(categoryId, promptId) {
    this.mutate((s) => {
      const cat = (s.proposalCategories || []).find((c) => c.id === categoryId);
      if (!cat || !Array.isArray(cat.prompts)) return;
      cat.prompts = cat.prompts.filter((p) => p.id !== promptId);
    }, "proposals");
  }

  addProposal(data = {}) {
    const categories = this.state.proposalCategories || [];
    const cat = categories.find((c) => c.id === data.categoryId) || categories[0];
    const now = Date.now();
    const sections = (cat?.prompts || []).map((p, idx) => ({
      id: uid("psec"),
      promptId: p.id,
      title: p.sectionName,
      wordLimit: p.wordLimit || 0,
      status: "todo",
      draft: "",
      docId: "",
      docTitle: "",
      updatedAt: now - idx,
    }));
    const proposal = {
      id: uid("prop"),
      title: String(data.title || "未命名新课题").trim(),
      categoryId: cat?.id || "",
      year: String(data.year || new Date().getFullYear()),
      stage: data.stage || "topic",
      deadline: data.deadline || "",
      notebookId: data.notebookId || "",
      notebookName: data.notebookName || "",
      rootDocId: data.rootDocId || "",
      rootDocTitle: data.rootDocTitle || "",
      linkedGrantId: data.linkedGrantId || "",
      elements: {
        target: String(data.elements?.target || "").trim(),
        problem: String(data.elements?.problem || "").trim(),
        theory: String(data.elements?.theory || "").trim(),
        method: String(data.elements?.method || "").trim(),
        dataContext: String(data.elements?.dataContext || "").trim(),
        output: String(data.elements?.output || "").trim(),
      },
      sections,
      createdAt: now,
      updatedAt: now,
    };
    this.mutate((s) => {
      if (!Array.isArray(s.proposals)) s.proposals = [];
      s.proposals.unshift(proposal);
    }, "proposals");
    return proposal;
  }

  updateProposal(id, patch = {}) {
    this.mutate((s) => {
      const target = (s.proposals || []).find((p) => p.id === id);
      if (!target) return;
      if (patch.elements) {
        target.elements = { ...(target.elements || {}), ...patch.elements };
      }
      const { elements, ...rest } = patch;
      Object.assign(target, rest, { updatedAt: Date.now() });
    }, "proposals");
  }

  deleteProposal(id) {
    this.mutate((s) => {
      s.proposals = (s.proposals || []).filter((p) => p.id !== id);
    }, "proposals");
  }

  addProposalSection(proposalId, data = {}) {
    const sec = {
      id: uid("psec"),
      promptId: data.promptId || "",
      title: String(data.title || "新增写作章节").trim().slice(0, 48),
      wordLimit: Math.max(0, Math.round(Number(data.wordLimit) || 0)),
      status: "todo",
      draft: String(data.draft || ""),
      prevDraft: "",
      annotations: [],
      docId: "",
      docTitle: "",
      updatedAt: Date.now(),
    };
    this.mutate((s) => {
      const p = (s.proposals || []).find((x) => x.id === proposalId);
      if (!p) return;
      if (!Array.isArray(p.sections)) p.sections = [];
      p.sections.push(sec);
      p.updatedAt = Date.now();
    }, "proposals");
    return sec;
  }

  updateProposalSection(proposalId, sectionId, patch = {}) {
    this.mutate((s) => {
      const p = (s.proposals || []).find((x) => x.id === proposalId);
      const sec = p?.sections?.find((x) => x.id === sectionId);
      if (!sec) return;
      Object.assign(sec, patch, { updatedAt: Date.now() });
      p.updatedAt = Date.now();
    }, "proposals");
  }

  deleteProposalSection(proposalId, sectionId) {
    this.mutate((s) => {
      const p = (s.proposals || []).find((x) => x.id === proposalId);
      if (!p || !Array.isArray(p.sections)) return;
      p.sections = p.sections.filter((x) => x.id !== sectionId);
      p.updatedAt = Date.now();
    }, "proposals");
  }

  applySectionDraftWithBackup(proposalId, sectionId, nextDraft) {
    this.mutate((s) => {
      const p = (s.proposals || []).find((x) => x.id === proposalId);
      const sec = p?.sections?.find((x) => x.id === sectionId);
      if (!sec) return;
      if (sec.draft && sec.draft !== nextDraft) {
        sec.prevDraft = sec.draft;
      }
      sec.draft = String(nextDraft || "");
      if (sec.draft.trim() && sec.status === "todo") sec.status = "writing";
      sec.updatedAt = Date.now();
      p.updatedAt = Date.now();
    }, "proposals");
  }

  undoSectionDraft(proposalId, sectionId) {
    let restored = false;
    this.mutate((s) => {
      const p = (s.proposals || []).find((x) => x.id === proposalId);
      const sec = p?.sections?.find((x) => x.id === sectionId);
      if (!sec || !sec.prevDraft) return;
      const cur = sec.draft || "";
      sec.draft = sec.prevDraft;
      sec.prevDraft = cur;
      sec.updatedAt = Date.now();
      p.updatedAt = Date.now();
      restored = true;
    }, "proposals");
    return restored;
  }

  addSectionAnnotation(proposalId, sectionId, data = {}) {
    const ann = {
      id: uid("pann"),
      quote: String(data.quote || "").trim().slice(0, 180),
      comment: String(data.comment || "").trim(),
      tone: ["issue", "evidence", "polish", "keep"].includes(data.tone) ? data.tone : "issue",
      resolved: false,
      createdAt: Date.now(),
    };
    if (!ann.comment && !ann.quote) return null;
    this.mutate((s) => {
      const p = (s.proposals || []).find((x) => x.id === proposalId);
      const sec = p?.sections?.find((x) => x.id === sectionId);
      if (!sec) return;
      if (!Array.isArray(sec.annotations)) sec.annotations = [];
      sec.annotations.unshift(ann);
      sec.updatedAt = Date.now();
      p.updatedAt = Date.now();
    }, "proposals");
    return ann;
  }

  updateSectionAnnotation(proposalId, sectionId, annId, patch = {}) {
    this.mutate((s) => {
      const p = (s.proposals || []).find((x) => x.id === proposalId);
      const sec = p?.sections?.find((x) => x.id === sectionId);
      const ann = sec?.annotations?.find((a) => a.id === annId);
      if (!ann) return;
      Object.assign(ann, patch);
      p.updatedAt = Date.now();
    }, "proposals");
  }

  deleteSectionAnnotation(proposalId, sectionId, annId) {
    this.mutate((s) => {
      const p = (s.proposals || []).find((x) => x.id === proposalId);
      const sec = p?.sections?.find((x) => x.id === sectionId);
      if (!sec || !Array.isArray(sec.annotations)) return;
      sec.annotations = sec.annotations.filter((a) => a.id !== annId);
      p.updatedAt = Date.now();
    }, "proposals");
  }

  /* One-Click Lifecycle Bridge: Promote a Funded Proposal straight into Research Grants (科研经费)! */
  promoteProposalToGrant(proposalId, { totalBudget = 100000, code = "", startDate = todayISO(), endDate = addDaysISO(todayISO(), 730) } = {}) {
    const proposal = (this.state.proposals || []).find((p) => p.id === proposalId);
    if (!proposal) return null;
    const cat = (this.state.proposalCategories || []).find((c) => c.id === proposal.categoryId);
    const budget = Math.max(1000, Number(totalBudget) || 100000);
    const categories = DEFAULT_GRANT_BUDGET_CATS.map((name, idx) => {
      const ratios = [0.22, 0.25, 0.16, 0.14, 0.13, 0.1];
      return { id: uid("gcat"), name, allocated: Math.round(budget * (ratios[idx] || 0.1)) };
    });
    const archives = createDefaultGrantArchives();
    if (proposal.rootDocId && archives[0]) {
      archives[0].docId = proposal.rootDocId;
      archives[0].docTitle = proposal.rootDocTitle || proposal.title;
      archives[0].done = true;
    }
    const grant = {
      id: uid("grant"),
      name: proposal.title,
      code: String(code || `${cat?.shortName || "基金"}-${proposal.year || new Date().getFullYear()}`).trim(),
      source: cat?.name || "科研基金项目",
      totalBudget: budget,
      startDate,
      endDate,
      status: "active",
      proposalId: proposal.id,
      categories,
      expenses: [],
      archives,
    };
    this.mutate((s) => {
      s.grants.unshift(grant);
      const target = (s.proposals || []).find((p) => p.id === proposalId);
      if (target) {
        target.stage = "funded";
        target.linkedGrantId = grant.id;
        target.updatedAt = Date.now();
      }
    }, "all");
    return grant;
  }

  buildShareTemplateState() {
    const clean = createDefaultState();
    const cur = this.state.settings || {};
    clean.seededSample = false;
    clean.tasks = [];
    clean.projects = [];
    clean.stickyNotes = [];
    clean.milestones = [];
    clean.accounting.entries = [];
    clean.receivables = [];
    clean.grants = [];
    clean.proposals = [];
    clean.proposalCategories = structuredClone(this.state.proposalCategories || createDefaultProposalCategories());
    clean.pinnedDocs = [];
    clean.literatureStudy = { figures: [], phrases: [] };
    clean.settings = {
      ...clean.settings,
      title: cur.title || "我的工作台",
      tabTitle: cur.tabTitle || "我的工作台",
      themePreset: cur.themePreset || "kami",
      colorTheme: cur.colorTheme || "kami-ink",
      fontProfile: cur.fontProfile || "ying-crisp",
      colorMode: cur.colorMode || "auto",
      accentColor: cur.accentColor || "#c96442",
      sidebarCollapsed: Boolean(cur.sidebarCollapsed),
      showFloatingReturnBtn: cur.showFloatingReturnBtn !== false,
      hiddenModules: { ...(cur.hiddenModules || {}) },
      focusDurationMin: cur.focusDurationMin || 25,
      breakDurationMin: cur.breakDurationMin || 5,
      ai: { ...clean.settings.ai, apiKey: "", providerConfigs: {} },
    };
    clean.creator = {
      ...clean.creator,
      wechatMp: { appId: "", appSecret: "", defaultAuthor: "", defaultCoverPath: "", defaultDigest: "" },
    };
    return clean;
  }

  clearSampleData() {
    this.mutate((s) => {
      s.tasks = [];
      s.projects = [];
      s.stickyNotes = [];
      s.accounting.entries = [];
      s.receivables = [];
      s.grants = [];
      s.proposals = (s.proposals || []).filter((p) => !String(p.id || "").startsWith("prop-demo-"));
      s.seededSample = false;
      s.focus.taskId = "";
    }, "all");
  }
}
