/* Zero-Scroll High-Density Overview Bento Cockpit ("今日总览" 一屏驾驶舱):
   - Row 1: Compact 4-Column Business KPI Strip (个人记账 | 货款回收 | 科研经费 | 文献阅读)
   - Row 2 Left: Full-height Visual Notebook Shelf (内容卡片 <-> 封面书架)
   - Row 2 Right Top: Today's Focus Tasks & Overdue Alerts
   - Row 2 Right Bottom: 4-in-1 Zero-Scroll Utility Dock (日历 | 便签 | 书签 | 最近) */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import {
  todayISO,
  diffDaysISO,
  isTaskOverdue,
  isTaskToday,
  formatRelativeDateZh,
  formatSiYuanUpdated,
  buildMonthGrid,
} from "../utils/date.js";
import { formatMoney, formatMoneyCompact, formatPercent } from "../utils/format.js";
import { NotebookShelfComponent } from "./notebook-shelf.js";

const UTILITY_TABS = [
  { key: "calendar", label: "日历", icon: "calendar" },
  { key: "sticky", label: "便签", icon: "edit" },
  { key: "bookmarks", label: "书签", icon: "bookmark" },
  { key: "recent", label: "最近", icon: "clock" },
];

export class OverviewComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.notebookShelf = new NotebookShelfComponent(ctx);
    const now = new Date();
    this.calYear = now.getFullYear();
    this.calMonth = now.getMonth();
    this.dailyNoteMap = new Map();
    this._loadedCalKey = "";
  }

  invalidateCalendarCache() {
    this._loadedCalKey = "";
  }

  renderCockpit(container, { literatureDocs = [], notebooksOverview = [], recentDocs = [], nativeBookmarks = [] } = {}) {
    const { store, actions, bridge } = this.ctx;
    const today = todayISO();

    const accSummary = store.getMonthlyAccountingSummary(today.slice(0, 7));
    const recSummary = store.getReceivablesSummary();
    const grantSummary = store.getGrantsSummary();
    const readingDocs = literatureDocs.filter((d) => d.status === "reading");
    const doneLitCount = literatureDocs.filter((d) => d.status === "done" || d.status === "cited").length;

    container.innerHTML = "";
    const cockpit = el("div", { className: "ch-bento-cockpit" });

    /* ===== ROW 1: Compact Business KPI Strip (Ordered: 个人记账 -> 文献阅读 -> 科研经费 -> 货款回收; supports hiding any card) ===== */
    const kpiCards = [];

    // KPI 1: Personal Accounting (个人记账)
    if (!store.isModuleHidden("accounting")) {
      const budgetPct = formatPercent(accSummary.expense, accSummary.budget);
      const pendingReimb = store.getAllPendingReimbursements();
      kpiCards.push(
        el("article", { className: "ch-card ch-hub-card is-compact", dataset: { kpiKey: "accounting" }, onClick: () => store.setWorkspaceTab("accounting") }, [
          el("div", { className: "ch-hub-head" }, [
            el("div", { className: "ch-hub-title-row" }, [
              el("span", { className: "ch-hub-icon is-amber", html: ICONS.wallet }),
              el("span", { className: "ch-hub-title", text: "个人记账" }),
            ]),
            el("button", {
              className: "ch-mini-text-btn is-accent",
              type: "button",
              text: "+ 记一笔",
              onClick: (e) => { e.stopPropagation(); actions.openQuickAccountingModal(); },
            }),
          ]),
          el("div", { className: "ch-hub-main-metric" }, [
            el("span", { className: "ch-hub-label", text: "本月支出" }),
            el("strong", { className: "ch-hub-num", text: formatMoney(accSummary.expense) }),
          ]),
          el("div", { className: "ch-progress-track is-thin" }, [
            el("div", {
              className: `ch-progress-fill ${budgetPct >= 100 ? "is-warn" : budgetPct >= 80 ? "is-amber" : ""}`,
              style: { width: `${Math.min(100, budgetPct)}%` },
            }),
          ]),
          el("div", { className: "ch-hub-foot" }, [
            el("span", { text: pendingReimb.totalAmount > 0 ? `待报销 ${formatMoneyCompact(pendingReimb.totalAmount)}` : `结余 ${formatMoneyCompact(accSummary.net)}` }),
            el("span", { className: "ch-hub-meta", text: `预算 ${budgetPct}%` }),
          ]),
        ])
      );
    }

    // KPI 2: Literature Reading (文献阅读)
    if (!store.isModuleHidden("literature")) {
      const activePaper = readingDocs[0] || literatureDocs[0];
      kpiCards.push(
        el("article", { className: "ch-card ch-hub-card is-compact", dataset: { kpiKey: "literature" }, onClick: () => store.setWorkspaceTab("literature") }, [
          el("div", { className: "ch-hub-head" }, [
            el("div", { className: "ch-hub-title-row" }, [
              el("span", { className: "ch-hub-icon is-accent", html: ICONS.bookOpen }),
              el("span", { className: "ch-hub-title", text: "文献阅读" }),
            ]),
            el("button", {
              className: "ch-mini-text-btn is-accent",
              type: "button",
              text: "Zotero / 精读",
              onClick: (e) => {
                e.stopPropagation();
                store.mutate((s) => { s.literatureUI.viewMode = "zotero"; }, "literature");
                store.setWorkspaceTab("literature");
              },
            }),
          ]),
          el("div", { className: "ch-hub-main-metric" }, [
            el("span", { className: "ch-hub-label", text: "精读 / 总库" }),
            el("strong", { className: "ch-hub-num", text: `${readingDocs.length} / ${literatureDocs.length} 篇` }),
          ]),
          activePaper
            ? el("button", {
                className: "ch-hub-lit-pill is-compact",
                type: "button",
                title: `直达精读：${activePaper.title}`,
                onClick: (e) => { e.stopPropagation(); bridge.openDoc(activePaper.id); },
              }, [
                el("span", { className: "ch-btn-icon-xs", html: ICONS.doc }),
                el("span", { text: activePaper.title }),
              ])
            : el("div", { className: "ch-hub-meta", text: "直连思源 & Zotero 文献库" }),
          el("div", { className: "ch-hub-foot" }, [
            el("span", { text: `已读完/引用 ${doneLitCount} 篇` }),
            el("span", { className: "ch-hub-meta", text: "思源 + Zotero" }),
          ]),
        ])
      );
    }

    // KPI 3: Research Grants (科研经费)
    if (!store.isModuleHidden("grants")) {
      const grantPct = formatPercent(grantSummary.totalSpent, grantSummary.totalBudget);
      const nearest = grantSummary.nearestDeadline;
      kpiCards.push(
        el("article", { className: "ch-card ch-hub-card is-compact", dataset: { kpiKey: "grants" }, onClick: () => store.setWorkspaceTab("grants") }, [
          el("div", { className: "ch-hub-head" }, [
            el("div", { className: "ch-hub-title-row" }, [
              el("span", { className: "ch-hub-icon is-purple", html: ICONS.flask }),
              el("span", { className: "ch-hub-title", text: "科研经费" }),
            ]),
            el("button", {
              className: "ch-mini-text-btn is-accent",
              type: "button",
              text: "+ 支出",
              onClick: (e) => {
                e.stopPropagation();
                const firstGrant = store.state.grants?.[0];
                if (firstGrant) actions.openGrantExpenseModal(firstGrant.id, null);
                else actions.openGrantModal(null);
              },
            }),
          ]),
          el("div", { className: "ch-hub-main-metric" }, [
            el("span", { className: "ch-hub-label", text: "剩余可用" }),
            el("strong", { className: "ch-hub-num is-accent-text", text: formatMoneyCompact(grantSummary.remaining) }),
          ]),
          el("div", { className: "ch-progress-track is-thin" }, [
            el("div", { className: "ch-progress-fill", style: { width: `${grantPct}%` } }),
          ]),
          el("div", { className: "ch-hub-foot" }, [
            el("span", { text: grantSummary.incompleteExpenseCount > 0 ? `${grantSummary.incompleteExpenseCount} 笔缺佐证` : `执行 ${grantPct}%` }),
            el("span", { className: "ch-hub-meta", text: nearest ? `结题剩 ${Math.max(0, diffDaysISO(today, nearest.endDate))}天` : `${grantSummary.activeCount} 项在研` }),
          ]),
        ])
      );
    }

    // KPI 4: Receivables (货款回收)
    if (!store.isModuleHidden("receivables")) {
      const recPct = formatPercent(recSummary.totalPaid, recSummary.totalContract);
      kpiCards.push(
        el("article", { className: "ch-card ch-hub-card is-compact", dataset: { kpiKey: "receivables" }, onClick: () => store.setWorkspaceTab("receivables") }, [
          el("div", { className: "ch-hub-head" }, [
            el("div", { className: "ch-hub-title-row" }, [
              el("span", { className: "ch-hub-icon is-teal", html: ICONS.coins }),
              el("span", { className: "ch-hub-title", text: "货款回收" }),
            ]),
            recSummary.overdueCount > 0
              ? el("span", { className: "ch-soft-tag is-warn", text: `${recSummary.overdueCount} 逾期` })
              : el("button", {
                  className: "ch-mini-text-btn is-accent",
                  type: "button",
                  text: "+ 合同",
                  onClick: (e) => { e.stopPropagation(); actions.openReceivableModal(null); },
                }),
          ]),
          el("div", { className: "ch-hub-main-metric" }, [
            el("span", { className: "ch-hub-label", text: "待收尾款" }),
            el("strong", { className: `ch-hub-num ${recSummary.overdueCount > 0 ? "is-warn-text" : ""}`, text: formatMoneyCompact(recSummary.totalPending) }),
          ]),
          el("div", { className: "ch-progress-track is-thin" }, [
            el("div", { className: "ch-progress-fill", style: { width: `${recPct}%` } }),
          ]),
          el("div", { className: "ch-hub-foot" }, [
            el("span", { text: `已收 ${formatMoneyCompact(recSummary.totalPaid)}` }),
            el("span", { className: "ch-hub-meta", text: `回款 ${recPct}%` }),
          ]),
        ])
      );
    }

    if (kpiCards.length) {
      const kpiStrip = el("div", { className: "ch-bento-kpi-row", dataset: { cols: String(kpiCards.length) } }, kpiCards);
      cockpit.appendChild(kpiStrip);
    }

    /* ===== ROW 2: Adaptive Zero-Scroll Bento Grid ===== */
    const showShelf = !store.isModuleHidden("notebooksShelf");
    const showFocus = !store.isModuleHidden("focusTasks");
    const showUtil = !store.isModuleHidden("utilityDock");
    const hasRight = showFocus || showUtil;
    const layoutMode = showShelf && hasRight ? "split" : showShelf ? "left-only" : hasRight ? "right-only" : "empty";
    const bodyGrid = el("div", { className: "ch-bento-main-row", dataset: { layout: layoutMode } });

    // Left Bento: Visual Notebook Shelf (full height, internal scroll only if >9 notebooks)
    if (showShelf) {
      const shelfPane = el("div", { className: "ch-bento-left-pane" });
      this.notebookShelf.render(shelfPane, notebooksOverview);
      bodyGrid.appendChild(shelfPane);
    }

    // Right Bento: Split cleanly into Focus Tasks (top) + 4-in-1 Utility Dock (bottom)
    const rightStack = el("div", { className: "ch-bento-right-stack", dataset: { rows: String((showFocus ? 1 : 0) + (showUtil ? 1 : 0)) } });

    /* Right Top: Today's Focus Tasks & Urgent Alerts */
    const focusCard = el("section", { className: "ch-card ch-bento-pane-card" });
    const activeTasks = store.state.tasks
      .filter((t) => t.status !== "done")
      .sort((a, b) => {
        const rank = (t) => (isTaskOverdue(t, today) ? 0 : isTaskToday(t, today) ? 1 : t.status === "in_progress" ? 2 : 3);
        return rank(a) - rank(b);
      });

    focusCard.appendChild(
      el("div", { className: "ch-card-head ch-bento-card-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: "今日聚焦" }),
          el("span", { className: "ch-card-count", text: `${activeTasks.length}` }),
        ]),
        el("div", { className: "ch-bento-head-acts" }, [
          el("button", {
            className: "ch-mini-text-btn",
            type: "button",
            title: "添加重要节点倒计时（申博/期末/竞赛/结题）",
            text: "+ 节点",
            onClick: () => actions.openMilestoneModal(null),
          }),
          el("button", {
            className: "ch-mini-text-btn",
            type: "button",
            text: "+ 任务",
            onClick: () => actions.openTaskEditor(null),
          }),
          el("button", {
            className: "ch-mini-text-btn is-accent",
            type: "button",
            text: "看板 →",
            onClick: () => store.setWorkspaceTab("tasks"),
          }),
        ]),
      ])
    );

    const focusBody = el("div", { className: "ch-bento-scroll-body" });

    // Strategic Milestones Countdown Strip (clickable -> linked SiYuan doc or editor)
    const milestones = [...(store.state.milestones || [])]
      .sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));
    if (milestones.length) {
      const strip = el("div", { className: "ch-ms-strip", "aria-label": "重要节点倒计时" });
      milestones.forEach((ms) => {
        const days = diffDaysISO(today, ms.date);
        const dayText = days < 0 ? `过${Math.abs(days)}天` : days === 0 ? "今天" : `剩${days}天`;
        const urgentCls = days <= 7 ? "is-urgent" : "";
        const pill = el("div", { className: `ch-ms-pill is-tone-${ms.tone || "teal"} ${urgentCls}` }, [
          el("button", {
            className: "ch-ms-hit",
            type: "button",
            title: ms.docId
              ? `${ms.title}（${ms.date}）· 点击直达思源文档「${ms.docTitle || "已关联文档"}」`
              : `${ms.title}（${ms.date}）· 点击编辑或关联思源文档`,
            onClick: () => {
              if (ms.docId) bridge.openDoc(ms.docId);
              else actions.openMilestoneModal(ms);
            },
          }, [
            el("span", { className: "ch-ms-dot" }),
            el("span", { className: "ch-ms-title", text: ms.title }),
            el("strong", { className: "ch-ms-days", text: dayText }),
            ms.docId ? el("span", { className: "ch-ms-linked", title: "已关联思源文档", text: "↗" }) : null,
          ]),
          el("button", {
            className: "ch-ms-edit-btn",
            type: "button",
            title: "编辑或关联文档",
            "aria-label": `编辑节点 ${ms.title}`,
            html: ICONS.edit,
            onClick: (e) => {
              e.stopPropagation();
              actions.openMilestoneModal(ms);
            },
          }),
        ]);
        strip.appendChild(pill);
      });
      focusBody.appendChild(strip);
    }

    const urgentRecs = store.isModuleHidden("receivables") ? [] : recSummary.pendingInstallments.filter((x) => x.isOverdue || x.isSoon).slice(0, 1);
    if (urgentRecs.length) {
      const { receivable, installment, isOverdue } = urgentRecs[0];
      focusBody.appendChild(
        el("button", {
          className: `ch-overview-alert is-compact ${isOverdue ? "is-warn" : "is-amber"}`,
          type: "button",
          onClick: () => store.setWorkspaceTab("receivables"),
        }, [
          el("span", { className: "ch-btn-icon-xs", html: ICONS.alert }),
          el("span", { text: `${isOverdue ? "逾期" : "临期"}：${receivable.projectName} · ${formatMoney(installment.amount)}` }),
        ])
      );
    }

    if (!activeTasks.length) {
      focusBody.appendChild(el("div", { className: "ch-card-empty is-tight", text: "今日待办已全部完成 ✓" }));
    } else {
      const list = el("div", { className: "ch-bento-task-list" });
      activeTasks.slice(0, 8).forEach((task) => {
        const overdue = isTaskOverdue(task, today);
        const cat = store.resolveTaskCategory(task);
        list.appendChild(
          el("div", { className: "ch-bento-task-row" }, [
            el("button", {
              className: "ch-check-btn",
              type: "button",
              title: "完成任务",
              onClick: () => store.toggleTaskDone(task.id),
            }),
            el("button", {
              className: "ch-bento-task-hit",
              type: "button",
              onClick: () => actions.openTaskEditor(task),
            }, [
              el("span", { className: `ch-prio-dot is-${task.priority || "none"}` }),
              el("span", { className: "ch-bento-task-title", text: task.title }),
            ]),
            task.dueDate
              ? el("span", { className: `ch-bento-task-due ${overdue ? "is-warn" : ""}`, text: formatRelativeDateZh(task.dueDate, today) })
              : cat
              ? el("span", { className: "ch-soft-tag", text: cat.name })
              : null,
            el("button", {
              className: "ch-bento-task-del",
              type: "button",
              title: `删除任务「${task.title}」`,
              "aria-label": `删除任务 ${task.title}`,
              html: ICONS.trash,
              onClick: (e) => {
                e.stopPropagation();
                store.deleteTask(task.id);
                bridge.notify(`已删除任务「${task.title}」`);
              },
            }),
          ])
        );
      });
      focusBody.appendChild(list);
    }
    focusCard.appendChild(focusBody);
    if (showFocus) rightStack.appendChild(focusCard);

    /* Right Bottom: 4-in-1 Zero-Scroll Utility Dock (日历 | 便签 | 书签 | 最近) */
    if (showUtil) {
      const utilCard = el("section", { className: "ch-card ch-bento-pane-card" });
      const activeUtil = store.state.settings.overviewUtilityTab || "calendar";

      utilCard.appendChild(
        el("div", { className: "ch-bento-util-tabs" }, [
          el("div", { className: "ch-bento-tab-strip" }, UTILITY_TABS.map((t) =>
            el("button", {
              className: `ch-bento-util-tab ${activeUtil === t.key ? "is-active" : ""}`,
              type: "button",
              onClick: () => {
                store.mutate((s) => { s.settings.overviewUtilityTab = t.key; }, "overview");
              },
            }, [
              el("span", { className: "ch-btn-icon-xs", html: ICONS[t.icon] }),
              el("span", { text: t.label }),
            ])
          )),
          this.buildUtilityActionButton(activeUtil),
        ])
      );

      const utilBody = el("div", { className: "ch-bento-scroll-body ch-bento-util-body" });
      if (activeUtil === "calendar") {
        this.renderCompactCalendar(utilBody);
      } else if (activeUtil === "sticky") {
        this.renderCompactStickies(utilBody);
      } else if (activeUtil === "bookmarks") {
        this.renderCompactBookmarks(utilBody, nativeBookmarks);
      } else {
        this.renderCompactRecent(utilBody, recentDocs);
      }
      utilCard.appendChild(utilBody);
      rightStack.appendChild(utilCard);
    }

    if (hasRight) bodyGrid.appendChild(rightStack);
    if (layoutMode === "empty") {
      bodyGrid.appendChild(
        el("div", { className: "ch-card ch-card-empty" }, [
          el("div", { text: "当前已隐藏所有总览卡片，可随时在「设置 → 模块与集成」重新开启显示" }),
          el("button", {
            className: "ch-gantt-btn is-primary",
            type: "button",
            text: "打开卡片显示设置",
            onClick: () => actions.openSettingsModal("modules"),
          }),
        ])
      );
    }
    cockpit.appendChild(bodyGrid);
    container.appendChild(cockpit);
  }

  buildUtilityActionButton(activeUtil) {
    const { actions } = this.ctx;
    if (activeUtil === "calendar") {
      return el("button", { className: "ch-mini-text-btn is-accent", type: "button", text: "今日日记", onClick: () => actions.openDailyNote(todayISO()) });
    }
    if (activeUtil === "sticky") {
      return el("button", { className: "ch-mini-text-btn is-accent", type: "button", text: "+ 贴一张", onClick: () => actions.openStickyEditor(null) });
    }
    if (activeUtil === "bookmarks") {
      return el("button", { className: "ch-mini-text-btn is-accent", type: "button", text: "+ 管理", onClick: () => actions.openBookmarkPicker() });
    }
    return el("button", { className: "ch-mini-text-btn", type: "button", text: "刷新", onClick: () => actions.refreshSiYuanData() });
  }

  renderCompactCalendar(host) {
    const { store, bridge, actions } = this.ctx;
    const today = todayISO();
    const ymKey = `${this.calYear}-${this.calMonth}`;
    if (this._loadedCalKey !== ymKey) {
      this._loadedCalKey = ymKey;
      bridge.getDailyNoteDatesForMonth(this.calYear, this.calMonth, store.state.settings.dailyNoteNotebookId).then((map) => {
        this.dailyNoteMap = map || new Map();
        if (host.isConnected) {
          host.innerHTML = "";
          this.paintCompactCalendarBody(host, today);
        }
      });
    }
    this.paintCompactCalendarBody(host, today);
  }

  paintCompactCalendarBody(host, today) {
    const { store, actions } = this.ctx;
    const cells = buildMonthGrid(this.calYear, this.calMonth);
    const taskDateSet = new Set();
    for (const t of store.state.tasks || []) {
      if (t.status === "done") continue;
      if (t.dueDate) taskDateSet.add(t.dueDate);
      if (t.scheduledDate) taskDateSet.add(t.scheduledDate);
    }

    host.appendChild(
      el("div", { className: "ch-mini-cal-head" }, [
        el("span", { className: "ch-mini-cal-ym", text: `${this.calYear}年${this.calMonth + 1}月` }),
        el("div", { className: "ch-mini-cal-nav" }, [
          el("button", {
            className: "ch-mini-cal-btn",
            type: "button",
            html: ICONS.chevronLeft,
            onClick: () => {
              this.calMonth--;
              if (this.calMonth < 0) { this.calMonth = 11; this.calYear--; }
              host.innerHTML = "";
              this.renderCompactCalendar(host);
            },
          }),
          el("button", {
            className: "ch-mini-cal-btn is-txt",
            type: "button",
            text: "今",
            onClick: () => {
              const now = new Date();
              this.calYear = now.getFullYear();
              this.calMonth = now.getMonth();
              host.innerHTML = "";
              this.renderCompactCalendar(host);
            },
          }),
          el("button", {
            className: "ch-mini-cal-btn",
            type: "button",
            html: ICONS.chevronRight,
            onClick: () => {
              this.calMonth++;
              if (this.calMonth > 11) { this.calMonth = 0; this.calYear++; }
              host.innerHTML = "";
              this.renderCompactCalendar(host);
            },
          }),
        ]),
      ])
    );

    const grid = el("div", { className: "ch-mini-cal-grid" }, [
      ...["一", "二", "三", "四", "五", "六", "日"].map((w) => el("div", { className: "ch-mini-cal-wk", text: w })),
      ...cells.map((c) => {
        const hasDaily = this.dailyNoteMap.has(c.iso);
        const hasTask = taskDateSet.has(c.iso);
        return el("button", {
          className: `ch-mini-cal-cell ${c.inMonth ? "" : "is-out"} ${c.iso === today ? "is-today" : ""}`,
          type: "button",
          title: `${c.iso}（点击打开/创建当日日记）`,
          onClick: () => actions.openDailyNote(c.iso),
        }, [
          el("span", { text: String(c.day) }),
          hasDaily || hasTask
            ? el("span", { className: "ch-mini-cal-dots" }, [
                hasDaily ? el("i", { className: "is-daily" }) : null,
                hasTask ? el("i", { className: "is-task" }) : null,
              ])
            : null,
        ]);
      }),
    ]);
    host.appendChild(grid);
  }

  renderCompactStickies(host) {
    const { store, actions } = this.ctx;
    const notes = store.state.stickyNotes || [];
    if (!notes.length) {
      host.appendChild(el("div", { className: "ch-card-empty is-tight", text: "还没有随手便签，点右上角「+ 贴一张」" }));
      return;
    }
    const grid = el("div", { className: "ch-bento-sticky-grid" }, notes.slice(0, 6).map((note) =>
      el("article", {
        className: `ch-bento-sticky-item is-paper-${note.color || "cream"}`,
        onClick: () => actions.openStickyEditor(note),
      }, [
        el("div", { className: "ch-bento-sticky-title", text: note.title || "随手记" }),
        el("div", { className: "ch-bento-sticky-body", text: note.content || "" }),
      ])
    ));
    host.appendChild(grid);
  }

  renderCompactBookmarks(host, nativeBookmarks = []) {
    const { store, bridge } = this.ctx;
    const pinned = (store.state.pinnedDocs || []).map((p) => ({ id: p.id, title: p.title, sub: p.notebookName || "主页固定" }));
    const merged = [...pinned];
    const seen = new Set(pinned.map((x) => x.id));
    for (const nb of nativeBookmarks || []) {
      const id = nb.docId || nb.id;
      if (!seen.has(id)) {
        seen.add(id);
        merged.push({ id, title: nb.title, sub: nb.bookmarkLabel || nb.notebookName || "思源书签" });
      }
    }
    if (!merged.length) {
      host.appendChild(el("div", { className: "ch-card-empty is-tight", text: "暂无固定书签，点右上角「+ 管理」添加常用文档" }));
      return;
    }
    host.appendChild(
      el("div", { className: "ch-bento-doc-list" }, merged.slice(0, 10).map((bm) =>
        el("button", { className: "ch-bento-doc-row", type: "button", onClick: () => bridge.openDoc(bm.id) }, [
          el("span", { className: "ch-btn-icon-xs", html: ICONS.bookmark }),
          el("span", { className: "ch-bento-doc-title", text: bm.title }),
          el("span", { className: "ch-bento-doc-sub", text: bm.sub }),
        ])
      ))
    );
  }

  renderCompactRecent(host, recentDocs = []) {
    const { bridge } = this.ctx;
    if (!recentDocs.length) {
      host.appendChild(el("div", { className: "ch-card-empty is-tight", text: "暂无最近更新笔记" }));
      return;
    }
    host.appendChild(
      el("div", { className: "ch-bento-doc-list" }, recentDocs.slice(0, 10).map((d) =>
        el("button", { className: "ch-bento-doc-row", type: "button", onClick: () => bridge.openDoc(d.id) }, [
          el("span", { className: "ch-btn-icon-xs", html: ICONS.doc }),
          el("span", { className: "ch-bento-doc-title", text: d.content }),
          el("span", { className: "ch-bento-doc-sub", text: d.updated ? formatSiYuanUpdated(d.updated) : (d.notebookName || "") }),
        ])
      ))
    );
  }
}
