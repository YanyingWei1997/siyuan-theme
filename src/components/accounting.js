/* Redesigned Personal Accounting Module (个人记账 v2 — Inspired by 钱迹 × ezBookkeeping × Actual Budget):
   - Level-0 Fast Entry: One-tap presets + live calculator amount input (e.g. 18+12.5) + icon category chips + account pills (zero dropdown hunting!)
   - AI Batch Natural-Language Entry (with optional instant auto-commit)
   - Zero-Dependency WeChat Pay & Alipay CSV Bill Importer (auto UTF-8/GB18030 decoding + smart categorization + deduplication)
   - Interactive Spending Heatmap Calendar + Pure-SVG Donut Chart + Daily Spend Trend Chart + Inline Hover Repeat/Edit/Delete */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import { todayISO, addDaysISO, buildMonthGrid } from "../utils/date.js";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, ACCOUNTS } from "../store.js";
import { formatMoney, formatPercent, downloadCSV } from "../utils/format.js";
import {
  getCategoryVisual,
  evalQuickAmountExpr,
  decodeBillBytes,
  parseBillCsvText,
  REIMBURSE_STATUS_META,
  normalizeReimburseStatus,
} from "../accounting-engine.js";

function shiftMonth(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthZh(ym) {
  const [y, m] = ym.split("-");
  return `${y}年${Number(m)}月`;
}

function daysInMonth(ym) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

export class AccountingComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.entryMode = "fast"; // "fast" | "ai" | "import"
    this.rightView = "ledger"; // "ledger" | "trend"
    this.quickType = "expense";
    this.quickAmountRaw = "";
    this.quickCategory = "";
    this.quickAccount = "";
    this.quickDate = todayISO();
    this.quickNote = "";
    this.quickReimburseStatus = "none"; // "none" | "pending"
    this.quickInvoiceReady = false;
    this.quickReimburseGrantId = "";
    this.activePresetId = "";
    this.editingPresets = false;
    this.editingPresetId = "";
    this.presetDraft = null;

    this.typeFilter = "all"; // "all" | "expense" | "income" | "reimburse_pending" | "reimburse_done"
    this.crossMonthReimburse = false;
    this.categoryFilter = "";
    this.dateFilter = "";
    this.searchQuery = "";

    this.aiText = "";
    this.aiParsed = null;
    this.aiLoading = false;

    this.importResult = null;
    this.importPasteText = "";
  }

  render(container) {
    const { store, actions, bridge, ai } = this.ctx;
    const accState = store.state.accounting || {};
    const ym = accState.viewMonth || todayISO().slice(0, 7);
    const summary = store.getMonthlyAccountingSummary(ym);
    const allReimb = store.getAllPendingReimbursements();
    const grantMap = new Map((store.state.grants || []).map((g) => [g.id, g]));
    const budgetPct = formatPercent(summary.expense, summary.budget);
    const selfBudgetPct = formatPercent(summary.selfExpense, summary.budget);

    // Remember habit defaults (like 钱迹!)
    const catList = this.quickType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!this.quickCategory || !catList.includes(this.quickCategory)) {
      const remembered = this.quickType === "expense" ? accState.lastCategory : INCOME_CATEGORIES[0];
      this.quickCategory = catList.includes(remembered) ? remembered : catList[0];
    }
    if (!this.quickAccount || !ACCOUNTS.includes(this.quickAccount)) {
      this.quickAccount = ACCOUNTS.includes(accState.lastAccount) ? accState.lastAccount : ACCOUNTS[0];
    }

    const totalDays = daysInMonth(ym);
    const today = todayISO();
    const elapsedDays = ym === today.slice(0, 7) ? Math.max(1, Number(today.slice(8, 10))) : totalDays;
    const avgDaily = summary.expense / elapsedDays;
    const dailyBudget = summary.budget / totalDays;

    container.innerHTML = "";
    const page = el("div", { className: "ch-module-page" });

    /* ===== 1. Month Switcher + KPI Strip ===== */
    page.appendChild(
      el("div", { className: "ch-acc-month-bar" }, [
        el("div", { className: "ch-cal-nav-btns" }, [
          el("button", {
            className: "ch-gantt-btn is-sq",
            type: "button",
            title: "上个月",
            html: ICONS.chevronLeft,
            onClick: () => {
              this.dateFilter = "";
              store.mutate((s) => { s.accounting.viewMonth = shiftMonth(ym, -1); }, "accounting");
            },
          }),
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            text: formatMonthZh(ym),
            title: "点击回到本月",
            onClick: () => {
              this.dateFilter = "";
              store.mutate((s) => { s.accounting.viewMonth = todayISO().slice(0, 7); }, "accounting");
            },
          }),
          el("button", {
            className: "ch-gantt-btn is-sq",
            type: "button",
            title: "下个月",
            html: ICONS.chevronRight,
            onClick: () => {
              this.dateFilter = "";
              store.mutate((s) => { s.accounting.viewMonth = shiftMonth(ym, 1); }, "accounting");
            },
          }),
        ]),
        el("div", { className: "ch-module-actions" }, [
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            onClick: () => actions.openBudgetModal(),
          }, [el("span", { text: `月度预算：${formatMoney(summary.budget)}` })]),
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            onClick: () => this.exportMonthlyReportToSiYuan(summary),
          }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.fileText }), el("span", { text: "生成思源月报" })]),
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            onClick: () => this.exportCSV(summary),
          }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.download }), el("span", { text: "导出 CSV" })]),
        ]),
      ])
    );

    const expCount = summary.entries.filter((e) => e.type === "expense").length;
    const incCount = summary.entries.filter((e) => e.type === "income").length;
    const isReimbFilterActive = this.typeFilter === "reimburse_pending";
    const reimbSub = allReimb.totalAmount > summary.reimbursePending
      ? `本月 ${summary.reimbursePendingCount} 笔 · 跨月累计 ${formatMoney(allReimb.totalAmount)}`
      : summary.reimbursePendingCount > 0
        ? `${summary.reimbursePendingCount} 笔待报${summary.reimburseMissingInvoice ? ` · 待开票 ${summary.reimburseMissingInvoice} 笔` : " · 发票齐 ✓"}${summary.reimburseDone > 0 ? ` · 已报 ${formatMoney(summary.reimburseDone)}` : ""}`
        : summary.reimburseDone > 0
          ? `本月已报销 ${formatMoney(summary.reimburseDone)}（${summary.reimburseDoneCount} 笔）`
          : "记账时可一键标为可报销";

    page.appendChild(
      el("div", { className: "ch-kpi-grid is-4" }, [
        this.buildKpi(
          "本月支出",
          formatMoney(summary.expense),
          summary.reimburseTotal > 0
            ? `自费 ${formatMoney(summary.selfExpense)} · 可报销 ${formatMoney(summary.reimburseTotal)}`
            : `日均 ${formatMoney(avgDaily)} · 共 ${expCount} 笔`,
          "warn"
        ),
        this.buildKpi(
          "本月收入 · 结余",
          formatMoney(summary.income),
          `净结余 ${summary.net >= 0 ? "+" : ""}${formatMoney(summary.net)} · 共 ${incCount} 笔`,
          "accent"
        ),
        el("div", {
          className: `ch-card ch-kpi-card is-amber ch-kpi-clickable ${isReimbFilterActive ? "is-selected" : ""}`,
          title: "点击直接筛选待报销垫付流水",
          onClick: () => {
            this.typeFilter = isReimbFilterActive ? "all" : "reimburse_pending";
            this.rightView = "ledger";
            this.render(container);
          },
        }, [
          el("div", { className: "ch-kpi-label-row" }, [
            el("span", { className: "ch-kpi-label", text: "待报销垫付" }),
            el("span", {
              className: `ch-kpi-filter-hint ${isReimbFilterActive ? "is-on" : ""}`,
              text: isReimbFilterActive ? "筛选中 ×" : "筛选 ↗",
            }),
          ]),
          el("div", { className: "ch-kpi-value", text: formatMoney(summary.reimbursePending) }),
          el("div", { className: "ch-kpi-sub", text: reimbSub }),
        ]),
        el("div", { className: "ch-card ch-kpi-card is-purple" }, [
          el("div", { className: "ch-kpi-label", text: `预算进度 · 日均限额 ${formatMoney(dailyBudget)}` }),
          el("div", { className: "ch-kpi-value", text: `${budgetPct}%` }),
          el("div", { className: "ch-progress-track is-thin", style: { marginTop: "6px" } }, [
            el("div", {
              className: `ch-progress-fill ${budgetPct >= 100 ? "is-warn" : budgetPct >= 80 ? "is-amber" : ""}`,
              style: { width: `${Math.min(100, budgetPct)}%` },
            }),
          ]),
          el("div", {
            className: "ch-kpi-sub",
            text: summary.expense <= summary.budget
              ? `剩余可用 ${formatMoney(summary.budget - summary.expense)}${summary.reimburseTotal > 0 ? `（自费占 ${selfBudgetPct}%）` : ""}`
              : `已超预算 ${formatMoney(summary.expense - summary.budget)}`,
          }),
        ]),
      ])
    );

    /* ===== 2. Hero Level-0 Fast-Entry Cockpit (Clean Claude-Style Structured Composer) ===== */
    const quickCard = el("section", { className: "ch-card ch-acc-fast-dock" });
    quickCard.appendChild(
      el("div", { className: "ch-qe-mode-bar" }, [
        el("div", { className: "ch-view-switch" }, [
          el("button", {
            className: `ch-view-switch-btn ${this.entryMode === "fast" ? "is-active" : ""}`,
            type: "button",
            text: "极速记一笔",
            onClick: () => { this.entryMode = "fast"; this.render(container); },
          }),
          el("button", {
            className: `ch-view-switch-btn ${this.entryMode === "ai" ? "is-active" : ""}`,
            type: "button",
            onClick: () => { this.entryMode = "ai"; this.render(container); },
          }, [el("span", { className: "ch-btn-icon-xs", html: ICONS.sparkles }), el("span", { text: "一句话批量记" })]),
          el("button", {
            className: `ch-view-switch-btn ${this.entryMode === "import" ? "is-active" : ""}`,
            type: "button",
            onClick: () => { this.entryMode = "import"; this.render(container); },
          }, [el("span", { className: "ch-btn-icon-xs", html: ICONS.download }), el("span", { text: "导入微信 / 支付宝账单" })]),
        ]),
        this.entryMode === "fast"
          ? el("div", { className: "ch-qe-bar-right" }, [
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                title: "把当前输入的金额、分类和账户保存为底部「一键速记」模板",
                text: "+ 存为速记",
                onClick: () => {
                  const parsed = evalQuickAmountExpr(this.quickAmountRaw);
                  if (!parsed.ok) {
                    bridge.notify("先输入金额，再点「+ 存为速记」保存模板", true);
                    container.querySelector(".ch-acc-hero-amount")?.focus();
                    return;
                  }
                  store.addAccountingPreset({
                    label: this.quickNote || this.quickCategory,
                    type: this.quickType,
                    amount: parsed.value,
                    category: this.quickCategory,
                    account: this.quickAccount,
                    note: this.quickNote || this.quickCategory,
                    reimburseStatus: this.quickType === "income" ? "none" : this.quickReimburseStatus,
                  });
                  bridge.notify(`已保存「${this.quickNote || this.quickCategory} ¥${parsed.value}」到一键速记 ✓`);
                },
              }),
              el("button", {
                className: `ch-mini-text-btn ${this.editingPresets ? "is-accent" : ""}`,
                type: "button",
                title: "修改或删除一键速记模板的默认金额、名称与分类",
                text: this.editingPresets ? "完成编辑" : "管理速记",
                onClick: () => {
                  this.editingPresets = !this.editingPresets;
                  if (!this.editingPresets) {
                    this.editingPresetId = "";
                    this.presetDraft = null;
                  }
                  this.render(container);
                },
              }),
            ])
          : el("span", {
              className: "ch-qe-hint",
              text: this.entryMode === "ai"
                ? "直接粘贴一段文字或聊天记录，自动拆成多笔收支"
                : "支持微信支付 / 支付宝 CSV（自动解 GBK 编码 · 自动分类 · 去重）",
            }),
      ])
    );

    if (this.entryMode === "fast") {
      this.renderFastEntryBody(quickCard, container, ym, catList);
    } else if (this.entryMode === "ai") {
      this.renderAiBatchBody(quickCard, container, ym);
    } else {
      this.renderBillImportBody(quickCard, container, ym);
    }
    page.appendChild(quickCard);

    /* ===== 3. Two-Column Insights (Calendar Heatmap + SVG Donut) & Ledger / Daily Trend ===== */
    const bodyGrid = el("div", { className: "ch-acc-grid" });

    // Left Insights Column
    const leftCol = el("div", { className: "ch-acc-left-stack" });

    // 3A. Spending Heatmap Calendar (click any day to filter!)
    leftCol.appendChild(this.buildSpendingCalendarCard(summary, container));

    // 3B. SVG Donut + Clickable Category Bars + Account Cashflow
    leftCol.appendChild(this.buildCategoryAndAccountCard(summary, container));

    // Right Column: Ledger <-> Daily Trend Chart
    const rightCard = el("section", { className: "ch-card ch-module-card" });
    const baseEntries =
      this.typeFilter === "reimburse_pending" && this.crossMonthReimburse
        ? allReimb.entries
        : summary.entries;
    const filteredEntries = baseEntries
      .filter((e) => {
        const rst = normalizeReimburseStatus(e.reimburseStatus);
        if (this.typeFilter === "expense" && e.type !== "expense") return false;
        if (this.typeFilter === "income" && e.type !== "income") return false;
        if (this.typeFilter === "reimburse_pending" && (e.type !== "expense" || (rst !== "pending" && rst !== "submitted"))) return false;
        if (this.typeFilter === "reimburse_done" && (e.type !== "expense" || rst !== "reimbursed")) return false;
        if (this.categoryFilter && e.category !== this.categoryFilter) return false;
        if (this.dateFilter && e.date !== this.dateFilter) return false;
        if (this.searchQuery.trim()) {
          const q = this.searchQuery.trim().toLowerCase();
          const gName = e.reimburseGrantId ? (grantMap.get(e.reimburseGrantId)?.name || "") : "";
          const rLbl = REIMBURSE_STATUS_META[rst]?.label || "";
          if (!`${e.category} ${e.note} ${e.account} ${e.date} ${gName} ${rLbl}`.toLowerCase().includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || 0) - (a.createdAt || 0));

    const pendingChipCnt = this.crossMonthReimburse ? allReimb.count : summary.reimbursePendingCount;
    rightCard.appendChild(
      el("div", { className: "ch-card-head ch-module-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: this.rightView === "ledger" ? "收支流水明细" : "每日消费趋势" }),
          el("span", { className: "ch-card-count", text: `${filteredEntries.length} 笔` }),
          this.dateFilter
            ? el("button", {
                className: "ch-filter-clear-chip",
                type: "button",
                text: `${this.dateFilter} ×`,
                onClick: () => { this.dateFilter = ""; this.render(container); },
              })
            : null,
          this.categoryFilter
            ? el("button", {
                className: "ch-filter-clear-chip",
                type: "button",
                text: `${this.categoryFilter} ×`,
                onClick: () => { this.categoryFilter = ""; this.render(container); },
              })
            : null,
        ]),
        el("div", { className: "ch-module-actions" }, [
          el("div", { className: "ch-view-switch" }, [
            el("button", {
              className: `ch-view-switch-btn ${this.rightView === "ledger" ? "is-active" : ""}`,
              type: "button",
              text: "流水明细",
              onClick: () => { this.rightView = "ledger"; this.render(container); },
            }),
            el("button", {
              className: `ch-view-switch-btn ${this.rightView === "trend" ? "is-active" : ""}`,
              type: "button",
              text: "每日趋势",
              onClick: () => { this.rightView = "trend"; this.render(container); },
            }),
          ]),
          this.rightView === "ledger"
            ? el("div", { className: "ch-focus-chips" }, [
                ["all", "全部"],
                ["expense", "支出"],
                ["income", "收入"],
                ["reimburse_pending", pendingChipCnt > 0 ? `待报销 ${pendingChipCnt}` : "待报销"],
                ["reimburse_done", "已报销"],
              ].map(([k, lbl]) =>
                el("button", {
                  className: `ch-focus-chip ${this.typeFilter === k ? "is-active" : ""} ${k === "reimburse_pending" && pendingChipCnt > 0 ? "has-reimb" : ""}`,
                  type: "button",
                  text: lbl,
                  onClick: () => {
                    this.typeFilter = k;
                    if (k !== "reimburse_pending") this.crossMonthReimburse = false;
                    this.render(container);
                  },
                })
              ))
            : null,
          this.rightView === "ledger"
            ? el("div", { className: "ch-inline-search" }, [
                el("span", { className: "ch-inline-search-icon", html: ICONS.search }),
                el("input", {
                  className: "ch-inline-search-input",
                  type: "text",
                  placeholder: "搜分类/备注/课题...",
                  value: this.searchQuery,
                  onInput: (e) => { this.searchQuery = e.target.value; this.render(container); },
                }),
              ])
            : null,
        ]),
      ])
    );

    if (this.rightView === "ledger" && (this.typeFilter === "reimburse_pending" || this.typeFilter === "reimburse_done")) {
      const rTotal = filteredEntries.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const rMissInv = filteredEntries.filter((e) => !e.invoiceReady).length;
      const isPendingView = this.typeFilter === "reimburse_pending";
      rightCard.appendChild(
        el("div", { className: "ch-acc-reimb-strip" }, [
          el("div", { className: "ch-acc-reimb-strip-info" }, [
            el("strong", {
              text: `${isPendingView ? (this.crossMonthReimburse ? "跨月全部待报销" : `${formatMonthZh(ym)}待报销`) : `${formatMonthZh(ym)}已报销`} ${filteredEntries.length} 笔 · 合计 ${formatMoney(rTotal)}`,
            }),
            isPendingView && filteredEntries.length
              ? el("span", {
                  className: `ch-acc-reimb-strip-sub ${rMissInv > 0 ? "is-warn" : ""}`,
                  text: rMissInv > 0 ? `其中 ${rMissInv} 笔待补发票` : "发票已全部齐备 ✓",
                })
              : null,
          ]),
          el("div", { className: "ch-acc-reimb-strip-acts" }, [
            isPendingView && (allReimb.count > summary.reimbursePendingCount || this.crossMonthReimburse)
              ? el("button", {
                  className: `ch-mini-text-btn ${this.crossMonthReimburse ? "is-accent" : ""}`,
                  type: "button",
                  text: this.crossMonthReimburse ? `仅看本月 (${summary.reimbursePendingCount})` : `含跨月全部 (${allReimb.count})`,
                  onClick: () => { this.crossMonthReimburse = !this.crossMonthReimburse; this.render(container); },
                })
              : null,
            filteredEntries.length
              ? el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: "生成思源报销单",
                  onClick: () => this.exportReimbursementChecklistToSiYuan(filteredEntries, grantMap, isPendingView),
                })
              : null,
            filteredEntries.length
              ? el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: "导出 CSV",
                  onClick: () => this.exportReimbursementCSV(filteredEntries, grantMap, isPendingView),
                })
              : null,
          ]),
        ])
      );
    }

    if (this.rightView === "trend") {
      rightCard.appendChild(this.buildDailyTrendChart(summary, dailyBudget, container));
    } else {
      this.renderLedgerBody(rightCard, filteredEntries, container, grantMap);
    }

    bodyGrid.appendChild(leftCol);
    bodyGrid.appendChild(rightCard);
    page.appendChild(bodyGrid);
    container.appendChild(page);
  }

  /* ===== Mode 1: Clean Claude-Style Fast Entry (Unified Composer + Aligned Category/Account Rows + Editable Presets) ===== */
  renderFastEntryBody(quickCard, container, ym, catList) {
    const { store, bridge } = this.ctx;
    const presets = store.state.accounting.presets || [];
    const today = todayISO();
    const yesterday = addDaysISO(today, -1);

    // 1) Core Unified Input Row (5 balanced 40px controls: Type | Amount | Note | Unified Date Capsule | Primary CTA)
    const calcBadge = el("span", { className: "ch-acc-calc-badge is-hidden" });
    const updateCalcPreview = () => {
      const res = evalQuickAmountExpr(this.quickAmountRaw);
      if (res.isExpr && res.ok) {
        calcBadge.textContent = `= ¥${res.value}`;
        calcBadge.classList.remove("is-hidden");
      } else {
        calcBadge.textContent = "";
        calcBadge.classList.add("is-hidden");
      }
    };

    const submitFast = () => {
      const parsed = evalQuickAmountExpr(this.quickAmountRaw);
      if (!parsed.ok) {
        bridge.notify("请输入金额或算式，例如 28.5 或 18+12", true);
        container.querySelector(".ch-acc-hero-amount")?.focus();
        return;
      }
      const d = this.quickDate || today;
      const noteVal = this.quickNote;
      const catVal = this.quickCategory;
      const acctVal = this.quickAccount;
      const typeVal = this.quickType;
      const reimbVal = typeVal === "income" ? "none" : this.quickReimburseStatus;
      const invVal = typeVal === "income" ? false : this.quickInvoiceReady;
      const grantVal = typeVal === "income" ? "" : this.quickReimburseGrantId;
      this.quickAmountRaw = "";
      this.quickNote = "";
      this.activePresetId = "";
      this.quickInvoiceReady = false;
      this.quickReimburseStatus = acctVal === "公务卡" && typeVal === "expense" ? "pending" : "none";
      store.addAccountingEntry({
        type: typeVal,
        amount: parsed.value,
        category: catVal,
        account: acctVal,
        date: d,
        note: noteVal,
        reimburseStatus: reimbVal,
        invoiceReady: invVal,
        reimburseGrantId: reimbVal !== "none" ? grantVal : "",
      });
      if (!d.startsWith(ym)) {
        store.mutate((s) => { s.accounting.viewMonth = d.slice(0, 7); }, "accounting");
      }
      const reimbHint = reimbVal === "pending" ? ` · 可报销${invVal ? "（有票）" : ""}` : "";
      const lbl = `${catVal}${noteVal ? ` · ${noteVal}` : ""}${reimbHint}`;
      bridge.notify(`已记入${typeVal === "income" ? "收入" : "支出"} ${formatMoney(parsed.value)}（${lbl}）✓`);
      requestAnimationFrame(() => container.querySelector(".ch-acc-hero-amount")?.focus());
    };

    const amtInp = el("input", {
      className: "ch-acc-hero-amount",
      type: "text",
      inputmode: "decimal",
      placeholder: "0.00 或 18+12.5",
      value: this.quickAmountRaw,
      onInput: (e) => {
        this.quickAmountRaw = e.target.value;
        updateCalcPreview();
      },
      onKeydown: (e) => {
        if (e.key === "Enter" && !e.isComposing) submitFast();
      },
    });
    updateCalcPreview();

    const noteInp = el("input", {
      className: "ch-input ch-acc-note-input",
      type: "text",
      placeholder: "备注（可选，回车立即记账）",
      value: this.quickNote,
      onInput: (e) => { this.quickNote = e.target.value; },
      onKeydown: (e) => {
        if (e.key === "Enter" && !e.isComposing) submitFast();
      },
    });

    quickCard.appendChild(
      el("div", { className: "ch-acc-fast-main-row" }, [
        // 1. Type Switch
        el("div", { className: "ch-view-switch ch-acc-type-switch" }, [
          el("button", {
            className: `ch-view-switch-btn ${this.quickType === "expense" ? "is-active" : ""}`,
            type: "button",
            text: "支出",
            onClick: () => { this.quickType = "expense"; this.quickCategory = ""; this.activePresetId = ""; this.render(container); },
          }),
          el("button", {
            className: `ch-view-switch-btn ${this.quickType === "income" ? "is-active" : ""}`,
            type: "button",
            text: "收入",
            onClick: () => { this.quickType = "income"; this.quickCategory = ""; this.activePresetId = ""; this.render(container); },
          }),
        ]),
        // 2. Amount Input with Inline Calculator Preview
        el("div", { className: `ch-acc-amount-box ${this.quickType === "income" ? "is-inc" : "is-exp"}` }, [
          el("span", { className: "ch-acc-yen", text: "¥" }),
          amtInp,
          calcBadge,
        ]),
        // 3. Note Input
        noteInp,
        // 4. Unified Date Capsule (今 | 昨 | YYYY-MM-DD in ONE tidy bordered control)
        el("div", { className: "ch-acc-date-capsule" }, [
          el("button", {
            className: `ch-acc-date-seg ${this.quickDate === today ? "is-active" : ""}`,
            type: "button",
            text: "今",
            title: `今天 (${today})`,
            onClick: () => { this.quickDate = today; this.render(container); },
          }),
          el("button", {
            className: `ch-acc-date-seg ${this.quickDate === yesterday ? "is-active" : ""}`,
            type: "button",
            text: "昨",
            title: `昨天 (${yesterday})`,
            onClick: () => { this.quickDate = yesterday; this.render(container); },
          }),
          el("input", {
            className: "ch-acc-date-native",
            type: "date",
            value: this.quickDate,
            onChange: (e) => { this.quickDate = e.target.value || today; this.render(container); },
          }),
        ]),
        // 5. Primary Commit CTA
        el("button", {
          className: "ch-gantt-btn is-primary ch-acc-commit-btn",
          type: "button",
          text: "+ 记一笔",
          onClick: submitFast,
        }),
      ])
    );

    // 2) Clean Aligned Metadata Rows (分类 / 账户 / 速记 all locked to one left label column — ZERO orphan wrapping!)
    const metaDeck = el("div", { className: "ch-acc-meta-deck" });

    // Row A: Categories (clean refined color-dot pills — ALL 9 fit cleanly on ONE line!)
    metaDeck.appendChild(
      el("div", { className: "ch-acc-meta-row" }, [
        el("span", { className: "ch-acc-meta-lbl", text: "分类" }),
        el("div", { className: "ch-acc-cat-chips" }, catList.map((cat) => {
          const vis = getCategoryVisual(cat);
          const isAct = this.quickCategory === cat;
          return el("button", {
            className: `ch-acc-cat-chip ${isAct ? "is-active" : ""}`,
            type: "button",
            style: { "--cat-color": vis.color },
            onClick: () => {
              this.quickCategory = cat;
              this.render(container);
              requestAnimationFrame(() => container.querySelector(".ch-acc-hero-amount")?.focus());
            },
          }, [
            el("span", { className: "ch-acc-cat-dot" }),
            el("span", { text: cat }),
          ]);
        })),
      ])
    );

    // Row B: Account segmented pills + inline Reimbursement toggle (only for expenses!)
    const grants = store.state.grants || [];
    const isReimbOn = this.quickType === "expense" && this.quickReimburseStatus === "pending";
    metaDeck.appendChild(
      el("div", { className: "ch-acc-meta-row" }, [
        el("span", { className: "ch-acc-meta-lbl", text: "账户" }),
        el("div", { className: "ch-acc-acct-row-inner" }, [
          el("div", { className: "ch-acc-acct-pills" }, ACCOUNTS.map((acct) =>
            el("button", {
              className: `ch-acc-acct-pill ${this.quickAccount === acct ? "is-active" : ""}`,
              type: "button",
              text: acct,
              onClick: () => {
                this.quickAccount = acct;
                if (this.quickType === "expense" && acct === "公务卡" && this.quickReimburseStatus === "none") {
                  this.quickReimburseStatus = "pending";
                }
                this.render(container);
                requestAnimationFrame(() => container.querySelector(".ch-acc-hero-amount")?.focus());
              },
            })
          )),
          this.quickType === "expense"
            ? el("div", { className: "ch-acc-reimb-inline" }, [
                el("span", { className: "ch-acc-reimb-lbl", text: "报销" }),
                el("div", { className: "ch-acc-acct-pills ch-acc-reimb-switch" }, [
                  el("button", {
                    className: `ch-acc-acct-pill ${!isReimbOn ? "is-active" : ""}`,
                    type: "button",
                    text: "自费",
                    onClick: () => {
                      this.quickReimburseStatus = "none";
                      this.quickInvoiceReady = false;
                      this.render(container);
                    },
                  }),
                  el("button", {
                    className: `ch-acc-acct-pill ${isReimbOn ? "is-active is-reimb-on" : ""}`,
                    type: "button",
                    title: "标记为可报销垫付款（选中公务卡时自动开启）",
                    text: "可报销",
                    onClick: () => {
                      this.quickReimburseStatus = "pending";
                      this.render(container);
                    },
                  }),
                ]),
                isReimbOn
                  ? el("button", {
                      className: `ch-acc-inv-pill ${this.quickInvoiceReady ? "is-ready" : ""}`,
                      type: "button",
                      title: "标记是否已取得电子发票或纸质票据",
                      text: this.quickInvoiceReady ? "✓ 有发票" : "待开票",
                      onClick: () => {
                        this.quickInvoiceReady = !this.quickInvoiceReady;
                        this.render(container);
                      },
                    })
                  : null,
                isReimbOn && grants.length
                  ? el("select", {
                      className: "ch-acc-reimb-grant-sel",
                      title: "可选关联科研课题，后续可一键同步至科研经费台账",
                      onChange: (e) => { this.quickReimburseGrantId = e.target.value; },
                    }, [
                      el("option", { value: "", text: "不限课题/部门报销", selected: !this.quickReimburseGrantId }),
                      ...grants.map((g) =>
                        el("option", {
                          value: g.id,
                          text: (g.source ? `${g.source} · ` : "") + g.name.slice(0, 14),
                          selected: this.quickReimburseGrantId === g.id,
                        })
                      ),
                    ])
                  : null,
              ])
            : el("span", {
                className: "ch-acc-meta-tip",
                text: "点击下方速记可改金额后回车；点右侧 ⚡ 直接按默认金额入账",
              }),
        ]),
      ])
    );

    // Row C: Editable Quick Presets Strip (Click chip body = load & highlight amount for instant edit | Click ⚡ = 0.5s direct book | 编辑 = modify default amount/name!)
    if (presets.length) {
      metaDeck.appendChild(
        el("div", { className: "ch-acc-meta-row is-preset-row" }, [
          el("span", { className: "ch-acc-meta-lbl", text: "速记" }),
          el("div", { className: "ch-acc-preset-strip" }, [
            ...presets.map((pre) => {
              const vis = getCategoryVisual(pre.category);
              const isSelected = this.editingPresets
                ? this.editingPresetId === pre.id
                : this.activePresetId === pre.id;
              return el("div", {
                className: `ch-acc-preset-chip ${isSelected ? "is-active" : ""} ${this.editingPresets ? "is-edit-mode" : ""}`,
                style: { "--cat-color": vis.color },
              }, [
                el("button", {
                  className: "ch-acc-preset-hit",
                  type: "button",
                  title: this.editingPresets
                    ? `点击编辑「${pre.label}」的默认金额、名称或分类`
                    : `填入「${pre.label} ¥${pre.amount}」并选中金额，可直接改金额后回车入账`,
                  onClick: () => {
                    if (this.editingPresets) {
                      this.editingPresetId = pre.id;
                      this.presetDraft = {
                        label: pre.label,
                        amount: String(pre.amount),
                        category: pre.category,
                        account: pre.account,
                        type: pre.type || "expense",
                        note: pre.note || pre.label,
                        reimburseStatus: pre.type === "income" ? "none" : normalizeReimburseStatus(pre.reimburseStatus),
                      };
                      this.render(container);
                      requestAnimationFrame(() => container.querySelector(".ch-acc-pre-amt-inp")?.focus());
                      return;
                    }
                    // Load into composer & auto-select amount so user can either change amount (e.g. type "24"+Enter) OR hit Enter immediately!
                    this.quickType = pre.type || "expense";
                    this.quickCategory = pre.category;
                    this.quickAccount = pre.account;
                    this.quickNote = pre.note || pre.label;
                    this.quickAmountRaw = String(pre.amount);
                    this.quickReimburseStatus = this.quickType === "income" ? "none" : normalizeReimburseStatus(pre.reimburseStatus);
                    this.activePresetId = pre.id;
                    this.render(container);
                    requestAnimationFrame(() => {
                      const inp = container.querySelector(".ch-acc-hero-amount");
                      if (inp) {
                        inp.focus();
                        inp.select();
                      }
                    });
                  },
                }, [
                  el("span", { className: "ch-acc-cat-dot" }),
                  el("span", { text: pre.label }),
                  el("strong", { text: `¥${pre.amount}` }),
                  pre.type !== "income" && normalizeReimburseStatus(pre.reimburseStatus) !== "none"
                    ? el("span", { className: "ch-acc-pre-reimb-dot", title: "可报销模板", text: "报" })
                    : null,
                ]),
                this.editingPresets
                  ? el("button", {
                      className: "ch-acc-preset-del",
                      type: "button",
                      title: "删除此快捷模板",
                      text: "×",
                      onClick: (e) => {
                        e.stopPropagation();
                        if (this.editingPresetId === pre.id) {
                          this.editingPresetId = "";
                          this.presetDraft = null;
                        }
                        store.deleteAccountingPreset(pre.id);
                      },
                    })
                  : el("button", {
                      className: "ch-acc-preset-bolt",
                      type: "button",
                      title: `直接按默认金额入账：${pre.label} ¥${pre.amount}（${pre.account}）`,
                      html: `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
                      onClick: (e) => {
                        e.stopPropagation();
                        store.addAccountingEntry({
                          type: pre.type,
                          amount: pre.amount,
                          category: pre.category,
                          account: pre.account,
                          date: this.quickDate || today,
                          note: pre.note || pre.label,
                          reimburseStatus: pre.type === "income" ? "none" : normalizeReimburseStatus(pre.reimburseStatus),
                        });
                        if (!(this.quickDate || today).startsWith(ym)) {
                          store.mutate((s) => { s.accounting.viewMonth = (this.quickDate || today).slice(0, 7); }, "accounting");
                        }
                        bridge.notify(`⚡ 已直接记入：${pre.label} ${formatMoney(pre.amount)}（${pre.account}）`);
                      },
                    }),
              ]);
            }),
          ]),
        ])
      );
    }

    // Inline Preset Editor Bar (shown cleanly only when editing a selected preset)
    if (this.editingPresets && this.editingPresetId && this.presetDraft) {
      const draft = this.presetDraft;
      const editCatList = draft.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      const savePresetDraft = () => {
        const parsed = evalQuickAmountExpr(draft.amount);
        if (!parsed.ok) {
          bridge.notify("请输入有效的默认金额", true);
          return;
        }
        store.updateAccountingPreset(this.editingPresetId, {
          label: draft.label || draft.category,
          amount: parsed.value,
          category: draft.category,
          account: draft.account,
          note: draft.label || draft.note,
          reimburseStatus: draft.type === "income" ? "none" : normalizeReimburseStatus(draft.reimburseStatus),
        });
        bridge.notify(`已更新模板「${draft.label} ¥${parsed.value}」✓`);
        this.editingPresetId = "";
        this.presetDraft = null;
        this.render(container);
      };

      metaDeck.appendChild(
        el("div", { className: "ch-acc-preset-editor" }, [
          el("span", { className: "ch-acc-pre-ed-title", text: "修改模板" }),
          el("input", {
            className: "ch-input ch-acc-pre-name-inp",
            type: "text",
            placeholder: "模板名称",
            value: draft.label,
            onInput: (e) => { draft.label = e.target.value; },
            onKeydown: (e) => { if (e.key === "Enter") savePresetDraft(); },
          }),
          el("div", { className: "ch-acc-pre-amt-wrap" }, [
            el("span", { text: "¥" }),
            el("input", {
              className: "ch-acc-pre-amt-inp",
              type: "text",
              inputmode: "decimal",
              placeholder: "默认金额",
              value: draft.amount,
              onInput: (e) => { draft.amount = e.target.value; },
              onKeydown: (e) => { if (e.key === "Enter") savePresetDraft(); },
            }),
          ]),
          el("select", {
            className: "ch-input ch-acc-pre-sel",
            onChange: (e) => { draft.category = e.target.value; },
          }, editCatList.map((c) => el("option", { value: c, text: c, selected: draft.category === c }))),
          el("select", {
            className: "ch-input ch-acc-pre-sel",
            onChange: (e) => { draft.account = e.target.value; },
          }, ACCOUNTS.map((a) => el("option", { value: a, text: a, selected: draft.account === a }))),
          draft.type !== "income"
            ? el("select", {
                className: "ch-input ch-acc-pre-sel",
                onChange: (e) => { draft.reimburseStatus = e.target.value; },
              }, [
                el("option", { value: "none", text: "自费", selected: normalizeReimburseStatus(draft.reimburseStatus) === "none" }),
                el("option", { value: "pending", text: "可报销", selected: normalizeReimburseStatus(draft.reimburseStatus) !== "none" }),
              ])
            : null,
          el("button", { className: "ch-gantt-btn is-primary", type: "button", text: "保存", onClick: savePresetDraft }),
          el("button", {
            className: "ch-mini-text-btn",
            type: "button",
            text: "取消",
            onClick: () => { this.editingPresetId = ""; this.presetDraft = null; this.render(container); },
          }),
        ])
      );
    } else if (this.editingPresets) {
      metaDeck.appendChild(
        el("div", { className: "ch-acc-preset-edit-hint", text: "点击上方任意一个速记标签，即可修改它的名称、默认金额、分类或账户；点 × 可删除。" })
      );
    }

    quickCard.appendChild(metaDeck);
  }

  /* ===== Mode 2: Natural Language Batch Entry ===== */
  renderAiBatchBody(quickCard, container, ym) {
    const { store, bridge, ai } = this.ctx;
    const runParse = async ({ autoCommit = false } = {}) => {
      const txt = this.aiText.trim();
      if (!txt) { bridge.notify("请输入一笔或多笔收支，例如：午饭 35 微信，打车 24 支付宝"); return; }
      this.aiLoading = true;
      this.render(container);
      try {
        const res = await ai.parseAccounting(txt);
        if (!res?.items?.length) {
          bridge.notify("未识别出有效金额，请包含数字如「咖啡 28」", true);
        } else if (autoCommit) {
          store.addAccountingEntriesBatch(res.items);
          const firstDate = res.items[0]?.date || "";
          if (firstDate && !firstDate.startsWith(ym)) {
            store.mutate((s) => { s.accounting.viewMonth = firstDate.slice(0, 7); }, "accounting");
          }
          bridge.notify(`⚡ 已一键识别并入账 ${res.items.length} 笔收支 ✓`);
          this.aiText = "";
          this.aiParsed = null;
        } else {
          this.aiParsed = res;
        }
      } finally {
        this.aiLoading = false;
        this.render(container);
      }
    };

    const aiInp = el("input", {
      className: "ch-input ch-qe-ai-input",
      type: "text",
      placeholder: "例如：午饭牛肉面 32 微信，高铁参会 235 公务卡 可报销 有发票，收到审稿费 300 银行卡（回车解析）",
      value: this.aiText,
      onInput: (e) => { this.aiText = e.target.value; },
      onKeydown: (e) => { if (e.key === "Enter" && !e.isComposing) runParse({ autoCommit: false }); },
    });

    quickCard.appendChild(
      el("div", { className: "ch-quick-entry-row" }, [
        aiInp,
        el("button", {
          className: "ch-gantt-btn",
          type: "button",
          disabled: this.aiLoading,
          text: this.aiLoading ? "识别中..." : "预览解析",
          onClick: () => runParse({ autoCommit: false }),
        }),
        el("button", {
          className: "ch-gantt-btn is-primary ch-qe-submit",
          type: "button",
          disabled: this.aiLoading,
          onClick: () => runParse({ autoCommit: true }),
        }, [
          el("span", { className: "ch-btn-icon-sm", html: ICONS.sparkles }),
          el("span", { text: "解析并直接入账" }),
        ]),
      ])
    );

    if (this.aiParsed?.items?.length) {
      const items = this.aiParsed.items;
      quickCard.appendChild(
        el("div", { className: "ch-ai-batch-preview" }, [
          el("div", { className: "ch-ai-batch-head" }, [
            el("span", { className: "ch-ai-source-tag", text: this.aiParsed.source === "ai" ? `✨ AI 已识别 ${items.length} 笔` : `⚡ 本地解析 ${items.length} 笔` }),
            el("div", { className: "ch-ai-preview-acts" }, [
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                text: "清空",
                onClick: () => { this.aiParsed = null; this.render(container); },
              }),
              el("button", {
                className: "ch-gantt-btn is-primary is-sm-h",
                type: "button",
                text: `确认全部入账 (${items.length})`,
                onClick: () => {
                  store.addAccountingEntriesBatch(items);
                  const firstDate = items[0]?.date || "";
                  if (firstDate && !firstDate.startsWith(ym)) {
                    store.mutate((s) => { s.accounting.viewMonth = firstDate.slice(0, 7); }, "accounting");
                  }
                  bridge.notify(`已批量入账 ${items.length} 笔收支 ✓`);
                  this.aiText = "";
                  this.aiParsed = null;
                },
              }),
            ]),
          ]),
          el("div", { className: "ch-ai-batch-list" }, items.map((it, idx) => {
            const rst = it.type === "income" ? "none" : normalizeReimburseStatus(it.reimburseStatus);
            const isReimb = rst !== "none";
            return el("div", { className: "ch-ai-batch-item" }, [
              el("span", { className: `ch-status-chip ${it.type === "income" ? "is-accent" : "is-amber"}`, text: it.type === "income" ? "收入" : "支出" }),
              el("strong", { className: "ch-td-money", text: formatMoney(it.amount) }),
              el("span", { className: "ch-soft-tag", text: it.category }),
              el("span", { className: "ch-soft-tag", text: it.account }),
              it.type !== "income"
                ? el("button", {
                    className: `ch-acc-reimb-mini-btn ${isReimb ? "is-on" : ""}`,
                    type: "button",
                    title: "点击切换自费 / 可报销",
                    text: isReimb ? (REIMBURSE_STATUS_META[rst]?.label || "可报销") : "自费",
                    onClick: () => {
                      it.reimburseStatus = isReimb ? "none" : "pending";
                      this.render(container);
                    },
                  })
                : null,
              it.type !== "income" && isReimb
                ? el("button", {
                    className: `ch-acc-inv-pill is-xs ${it.invoiceReady ? "is-ready" : ""}`,
                    type: "button",
                    text: it.invoiceReady ? "有票 ✓" : "待开票",
                    onClick: () => {
                      it.invoiceReady = !it.invoiceReady;
                      this.render(container);
                    },
                  })
                : null,
              el("span", { className: "ch-td-sub", text: `${it.date} · ${it.note || ""}` }),
              el("button", {
                className: "ch-card-icon-btn",
                type: "button",
                title: "移除此条",
                html: ICONS.close,
                onClick: () => {
                  this.aiParsed.items.splice(idx, 1);
                  if (!this.aiParsed.items.length) this.aiParsed = null;
                  this.render(container);
                },
              }),
            ]);
          })),
        ])
      );
    }
  }

  /* ===== Mode 3: WeChat Pay & Alipay CSV Bill Importer (Auto GBK/UTF-8 + Smart Classify + Deduplicate!) ===== */
  renderBillImportBody(quickCard, container, ym) {
    const { store, bridge } = this.ctx;

    const handleFile = async (file) => {
      if (!file) return;
      try {
        const buf = await file.arrayBuffer();
        const text = decodeBillBytes(new Uint8Array(buf));
        const res = parseBillCsvText(text, store.state.accounting.entries || []);
        this.importResult = res;
        if (!res.ok) bridge.notify(res.error, true);
        else bridge.notify(`已解析 ${res.sourceLabel}：共 ${res.items.length} 笔（已自动跳过 ${res.skippedCount} 条无效/退款记录）`);
        this.render(container);
      } catch (err) {
        bridge.notify(`读取账单失败：${err.message}`, true);
      }
    };

    const fileInput = el("input", {
      type: "file",
      accept: ".csv,text/csv,.txt",
      className: "is-hidden",
      onChange: (e) => handleFile(e.target.files?.[0]),
    });

    const dropZone = el("div", {
      className: "ch-acc-import-drop",
      onDragover: (e) => { e.preventDefault(); dropZone.classList.add("is-drag-over"); },
      onDragleave: () => dropZone.classList.remove("is-drag-over"),
      onDrop: (e) => {
        e.preventDefault();
        dropZone.classList.remove("is-drag-over");
        handleFile(e.dataTransfer?.files?.[0]);
      },
      onClick: () => fileInput.click(),
    }, [
      fileInput,
      el("div", { className: "ch-acc-import-drop-main" }, [
        el("strong", { text: "拖拽或点击选择微信 / 支付宝账单 CSV 文件" }),
        el("span", { text: "微信：我→服务→钱包→账单→常见问题→下载账单  |  支付宝：我的→账单→开具交易流水证明（用于个人对账）" }),
      ]),
      el("button", {
        className: "ch-gantt-btn is-primary",
        type: "button",
        text: "选择 CSV 文件",
        onClick: (e) => { e.stopPropagation(); fileInput.click(); },
      }),
    ]);

    quickCard.appendChild(dropZone);

    if (this.importResult?.items?.length) {
      const res = this.importResult;
      const selectedItems = res.items.filter((x) => x.selected);
      const dupCount = res.items.filter((x) => x.isDuplicate).length;

      quickCard.appendChild(
        el("div", { className: "ch-ai-batch-preview" }, [
          el("div", { className: "ch-ai-batch-head" }, [
            el("span", {
              className: "ch-ai-source-tag",
              text: `📥 ${res.sourceLabel} · 解析 ${res.items.length} 笔${dupCount ? `（含 ${dupCount} 笔重复已自动取消勾选）` : ""}`,
            }),
            el("div", { className: "ch-ai-preview-acts" }, [
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                text: "取消",
                onClick: () => { this.importResult = null; this.render(container); },
              }),
              el("button", {
                className: "ch-gantt-btn is-primary is-sm-h",
                type: "button",
                disabled: !selectedItems.length,
                text: `一键导入已选 (${selectedItems.length} 笔)`,
                onClick: () => {
                  store.addAccountingEntriesBatch(selectedItems);
                  const latest = selectedItems[0]?.date || "";
                  if (latest && !latest.startsWith(ym)) {
                    store.mutate((s) => { s.accounting.viewMonth = latest.slice(0, 7); }, "accounting");
                  }
                  bridge.notify(`🎉 已导入 ${selectedItems.length} 笔账单记录 ✓`);
                  this.importResult = null;
                },
              }),
            ]),
          ]),
          el("div", { className: "ch-acc-import-list" }, res.items.slice(0, 40).map((it) => {
            const cats = it.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
            return el("div", { className: `ch-ai-batch-item ${it.isDuplicate ? "is-dup" : ""}` }, [
              el("input", {
                type: "checkbox",
                checked: Boolean(it.selected),
                onChange: (e) => { it.selected = e.target.checked; this.render(container); },
              }),
              el("span", { className: "ch-td-num", text: it.date }),
              el("span", { className: `ch-status-chip ${it.type === "income" ? "is-accent" : "is-amber"}`, text: it.type === "income" ? "收入" : "支出" }),
              el("strong", { className: "ch-td-money", text: formatMoney(it.amount) }),
              el("select", {
                className: "ch-filter-select is-compact",
                onChange: (e) => { it.category = e.target.value; },
              }, cats.map((c) => el("option", { value: c, text: c, selected: it.category === c }))),
              el("span", { className: "ch-soft-tag", text: it.account }),
              it.type !== "income"
                ? el("button", {
                    className: `ch-acc-reimb-mini-btn ${normalizeReimburseStatus(it.reimburseStatus) !== "none" ? "is-on" : ""}`,
                    type: "button",
                    title: "导入时顺手标为可报销",
                    text: normalizeReimburseStatus(it.reimburseStatus) !== "none" ? "可报销" : "自费",
                    onClick: () => {
                      it.reimburseStatus = normalizeReimburseStatus(it.reimburseStatus) !== "none" ? "none" : "pending";
                      this.render(container);
                    },
                  })
                : null,
              el("span", { className: "ch-td-sub", text: it.note }),
              it.isDuplicate ? el("span", { className: "ch-soft-tag is-warn", text: "重复已跳过" }) : null,
            ]);
          })),
          res.items.length > 40
            ? el("div", { className: "ch-td-sub", text: `（预览前 40 笔，点击上方按钮将一次性导入全部已选的 ${selectedItems.length} 笔）` })
            : null,
        ])
      );
    }
  }

  /* ===== Left Panel 1: Interactive Spending Heatmap Calendar ===== */
  buildSpendingCalendarCard(summary, container) {
    const [y, m] = summary.ym.split("-").map(Number);
    const grid = buildMonthGrid(y, m - 1);
    const today = todayISO();
    const byDate = summary.byDate || new Map();
    const maxDayExp = Math.max(100, ...[...byDate.values()].map((d) => d.expense || 0));

    const card = el("section", { className: "ch-card ch-module-card ch-acc-cal-card" });
    card.appendChild(
      el("div", { className: "ch-card-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: "消费热力日历" }),
        ]),
        this.dateFilter
          ? el("button", {
              className: "ch-filter-clear-chip",
              type: "button",
              text: "显示全月",
              onClick: () => { this.dateFilter = ""; this.render(container); },
            })
          : el("span", { className: "ch-td-sub", text: "点日期查当天" }),
      ])
    );

    const wds = ["一", "二", "三", "四", "五", "六", "日"];
    card.appendChild(el("div", { className: "ch-acc-cal-wds" }, wds.map((w) => el("span", { text: w }))));

    const cells = el("div", { className: "ch-acc-cal-grid" });
    grid.forEach((cell) => {
      const dayStat = cell.inMonth ? byDate.get(cell.iso) : null;
      const exp = dayStat?.expense || 0;
      const heat = exp <= 0 ? 0 : exp / maxDayExp > 0.66 ? 3 : exp / maxDayExp > 0.28 ? 2 : 1;
      const isSelected = this.dateFilter === cell.iso;
      const isToday = cell.iso === today;

      cells.appendChild(
        el("button", {
          className: `ch-acc-cal-cell ${cell.inMonth ? "" : "is-out"} ${heat ? `is-heat-${heat}` : ""} ${isSelected ? "is-selected" : ""} ${isToday ? "is-today" : ""}`,
          type: "button",
          disabled: !cell.inMonth,
          title: dayStat ? `${cell.iso} · 支 ${formatMoney(exp)}${dayStat.income ? ` / 收 ${formatMoney(dayStat.income)}` : ""}` : cell.iso,
          onClick: () => {
            this.dateFilter = isSelected ? "" : cell.iso;
            this.rightView = "ledger";
            this.render(container);
          },
        }, [
          el("span", { className: "ch-acc-cal-day", text: String(cell.day) }),
          exp > 0 ? el("span", { className: "ch-acc-cal-amt", text: exp >= 1000 ? `${(exp / 1000).toFixed(1)}k` : String(Math.round(exp)) }) : null,
        ])
      );
    });
    card.appendChild(cells);
    return card;
  }

  /* ===== Left Panel 2: Pure-SVG Donut Chart + Clickable Category Breakdown + Account Net ===== */
  buildCategoryAndAccountCard(summary, container) {
    const card = el("section", { className: "ch-card ch-module-card" });
    card.appendChild(
      el("div", { className: "ch-card-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: "支出结构与账户" }),
        ]),
        this.categoryFilter
          ? el("button", {
              className: "ch-filter-clear-chip",
              type: "button",
              text: `${this.categoryFilter} ×`,
              onClick: () => { this.categoryFilter = ""; this.render(container); },
            })
          : el("span", { className: "ch-td-sub", text: "点击分类筛选" }),
      ])
    );

    if (!summary.categoryList.length) {
      card.appendChild(el("div", { className: "ch-card-empty", text: "本月暂无支出数据" }));
    } else {
      // Pure SVG Donut Ring (zero dependencies, ultra-clean!)
      const R = 42;
      const C = 2 * Math.PI * R;
      let offset = 0;
      const segs = summary.categoryList.map((item) => {
        const frac = summary.expense > 0 ? item.total / summary.expense : 0;
        const dash = Math.max(0, frac * C - 1.5);
        const vis = getCategoryVisual(item.name);
        const seg = `<circle cx="56" cy="56" r="${R}" fill="none" stroke="${vis.color}" stroke-width="14" stroke-dasharray="${dash.toFixed(2)} ${(C - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" opacity="${!this.categoryFilter || this.categoryFilter === item.name ? "1" : "0.28"}"/>`;
        offset += frac * C;
        return seg;
      });
      const donutWrap = el("div", { className: "ch-acc-donut-row" }, [
        el("div", {
          className: "ch-acc-donut-svg",
          html: `<svg viewBox="0 0 112 112" width="112" height="112"><g transform="rotate(-90 56 56)">${segs.join("")}</g><text x="56" y="52" text-anchor="middle" font-size="9.5" fill="#767d89">总支出</text><text x="56" y="66" text-anchor="middle" font-size="11.5" font-weight="700" fill="#1f2329">¥${Math.round(summary.expense)}</text></svg>`,
        }),
        el("div", { className: "ch-acc-donut-legend" }, summary.categoryList.slice(0, 5).map((item) => {
          const vis = getCategoryVisual(item.name);
          const pct = formatPercent(item.total, summary.expense);
          const isAct = this.categoryFilter === item.name;
          return el("button", {
            className: `ch-acc-legend-row ${isAct ? "is-active" : ""}`,
            type: "button",
            onClick: () => { this.categoryFilter = isAct ? "" : item.name; this.render(container); },
          }, [
            el("span", { className: "ch-acc-legend-dot", style: { background: vis.color } }),
            el("span", { className: "ch-acc-legend-name", text: item.name }),
            el("span", { className: "ch-acc-legend-pct", text: `${pct}%` }),
            el("strong", { className: "ch-acc-legend-val", text: formatMoney(item.total) }),
          ]);
        })),
      ]);
      card.appendChild(donutWrap);
    }

    if (summary.byAccount.size > 0) {
      card.appendChild(
        el("div", { className: "ch-acc-accounts-box" }, [
          el("div", { className: "ch-acc-subhead", text: "本月账户净变动" }),
          el("div", { className: "ch-acc-acct-grid" }, [...summary.byAccount.entries()].map(([acct, net]) =>
            el("div", { className: "ch-acc-acct-pill-stat" }, [
              el("span", { text: acct }),
              el("strong", {
                className: net >= 0 ? "is-accent-text" : "is-warn-text",
                text: `${net > 0 ? "+" : ""}${formatMoney(net)}`,
              }),
            ])
          )),
        ])
      );
    }
    return card;
  }

  /* ===== Right Panel A: Actual-Budget-Inspired Clean Ledger with Reimbursement Badges & Hover Quick Actions ===== */
  renderLedgerBody(rightCard, filteredEntries, container, grantMap = new Map()) {
    const { store, actions, bridge } = this.ctx;
    if (!filteredEntries.length) {
      rightCard.appendChild(el("div", {
        className: "ch-card-empty",
        text: this.typeFilter === "reimburse_pending"
          ? "当前范围没有待报销记录；记支出时点「可报销」或在流水悬停点「可报销」即可加入"
          : "当前筛选条件下暂无记账记录，在上方输入金额回车即可秒记一笔",
      }));
      return;
    }

    const byDate = new Map();
    filteredEntries.forEach((e) => {
      const d = e.date || "未设日期";
      if (!byDate.has(d)) byDate.set(d, []);
      byDate.get(d).push(e);
    });

    const today = todayISO();
    const yesterday = addDaysISO(today, -1);
    const hasGrants = (store.state.grants || []).length > 0;
    const listWrap = el("div", { className: "ch-acc-ledger" });

    for (const [dateStr, items] of byDate.entries()) {
      const dayExp = items.filter((i) => i.type === "expense").reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const dayInc = items.filter((i) => i.type === "income").reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const dayTag = dateStr === today ? `${dateStr} · 今天` : dateStr === yesterday ? `${dateStr} · 昨天` : dateStr;

      const group = el("div", { className: "ch-acc-day-group" }, [
        el("div", { className: "ch-acc-day-head" }, [
          el("span", { text: dayTag }),
          el("span", {
            className: "ch-acc-day-sum",
            text: [dayExp ? `支 ${formatMoney(dayExp)}` : "", dayInc ? `收 ${formatMoney(dayInc)}` : ""].filter(Boolean).join(" · "),
          }),
        ]),
      ]);

      items.forEach((entry) => {
        const vis = getCategoryVisual(entry.category);
        const rst = entry.type === "income" ? "none" : normalizeReimburseStatus(entry.reimburseStatus);
        const rMeta = REIMBURSE_STATUS_META[rst] || REIMBURSE_STATUS_META.none;
        const linkedGrant = entry.reimburseGrantId ? grantMap.get(entry.reimburseGrantId) : null;

        group.appendChild(
          el("div", { className: `ch-acc-row ${rst !== "none" ? `is-reimb-${rst}` : ""}`, onClick: () => actions.openAccountingEditModal(entry) }, [
            el("span", {
              className: "ch-acc-cat-avatar",
              style: { background: `color-mix(in srgb, ${vis.color} 13%, #ffffff)`, color: vis.color },
              text: vis.glyph,
            }),
            el("div", { className: "ch-acc-row-main" }, [
              el("div", { className: "ch-acc-row-title" }, [
                el("strong", { text: entry.category }),
                entry.note ? el("span", { className: "ch-acc-row-note", text: entry.note }) : null,
              ]),
              el("div", { className: "ch-acc-row-meta" }, [
                el("span", { className: "ch-soft-tag", text: entry.account }),
                rst !== "none"
                  ? el("button", {
                      className: `ch-acc-reimb-badge is-${rMeta.tone}`,
                      type: "button",
                      title: `点击推进报销状态（当前：${rMeta.label} → ${REIMBURSE_STATUS_META[rMeta.next]?.label || ""}）`,
                      text: rst === "reimbursed" ? "已报销 ✓" : rMeta.label,
                      onClick: (e) => {
                        e.stopPropagation();
                        store.setAccountingReimburseStatus(entry.id, rMeta.next);
                        bridge.notify(`报销状态已更新为「${REIMBURSE_STATUS_META[rMeta.next]?.label}」✓`);
                      },
                    })
                  : null,
                rst === "pending" || rst === "submitted"
                  ? el("button", {
                      className: `ch-acc-inv-pill is-xs ${entry.invoiceReady ? "is-ready" : ""}`,
                      type: "button",
                      title: entry.invoiceReady ? "已备发票，点击切换为待开票" : "尚未备齐发票，点击标记已有发票",
                      text: entry.invoiceReady ? "有票 ✓" : "待开票",
                      onClick: (e) => {
                        e.stopPropagation();
                        store.updateAccountingEntry(entry.id, { invoiceReady: !entry.invoiceReady });
                        bridge.notify(entry.invoiceReady ? "已改为待开票" : "已标记发票就绪 ✓");
                      },
                    })
                  : null,
                linkedGrant
                  ? el("span", {
                      className: "ch-soft-tag ch-acc-grant-tag",
                      title: linkedGrant.name,
                      text: linkedGrant.source || linkedGrant.name.slice(0, 10),
                    })
                  : null,
                entry.linkedGrantExpenseId
                  ? el("button", {
                      className: "ch-mini-text-btn is-accent",
                      type: "button",
                      title: "已同步到「科研经费」台账，状态双向联动，点击前往查看",
                      text: "已入经费 ↗",
                      onClick: (e) => {
                        e.stopPropagation();
                        store.setWorkspaceTab("grants");
                      },
                    })
                  : null,
                entry.docId
                  ? el("button", {
                      className: "ch-mini-text-btn is-accent",
                      type: "button",
                      text: "凭证文档",
                      onClick: (e) => { e.stopPropagation(); bridge.openDoc(entry.docId); },
                    })
                  : null,
              ]),
            ]),
            // Inline Quick Hover Actions: Mark reimbursable / Sync to Grant / Repeat / Delete
            el("div", { className: "ch-acc-row-hover-acts" }, [
              entry.type === "expense" && rst === "none"
                ? el("button", {
                    className: "ch-mini-text-btn",
                    type: "button",
                    title: "标记这笔支出为可报销垫付款",
                    text: "可报销",
                    onClick: (e) => {
                      e.stopPropagation();
                      store.setAccountingReimburseStatus(entry.id, "pending");
                      bridge.notify(`已标记「${entry.note || entry.category}」为待报销 ✓`);
                    },
                  })
                : null,
              entry.type === "expense" && rst !== "none" && !entry.linkedGrantExpenseId && hasGrants
                ? el("button", {
                    className: "ch-mini-text-btn is-accent",
                    type: "button",
                    title: "一键转入「科研经费」台账并自动匹配科目与佐证清单",
                    text: "入经费",
                    onClick: (e) => {
                      e.stopPropagation();
                      actions.openTransferToGrantModal(entry);
                    },
                  })
                : null,
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                title: "按相同金额与分类今天再记一笔",
                text: "再记",
                onClick: (e) => {
                  e.stopPropagation();
                  store.addAccountingEntry({
                    type: entry.type,
                    amount: entry.amount,
                    category: entry.category,
                    account: entry.account,
                    date: today,
                    note: entry.note,
                    reimburseStatus: rst === "reimbursed" ? "pending" : rst,
                    invoiceReady: false,
                    reimburseGrantId: entry.reimburseGrantId || "",
                  });
                  bridge.notify(`已复制再记一笔 ${formatMoney(entry.amount)} ✓`);
                },
              }),
              el("button", {
                className: "ch-mini-text-btn is-danger-hover",
                type: "button",
                title: "一键删除此笔记录",
                text: "删",
                onClick: (e) => {
                  e.stopPropagation();
                  store.deleteAccountingEntry(entry.id);
                  bridge.notify("已删除该笔收支记录");
                },
              }),
            ]),
            el("div", {
              className: `ch-acc-row-amt ${entry.type === "income" ? "is-accent-text" : ""}`,
              text: `${entry.type === "income" ? "+" : "-"}${formatMoney(entry.amount)}`,
            }),
          ])
        );
      });
      listWrap.appendChild(group);
    }
    rightCard.appendChild(listWrap);
  }

  /* ===== Right Panel B: Pure-SVG Daily Spending Trend Chart ===== */
  buildDailyTrendChart(summary, dailyBudget, container) {
    const totalDays = daysInMonth(summary.ym);
    const byDate = summary.byDate || new Map();
    const series = [];
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${summary.ym}-${String(d).padStart(2, "0")}`;
      const stat = byDate.get(iso) || { expense: 0, income: 0 };
      series.push({ day: d, iso, expense: stat.expense, income: stat.income });
    }
    const maxVal = Math.max(dailyBudget * 1.3, ...series.map((s) => s.expense), 100);
    const W = 680;
    const H = 240;
    const padL = 42;
    const padR = 14;
    const padT = 18;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const barW = Math.max(8, (plotW / totalDays) - 4);
    const budgetY = padT + plotH * (1 - Math.min(1, dailyBudget / maxVal));

    const barsSvg = series.map((s, idx) => {
      const x = padL + (idx + 0.5) * (plotW / totalDays) - barW / 2;
      const bh = (s.expense / maxVal) * plotH;
      const y = padT + plotH - bh;
      const over = s.expense > dailyBudget;
      const fill = s.expense <= 0 ? "#eef0f4" : over ? "#c26d3a" : "#2f5d50";
      const label = s.day === 1 || (s.day % 5 === 0 && totalDays - s.day >= 3) || s.day === totalDays
        ? `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10" fill="#767d89">${s.day}日</text>`
        : "";
      return `<rect x="${x.toFixed(1)}" y="${(s.expense > 0 ? y : padT + plotH - 2).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, bh).toFixed(1)}" rx="3" fill="${fill}"><title>${s.iso} 支出 ${formatMoney(s.expense)}</title></rect>${label}`;
    }).join("");

    const svgStr = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="240">
      <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#e6e8ec" stroke-width="1"/>
      <line x1="${padL}" y1="${budgetY.toFixed(1)}" x2="${W - padR}" y2="${budgetY.toFixed(1)}" stroke="#b57628" stroke-width="1.2" stroke-dasharray="4 4"/>
      <text x="${W - padR}" y="${(budgetY - 5).toFixed(1)}" text-anchor="end" font-size="10" fill="#b57628">日均预算线 ¥${Math.round(dailyBudget)}</text>
      <text x="${padL - 6}" y="${padT + 8}" text-anchor="end" font-size="10" fill="#767d89">¥${Math.round(maxVal)}</text>
      <text x="${padL - 6}" y="${padT + plotH}" text-anchor="end" font-size="10" fill="#767d89">0</text>
      ${barsSvg}
    </svg>`;

    const topDays = [...series].filter((s) => s.expense > 0).sort((a, b) => b.expense - a.expense).slice(0, 5);
    return el("div", { className: "ch-acc-trend-wrap" }, [
      el("div", { className: "ch-acc-trend-svg", html: svgStr }),
      topDays.length
        ? el("div", { className: "ch-acc-top-days" }, [
            el("div", { className: "ch-acc-subhead", text: "本月高消费日期（点击跳转当日流水）" }),
            el("div", { className: "ch-acc-top-days-row" }, topDays.map((d) =>
              el("button", {
                className: "ch-acc-top-day-chip",
                type: "button",
                onClick: () => { this.dateFilter = d.iso; this.rightView = "ledger"; this.render(container); },
              }, [
                el("span", { text: d.iso.slice(5) }),
                el("strong", { text: formatMoney(d.expense) }),
              ])
            )),
          ])
        : el("div", { className: "ch-card-empty", text: "本月暂无支出趋势数据" }),
    ]);
  }

  exportCSV(summary) {
    const grantMap = new Map((this.ctx.store.state.grants || []).map((g) => [g.id, g.name]));
    downloadCSV(
      `个人记账-${summary.ym}.csv`,
      ["日期", "类型", "分类", "金额", "账户", "报销状态", "发票状态", "关联课题", "备注"],
      summary.entries.map((e) => {
        const rst = e.type === "income" ? "none" : normalizeReimburseStatus(e.reimburseStatus);
        return [
          e.date,
          e.type === "income" ? "收入" : "支出",
          e.category,
          e.amount,
          e.account,
          e.type === "income" ? "—" : (REIMBURSE_STATUS_META[rst]?.label || "自费"),
          rst === "none" ? "—" : (e.invoiceReady ? "已有发票" : "待开票"),
          e.reimburseGrantId ? (grantMap.get(e.reimburseGrantId) || "") : "",
          e.note || "",
        ];
      })
    );
    this.ctx.bridge.notify(`已导出 ${summary.ym} 记账 CSV（含报销标记）`);
  }

  exportReimbursementCSV(entries, grantMap, isPendingView) {
    const tag = isPendingView ? "待报销清单" : "已报销清单";
    downloadCSV(
      `个人垫付-${tag}-${todayISO()}.csv`,
      ["日期", "分类", "事由/备注", "金额", "支付账户", "报销状态", "发票状态", "关联课题"],
      entries.map((e) => {
        const rst = normalizeReimburseStatus(e.reimburseStatus);
        return [
          e.date,
          e.category,
          e.note || "",
          e.amount,
          e.account,
          REIMBURSE_STATUS_META[rst]?.label || "待报销",
          e.invoiceReady ? "已有发票" : "待开票",
          e.reimburseGrantId ? (grantMap.get(e.reimburseGrantId)?.name || "") : "单位/未指定课题",
        ];
      })
    );
    this.ctx.bridge.notify(`已导出${tag} CSV（${entries.length} 笔）`);
  }

  async exportReimbursementChecklistToSiYuan(entries, grantMap, isPendingView) {
    const { store, bridge } = this.ctx;
    const total = entries.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const missInv = entries.filter((e) => !e.invoiceReady).length;
    const titlePrefix = isPendingView ? "待报销垫付汇总单" : "已报销回款记录单";
    const lines = [
      `# ${titlePrefix}（${todayISO()}）`,
      ``,
      `- **合计笔数**：${entries.length} 笔`,
      `- **合计金额**：${formatMoney(total)}`,
      isPendingView ? `- **发票准备情况**：${missInv > 0 ? `尚有 ${missInv} 笔待补开发票` : "全部发票已备齐 ✓"}` : `- **状态**：均已标记完成报销`,
      ``,
      `## 明细清单`,
      `| 勾选 | 日期 | 事由/备注 | 分类 | 金额 | 支付账户 | 报销状态 | 发票 | 归属课题 |`,
      `| :---: | --- | --- | --- | ---: | --- | --- | --- | --- |`,
      ...entries.map((e) => {
        const rst = normalizeReimburseStatus(e.reimburseStatus);
        const gName = e.reimburseGrantId ? (grantMap.get(e.reimburseGrantId)?.name || "") : "未指定";
        return `| ${rst === "reimbursed" ? "✅" : "⬜"} | ${e.date} | ${e.note || e.category} | ${e.category} | ${formatMoney(e.amount)} | ${e.account} | ${REIMBURSE_STATUS_META[rst]?.label || "待报销"} | ${e.invoiceReady ? "有票 ✓" : "待开票"} | ${gName} |`;
      }),
    ];
    await bridge.createDoc(store.state.settings.defaultNewDocNotebookId, `${titlePrefix}-${todayISO()}`, lines.join("\n"));
  }

  async exportMonthlyReportToSiYuan(summary) {
    const { store, bridge } = this.ctx;
    const grantMap = new Map((store.state.grants || []).map((g) => [g.id, g.name]));
    const reimbEntries = summary.entries.filter((e) => e.type === "expense" && normalizeReimburseStatus(e.reimburseStatus) !== "none");
    const lines = [
      `# 个人收支月报 · ${formatMonthZh(summary.ym)}`,
      ``,
      `- **本月总支出**：${formatMoney(summary.expense)}（个人实际自费 ${formatMoney(summary.selfExpense)}，预算 ${formatMoney(summary.budget)}，总占比 ${formatPercent(summary.expense, summary.budget)}%）`,
      `- **可报销垫付**：待报销 ${formatMoney(summary.reimbursePending)}（${summary.reimbursePendingCount} 笔，缺票 ${summary.reimburseMissingInvoice} 笔）｜ 已报销 ${formatMoney(summary.reimburseDone)}`,
      `- **本月总收入**：${formatMoney(summary.income)}`,
      `- **本月净结余**：${formatMoney(summary.net)}`,
      ``,
      `## 支出分类汇总`,
      `| 分类 | 金额 | 占比 |`,
      `| --- | ---: | ---: |`,
      ...summary.categoryList.map((c) => `| ${c.name} | ${formatMoney(c.total)} | ${formatPercent(c.total, summary.expense)}% |`),
      ...(reimbEntries.length
        ? [
            ``,
            `## 可报销与垫付明细`,
            `| 日期 | 事由 | 金额 | 账户 | 报销状态 | 发票 | 关联课题 |`,
            `| --- | --- | ---: | --- | --- | --- | --- |`,
            ...reimbEntries.map((e) => {
              const rst = normalizeReimburseStatus(e.reimburseStatus);
              return `| ${e.date} | ${e.note || e.category} | ${formatMoney(e.amount)} | ${e.account} | ${REIMBURSE_STATUS_META[rst]?.label} | ${e.invoiceReady ? "有票 ✓" : "待开票"} | ${e.reimburseGrantId ? (grantMap.get(e.reimburseGrantId) || "") : "—"} |`;
            }),
          ]
        : []),
      ``,
      `## 全部流水明细`,
      `| 日期 | 类型 | 分类 | 金额 | 账户 | 报销状态 | 备注 |`,
      `| --- | --- | --- | ---: | --- | --- | --- |`,
      ...summary.entries.map((e) => {
        const rst = e.type === "income" ? "none" : normalizeReimburseStatus(e.reimburseStatus);
        return `| ${e.date} | ${e.type === "income" ? "收入" : "支出"} | ${e.category} | ${e.amount} | ${e.account} | ${e.type === "income" ? "—" : REIMBURSE_STATUS_META[rst]?.label} | ${e.note || ""} |`;
      }),
    ];
    await bridge.createDoc(store.state.settings.defaultNewDocNotebookId, `个人收支月报-${summary.ym}`, lines.join("\n"));
  }

  buildKpi(label, value, sub, tone) {
    return el("div", { className: `ch-card ch-kpi-card is-${tone}` }, [
      el("div", { className: "ch-kpi-label", text: label }),
      el("div", { className: "ch-kpi-value", text: value }),
      el("div", { className: "ch-kpi-sub", text: sub }),
    ]);
  }
}
