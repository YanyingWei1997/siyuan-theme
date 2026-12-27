/* Unified Modal Suite: Task Editor, Quick Date, Project Editor, Sticky Note Editor/Manager,
   Focus Picker, SiYuan Todo Scanner, Bookmark Picker, New Note, and Settings Modal */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import {
  THEME_PALETTES,
  FONT_PROFILES,
  PRESET_THEMES,
  ACCENT_SWATCHES,
  PROJECT_COLORS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  ACCOUNTS,
  DEFAULT_GRANT_BUDGET_CATS,
  NOTEBOOK_PALETTES,
  uid,
} from "../store.js";
import { SCENE_TEMPLATES } from "../siyuan-bridge.js";
import { LIT_STATUSES } from "./literature.js";
import { resolveNotebookPalette } from "./notebook-shelf.js";
import { AI_PROVIDER_PRESETS, detectApiKeyProviderHint } from "../ai-engine.js";
import {
  REIMBURSE_STATUS_META,
  normalizeReimburseStatus,
  suggestGrantCategoryForAccounting,
} from "../accounting-engine.js";
import {
  GRANT_COMPLIANCE_GUIDE,
  EXPENSE_MATERIAL_TEMPLATES,
  inferGrantCategoryType,
  createMaterialsForCategory,
  getExpenseMaterialStats,
  evaluateExpenseCompliance,
  buildExpenseArchiveMarkdown,
} from "../grant-compliance.js";
import { formatMoney, formatPercent } from "../utils/format.js";
import { todayISO, addDaysISO, diffDaysISO, formatRelativeDateZh, formatSiYuanUpdated, isTaskOverdue, isTaskToday } from "../utils/date.js";

