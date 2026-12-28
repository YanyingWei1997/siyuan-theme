/* Main SiYuan Workbench Controller — Cockpit App Shell
   Fixed Left Grouped Sidebar + Fixed Top AI Command Bar + Zero-Scroll Overview Bento / Full-Width Module Stages */

import { el } from "./utils/dom.js";
import { ICONS } from "./utils/icons.js";
import { canDropDocsOnTarget } from "./siyuan-bridge.js";
import { WorkbenchStore } from "./store.js";
import { AIEngine } from "./ai-engine.js";
import { ZoteroBridge } from "./zotero-bridge.js";
import { WeChatPublisher } from "./wechat-publisher.js";
import { FocusDialComponent } from "./components/focus-dial.js";
import { SidebarComponent } from "./components/sidebar.js";
import { HeaderComponent } from "./components/header.js";
import { OverviewComponent } from "./components/overview.js";
import { NotebookWorkspaceComponent } from "./components/notebook-workspace.js";
import { LiteratureComponent } from "./components/literature.js";
import { ProposalsComponent } from "./components/proposals.js";
import { GrantsComponent } from "./components/grants.js";
import { ReceivablesComponent } from "./components/receivables.js";
import { AccountingComponent } from "./components/accounting.js";
import { TasksWorkspaceComponent } from "./components/tasks-workspace.js";
import { CreatorStudioComponent } from "./components/creator-studio.js";
import { ModalManager } from "./components/modals.js";

export class CarrotHomeWorkbench {
  constructor(mountEl, bridge) {
    this.mountEl = mountEl;
    this.bridge = bridge;
    this.store = new WorkbenchStore(bridge);
    this.ai = new AIEngine(bridge, this.store);
    this.zotero = new ZoteroBridge(bridge, this.store);
    this.wechat = new WeChatPublisher(bridge, this.store);

    this.notebooks = [];
    this.notebooksOverview = [];
    this.recentDocs = [];
    this.nativeBookmarks = [];
    this.literatureDocs = [];

    this.rootEl = null;
    this.bgEl = null;
    this.sidebarHost = null;
    this.headerHost = null;
    this.viewportHost = null;
    this.toastHost = null;

    this.themeObserver = null;
    this.unsubStore = null;
    this._dropTargets = new WeakMap();
    this._activePointerDrag = null;
    this._suppressNextClick = false;
    this._suppressClickTimer = null;

    this._onCapturePointerDown = () => {
      this._suppressNextClick = false;
    };
    this._onCaptureClick = (e) => {
      if (this._suppressNextClick) {
        this._suppressNextClick = false;
        e.preventDefault();
        e.stopPropagation();
      }
    };

    this.ctx = {
      bridge: this.bridge,
      store: this.store,
      ai: this.ai,
      zotero: this.zotero,
      wechat: this.wechat,
      notebooks: this.notebooks,
      notebooksOverview: this.notebooksOverview,
      dragState: null,
      actions: {},
    };

    this.focusComp = new FocusDialComponent(this.ctx);
    this.sidebarComp = new SidebarComponent(this.ctx, this.focusComp);
    this.headerComp = new HeaderComponent(this.ctx);
    this.overviewComp = new OverviewComponent(this.ctx);
    this.notebookWsComp = new NotebookWorkspaceComponent(this.ctx);
    this.notebookWsComp.onStateSync = () => this.renderSidebar();
    this.literatureComp = new LiteratureComponent(this.ctx);
    this.proposalsComp = new ProposalsComponent(this.ctx);
    this.grantsComp = new GrantsComponent(this.ctx);
    this.receivablesComp = new ReceivablesComponent(this.ctx);
    this.accountingComp = new AccountingComponent(this.ctx);
    this.tasksComp = new TasksWorkspaceComponent(this.ctx);
    this.creatorComp = new CreatorStudioComponent(this.ctx);
    this.modals = null;

    this._onDocClick = (e) => {
      if (!e.target.closest(".ch-search-box")) this.headerComp.closeSearch();
      if (!e.target.closest(".ch-tpl-anchor") && this.headerComp.templateMenuOpen) {
        this.headerComp.closeTemplateMenu();
      }
      if (!e.target.closest(".ch-pop-anchor") && (this.tasksComp.moreMenuOpen || this.tasksComp.viewMenuOpen)) {
        this.tasksComp.moreMenuOpen = false;
        this.tasksComp.viewMenuOpen = false;
        this.renderActiveWorkspace();
      }
      if (!e.target.closest(".ch-sb-pomo-anchor") && this.sidebarComp.pomoMenuOpen) {
        this.sidebarComp.pomoMenuOpen = false;
        this.renderSidebar();
      }
    };

    this._onToastEvent = (e) => {
      if (e.detail?.msg) this.showToast(e.detail.msg, e.detail.isError);
    };

    this._onKeydown = (e) => {
      if (this.modals?.backdropEl) return;
      if (e.altKey && e.key === "ArrowLeft") {
        if (this.store.goBackTab()) {
          e.preventDefault();
        }
      }
    };
  }

