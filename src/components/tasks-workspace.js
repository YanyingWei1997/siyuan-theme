/* Tasks Workspace Card: Kanban Board (4 pastel columns + drag-drop) & Agenda Date List */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import {
  todayISO,
  diffDaysISO,
  formatRelativeDateZh,
  isTaskOverdue,
  isTaskToday,
  isTaskUnscheduled,
  getEffectiveTaskDate,
} from "../utils/date.js";

const KANBAN_COLUMNS = [
  { key: "open", label: "待办", sub: "Open", tone: "open" },
  { key: "in_progress", label: "进行中", sub: "In progress", tone: "progress" },
  { key: "done", label: "已完成", sub: "Done", tone: "done" },
  { key: "none", label: "未分类", sub: "None", tone: "none" },
];

const PRIORITY_RANK = { high: 0, medium: 1, low: 2, none: 3 };
const STATUS_LABELS = { open: "待办", in_progress: "进行中", done: "已完成", none: "未分类" };

export class TasksWorkspaceComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.filterPanelOpen = false;
    this.moreMenuOpen = false;
    this.viewMenuOpen = false;
    this.dragTaskId = null;
    this.colSortDesc = {};
    this.quickInputVal = "";
    this.aiParsing = false;
    this.pendingBatch = null; // { source, items: [{ ...task, keep: true }] }
    this.batchSelectMode = false;
    this.selectedTaskIds = new Set();
    this.lastDeletedTasks = [];
  }

  deleteTasksWithUndo(taskList = [], container = null) {
    const { store, bridge } = this.ctx;
    const valid = (taskList || []).filter((t) => t && t.id);
    if (!valid.length) return;
    this.lastDeletedTasks = valid.map((t) => ({ ...t }));
    const idSet = new Set(valid.map((t) => t.id));
    valid.forEach((t) => this.selectedTaskIds.delete(t.id));
    store.mutate((s) => {
      s.tasks = (s.tasks || []).filter((t) => !idSet.has(t.id));
      if (idSet.has(s.focus.taskId)) {
        s.focus.taskId = s.tasks.find((t) => t.status !== "done")?.id || "";
        s.focus.running = false;
      }
    }, "tasks");
    bridge.notify(valid.length === 1 ? `已删除任务「${valid[0].title}」（可点顶部撤销）` : `已批量删除 ${valid.length} 项任务（可点顶部撤销）`);
    if (container && container.isConnected) this.render(container);
  }

  undoLastDelete(container = null) {
    const { store, bridge } = this.ctx;
    if (!this.lastDeletedTasks.length) return;
    const restored = this.lastDeletedTasks.map((t) => ({ ...t, updatedAt: Date.now() }));
    this.lastDeletedTasks = [];
    store.mutate((s) => {
      const existing = new Set((s.tasks || []).map((t) => t.id));
      for (let i = restored.length - 1; i >= 0; i--) {
        if (!existing.has(restored[i].id)) s.tasks.unshift(restored[i]);
      }
    }, "tasks");
    bridge.notify(`已撤销并恢复 ${restored.length} 项任务 ✓`);
    if (container && container.isConnected) this.render(container);
  }

  matchesBaseFilters(task, ui) {
    const { store } = this.ctx;
    if (ui.projectFilter && ui.projectFilter !== "all") {
      if (ui.projectFilter === "__none__") {
        if (task.projectId) return false;
      } else if (task.projectId !== ui.projectFilter) {
        return false;
      }
    }
    if (ui.categoryFilter && ui.categoryFilter !== "all") {
      const cat = store.resolveTaskCategory(task);
      if (ui.categoryFilter === "__none__") {
        if (cat) return false;
      } else if (!cat || cat.id !== ui.categoryFilter) {
        return false;
      }
    }
    if (ui.priorityFilter && ui.priorityFilter !== "all") {
      if ((task.priority || "none") !== ui.priorityFilter) return false;
    }
    if (ui.searchQuery && ui.searchQuery.trim()) {
      const q = ui.searchQuery.trim().toLowerCase();
      const proj = store.getProjectById(task.projectId);
      const hay = `${task.title} ${proj?.name || ""} ${task.notes || ""} ${task.docTitle || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  applyFocusFilter(tasks, focusKey, showCompleted) {
    const today = todayISO();
    return tasks.filter((t) => {
      if (!showCompleted && t.status === "done" && focusKey !== "all") return false;
      if (!showCompleted && t.status === "done") return false;
      if (focusKey === "todo") return t.status !== "done";
      if (focusKey === "today") return isTaskToday(t, today);
      if (focusKey === "overdue") return isTaskOverdue(t, today);
      if (focusKey === "unscheduled") return isTaskUnscheduled(t);
      return true;
    });
  }

  sortTasks(list, sortBy = "smart", desc = false) {
    const arr = [...list];
    arr.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "priority") {
        cmp = (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3);
      } else if (sortBy === "due") {
        const da = a.dueDate || "9999-99-99";
        const db = b.dueDate || "9999-99-99";
        cmp = da.localeCompare(db);
      } else if (sortBy === "updated") {
        cmp = (b.updatedAt || 0) - (a.updatedAt || 0);
      } else {
        // smart: overdue/soonest effective date first, then priority
        const da = getEffectiveTaskDate(a) || "9999-99-99";
        const db = getEffectiveTaskDate(b) || "9999-99-99";
        cmp = da.localeCompare(db) || (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3);
      }
      return desc ? -cmp : cmp;
    });
    return arr;
  }

  render(container) {
    const { store, actions, bridge } = this.ctx;
    const ui = store.state.tasksUI;
    const allTasks = store.state.tasks;
    const today = todayISO();

    const baseFiltered = allTasks.filter((t) => this.matchesBaseFilters(t, ui));
    const counts = {
      all: baseFiltered.filter((t) => ui.showCompleted || t.status !== "done").length,
      todo: baseFiltered.filter((t) => t.status !== "done").length,
      today: baseFiltered.filter((t) => isTaskToday(t, today)).length,
      overdue: baseFiltered.filter((t) => isTaskOverdue(t, today)).length,
      unscheduled: baseFiltered.filter((t) => isTaskUnscheduled(t)).length,
    };

    const visibleTasks = this.sortTasks(
      this.applyFocusFilter(baseFiltered, ui.focusFilter, ui.showCompleted),
      ui.sortBy
    );

    container.innerHTML = "";

    /* Header */
    const header = el("div", { className: "ch-card-head ch-tasks-head" });
    const titleGroup = el("div", { className: "ch-card-title-group" }, [
      el("span", { className: "ch-card-accent-bar" }),
      el("span", { className: "ch-card-title", text: "任务工作区" }),
      el("span", { className: "ch-card-count", text: `${visibleTasks.length} 项` }),
    ]);

    const headTools = el("div", { className: "ch-tasks-head-tools" });

    // Saved view switcher
    const viewWrap = el("div", { className: "ch-pop-anchor" }, [
      el("button", {
        className: "ch-pill-select-btn",
        type: "button",
        onClick: (e) => {
          e.stopPropagation();
          this.viewMenuOpen = !this.viewMenuOpen;
          this.moreMenuOpen = false;
          this.render(container);
        },
      }, [
        el("span", { className: "ch-btn-icon-sm", html: ICONS.kanban }),
        el("span", { text: ui.activeViewName || "默认" }),
        el("span", { className: "ch-btn-icon-xs", html: ICONS.chevronDown }),
      ]),
    ]);
    if (this.viewMenuOpen) {
      const pop = el("div", { className: "ch-dropdown-menu", onClick: (e) => e.stopPropagation() });
      (ui.savedViews || []).forEach((v) => {
        pop.appendChild(
          el("button", {
            className: `ch-dropdown-item ${ui.activeViewName === v.name ? "is-active" : ""}`,
            type: "button",
            text: v.name,
            onClick: () => {
              this.viewMenuOpen = false;
              store.mutate((s) => {
                s.tasksUI.activeViewName = v.name;
                s.tasksUI.focusFilter = v.focusFilter || "all";
                s.tasksUI.categoryFilter = v.categoryFilter || "all";
                s.tasksUI.projectFilter = v.projectFilter || "all";
                s.tasksUI.priorityFilter = v.priorityFilter || "all";
                s.tasksUI.showCompleted = v.showCompleted ?? true;
              }, "tasks");
            },
          })
        );
      });
      pop.appendChild(el("div", { className: "ch-popover-sep" }));
      pop.appendChild(
        el("button", {
          className: "ch-dropdown-item",
          type: "button",
          text: "+ 保存当前筛选为视图",
          onClick: () => {
            this.viewMenuOpen = false;
            actions.saveCurrentTaskView();
          },
        })
      );
      viewWrap.appendChild(pop);
    }
    headTools.appendChild(viewWrap);

    // Batch Select & Delete toggle button (easy bulk cleanup!)
    headTools.appendChild(
      el("button", {
        className: `ch-filter-pill-btn ${this.batchSelectMode ? "is-active" : ""}`,
        type: "button",
        title: "多选任务以批量删除或批量标为完成",
        text: this.batchSelectMode ? "退出多选" : "批量管理",
        onClick: () => {
          this.batchSelectMode = !this.batchSelectMode;
          if (!this.batchSelectMode) this.selectedTaskIds.clear();
          this.render(container);
        },
      })
    );

    // Quick add task button
    headTools.appendChild(
      el("button", {
        className: "ch-tool-sq-btn",
        type: "button",
        title: "新建任务",
        html: ICONS.plus,
        onClick: () => actions.openTaskEditor(null),
      })
    );

    // More menu
    const moreWrap = el("div", { className: "ch-pop-anchor" }, [
      el("button", {
        className: "ch-tool-sq-btn",
        type: "button",
        title: "更多任务操作",
        html: ICONS.more,
        onClick: (e) => {
          e.stopPropagation();
          this.moreMenuOpen = !this.moreMenuOpen;
          this.viewMenuOpen = false;
          this.render(container);
        },
      }),
    ]);
    if (this.moreMenuOpen) {
      moreWrap.appendChild(
        el("div", { className: "ch-dropdown-menu", onClick: (e) => e.stopPropagation() }, [
          el("button", {
            className: "ch-dropdown-item",
            type: "button",
            text: "扫描导入思源笔记里的 - [ ] 待办",
            onClick: () => {
              this.moreMenuOpen = false;
              actions.openSiYuanTodoScanner();
            },
          }),
          el("button", {
            className: "ch-dropdown-item",
            type: "button",
            text: "管理分类标签",
            onClick: () => {
              this.moreMenuOpen = false;
              actions.openSettingsModal("categories");
            },
          }),
          el("button", {
            className: "ch-dropdown-item",
            type: "button",
            text: "一键清理所有已完成任务",
            onClick: () => {
              this.moreMenuOpen = false;
              const doneTasks = (store.state.tasks || []).filter((t) => t.status === "done");
              if (!doneTasks.length) {
                bridge.notify("当前没有已完成的任务");
                return;
              }
              this.deleteTasksWithUndo(doneTasks, container);
            },
          }),
          el("button", {
            className: "ch-dropdown-item",
            type: "button",
            text: "清除全部筛选条件",
            onClick: () => {
              this.moreMenuOpen = false;
              store.mutate((s) => {
                s.tasksUI.focusFilter = "all";
                s.tasksUI.categoryFilter = "all";
                s.tasksUI.projectFilter = "all";
                s.tasksUI.priorityFilter = "all";
                s.tasksUI.searchQuery = "";
                s.tasksUI.showCompleted = true;
              }, "tasks");
            },
          }),
        ])
      );
    }
    headTools.appendChild(moreWrap);

    header.appendChild(titleGroup);
    header.appendChild(headTools);
    container.appendChild(header);

    /* Quick Multi-Task AI Parse Strip (supports single sentence OR pasted multi-line/numbered lists!) */
    let quickInp;
    const runQuickParse = async ({ forcePreview = false } = {}) => {
      if (this.aiParsing) return;
      const txt = (this.quickInputVal || "").trim();
      if (!txt) { quickInp?.focus(); return; }
      this.aiParsing = true;
      this.render(container);
      try {
        const res = await this.ctx.ai.parseTasksBatch(txt);
        const parsedItems = (res?.items || (res?.data ? [res.data] : [])).filter((x) => x && x.title);
        if (!parsedItems.length) {
          bridge.notify("未识别出有效待办任务，请换个写法试试", true);
          return;
        }
        // Single clean task (when not forcing preview) -> add straight away; multi-task (>=2) -> open review tray!
        if (!forcePreview && parsedItems.length === 1) {
          const t = parsedItems[0];
          store.addTask(t);
          this.quickInputVal = "";
          this.pendingBatch = null;
          bridge.notify(
            `${res.source === "ai" ? "✨ AI" : "⚡"} 已添加：${t.title}${t.dueDate ? `（截止 ${t.dueDate}）` : ""}`
          );
        } else {
          this.pendingBatch = {
            source: res.source || "local",
            items: parsedItems.map((it) => ({ ...it, keep: true })),
          };
          bridge.notify(
            `${res.source === "ai" ? "✨ AI" : "⚡"} 已拆解出 ${parsedItems.length} 项待办，请核对勾选后一键入库`
          );
        }
      } finally {
        this.aiParsing = false;
        this.render(container);
      }
    };

    const lineCnt = Math.min(4, Math.max(1, String(this.quickInputVal || "").split("\n").length));
    quickInp = el("textarea", {
      className: "ch-input ch-qe-ai-input ch-task-quick-textarea",
      rows: lineCnt,
      placeholder: "输入单条或直接粘贴多条待办 / 群通知（如「1. 明天交咨政报告高优  2. 周五前整理期末名单  3. 下周二报销发票」），多条自动进入核对清单...",
      value: this.quickInputVal,
      onInput: (e) => {
        this.quickInputVal = e.target.value;
        const rows = Math.min(5, Math.max(1, e.target.value.split("\n").length));
        e.target.rows = rows;
      },
      onKeydown: (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          const isMultiLine = this.quickInputVal.includes("\n");
          if (e.metaKey || e.ctrlKey || (!e.shiftKey && !isMultiLine)) {
            e.preventDefault();
            runQuickParse({ forcePreview: false });
          }
        }
      },
    });
    container.appendChild(
      el("div", { className: "ch-task-quick-bar" }, [
        quickInp,
        el("div", { className: "ch-task-quick-acts" }, [
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            disabled: this.aiParsing,
            title: "先拆解并预览确认，勾选修改后再写入待办看板",
            text: "拆解预览",
            onClick: () => runQuickParse({ forcePreview: true }),
          }),
          el("button", {
            className: "ch-gantt-btn is-primary",
            type: "button",
            disabled: this.aiParsing,
            onClick: () => runQuickParse({ forcePreview: false }),
          }, [
            el("span", { className: "ch-btn-icon-sm", html: ICONS.sparkles }),
            el("span", { text: this.aiParsing ? "AI 拆解中..." : "AI 智能添加" }),
          ]),
        ]),
      ])
    );

    /* Inline Undo Strip right after deleting any task(s) */
    if (this.lastDeletedTasks.length) {
      const undoTxt = this.lastDeletedTasks.length === 1
        ? `已删除任务「${this.lastDeletedTasks[0].title}」`
        : `已删除 ${this.lastDeletedTasks.length} 项任务`;
      container.appendChild(
        el("div", { className: "ch-task-undo-bar" }, [
          el("span", { text: undoTxt }),
          el("div", { className: "ch-task-undo-acts" }, [
            el("button", {
              className: "ch-mini-text-btn is-accent",
              type: "button",
              text: "撤销删除",
              onClick: () => this.undoLastDelete(container),
            }),
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "关闭",
              onClick: () => {
                this.lastDeletedTasks = [];
                this.render(container);
              },
            }),
          ]),
        ])
      );
    }

    /* Inline Multi-Task AI Review Tray (prevents garbled/unwanted tasks from ever polluting the board!) */
    if (this.pendingBatch && this.pendingBatch.items?.length) {
      const items = this.pendingBatch.items;
      const keptCount = items.filter((it) => it.keep !== false && it.title?.trim()).length;
      const cats = store.state.categories || [];
      const activeProjs = (store.state.projects || []).filter((p) => p.status !== "archived");

      container.appendChild(
        el("div", { className: "ch-task-batch-review" }, [
          el("div", { className: "ch-task-br-head" }, [
            el("div", { className: "ch-task-br-title" }, [
              el("span", {
                className: "ch-ai-source-tag",
                text: this.pendingBatch.source === "ai" ? "✨ AI 多条拆解" : "⚡ 本地拆解",
              }),
              el("strong", { text: `共拆出 ${items.length} 项待办（可先改标题/日期/删错条，再一键写入）` }),
            ]),
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "取消",
              onClick: () => {
                this.pendingBatch = null;
                this.render(container);
              },
            }),
          ]),
          el("div", { className: "ch-task-br-list" }, items.map((it, idx) =>
            el("div", { className: `ch-task-br-row ${it.keep === false ? "is-skipped" : ""}` }, [
              el("input", {
                className: "ch-cr-outline-chk",
                type: "checkbox",
                checked: it.keep !== false,
                onChange: (e) => {
                  it.keep = e.target.checked;
                  this.render(container);
                },
              }),
              el("input", {
                className: "ch-input ch-task-br-inp",
                type: "text",
                placeholder: "任务标题...",
                value: it.title || "",
                onInput: (e) => { it.title = e.target.value; },
              }),
              el("input", {
                className: "ch-input ch-task-br-date",
                type: "date",
                title: "截止日期",
                value: it.dueDate || "",
                onChange: (e) => {
                  it.dueDate = e.target.value;
                  if (it.dueDate && !it.scheduledDate) it.scheduledDate = today;
                },
              }),
              el("select", {
                className: "ch-input ch-task-br-sel",
                title: "优先级",
                onChange: (e) => { it.priority = e.target.value; },
              }, [
                ["high", "高优"],
                ["medium", "中优"],
                ["low", "低优"],
                ["none", "无"],
              ].map(([k, l]) => el("option", { value: k, text: l, selected: (it.priority || "medium") === k }))),
              el("select", {
                className: "ch-input ch-task-br-sel",
                title: "分类",
                onChange: (e) => { it.categoryId = e.target.value; },
              }, [
                el("option", { value: "", text: "未分类", selected: !it.categoryId }),
                ...cats.map((c) => el("option", { value: c.id, text: c.name, selected: it.categoryId === c.id })),
              ]),
              activeProjs.length
                ? el("select", {
                    className: "ch-input ch-task-br-sel",
                    title: "所属项目",
                    onChange: (e) => { it.projectId = e.target.value; },
                  }, [
                    el("option", { value: "", text: "无项目", selected: !it.projectId }),
                    ...activeProjs.map((p) => el("option", { value: p.id, text: p.name, selected: it.projectId === p.id })),
                  ])
                : null,
              el("button", {
                className: "ch-task-act-btn is-danger",
                type: "button",
                title: "移除此条",
                html: ICONS.trash,
                onClick: () => {
                  items.splice(idx, 1);
                  if (!items.length) this.pendingBatch = null;
                  this.render(container);
                },
              }),
            ])
          )),
          el("div", { className: "ch-task-br-foot" }, [
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "+ 手动补一条",
              onClick: () => {
                items.push({ title: "", priority: "medium", dueDate: "", scheduledDate: "", categoryId: "", projectId: "", notes: "", keep: true });
                this.render(container);
              },
            }),
            el("button", {
              className: "ch-gantt-btn is-primary",
              type: "button",
              disabled: keptCount === 0,
              text: `✓ 确认写入已选（${keptCount} 项）`,
              onClick: () => {
                const toAdd = items.filter((x) => x.keep !== false && String(x.title || "").trim());
                toAdd.forEach((x) => {
                  const { keep, ...clean } = x;
                  store.addTask({ ...clean, title: String(clean.title).trim() });
                });
                this.pendingBatch = null;
                this.quickInputVal = "";
                bridge.notify(`已成功添加 ${toAdd.length} 项待办任务 ✓`);
                this.render(container);
              },
            }),
          ]),
        ])
      );
    }

    /* Batch Select Action Strip */
    if (this.batchSelectMode) {
      const selCount = this.selectedTaskIds.size;
      const doneCount = (store.state.tasks || []).filter((t) => t.status === "done").length;
      container.appendChild(
        el("div", { className: "ch-task-batch-bar" }, [
          el("span", { className: "ch-task-batch-info", text: `批量管理模式 · 已勾选 ${selCount} 项` }),
          el("div", { className: "ch-task-batch-acts" }, [
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "全选当前",
              onClick: () => {
                visibleTasks.forEach((t) => this.selectedTaskIds.add(t.id));
                this.render(container);
              },
            }),
            selCount > 0
              ? el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: "清空勾选",
                  onClick: () => {
                    this.selectedTaskIds.clear();
                    this.render(container);
                  },
                })
              : null,
            selCount > 0
              ? el("button", {
                  className: "ch-mini-text-btn is-accent",
                  type: "button",
                  text: `批量完成 (${selCount})`,
                  onClick: () => {
                    const ids = new Set(this.selectedTaskIds);
                    store.mutate((s) => {
                      s.tasks.forEach((t) => {
                        if (ids.has(t.id)) { t.status = "done"; t.updatedAt = Date.now(); }
                      });
                    }, "tasks");
                    this.selectedTaskIds.clear();
                    bridge.notify(`已批量完成 ${ids.size} 项任务 ✓`);
                  },
                })
              : null,
            selCount > 0
              ? el("button", {
                  className: "ch-mini-text-btn is-danger-hover",
                  type: "button",
                  text: `批量删除 (${selCount})`,
                  onClick: () => {
                    const toDel = (store.state.tasks || []).filter((t) => this.selectedTaskIds.has(t.id));
                    this.deleteTasksWithUndo(toDel, container);
                  },
                })
              : null,
            doneCount > 0
              ? el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: `清理已完成 (${doneCount})`,
                  onClick: () => {
                    const doneTasks = (store.state.tasks || []).filter((t) => t.status === "done");
                    this.deleteTasksWithUndo(doneTasks, container);
                  },
                })
              : null,
          ]),
        ])
      );
    }

    /* Filter Row 1 */
    const filterRow1 = el("div", { className: "ch-tasks-filter-row" });

    const leftControls = el("div", { className: "ch-tasks-filter-left" });

    // Category select
    const catSelect = el("select", {
      className: "ch-filter-select",
      "aria-label": "按分类筛选",
      onChange: (e) => {
        store.mutate((s) => { s.tasksUI.categoryFilter = e.target.value; }, "tasks");
      },
    }, [
      el("option", { value: "all", text: "分类：全部", selected: ui.categoryFilter === "all" }),
      ...store.state.categories.map((c) =>
        el("option", { value: c.id, text: `分类：${c.name}`, selected: ui.categoryFilter === c.id })
      ),
      el("option", { value: "__none__", text: "分类：未分配", selected: ui.categoryFilter === "__none__" }),
    ]);
    leftControls.appendChild(catSelect);

    // Project select
    const projSelect = el("select", {
      className: "ch-filter-select",
      "aria-label": "按项目筛选",
      onChange: (e) => {
        store.mutate((s) => { s.tasksUI.projectFilter = e.target.value; }, "tasks");
      },
    }, [
      el("option", { value: "all", text: "项目：全部", selected: ui.projectFilter === "all" }),
      ...store.state.projects.filter((p) => p.status !== "archived").map((p) =>
        el("option", { value: p.id, text: `项目：${p.name}`, selected: ui.projectFilter === p.id })
      ),
      el("option", { value: "__none__", text: "项目：无所属项目", selected: ui.projectFilter === "__none__" }),
    ]);
    leftControls.appendChild(projSelect);

    // Search input
    const searchWrap = el("div", { className: "ch-inline-search" }, [
      el("span", { className: "ch-inline-search-icon", html: ICONS.search }),
      el("input", {
        className: "ch-inline-search-input",
        type: "text",
        placeholder: "搜索任务或项目...",
        value: ui.searchQuery || "",
        onInput: (e) => {
          const val = e.target.value;
          store.state.tasksUI.searchQuery = val;
          store.scheduleSave();
          // Re-render list/board only while preserving input focus!
          this.renderBodyOnly(container);
        },
      }),
    ]);
    leftControls.appendChild(searchWrap);

    // Advanced filter button
    const activeAdvCount = (ui.priorityFilter !== "all" ? 1 : 0) + (ui.sortBy !== "smart" ? 1 : 0);
    leftControls.appendChild(
      el("button", {
        className: `ch-filter-pill-btn ${this.filterPanelOpen || activeAdvCount ? "is-active" : ""}`,
        type: "button",
        onClick: () => {
          this.filterPanelOpen = !this.filterPanelOpen;
          this.render(container);
        },
      }, [
        el("span", { className: "ch-btn-icon-sm", html: ICONS.filter }),
        el("span", { text: activeAdvCount ? `筛选 · ${activeAdvCount}` : "筛选" }),
      ])
    );

    const rightControls = el("div", { className: "ch-tasks-filter-right" }, [
      el("span", { className: "ch-tasks-ratio", text: `${visibleTasks.length} / ${allTasks.length} 项` }),
      ui.viewMode === "kanban"
        ? el("div", { className: "ch-size-seg" }, [
            el("span", { className: "ch-size-label", text: "大小" }),
            ...[["lg", "大"], ["md", "中"], ["sm", "小"]].map(([sz, lbl]) =>
              el("button", {
                className: `ch-size-btn ${ui.cardSize === sz ? "is-active" : ""}`,
                type: "button",
                text: lbl,
                onClick: () => store.mutate((s) => { s.tasksUI.cardSize = sz; }, "tasks"),
              })
            ),
          ])
        : null,
      el("label", { className: "ch-checkbox-label" }, [
        el("input", {
          type: "checkbox",
          checked: ui.showCompleted,
          onChange: (e) => store.mutate((s) => { s.tasksUI.showCompleted = e.target.checked; }, "tasks"),
        }),
        el("span", { text: "显示已完成" }),
      ]),
    ]);

    filterRow1.appendChild(leftControls);
    filterRow1.appendChild(rightControls);
    container.appendChild(filterRow1);

    // Optional expanded advanced filter bar
    if (this.filterPanelOpen) {
      container.appendChild(
        el("div", { className: "ch-adv-filter-bar" }, [
          el("span", { className: "ch-adv-label", text: "优先级：" }),
          ...[["all", "全部"], ["high", "高"], ["medium", "中"], ["low", "低"], ["none", "无"]].map(([k, lbl]) =>
            el("button", {
              className: `ch-adv-chip ${ui.priorityFilter === k ? "is-active" : ""}`,
              type: "button",
              text: lbl,
              onClick: () => store.mutate((s) => { s.tasksUI.priorityFilter = k; }, "tasks"),
            })
          ),
          el("span", { className: "ch-adv-sep" }),
          el("span", { className: "ch-adv-label", text: "排序：" }),
          ...[["smart", "智能"], ["due", "截止优先"], ["priority", "优先级"], ["updated", "最近更新"]].map(([k, lbl]) =>
            el("button", {
              className: `ch-adv-chip ${ui.sortBy === k ? "is-active" : ""}`,
              type: "button",
              text: lbl,
              onClick: () => store.mutate((s) => { s.tasksUI.sortBy = k; }, "tasks"),
            })
          ),
        ])
      );
    }

    /* Filter Row 2: Quick Focus Chips + Kanban/Agenda Segmented Switch */
    const filterRow2 = el("div", { className: "ch-tasks-focus-row" });
    const focusChips = el("div", { className: "ch-focus-chips" }, [
      ["all", "全部", counts.all],
      ["todo", "待办", counts.todo],
      ["today", "今天", counts.today],
      ["overdue", "逾期", counts.overdue],
      ["unscheduled", "未排期", counts.unscheduled],
    ].map(([key, label, count]) =>
      el("button", {
        className: `ch-focus-chip ${ui.focusFilter === key ? "is-active" : ""} ${key === "overdue" && count > 0 ? "has-warn" : ""}`,
        type: "button",
        onClick: () => {
          store.mutate((s) => {
            s.tasksUI.focusFilter = s.tasksUI.focusFilter === key && key !== "all" ? "all" : key;
          }, "tasks");
        },
      }, [
        el("span", { text: label }),
        el("span", { className: "ch-focus-chip-num", text: String(count) }),
      ])
    ));

    const viewSwitch = el("div", { className: "ch-view-switch" }, [
      el("button", {
        className: `ch-view-switch-btn ${ui.viewMode === "kanban" ? "is-active" : ""}`,
        type: "button",
        onClick: () => store.mutate((s) => { s.tasksUI.viewMode = "kanban"; }, "tasks"),
      }, [
        el("span", { className: "ch-btn-icon-sm", html: ICONS.kanban }),
        el("span", { text: "看板" }),
      ]),
      el("button", {
        className: `ch-view-switch-btn ${ui.viewMode === "agenda" ? "is-active" : ""}`,
        type: "button",
        onClick: () => store.mutate((s) => { s.tasksUI.viewMode = "agenda"; }, "tasks"),
      }, [
        el("span", { className: "ch-btn-icon-sm", html: ICONS.list }),
        el("span", { text: "清单" }),
      ]),
    ]);

    filterRow2.appendChild(focusChips);
    filterRow2.appendChild(viewSwitch);
    container.appendChild(filterRow2);

    /* Body Host */
    const bodyHost = el("div", { className: "ch-tasks-body-host", dataset: { tasksBody: "1" } });
    container.appendChild(bodyHost);
    this.renderBodyContent(bodyHost, visibleTasks);
  }

  renderBodyOnly(container) {
    const bodyHost = container.querySelector("[data-tasks-body]");
    if (!bodyHost) return;
    const { store } = this.ctx;
    const ui = store.state.tasksUI;
    const base = store.state.tasks.filter((t) => this.matchesBaseFilters(t, ui));
    const visible = this.sortTasks(this.applyFocusFilter(base, ui.focusFilter, ui.showCompleted), ui.sortBy);
    const ratioEl = container.querySelector(".ch-tasks-ratio");
    if (ratioEl) ratioEl.textContent = `${visible.length} / ${store.state.tasks.length} 项`;
    const countEl = container.querySelector(".ch-card-count");
    if (countEl) countEl.textContent = `${visible.length} 项`;
    this.renderBodyContent(bodyHost, visible);
  }

  renderBodyContent(host, visibleTasks) {
    const ui = this.ctx.store.state.tasksUI;
    host.innerHTML = "";
    if (ui.viewMode === "agenda") {
      this.renderAgendaList(host, visibleTasks);
    } else {
      this.renderKanbanBoard(host, visibleTasks);
    }
  }

  renderKanbanBoard(host, visibleTasks) {
    const { store, actions, bridge } = this.ctx;
    const ui = store.state.tasksUI;
    const focusState = store.state.focus;
    const board = el("div", { className: `ch-kanban-board is-size-${ui.cardSize || "md"}` });

    const cols = ui.showCompleted ? KANBAN_COLUMNS : KANBAN_COLUMNS.filter((c) => c.key !== "done");

    cols.forEach((col) => {
      const colTasks = this.sortTasks(
        visibleTasks.filter((t) => (t.status || "none") === col.key),
        ui.sortBy,
        Boolean(this.colSortDesc[col.key])
      );

      const colEl = el("section", {
        className: `ch-kanban-col is-tone-${col.tone}`,
        dataset: { status: col.key },
        onDragover: (e) => {
          if (!this.dragTaskId) return;
          e.preventDefault();
          colEl.classList.add("is-drop-over");
        },
        onDragleave: (e) => {
          if (!colEl.contains(e.relatedTarget)) colEl.classList.remove("is-drop-over");
        },
        onDrop: (e) => {
          e.preventDefault();
          colEl.classList.remove("is-drop-over");
          const id = this.dragTaskId || e.dataTransfer.getData("text/plain");
          if (id) {
            store.updateTask(id, { status: col.key });
            this.dragTaskId = null;
          }
        },
      });

      const colHead = el("div", { className: "ch-kanban-col-head" }, [
        el("div", { className: "ch-kanban-col-title-wrap" }, [
          el("span", { className: "ch-kanban-col-title", text: col.label }),
        ]),
        el("div", { className: "ch-kanban-col-tools" }, [
          el("span", { className: "ch-kanban-col-count", text: String(colTasks.length) }),
          el("button", {
            className: "ch-kanban-col-btn",
            type: "button",
            title: "翻转本列排序",
            html: ICONS.sort,
            onClick: () => {
              this.colSortDesc[col.key] = !this.colSortDesc[col.key];
              this.renderBodyContent(host, visibleTasks);
            },
          }),
        ]),
      ]);
      colEl.appendChild(colHead);

      const cardsScroll = el("div", { className: "ch-kanban-cards" });

      colTasks.forEach((task) => {
        const proj = store.getProjectById(task.projectId);
        const cat = store.resolveTaskCategory(task);
        const overdue = isTaskOverdue(task);
        const isFocusing = focusState.taskId === task.id && focusState.running;

        const card = el("article", {
          className: `ch-task-card ${task.status === "done" ? "is-done" : ""} ${isFocusing ? "is-focusing" : ""}`,
          draggable: "true",
          onDragstart: (e) => {
            this.dragTaskId = task.id;
            card.classList.add("is-dragging");
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", task.id);
          },
          onDragend: () => {
            this.dragTaskId = null;
            card.classList.remove("is-dragging");
          },
        });

        // Top row: batch checkbox (when active) + complete check + title
        const topRow = el("div", { className: "ch-task-card-top" }, [
          this.batchSelectMode
            ? el("input", {
                className: "ch-cr-outline-chk",
                type: "checkbox",
                checked: this.selectedTaskIds.has(task.id),
                onClick: (e) => e.stopPropagation(),
                onChange: (e) => {
                  if (e.target.checked) this.selectedTaskIds.add(task.id);
                  else this.selectedTaskIds.delete(task.id);
                  const rootCard = host.closest(".ch-tasks-card");
                  if (rootCard) this.render(rootCard);
                },
              })
            : null,
          el("button", {
            className: `ch-check-btn ${task.status === "done" ? "is-checked" : ""}`,
            type: "button",
            title: task.status === "done" ? "标记为待办" : "完成任务",
            html: task.status === "done" ? ICONS.check : "",
            onClick: (e) => {
              e.stopPropagation();
              store.toggleTaskDone(task.id);
            },
          }),
          el("div", {
            className: "ch-task-card-title",
            text: task.title,
            title: task.title,
            onClick: () => actions.openTaskEditor(task),
          }),
        ]);
        card.appendChild(topRow);

        // Meta row: priority dot + project badge + linked doc icon
        const metaRow = el("div", { className: "ch-task-meta-row" }, [
          el("span", { className: `ch-prio-dot is-${task.priority || "none"}`, title: `优先级：${task.priority || "无"}` }),
          proj
            ? el("span", {
                className: "ch-task-proj-pill",
                style: { "--proj-color": proj.color },
                text: `项目：${proj.name}`,
                title: proj.name,
              })
            : null,
          task.docId
            ? el("button", {
                className: "ch-task-doc-link",
                type: "button",
                title: `打开关联思源文档：${task.docTitle || task.docId}`,
                html: ICONS.link,
                onClick: (e) => {
                  e.stopPropagation();
                  bridge.openDoc(task.docId);
                },
              })
            : null,
        ]);
        card.appendChild(metaRow);

        // Dates row
        if (task.scheduledDate || task.dueDate) {
          const datesRow = el("div", { className: "ch-task-dates-row" }, [
            task.scheduledDate
              ? el("span", { className: "ch-task-date-chip", title: `计划日期：${task.scheduledDate}` }, [
                  el("span", { className: "ch-date-ico", html: ICONS.hourglass }),
                  el("span", { text: formatRelativeDateZh(task.scheduledDate) }),
                ])
              : null,
            task.dueDate
              ? el("span", {
                  className: `ch-task-date-chip ${overdue ? "is-overdue" : ""}`,
                  title: `截止日期：${task.dueDate}`,
                }, [
                  el("span", { className: "ch-date-ico", html: ICONS.calendar }),
                  el("span", { text: formatRelativeDateZh(task.dueDate) }),
                ])
              : null,
          ]);
          card.appendChild(datesRow);
        }

        // Bottom row: category chip on left, date edit + tomato button on right (exact Carrot Home signature)
        const foot = el("div", { className: "ch-task-card-foot" }, [
          el("span", {
            className: `ch-task-cat-chip ${cat ? "" : "is-empty"}`,
            text: cat ? (cat.inherited ? `${cat.name} · 来自项目` : cat.name) : "未分配分类",
            title: "点击编辑任务分类",
            onClick: () => actions.openTaskEditor(task),
          }),
          el("div", { className: "ch-task-card-actions" }, [
            el("button", {
              className: "ch-task-act-btn",
              type: "button",
              title: "快速调整日期",
              html: ICONS.calendarEdit,
              onClick: (e) => {
                e.stopPropagation();
                actions.openQuickDateModal(task);
              },
            }),
            el("button", {
              className: `ch-task-act-btn is-tomato ${isFocusing ? "is-running" : ""}`,
              type: "button",
              disabled: task.status === "done",
              title: task.status === "done" ? "已完成任务" : isFocusing ? "正在专注此任务" : "开始番茄钟专注",
              html: ICONS.tomato,
              onClick: (e) => {
                e.stopPropagation();
                actions.startFocusForTask(task.id);
              },
            }),
            el("button", {
              className: "ch-task-act-btn is-danger",
              type: "button",
              title: "删除此任务（删除后可撤销）",
              "aria-label": `删除任务 ${task.title}`,
              html: ICONS.trash,
              onClick: (e) => {
                e.stopPropagation();
                const rootCard = host.closest(".ch-tasks-card");
                this.deleteTasksWithUndo([task], rootCard);
              },
            }),
          ]),
        ]);
        card.appendChild(foot);
        cardsScroll.appendChild(card);
      });

      // Bottom "+ add" row in column
      cardsScroll.appendChild(
        el("button", {
          className: "ch-kanban-add-btn",
          type: "button",
          title: `在「${col.label}」新建任务`,
          text: "+",
          onClick: () => actions.openTaskEditor({ status: col.key }),
        })
      );

      colEl.appendChild(cardsScroll);
      board.appendChild(colEl);
    });

    host.appendChild(board);
  }

  renderAgendaList(host, visibleTasks) {
    const { store, actions, bridge } = this.ctx;
    const today = todayISO();
    const focusState = store.state.focus;

    const groups = [
      { key: "overdue", label: "已逾期", tone: "warn", items: [] },
      { key: "today", label: "今天", tone: "accent", items: [] },
      { key: "week", label: "未来 7 天", tone: "normal", items: [] },
      { key: "later", label: "以后", tone: "muted", items: [] },
      { key: "nodate", label: "无日期", tone: "muted", items: [] },
      { key: "done", label: "已完成", tone: "done", items: [] },
    ];

    const byKey = Object.fromEntries(groups.map((g) => [g.key, g]));

    visibleTasks.forEach((t) => {
      if (t.status === "done") {
        byKey.done.items.push(t);
      } else if (isTaskOverdue(t, today)) {
        byKey.overdue.items.push(t);
      } else if (isTaskToday(t, today)) {
        byKey.today.items.push(t);
      } else {
        const eff = getEffectiveTaskDate(t);
        if (!eff) {
          byKey.nodate.items.push(t);
        } else {
          const diff = diffDaysISO(today, eff);
          if (diff <= 7) byKey.week.items.push(t);
          else byKey.later.items.push(t);
        }
      }
    });

    const wrap = el("div", { className: "ch-agenda-list" });
    let anyRendered = false;

    groups.forEach((group) => {
      if (!group.items.length) return;
      anyRendered = true;
      const section = el("div", { className: `ch-agenda-group is-${group.tone}` }, [
        el("div", { className: "ch-agenda-group-head" }, [
          el("span", { className: "ch-agenda-group-title", text: group.label }),
          el("span", { className: "ch-agenda-group-count", text: String(group.items.length) }),
        ]),
      ]);

      group.items.forEach((task) => {
        const proj = store.getProjectById(task.projectId);
        const cat = store.resolveTaskCategory(task);
        const overdue = isTaskOverdue(task, today);
        const isFocusing = focusState.taskId === task.id && focusState.running;

        const row = el("div", { className: `ch-agenda-row ${task.status === "done" ? "is-done" : ""}` }, [
          this.batchSelectMode
            ? el("input", {
                className: "ch-cr-outline-chk",
                type: "checkbox",
                checked: this.selectedTaskIds.has(task.id),
                onChange: (e) => {
                  if (e.target.checked) this.selectedTaskIds.add(task.id);
                  else this.selectedTaskIds.delete(task.id);
                  const rootCard = host.closest(".ch-tasks-card");
                  if (rootCard) this.render(rootCard);
                },
              })
            : null,
          el("button", {
            className: `ch-check-btn ${task.status === "done" ? "is-checked" : ""}`,
            type: "button",
            html: task.status === "done" ? ICONS.check : "",
            onClick: () => store.toggleTaskDone(task.id),
          }),
          el("div", { className: "ch-agenda-main", onClick: () => actions.openTaskEditor(task) }, [
            el("div", { className: "ch-agenda-title", text: task.title }),
            el("div", { className: "ch-agenda-meta" }, [
              el("span", { className: `ch-prio-dot is-${task.priority || "none"}` }),
              proj ? el("span", { className: "ch-task-proj-pill", style: { "--proj-color": proj.color }, text: `项目：${proj.name}` }) : null,
              task.scheduledDate
                ? el("span", { className: "ch-task-date-chip" }, [
                    el("span", { className: "ch-date-ico", html: ICONS.hourglass }),
                    el("span", { text: formatRelativeDateZh(task.scheduledDate) }),
                  ])
                : null,
              task.dueDate
                ? el("span", { className: `ch-task-date-chip ${overdue ? "is-overdue" : ""}` }, [
                    el("span", { className: "ch-date-ico", html: ICONS.calendar }),
                    el("span", { text: formatRelativeDateZh(task.dueDate) }),
                  ])
                : null,
              el("span", { className: "ch-agenda-status-badge", text: STATUS_LABELS[task.status] || "未分类" }),
              el("span", { className: "ch-agenda-cat-text", text: cat ? (cat.inherited ? `${cat.name} · 来自项目` : cat.name) : "未分配分类" }),
              task.docId
                ? el("button", {
                    className: "ch-task-doc-link",
                    type: "button",
                    title: `打开关联文档：${task.docTitle || task.docId}`,
                    html: ICONS.link,
                    onClick: (e) => {
                      e.stopPropagation();
                      bridge.openDoc(task.docId);
                    },
                  })
                : null,
            ]),
          ]),
          el("div", { className: "ch-agenda-actions" }, [
            el("button", {
              className: "ch-task-act-btn",
              type: "button",
              title: "快速调整日期",
              html: ICONS.calendarEdit,
              onClick: () => actions.openQuickDateModal(task),
            }),
            el("button", {
              className: `ch-task-act-btn is-tomato ${isFocusing ? "is-running" : ""}`,
              type: "button",
              disabled: task.status === "done",
              title: task.status === "done" ? "已完成任务" : "开始番茄钟专注",
              html: ICONS.tomato,
              onClick: () => actions.startFocusForTask(task.id),
            }),
            el("button", {
              className: "ch-task-act-btn is-danger",
              type: "button",
              title: "删除此任务（删除后可撤销）",
              "aria-label": `删除任务 ${task.title}`,
              html: ICONS.trash,
              onClick: (e) => {
                e.stopPropagation();
                const rootCard = host.closest(".ch-tasks-card");
                this.deleteTasksWithUndo([task], rootCard);
              },
            }),
          ]),
        ]);
        section.appendChild(row);
      });

      wrap.appendChild(section);
    });

    if (!anyRendered) {
      wrap.appendChild(el("div", { className: "ch-card-empty", text: "当前筛选条件下暂无任务" }));
    }
    host.appendChild(wrap);
  }
}
