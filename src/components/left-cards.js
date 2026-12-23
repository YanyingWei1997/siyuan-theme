/* Left Column Cards: Clock, Calendar (Month/Week/Day/List), Bookmarks, Recent Notes */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import {
  todayISO,
  parseISODate,
  formatISODate,
  addDaysISO,
  getGreetingZh,
  formatClockTime,
  formatClockDateZh,
  formatMonthTitleZh,
  buildMonthGrid,
  buildWeekGrid,
  formatSiYuanUpdated,
  formatRelativeDateZh,
  isTaskOverdue,
} from "../utils/date.js";

/* 1. Clock Card */
export class ClockCardComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.intervalId = null;
    this.container = null;
  }

  destroy() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  render(container) {
    this.container = container;
    this.paint();
    if (!this.intervalId) {
      this.intervalId = setInterval(() => this.paint(), 10000);
    }
  }

  paint() {
    if (!this.container) return;
    const now = new Date();
    this.container.innerHTML = "";
    this.container.appendChild(
      el("div", { className: "ch-clock-inner" }, [
        el("div", { className: "ch-clock-greeting", text: getGreetingZh(now) }),
        el("div", { className: "ch-clock-time", text: formatClockTime(now) }),
        el("div", { className: "ch-clock-date", text: formatClockDateZh(now) }),
      ])
    );
  }
}

/* 2. Calendar Card (Month / Week / Day / List + Daily Note & Tasks integration) */
export class CalendarCardComponent {
  constructor(ctx) {
    this.ctx = ctx;
    const now = new Date();
    this.viewYear = now.getFullYear();
    this.viewMonth = now.getMonth();
    this.selectedISO = todayISO();
    this.mode = "month"; // "month" | "week" | "day" | "list"
    this.dailyNoteMap = new Map();
    this._loadedKey = "";
  }

  async ensureDailyNotesLoaded() {
    const dailyBoxId = this.ctx.store.state.settings.dailyNoteNotebookId || "";
    const key = `${this.viewYear}-${this.viewMonth}-${dailyBoxId}`;
    if (this._loadedKey === key) return;
    this._loadedKey = key;
    this.dailyNoteMap = await this.ctx.bridge.getDailyNoteDatesForMonth(this.viewYear, this.viewMonth, dailyBoxId);
  }

  getTasksByDateMap() {
    const map = new Map();
    for (const t of this.ctx.store.state.tasks) {
      const dates = new Set();
      if (t.scheduledDate) dates.add(t.scheduledDate);
      if (t.dueDate) dates.add(t.dueDate);
      for (const d of dates) {
        if (!map.has(d)) map.set(d, []);
        map.get(d).push(t);
      }
    }
    return map;
  }

