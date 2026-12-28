/* Persistent Grouped Left Navigation Sidebar ("功能分区侧边栏"):
   - Clear 3-group mental model: 每日总控 | 知识与科研 | 财务与回款
   - Live badges on every module (overdue receivables, open tasks, missing grant vouchers, reading papers)
   - Direct Notebook Quick-Tree with Morandi spine colors & active subfolder drill-down
   - Bottom compact Pomodoro timer + AI & Settings triggers */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import { todayISO } from "../utils/date.js";
import { formatMoneyCompact } from "../utils/format.js";
import { canDropDocsOnTarget } from "../siyuan-bridge.js";
import { resolveNotebookPalette } from "./notebook-shelf.js";
import { buildNotebookFolderTree } from "./notebook-workspace.js";

function formatMMSS(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export class SidebarComponent {
  constructor(ctx, focusComp) {
    this.ctx = ctx;
    this.focusComp = focusComp;
    this.notebooksExpanded = true;
    this.pomoMenuOpen = false;
    this.hostEl = null;
  }

  render(container, { literatureDocs = [], notebooksOverview = [], activeNotebookId = "", activeFolderHpath = "", activeNotebookDocs = [] } = {}) {
    this.hostEl = container;
    this._lastArgs = { literatureDocs, notebooksOverview, activeNotebookId, activeFolderHpath, activeNotebookDocs };
    this.focusComp.container = container;
    this.focusComp.startTicker();

    const { store, actions } = this.ctx;
    const settings = store.state.settings;
    const collapsed = Boolean(settings.sidebarCollapsed);
    const activeTab = store.state.activeWorkspaceTab || "overview";

    const today = todayISO();
    const openTasksCount = (store.state.tasks || []).filter((t) => t.status !== "done").length;
    const recSummary = store.getReceivablesSummary();
    const grantSummary = store.getGrantsSummary();
    const propSummary = store.getProposalsSummary();
    const accSummary = store.getMonthlyAccountingSummary(today.slice(0, 7));
    const readingCount = (literatureDocs || []).filter((d) => d.status === "reading").length;

    const customMeta = settings.notebookShelf?.customMeta || {};
    const orderedNbs = [...(notebooksOverview || [])].sort(
      (a, b) => (customMeta[b.id]?.pinned ? 1 : 0) - (customMeta[a.id]?.pinned ? 1 : 0)
    );
    const visibleNbs = orderedNbs.filter((n) => !customMeta[n.id]?.hidden || n.id === activeNotebookId);

    container.innerHTML = "";
    container.classList.toggle("is-collapsed", collapsed);

    const rail = el("div", { className: `ch-sidebar-inner ${collapsed ? "is-collapsed" : ""}` });

    /* 1. Brand Header + Collapse Button */
    rail.appendChild(
      el("div", { className: "ch-sb-brand" }, [
        !collapsed
          ? el("button", {
              className: "ch-sb-brand-btn",
              type: "button",
              title: "点击回今日总览；双击修改工作台标题",
              onClick: () => store.setWorkspaceTab("overview"),
              onDblclick: () => actions.promptRenameTitle(),
            }, [
              el("span", { className: "ch-sb-logo-dot" }),
              el("span", { className: "ch-sb-brand-name", text: settings.title || "我的工作台" }),
            ])
          : null,
        el("button", {
          className: "ch-sb-collapse-btn",
          type: "button",
          title: collapsed ? "展开侧边导航栏" : "收起侧边导航栏",
          "aria-label": collapsed ? "展开侧边栏" : "收起侧边栏",
          html: collapsed ? ICONS.chevronsRight : ICONS.chevronsLeft,
          onClick: () => store.mutate((s) => { s.settings.sidebarCollapsed = !s.settings.sidebarCollapsed; }, "all"),
        }),
      ])
    );

    /* 2. Grouped Module Navigation */
    const navScroll = el("nav", { className: "ch-sb-nav", "aria-label": "工作台模块导航" });

    const makeNavBtn = ({ key, label, icon, badge = "", badgeTone = "", onClick, activeOverride = null }) => {
      const isAct = activeOverride !== null ? activeOverride : activeTab === key;
      return el("button", {
        className: `ch-sb-item ${isAct ? "is-active" : ""}`,
        type: "button",
        title: collapsed ? `${label}${badge ? ` (${badge})` : ""}` : label,
        onClick: onClick || (() => store.setWorkspaceTab(key)),
      }, [
        el("span", { className: "ch-sb-item-icon", html: ICONS[icon] }),
        !collapsed ? el("span", { className: "ch-sb-item-label", text: label }) : null,
        !collapsed && badge
          ? el("span", { className: `ch-sb-badge ${badgeTone ? `is-${badgeTone}` : ""}`, text: String(badge) })
          : null,
      ]);
    };

    // Group 1: 每日总控
    const g1 = el("div", { className: "ch-sb-group is-domain-daily" });
    if (!collapsed) g1.appendChild(el("div", { className: "ch-sb-group-title", text: "每日总控" }));
    g1.appendChild(makeNavBtn({ key: "overview", label: "今日总览", icon: "home" }));
    g1.appendChild(makeNavBtn({ key: "tasks", label: "任务待办", icon: "checkSquare", badge: openTasksCount || "" }));
    g1.appendChild(
      makeNavBtn({
        key: "daily",
        label: "今日日记",
        icon: "calendar",
        badge: "↗",
        activeOverride: false,
        onClick: () => actions.openDailyNote(today),
      })
    );
    navScroll.appendChild(g1);

    // Group 2: 知识与科研
    const g2 = el("div", { className: "ch-sb-group is-domain-research" });
    if (!collapsed) g2.appendChild(el("div", { className: "ch-sb-group-title", text: "知识与科研" }));
    const nbNavBtn = makeNavBtn({
      key: "notebooks",
      label: "我的本子",
      icon: "book",
      badge: visibleNbs.length || "",
      onClick: () => {
        if (activeTab === "notebooks") {
          this.notebooksExpanded = !this.notebooksExpanded;
          this.render(container, this._lastArgs);
        } else {
          actions.openNotebookWorkspace(visibleNbs[0] || orderedNbs[0]);
        }
      },
    });
    // Auto-expand sidebar notebooks list when user drags a document over "我的本子"
    nbNavBtn.addEventListener("dragover", (e) => {
      if (this.ctx.dragState?.docs?.length && !this.notebooksExpanded) {
        e.preventDefault();
        this.notebooksExpanded = true;
        this.render(container, this._lastArgs);
      }
    });
    g2.appendChild(nbNavBtn);

    const bindSidebarDropTarget = (btn, target) => {
      btn.addEventListener("dragover", (e) => {
        const dragDocs = this.ctx.dragState?.docs;
        if (!dragDocs?.length) return;
        const check = canDropDocsOnTarget(dragDocs, target);
        if (!check.allowed) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        btn.classList.add("is-drop-over");
      });
      btn.addEventListener("dragleave", (e) => {
        if (btn.contains(e.relatedTarget)) return;
        btn.classList.remove("is-drop-over");
      });
      btn.addEventListener("drop", async (e) => {
        const dragDocs = this.ctx.dragState?.docs;
        btn.classList.remove("is-drop-over");
        if (!dragDocs?.length) return;
        e.preventDefault();
        e.stopPropagation();
        actions.setDragState?.(null);
        await actions.moveDocsByDrag?.(dragDocs, target);
      });
      return btn;
    };

    // Inline Notebook Quick-Jump + Nested Active Folder Tree (when sidebar expanded)
    if (!collapsed && this.notebooksExpanded && visibleNbs.length) {
      const nbSubList = el("div", { className: "ch-sb-nb-list" });
      const activeTree = activeTab === "notebooks" && activeNotebookDocs?.length
        ? buildNotebookFolderTree(activeNotebookDocs)
        : null;

      visibleNbs.forEach((nb, idx) => {
        const pal = resolveNotebookPalette(nb, customMeta, idx);
        const isCurNb = activeTab === "notebooks" && activeNotebookId === nb.id;

        const nbRowBtn = el("button", {
          className: `ch-sb-nb-row ${isCurNb ? "is-active" : ""}`,
          type: "button",
          dataset: { nbId: nb.id },
          title: `进入「${nb.name}」(${nb.docCount || 0} 篇) · 支持拖放笔记归类`,
          style: { "--nb-spine": pal.spine, "--nb-cover": pal.cover },
          onClick: () => actions.openNotebookWorkspace(nb, { hpath: "" }),
        }, [
          el("span", { className: "ch-sb-nb-dot" }),
          el("span", { className: "ch-sb-nb-name", text: nb.name }),
          el("span", { className: "ch-sb-drop-pill", text: "移入" }),
          el("span", { className: "ch-sb-nb-cnt", text: String(nb.docCount ?? 0) }),
        ]);
        bindSidebarDropTarget(nbRowBtn, {
          toNotebookId: nb.id,
          toParentDocId: "",
          toParentHpath: "",
          label: nb.name,
        });
        nbSubList.appendChild(nbRowBtn);

        // Nested subfolder tree right under active notebook!
        if (isCurNb && activeTree) {
          const folderNodes = activeTree.children.filter((c) => c.isFolder);
          if (folderNodes.length) {
            const subWrap = el("div", { className: "ch-sb-folder-tree" });
            const renderBranch = (nodes, depth) => {
              nodes.forEach((node) => {
                if (!node.isFolder) return;
                const isCurFolder = activeFolderHpath === node.hpath;
                const isAnc = activeFolderHpath.startsWith(`${node.hpath}/`);
                const childCnt = node.doc ? Math.max(0, node.totalDocs - 1) : node.totalDocs;
                const folderBtn = el("button", {
                  className: `ch-sb-folder-row ${isCurFolder ? "is-current" : ""} ${isAnc ? "is-ancestor" : ""}`,
                  type: "button",
                  dataset: { folderHpath: node.hpath },
                  style: { paddingLeft: `${8 + depth * 12}px`, "--nb-spine": pal.spine },
                  title: `${node.hpath}（${childCnt} 篇下级文档）· 支持拖放笔记归入`,
                  onClick: () => actions.openNotebookWorkspace(nb, { hpath: node.hpath }),
                }, [
                  el("span", { className: "ch-btn-icon-xs ch-sb-folder-ico", html: ICONS.folder }),
                  el("span", { className: "ch-sb-folder-lbl", text: node.name }),
                  el("span", { className: "ch-sb-drop-pill", text: "移入" }),
                  el("span", { className: "ch-sb-nb-cnt", text: String(childCnt) }),
                ]);
                if (node.doc?.id) {
                  bindSidebarDropTarget(folderBtn, {
                    toNotebookId: nb.id,
                    toParentDocId: node.doc.id,
                    toParentHpath: node.hpath,
                    label: `${nb.name} / ${node.name}`,
                  });
                }
                subWrap.appendChild(folderBtn);
                const deeper = node.children.filter((c) => c.isFolder);
                if (deeper.length && (isCurFolder || isAnc || depth < 1)) {
                  renderBranch(deeper, depth + 1);
                }
              });
            };
            renderBranch(folderNodes, 0);
            nbSubList.appendChild(subWrap);
          }
        }
      });
      nbSubList.appendChild(
        el("button", {
          className: "ch-sb-add-nb-btn",
          type: "button",
          title: "新建与上方本子同级的思源顶层笔记本",
          text: "+ 新建顶层本子",
          onClick: () => actions.openNewNotebookModal(),
        })
      );
      g2.appendChild(nbSubList);
    }

    if (!store.isModuleHidden("literature")) {
      g2.appendChild(makeNavBtn({ key: "literature", label: "文献阅读", icon: "bookOpen", badge: readingCount ? `${readingCount}精读` : "" }));
    }
    if (!store.isModuleHidden("proposals")) {
      g2.appendChild(
        makeNavBtn({
          key: "proposals",
          label: "课题写作",
          icon: "penTool",
          badge: propSummary.activeCount ? `${propSummary.activeCount}在写` : `${propSummary.categoryCount}类`,
        })
      );
    }
    if (!store.isModuleHidden("grants")) {
      g2.appendChild(
        makeNavBtn({
          key: "grants",
          label: "科研经费",
          icon: "flask",
          badge: grantSummary.incompleteExpenseCount > 0 ? `${grantSummary.incompleteExpenseCount}缺件` : "",
          badgeTone: grantSummary.incompleteExpenseCount > 0 ? "amber" : "",
        })
      );
    }
    if (!store.isModuleHidden("creator")) {
      g2.appendChild(
        makeNavBtn({
          key: "creator",
          label: "内容工坊",
          icon: "layoutCard",
          badge: "图文",
        })
      );
    }
    navScroll.appendChild(g2);

    // Group 3: 财务与回款 (auto-hidden when both cards are hidden!)
    const showAcc = !store.isModuleHidden("accounting");
    const showRec = !store.isModuleHidden("receivables");
    if (showAcc || showRec) {
      const g3 = el("div", { className: "ch-sb-group is-domain-finance" });
      if (!collapsed) g3.appendChild(el("div", { className: "ch-sb-group-title", text: "财务与回款" }));
      if (showAcc) {
        g3.appendChild(
          makeNavBtn({
            key: "accounting",
            label: "个人记账",
            icon: "wallet",
            badge: accSummary.expense > 0 ? formatMoneyCompact(accSummary.expense) : "",
          })
        );
      }
      if (showRec) {
        g3.appendChild(
          makeNavBtn({
            key: "receivables",
            label: "货款回收",
            icon: "coins",
            badge: recSummary.overdueCount > 0 ? `${recSummary.overdueCount}逾期` : "",
            badgeTone: recSummary.overdueCount > 0 ? "warn" : "",
          })
        );
      }
      navScroll.appendChild(g3);
    }

    rail.appendChild(navScroll);

    /* 3. Bottom Compact Focus Pomodoro + AI & Settings Bar */
    const footer = el("div", { className: "ch-sb-footer" });
    const f = store.state.focus;
    const activeTask = store.state.tasks.find((t) => t.id === f.taskId) || store.state.tasks.find((t) => t.status !== "done");

    if (!collapsed) {
      const curDurationMin = Math.max(1, Math.round((f.durationSec || 1500) / 60));
      let customMinDraft = String(curDurationMin);
      const togglePomoMenu = (e) => {
        if (e) e.stopPropagation();
        this.pomoMenuOpen = !this.pomoMenuOpen;
        this.render(container, this._lastArgs || {});
        if (this.pomoMenuOpen) {
          requestAnimationFrame(() => {
            const inp = container.querySelector(".ch-sb-pomo-popover .ch-pomo-custom-inp");
            if (inp) { inp.focus(); inp.select(); }
          });
        }
      };

      const pomoAnchor = el("div", { className: "ch-sb-pomo-anchor" });

      if (this.pomoMenuOpen) {
        const applyCustom = () => {
          if (this.focusComp.setCustomDuration(customMinDraft, f.mode)) {
            this.pomoMenuOpen = false;
            this.render(container, this._lastArgs || {});
          }
        };
        const presetMins = f.mode === "break" ? [5, 10, 15, 20] : [15, 25, 35, 45, 60];
        pomoAnchor.appendChild(
          el("div", { className: "ch-sb-pomo-popover", onClick: (e) => e.stopPropagation() }, [
            el("div", { className: "ch-sb-pomo-pop-head" }, [
              el("div", { className: "ch-sb-pomo-mode-tabs" }, [
                el("button", {
                  className: `ch-mini-text-btn ${f.mode !== "break" ? "is-accent" : ""}`,
                  type: "button",
                  text: "专注",
                  onClick: () => {
                    this.focusComp.resetTimer(null, "focus");
                    this.render(container, this._lastArgs || {});
                  },
                }),
                el("button", {
                  className: `ch-mini-text-btn ${f.mode === "break" ? "is-accent" : ""}`,
                  type: "button",
                  text: "休息",
                  onClick: () => {
                    this.focusComp.resetTimer(null, "break");
                    this.render(container, this._lastArgs || {});
                  },
                }),
              ]),
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                title: "重置当前倒计时",
                text: "重置",
                onClick: () => {
                  this.focusComp.resetTimer();
                  this.render(container, this._lastArgs || {});
                },
              }),
            ]),
            el("div", { className: "ch-sb-pomo-pop-pills" }, presetMins.map((m) =>
              el("button", {
                className: `ch-popover-pill ${curDurationMin === m ? "is-active" : ""}`,
                type: "button",
                text: `${m}分`,
                onClick: () => {
                  this.focusComp.setCustomDuration(m, f.mode);
                  this.pomoMenuOpen = false;
                  this.render(container, this._lastArgs || {});
                },
              })
            )),
            el("div", { className: "ch-pomo-custom-row" }, [
              el("input", {
                className: "ch-input ch-pomo-custom-inp",
                type: "number",
                min: "1",
                max: "180",
                value: customMinDraft,
                placeholder: "分钟",
                onInput: (e) => { customMinDraft = e.target.value; },
                onKeydown: (e) => {
                  if (e.key === "Enter") applyCustom();
                  if (e.key === "Escape") { this.pomoMenuOpen = false; this.render(container, this._lastArgs || {}); }
                },
              }),
              el("span", { className: "ch-pomo-custom-unit", text: "分" }),
              el("button", { className: "ch-mini-text-btn is-accent", type: "button", text: "设定", onClick: applyCustom }),
            ]),
            el("div", { className: "ch-sb-pomo-pop-foot", text: `今日已完成 ${f.sessionsToday || 0} 个番茄` }),
          ])
        );
      }

      const pomoWrap = el("div", { className: `ch-sb-pomo ${f.running ? "is-running" : ""} ${f.mode === "break" ? "is-break" : ""}` }, [
        el("div", { className: "ch-sb-pomo-info" }, [
          el("div", { className: "ch-sb-pomo-top" }, [
            el("button", {
              className: "ch-sb-pomo-time-btn",
              type: "button",
              title: "点击自定义番茄钟时长（1～180分钟）或切换专注/休息",
              onClick: togglePomoMenu,
            }, [
              el("span", { className: "ch-sb-pomo-time", "data-focus-time": "1", text: formatMMSS(f.remainingSec) }),
              el("span", { className: "ch-sb-pomo-mode", text: f.mode === "break" ? "休息" : f.running ? "专注中" : "专注" }),
              el("span", { className: "ch-sb-pomo-edit-tag", text: "改时长" }),
            ]),
          ]),
          el("div", {
            className: "ch-sb-pomo-task",
            title: activeTask ? `点击切换专注任务：${activeTask.title}` : "点击选择专注任务",
            text: activeTask ? activeTask.title : "点击选择专注任务",
            onClick: () => actions.openFocusTaskPicker(),
          }),
        ]),
        el("button", {
          className: "ch-sb-pomo-play",
          type: "button",
          title: f.running ? "暂停番茄钟" : "开始专注",
          html: f.running ? ICONS.pause : ICONS.play,
          onClick: () => this.focusComp.togglePlayPause(),
        }),
      ]);
      pomoAnchor.appendChild(pomoWrap);
      footer.appendChild(pomoAnchor);
    }

    const aiReady = this.ctx.ai?.isConfigured();
    const isYingPalette = (settings.colorTheme || "kami-ink") === "ying-brand";
    footer.appendChild(
      el("div", { className: "ch-sb-util-row" }, [
        el("button", {
          className: `ch-sb-util-btn ${aiReady ? "is-on" : ""}`,
          type: "button",
          title: aiReady ? "AI 模型已连接（点击管理）" : "配置 AI 接口（当前内置中文智能解析）",
          onClick: () => actions.openSettingsModal("ai"),
        }, [
          el("span", { className: "ch-btn-icon-sm", html: ICONS.sparkles }),
          !collapsed ? el("span", { text: aiReady ? "AI 已连" : "AI 配置" }) : null,
        ]),
        el("button", {
          className: `ch-sb-util-btn is-swatch-toggle ${isYingPalette ? "is-ying" : ""}`,
          type: "button",
          title: isYingPalette ? "当前：暖米靛蓝（点击切换回纸墨青黛）" : "当前：纸墨青黛（点击切换暖米靛蓝）",
          "aria-label": "切换主题配色",
          onClick: () => actions.toggleQuickColorTheme(),
        }, [
          el("span", { className: `ch-sb-palette-dot ${isYingPalette ? "is-ying" : "is-kami"}` }),
        ]),
        el("button", {
          className: "ch-sb-util-btn",
          type: "button",
          title: "外观、字体与模块设置",
          onClick: () => actions.openSettingsModal("appearance"),
        }, [
          el("span", { className: "ch-btn-icon-sm", html: ICONS.settings }),
          !collapsed ? el("span", { text: "设置" }) : null,
        ]),
      ])
    );

    rail.appendChild(footer);
    container.appendChild(rail);
  }
}
