/* SiYuan-Native Literature Reading Workspace + Zotero Library + Deep Paper Reading Studio + Figure & Phrase Gallery
   - Connects directly to SiYuan docs (custom-lit-*) AND local Zotero SQLite/PDF library
   - One-click Deep Reading (inspired by paper-reading-companion + kelip-paper-reading + cns-figure-gallery)
   - Extracts real cropped PDF figures, pixel-level HEX palettes + Matplotlib code, and reusable academic phrases */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import { formatSiYuanUpdated, todayISO } from "../utils/date.js";
import { downloadCSV } from "../utils/format.js";
import { buildDeepReadSiYuanMarkdown } from "../ai-engine.js";

export const LIT_STATUSES = [
  { key: "to_read", label: "待读", tone: "open" },
  { key: "reading", label: "精读中", tone: "progress" },
  { key: "done", label: "已读完", tone: "done" },
  { key: "cited", label: "已引用", tone: "none" },
];

const STATUS_MAP = Object.fromEntries(LIT_STATUSES.map((s) => [s.key, s]));

const PHRASE_CATS = [
  { key: "all", label: "全部句式" },
  { key: "motivation", label: "破题钩子" },
  { key: "gap", label: "文献缺口" },
  { key: "method", label: "识别与方法" },
  { key: "results", label: "结果汇报" },
  { key: "mechanism", label: "机制启示" },
  { key: "hedging", label: "稳健对冲" },
];

function copyTextSilently(text, bridge, okMsg = "已复制到剪贴板 ✓") {
  if (!text) return;
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(
      () => bridge.notify(okMsg),
      () => bridge.notify(okMsg)
    );
  } else {
    bridge.notify(okMsg);
  }
}