  async render(container) {
    await this.ensureDailyNotesLoaded();
    const { bridge, store, actions } = this.ctx;
    const today = todayISO();
    const taskMap = this.getTasksByDateMap();

    container.innerHTML = "";

    // Card header
    const head = el("div", { className: "ch-card-head" }, [
      el("div", { className: "ch-card-title-group" }, [
        el("span", { className: "ch-card-accent-bar" }),
        el("span", { className: "ch-card-title", text: "日历" }),
      ]),
      el("button", {
        className: "ch-card-icon-btn",
        type: "button",
        title: `在专用日记本中打开 ${this.selectedISO} 日记`,
        html: ICONS.newDoc,
        onClick: () => actions.openDailyNote(this.selectedISO),
      }),
    ]);
    container.appendChild(head);

    // Nav bar: < 今天 > + Month Title
    const nav = el("div", { className: "ch-cal-nav" }, [
      el("div", { className: "ch-cal-nav-btns" }, [
        el("button", {
          className: "ch-cal-step-btn",
          type: "button",
          "aria-label": "上一周期",
          html: ICONS.chevronLeft,
          onClick: () => {
            if (this.mode === "month") {
              this.viewMonth--;
              if (this.viewMonth < 0) { this.viewMonth = 11; this.viewYear--; }
            } else if (this.mode === "week") {
              this.selectedISO = addDaysISO(this.selectedISO, -7);
              const d = parseISODate(this.selectedISO);
              this.viewYear = d.getFullYear(); this.viewMonth = d.getMonth();
            } else {
              this.selectedISO = addDaysISO(this.selectedISO, -1);
              const d = parseISODate(this.selectedISO);
              this.viewYear = d.getFullYear(); this.viewMonth = d.getMonth();
            }
            this.render(container);
          },
        }),
        el("button", {
          className: "ch-cal-today-btn",
          type: "button",
          text: "今天",
          onClick: () => {
            const now = new Date();
            this.viewYear = now.getFullYear();
            this.viewMonth = now.getMonth();
            this.selectedISO = todayISO();
            this.render(container);
          },
        }),
        el("button", {
          className: "ch-cal-step-btn",
          type: "button",
          "aria-label": "下一周期",
          html: ICONS.chevronRight,
          onClick: () => {
            if (this.mode === "month") {
              this.viewMonth++;
              if (this.viewMonth > 11) { this.viewMonth = 0; this.viewYear++; }
            } else if (this.mode === "week") {
              this.selectedISO = addDaysISO(this.selectedISO, 7);
              const d = parseISODate(this.selectedISO);
              this.viewYear = d.getFullYear(); this.viewMonth = d.getMonth();
            } else {
              this.selectedISO = addDaysISO(this.selectedISO, 1);
              const d = parseISODate(this.selectedISO);
              this.viewYear = d.getFullYear(); this.viewMonth = d.getMonth();
            }
            this.render(container);
          },
        }),
      ]),
      el("div", { className: "ch-cal-month-label", text: formatMonthTitleZh(this.viewYear, this.viewMonth) }),
    ]);
    container.appendChild(nav);

    // Segmented mode switch: 月 / 周 / 日 / 列表
    const seg = el("div", { className: "ch-cal-seg" }, [
      ["month", "月"],
      ["week", "周"],
      ["day", "日"],
      ["list", "列表"],
    ].map(([key, label]) =>
      el("button", {
        className: `ch-cal-seg-btn ${this.mode === key ? "is-active" : ""}`,
        type: "button",
        text: label,
        onClick: () => {
          this.mode = key;
          this.render(container);
        },
      })
    ));
    container.appendChild(seg);

    // View body
    const body = el("div", { className: "ch-cal-body" });

    if (this.mode === "month") {
      const weekdays = el("div", { className: "ch-cal-weekdays" },
        ["周一", "周二", "周三", "周四", "周五", "周六", "周日"].map((w) => el("span", { text: w }))
      );
      body.appendChild(weekdays);

      const grid = el("div", { className: "ch-cal-grid" });
      const cells = buildMonthGrid(this.viewYear, this.viewMonth);
      cells.forEach((cell) => {
        const dayTasks = taskMap.get(cell.iso) || [];
        const hasOpen = dayTasks.some((t) => t.status !== "done");
        const hasDone = dayTasks.some((t) => t.status === "done");
        const hasDaily = this.dailyNoteMap.has(cell.iso);
        const isToday = cell.iso === today;
        const isSelected = cell.iso === this.selectedISO;

        const btn = el("button", {
          className: `ch-cal-cell ${cell.inMonth ? "" : "is-outside"} ${isToday ? "is-today" : ""} ${isSelected ? "is-selected" : ""}`,
          type: "button",
          title: `${cell.iso}${dayTasks.length ? ` · ${dayTasks.length}项任务` : ""}${hasDaily ? " · 已有日记" : ""}`,
          onClick: () => {
            this.selectedISO = cell.iso;
            this.render(container);
          },
          onDblclick: () => {
            actions.openDailyNote(cell.iso);
          },
        }, [
          el("span", { className: "ch-cal-day-num", text: String(cell.day) }),
          (hasOpen || hasDone || hasDaily)
            ? el("span", { className: "ch-cal-dots" }, [
                hasOpen ? el("i", { className: "ch-cal-dot is-task" }) : null,
                hasDaily ? el("i", { className: "ch-cal-dot is-daily" }) : null,
                !hasOpen && hasDone ? el("i", { className: "ch-cal-dot is-done" }) : null,
              ])
            : null,
        ]);
        grid.appendChild(btn);
      });
      body.appendChild(grid);

      // Compact selected-day summary strip
      const selectedTasks = taskMap.get(this.selectedISO) || [];
      const dayStrip = el("div", { className: "ch-cal-selected-strip" }, [
        el("div", { className: "ch-cal-selected-head" }, [
          el("span", { text: `${this.selectedISO === today ? "今天" : this.selectedISO.slice(5)} · ${selectedTasks.length} 项安排` }),
          el("button", {
            className: "ch-cal-daily-link",
            type: "button",
            text: this.dailyNoteMap.has(this.selectedISO) ? "打开日记" : "+ 写日记",
            onClick: () => actions.openDailyNote(this.selectedISO),
          }),
        ]),
        selectedTasks.length
          ? el("div", { className: "ch-cal-mini-list" }, selectedTasks.slice(0, 3).map((t) =>
              el("button", {
                className: `ch-cal-mini-item ${t.status === "done" ? "is-done" : ""}`,
                type: "button",
                onClick: () => actions.openTaskEditor(t),
              }, [
                el("span", { className: `ch-prio-dot is-${t.priority || "none"}` }),
                el("span", { className: "ch-cal-mini-title", text: t.title }),
              ])
            ))
          : null,
      ]);
      body.appendChild(dayStrip);
    } else if (this.mode === "week") {
      const weekCells = buildWeekGrid(this.selectedISO);
      const list = el("div", { className: "ch-cal-week-list" });
      weekCells.forEach((cell) => {
        const dayTasks = taskMap.get(cell.iso) || [];
        const isToday = cell.iso === today;
        list.appendChild(
          el("div", {
            className: `ch-cal-week-row ${isToday ? "is-today" : ""}`,
            onClick: () => {
              this.selectedISO = cell.iso;
              this.mode = "day";
              this.render(container);
            },
          }, [
            el("div", { className: "ch-cal-week-date" }, [
              el("span", { className: "ch-cal-week-wd", text: cell.weekdayShort }),
              el("span", { className: "ch-cal-week-num", text: `${cell.month}/${cell.day}` }),
            ]),
            el("div", { className: "ch-cal-week-items" },
              dayTasks.length
                ? dayTasks.slice(0, 2).map((t) =>
                    el("div", { className: `ch-cal-week-task ${t.status === "done" ? "is-done" : ""}`, text: t.title })
                  )
                : [el("span", { className: "ch-cal-muted", text: "无安排" })]
            ),
          ])
        );
      });
      body.appendChild(list);
    } else if (this.mode === "day") {
      const dayTasks = taskMap.get(this.selectedISO) || [];
      body.appendChild(
        el("div", { className: "ch-cal-day-view" }, [
          el("div", { className: "ch-cal-day-banner" }, [
            el("strong", { text: `${this.selectedISO} (${formatRelativeDateZh(this.selectedISO)})` }),
            el("button", {
              className: "ch-cal-daily-link",
              type: "button",
              text: "打开当日日记",
              onClick: () => actions.openDailyNote(this.selectedISO),
            }),
          ]),
          dayTasks.length
            ? el("div", { className: "ch-cal-day-tasks" }, dayTasks.map((t) =>
                el("div", { className: `ch-cal-agenda-row ${t.status === "done" ? "is-done" : ""}` }, [
                  el("button", {
                    className: `ch-check-btn ${t.status === "done" ? "is-checked" : ""}`,
                    type: "button",
                    html: t.status === "done" ? ICONS.check : "",
                    onClick: () => store.toggleTaskDone(t.id),
                  }),
                  el("span", {
                    className: "ch-cal-agenda-title",
                    text: t.title,
                    onClick: () => actions.openTaskEditor(t),
                  }),
                ])
              ))
            : el("div", { className: "ch-card-empty", text: "当日暂无排期任务" }),
          el("button", {
            className: "ch-cal-add-day-btn",
            type: "button",
            text: "+ 为这一天添加任务",
            onClick: () => actions.openTaskEditor({ scheduledDate: this.selectedISO, dueDate: this.selectedISO }),
          }),
        ])
      );
    } else {
      // List mode: upcoming 14 days tasks
      const upcoming = store.state.tasks
        .filter((t) => t.status !== "done" && (t.scheduledDate || t.dueDate))
        .sort((a, b) => (a.scheduledDate || a.dueDate).localeCompare(b.scheduledDate || b.dueDate))
        .slice(0, 8);
      if (!upcoming.length) {
        body.appendChild(el("div", { className: "ch-card-empty", text: "暂无已排期任务" }));
      } else {
        const ul = el("div", { className: "ch-cal-upcoming-list" });
        upcoming.forEach((t) => {
          const dt = t.scheduledDate || t.dueDate;
          ul.appendChild(
            el("button", {
              className: `ch-cal-upcoming-row ${isTaskOverdue(t) ? "is-overdue" : ""}`,
              type: "button",
              onClick: () => actions.openTaskEditor(t),
            }, [
              el("span", { className: "ch-cal-upcoming-date", text: formatRelativeDateZh(dt) }),
              el("span", { className: "ch-cal-upcoming-title", text: t.title }),
            ])
          );
        });
        body.appendChild(ul);
      }
    }

    container.appendChild(body);
  }
}

