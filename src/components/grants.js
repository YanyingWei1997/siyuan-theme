/* Research Project Grant, Compliance & Material Assurance Module (科研项目经费与材料保障体系) */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import { todayISO, diffDaysISO } from "../utils/date.js";
import { formatMoney, formatMoneyCompact, formatPercent, downloadCSV } from "../utils/format.js";
import {
  GRANT_LIFECYCLE_STAGES,
  getExpenseMaterialStats,
  getGrantArchiveStats,
  evaluateExpenseCompliance,
  buildExpenseArchiveMarkdown,
  buildGrantArchiveItemMarkdown,
} from "../grant-compliance.js";

const REIMBURSE_STATUS = {
  pending: { label: "待报销", next: "reviewing", tone: "amber" },
  reviewing: { label: "审核中", next: "reimbursed", tone: "teal" },
  reimbursed: { label: "已报销", next: "pending", tone: "accent" },
};

export class GrantsComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.selectedGrantId = "all";
    this.expenseStatusFilter = "all";
    this.onlyMissingMaterials = false;
    this.expandedArchiveGrantIds = new Set();
  }

  async generateExpenseArchivePage(grant, expense, categoryName) {
    const { store, bridge } = this.ctx;
    const safeGrantDir = (grant.code || grant.name || "科研课题").replace(/[\\/]+/g, "-").slice(0, 26);
    const title = `${expense.date || todayISO()}-${expense.title}`.slice(0, 48);
    const md = buildExpenseArchiveMarkdown(grant, expense, categoryName);
    const docId = await bridge.createDoc(
      store.state.settings.defaultNewDocNotebookId,
      title,
      md,
      { openAfter: true, subDir: `科研经费档案/${safeGrantDir}/报销凭证` }
    );
    if (docId) {
      store.updateGrantExpense(grant.id, expense.id, { docId, docTitle: title });
      bridge.notify(`已生成并绑定思源报销归档页「${title}」`);
    }
  }

  async generateGrantArchivePage(grant, archiveItem) {
    const { store, bridge } = this.ctx;
    const safeGrantDir = (grant.code || grant.name || "科研课题").replace(/[\\/]+/g, "-").slice(0, 26);
    const stageLabel = GRANT_LIFECYCLE_STAGES.find((s) => s.key === archiveItem.stage)?.label || "课题档案";
    const title = `${stageLabel}-${archiveItem.name.split("（")[0]}`.slice(0, 48);
    const md = buildGrantArchiveItemMarkdown(grant, archiveItem);
    const docId = await bridge.createDoc(
      store.state.settings.defaultNewDocNotebookId,
      title,
      md,
      { openAfter: true, subDir: `科研经费档案/${safeGrantDir}/全周期档案` }
    );
    if (docId) {
      store.updateGrantArchive(grant.id, archiveItem.id, { docId, docTitle: title, done: true });
      bridge.notify(`已生成并关联全周期档案页「${title}」`);
    }
  }

  render(container) {
    const { store, actions, bridge } = this.ctx;
    const grants = store.state.grants || [];
    const summary = store.getGrantsSummary();
    const overallPct = formatPercent(summary.totalSpent, summary.totalBudget);
    const today = todayISO();

    container.innerHTML = "";
    const page = el("div", { className: "ch-module-page" });

    /* 1. KPI Summary Strip */
    const nearestTxt = summary.nearestDeadline
      ? `最近结题：${summary.nearestDeadline.endDate}（剩 ${Math.max(0, diffDaysISO(today, summary.nearestDeadline.endDate))} 天）`
      : "暂无在研结题期限";

    const assuranceSub = summary.incompleteExpenseCount > 0
      ? `${summary.incompleteExpenseCount} 笔缺必交材料 · 课题档案 ${summary.archiveReqDone}/${summary.archiveReqTotal}`
      : `报销材料全齐套 ✓ · 课题档案 ${summary.archiveReqDone}/${summary.archiveReqTotal}`;

    page.appendChild(
      el("div", { className: "ch-kpi-grid is-4" }, [
        this.buildKpi("立项总经费", formatMoneyCompact(summary.totalBudget), `在研课题 ${summary.activeCount} 项`, "accent"),
        this.buildKpi("已支出 / 占用", formatMoneyCompact(summary.totalSpent), `总执行率 ${overallPct}%`, "teal"),
        this.buildKpi("剩余可用经费", formatMoneyCompact(summary.remaining), nearestTxt, "purple"),
        this.buildKpi(
          "待报销 / 材料保障",
          formatMoneyCompact(summary.pendingReimburse),
          assuranceSub,
          summary.incompleteExpenseCount > 0 ? "amber" : "accent"
        ),
      ])
    );

    /* 2. Grant Cards Section (with Per-Category Budget + Full-Lifecycle Archive Dossier) */
    const topCard = el("section", { className: "ch-card ch-module-card" });
    topCard.appendChild(
      el("div", { className: "ch-card-head ch-module-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: "科研课题、科目预算与全周期保障档案" }),
        ]),
        el("div", { className: "ch-module-actions" }, [
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            title: "进入课题写作台，管理各类基金提示词与在写申报本子",
            onClick: () => store.setWorkspaceTab("proposals"),
          }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.penTool }), el("span", { text: "写课题本子" })]),
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            title: "查看高校科研经费报销标准、票据规范与禁报红线",
            onClick: () => actions.openGrantComplianceGuide(),
          }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.shield }), el("span", { text: "报销制度与标准" })]),
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            onClick: () => this.exportGrantsReportToSiYuan(),
          }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.fileText }), el("span", { text: "生成思源台账" })]),
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            onClick: () => this.exportGrantsCSV(),
          }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.download }), el("span", { text: "导出 CSV" })]),
          grants.length
            ? el("button", {
                className: "ch-gantt-btn",
                type: "button",
                text: "+ 登记支出 / AI 识票",
                onClick: () => {
                  const targetId = this.selectedGrantId !== "all" ? this.selectedGrantId : grants[0].id;
                  actions.openGrantExpenseModal(targetId, null);
                },
              })
            : null,
          el("button", {
            className: "ch-gantt-btn is-primary",
            type: "button",
            text: "+ 新建科研课题",
            onClick: () => actions.openGrantModal(null),
          }),
        ]),
      ])
    );

    if (!grants.length) {
      topCard.appendChild(el("div", { className: "ch-card-empty", text: "还没有录入科研课题，点击右上角「+ 新建科研课题」开始管理经费与材料保障" }));
    } else {
      const grid = el("div", { className: "ch-grant-cards" });
      grants.forEach((grant) => {
        const spent = (grant.expenses || []).reduce((s, e) => s + (Number(e.amount) || 0), 0);
        const remain = Math.max(0, (Number(grant.totalBudget) || 0) - spent);
        const pct = formatPercent(spent, grant.totalBudget);
        const daysLeft = grant.endDate ? diffDaysISO(today, grant.endDate) : null;
        const arcStats = getGrantArchiveStats(grant);
        const arcPct = formatPercent(arcStats.reqDone, arcStats.reqTotal);
        const isArcOpen = this.expandedArchiveGrantIds.has(grant.id);

        const catSpentMap = new Map();
        (grant.expenses || []).forEach((e) => {
          catSpentMap.set(e.categoryId, (catSpentMap.get(e.categoryId) || 0) + (Number(e.amount) || 0));
        });

        const card = el("article", { className: `ch-grant-card ${grant.status === "concluded" ? "is-concluded" : ""}` }, [
          el("div", { className: "ch-grant-card-head" }, [
            el("div", { className: "ch-grant-title-wrap" }, [
              el("div", { className: "ch-grant-badges" }, [
                grant.source ? el("span", { className: "ch-soft-tag is-journal", text: grant.source }) : null,
                grant.code ? el("span", { className: "ch-soft-tag", text: grant.code }) : null,
                daysLeft !== null && grant.status !== "concluded"
                  ? el("span", {
                      className: `ch-soft-tag ${daysLeft < 45 ? "is-warn" : ""}`,
                      text: daysLeft >= 0 ? `距结题 ${daysLeft} 天` : `已超期 ${Math.abs(daysLeft)} 天`,
                    })
                  : el("span", { className: "ch-soft-tag", text: "已结题" }),
              ]),
              el("h4", { className: "ch-grant-name", text: grant.name }),
            ]),
            el("div", { className: "ch-grant-head-acts" }, [
              grant.docId
                ? el("button", {
                    className: "ch-mini-text-btn",
                    type: "button",
                    text: "课题文档",
                    onClick: () => bridge.openDoc(grant.docId),
                  })
                : null,
              el("button", {
                className: `ch-mini-text-btn ${this.selectedGrantId === grant.id ? "is-active" : ""}`,
                type: "button",
                title: "筛选下方流水只看本课题支出",
                text: `明细 (${(grant.expenses || []).length})`,
                onClick: () => {
                  this.selectedGrantId = this.selectedGrantId === grant.id ? "all" : grant.id;
                  this.render(container);
                },
              }),
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                text: "编辑",
                onClick: () => actions.openGrantModal(grant),
              }),
              el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                text: "+ 记支出",
                onClick: () => actions.openGrantExpenseModal(grant.id, null),
              }),
            ]),
          ]),

          // Total execution bar
          el("div", { className: "ch-grant-total-bar" }, [
            el("div", { className: "ch-grant-nums" }, [
              el("span", {}, [el("small", { text: "已支出 " }), el("strong", { text: formatMoney(spent) })]),
              el("span", {}, [el("small", { text: "剩余 " }), el("strong", { className: "is-accent-text", text: formatMoney(remain) })]),
              el("span", {}, [el("small", { text: "总额 " }), el("strong", { text: formatMoney(grant.totalBudget) })]),
              el("span", { className: "ch-grant-pct-badge", text: `${pct}%` }),
            ]),
            el("div", { className: "ch-progress-track" }, [
              el("div", { className: `ch-progress-fill ${pct > 95 ? "is-warn" : ""}`, style: { width: `${pct}%` } }),
            ]),
          ]),

          // Per-category budget grid
          el("div", { className: "ch-grant-cat-grid" }, (grant.categories || []).map((cat) => {
            const cSpent = catSpentMap.get(cat.id) || 0;
            const cPct = formatPercent(cSpent, cat.budget);
            const over = cSpent > (Number(cat.budget) || 0);
            return el("div", { className: "ch-grant-cat-item" }, [
              el("div", { className: "ch-grant-cat-top" }, [
                el("span", { text: cat.name }),
                el("span", {
                  className: `ch-grant-cat-amt ${over ? "is-warn" : ""}`,
                  text: `${formatMoney(cSpent, false)} / ${formatMoney(cat.budget, false)}`,
                }),
              ]),
              el("div", { className: "ch-progress-track is-thin" }, [
                el("div", {
                  className: `ch-progress-fill ${over ? "is-warn" : cPct >= 80 ? "is-amber" : ""}`,
                  style: { width: `${Math.min(100, cPct)}%` },
                }),
              ]),
            ]);
          })),

          // Full-Lifecycle Archive Dossier Bar (立项 → 执行 → 中期 → 结题)
          this.buildGrantArchivePanel(grant, arcStats, arcPct, isArcOpen, container),
        ]);
        grid.appendChild(card);
      });
      topCard.appendChild(grid);
    }
    page.appendChild(topCard);

    /* 3. Expense & Reimbursement Ledger (with Material Completeness & Compliance Audit) */
    const ledgerCard = el("section", { className: "ch-card ch-module-card" });
    const allExpenses = [];
    grants.forEach((g) => {
      const catMap = Object.fromEntries((g.categories || []).map((c) => [c.id, c.name]));
      (g.expenses || []).forEach((e) => {
        const categoryName = catMap[e.categoryId] || "其他科目";
        const matStats = getExpenseMaterialStats(e, categoryName);
        const warnings = evaluateExpenseCompliance(e, g, categoryName);
        allExpenses.push({ grant: g, expense: e, categoryName, matStats, warnings });
      });
    });
    allExpenses.sort((a, b) => (b.expense.date || "").localeCompare(a.expense.date || ""));

    const missingTotalCount = allExpenses.filter((r) => !r.matStats.isComplete).length;
    const filteredExp = allExpenses.filter((row) => {
      if (this.selectedGrantId !== "all" && row.grant.id !== this.selectedGrantId) return false;
      if (this.expenseStatusFilter !== "all" && row.expense.status !== this.expenseStatusFilter) return false;
      if (this.onlyMissingMaterials && row.matStats.isComplete) return false;
      return true;
    });

    ledgerCard.appendChild(
      el("div", { className: "ch-card-head ch-module-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: "经费支出、报销进度与佐证材料核验" }),
          el("span", { className: "ch-card-count", text: `${filteredExp.length} 笔` }),
        ]),
        el("div", { className: "ch-module-actions" }, [
          el("button", {
            className: `ch-focus-chip ${this.onlyMissingMaterials ? "is-active" : ""} ${missingTotalCount > 0 ? "has-warn" : ""}`,
            type: "button",
            title: "筛选出必交佐证材料尚未齐全的报销记录",
            onClick: () => { this.onlyMissingMaterials = !this.onlyMissingMaterials; this.render(container); },
          }, [
            el("span", { text: "仅看缺材料" }),
            el("span", { className: "ch-focus-chip-num", text: String(missingTotalCount) }),
          ]),
          el("select", {
            className: "ch-filter-select",
            onChange: (e) => { this.selectedGrantId = e.target.value; this.render(container); },
          }, [
            el("option", { value: "all", text: "课题：全部", selected: this.selectedGrantId === "all" }),
            ...grants.map((g) => el("option", { value: g.id, text: g.name.slice(0, 20), selected: this.selectedGrantId === g.id })),
          ]),
          el("select", {
            className: "ch-filter-select",
            onChange: (e) => { this.expenseStatusFilter = e.target.value; this.render(container); },
          }, [
            ["all", "报销状态：全部"],
            ["pending", "待报销"],
            ["reviewing", "审核中"],
            ["reimbursed", "已报销"],
          ].map(([v, l]) => el("option", { value: v, text: l, selected: this.expenseStatusFilter === v }))),
        ]),
      ])
    );

    if (!filteredExp.length) {
      ledgerCard.appendChild(el("div", { className: "ch-card-empty", text: this.onlyMissingMaterials ? "太棒了！当前筛选下没有缺材料的报销记录" : "暂无符合条件的经费支出记录" }));
    } else {
      const wrap = el("div", { className: "ch-table-wrap" });
      wrap.appendChild(
        el("table", { className: "ch-data-table" }, [
          el("thead", {}, [
            el("tr", {}, [
              el("th", { text: "日期" }),
              el("th", { text: "支出事由" }),
              el("th", { text: "所属课题 / 科目" }),
              el("th", { text: "金额" }),
              el("th", { text: "材料保障（点此核对）" }),
              el("th", { text: "报销状态" }),
              el("th", { text: "思源归档 / 操作" }),
            ]),
          ]),
          el("tbody", {}, filteredExp.map(({ grant, expense, categoryName, matStats, warnings }) => {
            const st = REIMBURSE_STATUS[expense.status] || REIMBURSE_STATUS.pending;
            const severeWarn = warnings.find((w) => w.level === "error" || w.level === "warn");
            const missingNames = matStats.missingReq.map((m) => m.name.split("（")[0]).slice(0, 2).join("、");

            return el("tr", {}, [
              el("td", { className: "ch-td-num", text: expense.date || "—" }),
              el("td", { className: "ch-td-title" }, [
                el("div", { text: expense.title }),
                expense.note ? el("div", { className: "ch-td-sub", text: expense.note }) : null,
                severeWarn
                  ? el("div", { className: `ch-td-warn-inline is-${severeWarn.level}`, text: `⚠ ${severeWarn.message}` })
                  : null,
              ]),
              el("td", {}, [
                el("div", { className: "ch-td-clip", text: grant.name }),
                el("span", { className: "ch-soft-tag", text: categoryName }),
              ]),
              el("td", { className: "ch-td-money", text: formatMoney(expense.amount) }),
              el("td", {}, [
                el("div", { className: "ch-mat-cell" }, [
                  el("button", {
                    className: `ch-status-chip ${matStats.isComplete ? "is-accent" : "is-amber"}`,
                    type: "button",
                    title: matStats.isComplete
                      ? "必交佐证材料已齐全，点击查看或补充思源归档"
                      : `尚缺 ${matStats.missingReq.length} 项必交材料：${matStats.missingReq.map((m) => m.name).join("、")}`,
                    text: matStats.isComplete
                      ? `齐套 ${matStats.reqDone}/${matStats.reqTotal} ✓`
                      : `缺 ${matStats.missingReq.length} 项 (${matStats.reqDone}/${matStats.reqTotal})`,
                    onClick: () => actions.openExpenseMaterialsModal(grant.id, expense.id),
                  }),
                  !matStats.isComplete && missingNames
                    ? el("div", { className: "ch-td-sub", text: `缺：${missingNames}${matStats.missingReq.length > 2 ? "等" : ""}` })
                    : null,
                ]),
              ]),
              el("td", {}, [
                el("button", {
                  className: `ch-status-chip is-${st.tone}`,
                  type: "button",
                  title: "点击推进报销状态（待报销 → 审核中 → 已报销）",
                  text: st.label,
                  onClick: () => store.updateGrantExpense(grant.id, expense.id, { status: st.next }),
                }),
              ]),
              el("td", { className: "ch-td-acts" }, [
                el("div", { className: "ch-td-acts-inner" }, [
                  expense.docId
                    ? el("button", {
                        className: "ch-mini-text-btn is-accent",
                        type: "button",
                        title: `打开已关联思源归档页：${expense.docTitle || expense.docId}`,
                        text: "归档页",
                        onClick: () => bridge.openDoc(expense.docId),
                      })
                    : el("button", {
                        className: "ch-mini-text-btn is-ai-tint",
                        type: "button",
                        title: "在思源自动生成带佐证清单与票据粘贴区的标准化报销归档页",
                        text: "生成归档页",
                        onClick: () => this.generateExpenseArchivePage(grant, expense, categoryName),
                      }),
                  el("button", {
                    className: "ch-mini-text-btn",
                    type: "button",
                    text: "编辑",
                    onClick: () => actions.openGrantExpenseModal(grant.id, expense),
                  }),
                ]),
              ]),
            ]);
          })),
        ])
      );
      ledgerCard.appendChild(wrap);
    }

    page.appendChild(ledgerCard);
    container.appendChild(page);
  }

  buildGrantArchivePanel(grant, arcStats, arcPct, isOpen, container) {
    const { store, actions, bridge } = this.ctx;
    const panel = el("div", { className: `ch-grant-archive-panel ${isOpen ? "is-open" : ""}` });

    const head = el("div", { className: "ch-grant-archive-bar" }, [
      el("div", { className: "ch-grant-archive-summary" }, [
        el("span", { className: "ch-btn-icon-sm ch-archive-shield", html: ICONS.shield }),
        el("span", { className: "ch-grant-archive-title", text: "全周期保障档案" }),
        el("span", {
          className: `ch-soft-tag ${arcStats.reqDone >= arcStats.reqTotal ? "is-ok" : ""}`,
          text: `必交 ${arcStats.reqDone}/${arcStats.reqTotal}`,
        }),
        el("div", { className: "ch-progress-track is-thin ch-archive-mini-track" }, [
          el("div", { className: "ch-progress-fill", style: { width: `${arcPct}%` } }),
        ]),
        !isOpen && arcStats.missingReq.length
          ? el("span", {
              className: "ch-grant-archive-next",
              text: `待补：${arcStats.missingReq.slice(0, 2).map((a) => a.name.split("（")[0]).join("、")}${arcStats.missingReq.length > 2 ? "等" : ""}`,
            })
          : null,
      ]),
      el("button", {
        className: "ch-mini-text-btn",
        type: "button",
        text: isOpen ? "收起档案" : "展开档案清单",
        onClick: () => {
          if (this.expandedArchiveGrantIds.has(grant.id)) this.expandedArchiveGrantIds.delete(grant.id);
          else this.expandedArchiveGrantIds.add(grant.id);
          this.render(container);
        },
      }),
    ]);
    panel.appendChild(head);

    if (isOpen) {
      const stagesWrap = el("div", { className: "ch-archive-stages-grid" });
      GRANT_LIFECYCLE_STAGES.forEach((st) => {
        const stageItems = arcStats.list.filter((a) => a.stage === st.key);
        if (!stageItems.length) return;
        const doneCnt = stageItems.filter((a) => a.done).length;
        stagesWrap.appendChild(
          el("div", { className: "ch-archive-stage-col" }, [
            el("div", { className: "ch-archive-stage-head" }, [
              el("strong", { text: st.label }),
              el("span", { text: `${doneCnt}/${stageItems.length}` }),
            ]),
            el("div", { className: "ch-archive-item-list" }, stageItems.map((item) =>
              el("div", { className: `ch-archive-item-row ${item.done ? "is-done" : ""}` }, [
                el("label", { className: "ch-archive-check-label" }, [
                  el("input", {
                    type: "checkbox",
                    checked: item.done,
                    onChange: () => store.toggleGrantArchiveDone(grant.id, item.id),
                  }),
                  el("span", { className: "ch-archive-item-name", text: item.name }),
                  item.required ? el("span", { className: "ch-req-dot", text: "必交" }) : null,
                ]),
                el("div", { className: "ch-archive-item-acts" }, [
                  item.docId
                    ? el("button", {
                        className: "ch-mini-text-btn is-accent",
                        type: "button",
                        title: item.docTitle || item.docId,
                        text: "打开思源页",
                        onClick: () => bridge.openDoc(item.docId),
                      })
                    : el("button", {
                        className: "ch-mini-text-btn is-ai-tint",
                        type: "button",
                        title: "一键在思源新建标准化档案页并关联",
                        text: "生成思源页",
                        onClick: () => this.generateGrantArchivePage(grant, item),
                      }),
                  el("button", {
                    className: "ch-mini-text-btn",
                    type: "button",
                    title: item.docId ? "更换关联的思源文档" : "搜索并关联已有思源文档",
                    text: item.docId ? "换绑" : "关联",
                    onClick: () => actions.openGrantArchiveLinkModal(grant.id, item.id),
                  }),
                ]),
              ])
            )),
          ])
        );
      });
      panel.appendChild(stagesWrap);
    }

    return panel;
  }

  exportGrantsCSV() {
    const { store, bridge } = this.ctx;
    const rows = [];
    (store.state.grants || []).forEach((g) => {
      const catMap = Object.fromEntries((g.categories || []).map((c) => [c.id, c.name]));
      (g.expenses || []).forEach((e) => {
        const catName = catMap[e.categoryId] || "";
        const mStats = getExpenseMaterialStats(e, catName);
        rows.push([
          g.name,
          g.code,
          g.source,
          catName,
          e.date,
          e.title,
          e.amount,
          REIMBURSE_STATUS[e.status]?.label || e.status,
          `${mStats.reqDone}/${mStats.reqTotal}`,
          mStats.missingReq.map((m) => m.name).join("；"),
          e.note || "",
        ]);
      });
    });
    downloadCSV(
      `科研经费与材料保障台账-${todayISO()}.csv`,
      ["课题名称", "课题编号", "来源", "预算科目", "日期", "事由", "金额", "报销状态", "材料齐套", "尚缺必交材料", "备注"],
      rows
    );
    bridge.notify("已导出含材料齐套明细的 CSV 台账");
  }

  async exportGrantsReportToSiYuan() {
    const { store, bridge } = this.ctx;
    const summary = store.getGrantsSummary();
    const lines = [
      `# 科研项目经费执行与材料保障台账（${todayISO()}）`,
      ``,
      `- **在研课题**：${summary.activeCount} 项`,
      `- **立项总经费**：${formatMoney(summary.totalBudget)}`,
      `- **已支出/占用**：${formatMoney(summary.totalSpent)}（执行率 ${formatPercent(summary.totalSpent, summary.totalBudget)}%）`,
      `- **剩余可用经费**：${formatMoney(summary.remaining)}`,
      `- **材料保障概况**：课题全周期必交档案 ${summary.archiveReqDone}/${summary.archiveReqTotal}，报销缺件笔数 ${summary.incompleteExpenseCount} 笔`,
      ``,
    ];
    for (const g of store.state.grants || []) {
      const spent = (g.expenses || []).reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const arc = getGrantArchiveStats(g);
      lines.push(`## ${g.name}（${g.code || g.source || "科研课题"}）`);
      lines.push(`- 预算：${formatMoney(g.totalBudget)} ｜ 已支出：${formatMoney(spent)} ｜ 剩余：${formatMoney(Math.max(0, g.totalBudget - spent))} ｜ 结题日期：${g.endDate || "—"}`);
      lines.push(`- 全周期保障档案：必交已备 **${arc.reqDone}/${arc.reqTotal}**`);
      lines.push(``);
      lines.push(`### 全周期保障档案清单`);
      for (const a of arc.list) {
        const stLbl = GRANT_LIFECYCLE_STAGES.find((s) => s.key === a.stage)?.label || "";
        lines.push(`- [${a.done ? "x" : " "}] [${stLbl}] ${a.name}${a.required ? "（必交）" : ""}${a.docTitle ? ` —— 已关联《${a.docTitle}》` : ""}`);
      }
      lines.push(``);
      if ((g.expenses || []).length) {
        const catMap = Object.fromEntries((g.categories || []).map((c) => [c.id, c.name]));
        lines.push(`### 经费支出与佐证材料明细`);
        lines.push(`| 日期 | 科目 | 支出事由 | 金额 | 状态 | 材料齐套 | 缺件 / 合规提示 |`);
        lines.push(`| --- | --- | --- | ---: | --- | --- | --- |`);
        for (const e of g.expenses) {
          const catName = catMap[e.categoryId] || "其他";
          const ms = getExpenseMaterialStats(e, catName);
          const warns = evaluateExpenseCompliance(e, g, catName).filter((w) => w.level !== "info");
          const tip = [
            ms.missingReq.length ? `缺：${ms.missingReq.map((m) => m.name.split("（")[0]).join("、")}` : "材料齐套",
            ...warns.map((w) => w.message),
          ].join("；");
          lines.push(`| ${e.date} | ${catName} | ${e.title} | ${formatMoney(e.amount)} | ${REIMBURSE_STATUS[e.status]?.label || e.status} | ${ms.reqDone}/${ms.reqTotal} | ${tip} |`);
        }
        lines.push(``);
      }
    }
    await bridge.createDoc(store.state.settings.defaultNewDocNotebookId, `科研经费与材料保障台账-${todayISO()}`, lines.join("\n"));
  }

  buildKpi(label, value, sub, tone) {
    return el("div", { className: `ch-card ch-kpi-card is-${tone}` }, [
      el("div", { className: "ch-kpi-label", text: label }),
      el("div", { className: "ch-kpi-value", text: value }),
      el("div", { className: "ch-kpi-sub", text: sub }),
    ]);
  }
}
