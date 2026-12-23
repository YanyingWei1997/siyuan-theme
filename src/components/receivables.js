/* Project Receivables & Installment Collection Tracking Module (项目货款回收) */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import { todayISO, addDaysISO, diffDaysISO } from "../utils/date.js";
import { formatMoney, formatMoneyCompact, formatPercent, downloadCSV } from "../utils/format.js";

export class ReceivablesComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.filter = "all"; // "all" | "active" | "overdue" | "settled"
    this.searchQuery = "";
  }

  render(container) {
    const { store, actions, bridge } = this.ctx;
    const list = store.state.receivables || [];
    const summary = store.getReceivablesSummary();
    const today = todayISO();
    const soonLimit = addDaysISO(today, 7);
    const overallPct = formatPercent(summary.totalPaid, summary.totalContract);

    const enriched = list.map((r) => {
      const insts = r.installments || [];
      const paid = insts.filter((i) => i.status === "paid").reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const pending = Math.max(0, (Number(r.totalAmount) || 0) - paid);
      const hasOverdue = insts.some((i) => i.status !== "paid" && i.dueDate && i.dueDate < today);
      const isSettled = r.status === "settled" || (insts.length > 0 && insts.every((i) => i.status === "paid"));
      return { r, paid, pending, hasOverdue, isSettled };
    });

    const filtered = enriched.filter(({ r, hasOverdue, isSettled }) => {
      if (this.filter === "active" && isSettled) return false;
      if (this.filter === "overdue" && !hasOverdue) return false;
      if (this.filter === "settled" && !isSettled) return false;
      if (this.searchQuery.trim()) {
        const q = this.searchQuery.trim().toLowerCase();
        if (!`${r.projectName} ${r.client} ${r.note || ""}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    container.innerHTML = "";
    const page = el("div", { className: "ch-module-page" });

    /* 1. KPI Summary Strip */
    page.appendChild(
      el("div", { className: "ch-kpi-grid is-4" }, [
        this.buildKpi("合同总金额", formatMoneyCompact(summary.totalContract), `共 ${list.length} 个收款项目`, "accent"),
        this.buildKpi("累计已回款", formatMoneyCompact(summary.totalPaid), `综合回款率 ${overallPct}%`, "teal"),
        this.buildKpi("待收尾款", formatMoneyCompact(summary.totalPending), `剩余 ${summary.pendingInstallments.length} 期未到账`, "purple"),
        this.buildKpi(
          "逾期 / 临期提醒",
          `${summary.overdueCount} 逾期 · ${summary.soonCount} 临期`,
          summary.overdueCount > 0 ? "建议优先跟进逾期开票与打款" : "回款节奏健康",
          summary.overdueCount > 0 ? "warn" : "amber"
        ),
      ])
    );

    /* 1.5 Urgent Follow-up Bar (overdue & 7-day-due installments with 1-click confirm) */
    const urgentItems = summary.pendingInstallments.filter((x) => x.isOverdue || x.isSoon);
    if (urgentItems.length) {
      page.appendChild(
        el("section", { className: "ch-card ch-urgent-follow-card" }, [
          el("div", { className: "ch-urgent-follow-head" }, [
            el("span", { className: "ch-card-accent-bar" }),
            el("strong", { text: `近期需跟进回款（${urgentItems.length} 笔）` }),
          ]),
          el("div", { className: "ch-urgent-follow-list" }, urgentItems.slice(0, 4).map(({ receivable, installment, isOverdue }) =>
            el("div", { className: `ch-inst-row ${isOverdue ? "is-overdue" : ""}` }, [
              el("div", { className: "ch-inst-left" }, [
                el("span", { className: `ch-inst-dot ${isOverdue ? "is-overdue" : "is-soon"}` }),
                el("span", { className: "ch-inst-label", text: `${receivable.projectName} · ${installment.label}` }),
                el("span", { className: "ch-inst-date", text: `${receivable.client || ""} · 约定 ${installment.dueDate}` }),
              ]),
              el("div", { className: "ch-inst-right" }, [
                el("span", { className: "ch-inst-amt", text: formatMoney(installment.amount) }),
                el("button", {
                  className: `ch-status-chip ${isOverdue ? "is-warn" : "is-amber"}`,
                  type: "button",
                  text: "一键确认到账",
                  onClick: () => {
                    store.toggleInstallmentPaid(receivable.id, installment.id);
                    bridge.notify(`已确认到账 ${formatMoney(installment.amount)} ✓`);
                  },
                }),
              ]),
            ])
          )),
        ])
      );
    }

    /* 2. Main Card */
    const card = el("section", { className: "ch-card ch-module-card" });
    card.appendChild(
      el("div", { className: "ch-card-head ch-module-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: "项目合同与分期回款台账" }),
        ]),
        el("div", { className: "ch-module-actions" }, [
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            onClick: () => this.exportToSiYuanReport(),
          }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.fileText }), el("span", { text: "生成思源回款台账" })]),
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            onClick: () => this.exportCSV(),
          }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.download }), el("span", { text: "导出 CSV" })]),
          el("button", {
            className: "ch-gantt-btn is-primary",
            type: "button",
            text: "+ 新建回款项目",
            onClick: () => actions.openReceivableModal(null),
          }),
        ]),
      ])
    );

    // Filter row
    card.appendChild(
      el("div", { className: "ch-tasks-focus-row" }, [
        el("div", { className: "ch-focus-chips" }, [
          ["all", "全部", enriched.length],
          ["active", "回款中", enriched.filter((x) => !x.isSettled).length],
          ["overdue", "有逾期", enriched.filter((x) => x.hasOverdue).length],
          ["settled", "已结清", enriched.filter((x) => x.isSettled).length],
        ].map(([k, lbl, num]) =>
          el("button", {
            className: `ch-focus-chip ${this.filter === k ? "is-active" : ""} ${k === "overdue" && num > 0 ? "has-warn" : ""}`,
            type: "button",
            onClick: () => { this.filter = k; this.render(container); },
          }, [
            el("span", { text: lbl }),
            el("span", { className: "ch-focus-chip-num", text: String(num) }),
          ])
        )),
        el("div", { className: "ch-inline-search" }, [
          el("span", { className: "ch-inline-search-icon", html: ICONS.search }),
          el("input", {
            className: "ch-inline-search-input",
            type: "text",
            placeholder: "搜索项目或客户...",
            value: this.searchQuery,
            onInput: (e) => {
              this.searchQuery = e.target.value;
              this.render(container);
            },
          }),
        ]),
      ])
    );

    if (!filtered.length) {
      card.appendChild(el("div", { className: "ch-card-empty", text: "暂无匹配的项目货款记录" }));
    } else {
      const grid = el("div", { className: "ch-rec-list" });
      filtered.forEach(({ r, paid, pending, hasOverdue, isSettled }) => {
        const pct = formatPercent(paid, r.totalAmount);
        const recCard = el("article", { className: `ch-rec-card ${isSettled ? "is-settled" : ""} ${hasOverdue ? "has-overdue" : ""}` }, [
          el("div", { className: "ch-grant-card-head" }, [
            el("div", { className: "ch-grant-title-wrap" }, [
              el("div", { className: "ch-grant-badges" }, [
                r.client ? el("span", { className: "ch-soft-tag is-journal", text: r.client }) : null,
                r.signedDate ? el("span", { className: "ch-soft-tag", text: `签约 ${r.signedDate}` }) : null,
                isSettled
                  ? el("span", { className: "ch-soft-tag is-ok", text: "已结清" })
                  : hasOverdue
                  ? el("span", { className: "ch-soft-tag is-warn", text: "含逾期款项" })
                  : el("span", { className: "ch-soft-tag", text: "回款中" }),
              ]),
              el("h4", { className: "ch-grant-name", text: r.projectName }),
            ]),
            el("div", { className: "ch-grant-head-acts" }, [
              r.docId
                ? el("button", {
                    className: "ch-mini-text-btn is-accent",
                    type: "button",
                    text: "合同文档",
                    onClick: () => bridge.openDoc(r.docId),
                  })
                : null,
              el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                text: "+ 加一期",
                onClick: () => actions.openAddInstallmentModal(r),
              }),
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                text: "编辑",
                onClick: () => actions.openReceivableModal(r),
              }),
            ]),
          ]),

          // Money progress bar
          el("div", { className: "ch-grant-total-bar" }, [
            el("div", { className: "ch-grant-nums" }, [
              el("span", {}, [el("small", { text: "已回款 " }), el("strong", { className: "is-accent-text", text: formatMoney(paid) })]),
              el("span", {}, [el("small", { text: "待收尾款 " }), el("strong", { className: pending > 0 ? "is-warn-text" : "", text: formatMoney(pending) })]),
              el("span", {}, [el("small", { text: "合同额 " }), el("strong", { text: formatMoney(r.totalAmount) })]),
              el("span", { className: "ch-grant-pct-badge", text: `${pct}%` }),
            ]),
            el("div", { className: "ch-progress-track" }, [
              el("div", { className: "ch-progress-fill", style: { width: `${pct}%` } }),
            ]),
          ]),

          // Installments timeline list
          el("div", { className: "ch-inst-list" }, (r.installments || []).map((inst) => {
            const isPaid = inst.status === "paid";
            const overdue = !isPaid && inst.dueDate && inst.dueDate < today;
            const soon = !isPaid && !overdue && inst.dueDate && inst.dueDate <= soonLimit;
            const diff = inst.dueDate ? diffDaysISO(today, inst.dueDate) : null;
            const dateNote = isPaid
              ? `已于 ${inst.paidDate || "—"} 到账`
              : overdue
              ? `已逾期 ${Math.abs(diff)} 天（约定 ${inst.dueDate}）`
              : soon
              ? `${diff === 0 ? "今天到期" : `${diff} 天后到期`}（${inst.dueDate}）`
              : inst.dueDate
              ? `预计 ${inst.dueDate}`
              : "未设定日期";

            return el("div", { className: `ch-inst-row ${isPaid ? "is-paid" : ""} ${overdue ? "is-overdue" : ""}` }, [
              el("div", { className: "ch-inst-left" }, [
                el("span", { className: `ch-inst-dot ${isPaid ? "is-paid" : overdue ? "is-overdue" : soon ? "is-soon" : ""}` }),
                el("span", { className: "ch-inst-label", text: inst.label }),
                el("span", { className: "ch-inst-date", text: dateNote }),
              ]),
              el("div", { className: "ch-inst-right" }, [
                el("span", { className: "ch-inst-amt", text: formatMoney(inst.amount) }),
                el("button", {
                  className: `ch-status-chip ${isPaid ? "is-accent" : overdue ? "is-warn" : "is-amber"}`,
                  type: "button",
                  text: isPaid ? "已到账 ✓" : "确认到账",
                  onClick: () => store.toggleInstallmentPaid(r.id, inst.id),
                }),
              ]),
            ]);
          })),
          r.note ? el("div", { className: "ch-rec-note", text: `备注：${r.note}` }) : null,
        ]);
        grid.appendChild(recCard);
      });
      card.appendChild(grid);
    }

    page.appendChild(card);
    container.appendChild(page);
  }

  exportCSV() {
    const { store, bridge } = this.ctx;
    const rows = [];
    (store.state.receivables || []).forEach((r) => {
      (r.installments || []).forEach((i) => {
        rows.push([
          r.projectName,
          r.client,
          r.totalAmount,
          i.label,
          i.amount,
          i.dueDate || "",
          i.status === "paid" ? "已收" : "待收",
          i.paidDate || "",
          r.note || "",
        ]);
      });
    });
    downloadCSV(`项目货款回款台账-${todayISO()}.csv`, ["项目名称", "客户/合作方", "合同总额", "回款节点", "节点金额", "约定日期", "状态", "到账日期", "备注"], rows);
    bridge.notify("已导出货款回款 CSV");
  }

  async exportToSiYuanReport() {
    const { store, bridge } = this.ctx;
    const s = store.getReceivablesSummary();
    const lines = [
      `# 项目货款回收台账（${todayISO()}）`,
      ``,
      `- **合同总额**：${formatMoney(s.totalContract)}`,
      `- **累计已回款**：${formatMoney(s.totalPaid)}（回款率 ${formatPercent(s.totalPaid, s.totalContract)}%）`,
      `- **待收尾款**：${formatMoney(s.totalPending)}`,
      `- **逾期提醒**：${s.overdueCount} 笔逾期，${s.soonCount} 笔 7 天内到期`,
      ``,
      `| 项目 | 客户 | 节点 | 金额 | 约定日期 | 状态 | 到账日期 |`,
      `| --- | --- | --- | ---: | --- | --- | --- |`,
    ];
    for (const r of store.state.receivables || []) {
      for (const i of r.installments || []) {
        lines.push(`| ${r.projectName} | ${r.client} | ${i.label} | ${formatMoney(i.amount)} | ${i.dueDate || "—"} | ${i.status === "paid" ? "已收" : "待收"} | ${i.paidDate || "—"} |`);
      }
    }
    await bridge.createDoc(store.state.settings.defaultNewDocNotebookId, `项目货款回款台账-${todayISO()}`, lines.join("\n"));
  }

  buildKpi(label, value, sub, tone) {
    return el("div", { className: `ch-card ch-kpi-card is-${tone}` }, [
      el("div", { className: "ch-kpi-label", text: label }),
      el("div", { className: "ch-kpi-value", text: value }),
      el("div", { className: "ch-kpi-sub", text: sub }),
    ]);
  }
}
