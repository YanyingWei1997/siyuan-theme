/* Full-Page Inline Notebook & Folder Workspace ("我的本子" 双栏文件空间):
   Clear 2-column spatial navigation:
   - Left Rail: All SiYuan notebooks (Morandi spine colors) + live nested folder tree for the active notebook
   - Right Stage: Breadcrumb path + Back-Up-One-Level + Subfolder/Collection Cards + Current-Folder Leaf Docs */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import { formatSiYuanUpdated } from "../utils/date.js";
import { canDropDocsOnTarget } from "../siyuan-bridge.js";
import { resolveNotebookPalette } from "./notebook-shelf.js";

/* Build real hierarchical folder/sub-document tree from SiYuan doc list (via hpath) */
export function buildNotebookFolderTree(docs = []) {
  const root = {
    name: "",
    hpath: "",
    doc: null,
    children: [],
    childMap: new Map(),
    totalDocs: 0,
  };

  const ensureNode = (parent, segName, fullHpath) => {
    let node = parent.childMap.get(segName);
    if (!node) {
      node = {
        name: segName,
        hpath: fullHpath,
        doc: null,
        children: [],
        childMap: new Map(),
        totalDocs: 0,
      };
      parent.childMap.set(segName, node);
      parent.children.push(node);
    }
    return node;
  };

  for (const doc of docs || []) {
    const rawHpath = String(doc.hpath || `/${doc.content || "未命名文档"}`).trim();
    const parts = rawHpath.split("/").filter(Boolean);
    if (!parts.length) continue;

    let cursor = root;
    let acc = "";
    parts.forEach((seg, idx) => {
      acc += `/${seg}`;
      cursor = ensureNode(cursor, seg, acc);
      if (idx === parts.length - 1) {
        cursor.doc = doc;
      }
    });
  }

  // Recursively compute descendant doc counts & sort folders first then latest updated
  const finalize = (node) => {
    let count = node.doc ? 1 : 0;
    let latest = node.doc?.updated || "";
    for (const ch of node.children) {
      finalize(ch);
      count += ch.totalDocs;
      if (ch.latestUpdated > latest) latest = ch.latestUpdated;
    }
    node.totalDocs = count;
    node.latestUpdated = latest;
    node.isMarkedFolder = Boolean(node.doc?.ial && /custom-ch-folder="1"/.test(node.doc.ial));
    node.isFolder = node.children.length > 0 || node.isMarkedFolder;
    node.children.sort((a, b) => {
      if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
      return String(b.latestUpdated || "").localeCompare(String(a.latestUpdated || ""));
    });
  };

  finalize(root);
  return root;
}

export function findTreeNodeByHpath(root, targetHpath = "") {
  const clean = String(targetHpath || "").replace(/\/+$/, "");
  if (!clean) return root;
  const parts = clean.split("/").filter(Boolean);
  let cursor = root;
  for (const seg of parts) {
    const next = cursor.childMap?.get(seg);
    if (!next) return root;
    cursor = next;
  }
  return cursor;
}

