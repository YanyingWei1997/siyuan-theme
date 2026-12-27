/* Fixed Slim Top Command Bar (54px):
   - Always pinned on EVERY page (never scrolls away, zero decorative bloat)
   - Left: Current module title (+ 1-click ← 总览 on sub-pages)
   - Center: Dual-Mode Omnibox (✨ AI 速记 <-> 🔍 搜笔记) with floating AI Preview Popover
   - Right: Live compact clock/date + Scan SiYuan - [ ] + Quick New Note */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import { todayISO } from "../utils/date.js";
import { formatMoney } from "../utils/format.js";
import { SCENE_TEMPLATES } from "../siyuan-bridge.js";

const TAB_LABEL_MAP = {
  overview: "今日总览",
  notebooks: "我的本子",
  literature: "文献阅读",
  proposals: "课题写作",
  grants: "科研经费",
  creator: "内容工坊",
  receivables: "货款回收",
  accounting: "个人记账",
  tasks: "任务待办",
};

const MODULE_BADGES = {
  accounting: { label: "个人记账", tone: "amber" },
  grant_expense: { label: "科研经费报销", tone: "purple" },
  receivable_paid: { label: "货款到账核销", tone: "teal" },
  literature: { label: "新建文献笔记", tone: "accent" },
  task: { label: "任务待办", tone: "accent" },
};

const HEADER_WEEKDAYS_ZH = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

function formatCompactClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return {
    time: `${hh}:${mm}`,
    date: `${now.getMonth() + 1}月${now.getDate()}日 ${HEADER_WEEKDAYS_ZH[now.getDay()]}`,
  };
}