/* 3. Bookmarks Card */
export class BookmarksCardComponent {
  constructor(ctx) {
    this.ctx = ctx;
  }

  render(container, nativeBookmarks = []) {
    const { store, bridge, actions } = this.ctx;
    const pinned = store.state.pinnedDocs || [];

    container.innerHTML = "";
    container.appendChild(
      el("div", { className: "ch-card-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: "书签" }),
        ]),
        el("button", {
          className: "ch-card-icon-btn",
          type: "button",
          title: "固定常用思源文档到书签",
          html: ICONS.plus,
          onClick: () => actions.openBookmarkPicker(),
        }),
      ])
    );

    const list = el("div", { className: "ch-doc-list" });
    const merged = [
      ...pinned.map((p) => ({ ...p, docId: p.id, pinned: true })),
      ...nativeBookmarks.filter((nb) => !pinned.some((p) => p.id === nb.docId)),
    ];

    if (merged.length === 0) {
      list.appendChild(
        el("div", { className: "ch-card-empty-inline" }, [
          el("span", { text: "还没有固定书签" }),
          el("button", {
            className: "ch-inline-action-btn",
            type: "button",
            text: "+ 选择文档",
            onClick: () => actions.openBookmarkPicker(),
          }),
        ])
      );
    } else {
      merged.slice(0, 10).forEach((item) => {
        const row = el("div", { className: "ch-doc-row" }, [
          el("button", {
            className: "ch-doc-row-main",
            type: "button",
            title: item.title,
            onClick: () => bridge.openDoc(item.docId || item.id),
          }, [
            el("span", { className: "ch-doc-row-icon", html: item.native ? ICONS.bookmark : ICONS.doc }),
            el("span", { className: "ch-doc-row-title", text: item.title }),
          ]),
          item.pinned
            ? el("button", {
                className: "ch-doc-row-action",
                type: "button",
                title: "取消固定",
                html: ICONS.close,
                onClick: () => store.togglePinDoc({ id: item.id, title: item.title }),
              })
            : null,
        ]);
        list.appendChild(row);
      });
    }

    container.appendChild(list);
  }
}