  bindActions() {
    const self = this;
    this.ctx.actions = {
      openTaskEditor: (task) => self.modals.openTaskEditor(task),
      openQuickDateModal: (task) => self.modals.openQuickDateModal(task),
      openStickyEditor: (note) => self.modals.openStickyEditor(note),
      openStickyManager: () => self.modals.openStickyManager(),
      openFocusTaskPicker: () => self.modals.openFocusTaskPicker(),
      openSiYuanTodoScanner: () => self.modals.openSiYuanTodoScanner(),
      openBookmarkPicker: () => self.modals.openBookmarkPicker(),
      openNotebookWorkspace: (nb, opts = {}) => {
        if (nb?.id) {
          self.notebookWsComp.activeNotebookId = nb.id;
          self.notebookWsComp.currentHpath = opts.hpath || "";
        }
        if (opts.showHidden !== undefined) self.notebookWsComp.showHidden = Boolean(opts.showHidden);
        self.notebookWsComp.searchQuery = "";
        self.notebookWsComp.viewMode = "hierarchy";
        if (self.store.state.activeWorkspaceTab === "notebooks") {
          self.notebookWsComp.selectNotebook(self.notebookWsComp.activeNotebookId, { hpath: self.notebookWsComp.currentHpath });
        } else {
          self.store.setWorkspaceTab("notebooks");
        }
      },
      openNotebookModal: (nb, opts) => self.ctx.actions.openNotebookWorkspace(nb, opts),
      openNotebookCustomizeModal: (nb) => self.modals.openNotebookCustomizeModal(nb),
      openNewNotebookModal: (opts = {}) => self.modals.openNewNotebookModal(opts),
      confirmDeleteNotebook: (nb, docCount = null) => {
        const overviewItem = (self.notebooksOverview || []).find((n) => n.id === nb?.id);
        const cachedDocs = self.notebookWsComp.docsCache.get(nb?.id);
        const resolvedCount =
          docCount !== null && docCount !== undefined
            ? Number(docCount)
            : Array.isArray(cachedDocs)
              ? cachedDocs.length
              : Number(overviewItem?.docCount || 0);
        self.modals.openDeleteNotebookConfirmModal(nb, {
          docCount: resolvedCount,
          onDeleted: async () => {
            self.applyOptimisticNotebookRemoval(nb?.id || "");
            await self.refreshSiYuanData();
            self.schedulePostMutationSync();
          },
        });
      },
      openNewDocModal: (title, notebookId, subDir) => self.modals.openNewDocModal(title, notebookId, subDir),
      openSceneTemplateModal: (tplKey) => self.modals.openSceneTemplateModal(tplKey),
      openMilestoneModal: (ms) => self.modals.openMilestoneModal(ms),
      openCustomModal: (opts) => self.modals.open(opts),
      openDailyDigestModal: () => self.modals.openDailyDigestModal(),
      openWeChatConfigModal: () => self.modals.openWeChatConfigModal(),
      openDocInCreatorStudio: async (docId, docMeta = null) => {
        if (docMeta && !self.recentDocs.some((d) => d.id === docId)) {
          self.recentDocs = [docMeta, ...self.recentDocs];
        }
        self.store.setWorkspaceTab("creator");
        await self.creatorComp.loadSiYuanDoc(docId);
      },
      confirmDeleteDoc: (doc, opts = {}) => {
        self.modals.openDeleteDocConfirmModal(doc, {
          ...opts,
          onDeleted: async () => {
            const deletedHpath = doc?.hpath || "";
            if (deletedHpath && self.notebookWsComp.currentHpath === deletedHpath) {
              const segs = deletedHpath.split("/").filter(Boolean);
              segs.pop();
              self.notebookWsComp.currentHpath = segs.length ? `/${segs.join("/")}` : "";
            }
            // Instant 0ms optimistic removal so deleted doc disappears immediately despite SiYuan SQLite index lag!
            self.applyOptimisticDocRemoval(doc);
            await self.refreshSiYuanData();
            self.schedulePostMutationSync();
            if (opts.onDeleted) await opts.onDeleted();
          },
        });
      },
      toggleQuickColorTheme: () => {
        const cur = self.store.state.settings.colorTheme || "kami-ink";
        const next = cur === "ying-brand" ? "kami-ink" : "ying-brand";
        self.store.applyColorTheme(next);
        self.bridge.notify(next === "ying-brand" ? "已切换为「YING 暖米靛蓝」配色" : "已切换为「纸墨青黛 · 高对比精修」配色");
      },
      openSettingsModal: (tab) => self.modals.openSettingsModal(tab),
      openOrganizeDocsModal: (opts) => self.modals.openOrganizeDocsModal(opts),
      openLiteratureModal: (doc, nbId) => self.modals.openLiteratureModal(doc, nbId || self.literatureComp.resolveNotebookId()),
      resolveLiteratureNotebookId: () => self.literatureComp.resolveNotebookId(),
      openGrantModal: (grant) => self.modals.openGrantModal(grant),
      openGrantExpenseModal: (grantId, exp) => self.modals.openGrantExpenseModal(grantId, exp),
      openExpenseMaterialsModal: (grantId, expId) => self.modals.openExpenseMaterialsModal(grantId, expId),
      openGrantArchiveLinkModal: (grantId, archiveId) => self.modals.openGrantArchiveLinkModal(grantId, archiveId),
      openGrantComplianceGuide: () => self.modals.openGrantComplianceGuide(),
      openReceivableModal: (rec) => self.modals.openReceivableModal(rec),
      openAddInstallmentModal: (rec) => self.modals.openAddInstallmentModal(rec),
      openQuickAccountingModal: (defaults) => self.modals.openQuickAccountingModal(defaults),
      openAccountingEditModal: (entry) => self.modals.openAccountingEditModal(entry),
      openTransferToGrantModal: (entry) => self.modals.openTransferToGrantModal(entry),
      openBudgetModal: () => self.modals.openBudgetModal(),
      openDailyNote: async (dateISO) => {
        const docId = await self.bridge.openOrCreateDailyNote(
          self.store.state.settings.dailyNoteNotebookId,
          dateISO,
          {
            onBoundNotebook: (nbId) => {
              self.store.mutate((s) => { s.settings.dailyNoteNotebookId = nbId; }, "settings");
            },
          }
        );
        if (docId) {
          self.overviewComp.invalidateCalendarCache();
          await self.refreshSiYuanData();
          self.schedulePostMutationSync(950);
        }
      },
      startFocusForTask: (taskId) => self.focusComp.startFocusForTask(taskId),
      setDragState: (dragPayload) => {
        self.ctx.dragState = dragPayload || null;
        if (self.rootEl) {
          self.rootEl.classList.toggle("is-dragging-docs", Boolean(dragPayload?.docs?.length));
        }
        if (!dragPayload && self.rootEl) {
          self.rootEl.querySelectorAll(".is-drop-over").forEach((n) => n.classList.remove("is-drop-over"));
        }
      },
      registerDropTarget: (node, target) => {
        if (!node || !target) return node;
        node.dataset.chDropTarget = "1";
        self._dropTargets.set(node, target);
        return node;
      },
      attachDocDragHandle: (node, getDocsFn) => {
        if (!node || typeof getDocsFn !== "function") return node;
        node.addEventListener("pointerdown", (e) => self.handleDocPointerDown(e, node, getDocsFn));
        return node;
      },
      moveDocsByDrag: async (docs, target) => {
        const check = canDropDocsOnTarget(docs, target);
        if (!check.allowed) {
          if (check.reason === "self" || check.reason === "descendant") {
            self.bridge.notify("不能将文件夹拖入自身或其下级目录中", true);
          }
          return false;
        }
        const movable = check.movableDocs;
        const targetLabel = target.label || self.bridge.getNotebookName(target.toNotebookId) || "目标本子";
        const res = await self.bridge.moveDocsToTarget(movable, {
          toNotebookId: target.toNotebookId || "",
          toParentDocId: target.toParentDocId || "",
          toParentHpath: target.toParentHpath || "",
        });
        if (!res.ok) {
          self.bridge.notify(res.message || "移动笔记失败", true);
          return false;
        }
        self.applyOptimisticDocMove(movable, target);
        const titleHint = movable.length === 1 ? `「${movable[0].content || "文档"}」` : `${movable.length} 篇笔记`;
        self.bridge.notify(`已将 ${titleHint} 拖入「${targetLabel}」✓`);
        await self.refreshSiYuanData();
        self.schedulePostMutationSync(950);
        return true;
      },
      refreshSiYuanData: () => self.refreshSiYuanData(),
      schedulePostMutationSync: (delayMs = 950) => self.schedulePostMutationSync(delayMs),
      refreshLiteratureDocs: () => self.refreshLiteratureDocs(),
      selectNotebookFilter: async (nbId, nbName) => {
        const nb = self.notebooksOverview.find((n) => n.id === nbId) || { id: nbId, name: nbName };
        self.ctx.actions.openNotebookWorkspace(nb);
      },
      promptRenameTitle: () => {
        let draft = self.store.state.settings.title || "我的工作台";
        self.modals.open({
          title: "修改工作台标题",
          width: 400,
          bodyBuilder: (body) => {
            const inp = el("input", {
              className: "ch-input is-lg",
              type: "text",
              value: draft,
              onInput: (e) => { draft = e.target.value; },
              onKeydown: (e) => {
                if (e.key === "Enter") {
                  self.store.mutate((s) => { s.settings.title = draft.trim() || "我的工作台"; }, "header");
                  self.modals.close();
                }
              },
            });
            body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "新标题" }), inp]));
            requestAnimationFrame(() => inp.focus());
          },
          footerBuilder: (foot) => {
            foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => self.modals.close() }));
            foot.appendChild(el("button", {
              className: "ch-btn is-primary",
              type: "button",
              text: "保存",
              onClick: () => {
                self.store.mutate((s) => { s.settings.title = draft.trim() || "我的工作台"; }, "header");
                self.modals.close();
              },
            }));
          },
        });
      },
      saveCurrentTaskView: () => {
        let viewName = "";
        self.modals.open({
          title: "保存当前筛选为常用视图",
          width: 400,
          bodyBuilder: (body) => {
            const inp = el("input", {
              className: "ch-input is-lg",
              type: "text",
              placeholder: "例如：本周论文与财务冲刺",
              onInput: (e) => { viewName = e.target.value; },
            });
            body.appendChild(el("div", { className: "ch-field" }, [el("label", { text: "视图名称" }), inp]));
            requestAnimationFrame(() => inp.focus());
          },
          footerBuilder: (foot) => {
            foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => self.modals.close() }));
            foot.appendChild(el("button", {
              className: "ch-btn is-primary",
              type: "button",
              text: "保存视图",
              onClick: () => {
                const clean = viewName.trim();
                if (!clean) return;
                self.store.mutate((s) => {
                  const u = s.tasksUI;
                  const existing = u.savedViews.find((v) => v.name === clean);
                  const snap = {
                    name: clean,
                    focusFilter: u.focusFilter,
                    categoryFilter: u.categoryFilter,
                    projectFilter: u.projectFilter,
                    priorityFilter: u.priorityFilter,
                    showCompleted: u.showCompleted,
                  };
                  if (existing) Object.assign(existing, snap);
                  else u.savedViews.push(snap);
                  u.activeViewName = clean;
                }, "tasks");
                self.modals.close();
              },
            }));
          },
        });
      },
    };
  }

  async mount() {
    await this.store.init();
    this.bindActions();
    this.buildShell();
    this.modals = new ModalManager(this.ctx, this.rootEl);
    this.ctx.openModal = (opts) => this.modals.open(opts);
    this.ctx.closeModal = () => this.modals.close();

    document.addEventListener("click", this._onDocClick);
    window.addEventListener("pointerdown", this._onCapturePointerDown, true);
    window.addEventListener("click", this._onCaptureClick, true);
    window.addEventListener("carrot-home-toast", this._onToastEvent);
    window.addEventListener("keydown", this._onKeydown);

    if (typeof MutationObserver !== "undefined") {
      this.themeObserver = new MutationObserver(() => this.applyAppearance());
      this.themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme-mode", "data-kami-palette", "class"],
      });
    }

    this.unsubStore = this.store.subscribe((scope) => this.renderScope(scope));

    this.applyAppearance();
    try {
      await this.refreshSiYuanData();
    } catch (err) {
      console.error("[carrot-home] initial SiYuan data refresh failed:", err);
    }
    this.renderScope("all");
  }

  destroy() {
    this.cancelPointerDrag();
    if (this._postMutationSyncTimer) {
      clearTimeout(this._postMutationSyncTimer);
      this._postMutationSyncTimer = null;
    }
    if (this._suppressClickTimer) {
      clearTimeout(this._suppressClickTimer);
      this._suppressClickTimer = null;
    }
    document.removeEventListener("click", this._onDocClick);
    window.removeEventListener("pointerdown", this._onCapturePointerDown, true);
    window.removeEventListener("click", this._onCaptureClick, true);
    window.removeEventListener("carrot-home-toast", this._onToastEvent);
    window.removeEventListener("keydown", this._onKeydown);
    if (this.themeObserver) this.themeObserver.disconnect();
    if (this.unsubStore) this.unsubStore();
    this.focusComp.destroy();
    this.headerComp.destroy();
    this.modals?.destroy();
    this.mountEl.innerHTML = "";
  }

  /* Pure Pointer-Event Drag-and-Drop controller (100% reliable in macOS SiYuan Electron, bypasses native HTML5 & <button> drag quirks!) */
  handleDocPointerDown(downEvent, sourceEl, getDocsFn) {
    if (downEvent.button !== 0) return;
    if (downEvent.target?.closest?.(".ch-nb-ws-doc-acts, input, select, textarea, a")) return;
    const docs = (getDocsFn() || []).filter((d) => d && d.id);
    if (!docs.length) return;

    this.cancelPointerDrag();
    const startX = downEvent.clientX;
    const startY = downEvent.clientY;
    const session = {
      docs,
      sourceEl,
      startX,
      startY,
      active: false,
      ghostEl: null,
      ghostTargetEl: null,
      hoveredEl: null,
      hoveredTarget: null,
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onCancel, true);
      window.removeEventListener("blur", onCancel);
      window.removeEventListener("keydown", onKey, true);
      if (session.ghostEl) {
        session.ghostEl.remove();
        session.ghostEl = null;
      }
      session.sourceEl?.classList.remove("is-dragging");
      session.hoveredEl?.classList.remove("is-drop-over");
      document.body?.classList.remove("ch-body-dragging");
      this.ctx.actions.setDragState?.(null);
      if (this._activePointerDrag === session) this._activePointerDrag = null;
    };
    session.cleanup = cleanup;

    const activateDrag = (x, y) => {
      session.active = true;
      window.getSelection?.()?.removeAllRanges();
      session.sourceEl?.classList.add("is-dragging");
      document.body?.classList.add("ch-body-dragging");
      this.ctx.actions.setDragState?.({ docs: session.docs });

      const mainLabel =
        session.docs.length === 1
          ? (session.docs[0].content || "未命名文档")
          : `移动 ${session.docs.length} 篇笔记`;
      const trimmed = mainLabel.length > 24 ? `${mainLabel.slice(0, 24)}…` : mainLabel;
      const targetHint = el("span", { className: "ch-drag-ghost-target" });
      const ghost = el("div", { className: "ch-drag-ghost is-live" }, [
        el("span", { className: "ch-btn-icon-xs", html: session.docs.length === 1 ? ICONS.doc : ICONS.folder }),
        el("span", { className: "ch-drag-ghost-title", text: trimmed }),
        targetHint,
      ]);
      ghost.style.transform = `translate3d(${x + 14}px, ${y + 12}px, 0)`;
      document.body.appendChild(ghost);
      session.ghostEl = ghost;
      session.ghostTargetEl = targetHint;
    };

    const updateHoverTarget = (x, y) => {
      const hit = document.elementFromPoint(x, y);
      // Auto-expand sidebar notebooks if collapsed while dragging over "我的本子"
      if (hit?.closest?.("[data-ch-drop-expand-notebooks]") && !this.sidebarComp.notebooksExpanded) {
        this.sidebarComp.notebooksExpanded = true;
        this.renderSidebar();
      }
      // Gentle auto-scroll inside sidebar nav if near top/bottom edge
      const navScroll = this.sidebarHost?.querySelector?.(".ch-sb-nav");
      if (navScroll) {
        const rect = navScroll.getBoundingClientRect();
        if (x >= rect.left && x <= rect.right) {
          if (y > rect.top && y < rect.top + 28) navScroll.scrollTop -= 12;
          else if (y < rect.bottom && y > rect.bottom - 28) navScroll.scrollTop += 12;
        }
      }

      const candidateEl = hit?.closest?.("[data-ch-drop-target]") || null;
      const candidateTarget = candidateEl ? this._dropTargets.get(candidateEl) : null;
      const valid = Boolean(candidateTarget && canDropDocsOnTarget(session.docs, candidateTarget).allowed);
      const nextEl = valid ? candidateEl : null;
      const nextTarget = valid ? candidateTarget : null;

      if (session.hoveredEl !== nextEl) {
        session.hoveredEl?.classList.remove("is-drop-over");
        nextEl?.classList.add("is-drop-over");
        session.hoveredEl = nextEl;
        session.hoveredTarget = nextTarget;
      }
      if (session.ghostEl && session.ghostTargetEl) {
        session.ghostEl.classList.toggle("is-ready", Boolean(nextTarget));
        session.ghostTargetEl.textContent = nextTarget ? `→ 移入「${nextTarget.label || "目标本子"}」` : "";
      }
    };

    const onMove = (e) => {
      if (!session.active) {
        const dist = Math.hypot(e.clientX - session.startX, e.clientY - session.startY);
        if (dist < 6) return;
        activateDrag(e.clientX, e.clientY);
      }
      e.preventDefault();
      if (session.ghostEl) {
        session.ghostEl.style.transform = `translate3d(${e.clientX + 14}px, ${e.clientY + 12}px, 0)`;
      }
      updateHoverTarget(e.clientX, e.clientY);
    };

    const onUp = (e) => {
      const wasActive = session.active;
      if (wasActive) {
        updateHoverTarget(e.clientX, e.clientY);
      }
      const dropTarget = session.hoveredTarget;
      const dragDocs = session.docs;
      cleanup();
      if (wasActive) {
        this._suppressNextClick = true;
        if (this._suppressClickTimer) clearTimeout(this._suppressClickTimer);
        this._suppressClickTimer = setTimeout(() => {
          this._suppressNextClick = false;
          this._suppressClickTimer = null;
        }, 120);
        if (dropTarget) {
          this.ctx.actions.moveDocsByDrag?.(dragDocs, dropTarget);
        }
      }
    };

    const onCancel = () => cleanup();
    const onKey = (e) => {
      if (e.key === "Escape" && session.active) {
        e.preventDefault();
        e.stopPropagation();
        cleanup();
      }
    };

    this._activePointerDrag = session;
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onCancel, true);
    window.addEventListener("blur", onCancel);
    window.addEventListener("keydown", onKey, true);
  }

  cancelPointerDrag() {
    if (this._activePointerDrag?.cleanup) {
      this._activePointerDrag.cleanup();
    }
    this._activePointerDrag = null;
  }

  buildShell() {
    this.mountEl.innerHTML = "";
    this.rootEl = el("div", { className: "ch-workbench" });
    this.bgEl = el("div", { className: "ch-bg-layer" });

    const appShell = el("div", { className: "ch-app-shell" });
    this.sidebarHost = el("aside", { className: "ch-sidebar-host" });
    const workspaceShell = el("div", { className: "ch-workspace-shell" });

    this.headerHost = el("header", { className: "ch-topbar-host" });
    this.viewportHost = el("main", { className: "ch-viewport-host" });

    workspaceShell.appendChild(this.headerHost);
    workspaceShell.appendChild(this.viewportHost);
    appShell.appendChild(this.sidebarHost);
    appShell.appendChild(workspaceShell);

    this.toastHost = el("div", { className: "ch-toast-host" });

    this.rootEl.appendChild(this.bgEl);
    this.rootEl.appendChild(appShell);
    this.rootEl.appendChild(this.toastHost);
    this.mountEl.appendChild(this.rootEl);
  }

  applyAppearance() {
    if (!this.rootEl) return;
    const s = this.store.state.settings;
    const resolvedMode = s.colorMode === "auto" ? this.bridge.getThemeMode() : s.colorMode;

    this.rootEl.dataset.preset = s.themePreset || "kami";
    this.rootEl.dataset.palette = s.colorTheme || "kami-ink";
    this.rootEl.dataset.font = s.fontProfile || "ying-crisp";
    this.rootEl.dataset.mode = resolvedMode;
    this.rootEl.dataset.wallpaper = s.wallpaperMode || "kami-paper";

    const PALETTE_ACCENTS = {
      "typora-lapis": "#4870ac",
      "claude-desktop": "#c96442",
      "claude-oat": "#c96442",
      "flexoki-pine": "#2f5d50",
      "indigo-404": "#065279",
      "apple-notes": "#c98a1a",
      "notion-classic": "#37352f",
      "linear-violet": "#5e6ad2",
      "feishu-blue": "#3370ff",
      "kyoto-moss": "#38664e",
      "rose-editorial": "#a34e63",
      "warm-press": "#8c5832",
      "swiss-slate": "#2b4c7e",
    };
    const activeKamiPal = document.documentElement?.getAttribute("data-kami-palette");
    const knownDefaultAccents = new Set(Object.values(PALETTE_ACCENTS));
    const syncedAccent =
      (s.colorTheme || "kami-ink") !== "ying-brand" &&
      activeKamiPal &&
      PALETTE_ACCENTS[activeKamiPal] &&
      (!s.accentColor || knownDefaultAccents.has(String(s.accentColor).toLowerCase()))
        ? PALETTE_ACCENTS[activeKamiPal]
        : (s.accentColor || "#2f5d50");
    this.rootEl.style.setProperty("--ch-accent", syncedAccent);
    this.rootEl.style.setProperty("--ch-card-opacity", String(s.cardOpacity ?? 0.99));
    this.rootEl.style.setProperty("--ch-card-blur", `${s.cardBlur ?? 0}px`);

    if (s.wallpaperMode === "custom" && s.wallpaperUrl) {
      this.bgEl.style.backgroundImage = `url("${s.wallpaperUrl}")`;
      this.bgEl.style.filter = s.wallpaperBlur ? `blur(${s.wallpaperBlur}px) scale(1.03)` : "";
    } else {
      this.bgEl.style.backgroundImage = "";
      this.bgEl.style.filter = "";
    }
  }

  async refreshSiYuanData() {
    const dailyNb = await this.bridge.ensureDailyNoteNotebook(this.store.state.settings.dailyNoteNotebookId);
    if (dailyNb?.id && dailyNb.id !== this.store.state.settings.dailyNoteNotebookId) {
      this.store.state.settings.dailyNoteNotebookId = dailyNb.id;
      this.store.scheduleSave();
    }

    this.notebooksOverview = await this.bridge.queryNotebooksOverview(3);
    this.notebooks = this.notebooksOverview;
    this.ctx.notebooks = this.notebooks;
    this.ctx.notebooksOverview = this.notebooksOverview;
    const litNbId = this.literatureComp.resolveNotebookId();
    const activeNbId = this.notebookWsComp.activeNotebookId;
    const [recent, nativeBm, litDocs, activeNbDocs] = await Promise.all([
      this.bridge.queryRecentDocs(14, ""),
      this.bridge.getSiYuanBookmarks(),
      litNbId ? this.bridge.queryLiteratureDocs(litNbId) : Promise.resolve([]),
      activeNbId ? this.bridge.queryNotebookDocs(activeNbId, "", 300) : Promise.resolve(null),
    ]);
    // Atomic cache swap avoids "正在读取笔记本目录结构..." flicker during background/tab-return refreshes
    this.notebookWsComp.invalidateCache();
    if (activeNbId && Array.isArray(activeNbDocs)) {
      this.notebookWsComp.docsCache.set(activeNbId, activeNbDocs);
    }
    this.recentDocs = recent;
    this.nativeBookmarks = nativeBm;
    this.literatureDocs = litDocs;
    this.overviewComp.invalidateCalendarCache();
    this._lastRefreshAt = Date.now();
    this._siYuanDirty = false;
    this.renderSidebar();
    this.renderHeader();
    this.renderActiveWorkspace();
  }

  markSiYuanDirty() {
    this._siYuanDirty = true;
    this.overviewComp?.invalidateCalendarCache();
    this.notebookWsComp?.invalidateCache();
  }

  async refreshIfStale({ force = false, minIntervalMs = 1500, followUpMs = 0 } = {}) {
    const now = Date.now();
    if (!force && !this._siYuanDirty && now - (this._lastRefreshAt || 0) < minIntervalMs) {
      return;
    }
    if (this._refreshInFlight) {
      if (followUpMs > 0) this.schedulePostMutationSync(followUpMs);
      return;
    }
    this._refreshInFlight = true;
    try {
      await this.refreshSiYuanData();
    } catch (err) {
      console.warn("[carrot-home] background sync failed:", err);
    } finally {
      this._refreshInFlight = false;
    }
    if (followUpMs > 0) {
      this.schedulePostMutationSync(followUpMs);
    }
  }

  applyOptimisticDocRemoval(doc) {
    if (!doc?.id) return;
    const id = doc.id;
    const box = doc.box || "";
    const hpath = String(doc.hpath || "");
    const prefix = hpath ? `${hpath}/` : "";
    const isGone = (item) =>
      Boolean(item) && (item.id === id || (prefix && (!box || item.box === box) && String(item.hpath || "").startsWith(prefix)));

    const removedFromCache = this.notebookWsComp.removeDocFromCache(doc);
    const decrement = Math.max(1, removedFromCache);

    this.notebooksOverview = (this.notebooksOverview || []).map((nb) => {
      if (box && nb.id !== box) return nb;
      const nextRecent = (nb.recentDocs || []).filter((d) => !isGone(d));
      const hitRecent = nextRecent.length !== (nb.recentDocs || []).length;
      if (!box && !hitRecent) return nb;
      return {
        ...nb,
        docCount: Math.max(0, Number(nb.docCount || 0) - decrement),
        recentDocs: nextRecent,
      };
    });
    this.notebooks = this.notebooksOverview;
    this.ctx.notebooks = this.notebooks;
    this.ctx.notebooksOverview = this.notebooksOverview;
    this.recentDocs = (this.recentDocs || []).filter((d) => !isGone(d));
    this.literatureDocs = (this.literatureDocs || []).filter((d) => !isGone(d));
    this.renderSidebar();
    this.renderHeader();
    if ((this.store.state.activeWorkspaceTab || "overview") !== "notebooks") {
      this.renderActiveWorkspace();
    }
  }

  applyOptimisticDocMove(docs = [], target = {}) {
    if (!docs.length) return;
    const targetBox = target.toNotebookId || docs[0]?.box || "";
    const targetHpath = String(target.toParentHpath || "").replace(/\/+$/, "");

    for (const doc of docs) {
      const srcBox = doc.box || "";
      const oldHpath = String(doc.hpath || "").replace(/\/+$/, "");
      const leaf = (oldHpath.split("/").filter(Boolean).pop() || doc.content || doc.id).replace(/[\\/]+/g, "-");
      const nextHpath = `${targetHpath}/${leaf}`;
      const movedSubtree = [];

      // Remove moved doc (+ descendants if folder) from source notebook cache
      const srcList = this.notebookWsComp.docsCache.get(srcBox);
      if (Array.isArray(srcList)) {
        const remaining = [];
        for (const d of srcList) {
          if (d.id === doc.id) {
            movedSubtree.push({ ...d, box: targetBox, hpath: nextHpath });
          } else if (oldHpath && String(d.hpath || "").startsWith(`${oldHpath}/`)) {
            const suffix = String(d.hpath).slice(oldHpath.length);
            movedSubtree.push({ ...d, box: targetBox, hpath: `${nextHpath}${suffix}` });
          } else {
            remaining.push(d);
          }
        }
        this.notebookWsComp.docsCache.set(srcBox, remaining);
      } else {
        movedSubtree.push({ ...doc, box: targetBox, hpath: nextHpath });
      }

      // Insert into destination notebook cache if cached
      if (this.notebookWsComp.docsCache.has(targetBox)) {
        const destList = this.notebookWsComp.docsCache.get(targetBox) || [];
        const existingIds = new Set(destList.map((d) => d.id));
        const toAdd = movedSubtree.filter((d) => !existingIds.has(d.id));
        this.notebookWsComp.docsCache.set(targetBox, [...toAdd, ...destList]);
      }

      // Update sidebar notebook counts immediately for cross-notebook moves
      if (srcBox && targetBox && srcBox !== targetBox) {
        const delta = Math.max(1, movedSubtree.length);
        this.notebooksOverview = (this.notebooksOverview || []).map((nb) => {
          if (nb.id === srcBox) {
            return {
              ...nb,
              docCount: Math.max(0, Number(nb.docCount || 0) - delta),
              recentDocs: (nb.recentDocs || []).filter((d) => d.id !== doc.id),
            };
          }
          if (nb.id === targetBox) {
            const nextRecent = [{ id: doc.id, box: targetBox, content: doc.content, hpath: nextHpath, updated: doc.updated || "" }, ...(nb.recentDocs || []).filter((d) => d.id !== doc.id)].slice(0, 3);
            return {
              ...nb,
              docCount: Number(nb.docCount || 0) + delta,
              recentDocs: nextRecent,
            };
          }
          return nb;
        });
      }

      this.notebookWsComp.selectedIds.delete(doc.id);
    }

    this.notebooks = this.notebooksOverview;
    this.ctx.notebooks = this.notebooks;
    this.ctx.notebooksOverview = this.notebooksOverview;
    this.renderSidebar();
    if (this.notebookWsComp.hostContainer?.isConnected) {
      this.notebookWsComp.paint(this.notebookWsComp.hostContainer);
    }
  }

  applyOptimisticNotebookRemoval(nbId) {
    if (!nbId) return;
    this.notebookWsComp.invalidateCache(nbId);
    if (this.notebookWsComp.activeNotebookId === nbId) {
      this.notebookWsComp.activeNotebookId = "";
      this.notebookWsComp.currentHpath = "";
    }
    this.notebooksOverview = (this.notebooksOverview || []).filter((n) => n.id !== nbId);
    this.notebooks = this.notebooksOverview;
    this.ctx.notebooks = this.notebooks;
    this.ctx.notebooksOverview = this.notebooksOverview;
    this.recentDocs = (this.recentDocs || []).filter((d) => d.box !== nbId);
    this.literatureDocs = (this.literatureDocs || []).filter((d) => d.box !== nbId);
    this.renderSidebar();
    this.renderHeader();
    this.renderActiveWorkspace();
  }

  schedulePostMutationSync(delayMs = 950) {
    if (this._postMutationSyncTimer) clearTimeout(this._postMutationSyncTimer);
    this._postMutationSyncTimer = setTimeout(() => {
      this._postMutationSyncTimer = null;
      this.refreshSiYuanData().catch(() => {});
    }, delayMs);
  }

  async refreshLiteratureDocs() {
    const litNbId = this.literatureComp.resolveNotebookId();
    this.literatureDocs = litNbId ? await this.bridge.queryLiteratureDocs(litNbId) : [];
    this.renderSidebar();
    this.renderActiveWorkspace();
  }

  renderSidebar() {
    if (!this.sidebarHost) return;
    this.sidebarComp.render(this.sidebarHost, {
      literatureDocs: this.literatureDocs,
      notebooksOverview: this.notebooksOverview,
      activeNotebookId: this.notebookWsComp.activeNotebookId,
      activeFolderHpath: this.notebookWsComp.currentHpath,
      activeNotebookDocs: this.notebookWsComp.getActiveDocs(),
    });
  }

  renderHeader() {
    if (!this.headerHost) return;
    this.headerComp.render(this.headerHost);
  }

  renderActiveWorkspace() {
    if (!this.viewportHost) return;
    let tab = this.store.state.activeWorkspaceTab || "overview";
    if (tab !== "overview" && this.store.isModuleHidden(tab)) {
      tab = "overview";
      this.store.state.activeWorkspaceTab = "overview";
    }
    const isOverview = tab === "overview";

    this.viewportHost.classList.toggle("is-bento-fit", isOverview);
    this.viewportHost.innerHTML = "";

    if (isOverview) {
      this.overviewComp.renderCockpit(this.viewportHost, {
        literatureDocs: this.literatureDocs,
        notebooksOverview: this.notebooksOverview,
        recentDocs: this.recentDocs,
        nativeBookmarks: this.nativeBookmarks,
      });
      return;
    }

    const moduleWrap = el("div", { className: "ch-module-stage" });
    this.viewportHost.appendChild(moduleWrap);

    if (tab === "notebooks") {
      this.notebookWsComp.render(moduleWrap);
    } else if (tab === "literature") {
      this.literatureComp.render(moduleWrap, this.literatureDocs);
    } else if (tab === "proposals") {
      this.proposalsComp.render(moduleWrap);
    } else if (tab === "grants") {
      this.grantsComp.render(moduleWrap);
    } else if (tab === "creator") {
      const mergedDocs = [...(this.recentDocs || [])];
      const seen = new Set(mergedDocs.map((d) => d.id));
      for (const nb of this.notebooksOverview || []) {
        for (const d of nb.recentDocs || []) {
          if (!seen.has(d.id)) {
            seen.add(d.id);
            mergedDocs.push({ ...d, box: nb.id, notebookName: nb.name });
          }
        }
      }
      this.creatorComp.render(moduleWrap, { recentDocs: mergedDocs });
    } else if (tab === "receivables") {
      this.receivablesComp.render(moduleWrap);
    } else if (tab === "accounting") {
      this.accountingComp.render(moduleWrap);
    } else if (tab === "tasks") {
      const card = el("section", { className: "ch-card ch-tasks-card" });
      moduleWrap.appendChild(card);
      this.tasksComp.render(card);
    }
  }

  renderScope(scope = "all") {
    this.applyAppearance();

    if (scope === "theme" || scope === "header") {
      this.renderSidebar();
      this.renderHeader();
      return;
    }
    if (scope === "tab") {
      this.renderSidebar();
      this.renderHeader();
      this.renderActiveWorkspace();
      if (this.viewportHost) this.viewportHost.scrollTop = 0;
      return;
    }
    if (scope === "focus") {
      this.renderSidebar();
      if ((this.store.state.activeWorkspaceTab || "overview") === "tasks") this.renderActiveWorkspace();
      return;
    }
    if (scope === "overview" || scope === "sticky" || scope === "bookmarks") {
      this.renderSidebar();
      if ((this.store.state.activeWorkspaceTab || "overview") === "overview") {
        this.renderActiveWorkspace();
      }
      return;
    }
    if (scope === "creator") {
      if ((this.store.state.activeWorkspaceTab || "overview") === "creator") {
        this.renderActiveWorkspace();
      }
      return;
    }
    if (scope === "proposals") {
      this.renderSidebar();
      if ((this.store.state.activeWorkspaceTab || "overview") === "proposals") {
        this.renderActiveWorkspace();
      }
      return;
    }

    this.renderSidebar();
    this.renderHeader();
    this.renderActiveWorkspace();
  }

  showToast(msg, isError = false) {
    if (!this.toastHost) return;
    const item = el("div", { className: `ch-toast ${isError ? "is-error" : ""}`, text: msg });
    this.toastHost.appendChild(item);
    setTimeout(() => {
      item.classList.add("is-out");
      setTimeout(() => item.remove(), 240);
    }, 2600);
  }
}