export class LiteratureComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.dragDocId = null;
    this.zoteroData = null;
    this.zoteroLoading = false;
    this.busyItemKey = "";
    this.busyStageText = "";
    this._lastContainer = null;
    this._lastDocs = [];
  }

  resolveNotebookId() {
    const { store, notebooks } = this.ctx;
    const configured = store.state.settings.literatureNotebookId;
    if (configured && (notebooks || []).some((n) => n.id === configured)) {
      return configured;
    }
    const preferred = (notebooks || []).find((n) => /参考论文|文献|阅读/.test(n.name));
    return preferred?.id || notebooks?.[0]?.id || "";
  }

  async aiExtractFromDoc(doc, activeNbId) {
    const { bridge, ai, actions } = this.ctx;
    bridge.notify("正在读取思源正文并 AI 提炼文献属性...");
    const md = await bridge.exportDocMarkdown(doc.id);
    if (!md.trim()) {
      bridge.notify("该文档内容为空，请先写笔记或在弹窗粘贴引文", true);
      actions.openLiteratureModal(doc, activeNbId);
      return;
    }
    const res = await ai.parseLiterature(md);
    const merged = {
      ...doc,
      authors: res.data.authors || doc.authors,
      journal: res.data.journal || doc.journal,
      year: res.data.year || doc.year,
      method: res.data.method || doc.method,
      rating: res.data.rating || doc.rating,
      tags: res.data.tags || (Array.isArray(doc.tags) ? doc.tags.join(", ") : doc.tags),
      takeaway: res.data.takeaway || doc.takeaway,
      status: doc.status === "to_read" && res.data.status ? res.data.status : doc.status,
      _aiHint: res.source === "ai" ? "✨ 已由 AI 自动从思源正文提炼，核对后点击保存即可写回文档属性" : "⚡ 已由本地智能解析正文，核对后保存（在设置配置 AI Key 提炼更精准）",
    };
    actions.openLiteratureModal(merged, activeNbId);
  }

  async ensureZoteroLoaded({ force = false } = {}) {
    if (this.zoteroLoading) return;
    if (!force && this.zoteroData?.ok) return;
    this.zoteroLoading = true;
    this.repaintIfMounted();
    try {
      this.zoteroData = await this.ctx.zotero.listLibrary({ force });
    } catch (err) {
      this.zoteroData = { ok: false, error: err.message, collections: [], items: [] };
    } finally {
      this.zoteroLoading = false;
      this.repaintIfMounted();
    }
  }

  repaintIfMounted() {
    if (this._lastContainer && this._lastContainer.isConnected) {
      this.render(this._lastContainer, this._lastDocs);
    }
  }

  /* One-Click Deep Reading Pipeline (Zotero Item or Local PDF -> Crop Figures + Palette + AI Analysis -> SiYuan Doc!) */
  async runDeepReadForZoteroItem(item, activeNbId, { figuresOnly = false } = {}) {
    const { bridge, store, ai, zotero, actions } = this.ctx;
    if (this.busyItemKey) return;
    this.busyItemKey = item.key || "local-pdf";
    this.busyStageText = item.hasPdf ? "正在解析 PDF 并裁剪高颜值图表与色卡..." : "正在进行结构化论文精读...";
    this.repaintIfMounted();

    try {
      const maxFigs = store.state.settings?.zotero?.maxFigs ?? 8;
      let extracted = { textDigest: "", figures: [], phrases: [] };
      if (item.hasPdf && item.pdfPath) {
        extracted = await zotero.extractPdfBundle(item.pdfPath, {
          paperTitle: item.title,
          maxFigs,
        });
      }

      if (figuresOnly) {
        if (!extracted.figures?.length) {
          bridge.notify("该 PDF 未检测到独立图表（可尝试一键精读提取结构与句式）", true);
        } else {
          store.addLiteratureStudyItems({
            figures: extracted.figures.map((f) => ({
              ...f,
              paperTitle: item.title,
              journal: item.journal,
              year: item.year,
              zoteroUri: item.zoteroUri || "",
            })),
            phrases: (extracted.phrases || []).map((p) => ({
              ...p,
              paperTitle: item.title,
              journal: item.journal,
              year: item.year,
            })),
          });
          store.mutate((s) => { s.literatureUI.viewMode = "gallery"; }, "literature");
          bridge.notify(`🎨 已从论文提取 ${extracted.figures.length} 张图表与像素级色卡，已收录至「图表与句式库」✓`);
        }
        return;
      }

      this.busyStageText = ai.isConfigured()
        ? "正在调用 AI 生成深度精读分析、图表拆解与学术句式..."
        : "正在整理结构化精读报告、色卡与学术句式...";
      this.repaintIfMounted();

      const deepRes = await ai.deepReadPaper({
        title: item.title,
        authors: item.authors,
        journal: item.journal,
        year: item.year,
        abstract: item.abstract,
        textDigest: extracted.textDigest || item.abstract || "",
        figures: extracted.figures || [],
        annotations: item.annotations || [],
        localPhrases: extracted.phrases || [],
        zoteroUri: item.zoteroUri || "",
      });

      const analysis = deepRes.analysis || {};
      const figNotes = analysis.figureNotes || [];
      const mergedFigures = (extracted.figures || []).map((f, idx) => {
        const note = figNotes.find((n) => Number(n.index) === idx + 1) || figNotes[idx] || {};
        return {
          ...f,
          paperTitle: item.title,
          journal: item.journal,
          year: item.year,
          zoteroUri: item.zoteroUri || "",
          chartType: note.chartType || "",
          designTakeaway: note.designTakeaway || "",
          reuseTip: note.reuseTip || "",
        };
      });

      const mergedPhrases = (analysis.phrases || extracted.phrases || []).map((p) => ({
        ...p,
        paperTitle: item.title,
        journal: item.journal,
        year: item.year,
      }));

      // Persist extracted figures & reusable phrases into the study gallery!
      store.addLiteratureStudyItems({ figures: mergedFigures, phrases: mergedPhrases });

      // Generate the publication-grade SiYuan Deep Reading Document!
      const md = buildDeepReadSiYuanMarkdown({
        meta: {
          title: item.title,
          authors: item.authors,
          journal: item.journal,
          year: item.year,
          method: analysis.method,
          zoteroUri: item.zoteroUri,
        },
        analysis,
        figures: mergedFigures,
        annotations: item.annotations || [],
        source: deepRes.source,
      });

      const nbId = activeNbId || this.resolveNotebookId();
      const safeTitle = String(item.title || "论文精读笔记").replace(/[\\/:*?"<>|]/g, " ").trim().slice(0, 72);
      const docId = await bridge.createDocWithMd(nbId, `/精读·${safeTitle}`, md);
      if (docId) {
        const tagsStr = Array.isArray(analysis.tags) && analysis.tags.length
          ? analysis.tags.join(", ")
          : (item.tags || []).join(", ");
        await bridge.setBlockAttrs(docId, {
          "custom-lit-status": "reading",
          "custom-lit-authors": item.authors || "",
          "custom-lit-journal": item.journal || "",
          "custom-lit-year": item.year || "",
          "custom-lit-method": analysis.method || "",
          "custom-lit-rating": String(analysis.rating || 4),
          "custom-lit-tags": tagsStr,
          "custom-lit-takeaway": analysis.takeaway || "",
          "custom-zotero-key": item.key || "",
        });
        await actions.refreshLiteratureDocs();
        bridge.notify(`✨ 精读文档已生成（收录 ${mergedFigures.length} 张图表 + ${mergedPhrases.length} 条句式）`);
        bridge.openDoc(docId);
      } else {
        bridge.notify("精读分析与图表已保存至「图表与句式库」（预览模式下跳过思源建页）");
        store.mutate((s) => { s.literatureUI.viewMode = "gallery"; }, "literature");
      }
    } catch (err) {
      bridge.notify(`精读解析失败：${err.message}`, true);
    } finally {
      this.busyItemKey = "";
      this.busyStageText = "";
      this.repaintIfMounted();
    }
  }

  /* Deep Read an existing SiYuan literature doc (text-only / pasted paper text -> appends structured analysis & mines phrases) */
  async runDeepReadForSiYuanDoc(doc, activeNbId) {
    const { bridge, store, ai, actions } = this.ctx;
    if (this.busyItemKey) return;
    this.busyItemKey = doc.id;
    this.busyStageText = "正在精读思源文档并提炼论证分析与学术句式...";
    this.repaintIfMounted();
    try {
      const rawMd = await bridge.exportDocMarkdown(doc.id);
      const deepRes = await ai.deepReadPaper({
        title: doc.title,
        authors: doc.authors,
        journal: doc.journal,
        year: doc.year,
        abstract: doc.takeaway || "",
        textDigest: rawMd || doc.title,
      });
      const analysis = deepRes.analysis || {};
      const phrases = (analysis.phrases || []).map((p) => ({
        ...p,
        paperTitle: doc.title,
        journal: doc.journal,
        year: doc.year,
      }));
      if (phrases.length) {
        store.addLiteratureStudyItems({ phrases });
      }
      const md = buildDeepReadSiYuanMarkdown({
        meta: { title: doc.title, authors: doc.authors, journal: doc.journal, year: doc.year, method: analysis.method },
        analysis,
        figures: [],
        annotations: [],
        source: deepRes.source,
      });
      const nbId = activeNbId || this.resolveNotebookId();
      const safeTitle = String(doc.title || "论文精读").replace(/[\\/:*?"<>|]/g, " ").trim().slice(0, 68);
      const newDocId = await bridge.createDocWithMd(nbId, `/精读报告·${safeTitle}`, md);
      await bridge.setBlockAttrs(newDocId || doc.id, {
        "custom-lit-status": "reading",
        "custom-lit-method": analysis.method || doc.method || "",
        "custom-lit-takeaway": analysis.takeaway || doc.takeaway || "",
      });
      await actions.refreshLiteratureDocs();
      bridge.notify(`✨ 已生成精读报告并收录 ${phrases.length} 条学术句式`);
      if (newDocId) bridge.openDoc(newDocId);
    } catch (err) {
      bridge.notify(`精读失败：${err.message}`, true);
    } finally {
      this.busyItemKey = "";
      this.busyStageText = "";
      this.repaintIfMounted();
    }
  }

  async runLocalPdfDeepRead(activeNbId) {
    const { zotero, bridge } = this.ctx;
    const pdfPath = await zotero.pickLocalPdf();
    if (!pdfPath) {
      if (!bridge.isSiYuan) {
        await this.runDeepReadForZoteroItem({
          key: `local-${Date.now()}`,
          title: "本地导入示例论文：数字化转型与企业创新机制",
          authors: "本地 PDF",
          journal: "学术论文",
          year: todayISO().slice(0, 4),
          abstract: "",
          pdfPath: "/mock/local/sample.pdf",
          hasPdf: true,
          annotations: [],
        }, activeNbId);
      } else {
        bridge.notify("未选择 PDF 文件");
      }
      return;
    }
    const baseName = pdfPath.split(/[\\/]/).pop().replace(/\.pdf$/i, "");
    await this.runDeepReadForZoteroItem({
      key: `local-${Date.now()}`,
      title: baseName,
      authors: "",
      journal: "本地 PDF",
      year: baseName.match(/(19|20)\d{2}/)?.[0] || todayISO().slice(0, 4),
      abstract: "",
      pdfPath,
      hasPdf: true,
      annotations: [],
    }, activeNbId);
  }

  openFigureLightbox(fig) {
    const { bridge } = this.ctx;
    const palette = fig.palette || [];
    const hexList = palette.map((c) => `"${c.hex}"`).join(", ");
    const pyCode = `PALETTE = [${hexList}]`;

    this.ctx.actions.openCustomModal?.({
      title: fig.caption || "论文图表预览与配色学习",
      width: 760,
      bodyBuilder: (body) => {
        body.appendChild(
          el("div", { className: "ch-fig-lightbox-img-wrap" }, [
            el("img", { className: "ch-fig-lightbox-img", src: fig.dataUrl || fig.assetPath, alt: fig.caption || "Figure" }),
          ])
        );
        body.appendChild(
          el("div", { className: "ch-fig-lightbox-meta" }, [
            el("div", { className: "ch-fig-source", text: `来源：${fig.paperTitle || "未知论文"}${fig.journal ? ` · ${fig.journal}` : ""}${fig.year ? ` (${fig.year})` : ""} · 第 ${fig.page || "?"} 页` }),
            fig.designTakeaway ? el("div", { className: "ch-fig-note", text: `视觉拆解：${fig.designTakeaway}` }) : null,
            fig.reuseTip ? el("div", { className: "ch-fig-note", text: `复刻建议：${fig.reuseTip}` }) : null,
          ])
        );
        if (palette.length) {
          body.appendChild(
            el("div", { className: "ch-fig-swatch-row is-lg" }, palette.map((c) =>
              el("button", {
                className: "ch-fig-swatch-chip",
                type: "button",
                title: `点击复制 ${c.hex} (${c.role})`,
                onClick: () => copyTextSilently(c.hex, bridge, `已复制色值 ${c.hex} ✓`),
              }, [
                el("span", { className: "ch-fig-swatch-dot", style: { background: c.hex } }),
                el("span", { className: "ch-fig-swatch-hex", text: c.hex }),
                el("span", { className: "ch-fig-swatch-pct", text: `${c.pct}%` }),
              ])
            ))
          );
          body.appendChild(
            el("div", { className: "ch-fig-code-bar" }, [
              el("code", { text: pyCode }),
              el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                text: "复制 Matplotlib 色卡",
                onClick: () => copyTextSilently(pyCode, bridge, "已复制 Python 色卡数组 ✓"),
              }),
            ])
          );
        }
      },
    });
  }

  render(container, docs = []) {
    this._lastContainer = container;
    this._lastDocs = docs;
    const { store, bridge, actions, notebooks } = this.ctx;
    const ui = store.state.literatureUI || { viewMode: "board", statusFilter: "all", yearFilter: "all", searchQuery: "" };
    const study = store.state.literatureStudy || { figures: [], phrases: [] };
    const activeNbId = this.resolveNotebookId();
    const activeNb = (notebooks || []).find((n) => n.id === activeNbId);

    const counts = {
      all: docs.length,
      to_read: docs.filter((d) => d.status === "to_read").length,
      reading: docs.filter((d) => d.status === "reading").length,
      done: docs.filter((d) => d.status === "done").length,
      cited: docs.filter((d) => d.status === "cited").length,
    };

    const years = [...new Set(docs.map((d) => d.year).filter(Boolean))].sort((a, b) => b.localeCompare(a));

    const filtered = docs.filter((d) => {
      if (ui.statusFilter && ui.statusFilter !== "all" && d.status !== ui.statusFilter) return false;
      if (ui.yearFilter && ui.yearFilter !== "all" && d.year !== ui.yearFilter) return false;
      if (ui.searchQuery && ui.searchQuery.trim()) {
        const q = ui.searchQuery.trim().toLowerCase();
        const hay = `${d.title} ${d.authors} ${d.journal} ${d.method} ${d.takeaway} ${(d.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    container.innerHTML = "";
    const page = el("div", { className: "ch-module-page" });

    /* 1. KPI Summary Strip */
    page.appendChild(
      el("div", { className: "ch-kpi-grid is-4" }, [
        this.buildKpiCard("思源文献库", `${counts.all} 篇`, activeNb ? `来源：${activeNb.name}` : "思源原生文档", "accent"),
        this.buildKpiCard("精读中", `${counts.reading} 篇`, `已读完/引用 ${counts.done + counts.cited} 篇`, "teal"),
        this.buildKpiCard(
          "Zotero 联动",
          this.zoteroData?.ok ? `${this.zoteroData.totalItems} 篇` : "点击直连",
          this.zoteroData?.ok ? `含本地 PDF ${this.zoteroData.pdfCount} 份` : "读取 ~/Zotero 一键精读",
          "purple"
        ),
        this.buildKpiCard(
          "图表 & 句式沉淀",
          `${(study.figures || []).length} 图 / ${(study.phrases || []).length} 句`,
          "像素级配色色卡 + 顶刊模板",
          "amber"
        ),
      ])
    );

    /* 2. Main Card */
    const mainCard = el("section", { className: "ch-card ch-module-card" });

    const header = el("div", { className: "ch-card-head ch-module-head" }, [
      el("div", { className: "ch-card-title-group" }, [
        el("span", { className: "ch-card-accent-bar" }),
        el("span", { className: "ch-card-title", text: "文献阅读与精读工坊" }),
        el("span", { className: "ch-siyuan-native-badge", text: "思源笔记 × Zotero × 图表句式" }),
      ]),
      el("div", { className: "ch-module-actions" }, [
        el("select", {
          className: "ch-filter-select",
          title: "切换文献来源笔记本",
          onChange: async (e) => {
            store.mutate((s) => { s.settings.literatureNotebookId = e.target.value; }, "settings");
            await actions.refreshLiteratureDocs();
          },
        }, (notebooks || []).map((nb) =>
          el("option", { value: nb.id, text: `笔记本：${nb.name}`, selected: nb.id === activeNbId })
        )),
        el("button", {
          className: "ch-gantt-btn",
          type: "button",
          title: "选择本机任意 PDF 论文，一键提取图表色卡、学术句式并生成思源精读文档",
          onClick: () => this.runLocalPdfDeepRead(activeNbId),
        }, [
          el("span", { className: "ch-btn-icon-sm", html: ICONS.sparkles }),
          el("span", { text: "导入 PDF 精读" }),
        ]),
        el("button", {
          className: "ch-gantt-btn",
          type: "button",
          onClick: () => {
            downloadCSV(
              `文献阅读清单-${todayISO()}.csv`,
              ["题名", "作者", "期刊/会议", "年份", "阅读状态", "研究方法", "评分", "标签", "核心结论"],
              filtered.map((d) => [
                d.title, d.authors, d.journal, d.year,
                STATUS_MAP[d.status]?.label || d.status,
                d.method, d.rating || "", (d.tags || []).join("; "), d.takeaway,
              ])
            );
            bridge.notify("已导出文献清单 CSV");
          },
        }, [
          el("span", { className: "ch-btn-icon-sm", html: ICONS.download }),
          el("span", { text: "导出 CSV" }),
        ]),
        el("button", {
          className: "ch-gantt-btn is-primary",
          type: "button",
          text: "+ 新建文献笔记",
          onClick: () => actions.openLiteratureModal(null, activeNbId),
        }),
      ]),
    ]);
    mainCard.appendChild(header);

    /* Busy Progress Banner (during PDF cropping / AI deep reading) */
    if (this.busyItemKey) {
      mainCard.appendChild(
        el("div", { className: "ch-zot-busy-banner" }, [
          el("span", { className: "ch-btn-icon-sm", html: ICONS.sparkles }),
          el("strong", { text: this.busyStageText || "正在精读论文并提取图表..." }),
        ])
      );
    }

    /* Mode Switcher + Contextual Filter Row */
    const isSiYuanTab = ui.viewMode === "board" || ui.viewMode === "table";
    const filterBar = el("div", { className: "ch-tasks-focus-row" }, [
      el("div", { className: "ch-tasks-filter-left" }, isSiYuanTab ? [
        el("div", { className: "ch-focus-chips" }, [
          ["all", "全部", counts.all],
          ...LIT_STATUSES.map((s) => [s.key, s.label, counts[s.key]]),
        ].map(([k, lbl, num]) =>
          el("button", {
            className: `ch-focus-chip ${ui.statusFilter === k ? "is-active" : ""}`,
            type: "button",
            onClick: () => store.mutate((s) => { s.literatureUI.statusFilter = k; }, "literature"),
          }, [
            el("span", { text: lbl }),
            el("span", { className: "ch-focus-chip-num", text: String(num) }),
          ])
        )),
        years.length
          ? el("select", {
              className: "ch-filter-select",
              onChange: (e) => store.mutate((s) => { s.literatureUI.yearFilter = e.target.value; }, "literature"),
            }, [
              el("option", { value: "all", text: "年份：全部", selected: ui.yearFilter === "all" }),
              ...years.map((y) => el("option", { value: y, text: `${y} 年`, selected: ui.yearFilter === y })),
            ])
          : null,
        el("div", { className: "ch-inline-search" }, [
          el("span", { className: "ch-inline-search-icon", html: ICONS.search }),
          el("input", {
            className: "ch-inline-search-input",
            type: "text",
            placeholder: "搜篇名、期刊、方法、结论...",
            value: ui.searchQuery || "",
            onInput: (e) => {
              store.state.literatureUI.searchQuery = e.target.value;
              store.scheduleSave();
              this.renderBodyOnly(mainCard, docs);
            },
          }),
        ]),
      ] : ui.viewMode === "zotero" ? [
        el("span", {
          className: "ch-zot-status-pill",
          text: this.zoteroLoading
            ? "正在读取本地 Zotero 文献库..."
            : this.zoteroData?.ok
            ? `已直连 Zotero (${this.zoteroData.dataDir}) · ${this.zoteroData.totalItems} 篇 · ${this.zoteroData.pdfCount} 份 PDF`
            : "点击右侧刷新连接本地 Zotero",
        }),
        el("button", {
          className: "ch-mini-text-btn is-accent",
          type: "button",
          text: "刷新 Zotero",
          onClick: () => this.ensureZoteroLoaded({ force: true }),
        }),
      ] : [
        el("span", {
          className: "ch-zot-status-pill",
          text: `已沉淀 ${(study.figures || []).length} 张高颜值论文图表 · ${(study.phrases || []).length} 条顶刊学术句式`,
        }),
      ]),
      el("div", { className: "ch-view-switch" }, [
        el("button", {
          className: `ch-view-switch-btn ${ui.viewMode === "board" ? "is-active" : ""}`,
          type: "button",
          onClick: () => store.mutate((s) => { s.literatureUI.viewMode = "board"; }, "literature"),
        }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.kanban }), el("span", { text: "阅读看板" })]),
        el("button", {
          className: `ch-view-switch-btn ${ui.viewMode === "table" ? "is-active" : ""}`,
          type: "button",
          onClick: () => store.mutate((s) => { s.literatureUI.viewMode = "table"; }, "literature"),
        }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.list }), el("span", { text: "学术矩阵" })]),
        el("button", {
          className: `ch-view-switch-btn ${ui.viewMode === "zotero" ? "is-active" : ""}`,
          type: "button",
          onClick: () => {
            store.mutate((s) => { s.literatureUI.viewMode = "zotero"; }, "literature");
            this.ensureZoteroLoaded();
          },
        }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.bookOpen }), el("span", { text: "Zotero 文献库" })]),
        el("button", {
          className: `ch-view-switch-btn ${ui.viewMode === "gallery" ? "is-active" : ""}`,
          type: "button",
          onClick: () => store.mutate((s) => { s.literatureUI.viewMode = "gallery"; }, "literature"),
        }, [el("span", { className: "ch-btn-icon-sm", html: ICONS.sparkles }), el("span", { text: "图表与句式库" })]),
      ]),
    ]);
    mainCard.appendChild(filterBar);

    const bodyHost = el("div", { className: "ch-lit-body-host", dataset: { litBody: "1" } });
    mainCard.appendChild(bodyHost);

    if (ui.viewMode === "zotero") {
      if (!this.zoteroData && !this.zoteroLoading) {
        this.ensureZoteroLoaded();
      }
      this.paintZoteroView(bodyHost, activeNbId);
    } else if (ui.viewMode === "gallery") {
      this.paintStudyGallery(bodyHost, activeNbId);
    } else {
      this.paintBody(bodyHost, filtered, activeNbId);
    }

    page.appendChild(mainCard);
    container.appendChild(page);
  }

  renderBodyOnly(mainCard, docs) {
    const bodyHost = mainCard.querySelector("[data-lit-body]");
    if (!bodyHost) return;
    const ui = this.ctx.store.state.literatureUI;
    if (ui.viewMode === "zotero") {
      this.paintZoteroView(bodyHost, this.resolveNotebookId());
      return;
    }
    if (ui.viewMode === "gallery") {
      this.paintStudyGallery(bodyHost, this.resolveNotebookId());
      return;
    }
    const filtered = docs.filter((d) => {
      if (ui.statusFilter && ui.statusFilter !== "all" && d.status !== ui.statusFilter) return false;
      if (ui.yearFilter && ui.yearFilter !== "all" && d.year !== ui.yearFilter) return false;
      if (ui.searchQuery && ui.searchQuery.trim()) {
        const q = ui.searchQuery.trim().toLowerCase();
        const hay = `${d.title} ${d.authors} ${d.journal} ${d.method} ${d.takeaway} ${(d.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    this.paintBody(bodyHost, filtered, this.resolveNotebookId());
  }

  /* ===== TAB 3: Live Zotero Library + One-Click Deep Reading & Figure Extraction ===== */
  paintZoteroView(host, activeNbId) {
    const { store, bridge } = this.ctx;
    const ui = store.state.literatureUI || {};
    host.innerHTML = "";

    if (this.zoteroLoading) {
      host.appendChild(el("div", { className: "ch-card-empty", text: "正在无锁读取本地 Zotero 数据库与 PDF 附件列表..." }));
      return;
    }
    if (!this.zoteroData || !this.zoteroData.ok) {
      host.appendChild(
        el("div", { className: "ch-gantt-empty" }, [
          el("span", { text: this.zoteroData?.error || "尚未连接本地 Zotero，请确认 Zotero 目录位于 ~/Zotero" }),
          el("button", {
            className: "ch-gantt-btn is-primary",
            type: "button",
            text: "重新连接 Zotero",
            onClick: () => this.ensureZoteroLoaded({ force: true }),
          }),
        ])
      );
      return;
    }

    const { collections = [], items = [] } = this.zoteroData;
    const activeCol = ui.zoteroCollection || "all";
    const onlyPdf = Boolean(ui.zoteroOnlyPdf);
    const query = (ui.zoteroQuery || "").trim().toLowerCase();

    const filtered = items.filter((it) => {
      if (activeCol !== "all" && !(it.collectionKeys || []).includes(activeCol)) return false;
      if (onlyPdf && !it.hasPdf) return false;
      if (query) {
        const hay = `${it.title} ${it.authors} ${it.journal} ${it.year} ${(it.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    // Zotero Sub-Filter Toolbar
    host.appendChild(
      el("div", { className: "ch-zot-toolbar" }, [
        el("select", {
          className: "ch-filter-select",
          onChange: (e) => {
            store.state.literatureUI.zoteroCollection = e.target.value;
            store.scheduleSave();
            this.paintZoteroView(host, activeNbId);
          },
        }, [
          el("option", { value: "all", text: `全部分类 (${items.length})`, selected: activeCol === "all" }),
          ...collections.map((c) =>
            el("option", { value: c.key, text: `${c.name} (${c.count})`, selected: activeCol === c.key })
          ),
        ]),
        el("button", {
          className: `ch-focus-chip ${onlyPdf ? "is-active" : ""}`,
          type: "button",
          onClick: () => {
            store.state.literatureUI.zoteroOnlyPdf = !onlyPdf;
            store.scheduleSave();
            this.paintZoteroView(host, activeNbId);
          },
        }, [
          el("span", { text: "仅看含 PDF 附件" }),
          el("span", { className: "ch-focus-chip-num", text: String(items.filter((x) => x.hasPdf).length) }),
        ]),
        el("div", { className: "ch-inline-search" }, [
          el("span", { className: "ch-inline-search-icon", html: ICONS.search }),
          el("input", {
            className: "ch-inline-search-input",
            type: "text",
            placeholder: "搜 Zotero 题名、作者、期刊、标签...",
            value: ui.zoteroQuery || "",
            onInput: (e) => {
              store.state.literatureUI.zoteroQuery = e.target.value;
              store.scheduleSave();
              this.paintZoteroListOnly(host, filteredListContainer, items, activeNbId);
            },
          }),
        ]),
      ])
    );

    const filteredListContainer = el("div", { className: "ch-zot-list" });
    host.appendChild(filteredListContainer);
    this.renderZoteroItems(filteredListContainer, filtered, activeNbId);
  }

  paintZoteroListOnly(host, listEl, items, activeNbId) {
    const ui = this.ctx.store.state.literatureUI || {};
    const activeCol = ui.zoteroCollection || "all";
    const onlyPdf = Boolean(ui.zoteroOnlyPdf);
    const query = (ui.zoteroQuery || "").trim().toLowerCase();
    const filtered = items.filter((it) => {
      if (activeCol !== "all" && !(it.collectionKeys || []).includes(activeCol)) return false;
      if (onlyPdf && !it.hasPdf) return false;
      if (query) {
        const hay = `${it.title} ${it.authors} ${it.journal} ${it.year} ${(it.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
    this.renderZoteroItems(listEl, filtered, activeNbId);
  }

  renderZoteroItems(listEl, items, activeNbId) {
    const { bridge } = this.ctx;
    listEl.innerHTML = "";
    if (!items.length) {
      listEl.appendChild(el("div", { className: "ch-card-empty", text: "当前筛选下暂无匹配的 Zotero 文献" }));
      return;
    }

    items.slice(0, 60).forEach((item) => {
      const isBusy = this.busyItemKey === item.key;
      listEl.appendChild(
        el("article", { className: "ch-zot-row" }, [
          el("div", { className: "ch-zot-main" }, [
            el("div", { className: "ch-zot-title", text: item.title }),
            el("div", { className: "ch-zot-meta" }, [
              item.journal ? el("span", { className: "ch-soft-tag is-journal", text: item.journal }) : null,
              item.year ? el("span", { className: "ch-soft-tag", text: item.year }) : null,
              item.authors ? el("span", { className: "ch-zot-authors", text: item.authors }) : null,
              item.hasPdf
                ? el("span", { className: "ch-soft-tag is-ok", text: "📄 含 PDF" })
                : el("span", { className: "ch-soft-tag", text: "仅元数据" }),
              item.annotations?.length
                ? el("span", { className: "ch-soft-tag is-accent", text: `${item.annotations.length} 条高亮批注` })
                : null,
            ]),
            item.abstract ? el("div", { className: "ch-zot-abs", text: item.abstract.slice(0, 150) }) : null,
          ]),
          el("div", { className: "ch-zot-acts" }, [
            el("button", {
              className: "ch-gantt-btn is-primary",
              type: "button",
              disabled: Boolean(this.busyItemKey),
              title: "自动读取 PDF 全文、裁出论文图表与色卡、提炼论证与顶刊句式，一键生成思源精读笔记",
              text: isBusy ? "精读中..." : "✨ 一键精读生成文档",
              onClick: () => this.runDeepReadForZoteroItem(item, activeNbId, { figuresOnly: false }),
            }),
            item.hasPdf
              ? el("button", {
                  className: "ch-mini-text-btn is-accent",
                  type: "button",
                  disabled: Boolean(this.busyItemKey),
                  title: "仅裁剪该论文中的高质量图表并提取像素级 HEX 配色色卡，收入图表画廊学习",
                  text: "🎨 提取图表学习",
                  onClick: () => this.runDeepReadForZoteroItem(item, activeNbId, { figuresOnly: true }),
                })
              : null,
            item.zoteroUri
              ? el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  title: "在 Zotero 中定位打开这篇文献",
                  text: "Zotero ↗",
                  onClick: () => {
                    try { window.open(item.zoteroUri); } catch {}
                    bridge.notify("已唤起 Zotero 定位该文献");
                  },
                })
              : null,
          ]),
        ])
      );
    });
  }

  /* ===== TAB 4: Extracted High-Value Figures Learning Gallery + Reusable Academic Phrasebank ===== */
  paintStudyGallery(host, activeNbId) {
    const { store, bridge } = this.ctx;
    const study = store.state.literatureStudy || { figures: [], phrases: [] };
    const figures = study.figures || [];
    const phrases = study.phrases || [];
    const activeCat = store.state.literatureUI?.phraseCategory || "all";

    host.innerHTML = "";

    /* Section A: Paper Figures & Pixel-Level Color Palettes */
    const figSection = el("div", { className: "ch-study-section" }, [
      el("div", { className: "ch-study-sec-head" }, [
        el("div", { className: "ch-study-sec-title" }, [
          el("strong", { text: `🎨 高颜值论文图表与色卡画廊（${figures.length} 张）` }),
          el("span", { text: "点击图片可放大精学构图，点击色块复制 HEX，一键导出 Matplotlib 色卡" }),
        ]),
        el("button", {
          className: "ch-mini-text-btn is-accent",
          type: "button",
          text: "+ 从 Zotero 提取更多图表",
          onClick: () => {
            store.mutate((s) => { s.literatureUI.viewMode = "zotero"; }, "literature");
            this.ensureZoteroLoaded();
          },
        }),
      ]),
    ]);

    if (!figures.length) {
      figSection.appendChild(
        el("div", { className: "ch-card-empty" }, [
          el("div", { text: "画廊暂空：切换到「Zotero 文献库」点击任意含 PDF 论文的「✨ 一键精读」或「🎨 提取图表学习」，即可自动裁图并分析配色。" }),
        ])
      );
    } else {
      const grid = el("div", { className: "ch-fig-gallery-grid" });
      figures.forEach((fig) => {
        const palette = fig.palette || [];
        const hexArr = palette.map((c) => `"${c.hex}"`).join(", ");
        grid.appendChild(
          el("article", { className: "ch-fig-card" }, [
            el("div", {
              className: "ch-fig-thumb-wrap",
              title: "点击查看大图与完整配色分析",
              onClick: () => this.openFigureLightbox(fig),
            }, [
              fig.dataUrl || fig.assetPath
                ? el("img", { className: "ch-fig-thumb", src: fig.dataUrl || fig.assetPath, alt: fig.caption || "Figure" })
                : el("div", { className: "ch-fig-placeholder", text: "图表已归档至思源" }),
              el("span", { className: "ch-fig-page-pill", text: `p.${fig.page || "?"}` }),
            ]),
            el("div", { className: "ch-fig-body" }, [
              el("div", { className: "ch-fig-cap", text: fig.caption || fig.fileName || "论文图表" }),
              el("div", { className: "ch-fig-src", text: `${fig.paperTitle || ""}${fig.journal ? ` · ${fig.journal}` : ""}` }),
              palette.length
                ? el("div", { className: "ch-fig-swatch-row" }, palette.slice(0, 5).map((c) =>
                    el("button", {
                      className: "ch-fig-swatch-chip",
                      type: "button",
                      title: `复制 ${c.hex} (${c.pct}%)`,
                      onClick: () => copyTextSilently(c.hex, bridge, `已复制色值 ${c.hex} ✓`),
                    }, [
                      el("span", { className: "ch-fig-swatch-dot", style: { background: c.hex } }),
                      el("span", { className: "ch-fig-swatch-hex", text: c.hex }),
                    ])
                  ))
                : null,
              fig.designTakeaway ? el("div", { className: "ch-fig-takeaway", text: fig.designTakeaway }) : null,
              el("div", { className: "ch-fig-foot" }, [
                palette.length
                  ? el("button", {
                      className: "ch-mini-text-btn is-accent",
                      type: "button",
                      text: "复制 Matplotlib 色卡",
                      onClick: () => copyTextSilently(`PALETTE = [${hexArr}]`, bridge, "已复制 Matplotlib 配色代码 ✓"),
                    })
                  : el("span"),
                el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: "移除",
                  onClick: () => store.removeStudyFigure(fig.id),
                }),
              ]),
            ]),
          ])
        );
      });
      figSection.appendChild(grid);
    }
    host.appendChild(figSection);

    /* Section B: Reusable Top-Journal Academic Phrasebank */
    const filteredPhrases = phrases.filter((p) => activeCat === "all" || p.category === activeCat);
    const phraseSection = el("div", { className: "ch-study-section" }, [
      el("div", { className: "ch-study-sec-head" }, [
        el("div", { className: "ch-study-sec-title" }, [
          el("strong", { text: `✍️ 顶刊可复用学术句式库（${phrases.length} 条）` }),
          el("span", { text: "从精读论文中自动提炼的高级表达与填空式写作模板" }),
        ]),
        el("div", { className: "ch-focus-chips" }, PHRASE_CATS.map((cat) =>
          el("button", {
            className: `ch-focus-chip ${activeCat === cat.key ? "is-active" : ""}`,
            type: "button",
            onClick: () => store.mutate((s) => { s.literatureUI.phraseCategory = cat.key; }, "literature"),
          }, [el("span", { text: cat.label })])
        )),
      ]),
    ]);

    if (!filteredPhrases.length) {
      phraseSection.appendChild(
        el("div", { className: "ch-card-empty", text: "当前分类下暂无收藏句式，运行「✨ 一键精读」后会自动归类入库。" })
      );
    } else {
      const pGrid = el("div", { className: "ch-phrase-list" });
      filteredPhrases.forEach((ph) => {
        pGrid.appendChild(
          el("article", { className: "ch-phrase-card" }, [
            el("div", { className: "ch-phrase-head" }, [
              el("span", { className: "ch-soft-tag is-accent", text: ph.categoryLabel || "学术句式" }),
              el("span", { className: "ch-phrase-src", text: `${ph.paperTitle || ""}${ph.journal ? ` · ${ph.journal}` : ""}` }),
              el("div", { className: "ch-phrase-acts" }, [
                el("button", {
                  className: "ch-mini-text-btn is-accent",
                  type: "button",
                  text: "复制模板",
                  onClick: () => copyTextSilently(ph.template || ph.sentence, bridge, "已复制可复用学术句式模板 ✓"),
                }),
                el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: "复制原句",
                  onClick: () => copyTextSilently(ph.sentence, bridge, "已复制原句 ✓"),
                }),
                el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: "删",
                  onClick: () => store.removeStudyPhrase(ph.id),
                }),
              ]),
            ]),
            el("div", { className: "ch-phrase-orig", text: ph.sentence }),
            ph.template && ph.template !== ph.sentence
              ? el("div", { className: "ch-phrase-tpl" }, [
                  el("span", { className: "ch-phrase-tpl-lbl", text: "可套用模板：" }),
                  el("span", { text: ph.template }),
                ])
              : null,
            ph.whyGood ? el("div", { className: "ch-phrase-why", text: `亮点：${ph.whyGood}` }) : null,
          ])
        );
      });
      phraseSection.appendChild(pGrid);
    }
    host.appendChild(phraseSection);
  }

  /* ===== TAB 1 & TAB 2: Existing SiYuan Board & Academic Matrix (with ✨ 精读 button!) ===== */
  paintBody(host, items, activeNbId) {
    const { bridge, actions } = this.ctx;
    const ui = this.ctx.store.state.literatureUI;
    host.innerHTML = "";

    if (!items.length) {
      host.appendChild(
        el("div", { className: "ch-gantt-empty" }, [
          el("span", { text: "当前筛选条件下暂无文献笔记，可新建思源文献笔记或切到「Zotero 文献库」一键精读导入" }),
          el("button", {
            className: "ch-gantt-btn is-primary",
            type: "button",
            text: "+ 新建文献笔记",
            onClick: () => actions.openLiteratureModal(null, activeNbId),
          }),
        ])
      );
      return;
    }

    if (ui.viewMode === "table") {
      const wrap = el("div", { className: "ch-table-wrap" });
      const table = el("table", { className: "ch-data-table" }, [
        el("thead", {}, [
          el("tr", {}, [
            el("th", { text: "文献标题（点击打开思源笔记）" }),
            el("th", { text: "期刊 / 年份" }),
            el("th", { text: "研究方法" }),
            el("th", { text: "核心结论" }),
            el("th", { text: "状态" }),
            el("th", { text: "操作" }),
          ]),
        ]),
        el("tbody", {}, items.map((doc) =>
          el("tr", {}, [
            el("td", { className: "ch-td-title" }, [
              el("button", {
                className: "ch-link-title-btn",
                type: "button",
                text: doc.title,
                onClick: () => bridge.openDoc(doc.id),
              }),
              doc.authors ? el("div", { className: "ch-td-sub", text: doc.authors }) : null,
            ]),
            el("td", {}, [
              el("div", { text: doc.journal || "—" }),
              doc.year ? el("div", { className: "ch-td-sub", text: `${doc.year}年` }) : null,
            ]),
            el("td", {}, [doc.method ? el("span", { className: "ch-soft-tag", text: doc.method }) : el("span", { className: "ch-td-sub", text: "—" })]),
            el("td", { className: "ch-td-wrap", text: doc.takeaway || "—" }),
            el("td", {}, [
              el("select", {
                className: `ch-status-pill-select is-${STATUS_MAP[doc.status]?.tone || "open"}`,
                onChange: async (e) => {
                  await bridge.setBlockAttrs(doc.id, { "custom-lit-status": e.target.value });
                  await actions.refreshLiteratureDocs();
                },
              }, LIT_STATUSES.map((s) => el("option", { value: s.key, text: s.label, selected: doc.status === s.key }))),
            ]),
            el("td", { className: "ch-td-acts" }, [
              el("div", { className: "ch-td-acts-inner" }, [
                el("button", {
                  className: "ch-mini-text-btn is-ai-tint",
                  type: "button",
                  title: "一键生成结构化深度精读报告并提取可复用学术句式",
                  text: "✨ 精读",
                  onClick: () => this.runDeepReadForSiYuanDoc(doc, activeNbId),
                }),
                el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: "属性",
                  onClick: () => actions.openLiteratureModal(doc, activeNbId),
                }),
              ]),
            ]),
          ])
        )),
      ]);
      wrap.appendChild(table);
      host.appendChild(wrap);
      return;
    }

    // Kanban board by reading status (with drag-and-drop -> writes SiYuan custom-lit-status!)
    const board = el("div", { className: "ch-kanban-board ch-lit-board" });
    LIT_STATUSES.forEach((col) => {
      const colDocs = items.filter((d) => d.status === col.key);
      const colEl = el("section", {
        className: `ch-kanban-col is-tone-${col.tone}`,
        onDragover: (e) => {
          if (!this.dragDocId) return;
          e.preventDefault();
          colEl.classList.add("is-drop-over");
        },
        onDragleave: (e) => {
          if (!colEl.contains(e.relatedTarget)) colEl.classList.remove("is-drop-over");
        },
        onDrop: async (e) => {
          e.preventDefault();
          colEl.classList.remove("is-drop-over");
          const id = this.dragDocId || e.dataTransfer.getData("text/plain");
          this.dragDocId = null;
          if (!id) return;
          await bridge.setBlockAttrs(id, { "custom-lit-status": col.key });
          bridge.notify(`已移动到「${col.label}」`);
          await actions.refreshLiteratureDocs();
        },
      }, [
        el("div", { className: "ch-kanban-col-head" }, [
          el("span", { className: "ch-kanban-col-title", text: col.label }),
          el("span", { className: "ch-kanban-col-count", text: String(colDocs.length) }),
        ]),
      ]);

      const cards = el("div", { className: "ch-kanban-cards" });
      colDocs.forEach((doc) => {
        const stars = doc.rating ? "★".repeat(Math.min(5, doc.rating)) : "";
        const card = el("article", {
          className: "ch-task-card ch-lit-card",
          draggable: "true",
          onDragstart: (e) => {
            this.dragDocId = doc.id;
            card.classList.add("is-dragging");
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", doc.id);
          },
          onDragend: () => {
            this.dragDocId = null;
            card.classList.remove("is-dragging");
          },
        }, [
          el("div", {
            className: "ch-lit-card-title",
            text: doc.title,
            title: "点击在思源中打开阅读笔记（拖到其他列可改阅读状态）",
            onClick: () => bridge.openDoc(doc.id),
          }),
          (doc.journal || doc.year || doc.authors)
            ? el("div", { className: "ch-lit-meta" }, [
                doc.journal ? el("span", { className: "ch-soft-tag is-journal", text: doc.journal }) : null,
                doc.year ? el("span", { className: "ch-soft-tag", text: doc.year }) : null,
                stars ? el("span", { className: "ch-lit-stars", text: stars }) : null,
              ])
            : null,
          doc.method ? el("div", { className: "ch-lit-method", text: `方法：${doc.method}` }) : null,
          doc.takeaway ? el("div", { className: "ch-lit-takeaway", text: doc.takeaway }) : null,
          el("div", { className: "ch-task-card-foot" }, [
            el("span", { className: "ch-lit-updated", text: doc.updated ? `更新 ${formatSiYuanUpdated(doc.updated)}` : "思源文档" }),
            el("div", { className: "ch-task-card-actions" }, [
              el("button", {
                className: "ch-mini-text-btn is-ai-tint",
                type: "button",
                title: "一键生成深度精读报告并提取顶刊句式",
                text: "✨ 精读",
                onClick: () => this.runDeepReadForSiYuanDoc(doc, activeNbId),
              }),
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                text: "属性",
                onClick: () => actions.openLiteratureModal(doc, activeNbId),
              }),
              el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                text: "打开",
                onClick: () => bridge.openDoc(doc.id),
              }),
            ]),
          ]),
        ]);
        cards.appendChild(card);
      });
      cards.appendChild(
        el("button", {
          className: "ch-kanban-add-btn",
          type: "button",
          text: "+",
          title: `新建「${col.label}」文献笔记`,
          onClick: () => actions.openLiteratureModal({ status: col.key }, activeNbId),
        })
      );
      colEl.appendChild(cards);
      board.appendChild(colEl);
    });
    host.appendChild(board);
  }

  buildKpiCard(label, value, sub, tone = "accent") {
    return el("div", { className: `ch-card ch-kpi-card is-${tone}` }, [
      el("div", { className: "ch-kpi-label", text: label }),
      el("div", { className: "ch-kpi-value", text: value }),
      el("div", { className: "ch-kpi-sub", text: sub }),
    ]);
  }
}