export class NotebookWorkspaceComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.activeNotebookId = "";
    this.currentHpath = ""; // "" = notebook root, "/课件讲义" = subfolder
    this.viewMode = "hierarchy"; // "hierarchy" | "flat"
    this.searchQuery = "";
    this.showHidden = false;
    this.loading = false;
    this.selectMode = false;
    this.selectedIds = new Set();
    this.batchAction = ""; // "" | "new_notebook" | "existing_notebook" | "new_folder"
    this.batchTargetName = "";
    this.batchTargetNbId = "";
    this.batchBusy = false;
    this.docsCache = new Map(); // nbId -> docs[]
    this.hostContainer = null;
    this.onStateSync = null;
    this._loadSeq = 0;
  }

  getActiveDocs() {
    return this.docsCache.get(this.activeNotebookId) || [];
  }

  invalidateCache(nbId = "") {
    if (nbId) this.docsCache.delete(nbId);
    else this.docsCache.clear();
  }

  removeDocFromCache(doc) {
    if (!doc?.id) return 0;
    const id = doc.id;
    const box = doc.box || "";
    const hpath = String(doc.hpath || "");
    const prefix = hpath ? `${hpath}/` : "";
    let removedTotal = 0;

    for (const [nbId, list] of this.docsCache.entries()) {
      if (box && nbId !== box) continue;
      const before = list.length;
      const next = list.filter((d) => {
        if (d.id === id) return false;
        if (prefix && String(d.hpath || "").startsWith(prefix)) return false;
        return true;
      });
      if (next.length !== before) {
        removedTotal += before - next.length;
        this.docsCache.set(nbId, next);
      }
    }
    this.selectedIds.delete(id);
    if (this.hostContainer && this.hostContainer.isConnected) {
      this.paint(this.hostContainer);
    }
    return removedTotal;
  }

  async selectNotebook(nbId, { hpath = "", forceReload = false } = {}) {
    if (!nbId) return;
    const changedNb = this.activeNotebookId !== nbId;
    this.activeNotebookId = nbId;
    this.currentHpath = hpath || "";
    if (changedNb) {
      this.searchQuery = "";
      this.selectMode = false;
      this.selectedIds.clear();
      this.batchAction = "";
    }

    if (forceReload || !this.docsCache.has(nbId)) {
      const seq = ++this._loadSeq;
      this.loading = true;
      if (this.hostContainer) this.paint(this.hostContainer);
      const docs = await this.ctx.bridge.queryNotebookDocs(nbId, "", 300);
      if (seq !== this._loadSeq) return;
      this.docsCache.set(nbId, docs);
      this.loading = false;
    }
    if (this.hostContainer) this.paint(this.hostContainer);
    if (this.onStateSync) this.onStateSync();
  }

  async render(container) {
    this.hostContainer = container;
    const allNbs = this.getOrderedNotebooks();
    if (!allNbs.length) {
      container.innerHTML = "";
      container.appendChild(
        el("section", { className: "ch-card ch-module-card" }, [
          el("div", { className: "ch-card-empty", text: "当前未检测到已打开的思源笔记本" }),
          el("div", { style: { display: "flex", justifyContent: "center", paddingBottom: "14px" } }, [
            el("button", {
              className: "ch-gantt-btn is-primary",
              type: "button",
              text: "+ 新建第一个本子",
              onClick: () => this.ctx.actions.openNewNotebookModal(),
            }),
          ]),
        ])
      );
      return;
    }

    if (!this.activeNotebookId || !allNbs.some((n) => n.id === this.activeNotebookId)) {
      const customMeta = this.ctx.store.state.settings.notebookShelf?.customMeta || {};
      const firstVisible = allNbs.find((n) => !customMeta[n.id]?.hidden) || allNbs[0];
      this.activeNotebookId = firstVisible.id;
      this.currentHpath = "";
    }

    if (!this.docsCache.has(this.activeNotebookId)) {
      const seq = ++this._loadSeq;
      const targetNbId = this.activeNotebookId;
      this.loading = true;
      this.paint(container);
      const docs = await this.ctx.bridge.queryNotebookDocs(targetNbId, "", 300);
      if (seq !== this._loadSeq || this.hostContainer !== container) return;
      this.docsCache.set(targetNbId, docs);
      this.loading = false;
    }

    this.paint(container);
    if (this.onStateSync) this.onStateSync();
  }

  getOrderedNotebooks() {
    const raw = (this.ctx.notebooksOverview?.length ? this.ctx.notebooksOverview : this.ctx.notebooks) || [];
    const customMeta = this.ctx.store.state.settings.notebookShelf?.customMeta || {};
    return [...raw].sort((a, b) => (customMeta[b.id]?.pinned ? 1 : 0) - (customMeta[a.id]?.pinned ? 1 : 0));
  }

  startDocDrag(e, dragDocs, sourceEl) {
    const valid = (dragDocs || []).filter((d) => d && d.id);
    if (!valid.length) return;
    e.stopPropagation();
    this.ctx.actions.setDragState?.({ docs: valid });
    sourceEl?.classList.add("is-dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      try {
        e.dataTransfer.setData("application/x-carrot-home-docs", JSON.stringify(valid.map((d) => d.id)));
        e.dataTransfer.setData("text/plain", valid.map((d) => d.content || d.id).join(", "));
      } catch {
        // Ignore restricted dataTransfer environments
      }
      // Compact floating drag badge so user has an unobstructed view of left-sidebar notebooks
      if (typeof document !== "undefined" && typeof e.dataTransfer.setDragImage === "function") {
        const label = valid.length === 1 ? (valid[0].content || "文档") : `移动 ${valid.length} 篇笔记`;
        const ghost = el("div", { className: "ch-drag-ghost" }, [
          el("span", { className: "ch-btn-icon-xs", html: valid.length === 1 ? ICONS.doc : ICONS.folder }),
          el("span", { text: label.length > 26 ? `${label.slice(0, 26)}…` : label }),
        ]);
        document.body.appendChild(ghost);
        e.dataTransfer.setDragImage(ghost, 18, 16);
        requestAnimationFrame(() => ghost.remove());
      }
    }
  }

  endDocDrag(sourceEl) {
    sourceEl?.classList.remove("is-dragging");
    this.ctx.actions.setDragState?.(null);
  }

  attachDropZone(node, target) {
    if (!node || !target) return node;
    node.addEventListener("dragover", (e) => {
      const dragDocs = this.ctx.dragState?.docs;
      if (!dragDocs?.length) return;
      const check = canDropDocsOnTarget(dragDocs, target);
      if (!check.allowed) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      node.classList.add("is-drop-over");
    });
    node.addEventListener("dragleave", (e) => {
      if (node.contains(e.relatedTarget)) return;
      node.classList.remove("is-drop-over");
    });
    node.addEventListener("drop", async (e) => {
      const dragDocs = this.ctx.dragState?.docs;
      node.classList.remove("is-drop-over");
      if (!dragDocs?.length) return;
      e.preventDefault();
      e.stopPropagation();
      this.ctx.actions.setDragState?.(null);
      await this.ctx.actions.moveDocsByDrag?.(dragDocs, target);
    });
    return node;
  }

  paint(container) {
    const { store, actions, bridge } = this.ctx;
    const allNbs = this.getOrderedNotebooks();
    const customMeta = store.state.settings.notebookShelf?.customMeta || {};
    const visibleNbs = this.showHidden ? allNbs : allNbs.filter((n) => !customMeta[n.id]?.hidden || n.id === this.activeNotebookId);
    const hiddenCount = allNbs.filter((n) => customMeta[n.id]?.hidden).length;

    const activeIdx = Math.max(0, allNbs.findIndex((n) => n.id === this.activeNotebookId));
    const activeNb = allNbs[activeIdx] || allNbs[0];
    const activeMeta = customMeta[activeNb.id] || {};
    const activePal = resolveNotebookPalette(activeNb, customMeta, activeIdx);

    const docs = this.docsCache.get(activeNb.id) || [];
    const tree = buildNotebookFolderTree(docs);
    const currentNode = findTreeNodeByHpath(tree, this.currentHpath);
    if (!this.loading) {
      this.currentHpath = currentNode.hpath; // normalize only after docs finish loading
    }

    container.innerHTML = "";
    const page = el("div", { className: "ch-nb-ws-single" });

    /* Compact Notebook Quick Switch Strip (always makes switching 1 click even when sidebar is collapsed) */
    if (store.state.settings.sidebarCollapsed || hiddenCount > 0) {
      const strip = el("div", { className: "ch-nb-quick-strip" }, [
        ...visibleNbs.map((nb, i) => {
          const pal = resolveNotebookPalette(nb, customMeta, i);
          const chip = el("button", {
            className: `ch-focus-chip ${nb.id === activeNb.id ? "is-active" : ""}`,
            type: "button",
            onClick: () => this.selectNotebook(nb.id, { hpath: "" }),
          }, [
            el("span", { className: "ch-nb-rail-dot", style: { background: pal.spine } }),
            el("span", { text: nb.name }),
          ]);
          return this.attachDropZone(chip, { toNotebookId: nb.id, toParentDocId: "", toParentHpath: "", label: nb.name });
        }),
        hiddenCount > 0
          ? el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: this.showHidden ? "隐藏已折叠本子" : `显示隐藏本子 (${hiddenCount})`,
              onClick: () => { this.showHidden = !this.showHidden; this.paint(container); },
            })
          : null,
      ]);
      page.appendChild(strip);
    }

    /* ===== MAIN WORKSPACE STAGE: Notebook Banner + Breadcrumb + Subfolders + Documents ===== */
    const main = el("section", { className: "ch-card ch-nb-ws-main" });

    // 1. Active Notebook Banner (exact same Morandi color identity!)
    main.appendChild(
      el("div", {
        className: "ch-nb-ws-banner",
        style: { "--nb-spine": activePal.spine, "--nb-cover": activePal.cover, "--nb-ink": activePal.ink },
      }, [
        el("div", { className: "ch-nb-ws-banner-left" }, [
          el("h2", { className: "ch-nb-ws-title", text: activeNb.name }),
          el("div", {
            className: "ch-nb-ws-sub",
            text: [
              activeMeta.subtitle || "思源原生笔记本",
              `共 ${docs.length} 篇文档`,
              tree.children.filter((c) => c.isFolder).length ? `${tree.children.filter((c) => c.isFolder).length} 个一级文件夹` : "单层目录",
            ].join(" · "),
          }),
        ]),
        el("div", { className: "ch-nb-ws-banner-acts" }, [
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            text: activeMeta.pinned ? "取消置顶" : "置顶本子",
            onClick: () => {
              store.updateNotebookMeta(activeNb.id, { pinned: !activeMeta.pinned });
              this.paint(container);
            },
          }),
          el("button", {
            className: "ch-gantt-btn",
            type: "button",
            title: "修改本子名称、书脊配色与用途备注",
            text: "重命名 / 封面",
            onClick: () => actions.openNotebookCustomizeModal(activeNb),
          }),
          el("button", {
            className: "ch-gantt-btn is-danger-ghost",
            type: "button",
            title: docs.length === 0 ? "删除当前空白笔记本" : `删除当前笔记本（含 ${docs.length} 篇文档，需输入名称二次确认）`,
            text: "删除本子",
            onClick: () => actions.confirmDeleteNotebook(activeNb, docs.length),
          }),
        ]),
      ])
    );

    // 2. Folder Path Breadcrumb + Up-One-Level + Search + View Switch
    const navBar = el("div", { className: "ch-nb-path-bar" });
    const crumbRow = el("div", { className: "ch-nb-crumbs" });

    const segments = this.currentHpath.split("/").filter(Boolean);
    if (segments.length > 0) {
      const parentPath = segments.length > 1 ? `/${segments.slice(0, -1).join("/")}` : "";
      const parentNode = parentPath ? findTreeNodeByHpath(tree, parentPath) : null;
      const upBtn = el("button", {
        className: "ch-nb-up-btn",
        type: "button",
        title: parentPath ? `返回上一级目录：${parentPath}（也可拖放笔记至此移出）` : `返回「${activeNb.name}」根目录（也可拖放笔记至此移出）`,
        onClick: () => {
          this.currentHpath = parentPath;
          this.paint(container);
          if (this.onStateSync) this.onStateSync();
        },
      }, [
        el("span", { className: "ch-btn-icon-xs", html: ICONS.arrowLeft }),
        el("span", { text: "上一级" }),
      ]);
      if (!parentPath || parentNode?.doc?.id) {
        this.attachDropZone(upBtn, {
          toNotebookId: activeNb.id,
          toParentDocId: parentNode?.doc?.id || "",
          toParentHpath: parentPath,
          label: parentPath ? `${activeNb.name}${parentPath}` : `${activeNb.name} 根目录`,
        });
      }
      crumbRow.appendChild(upBtn);
    }

    // Root crumb (also accepts dropped docs to move back to notebook root!)
    const rootCrumb = el("button", {
      className: `ch-nb-crumb-btn ${segments.length === 0 ? "is-current" : ""}`,
      type: "button",
      text: activeNb.name,
      onClick: () => {
        this.currentHpath = "";
        this.viewMode = "hierarchy";
        this.paint(container);
        if (this.onStateSync) this.onStateSync();
      },
    });
    this.attachDropZone(rootCrumb, {
      toNotebookId: activeNb.id,
      toParentDocId: "",
      toParentHpath: "",
      label: `${activeNb.name} 根目录`,
    });
    crumbRow.appendChild(rootCrumb);

    let accPath = "";
    segments.forEach((seg, idx) => {
      accPath += `/${seg}`;
      const target = accPath;
      const crumbNode = findTreeNodeByHpath(tree, target);
      crumbRow.appendChild(el("span", { className: "ch-nb-crumb-sep", text: "/" }));
      const segBtn = el("button", {
        className: `ch-nb-crumb-btn ${idx === segments.length - 1 ? "is-current" : ""}`,
        type: "button",
        text: seg,
        onClick: () => {
          this.currentHpath = target;
          this.viewMode = "hierarchy";
          this.paint(container);
          if (this.onStateSync) this.onStateSync();
        },
      });
      if (crumbNode?.doc?.id) {
        this.attachDropZone(segBtn, {
          toNotebookId: activeNb.id,
          toParentDocId: crumbNode.doc.id,
          toParentHpath: target,
          label: `${activeNb.name} / ${seg}`,
        });
      }
      crumbRow.appendChild(segBtn);
    });

    // If current folder is itself a real SiYuan parent document, let user open or delete it directly!
    if (currentNode.doc) {
      crumbRow.appendChild(
        el("button", {
          className: "ch-mini-text-btn is-accent",
          type: "button",
          title: "在思源中打开当前父文档正文",
          text: "打开本篇正文",
          onClick: () => bridge.openDoc(currentNode.doc.id),
        })
      );
      crumbRow.appendChild(
        el("button", {
          className: "ch-mini-text-btn is-danger-hover",
          type: "button",
          title: `删除当前父文档「${currentNode.doc.content}」`,
          text: "删除本篇",
          onClick: () =>
            actions.confirmDeleteDoc(currentNode.doc, {
              notebookName: activeNb.name,
              childCount: Math.max(0, (currentNode.totalDocs || 1) - 1),
            }),
        })
      );
    }

    // Quick Create Actions placed right beside breadcrumb in the toolbar strip
    crumbRow.appendChild(el("span", { className: "ch-nb-bar-div", "aria-hidden": "true" }));
    crumbRow.appendChild(
      el("button", {
        className: "ch-gantt-btn ch-nb-bar-btn",
        type: "button",
        title: this.currentHpath
          ? `在「${activeNb.name}${this.currentHpath}」下新建下级子目录（也可切为顶层独立笔记本）`
          : `在「${activeNb.name}」下新建子本 / 子目录（嵌套在当前本子下，也可切为顶层本子）`,
        text: this.currentHpath ? "+ 新建子目录" : "+ 新建子本",
        onClick: () => actions.openNewNotebookModal({ parentNotebook: activeNb, parentHpath: this.currentHpath }),
      })
    );
    crumbRow.appendChild(
      el("button", {
        className: "ch-gantt-btn is-primary ch-nb-bar-btn",
        type: "button",
        text: this.currentHpath ? "+ 在当前目录新建" : "+ 在此本新建笔记",
        onClick: () => actions.openNewDocModal("", activeNb.id, this.currentHpath),
      })
    );

    navBar.appendChild(crumbRow);

    // Determine documents in current view (used for both Smart Organize and Batch Select)
    const leafDocsCurrent = currentNode.children.filter((c) => !c.isFolder && c.doc).map((c) => c.doc);
    const organizeCandidates = (this.searchQuery.trim() || this.viewMode === "flat")
      ? docs.filter((d) => {
          const q = this.searchQuery.trim().toLowerCase();
          return !q || `${d.content} ${d.hpath || ""}`.toLowerCase().includes(q);
        })
      : (leafDocsCurrent.length ? leafDocsCurrent : docs);

    const toolsRow = el("div", { className: "ch-nb-path-tools" }, [
      el("button", {
        className: "ch-mini-text-btn is-accent ch-nb-smart-org-btn",
        type: "button",
        title: "AI / 智能自动把当前散落笔记按主题一键归类为新笔记本或合集文件夹",
        onClick: () => {
          actions.openOrganizeDocsModal({
            notebook: activeNb,
            docs: organizeCandidates,
            currentHpath: this.currentHpath,
            onOrganized: async () => {
              this.selectMode = false;
              this.selectedIds.clear();
              this.batchAction = "";
              this.invalidateCache();
              await actions.refreshSiYuanData();
            },
          });
        },
      }, [
        el("span", { className: "ch-btn-icon-xs", html: ICONS.sparkles }),
        el("span", { text: "智能归类成本子" }),
      ]),
      el("button", {
        className: `ch-mini-text-btn ${this.selectMode ? "is-active" : ""}`,
        type: "button",
        title: "手动勾选多篇笔记，一键整理为新本子、移入已有本子或归入子文件夹",
        text: this.selectMode ? "退出多选" : "多选整理",
        onClick: () => {
          this.selectMode = !this.selectMode;
          if (!this.selectMode) {
            this.selectedIds.clear();
            this.batchAction = "";
          }
          this.paint(container);
        },
      }),
      el("div", { className: "ch-inline-search" }, [
        el("span", { className: "ch-inline-search-icon", html: ICONS.search }),
        el("input", {
          className: "ch-inline-search-input",
          type: "text",
          placeholder: `搜索「${activeNb.name}」全部笔记...`,
          value: this.searchQuery,
          onInput: (e) => {
            this.searchQuery = e.target.value;
            this.paint(container);
            requestAnimationFrame(() => {
              const inp = container.querySelector(".ch-nb-path-tools .ch-inline-search-input");
              if (inp) {
                inp.focus();
                inp.setSelectionRange(inp.value.length, inp.value.length);
              }
            });
          },
        }),
      ]),
      el("div", { className: "ch-view-switch" }, [
        el("button", {
          className: `ch-view-switch-btn ${this.viewMode === "hierarchy" && !this.searchQuery ? "is-active" : ""}`,
          type: "button",
          text: "按层级",
          onClick: () => { this.viewMode = "hierarchy"; this.searchQuery = ""; this.paint(container); },
        }),
        el("button", {
          className: `ch-view-switch-btn ${this.viewMode === "flat" || this.searchQuery ? "is-active" : ""}`,
          type: "button",
          text: "全部平铺",
          onClick: () => { this.viewMode = "flat"; this.paint(container); },
        }),
      ]),
      el("button", {
        className: "ch-mini-text-btn",
        type: "button",
        title: "立即从思源同步最新的标题、修改时间与目录结构",
        onClick: async () => {
          bridge.clearPendingCreatedDocs?.();
          await actions.refreshSiYuanData();
          bridge.notify("已同步最新笔记列表 ✓");
        },
      }, [
        el("span", { className: "ch-btn-icon-xs", html: ICONS.refresh }),
        el("span", { text: "刷新" }),
      ]),
    ]);
    navBar.appendChild(toolsRow);
    main.appendChild(navBar);

    // 2.5 Batch Organize Action Bar (shown cleanly when Multi-Select mode is active!)
    if (this.selectMode) {
      const selectedDocs = docs.filter((d) => this.selectedIds.has(d.id));
      const allVisibleIds = organizeCandidates.map((d) => d.id);
      const allSelected = allVisibleIds.length > 0 && allVisibleIds.every((id) => this.selectedIds.has(id));
      const otherNbs = allNbs.filter((n) => n.id !== activeNb.id);
      if (!this.batchTargetNbId && otherNbs.length) this.batchTargetNbId = otherNbs[0].id;

      const executeBatch = async () => {
        if (this.batchBusy || !selectedDocs.length) return;
        this.batchBusy = true;
        this.paint(container);
        let res = { ok: false, message: "请选择操作" };
        try {
          if (this.batchAction === "new_notebook") {
            const name = this.batchTargetName.trim();
            if (!name) {
              bridge.notify("请输入新笔记本名称", true);
              this.batchBusy = false;
              this.paint(container);
              return;
            }
            res = await bridge.organizeDocGroups(activeNb.id, [{ name, docs: selectedDocs }], { mode: "notebook" });
          } else if (this.batchAction === "existing_notebook") {
            if (!this.batchTargetNbId) {
              bridge.notify("请选择目标笔记本", true);
              this.batchBusy = false;
              this.paint(container);
              return;
            }
            res = await bridge.moveDocsToTarget(selectedDocs, { toNotebookId: this.batchTargetNbId });
          } else if (this.batchAction === "new_folder") {
            const name = this.batchTargetName.trim();
            if (!name) {
              bridge.notify("请输入文件夹名称", true);
              this.batchBusy = false;
              this.paint(container);
              return;
            }
            res = await bridge.organizeDocGroups(activeNb.id, [{ name, docs: selectedDocs }], {
              mode: "folder",
              currentHpath: this.currentHpath,
            });
          }
        } finally {
          this.batchBusy = false;
        }
        bridge.notify(res.message, !res.ok);
        if (res.ok) {
          this.selectedIds.clear();
          this.batchAction = "";
          this.batchTargetName = "";
          this.selectMode = false;
          this.invalidateCache();
          await actions.refreshSiYuanData();
        } else {
          this.paint(container);
        }
      };

      const batchBar = el("div", { className: "ch-nb-batch-bar" }, [
        el("div", { className: "ch-nb-batch-top" }, [
          el("div", { className: "ch-nb-batch-left" }, [
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: allSelected ? "取消全选" : `全选当前 (${allVisibleIds.length})`,
              onClick: () => {
                if (allSelected) allVisibleIds.forEach((id) => this.selectedIds.delete(id));
                else allVisibleIds.forEach((id) => this.selectedIds.add(id));
                this.paint(container);
              },
            }),
            el("strong", { className: "ch-nb-batch-count", text: `已选 ${selectedDocs.length} 篇笔记` }),
          ]),
          el("div", { className: "ch-nb-batch-acts" }, [
            el("button", {
              className: `ch-mini-text-btn ${this.batchAction === "new_notebook" ? "is-active" : "is-accent"}`,
              type: "button",
              disabled: !selectedDocs.length,
              text: "整理为新本子",
              onClick: () => {
                this.batchAction = "new_notebook";
                if (!this.batchTargetName) {
                  this.batchTargetName = `${activeNb.name}·精选`;
                }
                this.paint(container);
                requestAnimationFrame(() => container.querySelector(".ch-nb-batch-input")?.focus());
              },
            }),
            otherNbs.length
              ? el("button", {
                  className: `ch-mini-text-btn ${this.batchAction === "existing_notebook" ? "is-active" : ""}`,
                  type: "button",
                  disabled: !selectedDocs.length,
                  text: "移入已有本子",
                  onClick: () => { this.batchAction = "existing_notebook"; this.paint(container); },
                })
              : null,
            el("button", {
              className: `ch-mini-text-btn ${this.batchAction === "new_folder" ? "is-active" : ""}`,
              type: "button",
              disabled: !selectedDocs.length,
              text: "归入当前本子文件夹",
              onClick: () => {
                this.batchAction = "new_folder";
                if (!this.batchTargetName) this.batchTargetName = "新合集目录";
                this.paint(container);
                requestAnimationFrame(() => container.querySelector(".ch-nb-batch-input")?.focus());
              },
            }),
          ]),
        ]),
      ]);

      if (this.batchAction && selectedDocs.length) {
        const subRow = el("div", { className: "ch-nb-batch-sub" });
        if (this.batchAction === "existing_notebook") {
          subRow.appendChild(el("span", { className: "ch-hint-text", text: "目标本子：" }));
          subRow.appendChild(
            el("select", {
              className: "ch-input ch-nb-batch-select",
              onChange: (e) => { this.batchTargetNbId = e.target.value; },
            }, otherNbs.map((nb) => el("option", { value: nb.id, text: nb.name, selected: nb.id === this.batchTargetNbId })))
          );
        } else {
          subRow.appendChild(
            el("span", { className: "ch-hint-text", text: this.batchAction === "new_notebook" ? "新本子名称：" : "新文件夹名称：" })
          );
          subRow.appendChild(
            el("input", {
              className: "ch-input ch-nb-batch-input",
              type: "text",
              placeholder: this.batchAction === "new_notebook" ? "例如：AI 实战练手" : "例如：期末考核资料",
              value: this.batchTargetName,
              onInput: (e) => { this.batchTargetName = e.target.value; },
              onKeydown: (e) => { if (e.key === "Enter" && !e.isComposing) executeBatch(); },
            })
          );
        }
        subRow.appendChild(
          el("button", {
            className: "ch-gantt-btn is-primary",
            type: "button",
            disabled: this.batchBusy,
            text: this.batchBusy ? "整理中..." : `确认移动 ${selectedDocs.length} 篇`,
            onClick: executeBatch,
          })
        );
        subRow.appendChild(
          el("button", {
            className: "ch-mini-text-btn",
            type: "button",
            text: "取消",
            onClick: () => { this.batchAction = ""; this.paint(container); },
          })
        );
        batchBar.appendChild(subRow);
      }

      main.appendChild(batchBar);
    }

    // 3. Body Content: Loading / Search+Flat / Real Folder Hierarchy
    if (this.loading) {
      main.appendChild(el("div", { className: "ch-card-empty", text: "正在读取笔记本目录结构..." }));
    } else if (this.searchQuery.trim() || this.viewMode === "flat") {
      const q = this.searchQuery.trim().toLowerCase();
      const matched = docs.filter((d) => !q || `${d.content} ${d.hpath || ""}`.toLowerCase().includes(q));
      if (!matched.length) {
        main.appendChild(el("div", { className: "ch-card-empty", text: q ? `在「${activeNb.name}」中未找到包含「${this.searchQuery}」的笔记` : "该笔记本暂无文档" }));
      } else {
        main.appendChild(this.buildDocRowsList(matched, activeNb, activePal, container));
      }
    } else {
      const subFolders = currentNode.children.filter((c) => c.isFolder);
      const leafDocs = currentNode.children.filter((c) => !c.isFolder && c.doc).map((c) => c.doc);

      if (!subFolders.length && !leafDocs.length) {
        main.appendChild(
          el("div", { className: "ch-card-empty" }, [
            el("div", { text: "当前目录下还没有子文档" }),
            el("button", {
              className: "ch-gantt-btn is-primary",
              type: "button",
              style: { marginTop: "10px" },
              text: "+ 在此处新建第一篇笔记",
              onClick: () => actions.openNewDocModal("", activeNb.id, this.currentHpath),
            }),
          ])
        );
      } else {
        // Section A: Subfolders / Collection Parent Docs Grid
        if (subFolders.length) {
          main.appendChild(
            el("div", { className: "ch-nb-sec-head" }, [
              el("span", { text: `子文件夹 / 合集目录 (${subFolders.length})` }),
              el("small", { text: "点击进入目录 · 支持把下方笔记直接拖入文件夹" }),
            ])
          );
          const fGrid = el("div", { className: "ch-nb-folder-grid" });
          subFolders.forEach((folder) => {
            const subFolderCnt = folder.children.filter((c) => c.isFolder).length;
            const childDocCnt = folder.doc ? folder.totalDocs - 1 : folder.totalDocs;
            const previewChild = folder.children[0]?.name || "";

            const folderCard = el("article", {
              className: "ch-nb-folder-card",
              draggable: folder.doc?.id ? "true" : undefined,
              style: { "--nb-spine": activePal.spine, "--nb-cover": activePal.cover, "--nb-ink": activePal.ink },
              onClick: () => {
                this.currentHpath = folder.hpath;
                this.paint(container);
                if (this.onStateSync) this.onStateSync();
              },
            }, [
              el("div", { className: "ch-nb-folder-top" }, [
                el("span", { className: "ch-nb-folder-icon", html: ICONS.folder }),
                el("div", { className: "ch-nb-folder-meta" }, [
                  el("h4", { className: "ch-nb-folder-name", text: folder.name }),
                  el("div", {
                    className: "ch-nb-folder-sub",
                    text: [
                      subFolderCnt ? `${subFolderCnt} 个子目录` : "",
                      `${childDocCnt} 篇下级文档`,
                      folder.latestUpdated ? `更新 ${formatSiYuanUpdated(folder.latestUpdated)}` : "",
                    ].filter(Boolean).join(" · "),
                  }),
                ]),
              ]),
              previewChild
                ? el("div", { className: "ch-nb-folder-preview", text: `包含：${previewChild}${folder.children.length > 1 ? ` 等 ${folder.children.length} 项` : ""}` })
                : null,
              el("div", { className: "ch-nb-folder-foot" }, [
                el("span", { className: "ch-nb-folder-enter", text: "进入目录 →" }),
                folder.doc
                  ? el("div", { className: "ch-nb-ws-doc-acts" }, [
                      el("button", {
                        className: "ch-mini-text-btn",
                        type: "button",
                        title: "直接打开此父文档本身的正文",
                        text: "打开正文",
                        onClick: (e) => {
                          e.stopPropagation();
                          bridge.openDoc(folder.doc.id);
                        },
                      }),
                      el("button", {
                        className: "ch-mini-text-btn is-danger-hover",
                        type: "button",
                        title: `删除「${folder.name}」及其下级文档`,
                        text: "删除",
                        onClick: (e) => {
                          e.stopPropagation();
                          actions.confirmDeleteDoc(folder.doc, { notebookName: activeNb.name, childCount: childDocCnt });
                        },
                      }),
                    ])
                  : null,
              ]),
            ]);

            if (folder.doc?.id) {
              folderCard.addEventListener("dragstart", (e) => this.startDocDrag(e, [folder.doc], folderCard));
              folderCard.addEventListener("dragend", () => this.endDocDrag(folderCard));
              this.attachDropZone(folderCard, {
                toNotebookId: activeNb.id,
                toParentDocId: folder.doc.id,
                toParentHpath: folder.hpath,
                label: `${activeNb.name} / ${folder.name}`,
              });
            }
            fGrid.appendChild(folderCard);
          });
          main.appendChild(fGrid);
        }

        // Section B: Leaf Documents in Current Directory
        if (leafDocs.length) {
          main.appendChild(
            el("div", { className: "ch-nb-sec-head" }, [
              el("span", { text: `当前目录文档 (${leafDocs.length})` }),
              el("small", { text: "点击标题打开 · 按住拖动到左侧本子或子文件夹即可归类" }),
            ])
          );
          main.appendChild(this.buildDocRowsList(leafDocs, activeNb, activePal, container));
        }
      }
    }

    page.appendChild(main);
    container.appendChild(page);
  }

  buildDocRowsList(docList, activeNb, activePal, container) {
    const { store, bridge } = this.ctx;
    const pinnedIds = new Set((store.state.pinnedDocs || []).map((p) => p.id));

    return el("div", { className: "ch-nb-ws-doc-list" }, docList.map((doc) => {
      const isPinned = pinnedIds.has(doc.id);
      const isChecked = this.selectedIds.has(doc.id);
      const cleanPath = String(doc.hpath || "").replace(/^\/+/, "");
      const parentDir = cleanPath.includes("/") ? cleanPath.slice(0, cleanPath.lastIndexOf("/")) : "";

      const toggleSelect = () => {
        if (this.selectedIds.has(doc.id)) this.selectedIds.delete(doc.id);
        else this.selectedIds.add(doc.id);
        this.paint(container);
      };

      const rowEl = el("div", {
        className: `ch-nb-ws-doc-row ${this.selectMode && isChecked ? "is-selected" : ""}`,
        draggable: "true",
        dataset: { docId: doc.id },
      }, [
        el("span", {
          className: "ch-nb-drag-grip",
          title: "按住拖动到左侧笔记本或子文件夹归类",
          "aria-hidden": "true",
          html: ICONS.grip,
        }),
        this.selectMode
          ? el("input", {
              className: "ch-nb-doc-check",
              type: "checkbox",
              checked: isChecked,
              onChange: toggleSelect,
            })
          : null,
        el("button", {
          className: "ch-nb-ws-doc-hit",
          type: "button",
          onClick: () => (this.selectMode ? toggleSelect() : bridge.openDoc(doc.id)),
        }, [
          el("span", { className: "ch-nb-ws-doc-ico", style: { color: activePal.spine }, html: ICONS.doc }),
          el("div", { className: "ch-nb-ws-doc-info" }, [
            el("div", { className: "ch-nb-ws-doc-title", text: doc.content }),
            el("div", { className: "ch-nb-ws-doc-meta" }, [
              parentDir ? el("span", { className: "ch-soft-tag", text: parentDir }) : null,
              doc.updated ? el("span", { text: `更新于 ${formatSiYuanUpdated(doc.updated)}` }) : null,
            ]),
          ]),
        ]),
        el("div", { className: "ch-nb-ws-doc-acts" }, [
          el("button", {
            className: "ch-mini-text-btn",
            type: "button",
            title: "导入内容工坊，一键转为公众号排版或小红书贴图",
            text: "转贴图",
            onClick: () => this.ctx.actions.openDocInCreatorStudio(doc.id, { ...doc, notebookName: activeNb.name }),
          }),
          el("button", {
            className: `ch-mini-text-btn ${isPinned ? "is-active" : ""}`,
            type: "button",
            text: isPinned ? "已固定" : "固定书签",
            onClick: () => {
              store.togglePinDoc({ id: doc.id, title: doc.content, box: doc.box, notebookName: activeNb.name });
              this.paint(container);
            },
          }),
          el("button", {
            className: "ch-mini-text-btn is-accent",
            type: "button",
            text: "打开",
            onClick: () => bridge.openDoc(doc.id),
          }),
          el("button", {
            className: "ch-mini-text-btn is-danger-hover",
            type: "button",
            title: `删除思源文档「${doc.content}」`,
            onClick: () => this.ctx.actions.confirmDeleteDoc(doc, { notebookName: activeNb.name }),
          }, [
            el("span", { className: "ch-btn-icon-xs", html: ICONS.trash }),
            el("span", { text: "删除" }),
          ]),
        ]),
      ]);

      rowEl.addEventListener("dragstart", (e) => {
        if (e.target.closest?.(".ch-nb-ws-doc-acts")) {
          e.preventDefault();
          return;
        }
        const allDocsInNb = this.docsCache.get(activeNb.id) || docList;
        const dragBatch =
          this.selectMode && isChecked && this.selectedIds.size > 1
            ? allDocsInNb.filter((d) => this.selectedIds.has(d.id))
            : [doc];
        this.startDocDrag(e, dragBatch, rowEl);
      });
      rowEl.addEventListener("dragend", () => this.endDocDrag(rowEl));
      return rowEl;
    }));
  }
}