export class HeaderComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.barMode = "ai"; // "ai" | "search"
    this.searchResults = [];
    this.searchQuery = "";
    this.aiQuery = "";
    this.aiLoading = false;
    this.aiPreview = null;
    this.searchOpen = false;
    this.templateMenuOpen = false;
    this.selectedIdx = 0;
    this._searchDebounce = null;
    this._clockTimer = null;
    this.dropdownEl = null;
    this.previewHost = null;
    this.tplPopoverEl = null;
    this.hostContainer = null;
  }

  closeTemplateMenu() {
    this.templateMenuOpen = false;
    if (this.tplPopoverEl) this.tplPopoverEl.classList.add("is-hidden");
  }

  destroy() {
    if (this._clockTimer) {
      clearInterval(this._clockTimer);
      this._clockTimer = null;
    }
  }

  startClockTicker() {
    if (this._clockTimer) return;
    this._clockTimer = setInterval(() => {
      if (!this.hostContainer) return;
      const c = formatCompactClock();
      const tEl = this.hostContainer.querySelector("[data-topbar-time]");
      const dEl = this.hostContainer.querySelector("[data-topbar-date]");
      if (tEl) tEl.textContent = c.time;
      if (dEl) dEl.textContent = c.date;
    }, 15000);
  }

  render(container) {
    this.hostContainer = container;
    this.startClockTicker();

    const { store, actions } = this.ctx;
    const activeTab = store.state.activeWorkspaceTab || "overview";
    const isOverview = activeTab === "overview";
    const clk = formatCompactClock();

    container.innerHTML = "";
    const bar = el("div", { className: "ch-topbar" });

    /* 1. Left: Current Page Context (+ 1-click Return on sub-pages) */
    const left = el("div", { className: "ch-topbar-left" }, [
      !isOverview
        ? el("button", {
            className: "ch-back-btn is-slim",
            type: "button",
            title: "一键返回今日总览",
            "aria-label": "返回总览",
            onClick: () => store.setWorkspaceTab("overview"),
          }, [
            el("span", { className: "ch-back-icon", html: ICONS.arrowLeft }),
            el("span", { text: "总览" }),
          ])
        : null,
      el("h1", {
        className: "ch-topbar-title",
        text: TAB_LABEL_MAP[activeTab] || "工作台",
      }),
    ]);
    bar.appendChild(left);

    /* 2. Center: Always-Available Dual-Mode Omnibox (✨ AI 速记 <-> 🔍 搜笔记) */
    const center = el("div", { className: "ch-topbar-center" });
    const searchRow = el("div", { className: "ch-search-row is-topbar" });
    const searchBox = el("div", { className: `ch-search-box is-topbar ${this.barMode === "ai" ? "is-ai-mode" : ""}` });

    const modeSwitch = el("div", { className: "ch-omni-switch" }, [
      el("button", {
        className: `ch-omni-mode-btn ${this.barMode === "ai" ? "is-active" : ""}`,
        type: "button",
        title: "AI 一句话智能识别：自动记账 / 报销 / 录文献 / 核销回款 / 建待办",
        onClick: () => {
          this.barMode = "ai";
          this.closeSearch();
          this.render(container);
          requestAnimationFrame(() => container.querySelector(".ch-search-input")?.focus());
        },
      }, [
        el("span", { className: "ch-btn-icon-xs", html: ICONS.sparkles }),
        el("span", { text: "AI 速记" }),
      ]),
      el("button", {
        className: `ch-omni-mode-btn ${this.barMode === "search" ? "is-active" : ""}`,
        type: "button",
        title: "搜索思源全库文档与任务",
        onClick: () => {
          this.barMode = "search";
          this.aiPreview = null;
          this.render(container);
          requestAnimationFrame(() => container.querySelector(".ch-search-input")?.focus());
        },
      }, [
        el("span", { className: "ch-btn-icon-xs", html: ICONS.search }),
        el("span", { text: "搜笔记" }),
      ]),
    ]);
    searchBox.appendChild(modeSwitch);

    const isAi = this.barMode === "ai";
    const mainInput = el("input", {
      className: "ch-search-input",
      type: "text",
      placeholder: isAi
        ? "一句话入库：如「午饭 38 微信」「省哲社差旅报销 680」「周五前交试卷」..."
        : "搜索思源笔记、文献、任务或直接新建...",
      value: isAi ? this.aiQuery : this.searchQuery,
      "aria-label": isAi ? "AI 一句话速记" : "搜索思源笔记",
    });

    this.dropdownEl = el("div", { className: "ch-search-dropdown is-hidden" });

    if (isAi) {
      mainInput.addEventListener("input", () => {
        this.aiQuery = mainInput.value;
      });
      mainInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          this.runAiOmnibox();
        } else if (e.key === "Escape") {
          this.aiPreview = null;
          this.paintAiPreview();
        }
      });
    } else {
      mainInput.addEventListener("input", () => {
        this.searchQuery = mainInput.value;
        this.selectedIdx = 0;
        clearTimeout(this._searchDebounce);
        this._searchDebounce = setTimeout(() => this.runSearch(), 140);
      });
      mainInput.addEventListener("focus", () => {
        this.searchOpen = true;
        this.runSearch();
      });
      mainInput.addEventListener("keydown", (e) => {
        if (!this.searchOpen) return;
        if (e.key === "Escape") {
          this.closeSearch();
          mainInput.blur();
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          if (this.searchResults.length) {
            this.selectedIdx = (this.selectedIdx + 1) % this.searchResults.length;
            this.renderSearchDropdown();
          }
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          if (this.searchResults.length) {
            this.selectedIdx = (this.selectedIdx - 1 + this.searchResults.length) % this.searchResults.length;
            this.renderSearchDropdown();
          }
        } else if (e.key === "Enter") {
          e.preventDefault();
          const item = this.searchResults[this.selectedIdx];
          if (item) this.activateSearchResult(item);
        }
      });
    }

    searchBox.appendChild(mainInput);
    searchBox.appendChild(this.dropdownEl);

    const actionBtn = isAi
      ? el("button", {
          className: "ch-new-note-btn is-ai-cta is-topbar",
          type: "button",
          disabled: this.aiLoading,
          onClick: () => this.runAiOmnibox(),
        }, [
          el("span", { className: "ch-btn-icon-sm", html: ICONS.sparkles }),
          el("span", { className: "ch-new-note-label", text: this.aiLoading ? "识别中..." : "AI 识别" }),
        ])
      : el("button", {
          className: "ch-new-note-btn is-topbar",
          type: "button",
          onClick: () => actions.openNewDocModal(this.searchQuery),
        }, [
          el("span", { className: "ch-btn-icon-sm", html: ICONS.newDoc }),
          el("span", { className: "ch-new-note-label", text: "新建" }),
        ]);

    searchRow.appendChild(searchBox);
    searchRow.appendChild(actionBtn);
    center.appendChild(searchRow);

    // Floating AI Preview Popover (never pushes page height!)
    this.previewHost = el("div", { className: "ch-ai-preview-host is-floating" });
    this.paintAiPreview();
    center.appendChild(this.previewHost);

    bar.appendChild(center);

    /* 3. Right: Compact Live Clock + Daily Digest + Scan Todos + Scene Template Quick-Create */
    const tplWrap = el("div", { className: "ch-tpl-anchor" });
    this.tplPopoverEl = el("div", { className: `ch-tpl-popover ${this.templateMenuOpen ? "" : "is-hidden"}` }, [
      el("div", { className: "ch-tpl-pop-head", text: "按场景一键新建思源笔记" }),
      ...SCENE_TEMPLATES.map((tpl) =>
        el("button", {
          className: "ch-tpl-item",
          type: "button",
          onClick: () => {
            this.closeTemplateMenu();
            actions.openSceneTemplateModal(tpl.key);
          },
        }, [
          el("div", { className: "ch-tpl-item-top" }, [
            el("span", { className: "ch-tpl-item-label", text: tpl.label }),
            el("span", { className: "ch-tpl-item-badge", text: tpl.badge }),
          ]),
          el("div", { className: "ch-tpl-item-desc", text: tpl.desc }),
        ])
      ),
      el("button", {
        className: "ch-tpl-item",
        type: "button",
        onClick: () => {
          this.closeTemplateMenu();
          actions.openNewNotebookModal();
        },
      }, [
        el("div", { className: "ch-tpl-item-top" }, [
          el("span", { className: "ch-tpl-item-label", text: "+ 新建思源笔记本" }),
          el("span", { className: "ch-tpl-item-badge", text: "本子" }),
        ]),
        el("div", { className: "ch-tpl-item-desc", text: "创建独立笔记本，并可直接选定书脊配色与用途备注" }),
      ]),
    ]);
    tplWrap.appendChild(
      el("button", {
        className: "ch-topbar-create-btn",
        type: "button",
        title: "按场景一键新建笔记（教学/文献/论文竞赛/专栏/空白）",
        "aria-label": "按场景新建笔记",
        onClick: (e) => {
          e.stopPropagation();
          this.templateMenuOpen = !this.templateMenuOpen;
          this.tplPopoverEl.classList.toggle("is-hidden", !this.templateMenuOpen);
        },
      }, [
        el("span", { className: "ch-btn-icon-sm", html: ICONS.newDoc }),
        el("span", { className: "ch-topbar-create-lbl", text: "新建" }),
        el("span", { className: "ch-btn-icon-xs", html: ICONS.chevronDown }),
      ])
    );
    tplWrap.appendChild(this.tplPopoverEl);

    const right = el("div", { className: "ch-topbar-right" }, [
      el("div", { className: "ch-topbar-clock", title: "点击打开今日日记", onClick: () => actions.openDailyNote(todayISO()) }, [
        el("strong", { "data-topbar-time": "1", text: clk.time }),
        el("span", { "data-topbar-date": "1", text: clk.date }),
      ]),
      el("button", {
        className: "ch-topbar-digest-btn",
        type: "button",
        title: "一键汇总今日完成任务、收支、财务提醒与编辑文档，追加写入 Daily Note",
        "aria-label": "汇总写入今日日记",
        onClick: () => actions.openDailyDigestModal(),
      }, [
        el("span", { className: "ch-btn-icon-xs", html: ICONS.fileText }),
        el("span", { text: "复盘入日记" }),
      ]),
      el("button", {
        className: "ch-top-icon-btn",
        type: "button",
        title: "扫描思源笔记里的 - [ ] 待办",
        "aria-label": "扫描笔记待办",
        html: ICONS.inbox,
        onClick: () => actions.openSiYuanTodoScanner(),
      }),
      tplWrap,
    ]);
    bar.appendChild(right);

    container.appendChild(bar);
  }

  async runAiOmnibox() {
    const text = this.aiQuery.trim();
    if (!text) {
      this.ctx.bridge.notify("请输入一句话，例如：午饭牛肉面 38 微信");
      return;
    }
    this.aiLoading = true;
    this.paintAiPreview();
    try {
      this.aiPreview = await this.ctx.ai.parseOmnibox(text);
    } finally {
      this.aiLoading = false;
      this.paintAiPreview();
    }
  }

  paintAiPreview() {
    if (!this.previewHost) return;
    this.previewHost.innerHTML = "";

    if (this.aiLoading) {
      this.previewHost.appendChild(
        el("div", { className: "ch-ai-preview-card is-loading" }, [
          el("span", { className: "ch-btn-icon-sm", html: ICONS.sparkles }),
          el("span", { text: "正在智能识别内容并自动填表..." }),
        ])
      );
      return;
    }

    const res = this.aiPreview;
    if (!res) return;

    const { store, bridge, actions } = this.ctx;
    const badgeInfo = MODULE_BADGES[res.module] || { label: "识别结果", tone: "accent" };
    let desc = "";

    if (res.module === "accounting") {
      desc = (res.items || [])
        .map((i) => `${i.type === "income" ? "收入" : "支出"} ${formatMoney(i.amount)} · ${i.category} (${i.account}) ${i.note || ""}`)
        .join(" ｜ ");
    } else if (res.module === "grant_expense") {
      const g = store.state.grants.find((x) => x.id === res.grantId);
      const c = g?.categories?.find((x) => x.id === res.categoryId);
      desc = `${g?.name?.slice(0, 14) || "科研课题"} · ${c?.name || "经费"} · ${formatMoney(res.amount)} · ${res.title}`;
    } else if (res.module === "receivable_paid") {
      desc = `确认到账：${res.summary}`;
    } else if (res.module === "literature") {
      desc = `《${res.title}》${res.journal ? ` · ${res.journal}` : ""}${res.year ? ` (${res.year})` : ""}${res.method ? ` · ${res.method}` : ""}`;
    } else if (res.module === "task") {
      const list = Array.isArray(res.items) && res.items.length ? res.items : [res];
      desc = list.length > 1
        ? `共识别 ${list.length} 项待办：` + list.map((t, idx) => `${idx + 1}. ${t.title}${t.dueDate ? `(${t.dueDate})` : ""}`).join(" ｜ ")
        : `${list[0].title}${list[0].dueDate ? ` · 截止 ${list[0].dueDate}` : ""}${list[0].priority === "high" ? " · 高优先" : ""}`;
    }

    const commit = async () => {
      if (res.module === "accounting") {
        (res.items || []).forEach((item) => store.addAccountingEntry(item));
        bridge.notify(`已入账 ${res.items.length} 笔收支`);
      } else if (res.module === "grant_expense") {
        if (res.grantId) {
          store.addGrantExpense(res.grantId, res);
          bridge.notify(`已登记科研经费支出 ${formatMoney(res.amount)}`);
        }
      } else if (res.module === "receivable_paid") {
        if (res.recId && res.instId) {
          store.toggleInstallmentPaid(res.recId, res.instId);
          bridge.notify("已确认该笔货款到账 ✓");
        }
      } else if (res.module === "literature") {
        const docId = await bridge.createLiteratureDoc(actions.resolveLiteratureNotebookId(), res);
        if (docId) {
          bridge.notify("已在思源创建文献阅读笔记");
          await actions.refreshLiteratureDocs();
        }
      } else if (res.module === "task") {
        const list = Array.isArray(res.items) && res.items.length ? res.items : [res];
        list.forEach((t) => store.addTask(t));
        bridge.notify(list.length > 1 ? `已批量添加 ${list.length} 项待办任务 ✓` : `已添加待办任务：${list[0].title}`);
      }
      this.aiQuery = "";
      this.aiPreview = null;
      const inp = this.hostContainer?.querySelector(".ch-search-input");
      if (inp) inp.value = "";
      this.paintAiPreview();
    };

    const openDetail = () => {
      this.aiPreview = null;
      this.paintAiPreview();
      if (res.module === "accounting" && res.items?.[0]) {
        actions.openQuickAccountingModal(res.items[0]);
      } else if (res.module === "grant_expense" && res.grantId) {
        actions.openGrantExpenseModal(res.grantId, res);
      } else if (res.module === "literature") {
        actions.openLiteratureModal(res);
      } else if (res.module === "task") {
        actions.openTaskEditor(res);
      } else if (res.module === "receivable_paid") {
        store.setWorkspaceTab("receivables");
      }
    };

    this.previewHost.appendChild(
      el("div", { className: "ch-ai-preview-card" }, [
        el("div", { className: "ch-ai-preview-main" }, [
          el("span", { className: `ch-status-chip is-${badgeInfo.tone}`, text: badgeInfo.label }),
          el("span", { className: "ch-ai-source-tag", text: res.source === "ai" ? "✨ AI 解析" : "⚡ 本地解析" }),
          el("span", { className: "ch-ai-preview-desc", text: desc }),
        ]),
        el("div", { className: "ch-ai-preview-acts" }, [
          el("button", { className: "ch-mini-text-btn", type: "button", text: "细改", onClick: openDetail }),
          el("button", { className: "ch-gantt-btn is-primary is-sm-h", type: "button", text: "确认写入", onClick: commit }),
          el("button", {
            className: "ch-card-icon-btn",
            type: "button",
            title: "取消",
            html: ICONS.close,
            onClick: () => { this.aiPreview = null; this.paintAiPreview(); },
          }),
        ]),
      ])
    );
  }

  async runSearch() {
    const { bridge, store } = this.ctx;
    const q = this.searchQuery.trim();
    const docs = await bridge.searchDocs(q, 8);

    const results = [];
    if (q) {
      const lower = q.toLowerCase();
      store.state.tasks
        .filter((t) => t.title.toLowerCase().includes(lower))
        .slice(0, 3)
        .forEach((t) => {
          results.push({ type: "task", id: t.id, title: t.title, sub: "任务待办", task: t });
        });
    }

    docs.forEach((d) => {
      results.push({
        type: "doc",
        id: d.docId || d.id,
        title: d.content,
        sub: d.notebookName || "思源文档",
        excerpt: d.excerpt || "",
      });
    });

    if (q) {
      results.push({ type: "create-doc", title: `新建思源笔记「${q}」`, query: q });
      results.push({ type: "create-task", title: `添加待办任务「${q}」`, query: q });
    }

    this.searchResults = results;
    this.selectedIdx = Math.min(this.selectedIdx, Math.max(0, results.length - 1));
    this.renderSearchDropdown();
  }

  renderSearchDropdown() {
    if (!this.dropdownEl) return;
    if (!this.searchOpen || this.searchResults.length === 0) {
      this.dropdownEl.classList.add("is-hidden");
      return;
    }
    this.dropdownEl.classList.remove("is-hidden");
    this.dropdownEl.innerHTML = "";

    this.searchResults.forEach((item, idx) => {
      const iconHtml =
        item.type === "task"
          ? ICONS.checkSquare
          : item.type === "create-doc"
          ? ICONS.newDoc
          : item.type === "create-task"
          ? ICONS.plus
          : ICONS.doc;

      this.dropdownEl.appendChild(
        el("button", {
          className: `ch-search-item ${idx === this.selectedIdx ? "is-selected" : ""}`,
          type: "button",
          onMouseenter: () => {
            this.selectedIdx = idx;
            this.dropdownEl.querySelectorAll(".ch-search-item").forEach((n, i) => n.classList.toggle("is-selected", i === idx));
          },
          onMousedown: (e) => {
            e.preventDefault();
            this.activateSearchResult(item);
          },
        }, [
          el("span", { className: "ch-search-item-icon", html: iconHtml }),
          el("div", { className: "ch-search-item-text" }, [
            el("div", { className: "ch-search-item-title", text: item.title }),
            item.excerpt ? el("div", { className: "ch-search-item-excerpt", text: item.excerpt }) : null,
          ]),
          item.sub ? el("span", { className: "ch-search-item-badge", text: item.sub }) : null,
        ])
      );
    });
  }

  activateSearchResult(item) {
    const { bridge, actions } = this.ctx;
    this.closeSearch();
    if (item.type === "doc") bridge.openDoc(item.id);
    else if (item.type === "task") actions.openTaskEditor(item.task);
    else if (item.type === "create-doc") actions.openNewDocModal(item.query);
    else if (item.type === "create-task") actions.openTaskEditor({ title: item.query });
  }

  closeSearch() {
    this.searchOpen = false;
    if (this.dropdownEl) this.dropdownEl.classList.add("is-hidden");
  }
}