export function buildDailyDigestMarkdown({ dateISO = todayISO(), store, todayDocs = [], reflection = "" }) {
  const s = store.state;
  const tasks = s.tasks || [];
  const doneToday = tasks.filter((t) => t.status === "done" && t.updatedAt && new Date(t.updatedAt).toISOString().slice(0, 10) === dateISO);
  const openTasks = tasks.filter((t) => t.status !== "done").slice(0, 6);

  const todayEntries = (s.accounting?.entries || []).filter((e) => e.date === dateISO);
  const todayExp = todayEntries.filter((e) => e.type === "expense").reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const todayInc = todayEntries.filter((e) => e.type === "income").reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const accSummary = store.getMonthlyAccountingSummary(dateISO.slice(0, 7));
  const recSummary = store.getReceivablesSummary();
  const grantSummary = store.getGrantsSummary();
  const urgentRecs = (recSummary.pendingInstallments || []).filter((x) => x.isOverdue || x.isSoon);

  const lines = [
    `## 📋 工作台每日复盘 · ${dateISO}`,
    ``,
    `> 由思源工作台一键汇总：今日完成 **${doneToday.length}** 项任务 · 今日支出 **${formatMoney(todayExp)}**${todayInc > 0 ? ` / 收入 **${formatMoney(todayInc)}**` : ""} · 今日编辑 **${todayDocs.length}** 篇笔记`,
    ``,
  ];

  if (reflection && reflection.trim()) {
    lines.push(`### 💡 今日小结与明日优先`, reflection.trim(), ``);
  }

  lines.push(`### ✅ 任务推进`);
  if (doneToday.length) {
    doneToday.forEach((t) => lines.push(`- [x] ${t.title}`));
  } else {
    lines.push(`- （今日暂无新勾选的已完成任务）`);
  }
  if (openTasks.length) {
    lines.push(``, `**待继续跟进（前 ${Math.min(4, openTasks.length)} 项）**：`);
    openTasks.slice(0, 4).forEach((t) => {
      const due = t.dueDate ? `（${formatRelativeDateZh(t.dueDate, dateISO)}）` : "";
      lines.push(`- [ ] ${t.title}${due}`);
    });
  }
  lines.push(``);

  lines.push(`### 💰 今日收支与财务提醒`);
  if (todayEntries.length) {
    todayEntries.forEach((e) => {
      lines.push(`- ${e.type === "income" ? "收入" : "支出"} **${formatMoney(e.amount)}** · ${e.category}（${e.account}）${e.note ? ` — ${e.note}` : ""}`);
    });
  } else {
    lines.push(`- 今日暂无新增收支记录`);
  }
  lines.push(`- 本月累计支出 ${formatMoney(accSummary.expense)} / 预算 ${formatMoney(accSummary.budget)}（${formatPercent(accSummary.expense, accSummary.budget)}%）`);
  if (urgentRecs.length) {
    urgentRecs.slice(0, 3).forEach(({ receivable, installment, isOverdue }) => {
      lines.push(`- ${isOverdue ? "🔴 逾期回款" : "🟠 临期货款"}：${receivable.projectName} · ${installment.label} ${formatMoney(installment.amount)}（截止 ${installment.dueDate}）`);
    });
  }
  if (grantSummary.incompleteExpenseCount > 0) {
    lines.push(`- 🔬 科研经费提醒：当前有 **${grantSummary.incompleteExpenseCount}** 笔报销尚缺必交佐证材料`);
  }
  lines.push(``);

  if (todayDocs.length) {
    lines.push(`### 📝 今日编辑与沉淀的思源笔记`);
    todayDocs.forEach((d) => {
      const safeTitle = String(d.content || "未命名文档").replace(/"/g, "'");
      lines.push(`- ((${d.id} "${safeTitle}"))${d.notebookName ? `  \`${d.notebookName}\`` : ""}`);
    });
    lines.push(``);
  }

  return lines.join("\n");
}

export class ModalManager {
  constructor(ctx, rootEl) {
    this.ctx = ctx;
    this.rootEl = rootEl;
    this.backdropEl = null;
    this._onKeydown = (e) => {
      if (e.key === "Escape" && this.backdropEl) {
        this.close();
      }
    };
    window.addEventListener("keydown", this._onKeydown);
  }

  destroy() {
    window.removeEventListener("keydown", this._onKeydown);
    this.close();
  }

  close() {
    if (this.backdropEl) {
      this.backdropEl.remove();
      this.backdropEl = null;
    }
  }

  open({ title, width = 540, bodyBuilder, footerBuilder }) {
    this.close();
    const dialog = el("div", {
      className: "ch-modal-dialog",
      style: { maxWidth: `${width}px` },
      onClick: (e) => e.stopPropagation(),
    }, [
      el("div", { className: "ch-modal-head" }, [
        el("h3", { className: "ch-modal-title", text: title }),
        el("button", {
          className: "ch-modal-close",
          type: "button",
          title: "关闭窗口 (Esc)",
          "aria-label": "关闭窗口",
          html: ICONS.close,
          onClick: () => this.close(),
        }),
      ]),
    ]);

    const body = el("div", { className: "ch-modal-body" });
    bodyBuilder(body);
    dialog.appendChild(body);

    if (footerBuilder) {
      const footer = el("div", { className: "ch-modal-foot" });
      footerBuilder(footer);
      dialog.appendChild(footer);
    }

    this.backdropEl = el("div", {
      className: "ch-modal-backdrop",
      onClick: () => this.close(),
    }, [dialog]);

    this.rootEl.appendChild(this.backdropEl);
  }

  /* Reusable AI Autofill Box inside any modal */
  buildAiAutofillBox({ placeholder, buttonLabel = "AI 自动填表", onApply }) {
    let rawText = "";
    let loading = false;
    let statusMsg = "";
    const wrap = el("div", { className: "ch-modal-ai-box" });

    const paint = () => {
      wrap.innerHTML = "";
      const inp = el("textarea", {
        className: "ch-textarea ch-modal-ai-input",
        rows: "2",
        placeholder,
        text: rawText,
        onInput: (e) => { rawText = e.target.value; },
      });
      const btn = el("button", {
        className: "ch-gantt-btn is-primary ch-modal-ai-btn",
        type: "button",
        disabled: loading,
        onClick: async () => {
          if (!rawText.trim()) {
            this.ctx.bridge.notify("请先粘贴或输入一段描述文本", true);
            inp.focus();
            return;
          }
          loading = true;
          statusMsg = "正在智能识别并填充表单...";
          paint();
          try {
            const msg = await onApply(rawText.trim());
            statusMsg = msg || "已自动填充，请核对后保存";
            this.ctx.bridge.notify(statusMsg);
          } catch (err) {
            statusMsg = `解析失败：${err.message}`;
            this.ctx.bridge.notify(statusMsg, true);
          } finally {
            loading = false;
            paint();
          }
        },
      }, [
        el("span", { className: "ch-btn-icon-sm", html: ICONS.sparkles }),
        el("span", { text: loading ? "识别中..." : buttonLabel }),
      ]);

      wrap.appendChild(
        el("div", { className: "ch-modal-ai-head" }, [
          el("span", { className: "ch-modal-ai-label", text: "✨ AI 智能填表（粘贴一段原文、引用、发票或聊天记录）" }),
          btn,
        ])
      );
      wrap.appendChild(inp);
      if (statusMsg) wrap.appendChild(el("div", { className: "ch-modal-ai-status", text: statusMsg }));
    };

    paint();
    return wrap;
  }

  /* Reusable SiYuan Doc Binder input inside Task / Project modals */
  buildDocLinkerField(initialDocId, initialDocTitle, onChange) {
    const { bridge } = this.ctx;
    let docId = initialDocId || "";
    let docTitle = initialDocTitle || "";

    const wrap = el("div", { className: "ch-doc-linker" });
    const statusBar = el("div", { className: "ch-doc-linker-current" });
    const searchInput = el("input", {
      className: "ch-input",
      type: "text",
      placeholder: "输入关键词搜索并绑定思源文档（可选）...",
    });
    const resultsBox = el("div", { className: "ch-doc-linker-results is-hidden" });

    const refreshCurrent = () => {
      statusBar.innerHTML = "";
      if (docId) {
        statusBar.appendChild(
          el("div", { className: "ch-linked-chip" }, [
            el("span", { className: "ch-btn-icon-sm", html: ICONS.doc }),
            el("span", { text: docTitle || docId }),
            el("button", {
              className: "ch-linked-open",
              type: "button",
              text: "打开",
              onClick: () => bridge.openDoc(docId),
            }),
            el("button", {
              className: "ch-linked-clear",
              type: "button",
              text: "解绑",
              onClick: () => {
                docId = "";
                docTitle = "";
                onChange("", "");
                refreshCurrent();
              },
            }),
          ])
        );
      }
    };
    refreshCurrent();

    let timer = null;
    searchInput.addEventListener("input", () => {
      clearTimeout(timer);
      const q = searchInput.value.trim();
      if (!q) {
        resultsBox.classList.add("is-hidden");
        return;
      }
      timer = setTimeout(async () => {
        const docs = await bridge.searchDocs(q, 6);
        resultsBox.innerHTML = "";
        if (!docs.length) {
          resultsBox.classList.add("is-hidden");
          return;
        }
        docs.forEach((d) => {
          resultsBox.appendChild(
            el("button", {
              className: "ch-linker-opt",
              type: "button",
              onClick: () => {
                docId = d.docId || d.id;
                docTitle = d.content;
                onChange(docId, docTitle);
                searchInput.value = "";
                resultsBox.classList.add("is-hidden");
                refreshCurrent();
              },
            }, [
              el("span", { text: d.content }),
              d.notebookName ? el("small", { text: d.notebookName }) : null,
            ])
          );
        });
        resultsBox.classList.remove("is-hidden");
      }, 150);
    });

    wrap.appendChild(statusBar);
    wrap.appendChild(searchInput);
    wrap.appendChild(resultsBox);
    return wrap;
  }

  /* 1. Task Editor Modal */
  openTaskEditor(taskOrDefaults) {
    const { store, bridge } = this.ctx;
    const isEdit = Boolean(taskOrDefaults && taskOrDefaults.id);
    const draft = {
      title: taskOrDefaults?.title || "",
      status: taskOrDefaults?.status || "open",
      priority: taskOrDefaults?.priority || "medium",
      projectId: taskOrDefaults?.projectId || "",
      categoryId: taskOrDefaults?.categoryId || "",
      scheduledDate: taskOrDefaults?.scheduledDate || "",
      dueDate: taskOrDefaults?.dueDate || "",
      docId: taskOrDefaults?.docId || "",
      docTitle: taskOrDefaults?.docTitle || "",
      notes: taskOrDefaults?.notes || "",
    };

    let titleInput;
    const save = () => {
      if (!draft.title.trim()) {
        bridge.notify("请输入任务标题", true);
        titleInput?.focus();
        return;
      }
      if (isEdit) {
        store.updateTask(taskOrDefaults.id, draft);
      } else {
        store.addTask(draft);
      }
      this.close();
    };

    const paint = (body) => {
      body.innerHTML = "";
      if (!isEdit) {
        body.appendChild(
          this.buildAiAutofillBox({
            placeholder: "一句话填表，例如：周五前完成银行年报数据清洗 高优先 科研论文",
            buttonLabel: "AI 填表",
            onApply: async (txt) => {
              const res = await this.ctx.ai.parseTask(txt);
              const d = res.data || {};
              if (d.title) draft.title = d.title;
              if (d.priority) draft.priority = d.priority;
              if (d.dueDate) draft.dueDate = d.dueDate;
              if (d.scheduledDate) draft.scheduledDate = d.scheduledDate;
              if (d.categoryId) draft.categoryId = d.categoryId;
              if (d.notes) draft.notes = d.notes;
              paint(body);
              return res.source === "ai" ? "✨ AI 已自动填好任务字段" : "⚡ 本地智能解析已填表";
            },
          })
        );
      }

      titleInput = el("input", {
        className: "ch-input is-lg",
        type: "text",
        placeholder: "任务名称...",
        value: draft.title,
        onInput: (e) => { draft.title = e.target.value; },
        onKeydown: (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save(); },
      });
      body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "任务标题" }), titleInput]));

      const row1 = el("div", { className: "ch-field-grid-2" }, [
        el("div", { className: "ch-field" }, [
          el("label", { text: "状态" }),
          el("select", {
            className: "ch-input",
            onChange: (e) => { draft.status = e.target.value; },
          }, [
            ["open", "待办 (Open)"],
            ["in_progress", "进行中 (In progress)"],
            ["done", "已完成 (Done)"],
            ["none", "未分类 (None)"],
          ].map(([v, l]) => el("option", { value: v, text: l, selected: draft.status === v }))),
        ]),
        el("div", { className: "ch-field" }, [
          el("label", { text: "优先级" }),
          el("select", {
            className: "ch-input",
            onChange: (e) => { draft.priority = e.target.value; },
          }, [
            ["high", "高优先级"],
            ["medium", "中优先级"],
            ["low", "低优先级"],
            ["none", "无"],
          ].map(([v, l]) => el("option", { value: v, text: l, selected: draft.priority === v }))),
        ]),
      ]);
      body.appendChild(row1);

      const row2 = el("div", { className: "ch-field-grid-2" }, [
        el("div", { className: "ch-field" }, [
          el("label", { text: "所属项目" }),
          el("select", {
            className: "ch-input",
            onChange: (e) => { draft.projectId = e.target.value; },
          }, [
            el("option", { value: "", text: "无所属项目", selected: !draft.projectId }),
            ...store.state.projects.filter((p) => p.status !== "archived").map((p) =>
              el("option", { value: p.id, text: p.name, selected: draft.projectId === p.id })
            ),
          ]),
        ]),
        el("div", { className: "ch-field" }, [
          el("label", { text: "分类（留空则继承项目）" }),
          el("select", {
            className: "ch-input",
            onChange: (e) => { draft.categoryId = e.target.value; },
          }, [
            el("option", { value: "", text: "跟随项目 / 未分配", selected: !draft.categoryId }),
            ...store.state.categories.map((c) =>
              el("option", { value: c.id, text: c.name, selected: draft.categoryId === c.id })
            ),
          ]),
        ]),
      ]);
      body.appendChild(row2);

      const row3 = el("div", { className: "ch-field-grid-2" }, [
        el("div", { className: "ch-field" }, [
          el("label", { text: "计划开始日期" }),
          el("input", {
            className: "ch-input",
            type: "date",
            value: draft.scheduledDate,
            onChange: (e) => { draft.scheduledDate = e.target.value; },
          }),
        ]),
        el("div", { className: "ch-field" }, [
          el("label", { text: "截止日期" }),
          el("input", {
            className: "ch-input",
            type: "date",
            value: draft.dueDate,
            onChange: (e) => { draft.dueDate = e.target.value; },
          }),
        ]),
      ]);
      body.appendChild(row3);

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "关联思源文档" }),
          this.buildDocLinkerField(draft.docId, draft.docTitle, (id, t) => {
            draft.docId = id;
            draft.docTitle = t;
          }),
        ])
      );

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "备注" }),
          el("textarea", {
            className: "ch-textarea",
            rows: "3",
            placeholder: "补充细节、验收标准或相关思路...",
            text: draft.notes,
            onInput: (e) => { draft.notes = e.target.value; },
          }),
        ])
      );
    };

    this.open({
      title: isEdit ? "编辑任务" : "新建任务",
      width: 560,
      bodyBuilder: (body) => {
        paint(body);
        requestAnimationFrame(() => titleInput?.focus());
      },
      footerBuilder: (foot) => {
        if (isEdit) {
          foot.appendChild(
            el("button", {
              className: "ch-btn is-danger is-left",
              type: "button",
              text: "删除任务",
              onClick: () => {
                store.deleteTask(taskOrDefaults.id);
                this.close();
              },
            })
          );
        }
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", { className: "ch-btn is-primary", type: "button", text: "保存", onClick: save }));
      },
    });
  }

  /* 2. Quick Date Edit Modal */
  openQuickDateModal(task) {
    const { store } = this.ctx;
    let sched = task.scheduledDate || "";
    let due = task.dueDate || "";
    const today = todayISO();

    this.open({
      title: `调整日期 · ${task.title.slice(0, 18)}`,
      width: 420,
      bodyBuilder: (body) => {
        let schedEl, dueEl;
        const quickRow = el("div", { className: "ch-quick-date-row" }, [
          ["今天", today, today],
          ["明天", addDaysISO(today, 1), addDaysISO(today, 1)],
          ["3天后", today, addDaysISO(today, 3)],
          ["下周", addDaysISO(today, 7), addDaysISO(today, 7)],
          ["清空日期", "", ""],
        ].map(([label, s, d]) =>
          el("button", {
            className: "ch-adv-chip",
            type: "button",
            text: label,
            onClick: () => {
              sched = s;
              due = d;
              if (schedEl) schedEl.value = s;
              if (dueEl) dueEl.value = d;
            },
          })
        ));
        body.appendChild(quickRow);

        schedEl = el("input", { className: "ch-input", type: "date", value: sched, onChange: (e) => { sched = e.target.value; } });
        dueEl = el("input", { className: "ch-input", type: "date", value: due, onChange: (e) => { due = e.target.value; } });

        body.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [el("label", { text: "计划开始" }), schedEl]),
            el("div", { className: "ch-field" }, [el("label", { text: "截止日期" }), dueEl]),
          ])
        );
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(
          el("button", {
            className: "ch-btn is-primary",
            type: "button",
            text: "应用日期",
            onClick: () => {
              store.updateTask(task.id, { scheduledDate: sched, dueDate: due });
              this.close();
            },
          })
        );
      },
    });
  }

  /* 3. Project Editor Modal */
  openProjectEditor(project) {
    const { store, bridge } = this.ctx;
    const isEdit = Boolean(project?.id);
    const today = todayISO();
    const draft = {
      name: project?.name || "",
      color: project?.color || PROJECT_COLORS[store.state.projects.length % PROJECT_COLORS.length],
      categoryId: project?.categoryId || "",
      status: project?.status || "active",
      startDate: project?.startDate || today,
      endDate: project?.endDate || addDaysISO(today, 7),
      docId: project?.docId || "",
      docTitle: project?.docTitle || "",
      description: project?.description || "",
    };

    let nameInput;
    const save = () => {
      if (!draft.name.trim()) {
        bridge.notify("请输入项目名称", true);
        nameInput?.focus();
        return;
      }
      if (isEdit) store.updateProject(project.id, draft);
      else store.addProject(draft);
      this.close();
    };

    this.open({
      title: isEdit ? "编辑项目" : "新建项目",
      width: 540,
      bodyBuilder: (body) => {
        nameInput = el("input", {
          className: "ch-input is-lg",
          type: "text",
          placeholder: "项目名称...",
          value: draft.name,
          onInput: (e) => { draft.name = e.target.value; },
        });
        body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "项目名称" }), nameInput]));

        // Color swatches
        const swatchWrap = el("div", { className: "ch-swatch-row" });
        const paintSwatches = () => {
          swatchWrap.innerHTML = "";
          PROJECT_COLORS.forEach((c) => {
            swatchWrap.appendChild(
              el("button", {
                className: `ch-swatch-btn ${draft.color === c ? "is-active" : ""}`,
                type: "button",
                style: { background: c },
                onClick: () => {
                  draft.color = c;
                  paintSwatches();
                },
              })
            );
          });
        };
        paintSwatches();
        body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "项目标识色" }), swatchWrap]));

        body.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "项目状态" }),
              el("select", { className: "ch-input", onChange: (e) => { draft.status = e.target.value; } }, [
                ["active", "进行中"],
                ["completed", "已完成"],
                ["archived", "已归档"],
              ].map(([v, l]) => el("option", { value: v, text: l, selected: draft.status === v }))),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "所属分类" }),
              el("select", { className: "ch-input", onChange: (e) => { draft.categoryId = e.target.value; } }, [
                el("option", { value: "", text: "未分配分类", selected: !draft.categoryId }),
                ...store.state.categories.map((c) => el("option", { value: c.id, text: c.name, selected: draft.categoryId === c.id })),
              ]),
            ]),
          ])
        );

        body.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "开始日期" }),
              el("input", { className: "ch-input", type: "date", value: draft.startDate, onChange: (e) => { draft.startDate = e.target.value; } }),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "目标截止" }),
              el("input", { className: "ch-input", type: "date", value: draft.endDate, onChange: (e) => { draft.endDate = e.target.value; } }),
            ]),
          ])
        );

        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "关联项目主页文档（思源）" }),
            this.buildDocLinkerField(draft.docId, draft.docTitle, (id, t) => {
              draft.docId = id;
              draft.docTitle = t;
            }),
          ])
        );

        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "项目说明" }),
            el("textarea", {
              className: "ch-textarea",
              rows: "2",
              placeholder: "简短目标与产出说明...",
              text: draft.description,
              onInput: (e) => { draft.description = e.target.value; },
            }),
          ])
        );
        requestAnimationFrame(() => nameInput?.focus());
      },
      footerBuilder: (foot) => {
        if (isEdit) {
          foot.appendChild(
            el("button", {
              className: "ch-btn is-danger is-left",
              type: "button",
              text: "删除项目",
              onClick: () => {
                store.deleteProject(project.id);
                this.close();
              },
            })
          );
        }
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", { className: "ch-btn is-primary", type: "button", text: "保存项目", onClick: save }));
      },
    });
  }

  /* 4. Sticky Note Editor Modal */
  openStickyEditor(note) {
    const { store, bridge } = this.ctx;
    const isEdit = Boolean(note?.id);
    const draft = {
      title: note?.title || "",
      content: note?.content || "",
      color: note?.color || "cream",
    };

    let bodyInput;
    const save = () => {
      if (!draft.title.trim() && !draft.content.trim()) {
        bridge.notify("标题和正文至少填写一项", true);
        return;
      }
      if (isEdit) store.updateStickyNote(note.id, draft);
      else store.addStickyNote(draft);
      this.close();
    };

    this.open({
      title: isEdit ? "改一改便签" : "贴一张新便签",
      width: 500,
      bodyBuilder: (body) => {
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "标题（可选）" }),
            el("input", {
              className: "ch-input",
              type: "text",
              placeholder: "留空则自动用首行作为标题",
              value: draft.title,
              onInput: (e) => { draft.title = e.target.value; },
            }),
          ])
        );

        bodyInput = el("textarea", {
          className: "ch-textarea",
          rows: "6",
          placeholder: "支持简单 Markdown，如：\n- [ ] 待办项\n- 普通列表\n**加粗文字**",
          text: draft.content,
          onInput: (e) => { draft.content = e.target.value; },
          onKeydown: (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save(); },
        });
        body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "便签正文 (Cmd/Ctrl + Enter 保存)" }), bodyInput]));

        const colorRow = el("div", { className: "ch-paper-color-row" });
        const colors = [
          ["cream", "奶油米纸", "#fcf7eb"],
          ["sage", "青草浅绿", "#f0f6ec"],
          ["blush", "微暖桃纸", "#fdf1ec"],
          ["sky", "清淡雾蓝", "#eef5f8"],
        ];
        const paintColors = () => {
          colorRow.innerHTML = "";
          colors.forEach(([key, label, hex]) => {
            colorRow.appendChild(
              el("button", {
                className: `ch-paper-chip ${draft.color === key ? "is-active" : ""}`,
                type: "button",
                onClick: () => { draft.color = key; paintColors(); },
              }, [
                el("span", { className: "ch-paper-dot", style: { background: hex } }),
                el("span", { text: label }),
              ])
            );
          });
        };
        paintColors();
        body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "纸张底色" }), colorRow]));

        requestAnimationFrame(() => bodyInput?.focus());
      },
      footerBuilder: (foot) => {
        if (isEdit) {
          foot.appendChild(
            el("button", {
              className: "ch-btn is-left",
              type: "button",
              text: note.archived ? "晾回来" : "收起来",
              onClick: () => {
                store.updateStickyNote(note.id, { archived: !note.archived });
                this.close();
              },
            })
          );
          foot.appendChild(
            el("button", {
              className: "ch-btn",
              type: "button",
              title: "把这张便签保存为一篇正式思源文档",
              text: "转为思源文档",
              onClick: async () => {
                const title = draft.title || (draft.content.split("\n")[0] || "便签整理").slice(0, 24);
                await bridge.createDoc(store.state.settings.defaultNewDocNotebookId, title, draft.content);
                this.close();
              },
            })
          );
          foot.appendChild(
            el("button", {
              className: "ch-btn is-danger",
              type: "button",
              text: "删除",
              onClick: () => {
                store.deleteStickyNote(note.id);
                this.close();
              },
            })
          );
        }
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", { className: "ch-btn is-primary", type: "button", text: "保存便签", onClick: save }));
      },
    });
  }

  /* 5. All Sticky Notes Manager */
  openStickyManager() {
    const { store } = this.ctx;
    let tab = "active";
    let query = "";

    const renderBody = (body) => {
      body.innerHTML = "";
      const notes = store.state.stickyNotes
        .filter((n) => (tab === "archived" ? n.archived : !n.archived))
        .filter((n) => !query || `${n.title} ${n.content}`.toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

      body.appendChild(
        el("div", { className: "ch-mgr-bar" }, [
          el("div", { className: "ch-mgr-tabs" }, [
            el("button", {
              className: `ch-adv-chip ${tab === "active" ? "is-active" : ""}`,
              type: "button",
              text: `晾在绳上 (${store.state.stickyNotes.filter((n) => !n.archived).length})`,
              onClick: () => { tab = "active"; renderBody(body); },
            }),
            el("button", {
              className: `ch-adv-chip ${tab === "archived" ? "is-active" : ""}`,
              type: "button",
              text: `收起来的 (${store.state.stickyNotes.filter((n) => n.archived).length})`,
              onClick: () => { tab = "archived"; renderBody(body); },
            }),
          ]),
          el("input", {
            className: "ch-input ch-mgr-search",
            type: "text",
            placeholder: "搜索便签...",
            value: query,
            onInput: (e) => { query = e.target.value; renderBody(body); },
          }),
          el("button", {
            className: "ch-btn is-primary",
            type: "button",
            text: "+ 贴一张",
            onClick: () => this.openStickyEditor(null),
          }),
        ])
      );

      const list = el("div", { className: "ch-mgr-list" });
      if (!notes.length) {
        list.appendChild(el("div", { className: "ch-card-empty", text: "这里还没有便签" }));
      } else {
        notes.forEach((n, idx) => {
          list.appendChild(
            el("div", { className: "ch-mgr-row" }, [
              el("div", { className: "ch-mgr-row-main", onClick: () => this.openStickyEditor(n) }, [
                el("strong", { text: n.title || n.content.split("\n")[0]?.slice(0, 32) || "空白便签" }),
                el("p", { text: n.content.slice(0, 96) }),
              ]),
              el("div", { className: "ch-mgr-row-acts" }, [
                tab === "active" && idx > 0
                  ? el("button", {
                      className: "ch-btn is-sm",
                      type: "button",
                      text: "上移",
                      onClick: () => {
                        const ids = notes.map((x) => x.id);
                        [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
                        store.reorderStickyNotes(ids);
                        renderBody(body);
                      },
                    })
                  : null,
                el("button", {
                  className: "ch-btn is-sm",
                  type: "button",
                  text: n.archived ? "晾回来" : "收起来",
                  onClick: () => {
                    store.updateStickyNote(n.id, { archived: !n.archived });
                    renderBody(body);
                  },
                }),
                el("button", {
                  className: "ch-btn is-sm is-danger",
                  type: "button",
                  text: "删除",
                  onClick: () => {
                    store.deleteStickyNote(n.id);
                    renderBody(body);
                  },
                }),
              ]),
            ])
          );
        });
      }
      body.appendChild(list);
    };

    this.open({
      title: "全部便签 · 随手晾晾",
      width: 680,
      bodyBuilder: (body) => renderBody(body),
    });
  }

  /* 6. Focus Task Picker Modal */
  openFocusTaskPicker() {
    const { store } = this.ctx;
    let query = "";
    const today = todayISO();

    const paint = (body) => {
      body.innerHTML = "";
      const input = el("input", {
        className: "ch-input",
        type: "text",
        placeholder: "搜索未完成任务（优先显示逾期与今日）...",
        value: query,
        onInput: (e) => { query = e.target.value; paint(body); },
      });
      body.appendChild(input);

      const candidates = store.state.tasks
        .filter((t) => t.status !== "done")
        .filter((t) => !query || t.title.toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) => {
          const score = (t) => (isTaskOverdue(t, today) ? 0 : isTaskToday(t, today) ? 1 : 2);
          return score(a) - score(b);
        });

      const list = el("div", { className: "ch-picker-list" });
      candidates.forEach((t) => {
        const proj = store.getProjectById(t.projectId);
        list.appendChild(
          el("button", {
            className: `ch-picker-row ${store.state.focus.taskId === t.id ? "is-active" : ""}`,
            type: "button",
            onClick: () => {
              store.mutate((s) => { s.focus.taskId = t.id; }, "focus");
              this.close();
            },
          }, [
            el("span", { className: `ch-prio-dot is-${t.priority || "none"}` }),
            el("div", { className: "ch-picker-main" }, [
              el("div", { text: t.title }),
              el("small", { text: [proj?.name, t.dueDate ? `截止 ${formatRelativeDateZh(t.dueDate)}` : ""].filter(Boolean).join(" · ") || "无项目" }),
            ]),
            t.pomodoroCount ? el("span", { className: "ch-picker-pomo", text: `🍅 ${t.pomodoroCount}` }) : null,
          ])
        );
      });
      if (!candidates.length) {
        list.appendChild(el("div", { className: "ch-card-empty", text: "没有未完成任务" }));
      }
      body.appendChild(list);
      requestAnimationFrame(() => input.focus());
    };

    this.open({ title: "选择当前专注任务", width: 480, bodyBuilder: paint });
  }

  /* 7. SiYuan - [ ] Todo Scanner Modal */
  async openSiYuanTodoScanner() {
    const { bridge, store } = this.ctx;
    let showChecked = false;
    let query = "";
    let todos = await bridge.scanSiYuanTodos(120);

    const importedBlockIds = new Set(store.state.tasks.map((t) => t.sourceBlockId).filter(Boolean));

    const paint = (body) => {
      body.innerHTML = "";
      body.appendChild(
        el("div", { className: "ch-mgr-bar" }, [
          el("input", {
            className: "ch-input ch-mgr-search",
            type: "text",
            placeholder: "按关键词或文档名筛选思源 - [ ] 待办...",
            value: query,
            onInput: (e) => { query = e.target.value; paint(body); },
          }),
          el("label", { className: "ch-checkbox-label" }, [
            el("input", {
              type: "checkbox",
              checked: showChecked,
              onChange: (e) => { showChecked = e.target.checked; paint(body); },
            }),
            el("span", { text: "显示已勾选" }),
          ]),
        ])
      );

      const list = todos.filter((item) => {
        if (!showChecked && item.checked) return false;
        if (query && !`${item.content} ${item.docTitle} ${item.notebookName}`.toLowerCase().includes(query.toLowerCase())) {
          return false;
        }
        return true;
      });

      const listEl = el("div", { className: "ch-mgr-list" });
      if (!list.length) {
        listEl.appendChild(el("div", { className: "ch-card-empty", text: "没有找到匹配的笔记 - [ ] 待办" }));
      } else {
        list.slice(0, 60).forEach((item) => {
          const alreadyImported = importedBlockIds.has(item.id);
          listEl.appendChild(
            el("div", { className: `ch-mgr-row ${item.checked ? "is-done" : ""}` }, [
              el("button", {
                className: `ch-check-btn ${item.checked ? "is-checked" : ""}`,
                type: "button",
                title: "直接同步勾选思源原笔记中的复选框",
                html: item.checked ? ICONS.check : "",
                onClick: async () => {
                  const ok = await bridge.toggleSiYuanTodoBlock(item, !item.checked);
                  if (ok) {
                    item.checked = !item.checked;
                    paint(body);
                  }
                },
              }),
              el("div", { className: "ch-mgr-row-main" }, [
                el("strong", { text: item.content }),
                el("p", { text: `${item.notebookName || "笔记本"} / ${(item.docTitle || item.hpath || "").replace(/^\/+/, "")}` }),
              ]),
              el("div", { className: "ch-mgr-row-acts" }, [
                el("button", {
                  className: "ch-btn is-sm",
                  type: "button",
                  text: "打开原文",
                  onClick: () => bridge.openDoc(item.root_id || item.id),
                }),
                el("button", {
                  className: `ch-btn is-sm ${alreadyImported ? "" : "is-primary"}`,
                  type: "button",
                  disabled: alreadyImported,
                  text: alreadyImported ? "已导入看板" : "导入看板",
                  onClick: () => {
                    store.addTask({
                      title: item.content,
                      status: item.checked ? "done" : "open",
                      priority: "medium",
                      docId: item.root_id || item.id,
                      docTitle: item.docTitle || item.hpath,
                      sourceBlockId: item.id,
                    });
                    importedBlockIds.add(item.id);
                    bridge.notify("已导入到任务工作区");
                    paint(body);
                  },
                }),
              ]),
            ])
          );
        });
      }
      body.appendChild(listEl);
    };

    this.open({
      title: `思源笔记 - [ ] 待办扫描 (${todos.filter((t) => !t.checked).length} 项未完成)`,
      width: 720,
      bodyBuilder: paint,
    });
  }

  /* 8. Bookmark Doc Picker Modal */
  async openBookmarkPicker() {
    const { bridge, store } = this.ctx;
    let query = "";
    let docs = await bridge.queryRecentDocs(20);

    const paint = (body) => {
      body.innerHTML = "";
      const input = el("input", {
        className: "ch-input",
        type: "text",
        placeholder: "搜索任意思源文档，点击固定/取消固定到主页书签...",
        value: query,
        onInput: async (e) => {
          query = e.target.value;
          docs = await bridge.searchDocs(query, 20);
          renderList();
        },
      });
      body.appendChild(input);

      const listEl = el("div", { className: "ch-picker-list" });
      const renderList = () => {
        listEl.innerHTML = "";
        const pinnedIds = new Set((store.state.pinnedDocs || []).map((p) => p.id));
        docs.forEach((d) => {
          const id = d.docId || d.id;
          const isPinned = pinnedIds.has(id);
          listEl.appendChild(
            el("button", {
              className: `ch-picker-row ${isPinned ? "is-active" : ""}`,
              type: "button",
              onClick: () => {
                store.togglePinDoc({ id, title: d.content, box: d.box, notebookName: d.notebookName });
                renderList();
              },
            }, [
              el("span", { className: "ch-btn-icon-sm", html: ICONS.doc }),
              el("div", { className: "ch-picker-main" }, [
                el("div", { text: d.content }),
                el("small", { text: d.notebookName || d.hpath }),
              ]),
              el("span", { className: "ch-picker-badge", text: isPinned ? "已固定" : "+ 固定" }),
            ])
          );
        });
      };
      renderList();
      body.appendChild(listEl);
      requestAnimationFrame(() => input.focus());
    };

    this.open({ title: "管理主页书签", width: 520, bodyBuilder: paint });
  }

  /* 8.5 Master-Detail 2-Column Notebook Reading Room Explorer ("双栏笔记本阅读室") */
  async openNotebookModal(initialNb, opts = {}) {
    const { bridge, store, actions } = this.ctx;
    const allNotebooks = (this.ctx.notebooksOverview?.length ? this.ctx.notebooksOverview : this.ctx.notebooks) || [];
    if (!allNotebooks.length) {
      bridge.notify("当前未检测到打开的思源笔记本");
      return;
    }

    let currentNb = allNotebooks.find((n) => n.id === initialNb?.id) || allNotebooks[0];
    let query = "";
    let showHidden = Boolean(opts.showHidden);
    let docs = await bridge.queryNotebookDocs(currentNb.id, "", 100);

    const paint = (body) => {
      body.innerHTML = "";
      const customMeta = store.state.settings.notebookShelf?.customMeta || {};
      const sortedNbs = [...allNotebooks].sort((a, b) => (customMeta[b.id]?.pinned ? 1 : 0) - (customMeta[a.id]?.pinned ? 1 : 0));
      const railNbs = showHidden ? sortedNbs : sortedNbs.filter((n) => !customMeta[n.id]?.hidden);
      const hiddenCnt = sortedNbs.filter((n) => customMeta[n.id]?.hidden).length;
      const curMeta = customMeta[currentNb.id] || {};
      const curPal = resolveNotebookPalette(currentNb, customMeta, sortedNbs.indexOf(currentNb));

      const shell = el("div", { className: "ch-nb-explorer" });

      /* Left Rail: All Notebooks with color spines & doc counts */
      const rail = el("aside", { className: "ch-nb-explorer-rail" }, [
        el("div", { className: "ch-nb-rail-head", text: `全部笔记本 (${sortedNbs.length})` }),
        el("div", { className: "ch-nb-rail-list" }, railNbs.map((n, i) => {
          const p = resolveNotebookPalette(n, customMeta, i);
          const m = customMeta[n.id] || {};
          return el("button", {
            className: `ch-nb-rail-item ${n.id === currentNb.id ? "is-active" : ""} ${m.hidden ? "is-hidden-nb" : ""}`,
            type: "button",
            onClick: async () => {
              currentNb = n;
              query = "";
              docs = await bridge.queryNotebookDocs(currentNb.id, "", 100);
              paint(body);
            },
          }, [
            el("span", { className: "ch-nb-rail-dot", style: { background: p.spine } }),
            el("span", { className: "ch-nb-rail-name", text: n.name }),
            m.pinned ? el("span", { className: "ch-nb-pin-mark", html: ICONS.pin }) : null,
            el("span", { className: "ch-nb-rail-cnt", text: String(n.docCount ?? "") }),
          ]);
        })),
        hiddenCnt > 0
          ? el("button", {
              className: "ch-nb-rail-toggle",
              type: "button",
              text: showHidden ? "隐藏已折叠本子" : `显示已隐藏本子 (${hiddenCnt})`,
              onClick: () => { showHidden = !showHidden; paint(body); },
            })
          : null,
      ]);

      /* Right Pane: Selected Notebook Banner + Search + Document List */
      const main = el("div", { className: "ch-nb-explorer-main" });

      main.appendChild(
        el("div", {
          className: "ch-nb-explorer-banner",
          style: { "--nb-spine": curPal.spine, "--nb-cover": curPal.cover, "--nb-ink": curPal.ink },
        }, [
          el("div", { className: "ch-nb-explorer-info" }, [
            el("h4", { className: "ch-nb-explorer-title", text: currentNb.name }),
            el("div", {
              className: "ch-nb-explorer-sub",
              text: [curMeta.subtitle || "思源原生笔记本", `${docs.length} 篇文档`].join(" · "),
            }),
          ]),
          el("div", { className: "ch-nb-explorer-acts" }, [
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: curMeta.pinned ? "取消置顶" : "置顶",
              onClick: () => {
                store.updateNotebookMeta(currentNb.id, { pinned: !curMeta.pinned });
                paint(body);
              },
            }),
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "定制封面",
              onClick: () => this.openNotebookCustomizeModal(currentNb),
            }),
            el("button", {
              className: "ch-mini-text-btn is-accent",
              type: "button",
              text: "+ 在此新建",
              onClick: () => this.openNewDocModal("", currentNb.id),
            }),
          ]),
        ])
      );

      const listEl = el("div", { className: "ch-mgr-list ch-nb-explorer-docs" });
      const renderDocs = () => {
        listEl.innerHTML = "";
        if (!docs.length) {
          listEl.appendChild(el("div", { className: "ch-card-empty", text: query ? "没有找到匹配的文档" : "该笔记本中暂无文档，点击右上角「+ 在此新建」开始记录" }));
          return;
        }
        const pinnedIds = new Set((store.state.pinnedDocs || []).map((p) => p.id));
        docs.forEach((doc) => {
          const isPinned = pinnedIds.has(doc.id);
          listEl.appendChild(
            el("div", { className: "ch-mgr-row" }, [
              el("span", { className: "ch-doc-row-icon", html: ICONS.doc }),
              el("div", {
                className: "ch-mgr-row-main",
                onClick: () => {
                  bridge.openDoc(doc.id);
                  this.close();
                },
              }, [
                el("strong", { text: doc.content }),
                el("p", { text: [doc.hpath?.replace(/^\/+/, ""), doc.updated ? `更新于 ${formatSiYuanUpdated(doc.updated)}` : ""].filter(Boolean).join(" · ") }),
              ]),
              el("div", { className: "ch-mgr-row-acts" }, [
                el("button", {
                  className: `ch-btn is-sm ${isPinned ? "is-primary" : ""}`,
                  type: "button",
                  text: isPinned ? "已固定" : "固定书签",
                  onClick: () => {
                    store.togglePinDoc({ id: doc.id, title: doc.content, box: doc.box, notebookName: currentNb.name });
                    renderDocs();
                  },
                }),
                el("button", {
                  className: "ch-btn is-sm",
                  type: "button",
                  text: "打开",
                  onClick: () => {
                    bridge.openDoc(doc.id);
                    this.close();
                  },
                }),
              ]),
            ])
          );
        });
      };

      main.appendChild(
        el("div", { className: "ch-mgr-bar" }, [
          el("input", {
            className: "ch-input ch-mgr-search",
            type: "text",
            placeholder: `在「${currentNb.name}」中搜索文档标题或路径...`,
            value: query,
            onInput: async (e) => {
              query = e.target.value;
              docs = await bridge.queryNotebookDocs(currentNb.id, query, 100);
              renderDocs();
            },
          }),
          el("button", {
            className: "ch-btn is-sm",
            type: "button",
            text: "同步筛选最近笔记",
            title: "让首页左侧「最近笔记」只显示本笔记本的文档",
            onClick: () => {
              actions.selectNotebookFilter(currentNb.id, currentNb.name);
              bridge.notify(`首页「最近笔记」已筛选为「${currentNb.name}」`);
            },
          }),
        ])
      );

      renderDocs();
      main.appendChild(listEl);

      shell.appendChild(rail);
      shell.appendChild(main);
      body.appendChild(shell);
    };

    this.open({
      title: "笔记本阅读室 · 全部本子与文档",
      width: 880,
      bodyBuilder: paint,
    });
  }

  /* 8.6 Notebook Cover Color, Subtitle & Pin Customizer */
  openNotebookCustomizeModal(nb) {
    const { store, bridge } = this.ctx;
    if (!nb?.id) return;
    const customMeta = store.state.settings.notebookShelf?.customMeta || {};
    const cur = customMeta[nb.id] || {};
    const curPal = resolveNotebookPalette(nb, customMeta, 0);

    const draft = {
      name: nb.name || "",
      palette: cur.palette || curPal.key,
      subtitle: cur.subtitle || "",
      pinned: Boolean(cur.pinned),
      hidden: Boolean(cur.hidden),
    };

    const paint = (body) => {
      body.innerHTML = "";
      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "笔记本名称（修改后将同步重命名思源原生笔记本）" }),
          el("input", {
            className: "ch-input",
            type: "text",
            value: draft.name,
            onInput: (e) => { draft.name = e.target.value; },
          }),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "选择书脊与封面配色（Kami 莫兰迪纸感色板）" }),
          el("div", { className: "ch-nb-palette-grid" }, NOTEBOOK_PALETTES.map((p) =>
            el("button", {
              className: `ch-nb-pal-chip ${draft.palette === p.key ? "is-active" : ""}`,
              type: "button",
              onClick: () => { draft.palette = p.key; paint(body); },
            }, [
              el("span", { className: "ch-nb-pal-swatch", style: { background: p.spine } }),
              el("span", { text: p.label }),
            ])
          )),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "一句话用途备注（显示在笔记本标题下方，方便一眼区分）" }),
          el("input", {
            className: "ch-input",
            type: "text",
            placeholder: "例如：在投论文草稿、实证代码与审稿回复...",
            value: draft.subtitle,
            onInput: (e) => { draft.subtitle = e.target.value; },
          }),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-toggle-grid" }, [
          el("label", { className: "ch-switch-row" }, [
            el("span", { text: "置顶排到书架最前" }),
            el("input", { type: "checkbox", checked: draft.pinned, onChange: (e) => { draft.pinned = e.target.checked; } }),
          ]),
          el("label", { className: "ch-switch-row" }, [
            el("span", { text: "从首页书架隐藏" }),
            el("input", { type: "checkbox", checked: draft.hidden, onChange: (e) => { draft.hidden = e.target.checked; } }),
          ]),
        ])
      );
    };

    this.open({
      title: `定制笔记本封面 · ${nb.name}`,
      width: 480,
      bodyBuilder: paint,
      footerBuilder: (foot) => {
        foot.appendChild(
          el("button", {
            className: "ch-btn is-danger is-left",
            type: "button",
            text: "删除此本子",
            onClick: () => {
              this.close();
              this.ctx.actions.confirmDeleteNotebook(nb);
            },
          })
        );
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(
          el("button", {
            className: "ch-btn is-primary",
            type: "button",
            text: "保存设置",
            onClick: async () => {
              const nextName = draft.name.trim();
              if (nextName && nextName !== nb.name) {
                const ok = await bridge.renameNotebook(nb.id, nextName);
                if (!ok) return;
              }
              store.updateNotebookMeta(nb.id, {
                palette: draft.palette,
                subtitle: draft.subtitle,
                pinned: draft.pinned,
                hidden: draft.hidden,
              });
              this.close();
              await this.ctx.actions.refreshSiYuanData();
              bridge.notify(`已更新「${nextName || nb.name}」设置 ✓`);
            },
          })
        );
      },
    });
  }

  /* 8.65 Safe Delete Notebook Confirmation Modal (1-click for empty notebooks; name-typed guard for non-empty!) */
  openDeleteNotebookConfirmModal(nb, { docCount = 0, onDeleted = null } = {}) {
    const { store, bridge } = this.ctx;
    if (!nb?.id) return;
    const isEmpty = !(Number(docCount) > 0);
    let typedName = "";
    let deleting = false;
    let confirmBtn;

    const updateBtnState = () => {
      if (!confirmBtn) return;
      confirmBtn.disabled = deleting || (!isEmpty && typedName.trim() !== String(nb.name || "").trim());
    };

    this.open({
      title: isEmpty ? "删除空白笔记本" : "确认删除笔记本（含文档）",
      width: 460,
      bodyBuilder: (body) => {
        body.appendChild(
          el("div", { className: "ch-danger-confirm-box" }, [
            el("p", {
              className: "ch-danger-confirm-title",
              text: isEmpty
                ? `确定删除空白笔记本「${nb.name}」吗？`
                : `警告：笔记本「${nb.name}」内仍有 ${docCount} 篇文档！`,
            }),
            el("p", {
              className: "ch-danger-confirm-sub",
              text: isEmpty
                ? "该本子目前包含 0 篇文档，将直接从思源工作空间中移除，不影响其他笔记本。"
                : "删除笔记本会将其下所有文档一并移出思源（可在思源数据历史/回收站找回，但请务必先确认）。为防误删，请在下方输入完整本子名称后确认。",
            }),
          ])
        );
        if (!isEmpty) {
          body.appendChild(
            el("div", { className: "ch-field", style: { marginTop: "10px" } }, [
              el("label", { text: `请输入「${nb.name}」以解锁删除` }),
              el("input", {
                className: "ch-input",
                type: "text",
                placeholder: nb.name,
                value: typedName,
                onInput: (e) => {
                  typedName = e.target.value;
                  updateBtnState();
                },
              }),
            ])
          );
        }
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        confirmBtn = el("button", {
          className: "ch-btn is-danger",
          type: "button",
          disabled: !isEmpty,
          text: isEmpty ? "确认删除本子" : "输入本子名后删除",
          onClick: async (e) => {
            if (deleting) return;
            if (!isEmpty && typedName.trim() !== String(nb.name || "").trim()) return;
            const btn = e.currentTarget;
            deleting = true;
            btn.disabled = true;
            btn.textContent = "删除中...";
            try {
              const ok = await bridge.removeNotebook(nb.id);
              if (ok) {
                store.mutate((s) => {
                  if (s.settings.notebookShelf?.customMeta?.[nb.id]) {
                    delete s.settings.notebookShelf.customMeta[nb.id];
                  }
                  if (s.settings.defaultNewDocNotebookId === nb.id) s.settings.defaultNewDocNotebookId = "";
                  if (s.settings.dailyNoteNotebookId === nb.id) s.settings.dailyNoteNotebookId = "";
                  if (s.settings.literatureNotebookId === nb.id) s.settings.literatureNotebookId = "";
                }, "settings");
                this.close();
                if (onDeleted) await onDeleted();
                bridge.notify(`已删除笔记本「${nb.name}」✓`);
              } else {
                btn.textContent = isEmpty ? "确认删除本子" : "输入本子名后删除";
              }
            } finally {
              deleting = false;
              updateBtnState();
            }
          },
        });
        foot.appendChild(confirmBtn);
      },
    });
  }

  /* 8.7 Create New Sub-Notebook / Folder OR Top-Level SiYuan Notebook
     - Opened from INSIDE a notebook (opts.parentNotebook): defaults to creating a NESTED sub-book/folder inside it!
     - Opened from top-level (sidebar / overview / header): defaults to creating a TOP-LEVEL SiYuan notebook! */
  openNewNotebookModal(opts = {}) {
    const { store, bridge, actions } = this.ctx;
    const allNbs = this.ctx.notebooks || [];
    const hasParentCtx = Boolean(opts?.parentNotebook?.id);
    const draft = {
      scope: hasParentCtx ? "subfolder" : "notebook", // "subfolder" | "notebook"
      parentNbId: opts?.parentNotebook?.id || allNbs[0]?.id || "",
      parentHpath: String(opts?.parentHpath || "").replace(/\/+$/, ""),
      name: "",
      subtitle: "",
      palette: NOTEBOOK_PALETTES[0].key,
      pinned: false,
      firstDocTitle: "",
    };
    let nameInput;
    let busy = false;

    const getParentNb = () => allNbs.find((n) => n.id === draft.parentNbId) || opts?.parentNotebook || null;

    const create = async () => {
      if (busy) return;
      const cleanName = draft.name.trim();
      if (!cleanName) {
        bridge.notify(draft.scope === "subfolder" ? "请输入子本 / 子目录名称" : "请输入新笔记本名称", true);
        nameInput?.focus();
        return;
      }
      busy = true;
      try {
        if (draft.scope === "subfolder") {
          const parentNb = getParentNb();
          if (!parentNb?.id) {
            bridge.notify("请先选择所属的上级本子", true);
            return;
          }
          const created = await bridge.createFolderDoc(parentNb.id, cleanName, {
            subDir: draft.parentHpath,
            subtitle: draft.subtitle.trim(),
            firstDocTitle: draft.firstDocTitle.trim(),
          });
          if (!created?.folderDoc) return;
          this.close();
          await actions.refreshSiYuanData();
          actions.schedulePostMutationSync?.(950);
          actions.openNotebookWorkspace(parentNb, { hpath: created.folderDoc.hpath });
          bridge.notify(`已在「${parentNb.name}」下新建子本「${cleanName}」✓`);
          return;
        }

        const existing = await bridge.lsNotebooks();
        if (existing.some((n) => String(n.name || "").trim().toLowerCase() === cleanName.toLowerCase())) {
          bridge.notify(`已存在同名顶层本子「${cleanName}」，请换一个名称`, true);
          nameInput?.focus();
          return;
        }
        const created = await bridge.createNotebook(cleanName, { reuseExisting: false });
        if (!created?.id) return;
        store.updateNotebookMeta(created.id, {
          palette: draft.palette,
          subtitle: draft.subtitle.trim(),
          pinned: Boolean(draft.pinned),
          hidden: false,
        });
        if (draft.firstDocTitle.trim()) {
          await bridge.createDoc(created.id, draft.firstDocTitle.trim(), "", { openAfter: false });
        }
        this.close();
        await actions.refreshSiYuanData();
        actions.schedulePostMutationSync?.(950);
        if (store.state.activeWorkspaceTab === "notebooks") {
          actions.openNotebookWorkspace(created, { hpath: "" });
        }
        bridge.notify(`已新建顶层思源笔记本「${created.name}」✓`);
      } finally {
        busy = false;
      }
    };

    const paint = (body) => {
      body.innerHTML = "";
      const isSub = draft.scope === "subfolder";
      const parentNb = getParentNb();

      // Clear 2-mode hierarchy toggle so user NEVER accidentally creates a sibling when wanting a child!
      if (allNbs.length > 0) {
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "层级位置" }),
            el("div", { className: "ch-nb-scope-seg" }, [
              el("button", {
                className: `ch-nb-scope-btn ${isSub ? "is-active" : ""}`,
                type: "button",
                onClick: () => {
                  draft.scope = "subfolder";
                  paint(body);
                },
              }, [
                el("strong", { text: "建为子本 / 文件夹" }),
                el("small", { text: parentNb ? `嵌套在「${parentNb.name}」下级` : "嵌套在已有本子下级" }),
              ]),
              el("button", {
                className: `ch-nb-scope-btn ${!isSub ? "is-active" : ""}`,
                type: "button",
                onClick: () => {
                  draft.scope = "notebook";
                  paint(body);
                },
              }, [
                el("strong", { text: "建为顶层独立笔记本" }),
                el("small", { text: "与现有本子同级，显示在侧边栏顶层" }),
              ]),
            ]),
          ])
        );
      }

      if (isSub && allNbs.length > 0) {
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "所属上级本子" }),
            el("select", {
              className: "ch-input",
              onChange: (e) => {
                draft.parentNbId = e.target.value;
                if (draft.parentNbId !== opts?.parentNotebook?.id) draft.parentHpath = "";
                paint(body);
              },
            }, allNbs.map((nb) => el("option", { value: nb.id, text: nb.name, selected: nb.id === draft.parentNbId }))),
          ])
        );
      }

      const previewPathEl = el("div", { className: "ch-nb-path-preview" });
      const updatePreview = () => {
        const nm = draft.name.trim() || "新名称";
        if (draft.scope === "subfolder") {
          const pName = getParentNb()?.name || "当前本子";
          const sub = draft.parentHpath ? ` / ${draft.parentHpath.replace(/^\/+/, "").split("/").join(" / ")}` : "";
          previewPathEl.textContent = `创建位置：${pName}${sub} / ${nm}（下级嵌套目录）`;
        } else {
          previewPathEl.textContent = `创建位置：侧边栏顶层 / ${nm}（独立笔记本）`;
        }
      };

      nameInput = el("input", {
        className: "ch-input is-lg",
        type: "text",
        placeholder: isSub ? "例如：咨政报告、读书摘录、实证笔记..." : "例如：研究方法、课题申报、教学资料...",
        value: draft.name,
        onInput: (e) => {
          draft.name = e.target.value;
          updatePreview();
        },
        onKeydown: (e) => { if (e.key === "Enter" && !e.isComposing) create(); },
      });
      body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: isSub ? "子本 / 子目录名称" : "顶层笔记本名称" }), nameInput]));
      updatePreview();
      body.appendChild(previewPathEl);

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: isSub ? "一句话说明（可选，自动写入目录首页）" : "一句话用途备注（可选，显示在标题下方）" }),
          el("input", {
            className: "ch-input",
            type: "text",
            placeholder: isSub ? "例如：汇总 2026 年咨政建议与专题调研..." : "例如：放本学期备课资料与实操案例...",
            value: draft.subtitle,
            onInput: (e) => { draft.subtitle = e.target.value; },
            onKeydown: (e) => { if (e.key === "Enter" && !e.isComposing) create(); },
          }),
        ])
      );

      if (!isSub) {
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "选择书脊与封面配色" }),
            el("div", { className: "ch-nb-palette-grid" }, NOTEBOOK_PALETTES.map((p) =>
              el("button", {
                className: `ch-nb-pal-chip ${draft.palette === p.key ? "is-active" : ""}`,
                type: "button",
                onClick: () => { draft.palette = p.key; paint(body); },
              }, [
                el("span", { className: "ch-nb-pal-swatch", style: { background: p.spine } }),
                el("span", { text: p.label }),
              ])
            )),
          ])
        );
      }

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: isSub ? "同时在子本内新建首篇笔记（可选）" : "同时新建首篇笔记（可选，留空则建空白本子）" }),
          el("input", {
            className: "ch-input",
            type: "text",
            placeholder: "例如：目录与索引（可留空）",
            value: draft.firstDocTitle,
            onInput: (e) => { draft.firstDocTitle = e.target.value; },
            onKeydown: (e) => { if (e.key === "Enter" && !e.isComposing) create(); },
          }),
        ])
      );

      if (!isSub) {
        body.appendChild(
          el("label", { className: "ch-switch-row" }, [
            el("span", { text: "创建后置顶排到书架最前" }),
            el("input", { type: "checkbox", checked: draft.pinned, onChange: (e) => { draft.pinned = e.target.checked; } }),
          ])
        );
      }
    };

    this.open({
      title: hasParentCtx ? `在「${opts.parentNotebook.name}」下新建子本` : "新建思源本子 / 目录",
      width: 500,
      bodyBuilder: paint,
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(
          el("button", {
            className: "ch-btn is-primary",
            type: "button",
            text: "立即创建",
            onClick: create,
          })
        );
      },
    });
    setTimeout(() => nameInput?.focus(), 40);
  }

  /* 9. New SiYuan Document Modal (supports creating directly inside a chosen folder path!) */
  openNewDocModal(initialTitle = "", presetNotebookId = "", presetSubDir = "") {
    const { store, bridge, notebooks } = this.ctx;
    let title = initialTitle || "";
    let nbId = presetNotebookId || store.state.settings.defaultNewDocNotebookId || notebooks?.[0]?.id || "";
    let subDir = String(presetSubDir || "").replace(/^\/+|\/+$/g, "");
    let titleInput;

    const create = async () => {
      const id = await bridge.createDoc(nbId, title, "", { openAfter: true, subDir });
      if (id) {
        this.close();
        await this.ctx.actions.refreshSiYuanData();
        this.ctx.actions.schedulePostMutationSync?.(950);
      }
    };

    this.open({
      title: subDir ? `新建笔记 · /${subDir}` : "新建思源笔记",
      width: 480,
      bodyBuilder: (body) => {
        titleInput = el("input", {
          className: "ch-input is-lg",
          type: "text",
          placeholder: "输入笔记标题...",
          value: title,
          onInput: (e) => { title = e.target.value; },
          onKeydown: (e) => { if (e.key === "Enter") create(); },
        });
        body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "笔记标题" }), titleInput]));
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "保存至笔记本" }),
            el("select", {
              className: "ch-input",
              onChange: (e) => { nbId = e.target.value; },
            }, (notebooks || []).map((nb) =>
              el("option", { value: nb.id, text: nb.name, selected: nb.id === nbId })
            )),
          ])
        );
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "所在子文件夹 / 父文档路径（留空则建在根目录）" }),
            el("input", {
              className: "ch-input",
              type: "text",
              placeholder: "例如：课件讲义/第01章（可选）",
              value: subDir,
              onInput: (e) => { subDir = e.target.value.replace(/^\/+|\/+$/g, ""); },
            }),
          ])
        );
        requestAnimationFrame(() => titleInput?.focus());
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", { className: "ch-btn is-primary", type: "button", text: "创建并打开", onClick: create }));
      },
    });
  }

  /* 10. Settings Modal (Presets, Appearance, Modules, Categories, Data) */
  openSettingsModal(initialTab = "appearance") {
    const { store, bridge, notebooks } = this.ctx;
    let activeTab = initialTab;

    const paint = (body) => {
      const s = store.state.settings;
      body.innerHTML = "";

      const tabs = el("div", { className: "ch-settings-tabs" }, [
        ["appearance", "外观与字体"],
        ["ai", "✨ AI 助手"],
        ["modules", "模块与集成"],
        ["categories", "分类管理"],
        ["data", "备份与示例"],
      ].map(([k, lbl]) =>
        el("button", {
          className: `ch-adv-chip ${activeTab === k ? "is-active" : ""}`,
          type: "button",
          text: lbl,
          onClick: () => { activeTab = k; paint(body); },
        })
      ));
      body.appendChild(tabs);

      const pane = el("div", { className: "ch-settings-pane" });

      if (activeTab === "appearance") {
        // 1. Visual Dual Color Palette Selector (纸墨青黛 vs YING 暖米靛蓝)
        const activePal = s.colorTheme || "kami-ink";
        pane.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "主题配色方案（高对比护眼，可一键切换）" }),
            el("div", { className: "ch-palette-card-grid" }, Object.values(THEME_PALETTES).map((pal) =>
              el("button", {
                className: `ch-palette-card ${activePal === pal.key ? "is-active" : ""}`,
                type: "button",
                onClick: () => {
                  store.applyColorTheme(pal.key);
                  paint(body);
                },
              }, [
                el("div", { className: "ch-palette-preview", style: { background: pal.previewBg } }, [
                  el("span", { className: "ch-palette-mini-card", style: { background: pal.previewCard, borderColor: pal.previewAccent } }, [
                    el("i", { style: { background: pal.previewAccent } }),
                    el("i", { style: { background: pal.previewHighlight } }),
                  ]),
                ]),
                el("div", { className: "ch-palette-meta" }, [
                  el("strong", { text: pal.label }),
                  el("span", { text: pal.desc }),
                ]),
              ])
            )),
          ])
        );

        // 2. Font Comfort Profile Selector
        const curFont = s.fontProfile || "ying-crisp";
        pane.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "字体舒适度方案" }),
            el("div", { className: "ch-font-option-grid" }, FONT_PROFILES.map((fp) =>
              el("button", {
                className: `ch-font-option ${curFont === fp.key ? "is-active" : ""}`,
                type: "button",
                onClick: () => {
                  store.mutate((st) => { st.settings.fontProfile = fp.key; }, "theme");
                  paint(body);
                },
              }, [
                el("strong", { text: fp.label }),
                el("span", { text: fp.desc }),
              ])
            )),
          ])
        );

        // 2.5. SiYuan Typora Markdown Theme (12 Layouts × 13 Palettes × 8 Fonts — code blocks automatically follow Typora theme!)
        const MD_LS_KEY = "ying-kami-md-prefs";
        const readMdPrefs = () => {
          const def = { layout: "lapis", palette: "claude-desktop", font: "claude-serif" };
          try {
            const raw = localStorage.getItem(MD_LS_KEY);
            return raw ? { ...def, ...JSON.parse(raw) } : def;
          } catch {
            return def;
          }
        };
        const applyMdPrefs = (patch) => {
          const next = { ...readMdPrefs(), ...patch };
          delete next.codeStyle;
          try { localStorage.setItem(MD_LS_KEY, JSON.stringify(next)); } catch {}
          document.documentElement.setAttribute("data-kami-layout", next.layout || "lapis");
          document.documentElement.setAttribute("data-kami-palette", next.palette);
          document.documentElement.setAttribute("data-kami-font", next.font);
          document.documentElement.removeAttribute("data-kami-code");
          window.dispatchEvent(new CustomEvent("ying-kami-md-prefs-change", { detail: next }));
          bridge.notify("已切换思源 Typora Markdown 主题 ✓");
          paint(body);
        };
        const mdPrefs = readMdPrefs();
        const MD_LAYOUTS = [
          { key: "lapis", label: "Typora Lapis 青金石" },
          { key: "phycat", label: "Typora Phycat 猫薄荷" },
          { key: "orangeheart", label: "Typora OrangeHeart 暖橘志" },
          { key: "vue", label: "Typora Vue 清翠文档" },
          { key: "pie", label: "Typora Pie 派·书刊" },
          { key: "github", label: "Typora GitHub 官方" },
          { key: "bear", label: "Typora Bear 熊掌笔记" },
          { key: "drake", label: "Typora Drake 极客黑框" },
          { key: "academic", label: "Typora Academic / LaTeX" },
          { key: "newsprint", label: "Typora Newsprint 报刊" },
          { key: "vlook", label: "Typora VLOOK 出版级" },
          { key: "claude", label: "Claude 极简无装饰" },
        ];
        const MD_PALETTES = [
          { key: "typora-lapis", label: "Typora 青金石蓝", paper: "#ffffff", dot: "#4870ac" },
          { key: "claude-desktop", label: "Claude Desktop", paper: "#ffffff", dot: "#c96442" },
          { key: "claude-oat", label: "Claude 燕麦纸", paper: "#faf9f5", dot: "#c96442" },
          { key: "flexoki-pine", label: "松青素白", paper: "#ffffff", dot: "#2f5d50" },
          { key: "indigo-404", label: "404 书斋青黛", paper: "#ffffff", dot: "#065279" },
          { key: "apple-notes", label: "Apple 琥珀", paper: "#ffffff", dot: "#c98a1a" },
          { key: "notion-classic", label: "Notion 石墨", paper: "#ffffff", dot: "#37352f" },
          { key: "linear-violet", label: "Linear 暮紫", paper: "#ffffff", dot: "#5e6ad2" },
          { key: "feishu-blue", label: "飞书云文档", paper: "#ffffff", dot: "#3370ff" },
          { key: "kyoto-moss", label: "京都雾绿", paper: "#ffffff", dot: "#38664e" },
          { key: "rose-editorial", label: "玫瑰书笺", paper: "#ffffff", dot: "#a34e63" },
          { key: "warm-press", label: "精装栗褐", paper: "#ffffff", dot: "#8c5832" },
          { key: "swiss-slate", label: "瑞士顶刊", paper: "#ffffff", dot: "#2b4c7e" },
        ];
        const MD_FONTS = [
          { key: "claude-serif", label: "Claude 典雅书刊衬线" },
          { key: "claude-sans", label: "Claude 清雅无衬线" },
          { key: "dongguan-pingfang", label: "东观标题 + 苹方正文" },
          { key: "noto-serif", label: "思源宋体全书刊" },
          { key: "dongguan-zhongsong", label: "东观标宋 + 华文中宋" },
          { key: "wenkai-screen", label: "东观体 + 霞鹜文楷屏幕版" },
          { key: "kuiben-noto", label: "演示魁本楷 + 思源黑体" },
          { key: "feishu-sans", label: "飞书现代无衬线" },
        ];

        pane.appendChild(
          el("div", { className: "ch-md-studio-box" }, [
            el("div", { className: "ch-md-studio-head" }, [
              el("strong", { text: "Typora Markdown 主题与配色（12 套 Typora 主题 · 代码框自动跟随）" }),
              el("span", { className: "ch-md-studio-kbd", text: "任意文档按 ⌥⌘M 也可呼出" }),
            ]),
            el("div", { className: "ch-md-studio-sub", text: "Typora 经典 Markdown 主题（标题 / 引用 / 表格 / 代码框一体联动）" }),
            el("div", { className: "ch-md-pill-row" }, MD_LAYOUTS.map((ml) =>
              el("button", {
                className: `ch-md-pill ${mdPrefs.layout === ml.key ? "is-active" : ""}`,
                type: "button",
                text: ml.label,
                onClick: () => applyMdPrefs({ layout: ml.key }),
              })
            )),
            el("div", { className: "ch-md-studio-sub", text: "正文与工作台配色（13 套）" }),
            el("div", { className: "ch-md-pill-row" }, MD_PALETTES.map((mp) =>
              el("button", {
                className: `ch-md-pill ${mdPrefs.palette === mp.key ? "is-active" : ""}`,
                type: "button",
                onClick: () => applyMdPrefs({ palette: mp.key }),
              }, [
                el("span", { className: "ch-md-dot", style: { background: `linear-gradient(135deg, ${mp.paper} 48%, ${mp.dot} 48%)` } }),
                el("span", { text: mp.label }),
              ])
            )),
            el("div", { className: "ch-md-studio-sub", text: "阅读字体（全部已装入本机字库）" }),
            el("div", { className: "ch-md-pill-row" }, MD_FONTS.map((mf) =>
              el("button", {
                className: `ch-md-pill ${mdPrefs.font === mf.key ? "is-active" : ""}`,
                type: "button",
                text: mf.label,
                onClick: () => applyMdPrefs({ font: mf.key }),
              })
            )),
          ])
        );

        // 3. Title + Light/Dark Mode
        pane.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "工作台标题" }),
              el("input", {
                className: "ch-input",
                type: "text",
                value: s.title,
                onInput: (e) => store.mutate((st) => { st.settings.title = e.target.value; }, "header"),
              }),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "浅色 / 深色模式" }),
              el("select", {
                className: "ch-input",
                onChange: (e) => store.mutate((st) => { st.settings.colorMode = e.target.value; }, "theme"),
              }, [
                ["auto", "自动跟随思源主题"],
                ["light", "始终浅色"],
                ["dark", "始终深色"],
              ].map(([v, l]) => el("option", { value: v, text: l, selected: s.colorMode === v }))),
            ]),
          ])
        );

        // Accent color swatches
        pane.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "主题强调色" }),
            el("div", { className: "ch-swatch-row" }, [
              ...ACCENT_SWATCHES.map((sw) =>
                el("button", {
                  className: `ch-swatch-btn ${s.accentColor.toLowerCase() === sw.color.toLowerCase() ? "is-active" : ""}`,
                  type: "button",
                  title: sw.name,
                  style: { background: sw.color },
                  onClick: () => {
                    store.mutate((st) => { st.settings.accentColor = sw.color; }, "theme");
                    paint(body);
                  },
                })
              ),
              el("input", {
                className: "ch-color-input",
                type: "color",
                value: s.accentColor,
                title: "自定义颜色",
                onInput: (e) => store.mutate((st) => { st.settings.accentColor = e.target.value; }, "theme"),
              }),
            ]),
          ])
        );

        // Wallpaper settings
        const fileInput = el("input", {
          type: "file",
          accept: "image/*",
          style: { display: "none" },
          onChange: async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const url = await bridge.uploadWallpaperFile(file);
              store.mutate((st) => {
                st.settings.wallpaperMode = "custom";
                st.settings.wallpaperUrl = url;
              }, "theme");
              bridge.notify("已更新自定义背景壁纸");
              paint(body);
            } catch (err) {
              bridge.notify(`壁纸上传失败：${err.message}`, true);
            }
          },
        });

        pane.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "背景壁纸" }),
            el("div", { className: "ch-wallpaper-bar" }, [
              ...[["kami-paper", "Kami 纯净纸面"], ["custom", "自定义壁纸图片"]].map(([m, l]) =>
                el("button", {
                  className: `ch-adv-chip ${s.wallpaperMode === m ? "is-active" : ""}`,
                  type: "button",
                  text: l,
                  onClick: () => {
                    store.mutate((st) => { st.settings.wallpaperMode = m; }, "theme");
                    paint(body);
                  },
                })
              ),
              el("button", {
                className: "ch-btn is-sm",
                type: "button",
                text: "上传本地图片...",
                onClick: () => fileInput.click(),
              }),
              fileInput,
            ]),
            s.wallpaperMode === "custom"
              ? el("input", {
                  className: "ch-input",
                  type: "text",
                  placeholder: "粘贴图片 URL 或相对路径（如 assets/carrot-home/...）",
                  value: s.wallpaperUrl || "",
                  onChange: (e) => store.mutate((st) => { st.settings.wallpaperUrl = e.target.value.trim(); }, "theme"),
                })
              : null,
          ])
        );

        // Sliders & Title Protect
        pane.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: `卡片不透明度 (${Math.round((s.cardOpacity ?? 0.86) * 100)}%)` }),
              el("input", {
                type: "range",
                min: "0.55",
                max: "1",
                step: "0.02",
                value: String(s.cardOpacity ?? 0.86),
                onInput: (e) => store.mutate((st) => { st.settings.cardOpacity = Number(e.target.value); }, "theme"),
              }),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: `毛玻璃模糊 (${s.cardBlur ?? 14}px)` }),
              el("input", {
                type: "range",
                min: "0",
                max: "24",
                step: "2",
                value: String(s.cardBlur ?? 14),
                onInput: (e) => store.mutate((st) => { st.settings.cardBlur = Number(e.target.value); }, "theme"),
              }),
            ]),
          ])
        );

        pane.appendChild(
          el("label", { className: "ch-switch-row" }, [
            el("span", { text: "标题可读性底板保护（复杂壁纸下让大标题更清晰）" }),
            el("input", {
              type: "checkbox",
              checked: Boolean(s.titleProtect),
              onChange: (e) => store.mutate((st) => { st.settings.titleProtect = e.target.checked; }, "header"),
            }),
          ])
        );
      } else if (activeTab === "ai") {
        const aiCfg = s.ai || (s.ai = { enabled: true, provider: "deepseek", apiUrl: "", apiKey: "", model: "" });
        let testStatus = "";
        let testing = false;

        // Per-modal state for live-fetched remote models ONLY (ZERO fake hardcoded fallback lists!)
        if (!this._aiModelState) {
          this._aiModelState = {
            models: [],
            source: "idle", // "idle" | "remote" | "error" | "empty"
            endpoint: "",
            status: "",
            filter: "",
            loading: false,
            lastFetchKey: "",
            reqSeq: 0,
            paintFn: null,
          };
        }
        const mState = this._aiModelState;
        const getLiveAiCfg = () => store.state.settings.ai || aiCfg;
        const getFetchKey = () => {
          const c = getLiveAiCfg();
          return `${c.apiUrl || ""}|${(c.apiKey || "").slice(-8)}|${c.provider || ""}`;
        };

        const triggerModelFetch = async ({ force = false } = {}) => {
          const liveCfg = getLiveAiCfg();
          const fKey = getFetchKey();
          if (mState.loading && !force && mState.activeFetchKey === fKey) return;
          if (!force && mState.lastFetchKey === fKey && mState.source === "remote" && mState.models.length) return;
          const isOllama = liveCfg.provider === "ollama" || /(?:127\.0\.0\.1|localhost):11434/i.test(String(liveCfg.apiUrl || ""));
          if (!liveCfg.apiUrl || (!liveCfg.apiKey && !isOllama)) {
            mState.models = [];
            mState.source = "idle";
            mState.endpoint = "";
            mState.status = !liveCfg.apiUrl
              ? "请先填写 API Base URL"
              : "填好当前服务商的 API Key 后，将实时请求 /models 拉取真实可用模型（各服务商 Key 独立保存，切换不会互串）";
            mState.lastFetchKey = "";
            mState.paintFn?.();
            return;
          }
          const preHint = detectApiKeyProviderHint(liveCfg.apiKey, liveCfg.apiUrl, liveCfg.provider);
          if (preHint && !force) {
            mState.models = [];
            mState.source = "error";
            mState.endpoint = `${String(liveCfg.apiUrl || "").replace(/\/+$/, "")}/models`;
            mState.status = `${preHint.reason}，与当前接口地址不匹配，发送给当前地址会报 401。`;
            mState.lastFetchKey = "";
            if (!modelAreaHost.querySelector(".ch-ai-mismatch-banner")) {
              mState.paintFn?.();
            }
            return;
          }
          const seq = ++mState.reqSeq;
          mState.loading = true;
          mState.activeFetchKey = fKey;
          mState.status = "正在实时请求接口拉取可用模型列表...";
          mState.paintFn?.();
          try {
            const res = await this.ctx.ai.fetchAvailableModels(liveCfg);
            if (seq !== mState.reqSeq) return;
            mState.models = res.source === "remote" ? (res.models || []) : [];
            mState.source = res.source || (res.ok ? "remote" : "error");
            mState.endpoint = res.endpoint || "";
            mState.status = res.message || "";
            mState.lastFetchKey = res.source === "remote" ? fKey : "";
            // Auto-select first real model only when user hasn't typed a model yet
            if (mState.models.length && !getLiveAiCfg().model) {
              store.updateAiConfig({ model: mState.models[0] });
            }
          } finally {
            if (seq === mState.reqSeq) {
              mState.loading = false;
              mState.activeFetchKey = "";
              mState.paintFn?.();
            }
          }
        };

        pane.appendChild(
          el("p", {
            className: "ch-hint-text",
            text: "支持所有 OpenAI 兼容接口（通过思源内置代理实时请求，无跨域限制）。每个服务商的 API Key 与模型独立保存，切换服务商不会互串；不填 Key 时自动使用内置中文智能解析。",
          })
        );

        const providerVault = aiCfg.providerConfigs || {};
        pane.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "一键选择常见服务商地址（独立保存各家 Key）" }),
            el("div", { className: "ch-swatch-row" }, AI_PROVIDER_PRESETS.map((p) => {
              const hasSavedKey = Boolean(
                (aiCfg.provider === p.key ? aiCfg.apiKey : providerVault[p.key]?.apiKey)
              );
              return el("button", {
                className: `ch-adv-chip ${aiCfg.provider === p.key ? "is-active" : ""}`,
                type: "button",
                title: hasSavedKey ? `${p.label}（已保存独立 API Key）` : p.label,
                onClick: () => {
                  clearTimeout(autoFetchTimer);
                  mState.reqSeq = (mState.reqSeq || 0) + 1;
                  mState.loading = false;
                  mState.activeFetchKey = "";
                  store.switchAiProvider(p.key, p.apiUrl);
                  mState.lastFetchKey = "";
                  mState.models = [];
                  mState.source = "idle";
                  mState.endpoint = "";
                  mState.filter = "";
                  mState.status = "";
                  testStatus = "";
                  paint(body);
                },
              }, [
                hasSavedKey ? el("span", { className: "ch-chip-dot" }) : null,
                p.label,
              ]);
            })),
          ])
        );

        let autoFetchTimer = null;
        const scheduleAutoFetch = () => {
          clearTimeout(autoFetchTimer);
          autoFetchTimer = setTimeout(() => triggerModelFetch({ force: false }), 650);
        };

        pane.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "API Base URL（OpenAI 兼容地址）" }),
            el("input", {
              className: "ch-input",
              type: "text",
              placeholder: "例如：https://api.deepseek.com/v1 或 https://api.minimaxi.com/v1",
              value: aiCfg.apiUrl || "",
              onInput: (e) => {
                store.updateAiConfig({ apiUrl: e.target.value.trim() });
                mState.lastFetchKey = "";
                scheduleAutoFetch();
              },
              onBlur: (e) => {
                if (!e.currentTarget?.isConnected) return;
                triggerModelFetch({ force: false });
              },
            }),
          ])
        );

        const curPreset = AI_PROVIDER_PRESETS.find((p) => p.key === aiCfg.provider);
        const modelAreaHost = el("div", { className: "ch-ai-model-picker" });
        const fetchBtnEl = el("button", {
          className: "ch-mini-text-btn is-accent",
          type: "button",
          text: "↻ 拉取模型",
          title: "向当前接口实时请求 GET /models 获取真实可用模型",
          onClick: () => triggerModelFetch({ force: true }),
        });
        const modelInputEl = el("input", {
          className: "ch-input",
          type: "text",
          placeholder: curPreset?.modelPlaceholder
            ? `拉取后点选，或手动输入如 ${curPreset.modelPlaceholder}`
            : "拉取后点选，或直接输入模型名...",
          value: aiCfg.model || "",
          onInput: (e) => store.updateAiConfig({ model: e.target.value.trim() }),
        });

        const paintModelArea = () => {
          modelAreaHost.innerHTML = "";
          fetchBtnEl.disabled = mState.loading;
          fetchBtnEl.textContent = mState.loading ? "拉取中..." : "↻ 拉取模型";

          const curLive = getLiveAiCfg();
          const curVal = curLive?.model || "";
          if (modelInputEl.value !== curVal) modelInputEl.value = curVal;

          const mismatchHint = detectApiKeyProviderHint(curLive?.apiKey, curLive?.apiUrl, curLive?.provider);
          if (mismatchHint) {
            modelAreaHost.className = "ch-ai-model-picker is-error";
            modelAreaHost.appendChild(
              el("div", { className: "ch-ai-mismatch-banner" }, [
                el("div", {
                  className: "ch-ai-model-hint is-err",
                  text: `⚠ ${mismatchHint.reason}，但当前请求地址是 ${curLive.apiUrl || "（未填）"}，直接请求会返回 HTTP 401。`,
                }),
                el("div", { className: "ch-ai-mismatch-actions" }, [
                  el("button", {
                    className: "ch-btn is-primary is-sm",
                    type: "button",
                    text: `一键切换到 ${mismatchHint.label} 并拉取模型`,
                    onMouseDown: (e) => e.preventDefault(),
                    onClick: () => {
                      clearTimeout(autoFetchTimer);
                      mState.reqSeq = (mState.reqSeq || 0) + 1;
                      mState.loading = false;
                      mState.activeFetchKey = "";
                      store.applyDetectedAiProvider(mismatchHint.provider, mismatchHint.apiUrl);
                      mState.lastFetchKey = "";
                      mState.models = [];
                      mState.source = "idle";
                      mState.status = "";
                      testStatus = "";
                      paint(body);
                    },
                  }),
                  el("button", {
                    className: "ch-btn is-sm",
                    type: "button",
                    text: "清空此 Key（我要改用当前服务商）",
                    onMouseDown: (e) => e.preventDefault(),
                    onClick: () => {
                      clearTimeout(autoFetchTimer);
                      store.updateAiConfig({ apiKey: "", model: "" });
                      mState.lastFetchKey = "";
                      mState.models = [];
                      mState.source = "idle";
                      mState.status = "已清空不匹配的 Key，请粘贴当前服务商的 API Key";
                      paint(body);
                    },
                  }),
                ]),
              ])
            );
            return;
          }

          // Only show picker when models are ACTUALLY fetched from remote API (zero fake hardcoded lists!)
          if (mState.source === "remote" && mState.models.length) {
            modelAreaHost.className = "ch-ai-model-picker is-live";
            const q = (mState.filter || "").trim().toLowerCase();
            const filtered = q ? mState.models.filter((m) => m.toLowerCase().includes(q)) : mState.models;

            modelAreaHost.appendChild(
              el("div", { className: "ch-ai-model-live-head" }, [
                el("span", { className: "ch-ai-live-badge", text: `✓ 实时拉取 · ${mState.models.length} 个模型` }),
                mState.endpoint ? el("span", { className: "ch-ai-endpoint-tag", text: `GET ${mState.endpoint}` }) : null,
              ])
            );

            if (mState.models.length > 10) {
              modelAreaHost.appendChild(
                el("input", {
                  className: "ch-input ch-ai-model-search",
                  type: "text",
                  placeholder: `筛选模型（共 ${mState.models.length} 个，输入关键词过滤）...`,
                  value: mState.filter || "",
                  onInput: (e) => {
                    mState.filter = e.target.value;
                    paintModelArea();
                    requestAnimationFrame(() => {
                      const inp = modelAreaHost.querySelector(".ch-ai-model-search");
                      if (inp) {
                        inp.focus();
                        inp.setSelectionRange(inp.value.length, inp.value.length);
                      }
                    });
                  },
                })
              );
            }

            if (filtered.length) {
              const hasCur = filtered.includes(curVal);
              modelAreaHost.appendChild(
                el("select", {
                  className: "ch-input ch-ai-model-select",
                  onChange: (e) => {
                    if (!e.target.value) return;
                    store.updateAiConfig({ model: e.target.value });
                    modelInputEl.value = e.target.value;
                    paintModelArea();
                  },
                }, [
                  !curVal ? el("option", { value: "", text: `请选择模型（共 ${filtered.length} 个）...`, selected: true }) : null,
                  !hasCur && curVal ? el("option", { value: curVal, text: `当前自定义：${curVal}`, selected: true }) : null,
                  ...filtered.map((m) => el("option", { value: m, text: m, selected: m === curVal })),
                ])
              );
              modelAreaHost.appendChild(
                el("div", { className: "ch-ai-model-chips" }, filtered.slice(0, 12).map((m) =>
                  el("button", {
                    className: `ch-mini-text-btn ${m === curVal ? "is-accent" : ""}`,
                    type: "button",
                    text: m,
                    onClick: () => {
                      store.updateAiConfig({ model: m });
                      modelInputEl.value = m;
                      paintModelArea();
                    },
                  })
                ))
              );
            } else {
              modelAreaHost.appendChild(el("div", { className: "ch-ai-model-hint", text: `未找到包含「${mState.filter}」的模型` }));
            }
            return;
          }

          modelAreaHost.className = `ch-ai-model-picker ${mState.source === "error" ? "is-error" : "is-idle"}`;
          modelAreaHost.appendChild(
            el("div", {
              className: `ch-ai-model-hint ${mState.source === "error" ? "is-err" : ""}`,
              text: mState.status || "填好 API Key 后点击「↻ 拉取模型」，将直接从接口拉取您账号下真实可用的模型列表。",
            })
          );
          if (mState.endpoint && (mState.source === "error" || mState.source === "empty")) {
            modelAreaHost.appendChild(el("div", { className: "ch-ai-endpoint-tag", text: `请求地址：GET ${mState.endpoint}` }));
          }
        };

        pane.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "API Key（粘贴后自动拉取模型）" }),
              el("input", {
                className: "ch-input",
                type: "password",
                placeholder: curPreset ? `粘贴 ${curPreset.label} 的 API Key (sk-...)` : "sk-...",
                value: aiCfg.apiKey || "",
                onInput: (e) => {
                  const val = e.target.value.trim();
                  store.updateAiConfig({ apiKey: val });
                  mState.lastFetchKey = "";
                  if (val.length >= 8) {
                    paintModelArea();
                    scheduleAutoFetch();
                  } else {
                    mState.models = [];
                    mState.source = "idle";
                    mState.status = "填好 API Key 后将实时请求接口 /models 拉取真实可用模型";
                    paintModelArea();
                  }
                },
                onBlur: (e) => {
                  if (!e.currentTarget?.isConnected) return;
                  if (getLiveAiCfg().apiKey) triggerModelFetch({ force: false });
                },
              }),
            ]),
            el("div", { className: "ch-field" }, [
              el("div", { className: "ch-ai-model-label-row" }, [
                el("label", { text: "模型名称 (Model)" }),
                fetchBtnEl,
              ]),
              modelInputEl,
            ]),
          ])
        );
        pane.appendChild(modelAreaHost);
        mState.paintFn = paintModelArea;
        paintModelArea();
        // Auto-fetch on opening AI tab ONLY when real credentials or Ollama are present
        const liveNow = getLiveAiCfg();
        const isOllamaNow = liveNow.provider === "ollama" || /(?:127\.0\.0\.1|localhost):11434/i.test(String(liveNow.apiUrl || ""));
        if (liveNow.apiUrl && (liveNow.apiKey || isOllamaNow) && mState.lastFetchKey !== getFetchKey()) {
          triggerModelFetch({ force: false });
        }

        const statusEl = el("span", { className: "ch-ai-test-status", text: testStatus });
        pane.appendChild(
          el("div", { className: "ch-data-actions" }, [
            el("button", {
              className: "ch-btn is-primary",
              type: "button",
              text: "✨ 测试 AI 连接",
              onClick: async (e) => {
                if (testing) return;
                const btn = e.currentTarget;
                testing = true;
                btn.disabled = true;
                btn.textContent = "测试中...";
                statusEl.textContent = "正在请求对话接口验证连接...";
                statusEl.className = "ch-ai-test-status";
                try {
                  const res = await this.ctx.ai.testConnection();
                  testStatus = res.message;
                  statusEl.textContent = res.message;
                  statusEl.className = `ch-ai-test-status ${res.ok ? "is-ok" : "is-err"}`;
                } catch (err) {
                  testStatus = `连接测试异常：${err?.message || err}`;
                  statusEl.textContent = testStatus;
                  statusEl.className = "ch-ai-test-status is-err";
                } finally {
                  testing = false;
                  btn.disabled = false;
                  btn.textContent = "✨ 测试 AI 连接";
                }
              },
            }),
            statusEl,
          ])
        );
      } else if (activeTab === "modules") {
        pane.appendChild(
          el("label", { className: "ch-switch-row" }, [
            el("span", { text: "启动思源笔记时自动打开主页工作台 Tab" }),
            el("input", {
              type: "checkbox",
              checked: Boolean(s.autoOpenOnStartup),
              onChange: (e) => store.mutate((st) => { st.settings.autoOpenOnStartup = e.target.checked; }, "settings"),
            }),
          ])
        );

        pane.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "新建笔记默认笔记本" }),
              el("select", {
                className: "ch-input",
                onChange: (e) => store.mutate((st) => { st.settings.defaultNewDocNotebookId = e.target.value; }, "settings"),
              }, [
                el("option", { value: "", text: "自动选择第一个打开的笔记本", selected: !s.defaultNewDocNotebookId }),
                ...(notebooks || []).map((nb) => el("option", { value: nb.id, text: nb.name, selected: s.defaultNewDocNotebookId === nb.id })),
              ]),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "日记专用笔记本（独立存放，不混入原文件夹）" }),
              el("select", {
                className: "ch-input",
                onChange: (e) => store.mutate((st) => { st.settings.dailyNoteNotebookId = e.target.value; }, "settings"),
              }, [
                el("option", { value: "", text: "自动创建并使用独立「Daily Note」本子", selected: !s.dailyNoteNotebookId }),
                ...(notebooks || []).map((nb) => el("option", { value: nb.id, text: nb.name, selected: s.dailyNoteNotebookId === nb.id })),
              ]),
            ]),
          ])
        );

        pane.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "默认专注时长（分钟）" }),
              el("input", {
                className: "ch-input",
                type: "number",
                min: "5",
                max: "120",
                value: String(s.focusDurationMin || 25),
                onChange: (e) => store.mutate((st) => { st.settings.focusDurationMin = Math.max(5, Number(e.target.value) || 25); }, "focus"),
              }),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "默认休息时长（分钟）" }),
              el("input", {
                className: "ch-input",
                type: "number",
                min: "1",
                max: "45",
                value: String(s.breakDurationMin || 5),
                onChange: (e) => store.mutate((st) => { st.settings.breakDurationMin = Math.max(1, Number(e.target.value) || 5); }, "focus"),
              }),
            ]),
          ])
        );

        const cardVisibilityToggles = [
          ["accounting", "个人记账（总览卡片 + 侧栏）"],
          ["literature", "文献阅读（总览卡片 + Zotero 精读）"],
          ["proposals", "课题写作（基金本子 + 分类提示词库）"],
          ["grants", "科研经费（总览卡片 + 佐证核验）"],
          ["receivables", "货款回收（总览卡片 + 尾款提醒）"],
          ["creator", "内容工坊（公众号 / 小红书贴图）"],
        ];
        const layoutVisibilityToggles = [
          ["notebooksShelf", "总览：我的笔记本书架区"],
          ["focusTasks", "总览：今日聚焦与倒计时节点"],
          ["utilityDock", "总览：日历 / 便签 / 书签 / 最近"],
        ];
        const toggles = [
          ["sidebarCollapsed", "默认收起左侧导航栏（图标极简模式）", () => Boolean(s.sidebarCollapsed), (v) => { s.sidebarCollapsed = v; }],
          ["showFloatingReturnBtn", "笔记顶栏显示「← 工作台」返回按钮（不遮挡正文）", () => s.showFloatingReturnBtn !== false, (v) => { s.showFloatingReturnBtn = v; }],
        ];
        pane.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "文献阅读来源笔记本" }),
              el("select", {
                className: "ch-input",
                onChange: async (e) => {
                  store.mutate((st) => { st.settings.literatureNotebookId = e.target.value; }, "settings");
                  await this.ctx.actions.refreshLiteratureDocs();
                },
              }, [
                el("option", { value: "", text: "自动匹配「参考论文阅读笔记」", selected: !s.literatureNotebookId }),
                ...(notebooks || []).map((nb) => el("option", { value: nb.id, text: nb.name, selected: s.literatureNotebookId === nb.id })),
              ]),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "个人记账月度预算（元）" }),
              el("input", {
                className: "ch-input",
                type: "number",
                min: "0",
                step: "100",
                value: String(s.monthlyBudget ?? 5000),
                onChange: (e) => store.mutate((st) => { st.settings.monthlyBudget = Math.max(0, Number(e.target.value) || 0); }, "accounting"),
              }),
            ]),
          ])
        );
        pane.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "Zotero 本地数据目录（留空自动探测 ~/Zotero）" }),
              el("input", {
                className: "ch-input",
                type: "text",
                placeholder: "~/Zotero",
                value: s.zotero?.dataDir || "",
                onChange: (e) => store.mutate((st) => {
                  st.settings.zotero = { ...(st.settings.zotero || {}), dataDir: e.target.value.trim() };
                }, "settings"),
              }),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "单篇 PDF 最多提取图表数" }),
              el("input", {
                className: "ch-input",
                type: "number",
                min: "2",
                max: "20",
                value: String(s.zotero?.maxFigs ?? 8),
                onChange: (e) => store.mutate((st) => {
                  st.settings.zotero = { ...(st.settings.zotero || {}), maxFigs: Math.min(20, Math.max(2, Number(e.target.value) || 8)) };
                }, "settings"),
              }),
            ]),
          ])
        );

        // Card & Module Visibility Permissions (Share-friendly!)
        pane.appendChild(
          el("div", { className: "ch-md-studio-box" }, [
            el("div", { className: "ch-md-studio-head" }, [
              el("strong", { text: "卡片与模块显示权限（关闭即可隐藏，分享给他人时可按需裁剪）" }),
              el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                title: "自动清空个人账单、经费、API 密钥与公众号配置，只导出纯净工作台模板供分享",
                text: "🎁 导出纯净分享模板",
                onClick: () => {
                  const shareData = store.buildShareTemplateState();
                  const blob = new Blob([JSON.stringify(shareData, null, 2)], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `我的工作台-分享模板-${todayISO()}.json`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                  bridge.notify("已导出纯净分享模板（已自动剔除个人账目与密钥）✓");
                },
              }),
            ]),
            el("div", { className: "ch-md-studio-sub", text: "核心业务卡片与侧栏模块（取消勾选即隐藏，剩余卡片自动重排填满）" }),
            el("div", { className: "ch-toggle-grid" }, cardVisibilityToggles.map(([key, label]) =>
              el("label", { className: "ch-switch-row" }, [
                el("span", { text: label }),
                el("input", {
                  type: "checkbox",
                  checked: !store.isModuleHidden(key),
                  onChange: (e) => store.setModuleHidden(key, !e.target.checked),
                }),
              ])
            )),
            el("div", { className: "ch-md-studio-sub", text: "总览页布局区块" }),
            el("div", { className: "ch-toggle-grid" }, layoutVisibilityToggles.map(([key, label]) =>
              el("label", { className: "ch-switch-row" }, [
                el("span", { text: label }),
                el("input", {
                  type: "checkbox",
                  checked: !store.isModuleHidden(key),
                  onChange: (e) => store.setModuleHidden(key, !e.target.checked),
                }),
              ])
            )),
          ])
        );

        pane.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "界面与导航交互" }),
            el("div", { className: "ch-toggle-grid" }, toggles.map(([, label, getter, setter]) =>
              el("label", { className: "ch-switch-row" }, [
                el("span", { text: label }),
                el("input", {
                  type: "checkbox",
                  checked: Boolean(getter()),
                  onChange: (e) => store.mutate(() => setter(e.target.checked), "all"),
                }),
              ])
            )),
          ])
        );
      } else if (activeTab === "categories") {
        let newCatName = "";
        const addCat = () => {
          if (!newCatName.trim()) return;
          store.mutate((st) => {
            st.categories.push({
              id: uid("cat"),
              name: newCatName.trim(),
              color: PROJECT_COLORS[st.categories.length % PROJECT_COLORS.length],
            });
          }, "tasks");
          paint(body);
        };
        pane.appendChild(
          el("div", { className: "ch-mgr-bar" }, [
            el("input", {
              className: "ch-input ch-mgr-search",
              type: "text",
              placeholder: "新分类名称（如：科研论文、课程教学、公众号）...",
              onInput: (e) => { newCatName = e.target.value; },
              onKeydown: (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); addCat(); } },
            }),
            el("button", {
              className: "ch-btn is-primary",
              type: "button",
              text: "+ 添加分类",
              onClick: addCat,
            }),
          ])
        );

        const list = el("div", { className: "ch-mgr-list" });
        store.state.categories.forEach((cat) => {
          list.appendChild(
            el("div", { className: "ch-mgr-row" }, [
              el("button", {
                className: "ch-cat-color-dot",
                type: "button",
                title: "点击切换分类颜色",
                style: { background: cat.color || PROJECT_COLORS[0] },
                onClick: () => {
                  const curIdx = PROJECT_COLORS.indexOf(cat.color);
                  const nextColor = PROJECT_COLORS[(curIdx + 1) % PROJECT_COLORS.length];
                  store.mutate((st) => {
                    const target = st.categories.find((c) => c.id === cat.id);
                    if (target) target.color = nextColor;
                  }, "tasks");
                  paint(body);
                },
              }),
              el("input", {
                className: "ch-input",
                type: "text",
                value: cat.name,
                onChange: (e) => {
                  const val = e.target.value.trim();
                  if (val) store.mutate((st) => {
                    const target = st.categories.find((c) => c.id === cat.id);
                    if (target) target.name = val;
                  }, "tasks");
                },
              }),
              el("button", {
                className: "ch-btn is-sm is-danger",
                type: "button",
                text: "删除",
                onClick: () => {
                  store.mutate((st) => {
                    st.categories = st.categories.filter((c) => c.id !== cat.id);
                  }, "tasks");
                  paint(body);
                },
              }),
            ])
          );
        });
        pane.appendChild(list);
      } else {
        // Backup & Sample Data
        pane.appendChild(
          el("div", { className: "ch-data-actions" }, [
            el("button", {
              className: "ch-btn",
              type: "button",
              text: "导出工作台配置与任务 (JSON)",
              onClick: () => {
                const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: "application/json" });
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = `carrot-home-backup-${todayISO()}.json`;
                a.click();
                URL.revokeObjectURL(a.href);
              },
            }),
            el("button", {
              className: "ch-btn is-danger",
              type: "button",
              text: "清空全部示例数据（任务/记账/货款/经费/便签）",
              onClick: () => {
                store.clearSampleData();
                bridge.notify("已清空示例数据（不会删除你的思源文献和笔记文档）");
                this.close();
              },
            }),
          ])
        );
        pane.appendChild(
          el("p", {
            className: "ch-hint-text",
            text: "所有工作台数据均保存在你的思源工作区 data/storage/petal/siyuan-plugin-carrot-home/state.json 中，不会修改你的任何原有 Markdown 文档。",
          })
        );
      }

      body.appendChild(pane);
    };

    this.open({ title: "工作台设置", width: 620, bodyBuilder: paint });
  }

  /* 11. Literature Note Creator & SiYuan Attribute Editor */
  openLiteratureModal(docOrDefaults, notebookId) {
    const { bridge, actions, notebooks } = this.ctx;
    const isEdit = Boolean(docOrDefaults?.id);
    let targetBoxId = docOrDefaults?.box || notebookId || notebooks?.[0]?.id || "";
    const draft = {
      title: docOrDefaults?.title || "",
      authors: docOrDefaults?.authors || "",
      journal: docOrDefaults?.journal || "",
      year: docOrDefaults?.year || String(new Date().getFullYear()),
      status: docOrDefaults?.status || "to_read",
      method: docOrDefaults?.method || "",
      rating: Number(docOrDefaults?.rating || 0),
      tags: Array.isArray(docOrDefaults?.tags) ? docOrDefaults.tags.join(", ") : docOrDefaults?.tags || "",
      takeaway: docOrDefaults?.takeaway || "",
    };

    let titleInput;
    const save = async (openAfter = false) => {
      if (!isEdit && !draft.title.trim()) {
        bridge.notify("请输入文献标题", true);
        titleInput?.focus();
        return;
      }
      if (isEdit) {
        const ok = await bridge.setBlockAttrs(docOrDefaults.id, {
          "custom-lit-status": draft.status,
          "custom-lit-journal": draft.journal,
          "custom-lit-year": draft.year,
          "custom-lit-authors": draft.authors,
          "custom-lit-method": draft.method,
          "custom-lit-rating": String(draft.rating || 0),
          "custom-lit-tags": draft.tags,
          "custom-lit-takeaway": draft.takeaway,
        });
        if (ok) bridge.notify("已同步写入思源文档属性");
        await actions.refreshLiteratureDocs();
        this.close();
        if (openAfter) bridge.openDoc(docOrDefaults.id);
      } else {
        const docId = await bridge.createLiteratureDoc(targetBoxId, draft);
        if (docId) {
          bridge.notify("已在思源生成文献阅读笔记");
          await actions.refreshLiteratureDocs();
          this.close();
          if (openAfter) bridge.openDoc(docId);
        }
      }
    };

    const paintForm = (body) => {
      body.innerHTML = "";
      if (docOrDefaults?._aiHint) {
        body.appendChild(el("div", { className: "ch-modal-ai-status is-banner", text: docOrDefaults._aiHint }));
      }
      body.appendChild(
        this.buildAiAutofillBox({
          placeholder: "粘贴知网引用（GB/T 7714）、BibTeX、Google Scholar 信息或英文摘要，自动填充全部文献字段...",
          buttonLabel: "AI 识别文献",
          onApply: async (txt) => {
            const res = await this.ctx.ai.parseLiterature(txt);
            const d = res.data || {};
            if (!isEdit && d.title) draft.title = d.title;
            if (d.authors) draft.authors = d.authors;
            if (d.journal) draft.journal = d.journal;
            if (d.year) draft.year = String(d.year);
            if (d.method) draft.method = d.method;
            if (d.tags) draft.tags = d.tags;
            if (d.rating) draft.rating = Number(d.rating) || draft.rating;
            if (d.takeaway) draft.takeaway = d.takeaway;
            if (d.status) draft.status = d.status;
            paintForm(body);
            return res.source === "ai" ? "✨ AI 已自动填充文献属性" : "⚡ 本地智能解析已填充（配置 AI Key 可深度提炼摘要）";
          },
        })
      );

      if (!isEdit) {
        titleInput = el("input", {
          className: "ch-input is-lg",
          type: "text",
          placeholder: "论文题目（将作为思源文档标题）...",
          value: draft.title,
          onInput: (e) => { draft.title = e.target.value; },
        });
        body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "文献标题" }), titleInput]));
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "保存至思源笔记本" }),
            el("select", { className: "ch-input", onChange: (e) => { targetBoxId = e.target.value; } },
              (notebooks || []).map((nb) => el("option", { value: nb.id, text: nb.name, selected: nb.id === targetBoxId }))
            ),
          ])
        );
      }
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "作者" }),
            el("input", { className: "ch-input", type: "text", placeholder: "如：张明, 李华 / Chen et al.", value: draft.authors, onInput: (e) => { draft.authors = e.target.value; } }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "期刊 / 会议" }),
            el("input", { className: "ch-input", type: "text", placeholder: "如：经济研究 / AER / JFE", value: draft.journal, onInput: (e) => { draft.journal = e.target.value; } }),
          ]),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "发表年份" }),
            el("input", { className: "ch-input", type: "text", placeholder: "2025", value: draft.year, onInput: (e) => { draft.year = e.target.value; } }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "阅读状态" }),
            el("select", { className: "ch-input", onChange: (e) => { draft.status = e.target.value; } },
              LIT_STATUSES.map((s) => el("option", { value: s.key, text: s.label, selected: draft.status === s.key }))
            ),
          ]),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "研究方法 / 识别策略" }),
            el("input", { className: "ch-input", type: "text", placeholder: "如：Staggered DID / 工具变量 / GARCH", value: draft.method, onInput: (e) => { draft.method = e.target.value; } }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "重要程度评分 (0–5)" }),
            el("select", { className: "ch-input", onChange: (e) => { draft.rating = Number(e.target.value); } },
              [0, 1, 2, 3, 4, 5].map((n) => el("option", { value: String(n), text: n === 0 ? "未评分" : "★".repeat(n), selected: draft.rating === n }))
            ),
          ]),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "主题标签（逗号分隔）" }),
          el("input", { className: "ch-input", type: "text", placeholder: "气候经济, 贸易网络, 实证", value: draft.tags, onInput: (e) => { draft.tags = e.target.value; } }),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "一句话核心结论" }),
          el("textarea", { className: "ch-textarea", rows: "3", placeholder: "核心发现、识别思路或可引用观点...", text: draft.takeaway, onInput: (e) => { draft.takeaway = e.target.value; } }),
        ])
      );
    };

    this.open({
      title: isEdit ? `编辑文献属性 · ${draft.title.slice(0, 22)}` : "新建思源文献阅读笔记",
      width: 600,
      bodyBuilder: (body) => {
        paintForm(body);
        requestAnimationFrame(() => titleInput?.focus());
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: isEdit ? "保存并打开文档" : "创建并打开笔记", onClick: () => save(true) }));
        foot.appendChild(el("button", { className: "ch-btn is-primary", type: "button", text: isEdit ? "保存属性" : "创建文献笔记", onClick: () => save(false) }));
      },
    });
  }

  /* 12. Research Grant Modal (with AI autofill + real-time budget balance check) */
  openGrantModal(grant) {
    const { store, bridge } = this.ctx;
    const isEdit = Boolean(grant?.id);
    const draft = {
      name: grant?.name || "",
      code: grant?.code || "",
      source: grant?.source || "",
      pi: grant?.pi || "课题负责人",
      totalBudget: Number(grant?.totalBudget || 50000),
      startDate: grant?.startDate || todayISO(),
      endDate: grant?.endDate || addDaysISO(todayISO(), 365),
      status: grant?.status || "active",
      docId: grant?.docId || "",
      docTitle: grant?.docTitle || "",
      categories: grant?.categories?.length
        ? grant.categories.map((c) => ({ ...c }))
        : DEFAULT_GRANT_BUDGET_CATS.slice(0, 5).map((n) => ({ id: uid("gc"), name: n, budget: 10000 })),
    };

    const save = () => {
      if (!draft.name.trim()) {
        bridge.notify("请输入课题名称", true);
        return;
      }
      draft.categories = draft.categories.filter((c) => c.name.trim());
      if (isEdit) store.updateGrant(grant.id, draft);
      else store.addGrant(draft);
      this.close();
    };

    const paintForm = (body) => {
      body.innerHTML = "";
      body.appendChild(
        this.buildAiAutofillBox({
          placeholder: "粘贴课题立项通知，例如：2026年某省哲社一般项目《数字金融赋能小微企业研究》，编号2026SK099，经费5万元，2026-09-01至2028-08-31",
          buttonLabel: "AI 拆解立项",
          onApply: async (txt) => {
            const res = await this.ctx.ai.parseGrantProject(txt);
            const d = res.data || {};
            if (d.name) draft.name = d.name;
            if (d.code) draft.code = d.code;
            if (d.source) draft.source = d.source;
            if (d.totalBudget) draft.totalBudget = Number(d.totalBudget);
            if (d.startDate) draft.startDate = d.startDate;
            if (d.endDate) draft.endDate = d.endDate;
            if (Array.isArray(d.categories) && d.categories.length) {
              draft.categories = d.categories.map((c) => ({ id: uid("gc"), name: c.name, budget: Number(c.budget) || 0 }));
            }
            paintForm(body);
            return res.source === "ai" ? "✨ AI 已拆解课题信息" : "⚡ 本地解析已填充课题基础字段";
          },
        })
      );

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "课题名称" }),
          el("input", { className: "ch-input is-lg", type: "text", placeholder: "输入课题全称...", value: draft.name, onInput: (e) => { draft.name = e.target.value; } }),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "项目来源 / 级别" }),
            el("input", { className: "ch-input", type: "text", placeholder: "如：国家社科 / 省哲社 / 校级", value: draft.source, onInput: (e) => { draft.source = e.target.value; } }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "立项编号" }),
            el("input", { className: "ch-input", type: "text", placeholder: "如：2026SK001", value: draft.code, onInput: (e) => { draft.code = e.target.value; } }),
          ]),
        ])
      );

      let sumLabel;
      const updateSumBadge = () => {
        if (!sumLabel) return;
        const sum = draft.categories.reduce((a, c) => a + (Number(c.budget) || 0), 0);
        const diff = draft.totalBudget - sum;
        sumLabel.textContent = diff === 0 ? `科目合计 ${formatMoney(sum)}（已配平 ✓）` : `科目合计 ${formatMoney(sum)}（与总经费差 ${formatMoney(diff)}）`;
        sumLabel.className = `ch-budget-sum-badge ${diff === 0 ? "is-ok" : "is-warn"}`;
      };

      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "立项总经费（元）" }),
            el("input", {
              className: "ch-input",
              type: "number",
              min: "0",
              step: "500",
              value: String(draft.totalBudget),
              onInput: (e) => { draft.totalBudget = Number(e.target.value) || 0; updateSumBadge(); },
            }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "课题状态" }),
            el("select", { className: "ch-input", onChange: (e) => { draft.status = e.target.value; } }, [
              ["active", "在研中"],
              ["concluded", "已结题"],
            ].map(([v, l]) => el("option", { value: v, text: l, selected: draft.status === v }))),
          ]),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "立项日期" }),
            el("input", { className: "ch-input", type: "date", value: draft.startDate, onChange: (e) => { draft.startDate = e.target.value; } }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "结题截止日期" }),
            el("input", { className: "ch-input", type: "date", value: draft.endDate, onChange: (e) => { draft.endDate = e.target.value; } }),
          ]),
        ])
      );

      sumLabel = el("span", { className: "ch-budget-sum-badge" });
      const catHost = el("div", { className: "ch-dyn-rows" });
      const paintCats = () => {
        catHost.innerHTML = "";
        draft.categories.forEach((c, idx) => {
          catHost.appendChild(
            el("div", { className: "ch-dyn-row" }, [
              el("input", { className: "ch-input", type: "text", placeholder: "科目名称", value: c.name, onInput: (e) => { c.name = e.target.value; } }),
              el("input", {
                className: "ch-input ch-dyn-amt",
                type: "number",
                placeholder: "预算额",
                value: String(c.budget),
                onInput: (e) => { c.budget = Number(e.target.value) || 0; updateSumBadge(); },
              }),
              el("button", {
                className: "ch-btn is-sm is-danger",
                type: "button",
                text: "×",
                onClick: () => { draft.categories.splice(idx, 1); paintCats(); },
              }),
            ])
          );
        });
        catHost.appendChild(
          el("div", { className: "ch-swatch-row" }, [
            el("button", {
              className: "ch-btn is-sm",
              type: "button",
              text: "+ 添加预算科目",
              onClick: () => { draft.categories.push({ id: uid("gc"), name: "新预算科目", budget: 2000 }); paintCats(); },
            }),
            el("button", {
              className: "ch-btn is-sm",
              type: "button",
              text: "按总经费一键均分",
              onClick: () => {
                if (!draft.categories.length) return;
                const each = Math.floor(draft.totalBudget / draft.categories.length);
                draft.categories.forEach((c, i) => {
                  c.budget = i === 0 ? draft.totalBudget - each * (draft.categories.length - 1) : each;
                });
                paintCats();
              },
            }),
          ])
        );
        updateSumBadge();
      };
      paintCats();
      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("div", { className: "ch-field-head-row" }, [el("label", { text: "分科目预算明细（元）" }), sumLabel]),
          catHost,
        ])
      );

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "关联课题申报书 / 材料文档（思源）" }),
          this.buildDocLinkerField(draft.docId, draft.docTitle, (id, t) => { draft.docId = id; draft.docTitle = t; }),
        ])
      );
    };

    this.open({
      title: isEdit ? "编辑科研课题" : "新建科研课题",
      width: 620,
      bodyBuilder: paintForm,
      footerBuilder: (foot) => {
        if (isEdit) {
          foot.appendChild(el("button", { className: "ch-btn is-danger is-left", type: "button", text: "删除课题", onClick: () => { store.deleteGrant(grant.id); this.close(); } }));
        }
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", { className: "ch-btn is-primary", type: "button", text: "保存课题", onClick: save }));
      },
    });
  }

  /* 13. Grant Expense & Reimbursement Modal (AI识票 + 实时合规自检 + 科目佐证清单 + 一键生成归档页) */
  openGrantExpenseModal(grantId, expense) {
    const { store, bridge } = this.ctx;
    const grants = store.state.grants || [];
    if (!grants.length) {
      bridge.notify("请先新建至少一个科研课题", true);
      return;
    }
    let currentGrantId = grantId || grants[0].id;
    const isEdit = Boolean(expense?.id);
    const getCurGrant = () => grants.find((g) => g.id === currentGrantId) || grants[0];
    const getCatName = (g, cid) => (g?.categories || []).find((c) => c.id === cid)?.name || "";

    const initCatId = expense?.categoryId || getCurGrant().categories?.[0]?.id || "";
    const draft = {
      id: expense?.id || "",
      title: expense?.title || "",
      categoryId: initCatId,
      amount: expense?.amount ?? "",
      date: expense?.date || todayISO(),
      status: expense?.status || "pending",
      docId: expense?.docId || "",
      docTitle: expense?.docTitle || "",
      note: expense?.note || "",
      materials: createMaterialsForCategory(getCatName(getCurGrant(), initCatId), expense?.materials),
    };

    const save = async ({ createArchiveDoc = false } = {}) => {
      if (!draft.title.trim() || !(Number(draft.amount) > 0)) {
        bridge.notify("请填写支出事由与大于 0 的金额", true);
        return;
      }
      draft.amount = Number(draft.amount);
      const grant = getCurGrant();
      const catName = getCatName(grant, draft.categoryId);

      if (createArchiveDoc && !draft.docId) {
        const safeGrantDir = (grant.code || grant.name || "科研课题").replace(/[\\/]+/g, "-").slice(0, 26);
        const docTitle = `${draft.date || todayISO()}-${draft.title}`.slice(0, 48);
        const md = buildExpenseArchiveMarkdown(grant, draft, catName);
        const newDocId = await bridge.createDoc(
          store.state.settings.defaultNewDocNotebookId,
          docTitle,
          md,
          { openAfter: true, subDir: `科研经费档案/${safeGrantDir}/报销凭证` }
        );
        if (newDocId) {
          draft.docId = newDocId;
          draft.docTitle = docTitle;
        }
      }

      if (isEdit) store.updateGrantExpense(currentGrantId, expense.id, draft);
      else store.addGrantExpense(currentGrantId, draft);
      this.close();
    };

    const paintForm = (body) => {
      body.innerHTML = "";
      const grant = getCurGrant();
      if (!(grant.categories || []).some((c) => c.id === draft.categoryId)) {
        draft.categoryId = grant.categories?.[0]?.id || "";
        draft.materials = createMaterialsForCategory(getCatName(grant, draft.categoryId));
      }
      const catName = getCatName(grant, draft.categoryId);

      const complianceHost = el("div", { className: "ch-compliance-live-host" });
      const paintCompliance = () => {
        complianceHost.innerHTML = "";
        const warns = evaluateExpenseCompliance(draft, grant, catName);
        if (!warns.length) return;
        const box = el("div", { className: "ch-compliance-box" }, warns.map((w) =>
          el("div", { className: `ch-compliance-line is-${w.level}` }, [
            el("span", { className: "ch-compliance-dot", text: w.level === "error" ? "红线" : w.level === "warn" ? "预警" : "提示" }),
            el("span", { text: w.message }),
          ])
        ));
        complianceHost.appendChild(box);
      };

      if (!isEdit) {
        body.appendChild(
          this.buildAiAutofillBox({
            placeholder: "粘贴电子发票短信、行程单或一句话，例如：省哲社 昨天深圳调研高铁票 568元 差旅 已有高铁票和电子发票",
            buttonLabel: "AI 识票填表",
            onApply: async (txt) => {
              const res = await this.ctx.ai.parseGrantExpense(txt);
              const d = res.data || {};
              if (d.grantId && grants.some((g) => g.id === d.grantId)) currentGrantId = d.grantId;
              if (d.categoryId) draft.categoryId = d.categoryId;
              if (d.title) draft.title = d.title;
              if (d.amount) draft.amount = d.amount;
              if (d.date) draft.date = d.date;
              if (d.status) draft.status = d.status;
              if (d.note) draft.note = d.note;
              if (Array.isArray(d.materials) && d.materials.length) draft.materials = d.materials;
              paintForm(body);
              return res.source === "ai" ? "✨ AI 已自动匹配课题、科目与已备佐证材料" : "⚡ 本地解析已填充支出并匹配佐证清单";
            },
          })
        );

        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "归属科研课题" }),
            el("select", {
              className: "ch-input",
              onChange: (e) => {
                currentGrantId = e.target.value;
                const g2 = getCurGrant();
                draft.categoryId = g2.categories?.[0]?.id || "";
                draft.materials = createMaterialsForCategory(getCatName(g2, draft.categoryId));
                paintForm(body);
              },
            }, grants.map((g) => el("option", { value: g.id, text: `${g.name} (${g.code || g.source || "课题"})`, selected: g.id === currentGrantId }))),
          ])
        );
      }

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "支出事由" }),
          el("input", {
            className: "ch-input is-lg",
            type: "text",
            placeholder: "如：期刊版面费 / 学术会议高铁票",
            value: draft.title,
            onInput: (e) => { draft.title = e.target.value; paintCompliance(); },
          }),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "预算科目（切换自动更新材料清单）" }),
            el("select", {
              className: "ch-input",
              onChange: (e) => {
                draft.categoryId = e.target.value;
                draft.materials = createMaterialsForCategory(getCatName(grant, draft.categoryId));
                paintForm(body);
              },
            }, (grant.categories || []).map((c) => el("option", { value: c.id, text: c.name, selected: draft.categoryId === c.id }))),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "金额（元）" }),
            el("input", {
              className: "ch-input",
              type: "number",
              step: "0.01",
              min: "0",
              value: String(draft.amount),
              onInput: (e) => { draft.amount = e.target.value; paintCompliance(); },
            }),
          ]),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "发生日期" }),
            el("input", {
              className: "ch-input",
              type: "date",
              value: draft.date,
              onChange: (e) => { draft.date = e.target.value; paintCompliance(); },
            }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "报销进度" }),
            el("select", {
              className: "ch-input",
              onChange: (e) => { draft.status = e.target.value; paintCompliance(); },
            }, [
              ["pending", "待报销"],
              ["reviewing", "审核中"],
              ["reimbursed", "已报销"],
            ].map(([v, l]) => el("option", { value: v, text: l, selected: draft.status === v }))),
          ]),
        ])
      );

      // Live Compliance Self-Check Box
      paintCompliance();
      body.appendChild(complianceHost);

      // Category-Specific Material Checklist
      const matStats = getExpenseMaterialStats(draft, catName);
      const matListWrap = el("div", { className: "ch-mat-checklist" });
      const paintMatList = () => {
        const curStats = getExpenseMaterialStats(draft, catName);
        matListWrap.innerHTML = "";
        matListWrap.appendChild(
          el("div", { className: "ch-field-head-row" }, [
            el("label", { text: `报销佐证材料清单（${EXPENSE_MATERIAL_TEMPLATES[inferGrantCategoryType(catName)]?.label || catName}）` }),
            el("span", {
              className: `ch-budget-sum-badge ${curStats.isComplete ? "is-ok" : "is-warn"}`,
              text: curStats.isComplete ? `必交已齐 ${curStats.reqDone}/${curStats.reqTotal} ✓` : `必交 ${curStats.reqDone}/${curStats.reqTotal} · 缺 ${curStats.missingReq.length} 项`,
            }),
          ])
        );
        draft.materials.forEach((m) => {
          matListWrap.appendChild(
            el("label", { className: `ch-mat-check-row ${m.done ? "is-done" : ""}` }, [
              el("input", {
                type: "checkbox",
                checked: m.done,
                onChange: () => {
                  m.done = !m.done;
                  paintMatList();
                  paintCompliance();
                },
              }),
              el("div", { className: "ch-mat-check-body" }, [
                el("div", { className: "ch-mat-check-top" }, [
                  el("span", { className: "ch-mat-check-name", text: m.name }),
                  m.required ? el("span", { className: "ch-req-dot", text: "必交" }) : el("span", { className: "ch-opt-dot", text: "可选" }),
                ]),
                m.hint ? el("div", { className: "ch-mat-check-hint", text: m.hint }) : null,
              ]),
            ])
          );
        });
      };
      paintMatList();
      body.appendChild(matListWrap);

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "关联思源报销归档 / 票据文档（可选，也可点下方一键生成）" }),
          this.buildDocLinkerField(draft.docId, draft.docTitle, (id, t) => { draft.docId = id; draft.docTitle = t; }),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "备注" }),
          el("input", {
            className: "ch-input",
            type: "text",
            placeholder: "票号、经办说明等...",
            value: draft.note,
            onInput: (e) => { draft.note = e.target.value; paintCompliance(); },
          }),
        ])
      );
    };

    this.open({
      title: isEdit ? `编辑经费支出 · ${getCurGrant().name.slice(0, 14)}` : "登记科研经费支出",
      width: 640,
      bodyBuilder: paintForm,
      footerBuilder: (foot) => {
        if (isEdit) {
          foot.appendChild(el("button", { className: "ch-btn is-danger is-left", type: "button", text: "删除", onClick: () => { store.deleteGrantExpense(currentGrantId, expense.id); this.close(); } }));
        }
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        if (!draft.docId) {
          foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "保存并生成思源归档页", onClick: () => save({ createArchiveDoc: true }) }));
        }
        foot.appendChild(el("button", { className: "ch-btn is-primary", type: "button", text: "保存支出", onClick: () => save() }));
      },
    });
  }

  /* 13.1 Fast Expense Voucher Checklist & Compliance Verification Modal */
  openExpenseMaterialsModal(grantId, expId) {
    const { store, bridge } = this.ctx;
    const getLive = () => {
      const grant = (store.state.grants || []).find((g) => g.id === grantId);
      const expense = grant?.expenses?.find((e) => e.id === expId);
      const catName = (grant?.categories || []).find((c) => c.id === expense?.categoryId)?.name || "其他科目";
      return { grant, expense, catName };
    };
    const init = getLive();
    if (!init.grant || !init.expense) return;

    const paint = (body) => {
      const { grant, expense, catName } = getLive();
      if (!grant || !expense) return;
      body.innerHTML = "";

      const stats = getExpenseMaterialStats(expense, catName);
      const warns = evaluateExpenseCompliance(expense, grant, catName);
      const tpl = EXPENSE_MATERIAL_TEMPLATES[inferGrantCategoryType(catName)] || EXPENSE_MATERIAL_TEMPLATES.other;

      // Top status summary banner
      body.appendChild(
        el("div", { className: "ch-mat-modal-summary" }, [
          el("div", {}, [
            el("div", { className: "ch-mat-modal-title", text: `${expense.title} · ${formatMoney(expense.amount)}` }),
            el("div", { className: "ch-td-sub", text: `${grant.name} ｜ ${catName} ｜ ${expense.date || "—"}` }),
          ]),
          el("div", { className: "ch-mat-modal-right" }, [
            el("span", {
              className: `ch-budget-sum-badge ${stats.isComplete ? "is-ok" : "is-warn"}`,
              text: stats.isComplete ? `必交已齐 ${stats.reqDone}/${stats.reqTotal} ✓` : `缺 ${stats.missingReq.length} 项 (${stats.reqDone}/${stats.reqTotal})`,
            }),
            !stats.isComplete
              ? el("button", {
                  className: "ch-mini-text-btn is-accent",
                  type: "button",
                  text: "全部勾选必交项",
                  onClick: () => {
                    const nextMats = stats.items.map((m) => (m.required !== false ? { ...m, done: true } : m));
                    store.updateGrantExpense(grant.id, expense.id, { materials: nextMats });
                    paint(body);
                  },
                })
              : null,
          ]),
        ])
      );

      // Category standard reminder
      body.appendChild(el("div", { className: "ch-modal-ai-status is-banner", text: `📋 科目要求：${tpl.standardHint}` }));

      // Live Compliance Alerts
      if (warns.length) {
        body.appendChild(
          el("div", { className: "ch-compliance-box" }, warns.map((w) =>
            el("div", { className: `ch-compliance-line is-${w.level}` }, [
              el("span", { className: "ch-compliance-dot", text: w.level === "error" ? "红线" : w.level === "warn" ? "预警" : "提示" }),
              el("span", { text: w.message }),
            ])
          ))
        );
      }

      // Checklist items
      const list = el("div", { className: "ch-mat-checklist" });
      stats.items.forEach((m) => {
        list.appendChild(
          el("label", { className: `ch-mat-check-row ${m.done ? "is-done" : ""}` }, [
            el("input", {
              type: "checkbox",
              checked: m.done,
              onChange: () => {
                store.toggleExpenseMaterial(grant.id, expense.id, m.id);
                paint(body);
              },
            }),
            el("div", { className: "ch-mat-check-body" }, [
              el("div", { className: "ch-mat-check-top" }, [
                el("span", { className: "ch-mat-check-name", text: m.name }),
                m.required !== false ? el("span", { className: "ch-req-dot", text: "必交" }) : el("span", { className: "ch-opt-dot", text: "可选" }),
              ]),
              m.hint ? el("div", { className: "ch-mat-check-hint", text: m.hint }) : null,
            ]),
          ])
        );
      });
      body.appendChild(list);

      // SiYuan Archive Doc Section
      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "思源报销材料归档页（可搜索绑定，或一键生成带粘贴区的标准页）" }),
          this.buildDocLinkerField(expense.docId, expense.docTitle, (id, t) => {
            store.updateGrantExpense(grant.id, expense.id, { docId: id, docTitle: t });
            paint(body);
          }),
        ])
      );
    };

    this.open({
      title: `报销材料保障核对 · ${init.expense.title.slice(0, 16)}`,
      width: 620,
      bodyBuilder: paint,
      footerBuilder: (foot) => {
        const { grant, expense, catName } = getLive();
        if (!expense.docId) {
          foot.appendChild(
            el("button", {
              className: "ch-btn is-left",
              type: "button",
              text: "✨ 一键生成思源归档材料页",
              onClick: async () => {
                const live = getLive();
                const safeGrantDir = (live.grant.code || live.grant.name || "科研课题").replace(/[\\/]+/g, "-").slice(0, 26);
                const docTitle = `${live.expense.date || todayISO()}-${live.expense.title}`.slice(0, 48);
                const md = buildExpenseArchiveMarkdown(live.grant, live.expense, live.catName);
                const docId = await bridge.createDoc(
                  store.state.settings.defaultNewDocNotebookId,
                  docTitle,
                  md,
                  { openAfter: true, subDir: `科研经费档案/${safeGrantDir}/报销凭证` }
                );
                if (docId) {
                  store.updateGrantExpense(live.grant.id, live.expense.id, { docId, docTitle });
                  bridge.notify(`已生成并绑定思源归档页「${docTitle}」`);
                  this.close();
                }
              },
            })
          );
        } else {
          foot.appendChild(
            el("button", {
              className: "ch-btn is-left",
              type: "button",
              text: "打开思源归档页",
              onClick: () => bridge.openDoc(expense.docId),
            })
          );
        }
        foot.appendChild(el("button", { className: "ch-btn is-primary", type: "button", text: "完成核对", onClick: () => this.close() }));
      },
    });
  }

  /* 13.2 Bind Existing SiYuan Document to a Grant Lifecycle Archive Item */
  openGrantArchiveLinkModal(grantId, archiveId) {
    const { store, bridge } = this.ctx;
    const grant = (store.state.grants || []).find((g) => g.id === grantId);
    const item = grant?.archives?.find((a) => a.id === archiveId);
    if (!grant || !item) return;

    const draft = { docId: item.docId || "", docTitle: item.docTitle || "", note: item.note || "", done: Boolean(item.done) };

    this.open({
      title: `关联保障档案 · ${item.name.slice(0, 18)}`,
      width: 520,
      bodyBuilder: (body) => {
        if (item.hint) body.appendChild(el("p", { className: "ch-hint-text", text: `核查要点：${item.hint}` }));
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "绑定已有思源文档" }),
            this.buildDocLinkerField(draft.docId, draft.docTitle, (id, t) => {
              draft.docId = id;
              draft.docTitle = t;
              if (id) draft.done = true;
            }),
          ])
        );
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "归档备注 / 存放位置" }),
            el("input", { className: "ch-input", type: "text", placeholder: "例如：学院科研办已盖章原件在铁皮柜第2层...", value: draft.note, onInput: (e) => { draft.note = e.target.value; } }),
          ])
        );
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(
          el("button", {
            className: "ch-btn is-primary",
            type: "button",
            text: "保存关联",
            onClick: () => {
              store.updateGrantArchive(grant.id, item.id, draft);
              bridge.notify("已更新课题保障档案关联");
              this.close();
            },
          })
        );
      },
    });
  }

  /* 13.3 Built-in University Research Grant Compliance Standards & Voucher Reference Modal */
  openGrantComplianceGuide() {
    let activeCat = "travel";
    const catKeys = Object.keys(EXPENSE_MATERIAL_TEMPLATES);

    const paint = (body) => {
      body.innerHTML = "";
      body.appendChild(
        el("p", {
          className: "ch-hint-text",
          text: "以下为高校科研项目（国社科/省哲社/自科/教改等）通用财务报销与结题审计参照规范；具体限额请以本校财务处最新管理办法为准。",
        })
      );

      // Interactive Category Voucher Matrix Preview
      const tpl = EXPENSE_MATERIAL_TEMPLATES[activeCat];
      body.appendChild(
        el("div", { className: "ch-guide-cat-box" }, [
          el("div", { className: "ch-guide-section-title", text: "一、按科目速查「必交佐证材料清单」" }),
          el("div", { className: "ch-settings-tabs" }, catKeys.map((k) =>
            el("button", {
              className: `ch-focus-chip ${activeCat === k ? "is-active" : ""}`,
              type: "button",
              text: EXPENSE_MATERIAL_TEMPLATES[k].label,
              onClick: () => { activeCat = k; paint(body); },
            })
          )),
          el("div", { className: "ch-guide-tpl-hint", text: tpl.standardHint }),
          el("div", { className: "ch-guide-tpl-list" }, tpl.items.map((it) =>
            el("div", { className: "ch-guide-tpl-row" }, [
              el("span", { className: it.required ? "ch-req-dot" : "ch-opt-dot", text: it.required ? "必交" : "可选" }),
              el("strong", { text: it.name }),
              el("span", { className: "ch-td-sub", text: it.hint }),
            ])
          )),
        ])
      );

      // 5 Core Institutional Rules Cards
      body.appendChild(el("div", { className: "ch-guide-section-title", text: "二、报销制度标准与禁报红线" }));
      const rulesGrid = el("div", { className: "ch-guide-rules-list" });
      GRANT_COMPLIANCE_GUIDE.forEach((sec) => {
        rulesGrid.appendChild(
          el("div", { className: `ch-guide-rule-card ${sec.id === "forbidden" ? "is-danger" : ""}` }, [
            el("div", { className: "ch-guide-rule-head" }, [
              el("strong", { text: sec.title }),
              el("span", { className: `ch-soft-tag ${sec.id === "forbidden" || sec.id === "settlement" ? "is-warn" : "is-journal"}`, text: sec.badge }),
            ]),
            el("ul", { className: "ch-guide-ul" }, sec.rules.map((r) => el("li", { text: r }))),
          ])
        );
      });
      body.appendChild(rulesGrid);
    };

    this.open({
      title: "高校科研经费报销制度与材料保障标准",
      width: 720,
      bodyBuilder: paint,
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn is-primary", type: "button", text: "知道了", onClick: () => this.close() }));
      },
    });
  }

  /* 14. Receivable Contract & Installments Modal (with AI parse + 1-click split presets!) */
  openReceivableModal(rec) {
    const { store, bridge } = this.ctx;
    const isEdit = Boolean(rec?.id);
    const today = todayISO();
    const draft = {
      projectName: rec?.projectName || "",
      client: rec?.client || "",
      totalAmount: Number(rec?.totalAmount || 10000),
      signedDate: rec?.signedDate || today,
      docId: rec?.docId || "",
      docTitle: rec?.docTitle || "",
      note: rec?.note || "",
      installments: rec?.installments?.length
        ? rec.installments.map((i) => ({ ...i }))
        : [
            { id: uid("inst"), label: "首付款 (50%)", amount: 5000, dueDate: today, paidDate: "", status: "pending" },
            { id: uid("inst"), label: "尾款 (50%)", amount: 5000, dueDate: addDaysISO(today, 30), paidDate: "", status: "pending" },
          ],
    };

    const save = () => {
      if (!draft.projectName.trim()) {
        bridge.notify("请输入项目名称", true);
        return;
      }
      draft.installments = draft.installments.filter((i) => i.label.trim() || Number(i.amount) > 0);
      const sumInst = draft.installments.reduce((a, b) => a + (Number(b.amount) || 0), 0);
      if (!draft.totalAmount && sumInst > 0) draft.totalAmount = sumInst;
      const allPaid = draft.installments.length > 0 && draft.installments.every((i) => i.status === "paid");
      draft.status = allPaid ? "settled" : "active";
      if (isEdit) store.updateReceivable(rec.id, draft);
      else store.addReceivable(draft);
      this.close();
    };

    const applySplitPreset = (ratios, labels, paintInsts) => {
      const total = Number(draft.totalAmount) || 0;
      let acc = 0;
      draft.installments = ratios.map((r, i) => {
        const amt = i === ratios.length - 1 ? Math.max(0, total - acc) : Math.round((total * r) / 100);
        acc += amt;
        return {
          id: uid("inst"),
          label: `${labels[i]} (${r}%)`,
          amount: amt,
          dueDate: addDaysISO(today, i * 30),
          paidDate: "",
          status: "pending",
        };
      });
      paintInsts();
    };

    const paintForm = (body) => {
      body.innerHTML = "";
      body.appendChild(
        this.buildAiAutofillBox({
          placeholder: "粘贴合同段落或甲方聊天记录，例如：跟青云数科签了数据分析咨询，总价 3.6 万，40% 首付款，30% 中期款，30% 尾款",
          buttonLabel: "AI 拆解合同",
          onApply: async (txt) => {
            const res = await this.ctx.ai.parseReceivable(txt);
            const d = res.data || {};
            if (d.projectName) draft.projectName = d.projectName;
            if (d.client) draft.client = d.client;
            if (d.totalAmount) draft.totalAmount = Number(d.totalAmount);
            if (d.signedDate) draft.signedDate = d.signedDate;
            if (d.note) draft.note = d.note;
            if (Array.isArray(d.installments) && d.installments.length) draft.installments = d.installments;
            paintForm(body);
            return res.source === "ai" ? "✨ AI 已拆解合同与分期回款节点" : "⚡ 本地智能解析已生成分期计划";
          },
        })
      );

      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "项目 / 合同名称" }),
            el("input", { className: "ch-input", type: "text", placeholder: "如：数据分析内训合同", value: draft.projectName, onInput: (e) => { draft.projectName = e.target.value; } }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "客户 / 合作方" }),
            el("input", { className: "ch-input", type: "text", placeholder: "甲方单位名称", value: draft.client, onInput: (e) => { draft.client = e.target.value; } }),
          ]),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "合同总金额（元）" }),
            el("input", { className: "ch-input", type: "number", min: "0", step: "100", value: String(draft.totalAmount), onInput: (e) => { draft.totalAmount = Number(e.target.value) || 0; } }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "签约日期" }),
            el("input", { className: "ch-input", type: "date", value: draft.signedDate, onChange: (e) => { draft.signedDate = e.target.value; } }),
          ]),
        ])
      );

      const instHost = el("div", { className: "ch-dyn-rows" });
      const paintInsts = () => {
        instHost.innerHTML = "";
        draft.installments.forEach((inst, idx) => {
          instHost.appendChild(
            el("div", { className: "ch-dyn-row is-4" }, [
              el("input", { className: "ch-input", type: "text", placeholder: "阶段（如首付款）", value: inst.label, onInput: (e) => { inst.label = e.target.value; } }),
              el("input", { className: "ch-input", type: "number", placeholder: "金额", value: String(inst.amount), onInput: (e) => { inst.amount = Number(e.target.value) || 0; } }),
              el("input", { className: "ch-input", type: "date", value: inst.dueDate || "", onChange: (e) => { inst.dueDate = e.target.value; } }),
              el("button", {
                className: "ch-btn is-sm is-danger",
                type: "button",
                text: "×",
                onClick: () => { draft.installments.splice(idx, 1); paintInsts(); },
              }),
            ])
          );
        });
        instHost.appendChild(
          el("div", { className: "ch-swatch-row" }, [
            el("button", {
              className: "ch-btn is-sm",
              type: "button",
              text: "+ 添加节点",
              onClick: () => {
                draft.installments.push({ id: uid("inst"), label: `第 ${draft.installments.length + 1} 期`, amount: 0, dueDate: addDaysISO(today, 30), paidDate: "", status: "pending" });
                paintInsts();
              },
            }),
            el("button", { className: "ch-adv-chip", type: "button", text: "100% 全款", onClick: () => applySplitPreset([100], ["一次性全款"], paintInsts) }),
            el("button", { className: "ch-adv-chip", type: "button", text: "50% / 50%", onClick: () => applySplitPreset([50, 50], ["首付款", "尾款"], paintInsts) }),
            el("button", { className: "ch-adv-chip", type: "button", text: "40% / 30% / 30%", onClick: () => applySplitPreset([40, 30, 30], ["首付款", "中期款", "结题尾款"], paintInsts) }),
          ])
        );
      };
      paintInsts();
      body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "分期回款节点（支持按合同额一键拆分）" }), instHost]));

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "关联合同 / 验收文档（思源）" }),
          this.buildDocLinkerField(draft.docId, draft.docTitle, (id, t) => { draft.docId = id; draft.docTitle = t; }),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "备注" }),
          el("input", { className: "ch-input", type: "text", placeholder: "开票要求、对接人等...", value: draft.note, onInput: (e) => { draft.note = e.target.value; } }),
        ])
      );
    };

    this.open({
      title: isEdit ? "编辑货款回款项目" : "新建货款回款项目",
      width: 640,
      bodyBuilder: paintForm,
      footerBuilder: (foot) => {
        if (isEdit) {
          foot.appendChild(el("button", { className: "ch-btn is-danger is-left", type: "button", text: "删除项目", onClick: () => { store.deleteReceivable(rec.id); this.close(); } }));
        }
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", { className: "ch-btn is-primary", type: "button", text: "保存回款计划", onClick: save }));
      },
    });
  }

  /* 14.5 Quick Add Installment to an existing Receivable */
  openAddInstallmentModal(rec) {
    const { store, bridge } = this.ctx;
    const draft = {
      label: `补充款项`,
      amount: "",
      dueDate: addDaysISO(todayISO(), 15),
    };
    const save = () => {
      if (!(Number(draft.amount) > 0)) { bridge.notify("请输入大于 0 的金额", true); return; }
      const nextInsts = [...(rec.installments || []), { id: uid("inst"), label: draft.label.trim() || "追加回款", amount: Number(draft.amount), dueDate: draft.dueDate, paidDate: "", status: "pending" }];
      store.updateReceivable(rec.id, {
        installments: nextInsts,
        totalAmount: Math.max(Number(rec.totalAmount) || 0, nextInsts.reduce((a, b) => a + (Number(b.amount) || 0), 0)),
        status: "active",
      });
      this.close();
    };
    this.open({
      title: `追加回款节点 · ${rec.projectName.slice(0, 16)}`,
      width: 440,
      bodyBuilder: (body) => {
        body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "节点名称" }), el("input", { className: "ch-input", type: "text", value: draft.label, onInput: (e) => { draft.label = e.target.value; } })]));
        body.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [el("label", { text: "金额（元）" }), el("input", { className: "ch-input", type: "number", step: "100", value: "", onInput: (e) => { draft.amount = e.target.value; } })]),
            el("div", { className: "ch-field" }, [el("label", { text: "约定回款日期" }), el("input", { className: "ch-input", type: "date", value: draft.dueDate, onChange: (e) => { draft.dueDate = e.target.value; } })]),
          ])
        );
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", { className: "ch-btn is-primary", type: "button", text: "添加节点", onClick: save }));
      },
    });
  }

  /* 15.0 Quick Accounting Modal (from Overview '+ 记一笔' or Omnibox '细改') */
  openQuickAccountingModal(defaults = null) {
    const { store, bridge } = this.ctx;
    const draft = {
      type: defaults?.type || "expense",
      amount: defaults?.amount ?? "",
      category: defaults?.category || EXPENSE_CATEGORIES[0],
      account: defaults?.account || ACCOUNTS[0],
      date: defaults?.date || todayISO(),
      note: defaults?.note || "",
      reimburseStatus: defaults?.reimburseStatus || "none",
      invoiceReady: Boolean(defaults?.invoiceReady),
      reimburseGrantId: defaults?.reimburseGrantId || "",
      docId: defaults?.docId || "",
      docTitle: defaults?.docTitle || "",
    };

    const paint = (body) => {
      body.innerHTML = "";
      const cats = draft.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      if (!cats.includes(draft.category)) draft.category = cats[0];
      const grants = store.state.grants || [];

      body.appendChild(
        this.buildAiAutofillBox({
          placeholder: "一句话自动填表，例如：昨天高铁去开会 235 公务卡 可报销 有发票 / 收到讲座课酬 1200 银行卡",
          buttonLabel: "AI 填表",
          onApply: async (txt) => {
            const res = await this.ctx.ai.parseAccounting(txt);
            const first = res.items?.[0];
            if (first) {
              Object.assign(draft, first);
              paint(body);
              return res.source === "ai" ? "✨ AI 已自动填表" : "⚡ 本地解析已填表";
            }
            return "未识别到金额，请补充数字";
          },
        })
      );

      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "收支类型" }),
            el("select", { className: "ch-input", onChange: (e) => { draft.type = e.target.value; paint(body); } }, [
              el("option", { value: "expense", text: "支出", selected: draft.type === "expense" }),
              el("option", { value: "income", text: "收入", selected: draft.type === "income" }),
            ]),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "金额（元）" }),
            el("input", { className: "ch-input", type: "number", step: "0.01", value: String(draft.amount), onInput: (e) => { draft.amount = e.target.value; } }),
          ]),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "分类" }),
            el("select", { className: "ch-input", onChange: (e) => { draft.category = e.target.value; } },
              cats.map((c) => el("option", { value: c, text: c, selected: draft.category === c }))
            ),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "账户" }),
            el("select", {
              className: "ch-input",
              onChange: (e) => {
                draft.account = e.target.value;
                if (draft.type === "expense" && draft.account === "公务卡" && normalizeReimburseStatus(draft.reimburseStatus) === "none") {
                  draft.reimburseStatus = "pending";
                  paint(body);
                }
              },
            }, ACCOUNTS.map((a) => el("option", { value: a, text: a, selected: draft.account === a }))),
          ]),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "日期" }),
            el("input", { className: "ch-input", type: "date", value: draft.date, onChange: (e) => { draft.date = e.target.value; } }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "备注" }),
            el("input", { className: "ch-input", type: "text", placeholder: "消费/入账说明...", value: draft.note, onInput: (e) => { draft.note = e.target.value; } }),
          ]),
        ])
      );

      if (draft.type === "expense") {
        const curRst = normalizeReimburseStatus(draft.reimburseStatus);
        body.appendChild(
          el("div", { className: "ch-acc-modal-reimb-box" }, [
            el("div", { className: "ch-field-grid-2" }, [
              el("div", { className: "ch-field" }, [
                el("label", { text: "是否可报账 / 报销" }),
                el("select", {
                  className: "ch-input",
                  onChange: (e) => { draft.reimburseStatus = e.target.value; paint(body); },
                }, [
                  el("option", { value: "none", text: "自费（不可报销）", selected: curRst === "none" }),
                  el("option", { value: "pending", text: "可报销 · 待报销", selected: curRst === "pending" }),
                  el("option", { value: "submitted", text: "报销中（已提单）", selected: curRst === "submitted" }),
                  el("option", { value: "reimbursed", text: "已报销（已回款）", selected: curRst === "reimbursed" }),
                ]),
              ]),
              curRst !== "none"
                ? el("div", { className: "ch-field" }, [
                    el("label", { text: "归属课题（可选）" }),
                    el("select", {
                      className: "ch-input",
                      onChange: (e) => { draft.reimburseGrantId = e.target.value; },
                    }, [
                      el("option", { value: "", text: "不指定课题 / 部门报销", selected: !draft.reimburseGrantId }),
                      ...grants.map((g) => el("option", { value: g.id, text: g.name.slice(0, 22), selected: draft.reimburseGrantId === g.id })),
                    ]),
                  ])
                : el("div", { className: "ch-field" }, [
                    el("label", { text: "说明" }),
                    el("div", { className: "ch-acc-reimb-note-muted", text: "标为可报销后，会自动区分个人自费与垫付金额，并支持一键转入科研经费" }),
                  ]),
            ]),
            curRst !== "none"
              ? el("label", { className: "ch-acc-modal-check" }, [
                  el("input", {
                    type: "checkbox",
                    checked: Boolean(draft.invoiceReady),
                    onChange: (e) => { draft.invoiceReady = e.target.checked; },
                  }),
                  el("span", { text: "已取得发票 / 电子票据（报账时用来快速筛查缺票项）" }),
                ])
              : null,
          ])
        );
      }
    };

    this.open({
      title: "快速记一笔",
      width: 520,
      bodyBuilder: paint,
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", {
          className: "ch-btn is-primary",
          type: "button",
          text: "确认入账",
          onClick: () => {
            if (!(Number(draft.amount) > 0)) { bridge.notify("请输入大于 0 的金额", true); return; }
            store.addAccountingEntry(draft);
            bridge.notify(`已入账 ${formatMoney(draft.amount)} ✓`);
            this.close();
          },
        }));
      },
    });
  }

  /* 15. Accounting Entry Edit Modal, Transfer-to-Grant Modal & Budget Modal */
  openAccountingEditModal(entry) {
    const { store, bridge } = this.ctx;
    const draft = {
      ...entry,
      reimburseStatus: entry.type === "income" ? "none" : normalizeReimburseStatus(entry.reimburseStatus),
      invoiceReady: Boolean(entry.invoiceReady),
      reimburseGrantId: entry.reimburseGrantId || "",
    };

    const paint = (body) => {
      body.innerHTML = "";
      const cats = draft.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      if (!cats.includes(draft.category)) draft.category = cats[0];
      const grants = store.state.grants || [];

      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "收支类型" }),
            el("select", { className: "ch-input", onChange: (e) => { draft.type = e.target.value; paint(body); } }, [
              el("option", { value: "expense", text: "支出", selected: draft.type === "expense" }),
              el("option", { value: "income", text: "收入", selected: draft.type === "income" }),
            ]),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "金额（元）" }),
            el("input", { className: "ch-input", type: "number", step: "0.01", value: String(draft.amount), onInput: (e) => { draft.amount = Number(e.target.value) || 0; } }),
          ]),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "分类" }),
            el("select", { className: "ch-input", onChange: (e) => { draft.category = e.target.value; } },
              cats.map((c) => el("option", { value: c, text: c, selected: draft.category === c }))
            ),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "账户" }),
            el("select", { className: "ch-input", onChange: (e) => { draft.account = e.target.value; } },
              ACCOUNTS.map((a) => el("option", { value: a, text: a, selected: draft.account === a }))
            ),
          ]),
        ])
      );
      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "日期" }),
            el("input", { className: "ch-input", type: "date", value: draft.date, onChange: (e) => { draft.date = e.target.value; } }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "备注" }),
            el("input", { className: "ch-input", type: "text", value: draft.note || "", onInput: (e) => { draft.note = e.target.value; } }),
          ]),
        ])
      );

      if (draft.type === "expense") {
        const curRst = normalizeReimburseStatus(draft.reimburseStatus);
        body.appendChild(
          el("div", { className: "ch-acc-modal-reimb-box" }, [
            el("div", { className: "ch-field-grid-2" }, [
              el("div", { className: "ch-field" }, [
                el("label", { text: "是否可报账 / 报销状态" }),
                el("select", {
                  className: "ch-input",
                  onChange: (e) => { draft.reimburseStatus = e.target.value; paint(body); },
                }, [
                  el("option", { value: "none", text: "自费（不报销）", selected: curRst === "none" }),
                  el("option", { value: "pending", text: "可报销 · 待报销", selected: curRst === "pending" }),
                  el("option", { value: "submitted", text: "报销中（已提单）", selected: curRst === "submitted" }),
                  el("option", { value: "reimbursed", text: "已报销（已回款）", selected: curRst === "reimbursed" }),
                ]),
              ]),
              curRst !== "none"
                ? el("div", { className: "ch-field" }, [
                    el("label", { text: "归属课题（可选）" }),
                    el("select", {
                      className: "ch-input",
                      onChange: (e) => { draft.reimburseGrantId = e.target.value; },
                    }, [
                      el("option", { value: "", text: "不指定课题 / 部门报销", selected: !draft.reimburseGrantId }),
                      ...grants.map((g) => el("option", { value: g.id, text: g.name.slice(0, 22), selected: draft.reimburseGrantId === g.id })),
                    ]),
                  ])
                : el("div", { className: "ch-field" }, [
                    el("label", { text: "说明" }),
                    el("div", { className: "ch-acc-reimb-note-muted", text: "标记可报销后可跟踪发票、一键同步至科研经费台账" }),
                  ]),
            ]),
            curRst !== "none"
              ? el("div", { className: "ch-acc-modal-reimb-foot" }, [
                  el("label", { className: "ch-acc-modal-check" }, [
                    el("input", {
                      type: "checkbox",
                      checked: Boolean(draft.invoiceReady),
                      onChange: (e) => { draft.invoiceReady = e.target.checked; },
                    }),
                    el("span", { text: "已取得发票 / 电子票据" }),
                  ]),
                  entry.linkedGrantExpenseId
                    ? el("button", {
                        className: "ch-mini-text-btn is-accent",
                        type: "button",
                        text: "✓ 已关联科研经费 · 前往查看",
                        onClick: () => {
                          store.updateAccountingEntry(entry.id, draft);
                          this.close();
                          store.setWorkspaceTab("grants");
                        },
                      })
                    : grants.length
                      ? el("button", {
                          className: "ch-mini-text-btn is-accent",
                          type: "button",
                          text: "↗ 保存并转入科研经费",
                          onClick: () => {
                            if (!(Number(draft.amount) > 0)) { bridge.notify("金额需大于 0", true); return; }
                            store.updateAccountingEntry(entry.id, draft);
                            const fresh = (store.state.accounting.entries || []).find((x) => x.id === entry.id) || draft;
                            this.close();
                            this.openTransferToGrantModal(fresh);
                          },
                        })
                      : null,
                ])
              : null,
          ])
        );
      }

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "关联票据 / 说明文档（思源，可选）" }),
          this.buildDocLinkerField(draft.docId, draft.docTitle, (id, t) => { draft.docId = id; draft.docTitle = t; }),
        ])
      );
    };

    this.open({
      title: "编辑记账明细",
      width: 520,
      bodyBuilder: paint,
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn is-danger is-left", type: "button", text: "删除", onClick: () => { store.deleteAccountingEntry(entry.id); this.close(); } }));
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", {
          className: "ch-btn is-primary",
          type: "button",
          text: "保存修改",
          onClick: () => {
            if (!(Number(draft.amount) > 0)) { bridge.notify("金额需大于 0", true); return; }
            store.updateAccountingEntry(entry.id, draft);
            this.close();
          },
        }));
      },
    });
  }

  openTransferToGrantModal(entry) {
    const { store, bridge } = this.ctx;
    const grants = store.state.grants || [];
    if (!grants.length) {
      bridge.notify("还没有科研课题，请先到「科研经费」新建课题", true);
      return;
    }
    let selectedGrantId =
      grants.find((g) => g.id === entry.reimburseGrantId)?.id ||
      grants.find((g) => g.status !== "concluded")?.id ||
      grants[0].id;
    let selectedCatId = "";

    const syncCat = () => {
      const g = grants.find((x) => x.id === selectedGrantId) || grants[0];
      const suggested = suggestGrantCategoryForAccounting(entry, g);
      selectedCatId = suggested?.id || g?.categories?.[0]?.id || "";
    };
    syncCat();

    const paint = (body) => {
      body.innerHTML = "";
      const g = grants.find((x) => x.id === selectedGrantId) || grants[0];
      const cats = g?.categories || [];
      if (!cats.some((c) => c.id === selectedCatId)) syncCat();

      const autoTicks = [];
      if (entry.invoiceReady) autoTicks.push("电子发票/票据");
      if (entry.account === "公务卡") autoTicks.push("公务卡支付凭证");

      body.appendChild(
        el("div", { className: "ch-acc-transfer-summary" }, [
          el("div", { className: "ch-acc-transfer-top" }, [
            el("strong", { text: entry.note || entry.category }),
            el("span", { className: "ch-td-money", text: formatMoney(entry.amount) }),
          ]),
          el("div", { className: "ch-acc-transfer-meta" }, [
            el("span", { className: "ch-soft-tag", text: entry.date }),
            el("span", { className: "ch-soft-tag", text: entry.account }),
            el("span", { className: "ch-soft-tag", text: entry.invoiceReady ? "已有发票 ✓" : "待补发票" }),
            el("span", { className: "ch-soft-tag", text: REIMBURSE_STATUS_META[normalizeReimburseStatus(entry.reimburseStatus)]?.label || "待报销" }),
          ]),
        ])
      );

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "转入目标科研课题" }),
          el("select", {
            className: "ch-input",
            onChange: (e) => {
              selectedGrantId = e.target.value;
              syncCat();
              paint(body);
            },
          }, grants.map((item) =>
            el("option", {
              value: item.id,
              text: `${item.source ? `[${item.source}] ` : ""}${item.name}`,
              selected: item.id === selectedGrantId,
            })
          )),
        ])
      );

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "自动匹配预算科目（可调整）" }),
          el("select", {
            className: "ch-input",
            onChange: (e) => { selectedCatId = e.target.value; },
          }, cats.map((c) => el("option", { value: c.id, text: `${c.name}（预算 ${formatMoney(c.budget)}）`, selected: c.id === selectedCatId }))),
        ])
      );

      body.appendChild(
        el("div", { className: "ch-acc-transfer-hint" }, [
          el("span", {
            text: autoTicks.length
              ? `转入后将自动生成该科目的合规佐证清单，并自动勾选「${autoTicks.join("、")}」；此后在任意一处推进报销状态（待报销→审核中→已报销）都会双向同步。`
              : "转入后将自动生成该科目的合规佐证材料清单；此后在「个人记账」与「科研经费」间修改报销状态将双向同步。",
          }),
        ])
      );
    };

    this.open({
      title: "一键转入科研经费台账",
      width: 480,
      bodyBuilder: paint,
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", {
          className: "ch-btn",
          type: "button",
          text: "转入并留在记账",
          onClick: () => {
            const res = store.transferAccountingEntryToGrant(entry.id, selectedGrantId, selectedCatId);
            if (res.ok) {
              bridge.notify(`已同步至「${res.grant.name.slice(0, 12)} · ${res.categoryName}」✓`);
              this.close();
            } else {
              bridge.notify(res.error || "转入失败", true);
            }
          },
        }));
        foot.appendChild(el("button", {
          className: "ch-btn is-primary",
          type: "button",
          text: "转入并查看经费",
          onClick: () => {
            const res = store.transferAccountingEntryToGrant(entry.id, selectedGrantId, selectedCatId);
            if (res.ok) {
              bridge.notify(`已同步至「${res.grant.name.slice(0, 12)} · ${res.categoryName}」✓`);
              this.close();
              store.setWorkspaceTab("grants");
            } else {
              bridge.notify(res.error || "转入失败", true);
            }
          },
        }));
      },
    });
  }

  openBudgetModal() {
    const { store } = this.ctx;
    let val = store.state.settings.monthlyBudget ?? 5000;
    this.open({
      title: "设置个人记账月度预算",
      width: 380,
      bodyBuilder: (body) => {
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "每月支出预算上限（元）" }),
            el("input", { className: "ch-input is-lg", type: "number", step: "100", min: "0", value: String(val), onInput: (e) => { val = Math.max(0, Number(e.target.value) || 0); } }),
          ])
        );
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", {
          className: "ch-btn is-primary",
          type: "button",
          text: "保存预算",
          onClick: () => {
            store.mutate((s) => { s.settings.monthlyBudget = val; }, "accounting");
            this.close();
          },
        }));
      },
    });
  }

  /* 16. Strategic Milestone Countdown Modal (with real SiYuan doc binding) */
  openMilestoneModal(ms = null) {
    const { store, bridge } = this.ctx;
    const isEdit = Boolean(ms?.id);
    const draft = {
      title: ms?.title || "",
      date: ms?.date || addDaysISO(todayISO(), 30),
      tag: ms?.tag || "节点",
      tone: ms?.tone || "teal",
      docId: ms?.docId || "",
      docTitle: ms?.docTitle || "",
    };
    const tones = [
      { key: "teal", label: "黛青", color: "#2d6454" },
      { key: "indigo", label: "靛蓝", color: "#065279" },
      { key: "amber", label: "琥珀", color: "#c2741b" },
      { key: "rose", label: "朱砂", color: "#b84550" },
    ];
    let docSearchQ = "";
    let docResults = [];

    const paint = (body) => {
      body.innerHTML = "";
      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "节点名称（例如：2027 申博材料准备 / Python 期末归档 / 工行杯初稿）" }),
          el("input", {
            className: "ch-input is-lg",
            type: "text",
            placeholder: "简短醒目的节点名称...",
            value: draft.title,
            onInput: (e) => { draft.title = e.target.value; },
          }),
        ])
      );

      body.appendChild(
        el("div", { className: "ch-field-grid-2" }, [
          el("div", { className: "ch-field" }, [
            el("label", { text: "目标截止日期" }),
            el("input", {
              className: "ch-input",
              type: "date",
              value: draft.date,
              onChange: (e) => { draft.date = e.target.value; },
            }),
          ]),
          el("div", { className: "ch-field" }, [
            el("label", { text: "分类短签" }),
            el("input", {
              className: "ch-input",
              type: "text",
              placeholder: "如：教学 / 竞赛 / 申博 / 科研",
              value: draft.tag,
              onInput: (e) => { draft.tag = e.target.value; },
            }),
          ]),
        ])
      );

      body.appendChild(
        el("div", { className: "ch-field" }, [
          el("label", { text: "胶囊色标" }),
          el("div", { className: "ch-swatch-row" }, tones.map((t) =>
            el("button", {
              className: `ch-adv-chip ${draft.tone === t.key ? "is-active" : ""}`,
              type: "button",
              onClick: () => { draft.tone = t.key; paint(body); },
            }, [
              el("span", { className: "ch-ms-swatch-dot", style: { background: t.color } }),
              el("span", { text: t.label }),
            ])
          )),
        ])
      );

      // SiYuan Doc Linker
      const linkBox = el("div", { className: "ch-field" });
      linkBox.appendChild(el("label", { text: "关联思源文档（绑定后点击总览胶囊直接打开该笔记）" }));
      if (draft.docId) {
        linkBox.appendChild(
          el("div", { className: "ch-ms-bound-bar" }, [
            el("span", { className: "ch-btn-icon-xs", html: ICONS.link }),
            el("span", { className: "ch-ms-bound-title", text: draft.docTitle || draft.docId }),
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "打开",
              onClick: () => bridge.openDoc(draft.docId),
            }),
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "解绑",
              onClick: () => { draft.docId = ""; draft.docTitle = ""; paint(body); },
            }),
          ])
        );
      }
      const resWrap = el("div", { className: "ch-ms-doc-results" });
      const paintRes = () => {
        resWrap.innerHTML = "";
        docResults.slice(0, 6).forEach((d) => {
          resWrap.appendChild(
            el("button", {
              className: "ch-ms-doc-opt",
              type: "button",
              onClick: () => {
                draft.docId = d.docId || d.id;
                draft.docTitle = d.content;
                docResults = [];
                paint(body);
              },
            }, [
              el("span", { className: "ch-ms-doc-opt-title", text: d.content }),
              el("span", { className: "ch-ms-doc-opt-nb", text: d.notebookName || "" }),
            ])
          );
        });
      };
      const searchInp = el("input", {
        className: "ch-input",
        type: "text",
        placeholder: "输入关键词搜索思源笔记并绑定（如：博士、期末、工行杯）...",
        value: docSearchQ,
        onInput: async (e) => {
          docSearchQ = e.target.value;
          docResults = await bridge.searchDocs(docSearchQ, 6);
          paintRes();
        },
        onFocus: async () => {
          if (!docResults.length) {
            docResults = await bridge.searchDocs(docSearchQ, 6);
            paintRes();
          }
        },
      });
      linkBox.appendChild(searchInp);
      linkBox.appendChild(resWrap);
      body.appendChild(linkBox);
    };

    this.open({
      title: isEdit ? "编辑重要节点倒计时" : "新增重要节点倒计时",
      width: 500,
      bodyBuilder: paint,
      footerBuilder: (foot) => {
        if (isEdit) {
          foot.appendChild(el("button", {
            className: "ch-btn is-danger is-left",
            type: "button",
            text: "删除节点",
            onClick: () => { store.deleteMilestone(ms.id); this.close(); },
          }));
        }
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", {
          className: "ch-btn is-primary",
          type: "button",
          text: isEdit ? "保存节点" : "添加到总览",
          onClick: () => {
            if (!draft.title.trim()) { bridge.notify("请填写节点名称", true); return; }
            if (isEdit) store.updateMilestone(ms.id, draft);
            else store.addMilestone(draft);
            this.close();
          },
        }));
      },
    });
  }

  /* 17. Scene Template Quick-Create Modal */
  openSceneTemplateModal(tplKey) {
    const { store, bridge, actions, notebooks } = this.ctx;
    const tpl = SCENE_TEMPLATES.find((t) => t.key === tplKey);
    if (!tpl) {
      actions.openNewDocModal("");
      return;
    }
    if (tpl.action === "literature") {
      actions.openLiteratureModal(null);
      return;
    }
    if (tpl.action === "grant") {
      const firstGrant = store.state.grants?.[0];
      if (firstGrant) actions.openGrantExpenseModal(firstGrant.id, null);
      else store.setWorkspaceTab("grants");
      return;
    }
    if (tpl.action === "blank") {
      actions.openNewDocModal("");
      return;
    }

    const today = todayISO();
    const matchedNb = (notebooks || []).find((n) => tpl.nbMatch && tpl.nbMatch.test(n.name || "")) || (notebooks || [])[0];
    let selectedBox = matchedNb?.id || store.state.settings.defaultNewDocNotebookId || "";
    let title = tpl.defaultTitle ? tpl.defaultTitle(today) : `新建笔记 (${today})`;
    let subDir = "";
    let mdContent = tpl.buildMd ? tpl.buildMd(title, today) : "";
    let userEditedMd = false;

    this.open({
      title: `场景新建 · ${tpl.label}`,
      width: 560,
      bodyBuilder: (body) => {
        const mdArea = el("textarea", {
          className: "ch-textarea ch-tpl-md-preview",
          rows: 9,
          value: mdContent,
          onInput: (e) => { mdContent = e.target.value; userEditedMd = true; },
        });
        body.appendChild(el("p", { className: "ch-hint-text", text: tpl.desc }));
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "文档标题" }),
            el("input", {
              className: "ch-input is-lg",
              type: "text",
              value: title,
              onInput: (e) => {
                title = e.target.value;
                if (!userEditedMd && tpl.buildMd) {
                  mdContent = tpl.buildMd(title.trim() || "未命名文档", today);
                  mdArea.value = mdContent;
                }
              },
            }),
          ])
        );
        body.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "目标笔记本（已自动匹配）" }),
              el("select", {
                className: "ch-input",
                onChange: (e) => { selectedBox = e.target.value; },
              }, (notebooks || []).map((nb) => el("option", { value: nb.id, text: nb.name, selected: nb.id === selectedBox }))),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "可选子目录（留空则放根目录）" }),
              el("input", {
                className: "ch-input",
                type: "text",
                placeholder: "例如：课件讲义",
                value: subDir,
                onInput: (e) => { subDir = e.target.value; },
              }),
            ]),
          ])
        );
        body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "文档模板内容（可直接微调）" }), mdArea]));
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", {
          className: "ch-btn is-primary",
          type: "button",
          text: "创建并打开笔记",
          onClick: async () => {
            const docId = await bridge.createDoc(selectedBox, title, mdContent, { openAfter: true, subDir });
            if (docId) {
              this.close();
              await actions.refreshSiYuanData();
              actions.schedulePostMutationSync?.(950);
            }
          },
        }));
      },
    });
  }

  /* 18. One-Click Daily Digest -> Append to Daily Note Modal */
  async openDailyDigestModal() {
    const { store, bridge, actions } = this.ctx;
    const today = todayISO();
    const dailyBoxId = store.state.settings.dailyNoteNotebookId || "";
    const todayDocs = await bridge.queryTodayModifiedDocs(today, 12, dailyBoxId);

    let reflection = "";
    let customMd = buildDailyDigestMarkdown({ dateISO: today, store, todayDocs, reflection });
    let manualEdited = false;

    const todayEntries = (store.state.accounting?.entries || []).filter((e) => e.date === today);
    const todaySpent = todayEntries.filter((e) => e.type === "expense").reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const doneTodayCount = (store.state.tasks || []).filter(
      (t) => t.status === "done" && t.updatedAt && new Date(t.updatedAt).toISOString().slice(0, 10) === today
    ).length;

    this.open({
      title: `一键复盘写入今日日记 · ${today}`,
      width: 600,
      bodyBuilder: (body) => {
        const mdArea = el("textarea", {
          className: "ch-textarea ch-digest-preview",
          rows: 11,
          value: customMd,
          onInput: (e) => { customMd = e.target.value; manualEdited = true; },
        });

        body.appendChild(
          el("div", { className: "ch-digest-stats" }, [
            el("div", { className: "ch-digest-stat" }, [el("span", { text: "今日完成任务" }), el("strong", { text: `${doneTodayCount} 项` })]),
            el("div", { className: "ch-digest-stat" }, [el("span", { text: "今日记账支出" }), el("strong", { text: formatMoney(todaySpent) })]),
            el("div", { className: "ch-digest-stat" }, [el("span", { text: "今日编辑笔记" }), el("strong", { text: `${todayDocs.length} 篇` })]),
          ])
        );

        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "补充今日一句小结 / 明日最优先一件事（可选）" }),
            el("input", {
              className: "ch-input",
              type: "text",
              placeholder: "例如：明天上午先发完期末测试说明，再推进论文稳健性检验...",
              value: reflection,
              onInput: (e) => {
                reflection = e.target.value;
                if (!manualEdited) {
                  customMd = buildDailyDigestMarkdown({ dateISO: today, store, todayDocs, reflection });
                  mdArea.value = customMd;
                }
              },
            }),
          ])
        );

        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "将追加写入「Daily Note」的内容预览（不会覆盖已有日记）" }),
            mdArea,
          ])
        );
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", {
          className: "ch-btn is-primary",
          type: "button",
          text: "追加写入今日日记并打开",
          onClick: async () => {
            const docId = await bridge.appendToDailyNote(dailyBoxId, today, customMd, {
              openAfter: true,
              onBoundNotebook: (nbId) => store.mutate((s) => { s.settings.dailyNoteNotebookId = nbId; }, "settings"),
            });
            if (docId) {
              this.close();
              await actions.refreshSiYuanData();
              actions.schedulePostMutationSync?.(950);
            }
          },
        }));
      },
    });
  }

  /* 19. Confirm Delete SiYuan Document Modal (safe, reversible via SiYuan history) */
  openDeleteDocConfirmModal(doc, { notebookName = "", childCount = 0, onDeleted } = {}) {
    const { store, bridge } = this.ctx;
    if (!doc?.id) return;
    let deleting = false;
    const loc = [notebookName || doc.notebookName, String(doc.hpath || "").replace(/^\/+/, "")].filter(Boolean).join(" / ");

    this.open({
      title: "确认删除思源文档",
      width: 440,
      bodyBuilder: (body) => {
        body.appendChild(
          el("p", {
            className: "ch-confirm-doc-title",
            text: `确定要删除文档「${doc.content || "未命名文档"}」吗？`,
          })
        );
        if (loc) {
          body.appendChild(el("div", { className: "ch-confirm-doc-path", text: `路径：${loc}` }));
        }
        if (childCount > 0) {
          body.appendChild(
            el("div", {
              className: "ch-overview-alert is-compact is-warn",
              text: `注意：该文档下包含 ${childCount} 篇子文档，删除后会连同下级文档一并移除。`,
            })
          );
        }
        body.appendChild(
          el("p", {
            className: "ch-hint-text",
            text: "删除操作会同步到思源笔记；若误删，可在思源「设置 → 关于 → 数据历史」中恢复。",
          })
        );
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", {
          className: "ch-btn is-danger",
          type: "button",
          text: "确认删除",
          onClick: async (e) => {
            if (deleting) return;
            const btn = e.currentTarget;
            deleting = true;
            btn.disabled = true;
            btn.textContent = "删除中...";
            try {
              const ok = await bridge.removeDoc(doc);
              if (ok) {
                if ((store.state.pinnedDocs || []).some((p) => p.id === doc.id)) {
                  store.mutate((s) => {
                    s.pinnedDocs = (s.pinnedDocs || []).filter((p) => p.id !== doc.id);
                  }, "bookmarks");
                }
                this.close();
                if (onDeleted) await onDeleted();
              } else {
                btn.textContent = "确认删除";
              }
            } finally {
              deleting = false;
              btn.disabled = false;
            }
          },
        }));
      },
    });
  }

  /* 20. WeChat Official Account Direct Draft API Config Modal */
  openWeChatConfigModal() {
    const { store, wechat, bridge } = this.ctx;
    const cur = store.state.creator?.wechatApi || {};
    const draft = {
      appId: cur.appId || "",
      appSecret: cur.appSecret || "",
    };
    let testing = false;

    this.open({
      title: "微信公众号草稿箱直推配置",
      width: 520,
      bodyBuilder: (body) => {
        const statusBox = el("div", { className: "ch-wx-status-box is-hidden" });

        body.appendChild(
          el("p", {
            className: "ch-hint-text",
            text: "配置后支持在内容工坊直接推送「公众号贴图号 / 图片消息 (newspic)」及「公众号长图文 (news)」至你的公众号草稿箱。凭证仅保存在本地思源插件数据中，经由思源内置代理直连微信官方接口。",
          })
        );

        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "开发者 ID (AppID)" }),
            el("input", {
              className: "ch-input",
              type: "text",
              placeholder: "请输入微信公众号 18 位 AppID（以 wx 开头）",
              value: draft.appId,
              onInput: (e) => { draft.appId = e.target.value.trim(); },
            }),
          ])
        );

        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "开发者密码 (AppSecret)" }),
            el("input", {
              className: "ch-input",
              type: "password",
              placeholder: "32 位开发者密钥（仅本地保存）",
              value: draft.appSecret,
              onInput: (e) => { draft.appSecret = e.target.value.trim(); },
            }),
          ])
        );

        const paintStatus = (res) => {
          statusBox.className = `ch-wx-status-box ${res.ok ? "is-ok" : "is-err"}`;
          statusBox.innerHTML = "";
          statusBox.appendChild(el("div", { text: res.message }));
          if (res.ip) {
            statusBox.appendChild(
              el("div", { className: "ch-wx-ip-row" }, [
                el("span", { text: `检测到本机公网 IP：${res.ip}` }),
                el("button", {
                  className: "ch-mini-text-btn is-accent",
                  type: "button",
                  text: "复制 IP",
                  onClick: async () => {
                    try {
                      await navigator.clipboard.writeText(res.ip);
                      bridge.notify(`已复制 IP：${res.ip}`);
                    } catch {
                      bridge.notify("复制失败", true);
                    }
                  },
                }),
              ])
            );
          }
        };

        body.appendChild(
          el("div", { className: "ch-data-actions" }, [
            el("button", {
              className: "ch-btn",
              type: "button",
              text: "测试连接 & 检测白名单 IP",
              onClick: async (e) => {
                if (testing) return;
                testing = true;
                const btn = e.currentTarget;
                btn.textContent = "检测中...";
                const res = await wechat.testConnection(draft.appId, draft.appSecret);
                testing = false;
                btn.textContent = "测试连接 & 检测白名单 IP";
                paintStatus(res);
              },
            }),
          ])
        );
        body.appendChild(statusBox);

        body.appendChild(
          el("div", { className: "ch-wx-guide-box" }, [
            el("strong", { text: "3 步开通指南（微信开发者平台新版路径）：" }),
            el("ol", { className: "ch-wx-guide-list" }, [
              el("li", { text: "微信扫码登录新版 developers.weixin.qq.com/platform → 我的业务 → 公众号 →「基础信息 → 开发密钥」，查看 AppID 与 API IP 白名单。" }),
              el("li", { text: "若你已有正在使用的 AppSecret 请直接粘贴，切勿随意点「重置」以免影响你其他发文工具；点击上方「测试连接」如遇 40164 会自动提取公网 IP。" }),
              el("li", { text: "保存后即可在内容工坊一键推送「公众号贴图号 / 图片消息 (newspic)」或「公众号长图文 (news)」至草稿箱。" }),
            ]),
          ])
        );
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
        foot.appendChild(el("button", {
          className: "ch-btn is-primary",
          type: "button",
          text: "保存配置",
          onClick: () => {
            store.updateCreatorSettings({
              wechatApi: { appId: draft.appId, appSecret: draft.appSecret },
            });
            bridge.notify("已保存微信公众号后台配置 ✓");
            this.close();
          },
        }));
      },
    });
  }

  /* ===== One-Click Smart Organize Notes into Notebooks / Subfolders Modal ===== */
  openOrganizeDocsModal({ notebook, docs = [], currentHpath = "", onOrganized } = {}) {
    const { bridge, ai, actions } = this.ctx;
    const targetDocs = (docs || []).filter((d) => d && d.id);
    if (!targetDocs.length) {
      bridge.notify("当前目录暂无可归类的笔记", true);
      return;
    }

    let mode = "notebook"; // "notebook" | "folder"
    let loading = true;
    let running = false;
    let sourceTag = "local";
    let groups = []; // [{ id, name, enabled, docs: [] }]

    let bodyHost = null;
    let footHost = null;

    const repaint = () => {
      if (!bodyHost || !footHost) return;
      bodyHost.innerHTML = "";
      footHost.innerHTML = "";

      // Mode selector cards
      bodyHost.appendChild(
        el("div", { className: "ch-org-mode-grid" }, [
          el("button", {
            className: `ch-org-mode-card ${mode === "notebook" ? "is-active" : ""}`,
            type: "button",
            onClick: () => { mode = "notebook"; repaint(); },
          }, [
            el("strong", { text: "归类为独立笔记本（推荐）" }),
            el("small", { text: "每组自动新建一个思源本子（同名复用），并把组内笔记移入其中" }),
          ]),
          el("button", {
            className: `ch-org-mode-card ${mode === "folder" ? "is-active" : ""}`,
            type: "button",
            onClick: () => { mode = "folder"; repaint(); },
          }, [
            el("strong", { text: `归类为「${notebook?.name || "当前本子"}」内文件夹` }),
            el("small", { text: "留在当前本子里，每组建一个合集父文档，把笔记移作子文档" }),
          ]),
        ])
      );

      if (loading) {
        bodyHost.appendChild(
          el("div", { className: "ch-card-empty", text: `正在分析「${notebook?.name || "当前目录"}」中的 ${targetDocs.length} 篇笔记，生成归类方案...` })
        );
      } else {
        bodyHost.appendChild(
          el("div", { className: "ch-org-toolbar" }, [
            el("span", {
              className: "ch-hint-text",
              text: `${sourceTag === "ai" ? "✨ AI 语义归类" : "⚡ 本地智能归类"} · 共建议 ${groups.length} 组（可改名、勾选或调整单篇归属，确认前不会改动任何文件）`,
            }),
            el("button", {
              className: "ch-mini-text-btn is-accent",
              type: "button",
              text: "+ 新增分组",
              onClick: () => {
                groups.push({ id: uid("grp"), name: `新分类 ${groups.length + 1}`, enabled: true, docs: [] });
                repaint();
              },
            }),
          ])
        );

        const listEl = el("div", { className: "ch-org-groups-list" });
        groups.forEach((grp) => {
          const card = el("div", { className: `ch-org-group-card ${grp.enabled ? "" : "is-muted"}` });
          card.appendChild(
            el("div", { className: "ch-org-group-head" }, [
              el("input", {
                type: "checkbox",
                checked: grp.enabled,
                onChange: (e) => { grp.enabled = e.target.checked; repaint(); },
              }),
              el("input", {
                className: "ch-input ch-org-group-name",
                type: "text",
                value: grp.name,
                placeholder: mode === "notebook" ? "新笔记本名称..." : "文件夹名称...",
                onInput: (e) => { grp.name = e.target.value; },
              }),
              el("span", { className: "ch-soft-tag", text: `${grp.docs.length} 篇` }),
              groups.length > 1 && grp.docs.length === 0
                ? el("button", {
                    className: "ch-mini-text-btn is-danger-hover",
                    type: "button",
                    text: "删空组",
                    onClick: () => { groups = groups.filter((g) => g.id !== grp.id); repaint(); },
                  })
                : null,
            ])
          );

          if (grp.docs.length) {
            card.appendChild(
              el("div", { className: "ch-org-doc-list" }, grp.docs.map((doc) =>
                el("div", { className: "ch-org-doc-item" }, [
                  el("span", { className: "ch-org-doc-title", text: doc.content }),
                  el("select", {
                    className: "ch-input ch-org-doc-move",
                    title: "调整这篇笔记到其他分组",
                    onChange: (e) => {
                      const nextId = e.target.value;
                      if (nextId === "__skip__") {
                        grp.docs = grp.docs.filter((d) => d.id !== doc.id);
                      } else if (nextId && nextId !== grp.id) {
                        const dest = groups.find((g) => g.id === nextId);
                        if (dest) {
                          grp.docs = grp.docs.filter((d) => d.id !== doc.id);
                          dest.docs.push(doc);
                          dest.enabled = true;
                        }
                      }
                      repaint();
                    },
                  }, [
                    ...groups.map((g) => el("option", { value: g.id, text: `→ ${g.name || "未命名"}`, selected: g.id === grp.id })),
                    el("option", { value: "__skip__", text: "暂不移动（留在原处）" }),
                  ]),
                ])
              ))
            );
          } else {
            card.appendChild(el("div", { className: "ch-org-empty-tip", text: "暂无笔记（可从上方其他分组下拉调入）" }));
          }

          listEl.appendChild(card);
        });
        bodyHost.appendChild(listEl);
      }

      const activeGroups = groups.filter((g) => g.enabled && g.name.trim() && g.docs.length > 0);
      const totalMove = activeGroups.reduce((sum, g) => sum + g.docs.length, 0);

      footHost.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.close() }));
      footHost.appendChild(
        el("button", {
          className: "ch-btn is-primary",
          type: "button",
          disabled: loading || running || totalMove === 0,
          text: running
            ? "正在归类整理..."
            : `确认整理（${activeGroups.length} ${mode === "notebook" ? "个本子" : "个文件夹"} · ${totalMove} 篇笔记）`,
          onClick: async () => {
            if (running || totalMove === 0) return;
            running = true;
            repaint();
            const res = await bridge.organizeDocGroups(notebook?.id, activeGroups, { mode, currentHpath });
            running = false;
            bridge.notify(res.message, !res.ok);
            if (res.ok) {
              this.close();
              if (onOrganized) await onOrganized(res);
              else await actions.refreshSiYuanData();
            } else {
              repaint();
            }
          },
        })
      );
    };

    this.open({
      title: `一键归类整理 · ${notebook?.name || "当前目录"} (${targetDocs.length} 篇)`,
      width: 720,
      bodyBuilder: (body) => { bodyHost = body; },
      footerBuilder: (foot) => { footHost = foot; },
    });

    repaint();
    ai.suggestDocClusters(targetDocs, notebook?.name || "").then((res) => {
      sourceTag = res?.source || "local";
      groups = (res?.groups || []).map((g) => ({
        id: uid("grp"),
        name: g.name,
        enabled: true,
        docs: [...(g.docs || [])],
      }));
      loading = false;
      repaint();
    });
  }
}