/* 4. Recent Notes Card */
export class RecentNotesCardComponent {
  constructor(ctx) {
    this.ctx = ctx;
  }

  render(container, recentDocs = [], activeBoxFilter = null) {
    const { bridge, actions, store } = this.ctx;

    container.innerHTML = "";
    const headRight = el("div", { className: "ch-card-head-actions" });
    if (activeBoxFilter?.id) {
      headRight.appendChild(
        el("button", {
          className: "ch-filter-clear-chip",
          type: "button",
          text: `${activeBoxFilter.name} ×`,
          title: "清除笔记本筛选",
          onClick: () => actions.selectNotebookFilter("", ""),
        })
      );
    }
    headRight.appendChild(
      el("button", {
        className: "ch-card-icon-btn",
        type: "button",
        title: "刷新最近笔记",
        html: ICONS.refresh,
        onClick: () => actions.refreshSiYuanData(),
      })
    );

    container.appendChild(
      el("div", { className: "ch-card-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: "最近笔记" }),
        ]),
        headRight,
      ])
    );

    const list = el("div", { className: "ch-doc-list" });
    if (!recentDocs.length) {
      list.appendChild(el("div", { className: "ch-card-empty", text: "暂无最近编辑的笔记" }));
    } else {
      const pinnedIds = new Set((store.state.pinnedDocs || []).map((p) => p.id));
      recentDocs.slice(0, 10).forEach((doc) => {
        const isPinned = pinnedIds.has(doc.id);
        const row = el("div", { className: "ch-doc-row" }, [
          el("button", {
            className: "ch-doc-row-main",
            type: "button",
            title: `${doc.content}${doc.notebookName ? ` (${doc.notebookName})` : ""}`,
            onClick: () => bridge.openDoc(doc.id),
          }, [
            el("span", { className: "ch-doc-row-icon", html: ICONS.doc }),
            el("div", { className: "ch-doc-row-info" }, [
              el("div", { className: "ch-doc-row-title", text: doc.content }),
              el("div", { className: "ch-doc-row-meta" }, [
                doc.notebookName ? el("span", { className: "ch-doc-nb-tag", text: doc.notebookName }) : null,
                doc.updated ? el("span", { text: formatSiYuanUpdated(doc.updated) }) : null,
              ]),
            ]),
          ]),
          el("button", {
            className: `ch-doc-row-action ${isPinned ? "is-pinned" : ""}`,
            type: "button",
            title: isPinned ? "已固定到书签" : "固定到书签",
            html: ICONS.pin,
            onClick: () => store.togglePinDoc({ id: doc.id, title: doc.content, box: doc.box, notebookName: doc.notebookName }),
          }),
        ]);
        list.appendChild(row);
      });
    }

    container.appendChild(list);
  }
}
