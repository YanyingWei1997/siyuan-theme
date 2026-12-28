import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const runtime = require("../index.js");

test("date helpers compute offsets, overdue, and Monday-first calendar grid", () => {
  assert.equal(runtime.diffDaysISO("2026-12-18", "2026-12-20"), 2);
  assert.equal(runtime.addDaysISO("2026-12-18", 3), "2026-12-21");

  const grid = runtime.buildMonthGrid(2026, 11);
  assert.ok(grid.length === 35 || grid.length === 42);
  assert.equal(grid[0].weekdayShort, "周一");

  assert.equal(runtime.isTaskOverdue({ status: "open", dueDate: "2026-12-10" }, "2026-12-18"), true);
  assert.equal(runtime.isTaskToday({ status: "open", scheduledDate: "2026-12-18" }, "2026-12-18"), true);
});

test("WorkbenchStore manages Accounting, Receivables, Research Grants, Tasks, and Presets", async () => {
  const mem = {};
  const fakeBridge = {
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();

  // Personal Accounting
  const beforeAcc = store.getMonthlyAccountingSummary();
  store.addAccountingEntry({ type: "expense", amount: 100, category: "餐饮美食", account: "微信", date: `${beforeAcc.ym}-18`, note: "测试晚餐" });
  const afterAcc = store.getMonthlyAccountingSummary();
  assert.equal(afterAcc.expense, beforeAcc.expense + 100);

  // Project Receivables & installment collection toggle
  const beforeRec = store.getReceivablesSummary();
  assert.ok(beforeRec.totalContract > 0);
  const firstRec = store.state.receivables[0];
  const pendingInst = firstRec.installments.find((i) => i.status === "pending");
  store.toggleInstallmentPaid(firstRec.id, pendingInst.id);
  const afterRec = store.getReceivablesSummary();
  assert.equal(afterRec.totalPaid, beforeRec.totalPaid + pendingInst.amount);

  // Research Grants & expense tracking
  const beforeGrants = store.getGrantsSummary();
  const firstGrant = store.state.grants[0];
  store.addGrantExpense(firstGrant.id, { categoryId: firstGrant.categories[0].id, title: "测试差旅", amount: 500, status: "pending" });
  const afterGrants = store.getGrantsSummary();
  assert.equal(afterGrants.totalSpent, beforeGrants.totalSpent + 500);

  // Pure Kami default & navigation back-stack
  assert.equal(store.state.settings.fontProfile, "ying-crisp");
  assert.equal(store.state.settings.themePreset, "kami");
  assert.equal(store.state.settings.wallpaperMode, "kami-paper");

  store.setWorkspaceTab("accounting");
  store.setWorkspaceTab("receivables");
  assert.equal(store.getPreviousTabLabel(), "个人记账");
  assert.equal(store.goBackTab(), true);
  assert.equal(store.state.activeWorkspaceTab, "accounting");
  assert.equal(store.getPreviousTabLabel(), "首页");
  assert.equal(store.goBackTab(), true);
  assert.equal(store.state.activeWorkspaceTab, "overview");
  assert.equal(store.goBackTab(), false);

  // Clear sample data wipes all business sample records cleanly
  store.clearSampleData();
  assert.equal(store.state.tasks.length, 0);
  assert.equal(store.state.accounting.entries.length, 0);
  assert.equal(store.state.receivables.length, 0);
  assert.equal(store.state.grants.length, 0);
});

test("SiYuanBridge queries mock literature docs with parsed custom-lit-* IAL attributes", async () => {
  const bridge = new runtime.SiYuanBridge(null, null);
  const nbs = await bridge.lsNotebooks();
  const litDocs = await bridge.queryLiteratureDocs(nbs[0].id);
  assert.ok(litDocs.length >= 3);
  assert.equal(litDocs[0].journal, "经济研究");
  assert.equal(litDocs[0].status, "reading");

  await bridge.setBlockAttrs(litDocs[0].id, { "custom-lit-status": "done" });
  const updated = await bridge.queryLiteratureDocs(nbs[0].id);
  assert.equal(updated[0].status, "done");
});

test("SiYuanBridge creates and reuses a dedicated Daily Note notebook instead of polluting existing folders", async () => {
  const bridge = new runtime.SiYuanBridge(null, null);
  const initialNbs = await bridge.lsNotebooks();
  const initialIds = new Set(initialNbs.map((n) => n.id));

  // First call creates a dedicated Daily Note notebook
  const nb1 = await bridge.ensureDailyNoteNotebook("");
  assert.equal(nb1.name, "Daily Note");
  assert.equal(nb1.created, true);
  assert.equal(initialIds.has(nb1.id), false);

  // Second call reuses the exact same notebook (no duplicate)
  const nb2 = await bridge.ensureDailyNoteNotebook("");
  assert.equal(nb2.id, nb1.id);
  assert.equal(nb2.created, false);

  // Creating a daily note stores it inside the dedicated Daily Note notebook at /YYYY/MM/YYYY-MM-DD
  let boundId = "";
  const docId = await bridge.openOrCreateDailyNote("", "2026-12-25", { onBoundNotebook: (id) => { boundId = id; } });
  assert.ok(docId);
  assert.equal(boundId, nb1.id);
  const createdDoc = bridge.mock.docs.find((d) => d.id === docId);
  assert.equal(createdDoc.box, nb1.id);
  assert.equal(createdDoc.hpath, "/2026/12/2026-12-25");
});

test("createSiYuanPluginClass instantiates cleanly against mock SiYuan API", () => {
  const registered = { icons: 0, tabs: 0, commands: 0 };
  class MockPlugin {
    constructor() {
      this.name = "siyuan-plugin-carrot-home";
      this.app = {};
      this.isMobile = false;
    }
    addIcons() { registered.icons++; }
    addTab() { registered.tabs++; }
    addCommand() { registered.commands++; }
    addTopBar() {}
    async loadData() { return null; }
  }
  const PluginCls = runtime.createSiYuanPluginClass({
    Plugin: MockPlugin,
    openTab: () => {},
    showMessage: () => {},
    fetchSyncPost: async () => ({ code: 0, data: null }),
  });
  const inst = new PluginCls();
  inst.onload();
  assert.equal(registered.icons, 1);
  assert.equal(registered.tabs, 1);
  assert.equal(registered.commands, 1);
  // Existing mounted home tab should focus instead of creating duplicates
  let clicked = 0;
  let openedNew = 0;
  const fakeHead = { isConnected: true, classList: { contains: () => false }, click: () => { clicked++; } };
  inst.homeTabEntries.add({ tabModel: { tab: { headElement: fakeHead } }, wb: null, element: null });
  inst.openHomeTab();
  assert.equal(clicked, 1);
  assert.equal(openedNew, 0);
  inst.onunload();
});

test("AIEngine local Chinese NLP fallback parses accounting batches, literature, grants, receivables, tasks, and omnibox routing", async () => {
  const mem = {};
  const fakeBridge = {
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
    forwardProxy: async () => null,
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();
  // Ensure no API key so fallback runs deterministically offline
  store.state.settings.ai.apiKey = "";
  const ai = new runtime.AIEngine(fakeBridge, store);

  // 1. Multi-entry personal accounting batch
  const accRes = await ai.parseAccounting("午饭牛肉面 38 微信，咖啡 22.5 支付宝，收到审稿费 300 银行卡");
  assert.equal(accRes.source, "local");
  assert.equal(accRes.items.length, 3);
  assert.equal(accRes.items[0].amount, 38);
  assert.equal(accRes.items[0].account, "微信");
  assert.equal(accRes.items[0].category, "餐饮美食");
  assert.equal(accRes.items[1].amount, 22.5);
  assert.equal(accRes.items[1].account, "支付宝");
  assert.equal(accRes.items[2].type, "income");
  assert.equal(accRes.items[2].amount, 300);

  // 2. Literature citation parsing (Chinese GB/T 7714 & BibTeX)
  const litZh = (await ai.parseLiterature("王永钦, 董雯. 机器人的兴起如何影响中国劳动力市场?——来自制造业上市公司的证据[J]. 经济研究, 2020(10): 159-175. 使用工具变量与双重差分识别机制。")).data;
  assert.ok(litZh.title.includes("机器人的兴起"));
  assert.equal(litZh.year, "2020");
  assert.ok(litZh.journal.includes("经济研究"));
  assert.ok(litZh.method.includes("双重差分") && litZh.method.includes("工具变量"));

  const litBib = (await ai.parseLiterature("@article{acemoglu2020, title={Robots and Jobs: Evidence from US Labor Markets}, author={Acemoglu, Daron and Restrepo, Pascual}, journal={Journal of Political Economy}, year={2020}}")).data;
  assert.equal(litBib.title, "Robots and Jobs: Evidence from US Labor Markets");
  assert.equal(litBib.journal, "Journal of Political Economy");
  assert.equal(litBib.year, "2020");

  // 3. Grant expense parsing matches existing grant & budget category
  const grantExp = (await ai.parseGrantExpense("省哲社 深圳调研高铁票 568元 差旅")).data;
  assert.equal(grantExp.amount, 568);
  assert.ok(grantExp.grantId);
  assert.ok(grantExp.categoryId);

  // 4. Receivable contract parsing with 万 and % split
  const rec = (await ai.parseReceivable("与华南智造科技签约 MES 诊断项目，合同额 12 万，首付 40%、中期 30%、尾款 30%")).data;
  assert.equal(rec.totalAmount, 120000);
  assert.equal(rec.installments.length, 3);
  assert.equal(rec.installments[0].amount, 48000);
  assert.equal(rec.installments[1].amount, 36000);
  assert.equal(rec.installments[2].amount, 36000);

  // 5. Task parsing with priority & date
  const task = (await ai.parseTask("明天前完成期末试卷排版打印 高优先")).data;
  assert.equal(task.priority, "high");
  assert.ok(task.dueDate);
  assert.ok(task.title.includes("期末试卷"));

  // 6. Omnibox auto-routing
  const omniAcc = await ai.parseOmnibox("晚饭烧烤 86 微信");
  assert.equal(omniAcc.module, "accounting");
  const omniGrant = await ai.parseOmnibox("国社科差旅报销 1240元");
  assert.equal(omniGrant.module, "grant_expense");
  const omniTask = await ai.parseOmnibox("后天前提交审稿意见 紧急");
  assert.equal(omniTask.module, "task");
});

test("Grant compliance system provides voucher checklists, lifecycle archives, red-line checks, and SiYuan archive markdown", async () => {
  const mem = {};
  const fakeBridge = {
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();

  // 1. Sample grants hydrate with full-lifecycle archives & expense materials
  const g1 = store.state.grants[0];
  assert.ok(g1.archives.length >= 10);
  const arcBefore = runtime.getGrantArchiveStats(g1);
  assert.ok(arcBefore.reqDone >= 3);
  store.toggleGrantArchiveDone(g1.id, arcBefore.missingReq[0].id);
  const arcAfter = runtime.getGrantArchiveStats(store.state.grants[0]);
  assert.equal(arcAfter.reqDone, arcBefore.reqDone + 1);

  // 2. Category material templates & auto-tick from pasted receipt text
  const travelMats = runtime.createMaterialsForCategory("差旅调研费");
  assert.ok(travelMats.length >= 5);
  const ticked = runtime.autoTickMaterialsFromText(travelMats, "已有高铁票、住宿电子发票和公务卡刷卡记录");
  assert.equal(ticked.find((m) => m.key === "transport").done, true);
  assert.equal(ticked.find((m) => m.key === "hotel").done, true);
  assert.equal(ticked.find((m) => m.key === "payment").done, true);
  assert.equal(ticked.find((m) => m.key === "approval").done, false);

  // 3. Compliance red-line & budget & period checks
  const badExpense = {
    id: "test-bad",
    categoryId: g1.categories[0].id,
    title: "调研购买烟酒礼品与景点门票",
    amount: 99999,
    date: "2020-01-01",
    status: "reviewing",
    materials: travelMats,
  };
  const warns = runtime.evaluateExpenseCompliance(badExpense, g1, "差旅调研费");
  assert.ok(warns.some((w) => w.code === "forbidden" && w.level === "error"));
  assert.ok(warns.some((w) => w.code === "before_start" && w.level === "error"));
  assert.ok(warns.some((w) => w.code === "total_over" && w.level === "error"));
  assert.ok(warns.some((w) => w.code === "missing_docs" && w.level === "warn"));

  // 4. Standardized SiYuan archive markdown generation
  const md = runtime.buildExpenseArchiveMarkdown(g1, g1.expenses[3], "劳务与专家咨询");
  assert.ok(md.includes("佐证材料核对清单"));
  assert.ok(md.includes("- [ ]"));
  assert.ok(md.includes("合规自检与制度提醒"));
});

test("SiYuanBridge queryNotebooksOverview aggregates doc counts & recent previews, and store persists shelf customization", async () => {
  const bridge = new runtime.SiYuanBridge(null, null);
  const overview = await bridge.queryNotebooksOverview(3);
  assert.ok(overview.length >= 5);
  const litNb = overview.find((n) => n.name === "参考论文阅读笔记");
  assert.ok(litNb);
  assert.ok(litNb.docCount >= 4);
  assert.equal(litNb.recentDocs.length, 3);
  assert.ok(litNb.lastUpdated);

  const mem = {};
  const fakeBridge = {
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();
  assert.equal(store.state.settings.notebookShelf.viewMode, "cards");
  store.setNotebookShelfMode("covers");
  assert.equal(store.state.settings.notebookShelf.viewMode, "covers");
  store.updateNotebookMeta(litNb.id, { palette: "amber", subtitle: "精读文献核心库", pinned: true });
  assert.equal(store.state.settings.notebookShelf.customMeta[litNb.id].palette, "amber");
  assert.equal(store.state.settings.notebookShelf.customMeta[litNb.id].pinned, true);

  // Nested folder tree builder for inline Notebook Workspace
  const pyDocs = await bridge.queryNotebookDocs("demo-nb-course", "", 100);
  const pyTree = runtime.buildNotebookFolderTree(pyDocs);
  assert.equal(pyTree.children.filter((c) => c.isFolder).length, 2);
  const lecNode = runtime.findTreeNodeByHpath(pyTree, "/课件讲义");
  assert.equal(lecNode.name, "课件讲义");
  assert.equal(lecNode.children.length, 2);

  // Parent document that ALSO has child documents
  const paperDocs = await bridge.queryNotebookDocs("demo-nb-paper", "", 100);
  const paperTree = runtime.buildNotebookFolderTree(paperDocs);
  const parentDocFolder = runtime.findTreeNodeByHpath(paperTree, "/商业银行数字化转型对信贷结构的影响研究");
  assert.equal(parentDocFolder.isFolder, true);
  assert.ok(parentDocFolder.doc);
  assert.equal(parentDocFolder.children.length, 2);

  // Cockpit sidebar collapse & 4-in-1 utility dock tab persistence
  assert.equal(store.state.settings.sidebarCollapsed, false);
  assert.equal(store.state.settings.overviewUtilityTab, "calendar");
  store.mutate((st) => {
    st.settings.sidebarCollapsed = true;
    st.settings.overviewUtilityTab = "sticky";
  }, "settings");
  await store.saveNow();
  const reloaded = new runtime.WorkbenchStore(fakeBridge);
  await reloaded.init();
  assert.equal(reloaded.state.settings.sidebarCollapsed, true);
  assert.equal(reloaded.state.settings.overviewUtilityTab, "sticky");
});

test("Dual high-contrast themes, crisp font migration, milestones CRUD, scene templates, and Daily Note digest append", async () => {
  const mem = {
    "state.json": {
      version: 3,
      settings: { fontProfile: "ying", accentColor: "#5f8474" },
    },
  };
  const fakeBridge = {
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();

  // v3 -> v4 migration upgrades thin WenKai & pale sage cleanly
  assert.equal(store.state.settings.fontProfile, "ying-crisp");
  assert.equal(store.state.settings.colorTheme, "kami-ink");
  assert.equal(store.state.settings.accentColor, "#c96442");
  assert.ok(store.state.milestones.length >= 3);

  // Switch theme palette to 暖米靛蓝
  store.applyColorTheme("ying-brand");
  assert.equal(store.state.settings.colorTheme, "ying-brand");
  assert.equal(store.state.settings.accentColor, "#065279");

  // Milestones add / update / delete
  const added = store.addMilestone({ title: "测试重要节点", date: "2027-03-01", tag: "申博", tone: "indigo", docId: "doc-1", docTitle: "招生咨询" });
  assert.ok(store.state.milestones.some((m) => m.id === added.id && m.docId === "doc-1"));
  store.updateMilestone(added.id, { title: "测试节点已更新" });
  assert.equal(store.state.milestones.find((m) => m.id === added.id).title, "测试节点已更新");
  store.deleteMilestone(added.id);
  assert.equal(store.state.milestones.some((m) => m.id === added.id), false);

  // Scene templates cover teaching, literature, paper/comp, column, grant, blank
  assert.ok(runtime.SCENE_TEMPLATES.some((t) => t.key === "teaching"));
  assert.ok(runtime.SCENE_TEMPLATES.some((t) => t.key === "paper_comp"));
  assert.ok(runtime.SCENE_TEMPLATES.some((t) => t.key === "column"));

  // Daily digest markdown & non-overwrite append into dedicated Daily Note
  const bridge = new runtime.SiYuanBridge(null, null);
  const today = runtime.formatISODate(new Date());
  const todayDocs = await bridge.queryTodayModifiedDocs(today, 5, "");
  assert.ok(todayDocs.length >= 1);
  const md = runtime.buildDailyDigestMarkdown({ dateISO: today, store, todayDocs, reflection: "明天优先完成期末试卷" });
  assert.ok(md.includes("工作台每日复盘"));
  assert.ok(md.includes("明天优先完成期末试卷"));
  assert.ok(md.includes("(("));

  const id1 = await bridge.appendToDailyNote("", today, md);
  const id2 = await bridge.appendToDailyNote("", today, "## 追加第二条");
  assert.equal(id1, id2);
  assert.equal(bridge.mock.dailyNotes[today].appended.length, 2);
});

test("Creator Studio cleans SiYuan MD, paginates Xiaohongshu deck, renders inline WeChat HTML, and builds valid ZIP", async () => {
  const dirtyMd = `---\ntitle: demo\n---\n# 【实证笔记】DID 平行趋势检验避坑指南\n{: id="20261222-aaa" updated="20261222"}\n\n> 先看事件研究法图示，再谈统计显著性。\n\n## 一、常见误区\n- 只汇报事前联合 F 检验，不画置信区间\n- 把参考 [经济研究](https://example.com/er) 当成唯一口径\n\n## 二、实操代码\n\`\`\`python\nprint("event study")\n\`\`\`\n\n关联文档：((20261201120000-abc "稳健性检验笔记"))`;

  const cleaned = runtime.cleanSiYuanMarkdown(dirtyMd);
  assert.equal(cleaned.includes('{: id='), false);
  assert.ok(cleaned.includes("稳健性检验笔记"));

  const deck = runtime.parseMarkdownToXhsDeck("【实证笔记】DID 平行趋势检验避坑指南", dirtyMd);
  assert.ok(deck.cards.length >= 4 && deck.cards.length <= 18);
  assert.equal(deck.cards[0].type, "cover");
  assert.equal(deck.cards[deck.cards.length - 1].type, "outro");
  assert.ok(deck.hashtags.length >= 4);
  assert.ok(deck.xhsCaption.includes("#"));

  // Inline WeChat HTML includes footnote reference & macOS code panel
  const wxHtml = runtime.renderWeChatHtml("DID 平行趋势检验避坑指南", dirtyMd, { themeKey: "ying-brand", authorName: "创作者" });
  assert.ok(wxHtml.includes("style="));
  assert.ok(wxHtml.includes("参考链接"));
  assert.ok(wxHtml.includes("https://example.com/er"));
  assert.ok(wxHtml.includes("#1a1b26"));

  // Pure-JS PKZIP builder produces valid magic signatures (LFH + CDH + EOCD)
  const sampleBytes = new TextEncoder().encode("hello png bytes");
  const zipBytes = runtime.buildZipBytes([
    { name: "01_封面.png", bytes: sampleBytes },
    { name: "配文.txt", bytes: new TextEncoder().encode("test caption") },
  ]);
  assert.equal(zipBytes[0], 0x50); // 'P'
  assert.equal(zipBytes[1], 0x4b); // 'K'
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);
  assert.ok(zipBytes.length > 100);

  // Store publish tracker & AI local fallback
  const mem = {};
  const fakeBridge = {
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();
  store.toggleCreatorPublish("doc-123", "wechat");
  assert.equal(store.state.creator.publishStatus["doc-123"].wechat, true);
  assert.equal(store.state.creator.publishStatus["doc-123"].xhs, false);

  const ai = new runtime.AIEngine(fakeBridge, store);
  const adapted = await ai.adaptForXiaohongshu("中介效应", dirtyMd);
  assert.equal(adapted.source, "local");
  assert.ok(adapted.deck.cards.length >= 4);

  // SiYuanBridge removeDoc safely deletes target doc (and nested child docs in mock mode)
  const delBridge = new runtime.SiYuanBridge(null, null);
  const beforeCnt = delBridge.mock.docs.length;
  const leaf = delBridge.mock.docs.find((d) => d.hpath.includes("/课件讲义/"));
  assert.ok(leaf);
  const removed = await delBridge.removeDoc(leaf);
  assert.equal(removed, true);
  assert.equal(delBridge.mock.docs.length, beforeCnt - 1);
  assert.equal(delBridge.mock.docs.some((d) => d.id === leaf.id), false);
});

test("Creator Studio 8 themes, Markdown table recognition & pagination, and WeChat newspic/news draft publisher", async () => {
  // 1. 9 built-in editorial palettes (including 404NotBoring 极简白 default)
  const themeKeys = Object.keys(runtime.CREATOR_THEMES);
  assert.equal(themeKeys.length, 9);
  assert.equal(runtime.CREATOR_THEMES["404-editorial"].editorialMinimal, true);
  assert.equal(runtime.CREATOR_THEMES["dark-scholar"].isDark, true);
  assert.equal(runtime.CREATOR_THEMES["midnight-ink"].isDark, true);
  assert.equal(runtime.CREATOR_THEMES["warm-oat"].isDark, false);

  // 1b. 404NotBoring WeChat HTML uses signature 01 + amber underline H2 & Key Insight callout
  const wx404 = runtime.renderWeChatHtml("测试文章", "> 导语概要\n\n## 一、核心步骤\n请打开 `结题项目` 并查看 **重点结论**\n\n> 这是一条核心洞见", { themeKey: "404-editorial", authorName: "创作者" });
  assert.ok(wx404.includes("linear-gradient(#FFFFFF 60%,#FBC024 30%)"));
  assert.ok(wx404.includes("Key Insight"));
  assert.ok(wx404.includes("#FFF5E3"));
  assert.ok(wx404.includes("愿你我都成为发光发热之人"));

  // 2. Markdown table parsing & tall-table (>6 rows) auto-pagination with repeated headers
  const tableMd = `# 机制检验方法对比

## 一、核心方案对照表

| 方案 | 识别假设 | 适用场景 | 推荐度 |
| --- | --- | --- | --- |
| 传统三步法 | 序贯外生性 | 探索阶段 | ★★ |
| 江艇两步法 | 外生冲击显著 | 顶刊主流 | ★★★★★ |
| 机制交互项 | 分组同质性 | 异质性分析 | ★★★★ |

## 二、九行长表自动分页测试

| 编号 | 指标 | 含义 |
| :--- | :---: | ---: |
| 1 | ROA | 总资产收益率 |
| 2 | ROE | 净资产收益率 |
| 3 | TobinQ | 托宾 Q 值 |
| 4 | Lev | 资产负债率 |
| 5 | Size | 企业规模 |
| 6 | Age | 上市年限 |
| 7 | Cash | 现金流比率 |
| 8 | Growth | 营收增长率 |
| 9 | Board | 董事会规模 |
`;

  const deck = runtime.parseMarkdownToXhsDeck("机制检验方法对比", tableMd);
  const tableCards = deck.cards.filter((c) => c.layout === "table");
  assert.equal(tableCards.length, 3); // 1 for 3-row table + 2 split pages for 9-row table (6 + 3)
  assert.deepEqual(tableCards[0].tableData.headers, ["方案", "识别假设", "适用场景", "推荐度"]);
  assert.equal(tableCards[0].tableData.rows.length, 3);
  assert.equal(tableCards[0].tableData.rows[1][0], "江艇两步法");

  assert.equal(tableCards[1].tableData.rows.length, 6);
  assert.equal(tableCards[2].tableData.rows.length, 3);
  assert.deepEqual(tableCards[1].tableData.headers, ["编号", "指标", "含义"]);
  assert.deepEqual(tableCards[2].tableData.headers, ["编号", "指标", "含义"]);
  assert.ok(tableCards[1].heading.includes("九行长表"));
  assert.ok(tableCards[2].heading.includes("续 2"));

  // Pipe-table roundtrip
  const pipeTxt = runtime.tableDataToPipeText(tableCards[0].tableData);
  const reparsed = runtime.parsePipeTextToTable(pipeTxt);
  assert.deepEqual(reparsed.headers, tableCards[0].tableData.headers);
  assert.deepEqual(reparsed.rows, tableCards[0].tableData.rows);

  // 3. WeChat Publisher helpers: multipart PNG encoding, newspic/news payloads, 40164 IP extraction
  const pngMagic = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
  const mp = runtime.buildMultipartPngPayload(pngMagic, "card_01.png");
  assert.ok(mp.contentType.startsWith("multipart/form-data; boundary="));
  const decodedMp = Buffer.from(mp.base64, "base64");
  assert.ok(decodedMp.toString("latin1").includes('filename="card_01.png"'));
  assert.ok(decodedMp.toString("latin1").includes("Content-Type: image/png"));
  assert.ok(decodedMp.includes(Buffer.from([0x89, 0x50, 0x4e, 0x47])));

  const longTitle = "这是一个超过三十二个字符长度限制的超级无敌长的公众号贴图号测试标题用来验证自动安全截断功能";
  const newspicPayload = runtime.buildNewspicDraftPayload({
    title: longTitle,
    content: "贴图正文说明",
    mediaIds: Array.from({ length: 22 }, (_, i) => `media_${i + 1}`),
  });
  assert.equal(newspicPayload.articles[0].article_type, "newspic");
  assert.ok(newspicPayload.articles[0].title.length <= 32);
  assert.equal(newspicPayload.articles[0].image_info.image_list.length, 20);
  assert.equal(newspicPayload.articles[0].image_info.image_list[0].image_media_id, "media_1");

  const newsPayload = runtime.buildNewsArticleDraftPayload({
    title: "长图文测试",
    author: "创作者",
    digest: "摘要",
    htmlContent: "<section>hello</section>",
    thumbMediaId: "thumb_999",
  });
  assert.equal(newsPayload.articles[0].article_type, "news");
  assert.equal(newsPayload.articles[0].thumb_media_id, "thumb_999");

  const err40164 = runtime.formatWeChatApiError(40164, "invalid ip 116.25.88.14 ipv6 ::ffff:116.25.88.14, not in whitelist");
  assert.equal(err40164.ip, "116.25.88.14");
  assert.ok(err40164.text.includes("IP 白名单"));

  // 4. End-to-end WeChatPublisher.pushNewspicDraft against mocked SiYuan forwardProxy
  const calls = [];
  const fakeBridge = {
    isSiYuan: true,
    loadStorage: async () => null,
    saveStorage: async () => true,
    post: async (endpoint, opts) => {
      assert.equal(endpoint, "/api/network/forwardProxy");
      calls.push(opts);
      if (opts.url.includes("/cgi-bin/stable_token")) {
        return { code: 0, data: { status: 200, body: JSON.stringify({ access_token: "tok_demo_123", expires_in: 7200 }) } };
      }
      if (opts.url.includes("/cgi-bin/material/add_material")) {
        return { code: 0, data: { status: 200, body: JSON.stringify({ media_id: `mid_${calls.length}`, url: "https://mmbiz.qpic.cn/demo" }) } };
      }
      if (opts.url.includes("/cgi-bin/draft/add")) {
        return { code: 0, data: { status: 200, body: JSON.stringify({ media_id: "draft_888" }) } };
      }
      return { code: 0, data: { status: 404, body: "{}" } };
    },
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();
  store.state.creator.wechatApi = { appId: "wx1234567890", appSecret: "sec_abcdef" };
  const pub = new runtime.WeChatPublisher(fakeBridge, store);
  const res = await pub.pushNewspicDraft({
    title: "DID 实证避坑指南",
    content: "收藏备用",
    cardPngList: [
      { name: "01.png", bytes: pngMagic },
      { name: "02.png", bytes: pngMagic },
    ],
  });
  assert.equal(res.mediaId, "draft_888");
  assert.equal(res.imageCount, 2);
  assert.equal(calls.length, 4); // 1 token + 2 material uploads + 1 draft/add
  assert.equal(calls[1].payloadEncoding, "base64");
  const draftReq = JSON.parse(calls[3].payload);
  assert.equal(draftReq.articles[0].article_type, "newspic");
  assert.equal(draftReq.articles[0].image_info.image_list.length, 2);

  // 5. Zero-download drag payload builder (DownloadURL + rich-text HTML <img> + URI list)
  const dragPl = runtime.buildImageDragPayloads("01_封面:测试.png", "data:image/png;base64,iVBORw0KGgo=");
  assert.ok(dragPl.downloadUrl.startsWith("image/png:01_封面_测试.png:data:image/png;base64,"));
  assert.ok(dragPl.html.includes('<img src="data:image/png;base64,iVBORw0KGgo="'));
  assert.equal(dragPl.uriList, "data:image/png;base64,iVBORw0KGgo=");
});

test("Workbench title, card visibility permissions, share template sanitization, and Zotero deep-reading Markdown", async () => {
  const mem = {};
  const fakeBridge = {
    isMock: true,
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();

  // 1. Default title is clean "我的工作台"
  assert.equal(store.state.settings.title, "我的工作台");
  assert.equal(store.state.settings.tabTitle, "我的工作台");

  // 2. Module visibility permissions & active-tab bounce
  assert.equal(store.isModuleHidden("receivables"), false);
  store.setWorkspaceTab("receivables");
  store.setModuleHidden("receivables", true);
  assert.equal(store.isModuleHidden("receivables"), true);
  assert.equal(store.state.activeWorkspaceTab, "overview");

  // 3. Share template strips personal finances, API keys & WeChat secrets while preserving hiddenModules
  store.state.settings.ai.apiKey = "sk-secret-test-key";
  const share = store.buildShareTemplateState();
  assert.equal(share.accounting.entries.length, 0);
  assert.equal(share.receivables.length, 0);
  assert.equal(share.grants.length, 0);
  assert.equal(share.settings.ai.apiKey, "");
  assert.equal(share.settings.hiddenModules.receivables, true);
  store.state.settings.ai.apiKey = "";

  // 4. Deep paper reading synthesis + SiYuan Markdown generation with embedded figure assets, HEX palette & phrases
  const ai = new runtime.AIEngine(fakeBridge, store);
  const zot = new runtime.ZoteroBridge(fakeBridge, store);
  const lib = await zot.listLibrary();
  assert.equal(lib.ok, true);
  assert.ok(lib.items.length >= 3);
  const extracted = await zot.extractPdfBundle(lib.items[0].pdfPath, { paperTitle: lib.items[0].title });
  assert.ok(extracted.figures.length >= 2);
  assert.ok(extracted.phrases.length >= 2);

  const deep = await ai.deepReadPaper({
    title: lib.items[0].title,
    authors: lib.items[0].authors,
    journal: lib.items[0].journal,
    year: lib.items[0].year,
    abstract: lib.items[0].abstract,
    textDigest: extracted.textDigest,
    figures: extracted.figures,
    annotations: lib.items[0].annotations,
    localPhrases: extracted.phrases,
    zoteroUri: lib.items[0].zoteroUri,
  });
  const md = runtime.buildDeepReadSiYuanMarkdown({
    meta: { title: lib.items[0].title, journal: lib.items[0].journal, year: lib.items[0].year, zoteroUri: lib.items[0].zoteroUri },
    analysis: deep.analysis,
    figures: extracted.figures.map((f, i) => ({ ...f, assetPath: `assets/paper-figs/fig_${i + 1}.png` })),
    annotations: lib.items[0].annotations,
    source: deep.source,
  });
  assert.ok(md.includes("## 一、一页纸核心拆解"));
  assert.ok(md.includes("## 三、高颜值图表拆解与像素级配色色卡"));
  assert.ok(md.includes("!["));
  assert.ok(md.includes("PALETTE_FIG1 = ["));
  assert.ok(md.includes("## 四、可复用顶刊学术句式库"));
  assert.ok(md.includes("zotero://select/library/items/"));

  // 5. Persisting study gallery figures & phrases deduplicates cleanly
  store.addLiteratureStudyItems({ figures: extracted.figures, phrases: extracted.phrases });
  store.addLiteratureStudyItems({ figures: extracted.figures, phrases: extracted.phrases });
  assert.equal(store.state.literatureStudy.figures.length, extracted.figures.length);
  assert.equal(store.state.literatureStudy.phrases.length, extracted.phrases.length);
});

test("Personal Accounting v2: calculator expressions, WeChat/Alipay CSV import + dedup, presets, and habit memory", async () => {
  // 1. Safe calculator expression evaluator
  assert.equal(runtime.evalQuickAmountExpr("18+12.5").value, 30.5);
  assert.equal(runtime.evalQuickAmountExpr("35*2-10").value, 60);
  assert.equal(runtime.evalQuickAmountExpr("(15+5)/2").value, 10);
  assert.equal(runtime.evalQuickAmountExpr("abc").ok, false);
  assert.equal(runtime.evalQuickAmountExpr("10/0").ok, false);

  // 2. WeChat Pay CSV parsing + merchant categorization + duplicate skip
  const wechatCsv = [
    "微信支付账单明细",
    "昵称：创作者",
    "----------------------微信支付账单明细列表--------------------",
    "交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号,商户单号,备注",
    "2026-12-20 09:15:00,商户消费,瑞幸咖啡,生椰拿铁,支出,¥18.50,零钱,支付成功,1001,2001,/",
    "2026-12-20 18:30:00,商户消费,滴滴出行,快车行程,支出,¥24.00,招商银行储蓄卡,支付成功,1002,2002,/",
    "2026-12-20 19:00:00,转入零钱通,零钱通,/,/,¥500.00,零钱,支付成功,1003,2003,/",
    "2026-12-20 20:00:00,商户消费,测试退款,商品,支出,¥99.00,零钱,已全额退款,1004,2004,/",
  ].join("\n");

  const existing = [
    { date: "2026-12-20", type: "expense", amount: 18.5, note: "瑞幸咖啡 · 生椰拿铁" },
  ];
  const wRes = runtime.parseBillCsvText(wechatCsv, existing);
  assert.equal(wRes.ok, true);
  assert.equal(wRes.source, "wechat");
  assert.equal(wRes.items.length, 2);
  assert.equal(wRes.skippedCount, 2);
  assert.equal(wRes.items[0].category, "餐饮美食");
  assert.equal(wRes.items[0].isDuplicate, true);
  assert.equal(wRes.items[0].selected, false);
  assert.equal(wRes.items[1].category, "交通出行");
  assert.equal(wRes.items[1].account, "银行卡");
  assert.equal(wRes.items[1].selected, true);

  // 3. Alipay CSV parsing + income + 不计收支 skip
  const alipayCsv = [
    "支付宝交易记录明细查询",
    "交易时间,交易分类,交易对方,商品说明,收/支,金额,收/付款方式,交易状态",
    "2026-12-21 10:00:00,工资,高校财务处,12月课时津贴,收入,1800.00,余额宝,交易成功",
    "2026-12-21 11:00:00,投资理财,余额宝,自动转入,不计收支,2000.00,银行卡,交易成功",
    "2026-12-21 12:00:00,文化休闲,当当网,计量经济学书籍,支出,68.00,花呗,交易成功",
  ].join("\n");
  const aRes = runtime.parseBillCsvText(alipayCsv, []);
  assert.equal(aRes.ok, true);
  assert.equal(aRes.source, "alipay");
  assert.equal(aRes.items.length, 2);
  assert.equal(aRes.items[0].type, "income");
  assert.equal(aRes.items[0].category, "工资津贴");
  assert.equal(aRes.items[1].category, "书籍与学习");
  assert.equal(aRes.items[1].account, "支付宝");

  // 4. Habit memory + quick presets CRUD + batch insert
  const mem = {};
  const fakeBridge = {
    isSiYuan: false,
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();
  store.addAccountingEntry({ type: "expense", amount: 32, category: "科研与软件", account: "支付宝", date: "2026-12-22", note: "测试" });
  assert.equal(store.state.accounting.lastAccount, "支付宝");
  assert.equal(store.state.accounting.lastCategory, "科研与软件");
  const pre = store.addAccountingPreset({ label: "美式咖啡", amount: 15, category: "餐饮美食", account: "微信" });
  assert.ok(store.state.accounting.presets.some((p) => p.id === pre.id));
  store.updateAccountingPreset(pre.id, { label: "拿铁咖啡", amount: 22.5, account: "支付宝" });
  const updatedPre = store.state.accounting.presets.find((p) => p.id === pre.id);
  assert.equal(updatedPre.label, "拿铁咖啡");
  assert.equal(updatedPre.amount, 22.5);
  assert.equal(updatedPre.account, "支付宝");
  store.deleteAccountingPreset(pre.id);
  assert.ok(!store.state.accounting.presets.some((p) => p.id === pre.id));

  // 5. Auto-fetch available models: ZERO fake fallbacks when unconfigured or on error; real remote fetch works cleanly
  const emptyAiBridge = { isSiYuan: true, loadStorage: async () => null, saveStorage: async () => true, post: async () => ({ code: 0, data: null }) };
  const emptyAiStore = new runtime.WorkbenchStore(emptyAiBridge);
  await emptyAiStore.init();
  emptyAiStore.state.settings.ai = { enabled: true, provider: "deepseek", apiUrl: "https://api.deepseek.com/v1", apiKey: "", model: "" };
  const emptyAi = new runtime.AIEngine(emptyAiBridge, emptyAiStore);
  const idleRes = await emptyAi.fetchAvailableModels();
  assert.equal(idleRes.ok, false);
  assert.equal(idleRes.source, "idle");
  assert.deepEqual(idleRes.models, []); // Never return fake hardcoded models!

  // Auth error returns exact HTTP 401 message + empty list (never fake fallbacks)
  const errBridge = {
    isSiYuan: true,
    loadStorage: async () => null,
    saveStorage: async () => true,
    post: async () => ({ code: 0, data: { status: 401, body: JSON.stringify({ error: { message: "Invalid API key" } }) } }),
  };
  const errStore = new runtime.WorkbenchStore(errBridge);
  await errStore.init();
  errStore.state.settings.ai = { enabled: true, provider: "minimax", apiUrl: "https://api.minimaxi.com/v1", apiKey: "sk-bad", model: "" };
  const errAi = new runtime.AIEngine(errBridge, errStore);
  const errRes = await errAi.fetchAvailableModels();
  assert.equal(errRes.ok, false);
  assert.equal(errRes.source, "error");
  assert.deepEqual(errRes.models, []);
  assert.ok(errRes.message.includes("401") && errRes.message.includes("Invalid API key"));

  // Real remote fetch normalizes /chat/completions suffix and returns live models
  const aiBridge = {
    isSiYuan: true,
    loadStorage: async () => null,
    saveStorage: async () => true,
    post: async (endpoint, opts) => {
      assert.equal(endpoint, "/api/network/forwardProxy");
      assert.equal(opts.url, "https://api.minimaxi.com/v1/models");
      assert.equal(opts.responseEncoding, "text");
      return {
        code: 0,
        data: {
          status: 200,
          body: JSON.stringify({
            data: [
              { id: "MiniMax-M4" },
              { id: "MiniMax-M3.1-Flash" },
              { id: "text-embedding-3-small" },
            ],
          }),
        },
      };
    },
  };
  const aiStore = new runtime.WorkbenchStore(aiBridge);
  await aiStore.init();
  aiStore.state.settings.ai = { enabled: true, provider: "minimax", apiUrl: "https://api.minimaxi.com/v1/chat/completions", apiKey: "sk-test", model: "" };
  const ai = new runtime.AIEngine(aiBridge, aiStore);
  const mRes = await ai.fetchAvailableModels();
  assert.equal(mRes.ok, true);
  assert.equal(mRes.source, "remote");
  assert.equal(mRes.endpoint, "https://api.minimaxi.com/v1/models");
  assert.deepEqual(mRes.models, ["MiniMax-M4", "MiniMax-M3.1-Flash"]); // embedding auto-filtered!
});

test("Smart notebook clustering & organizeDocGroups move flat notes into standalone notebooks or folders", async () => {
  const bridge = new runtime.SiYuanBridge(null, null);
  const sampleDocs = [
    { id: "d1", box: "demo-nb-course", content: "期末作业提交", hpath: "/期末作业提交" },
    { id: "d2", box: "demo-nb-course", content: "我的期末测试试卷(Python 编程基础)", hpath: "/我的期末测试试卷" },
    { id: "d3", box: "demo-nb-course", content: "AI练手 01:个人主页 fork 实战", hpath: "/AI练手01" },
    { id: "d4", box: "demo-nb-course", content: "AI 练手 03:综合项目实战(fork+改+部署)", hpath: "/AI练手03" },
    { id: "d5", box: "demo-nb-course", content: "第八节课上课内容", hpath: "/第八节课上课内容" },
    { id: "d6", box: "demo-nb-course", content: "Gitee 详细科普：用法 + AI 集成指南", hpath: "/Gitee科普" },
  ];
  // Seed mock docs for move test
  bridge.mock.docs.push(...sampleDocs);

  const clusters = runtime.localClusterNotebookDocs(sampleDocs, "Python 教学");
  assert.ok(clusters.some((g) => g.name === "AI 实战练手" && g.docs.length === 2));
  assert.ok(clusters.some((g) => g.name === "期末考核与试卷" && g.docs.length === 2));
  assert.ok(clusters.some((g) => g.name === "课堂讲义与通知" && g.docs.length === 1));
  assert.ok(clusters.some((g) => g.name === "科普与工具指南" && g.docs.length === 1));

  // Mode 1: Organize into standalone notebooks
  const nbRes = await bridge.organizeDocGroups("demo-nb-course", [
    { name: "AI 实战练手", docs: [sampleDocs[2], sampleDocs[3]] },
  ], { mode: "notebook" });
  assert.equal(nbRes.ok, true);
  assert.equal(nbRes.createdTargets, 1);
  assert.equal(nbRes.movedDocs, 2);
  const newNb = bridge.mock.notebooks.find((n) => n.name === "AI 实战练手");
  assert.ok(newNb);
  assert.equal(bridge.mock.docs.find((d) => d.id === "d3").box, newNb.id);

  // Mode 2: Organize into subfolder inside existing notebook
  const fRes = await bridge.organizeDocGroups("demo-nb-course", [
    { name: "期末考核归档", docs: [sampleDocs[0], sampleDocs[1]] },
  ], { mode: "folder" });
  assert.equal(fRes.ok, true);
  assert.equal(fRes.movedDocs, 2);
  assert.ok(bridge.mock.docs.find((d) => d.id === "d1").hpath.startsWith("/期末考核归档/"));

  // Custom Pomodoro duration persistence
  const pStore = new runtime.WorkbenchStore({ loadStorage: async () => null, saveStorage: async () => true });
  await pStore.init();
  const dial = new runtime.FocusDialComponent({ store: pStore, bridge: { notify: () => {} } });
  assert.equal(dial.setCustomDuration(40, "focus"), true);
  assert.equal(pStore.state.settings.focusDurationMin, 40);
  assert.equal(pStore.state.focus.durationSec, 2400);
  assert.equal(pStore.state.focus.remainingSec, 2400);
  assert.equal(dial.setCustomDuration(10, "break"), true);
  assert.equal(pStore.state.settings.breakDurationMin, 10);
  assert.equal(pStore.state.focus.mode, "break");
  assert.equal(pStore.state.focus.durationSec, 600);
  assert.equal(dial.setCustomDuration(999, "focus"), false);
});

test("Proposal Writing & Prompt Management: category CRUD, variable prompt compiling, char count & Grant promotion", async () => {
  const mem = {};
  const fakeBridge = {
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();

  // 1. Default 5 fund categories hydrated automatically
  assert.ok(store.state.proposalCategories.length >= 5);
  const ssCat = store.state.proposalCategories.find((c) => c.shortName === "国社科");
  assert.ok(ssCat && ssCat.prompts.length >= 4);

  // 2. Add custom fund category & prompt
  const customCat = store.addProposalCategory({
    name: "中国博士后科学基金",
    shortName: "博后基金",
    fundLevel: "国家级",
    redlines: "突出创新潜质与独立研究能力",
  });
  const addedPrompt = store.addCategoryPrompt(customCat.id, {
    sectionName: "项目创新与研究基础",
    wordLimit: 800,
    prompt: "为《{{题目}}》撰写创新点：对象={{研究对象}}，痛点={{核心困境}}，{{字数限制}}",
    skeleton: "现有局限 → 本文突破",
  });
  assert.equal(customCat.prompts.some((p) => p.id === addedPrompt.id), true);

  // 3. Create proposal under that category -> inherits section list cleanly
  const prop = store.addProposal({
    title: "面向中小制造企业的数字化绿色转型合约机制研究",
    categoryId: customCat.id,
    year: "2026",
    elements: {
      target: "中小制造企业",
      problem: "减排成效难核验导致策略性创新与投入不足",
      theory: "信息不对称与委托代理理论",
      method: "多期双重差分 + 微观问卷实验",
    },
  });
  assert.equal(prop.sections.length, customCat.prompts.length);

  // 4. Prompt variable compiler & exact Chinese punctuation character counter
  const compiled = runtime.compileProposalPrompt({
    promptItem: addedPrompt,
    proposal: prop,
    category: customCat,
    refSnippet: "示例参考骨架",
  });
  assert.ok(compiled.includes("面向中小制造企业的数字化绿色转型合约机制研究"));
  assert.ok(compiled.includes("中小制造企业"));
  assert.ok(compiled.includes("800 字"));
  assert.equal(runtime.countProposalChars("你好，世界！\n  测试"), 8);

  // 5. Promote funded proposal straight into Research Grants (科研经费)
  const grantCountBefore = store.state.grants.length;
  const promotedGrant = store.promoteProposalToGrant(prop.id, {
    code: "2026M780001",
    totalBudget: 80000,
  });
  assert.ok(promotedGrant);
  assert.equal(store.state.grants.length, grantCountBefore + 1);
  assert.equal(promotedGrant.name, prop.title);
  assert.equal(promotedGrant.totalBudget, 80000);
  const refreshedProp = store.state.proposals.find((p) => p.id === prop.id);
  assert.equal(refreshedProp.stage, "funded");
  assert.equal(refreshedProp.linkedGrantId, promotedGrant.id);

  // 6. Section annotations, undo-safe draft replacement & annotation-driven AI revision prompts
  const firstSec = prop.sections[0];
  store.applySectionDraftWithBackup(prop.id, firstSec.id, "初稿版本内容。");
  store.applySectionDraftWithBackup(prop.id, firstSec.id, "AI润色后的第二版。");
  assert.equal(store.state.proposals.find((p) => p.id === prop.id).sections[0].draft, "AI润色后的第二版。");
  assert.equal(store.undoSectionDraft(prop.id, firstSec.id), true);
  assert.equal(store.state.proposals.find((p) => p.id === prop.id).sections[0].draft, "初稿版本内容。");

  const ann = store.addSectionAnnotation(prop.id, firstSec.id, { quote: "初稿版本", comment: "请补充样本县数据来源", tone: "evidence" });
  assert.ok(ann && ann.id);
  const revPrompt = runtime.buildProposalAiActionPrompt({
    action: "revise_by_notes",
    proposal: prop,
    section: store.state.proposals.find((p) => p.id === prop.id).sections[0],
    category: customCat,
    annotations: [ann],
  });
  assert.ok(revPrompt.includes("请补充样本县数据来源"));
  assert.ok(revPrompt.includes("初稿版本"));
  store.updateSectionAnnotation(prop.id, firstSec.id, ann.id, { resolved: true });
  assert.equal(store.state.proposals.find((p) => p.id === prop.id).sections[0].annotations[0].resolved, true);

  // 7. Share template preserves reusable prompt library while wiping personal proposals
  const share = store.buildShareTemplateState();
  assert.equal(share.proposals.length, 0);
  assert.ok(share.proposalCategories.some((c) => c.id === customCat.id));
});

test("Personal accounting reimbursement marking, invoice tracking & bidirectional grant sync", async () => {
  const mem = {};
  const fakeBridge = {
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();
  store.clearSampleData();

  // 1. NLP detector & local batch parser detect reimbursement + invoice flags
  const r1 = runtime.detectReimburseInfo("学术会议高铁票 235 公务卡 有发票", "公务卡");
  assert.equal(r1.reimburseStatus, "pending");
  assert.equal(r1.invoiceReady, true);
  const r2 = runtime.detectReimburseInfo("午饭 32 微信", "微信");
  assert.equal(r2.reimburseStatus, "none");
  assert.equal(r2.invoiceReady, false);

  const ai = new runtime.AIEngine(fakeBridge, store);
  const parsed = await ai.parseAccounting("高铁去参会 280 公务卡 可报销 有发票，午饭 35 微信");
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].reimburseStatus, "pending");
  assert.equal(parsed.items[0].invoiceReady, true);
  assert.equal(parsed.items[1].reimburseStatus, "none");

  // 2. Monthly selfExpense vs reimbursePending / reimburseDone & cross-month totals
  const grant = store.addGrant({
    name: "数字金融与企业绿色转型研究",
    source: "省哲社一般项目",
    totalBudget: 50000,
    categories: [
      { id: "c-travel", name: "差旅调研费", budget: 15000 },
      { id: "c-data", name: "资料与数据费", budget: 15000 },
    ],
  });

  const eSelf = store.addAccountingEntry({ type: "expense", amount: 50, category: "餐饮美食", account: "微信", date: "2026-12-10", note: "简餐" });
  const ePending = store.addAccountingEntry({ type: "expense", amount: 300, category: "交通出行", account: "公务卡", date: "2026-12-12", note: "学术会议高铁往返", reimburseStatus: "pending", invoiceReady: true });
  const eNoInv = store.addAccountingEntry({ type: "expense", amount: 120, category: "书籍与学习", account: "支付宝", date: "2026-11-28", note: "教材采购", reimburseStatus: "pending", invoiceReady: false });

  const decSum = store.getMonthlyAccountingSummary("2026-12");
  assert.equal(decSum.expense, 350);
  assert.equal(decSum.selfExpense, 50);
  assert.equal(decSum.reimbursePending, 300);
  assert.equal(decSum.reimbursePendingCount, 1);
  assert.equal(decSum.reimburseMissingInvoice, 0);

  const allReimb = store.getAllPendingReimbursements();
  assert.equal(allReimb.count, 2);
  assert.equal(allReimb.totalAmount, 420);
  assert.equal(allReimb.missingInvoiceCount, 1);

  // 3. One-click transfer into Research Grants auto-matches category & ticks invoice/公务卡 materials
  const xfer = store.transferAccountingEntryToGrant(ePending.id, grant.id);
  assert.equal(xfer.ok, true);
  assert.equal(xfer.categoryName, "差旅调研费");
  assert.equal(xfer.expense.materials.find((m) => m.key === "transport")?.done, true);
  assert.equal(xfer.expense.materials.find((m) => m.key === "payment")?.done, true);

  // 4. Bidirectional sync: updating Grant Expense status mirrors Accounting entry & vice versa
  store.updateGrantExpense(grant.id, xfer.expense.id, { status: "reviewing" });
  assert.equal(store.state.accounting.entries.find((e) => e.id === ePending.id).reimburseStatus, "submitted");

  store.setAccountingReimburseStatus(ePending.id, "reimbursed");
  assert.equal(store.state.grants[0].expenses.find((x) => x.id === xfer.expense.id).status, "reimbursed");
  const decAfter = store.getMonthlyAccountingSummary("2026-12");
  assert.equal(decAfter.reimburseDone, 300);
  assert.equal(decAfter.reimbursePending, 0);

  // 5. Deleting linked grant expense cleanly unlinks accounting entry
  store.deleteGrantExpense(grant.id, xfer.expense.id);
  assert.equal(store.state.accounting.entries.find((e) => e.id === ePending.id).linkedGrantExpenseId, "");
  assert.equal(eSelf.reimburseStatus, "none");
  assert.equal(eNoInv.invoiceReady, false);
});

test("Creator Studio deck parser filters WeChat CTA fluff, bare URL slides, stray ## markers & populates real cover highlights", () => {
  assert.ok(Array.isArray(runtime.XHS_REWRITE_ANGLES) && runtime.XHS_REWRITE_ANGLES.length === 4);
  const sample = [
    "# 开源 LaTeX 论文润色工具拆解",
    "",
    "## 一、解决改完没验的痛点",
    "- 编译报错自动定位日志",
    "- 自动核查匿名与页数限制",
    "",
    "---",
    "",
    "## 二、核心工作流对比",
    "| 阶段 | 传统方式 | 自动化 Skills |",
    "| --- | --- | --- |",
    "| 编译 | 手动翻日志 | 自动定位并修复 |",
    "| 投稿 | 肉眼查匿名 | 自动扫描作者泄露 |",
    "",
    "---",
    "",
    "论文 https://arxiv.org/abs/0000.00000",
    "代码 https://github.com/example/demo",
    "如果这篇对你有用，欢迎点个「在看」，也转给正在赶稿的朋友。",
  ].join("\n");

  const deck = runtime.parseMarkdownToXhsDeck("开源 LaTeX 论文润色工具拆解", sample);
  const cover = deck.cards[0];
  assert.ok(cover.bullets.length >= 1, "Cover should carry real extracted highlights");
  const contentCards = deck.cards.filter((c) => c.type === "content");
  // Should NOT create a wasted slide containing only links + WeChat CTA fluff
  assert.equal(contentCards.length, 2);
  assert.equal(contentCards[1].layout, "table");
  assert.equal(contentCards.some((c) => (c.bullets || []).some((b) => b.includes("在看") || b.startsWith("## "))), false);
  const outro = deck.cards[deck.cards.length - 1];
  assert.ok(outro.takeaway.includes("arxiv.org"), "Trailing resource links should merge neatly into outro");
});

test("SiYuanBridge creates, renames, and safely removes notebooks", async () => {
  const bridge = new runtime.SiYuanBridge(null, null);
  const created = await bridge.createNotebook("临时测试本子", { reuseExisting: false });
  assert.ok(created && created.id);
  const renamed = await bridge.renameNotebook(created.id, "已重命名本子");
  assert.equal(renamed, true);
  assert.equal((await bridge.lsNotebooks()).some((n) => n.id === created.id && n.name === "已重命名本子"), true);
  const removed = await bridge.removeNotebook(created.id);
  assert.equal(removed, true);
  assert.equal((await bridge.lsNotebooks()).some((n) => n.id === created.id), false);
});

test("AI Engine omits broken payloadEncoding:'text' in SiYuan forwardProxy, isolates provider credentials, detects mismatched keys, and strips vault on share export", async () => {
  const mem = {};
  const proxyCalls = [];
  const fakeSiYuanBridge = {
    isSiYuan: true,
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
    post: async (url, payload) => {
      proxyCalls.push({ url, payload });
      if (url === "/api/network/forwardProxy" && payload.method === "POST") {
        // Guard against the SiYuan kernel/api/network.go bug where payloadEncoding:"text" drops POST bodies!
        assert.notEqual(payload.payloadEncoding, "text", "POST forwardProxy must NOT send payloadEncoding:'text'");
        const parsedReq = JSON.parse(payload.payload);
        assert.equal(parsedReq.model, "MiniMax-M4");
        return {
          code: 0,
          data: {
            status: 200,
            body: JSON.stringify({
              choices: [{ message: { role: "assistant", content: "OK", reasoning_content: "thinking" } }],
            }),
          },
        };
      }
      if (url === "/api/network/forwardProxy" && payload.method === "GET") {
        assert.notEqual(payload.payloadEncoding, "text", "GET forwardProxy should not send payloadEncoding:'text'");
        return {
          code: 0,
          data: {
            status: 200,
            body: JSON.stringify({ data: [{ id: "MiniMax-M4" }, { id: "MiniMax-M2.7" }] }),
          },
        };
      }
      return { code: 0, data: null };
    },
  };

  const store = new runtime.WorkbenchStore(fakeSiYuanBridge);
  await store.init();
  store.switchAiProvider("minimax", "https://api.minimaxi.com/v1");
  store.updateAiConfig({ apiKey: "sk-cp-dummy-test-key-00000000", model: "MiniMax-M4" });

  // 1. Switching provider isolates keys (MiniMax key must NOT bleed into Moonshot!)
  store.switchAiProvider("moonshot", "https://api.moonshot.cn/v1");
  assert.equal(store.state.settings.ai.provider, "moonshot");
  assert.equal(store.state.settings.ai.apiKey, "");
  assert.equal(store.state.settings.ai.model, "");

  // 2. Switching back to MiniMax restores its saved key & model cleanly
  store.switchAiProvider("minimax", "https://api.minimaxi.com/v1");
  assert.equal(store.state.settings.ai.apiKey, "sk-cp-dummy-test-key-00000000");
  assert.equal(store.state.settings.ai.model, "MiniMax-M4");

  // 3. Key-prefix mismatch detection & 1-click provider correction
  const hint = runtime.detectApiKeyProviderHint("sk-cp-dummy-test-key-00000000", "https://api.moonshot.cn/v1", "moonshot");
  assert.ok(hint && hint.mismatch && hint.provider === "minimax");
  assert.equal(runtime.detectApiKeyProviderHint("sk-cp-dummy-test-key-00000000", "https://api.minimaxi.com/v1", "minimax"), null);

  store.switchAiProvider("moonshot", "https://api.moonshot.cn/v1");
  store.updateAiConfig({ apiKey: "sk-cp-dummy-test-key-00000000" });
  store.applyDetectedAiProvider("minimax", "https://api.minimaxi.com/v1");
  assert.equal(store.state.settings.ai.provider, "minimax");
  assert.equal(store.state.settings.ai.apiUrl, "https://api.minimaxi.com/v1");
  assert.equal(store.state.settings.ai.providerConfigs.moonshot.apiKey, "");

  // 4. SiYuan forwardProxy POST & GET succeed cleanly without payloadEncoding:'text'
  const ai = new runtime.AIEngine(fakeSiYuanBridge, store);
  const modelsRes = await ai.fetchAvailableModels();
  assert.equal(modelsRes.ok, true);
  assert.deepEqual(modelsRes.models, ["MiniMax-M4", "MiniMax-M2.7"]);
  const connRes = await ai.testConnection();
  assert.equal(connRes.ok, true);
  assert.ok(proxyCalls.some((c) => c.payload.method === "POST" && !("payloadEncoding" in c.payload)));

  // 5. Share template export strips BOTH active apiKey AND all providerConfigs
  const shared = store.buildShareTemplateState();
  assert.equal(shared.settings.ai.apiKey, "");
  assert.deepEqual(shared.settings.ai.providerConfigs, {});
});

test("AI adaptForXiaohongshu preserves thesis, slidePlan, per-page lead, keynote/table layouts & handles trailing-comma JSON", async () => {
  const mem = {};
  const fakeBridge = {
    isSiYuan: true,
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
    post: async () => ({
      code: 0,
      data: {
        status: 200,
        body: JSON.stringify({
          choices: [{
            message: {
              role: "assistant",
              content: `{
                "articleThesis": "这篇讲清了如何把投稿前的编译与匿名体检自动化。",
                "slidePlan": ["P2 痛点直击", "P3 六大模块对比"],
                "coverTitle": "赶投稿必装：【北大开源】LaTeX 终审工具",
                "coverSubtitle": "编译、改数、换模板、匿名体检一步到位",
                "coverHighlights": ["六个专职模块分工不串线", "改完必编译必看渲染图"],
                "pages": [
                  {
                    "badge": "痛点直击",
                    "heading": "最怕的不是改得慢，是改完没验证",
                    "lead": "直接丢给通用大模型润色，容易留下编译报错和匿名泄密雷。",
                    "layout": "keynote",
                    "bullets": ["编译报错：漏花括号到截稿前才炸", "匿名泄密：PDF 元数据留了单位名"],
                    "takeaway": "没有编译日志与看图核验就不算完工",
                  },
                  {
                    "badge": "模块对比",
                    "heading": "六个专职 Skill 各管一摊",
                    "lead": "按投稿收尾流程拆解，读写权限严格隔离。",
                    "layout": "table",
                    "bullets": [],
                    "tableData": {"headers": ["模块", "职责"], "rows": [["build-repair", "跑编译修报错"], ["submission-review", "只读终审体检"]]},
                    "takeaway": "",
                  },
                ],
                "outroQuote": "收尾验证自动化，精力留给真正的研究。",
                "outroResource": "代码：https://github.com/example/texagent",
                "xhsCaption": "赶投稿时最耗神的不是写正文，而是最后一公里排版与匿名检查。",
                "hashtags": ["#论文写作", "#LaTeX"],
              }`,
            },
          }],
        }),
      },
    }),
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();
  store.switchAiProvider("minimax", "https://api.minimaxi.com/v1");
  store.updateAiConfig({ apiKey: "sk-cp-dummy-key-12345678", model: "MiniMax-M4" });
  const ai = new runtime.AIEngine(fakeBridge, store);
  const res = await ai.adaptForXiaohongshu("测试文章", "这是一篇足够长的测试正文内容，包含核心痛点、模块对比和实操步骤说明。");
  assert.equal(res.source, "ai");
  assert.equal(res.deck.thesis, "这篇讲清了如何把投稿前的编译与匿名体检自动化。");
  assert.deepEqual(res.deck.slidePlan, ["P2 痛点直击", "P3 六大模块对比"]);
  assert.equal(res.deck.cards.length, 4);
  assert.equal(res.deck.cards[1].layout, "keynote");
  assert.equal(res.deck.cards[1].subtitle, "直接丢给通用大模型润色，容易留下编译报错和匿名泄密雷。");
  assert.equal(res.deck.cards[2].layout, "table");
  assert.equal(res.deck.cards[3].takeaway, "代码：https://github.com/example/texagent");
});

test("prepareComplexArticleForAI compacts long code/images, covers tail of 20k+ char docs, and Two-Stage pipeline honors checked outline sections", async () => {
  const longCode = Array.from({ length: 30 }, (_, i) => `const step_${i} = computeMatrix(${i});`).join("\n");
  const filler = "这是一段用于模拟复杂深度长文分析的详细背景论述与案例推演细节，包含多维变量交互与稳健性讨论。".repeat(35);
  const complexDoc = [
    "# 复杂超长技术与实证综合深度指南",
    "",
    "> [!info] 核心导读：本文覆盖从数据采集、代码实现到实证稳健性与避坑的全流程。",
    "",
    "## 一、背景与数据陷阱",
    filler,
    "![架构示意图](assets/arch-20261224.png)",
    "```python\n" + longCode + "\n```",
    "",
    "## 二、三种模型方案实测对比",
    "| 模型方案 | 准确率 | 推理耗时 | 适用场景 |",
    "| --- | --- | --- | --- |",
    "| 基准模型 A | 78.2% | 0.4s | 离线批处理 |",
    "| 改进模型 B | 91.5% | 1.1s | 科研高精度分析 |",
    filler,
    "",
    "## 三、复杂场景实操避坑",
    filler,
    "",
    "## 四、最终结论与落地边界",
    "最重要的尾段结论：在样本量不足 500 时，严禁盲目堆叠高维固定效应，应优先做分组稳健性验证。",
  ].join("\n");

  const prep = runtime.prepareComplexArticleForAI("复杂超长技术与实证综合深度指南", complexDoc, { maxDigestChars: 4200 });
  assert.equal(prep.isComplex, true);
  assert.equal(prep.compactedCodeBlocks, 1);
  assert.equal(prep.strippedImages, 1);
  assert.equal(prep.tableCount, 1);
  assert.ok(prep.sectionCount >= 4);
  // Tail conclusion MUST survive proportional compression (NEVER chopped off!)
  assert.ok(prep.digestText.includes("样本量不足 500"), "Ending conclusion must remain inside proportional digest");
  assert.ok(prep.digestText.includes("基准模型 A"), "Markdown table must remain inside proportional digest");
  assert.ok(!prep.digestText.includes("step_25"), "Verbose 30-line code block should be compacted");

  // Also test headingless long flat essay chunking!
  const flatEssay = Array.from({ length: 12 }, (_, i) => `第${i + 1}段论述：${"这里是一段没有小标题的长篇随笔讨论与案例拆解。".repeat(8)}`).join("\n\n");
  const flatPrep = runtime.prepareComplexArticleForAI("无标题长文", flatEssay, { maxDigestChars: 2500 });
  assert.ok(flatPrep.sectionCount >= 3, "Headingless long text should auto-split into multiple sections");
  assert.ok(flatPrep.digestText.includes("第12段论述"), "Tail of headingless essay must be preserved");

  // Two-stage automatic invocation & outline selective keep check
  const mem = {};
  let callCount = 0;
  const twoStageBridge = {
    isSiYuan: true,
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
    post: async () => {
      callCount++;
      if (callCount === 1) {
        return {
          code: 0,
          data: {
            status: 200,
            body: JSON.stringify({
              choices: [{
                message: {
                  content: JSON.stringify({
                    articleType: "深度实测",
                    articleThesis: "样本量不足 500 时别硬堆固定效应，优先选改进模型 B 搭配稳健性验证。",
                    coreHook: "复杂实证避坑：【改进模型 B】实测提升 13%",
                    coverSubtitle: "从数据陷阱、模型对比到落地边界一图看懂",
                    sections: [
                      { role: "模型对比", title: "改进模型 B 准确率达 91.5%", lead: "精度提升 13.3 个百分点", keyFacts: ["基准 A 78.2%", "改进 B 91.5%"], preferLayout: "table", sourceRefs: ["S2"] },
                      { role: "落地边界", title: "样本不足 500 别盲目堆固定效应", lead: "尾段关键边界提醒", keyFacts: ["优先做分组稳健性验证"], preferLayout: "keynote", sourceRefs: ["S4"] },
                    ],
                    dropNoise: ["30行冗余矩阵计算代码"],
                    outroResource: "",
                  }),
                },
              }],
            }),
          },
        };
      }
      return {
        code: 0,
        data: {
          status: 200,
          body: JSON.stringify({
            choices: [{
              message: {
                content: JSON.stringify({
                  coverTitle: "复杂实证避坑：【改进模型 B】实测提升 13%",
                  coverSubtitle: "从模型对比到样本边界一次讲透",
                  coverHighlights: ["改进模型 B 准确率 91.5%", "样本不足 500 的实操红线"],
                  pages: [
                    { badge: "模型对比", heading: "改进模型 B 准确率达 91.5%", lead: "相比基准 A 提升 13.3 个百分点", layout: "table", bullets: [], tableData: { headers: ["模型", "准确率", "场景"], rows: [["基准 A", "78.2%", "批处理"], ["改进 B", "91.5%", "科研分析"]] }, takeaway: "" },
                    { badge: "落地边界", heading: "样本不足 500 别堆固定效应", lead: "先做分组稳健性检验更可靠", layout: "keynote", bullets: ["样本红线：不足 500 时避免高维固定效应过拟合"], takeaway: "" },
                  ],
                  outroQuote: "方法越复杂，越要守住样本边界。",
                  outroResource: "",
                  xhsCaption: "复杂实证避坑总结。",
                  hashtags: ["#实证研究", "#科研干货"],
                }),
              },
            }],
          }),
        },
      };
    },
  };
  const store = new runtime.WorkbenchStore(twoStageBridge);
  await store.init();
  store.switchAiProvider("minimax", "https://api.minimaxi.com/v1");
  store.updateAiConfig({ apiKey: "sk-cp-dummy-key-12345678", model: "MiniMax-M4" });
  const ai = new runtime.AIEngine(twoStageBridge, store);
  const progressLog = [];
  const res = await ai.adaptForXiaohongshu("复杂超长技术与实证综合深度指南", complexDoc, {
    onProgress: (m) => progressLog.push(m),
  });
  assert.equal(callCount, 2, "Complex document should automatically invoke Two-Stage AI pipeline");
  assert.equal(res.twoStage, true);
  assert.ok(progressLog.length >= 2);
  assert.equal(res.deck.cards.length, 4);
  assert.ok(res.deck.outline && res.deck.outline.sections.length === 2);
});

test("SiYuanBridge tombstone filters stale SQLite rows immediately after doc/notebook deletion", async () => {
  const bridge = new runtime.SiYuanBridge({ loadData: async () => null, saveData: async () => {} }, { showMessage: () => {} });
  bridge.isSiYuan = true;

  // Simulate SiYuan's real async SQLite lag: removeDocByID returns code:0 immediately,
  // yet /api/query/sql still returns the deleted doc & its child doc for ~500ms!
  const sqlStmts = [];
  bridge.post = async (url, payload) => {
    if (url === "/api/filetree/removeDocByID") return { code: 0, data: null };
    if (url === "/api/notebook/removeNotebook") return { code: 0, data: null };
    if (url === "/api/notebook/lsNotebooks") {
      return {
        code: 0,
        data: {
          notebooks: [
            { id: "nb-1", name: "测试本子", closed: false },
            { id: "nb-del", name: "已删本子", closed: false },
          ],
        },
      };
    }
    if (url === "/api/query/sql") {
      sqlStmts.push(payload.stmt);
      return {
        code: 0,
        data: [
          { id: "doc-deleted", box: "nb-1", content: "刚删除的文档", hpath: "/刚删除的文档", path: "/doc-deleted.sy", updated: "20261226160000" },
          { id: "doc-child", box: "nb-1", content: "下级子文档", hpath: "/刚删除的文档/下级子文档", path: "/doc-deleted/doc-child.sy", updated: "20261226155000" },
          { id: "doc-alive", box: "nb-1", content: "保留的文档", hpath: "/保留的文档", path: "/doc-alive.sy", updated: "20261226154000" },
        ],
      };
    }
    return { code: 0, data: null };
  };

  const ok = await bridge.removeDoc({ id: "doc-deleted", box: "nb-1", content: "刚删除的文档", hpath: "/刚删除的文档" });
  assert.equal(ok, true);

  // Even when stale SQLite still returns all 3 rows, bridge must filter out both deleted parent & child AND emit NOT IN SQL!
  const docs = await bridge.queryNotebookDocs("nb-1", "", 100);
  assert.equal(docs.length, 1);
  assert.equal(docs[0].id, "doc-alive");
  assert.ok(sqlStmts.some((s) => s.includes("NOT IN ('doc-deleted')")), "SQL query should exclude tombstoned doc ID");

  // Deleting a notebook also immediately hides it from lsNotebooks even if lsNotebooks lags
  const nbOk = await bridge.removeNotebook("nb-del");
  assert.equal(nbOk, true);
  const nbs = await bridge.lsNotebooks();
  assert.equal(nbs.some((n) => n.id === "nb-del"), false);
});

test("createFolderDoc creates a nested sub-notebook inside parent notebook recognized as a folder even when empty", async () => {
  const bridge = new runtime.SiYuanBridge(null, null);
  const parentNb = await bridge.createNotebook("学习笔记", { reuseExisting: false });
  const created = await bridge.createFolderDoc(parentNb.id, "咨政报告", { subtitle: "专题咨政建议" });
  assert.ok(created && created.folderDoc);
  assert.equal(created.folderDoc.box, parentNb.id);
  assert.equal(created.folderDoc.hpath, "/咨政报告");
  assert.ok(created.folderDoc.ial.includes('custom-ch-folder="1"'));

  // Must NOT create a sibling top-level notebook!
  const allNbs = await bridge.lsNotebooks();
  assert.equal(allNbs.some((n) => n.name === "咨政报告"), false);

  // Inside parent notebook's folder tree, empty 咨政报告 must IMMEDIATELY render as a nested folder!
  const docs = await bridge.queryNotebookDocs(parentNb.id, "", 100);
  const tree = runtime.buildNotebookFolderTree(docs);
  const subNode = runtime.findTreeNodeByHpath(tree, "/咨政报告");
  assert.equal(subNode.name, "咨政报告");
  assert.equal(subNode.isFolder, true);
  assert.equal(subNode.isMarkedFolder, true);

  // Creating a 3rd-level nested subfolder inside 咨政报告 works too!
  const nested = await bridge.createFolderDoc(parentNb.id, "2026专题", { subDir: "/咨政报告", firstDocTitle: "首篇草稿" });
  assert.equal(nested.folderDoc.hpath, "/咨政报告/2026专题");
  assert.equal(nested.firstDoc.hpath, "/咨政报告/2026专题/首篇草稿");
  const docsAfter = await bridge.queryNotebookDocs(parentNb.id, "", 100);
  const treeAfter = runtime.buildNotebookFolderTree(docsAfter);
  const nestedNode = runtime.findTreeNodeByHpath(treeAfter, "/咨政报告/2026专题");
  assert.equal(nestedNode.isFolder, true);
  assert.equal(nestedNode.children.length, 1);
});

test("Multi-task AI/local batch parser splits numbered, multi-line & multi-clause tasks accurately with weekday dates", async () => {
  const mem = {};
  const fakeBridge = {
    loadStorage: async (k) => mem[k] || null,
    saveStorage: async (k, v) => { mem[k] = structuredClone(v); return true; },
  };
  const store = new runtime.WorkbenchStore(fakeBridge);
  await store.init();
  const ai = new runtime.AIEngine(fakeBridge, store);

  // 1. Multi-line numbered list (local fallback)
  const batch1 = runtime.localParseTaskBatch(
    "1. 明天提交咨政报告初稿 高优先\n2. 周五前整理Python期末作业名单\n3. 下周二报销学术会议差旅发票",
    store.state.categories,
    store.state.projects
  );
  assert.equal(batch1.length, 3);
  assert.equal(batch1[0].priority, "high");
  assert.ok(batch1[0].dueDate);
  assert.ok(batch1[1].title.includes("Python"));
  assert.ok(batch1[2].dueDate);
  assert.notEqual(batch1[0].dueDate, batch1[2].dueDate, "Next Tuesday should differ from tomorrow");

  // 2. Single-line comma-separated multi-task sentence
  const batch2 = runtime.localParseTaskBatch(
    "明天核对实证数据，另外周五前发期末通知，顺便报销差旅发票",
    store.state.categories,
    store.state.projects
  );
  assert.equal(batch2.length, 3);

  // 3. Omnibox multi-task support
  const omni = await ai.parseOmnibox("1. 明天提交咨政报告\n2. 后天整理Python课堂作业");
  assert.equal(omni.module, "task");
  assert.equal(omni.items.length, 2);

  // 4. AI JSON batch parsing with calendar context & project matching
  const fakeAiBridge = {
    ...fakeBridge,
    isSiYuan: true,
    post: async () => ({
      code: 0,
      data: {
        status: 200,
        body: JSON.stringify({
          choices: [{
            message: {
              content: JSON.stringify({
                items: [
                  { title: "提交咨政报告初稿", priority: "high", dueDate: "2026-12-28", scheduledDate: "2026-12-28", categoryId: store.state.categories[0]?.id || "", projectId: store.state.projects[0]?.id || "", notes: "附摘要" },
                  { title: "整理Python期末作业名单", priority: "medium", dueDate: "2027-01-01", scheduledDate: "2026-12-29", categoryId: "", projectId: "", notes: "" },
                ],
              }),
            },
          }],
        }),
      },
    }),
  };
  store.switchAiProvider("minimax", "https://api.minimaxi.com/v1");
  store.updateAiConfig({ apiKey: "sk-cp-dummy-key-12345678", model: "MiniMax-M4" });
  const aiReal = new runtime.AIEngine(fakeAiBridge, store);
  const parsed = await aiReal.parseTasksBatch("明天提交咨政报告初稿附摘要，周五前整理Python期末作业名单");
  assert.equal(parsed.source, "ai");
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].title, "提交咨政报告初稿");
  assert.equal(parsed.items[0].priority, "high");
  assert.equal(parsed.items[1].dueDate, "2027-01-01");
});

test("SiYuanBridge live-mode (isSiYuan:true) queries execute cleanly without ReferenceErrors", async () => {
  const bridge = new runtime.SiYuanBridge({ loadData: async () => null, saveData: async () => {} }, { showMessage: () => {} });
  bridge.isSiYuan = true;
  bridge.post = async (url) => {
    if (url === "/api/notebook/lsNotebooks") {
      return { code: 0, data: { notebooks: [{ id: "nb-1", name: "学习笔记", closed: false }] } };
    }
    if (url === "/api/query/sql") {
      return { code: 0, data: [{ id: "d1", box: "nb-1", content: "测试笔记", hpath: "/测试笔记", updated: "20261227120000", ial: "" }] };
    }
    if (url === "/api/filetree/createDocWithMd") {
      return { code: 0, data: "d-new" };
    }
    return { code: 0, data: null };
  };
  await bridge.lsNotebooks();
  await bridge.createDoc("nb-1", "新建测试", "", { openAfter: false });
  const recent = await bridge.queryRecentDocs(14, "");
  assert.ok(Array.isArray(recent) && recent.some((d) => d.id === "d-new"));
  const nbDocs = await bridge.queryNotebookDocs("nb-1", "测试", 50);
  assert.ok(Array.isArray(nbDocs) && nbDocs.length >= 1);
  const overview = await bridge.queryNotebooksOverview(3);
  assert.equal(overview.length, 1);
  const found = await bridge.searchDocs("测试", 10);
  assert.ok(Array.isArray(found));
});

test("Daily Note creation immediately refreshes calendar dots, notebook docCount & prevents duplicates during SQLite lag", async () => {
  const bridge = new runtime.SiYuanBridge({ loadData: async () => null, saveData: async () => {} }, { showMessage: () => {} });
  bridge.isSiYuan = true;
  let createCalls = 0;
  bridge.post = async (url) => {
    if (url === "/api/notebook/lsNotebooks") {
      return { code: 0, data: { notebooks: [{ id: "nb-daily", name: "Daily Note", closed: false }] } };
    }
    if (url === "/api/filetree/createDocWithMd") {
      createCalls++;
      return { code: 0, data: `daily-doc-${createCalls}` };
    }
    // Simulate SiYuan async SQLite index lag: SQL still returns empty right after createDocWithMd!
    if (url === "/api/query/sql") {
      return { code: 0, data: [] };
    }
    return { code: 0, data: null };
  };
  bridge.openDoc = async () => {};

  const docId1 = await bridge.openOrCreateDailyNote("nb-daily", "2026-12-27");
  assert.equal(docId1, "daily-doc-1");

  // 1. Calendar immediately lights up 2026-12-27 despite stale SQLite!
  const calMap = await bridge.getDailyNoteDatesForMonth(2026, 11, "nb-daily");
  assert.equal(calMap.get("2026-12-27"), "daily-doc-1");

  // 2. Notebooks overview immediately reflects docCount = 1 & recentDocs contains 2026-12-27!
  const overview = await bridge.queryNotebooksOverview(3);
  assert.equal(overview[0].docCount, 1);
  assert.equal(overview[0].recentDocs[0].id, "daily-doc-1");

  // 3. Clicking Daily Note again within the lag window reuses daily-doc-1 without creating a duplicate!
  const docId2 = await bridge.openOrCreateDailyNote("nb-daily", "2026-12-27");
  assert.equal(docId2, "daily-doc-1");
  assert.equal(createCalls, 1);
});

test("Local SiYuan timestamp (no 8h UTC drift) & renamed doc immediately replaces stale untitled title", async () => {
  // 1. Local timestamp formats current wall-clock time as "刚刚", never UTC "-8小时前"
  const stamp = runtime.formatLocalSiYuanTimestamp(new Date());
  assert.equal(stamp.length, 14);
  assert.equal(runtime.formatSiYuanUpdated(stamp), "刚刚");

  // 2. Simulate creating "未命名笔记 2026-12-27", renaming it in SiYuan to "资政报告结构骨架图", and returning to workbench
  const bridge = new runtime.SiYuanBridge({ loadData: async () => null, saveData: async () => {} }, { showMessage: () => {} });
  bridge.isSiYuan = true;
  let sqliteIndexedRenamed = false;
  bridge.post = async (url) => {
    if (url === "/api/notebook/lsNotebooks") {
      return { code: 0, data: { notebooks: [{ id: "nb-life", name: "个人记录", closed: false }] } };
    }
    if (url === "/api/filetree/createDocWithMd") {
      return { code: 0, data: "doc-zzbg" };
    }
    if (url === "/api/query/sql") {
      if (!sqliteIndexedRenamed) return { code: 0, data: [] };
      return {
        code: 0,
        data: [
          {
            id: "doc-zzbg",
            box: "nb-life",
            content: "资政报告结构骨架图",
            hpath: "/资政报告结构骨架图",
            path: "/doc-zzbg.sy",
            updated: runtime.formatLocalSiYuanTimestamp(new Date()),
            ial: "",
          },
        ],
      };
    }
    return { code: 0, data: null };
  };
  bridge.openDoc = async () => {};

  const docId = await bridge.createDoc("nb-life", "", "", { openAfter: true });
  assert.equal(docId, "doc-zzbg");

  // Right after creation (SQLite lag): pending entry shows local timestamp ("刚刚"), NOT "8小时前"!
  const beforeRename = await bridge.queryNotebookDocs("nb-life", "", 50);
  assert.equal(beforeRename.length, 1);
  assert.equal(runtime.formatSiYuanUpdated(beforeRename[0].updated), "刚刚");

  // When SiYuan broadcasts ws-main rename before SQLite flushes, pending overlay updates immediately!
  bridge.patchPendingCreatedDoc({ id: "doc-zzbg", title: "资政报告结构骨架图" });
  const patched = await bridge.queryNotebookDocs("nb-life", "", 50);
  assert.equal(patched[0].content, "资政报告结构骨架图");
  assert.equal(patched[0].hpath, "/资政报告结构骨架图");

  // Once SQLite indexes the renamed doc, SQLite row wins and retires _pendingCreatedDocs cleanly!
  sqliteIndexedRenamed = true;
  const afterSql = await bridge.queryNotebookDocs("nb-life", "", 50);
  assert.equal(afterSql.length, 1);
  assert.equal(afterSql[0].content, "资政报告结构骨架图");
  assert.equal(bridge._pendingCreatedDocs.has("doc-zzbg"), false);
});

test("Drag-and-Drop doc classification validates targets & updates source/target immediately despite SQLite lag", async () => {
  const doc = { id: "doc-zzbg", box: "nb-life", content: "资政报告结构骨架图", hpath: "/资政报告结构骨架图", path: "/doc-zzbg.sy" };
  const folder = { id: "doc-folder", box: "nb-study", content: "咨政报告", hpath: "/咨政报告", path: "/doc-folder.sy" };

  // 1. Validation helper guards: valid cross-notebook, valid subfolder, same-location no-op, self/descendant blocked
  assert.equal(runtime.canDropDocsOnTarget([doc], { toNotebookId: "nb-study", toParentDocId: "", toParentHpath: "" }).allowed, true);
  assert.equal(runtime.canDropDocsOnTarget([doc], { toNotebookId: "nb-life", toParentDocId: "", toParentHpath: "" }).reason, "same_location");
  assert.equal(runtime.canDropDocsOnTarget([folder], { toNotebookId: "nb-study", toParentDocId: "doc-folder", toParentHpath: "/咨政报告" }).reason, "self");
  assert.equal(runtime.canDropDocsOnTarget([folder], { toNotebookId: "nb-study", toParentDocId: "child-1", toParentHpath: "/咨政报告/2026专题" }).reason, "descendant");

  // 2. Live isSiYuan move with simulated SQLite lag: source loses doc & target gains doc immediately!
  const bridge = new runtime.SiYuanBridge({ loadData: async () => null, saveData: async () => {} }, { showMessage: () => {} });
  bridge.isSiYuan = true;
  let sqliteCaughtUp = false;
  let lastMovePayload = null;
  bridge.post = async (url, payload) => {
    if (url === "/api/notebook/lsNotebooks") {
      return {
        code: 0,
        data: {
          notebooks: [
            { id: "nb-life", name: "个人记录", closed: false },
            { id: "nb-study", name: "学习笔记", closed: false },
          ],
        },
      };
    }
    if (url === "/api/filetree/moveDocsByID") {
      lastMovePayload = payload;
      return { code: 0, data: null };
    }
    if (url === "/api/query/sql") {
      const stmt = String(payload?.stmt || "");
      if (stmt.includes("GROUP BY box")) {
        return {
          code: 0,
          data: sqliteCaughtUp
            ? [{ box: "nb-life", cnt: 0, last_upd: "" }, { box: "nb-study", cnt: 1, last_upd: "20261228152300" }]
            : [{ box: "nb-life", cnt: 1, last_upd: "20261228152300" }, { box: "nb-study", cnt: 0, last_upd: "" }],
        };
      }
      if (stmt.includes("box = 'nb-life'")) {
        return { code: 0, data: sqliteCaughtUp ? [] : [{ ...doc, updated: "20261228152300", ial: "" }] };
      }
      if (stmt.includes("box = 'nb-study'")) {
        return { code: 0, data: sqliteCaughtUp ? [{ ...doc, box: "nb-study", updated: "20261228152300", ial: "" }] : [] };
      }
      // Overview recent docs query
      return {
        code: 0,
        data: [sqliteCaughtUp ? { ...doc, box: "nb-study", updated: "20261228152300" } : { ...doc, updated: "20261228152300" }],
      };
    }
    return { code: 0, data: null };
  };

  await bridge.lsNotebooks();
  const moveRes = await bridge.moveDocsToTarget([doc], { toNotebookId: "nb-study", toParentDocId: "", toParentHpath: "" });
  assert.equal(moveRes.ok, true);
  assert.deepEqual(lastMovePayload, { fromIDs: ["doc-zzbg"], toID: "nb-study" });

  // During SQLite lag (sqliteCaughtUp === false):
  const lifeDocsLag = await bridge.queryNotebookDocs("nb-life", "", 50);
  const studyDocsLag = await bridge.queryNotebookDocs("nb-study", "", 50);
  const overviewLag = await bridge.queryNotebooksOverview(3);
  assert.equal(lifeDocsLag.length, 0, "Source notebook immediately hides moved doc during SQLite lag");
  assert.equal(studyDocsLag.length, 1, "Target notebook immediately shows moved doc during SQLite lag");
  assert.equal(studyDocsLag[0].id, "doc-zzbg");
  assert.equal(overviewLag.find((n) => n.id === "nb-life").docCount, 0);
  assert.equal(overviewLag.find((n) => n.id === "nb-study").docCount, 1);

  // Once SQLite catches up: pending move retires cleanly
  sqliteCaughtUp = true;
  const studyDocsFinal = await bridge.queryNotebookDocs("nb-study", "", 50);
  assert.equal(studyDocsFinal.length, 1);
  assert.equal(bridge._pendingMovedDocs.has("doc-zzbg"), false);
});
