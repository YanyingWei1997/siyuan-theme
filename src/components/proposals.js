/* Proposal Writing, Annotation Reading & AI Prompt Studio (课题写作 · AI / 精修 / 批注阅读三栏一体工作台)
   - Slim 1-line studio bar (zero bulky top KPI bloat -> maximum height for reading, editing & annotating!)
   - View 1 ("studio"): 3-Pane Document-First Workspace
       Left (216px, collapsible): Proposal switcher + Chapter outline + SiYuan Fund-Book & Grants links
       Center (flex: 1, generous serif paper): Edit mode (with Undo) <-> Annotate-Reading mode (colored inline highlights + text-selection bar)
       Right (336px, collapsible): AI Copilot (5 quick actions + prompt compiler + custom instruction + safe diff preview) <-> Annotations & Redlines
   - View 2 ("prompts"): Full-Width Master-Detail Prompt & Skeleton Direct Reader/Editor (zero 145px truncated mini-boxes!) */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import { todayISO, diffDaysISO } from "../utils/date.js";
import {
  PROPOSAL_STAGES,
  SECTION_STATUSES,
  PROMPT_VARIABLES,
  ANNOTATION_TONES,
  countProposalChars,
  compileProposalPrompt,
  buildProposalAiActionPrompt,
  buildProposalRootMarkdown,
  buildProposalSectionMarkdown,
} from "../proposal-engine.js";

const CAT_COLORS = ["#c96442", "#2b4c7e", "#2f5d50", "#065279", "#786855", "#a34e63", "#5e6ad2", "#4a5659"];

function copyTextSafe(text, bridge, okMsg = "已复制到剪贴板 ✓") {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(
      () => bridge.notify(okMsg),
      () => fallbackCopy(text, bridge, okMsg)
    );
  } else {
    fallbackCopy(text, bridge, okMsg);
  }
}

function fallbackCopy(text, bridge, okMsg) {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    bridge.notify(okMsg);
  } catch {
    bridge.notify("复制失败，请手动全选复制", true);
  }
}

/* Split a paragraph cleanly into text & highlighted annotation spans (safe DOM nodes, zero innerHTML injection!) */
function buildAnnotatedParagraphNodes(text, activeAnnotations = [], onClickAnn) {
  const ranges = [];
  for (const ann of activeAnnotations) {
    if (!ann.quote || ann.resolved) continue;
    const idx = text.indexOf(ann.quote);
    if (idx >= 0) {
      ranges.push({ start: idx, end: idx + ann.quote.length, ann });
    }
  }
  if (!ranges.length) return [document.createTextNode(text)];

  ranges.sort((a, b) => a.start - b.start || b.end - a.end);
  const nonOverlap = [];
  let cursor = 0;
  for (const r of ranges) {
    if (r.start >= cursor) {
      nonOverlap.push(r);
      cursor = r.end;
    }
  }

  const out = [];
  let pos = 0;
  for (const r of nonOverlap) {
    if (r.start > pos) out.push(document.createTextNode(text.slice(pos, r.start)));
    const toneInfo = ANNOTATION_TONES.find((t) => t.key === r.ann.tone) || ANNOTATION_TONES[0];
    const mark = el("mark", {
      className: `ch-prop-ann-mark is-tone-${toneInfo.key}`,
      title: `【${toneInfo.label}】${r.ann.comment}`,
      text: text.slice(r.start, r.end),
      onClick: (e) => {
        e.stopPropagation();
        if (onClickAnn) onClickAnn(r.ann);
      },
    });
    out.push(mark);
    pos = r.end;
  }
  if (pos < text.length) out.push(document.createTextNode(text.slice(pos)));
  return out;
}

export class ProposalsComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.activeView = "studio"; // "studio" | "prompts"
    this.docMode = "edit"; // "edit" | "annotate"
    this.rightTab = "ai"; // "ai" | "annotations"
    this.leftCollapsed = false;
    this.rightCollapsed = false;

    this.selectedProposalId = "";
    this.activeSectionId = "";
    this.selectedCategoryId = "";
    this.selectedPromptId = "";

    this.promptDrawerOpen = false;
    this.redlinesOpen = false;
    this.customAiInstruction = "";
    this.selectedQuote = "";
    this.activeAnnId = "";
    this.newAnnComment = "";
    this.newAnnTone = "issue";

    this.aiOutput = null; // { actionLabel, text, isCritique, prevChars, nextChars }
    this.aiRunning = false;
    this.buildingBook = false;

    this.refDocs = [];
    this.refDocsLoadedFor = "";
    this.selectedRefDocId = "";
    this.refDocCache = new Map();

    this.compiledPromptOverride = "";
    this.compiledPromptKey = "";
    this.hostEl = null;
  }

  resolveTemplateNotebook() {
    const nbs = this.ctx.notebooksOverview?.length ? this.ctx.notebooksOverview : this.ctx.notebooks || [];
    return (
      nbs.find((n) => /课题|基金|申报/.test(n.name || "")) ||
      nbs.find((n) => /论文/.test(n.name || "")) ||
      nbs[0] ||
      null
    );
  }

  async ensureTemplateDocsLoaded() {
    const nb = this.resolveTemplateNotebook();
    if (!nb?.id || this.refDocsLoadedFor === nb.id) return;
    this.refDocsLoadedFor = nb.id;
    try {
      this.refDocs = await this.ctx.bridge.queryNotebookDocs(nb.id, "", 50);
      if (this.hostEl && this.ctx.store.state.activeWorkspaceTab === "proposals") {
        this.paint(this.hostEl);
      }
    } catch {
      this.refDocs = [];
    }
  }

  render(container) {
    this.hostEl = container;
    this.ensureTemplateDocsLoaded();
    this.paint(container);
  }

  paint(container) {
    const { store } = this.ctx;
    const categories = store.state.proposalCategories || [];
    const proposals = store.state.proposals || [];
    const summary = store.getProposalsSummary();
    const today = todayISO();

    if (!this.selectedCategoryId || !categories.some((c) => c.id === this.selectedCategoryId)) {
      this.selectedCategoryId = categories[0]?.id || "";
    }
    if (!this.selectedProposalId || !proposals.some((p) => p.id === this.selectedProposalId)) {
      this.selectedProposalId = proposals[0]?.id || "";
    }

    const activeCatObj = categories.find((c) => c.id === this.selectedCategoryId) || categories[0];
    if (activeCatObj && (!this.selectedPromptId || !(activeCatObj.prompts || []).some((p) => p.id === this.selectedPromptId))) {
      this.selectedPromptId = activeCatObj.prompts?.[0]?.id || "";
    }

    container.innerHTML = "";
    const page = el("div", { className: "ch-prop-shell" });

    /* ===== SLIM 1-LINE STUDIO RIBBON (No bulky KPI wall — maximizes full reading/writing canvas!) ===== */
    const tplNb = this.resolveTemplateNotebook();
    const leftDaysTxt = summary.nearestDeadline
      ? `最近截止剩 ${Math.max(0, diffDaysISO(today, summary.nearestDeadline.deadline))} 天`
      : `${summary.categoryCount} 类基金规范`;

    page.appendChild(
      el("div", { className: "ch-prop-ribbon" }, [
        el("div", { className: "ch-prop-ribbon-left" }, [
          el("div", { className: "ch-view-switch" }, [
            el("button", {
              className: `ch-view-switch-btn ${this.activeView === "studio" ? "is-active" : ""}`,
              type: "button",
              onClick: () => { this.activeView = "studio"; this.paint(container); },
            }, [el("span", { className: "ch-btn-icon-xs", html: ICONS.penTool }), el("span", { text: "写作·批注·AI 台" })]),
            el("button", {
              className: `ch-view-switch-btn ${this.activeView === "prompts" ? "is-active" : ""}`,
              type: "button",
              onClick: () => { this.activeView = "prompts"; this.paint(container); },
            }, [el("span", { className: "ch-btn-icon-xs", html: ICONS.sparkles }), el("span", { text: `提示词与骨架库 (${summary.totalPrompts})` })]),
          ]),
          el("span", {
            className: "ch-prop-ribbon-meta",
            text: `${summary.activeCount} 在写 · ${summary.doneSections}/${summary.totalSections} 章完稿 · ${leftDaysTxt}`,
          }),
        ]),
        el("div", { className: "ch-prop-ribbon-right" }, [
          this.activeView === "studio"
            ? el("button", {
                className: `ch-mini-text-btn ${this.leftCollapsed ? "is-accent" : ""}`,
                type: "button",
                title: this.leftCollapsed ? "展开左侧大纲" : "收起左侧大纲，加宽阅读区",
                text: this.leftCollapsed ? "展开大纲" : "收起大纲",
                onClick: () => { this.leftCollapsed = !this.leftCollapsed; this.paint(container); },
              })
            : null,
          this.activeView === "studio"
            ? el("button", {
                className: `ch-mini-text-btn ${this.rightCollapsed ? "is-accent" : ""}`,
                type: "button",
                title: this.rightCollapsed ? "展开右侧 AI 与批注栏" : "收起右侧伴随栏，沉浸阅读",
                text: this.rightCollapsed ? "展开 AI/批注" : "收起右侧",
                onClick: () => { this.rightCollapsed = !this.rightCollapsed; this.paint(container); },
              })
            : null,
          tplNb
            ? el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                title: `打开思源笔记本「${tplNb.name}」`,
                text: `本子：${tplNb.name}`,
                onClick: () => this.ctx.actions.openNotebookWorkspace(tplNb, { hpath: "" }),
              })
            : null,
          el("button", {
            className: "ch-mini-text-btn",
            type: "button",
            text: "科研经费",
            onClick: () => store.setWorkspaceTab("grants"),
          }),
          this.activeView === "prompts"
            ? el("button", {
                className: "ch-gantt-btn is-primary",
                type: "button",
                text: "+ 新增类别",
                onClick: () => this.openCategoryEditorModal(null),
              })
            : el("button", {
                className: "ch-gantt-btn is-primary",
                type: "button",
                text: "+ 新建课题",
                onClick: () => this.openProposalEditorModal(null),
              }),
        ]),
      ])
    );

    if (this.activeView === "studio") {
      this.renderThreePaneStudio(page, container, proposals, categories);
    } else {
      this.renderDirectPromptStudio(page, container, categories);
    }

    container.appendChild(page);
  }

  /* ==========================================================================
     VIEW 1: 3-PANE DOCUMENT-FIRST WRITING / ANNOTATING / AI STUDIO
     ========================================================================== */
  renderThreePaneStudio(page, container, proposals, categories) {
    const { store, bridge, ai } = this.ctx;
    const catById = new Map(categories.map((c) => [c.id, c]));
    const activeProp = proposals.find((p) => p.id === this.selectedProposalId) || proposals[0] || null;

    if (!activeProp) {
      page.appendChild(
        el("section", { className: "ch-card ch-module-card" }, [
          el("div", { className: "ch-card-empty" }, [
            el("div", { text: "还没有在写的课题项目，点右上角「+ 新建课题」即可按基金类别自动建好章节与提示词" }),
            el("button", {
              className: "ch-gantt-btn is-primary",
              type: "button",
              style: { marginTop: "12px" },
              text: "+ 新建第一个课题项目",
              onClick: () => this.openProposalEditorModal(null),
            }),
          ]),
        ])
      );
      return;
    }

    const activeCat = catById.get(activeProp.categoryId) || categories[0];
    const sections = activeProp.sections || [];
    if (!this.activeSectionId || !sections.some((s) => s.id === this.activeSectionId)) {
      this.activeSectionId = sections[0]?.id || "";
    }
    const activeSec = sections.find((s) => s.id === this.activeSectionId) || null;
    const catPrompts = activeCat?.prompts || [];
    const boundPrompt = activeSec ? (catPrompts.find((p) => p.id === activeSec.promptId) || catPrompts[0] || null) : null;
    const annotations = activeSec?.annotations || [];
    const openAnnCount = annotations.filter((a) => !a.resolved).length;

    const layoutClasses = [
      "ch-prop-3pane",
      this.leftCollapsed ? "is-left-hidden" : "",
      this.rightCollapsed ? "is-right-hidden" : "",
    ].filter(Boolean).join(" ");
    const grid = el("div", { className: layoutClasses });

    /* ---------- PANE 1: LEFT COMPACT OUTLINE & FUND-BOOK RAIL ---------- */
    if (!this.leftCollapsed) {
      const left = el("aside", { className: "ch-card ch-prop-outline-rail" });

      // Compact Proposal Switcher + Stage
      left.appendChild(
        el("div", { className: "ch-prop-outline-top" }, [
          el("div", { className: "ch-prop-outline-sel-row" }, [
            el("select", {
              className: "ch-input ch-prop-switcher",
              title: "切换当前正在写的课题项目",
              onChange: (e) => {
                this.selectedProposalId = e.target.value;
                const nextP = proposals.find((p) => p.id === e.target.value);
                this.activeSectionId = nextP?.sections?.[0]?.id || "";
                this.compiledPromptKey = "";
                this.aiOutput = null;
                this.selectedQuote = "";
                this.paint(container);
              },
            }, proposals.map((p) => {
              const c = catById.get(p.categoryId);
              return el("option", { value: p.id, text: `[${c?.shortName || "课题"}] ${p.title}`, selected: p.id === activeProp.id });
            })),
          ]),
          el("div", { className: "ch-prop-outline-badges" }, [
            el("span", { className: "ch-prop-cat-pill", style: { "--pcat-color": activeCat?.color || "#c96442" }, text: activeCat?.shortName || "课题" }),
            el("select", {
              className: "ch-prop-stage-select",
              title: "更新课题阶段",
              onChange: (e) => store.updateProposal(activeProp.id, { stage: e.target.value }),
            }, PROPOSAL_STAGES.map((st) => el("option", { value: st.key, text: st.label, selected: st.key === activeProp.stage }))),
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              title: "编辑课题题目与核心要素",
              text: "要素",
              onClick: () => this.openProposalEditorModal(activeProp),
            }),
          ]),
        ])
      );

      // Chapter Outline List
      left.appendChild(
        el("div", { className: "ch-prop-outline-sec-head" }, [
          el("span", { text: `章节大纲 (${sections.filter((s) => s.status === "done").length}/${sections.length})` }),
          el("button", {
            className: "ch-mini-text-btn is-accent",
            type: "button",
            text: "+ 章节",
            onClick: () => {
              const added = store.addProposalSection(activeProp.id, { title: `新增章节 ${sections.length + 1}`, wordLimit: 1200 });
              this.activeSectionId = added.id;
              this.compiledPromptKey = "";
              this.aiOutput = null;
              this.paint(container);
            },
          }),
        ])
      );

      const secList = el("div", { className: "ch-prop-outline-list" });
      sections.forEach((sec) => {
        const chars = countProposalChars(sec.draft);
        const over = sec.wordLimit > 0 && chars > sec.wordLimit;
        const anns = (sec.annotations || []).filter((a) => !a.resolved).length;
        secList.appendChild(
          el("button", {
            className: `ch-prop-outline-item ${activeSec?.id === sec.id ? "is-active" : ""}`,
            type: "button",
            onClick: () => {
              this.activeSectionId = sec.id;
              this.compiledPromptKey = "";
              this.selectedQuote = "";
              this.aiOutput = null;
              this.paint(container);
            },
          }, [
            el("span", { className: `ch-prop-sec-dot is-${sec.status}` }),
            el("span", { className: "ch-prop-outline-name", text: sec.title }),
            anns ? el("span", { className: "ch-prop-outline-ann", title: `${anns} 条未解决批注`, text: `${anns}` }) : null,
            chars ? el("span", { className: `ch-prop-outline-cnt ${over ? "is-over" : ""}`, text: `${chars}` }) : null,
          ])
        );
      });
      left.appendChild(secList);

      // Bottom Fund-Book & Grants Links
      left.appendChild(
        el("div", { className: "ch-prop-outline-foot" }, [
          activeProp.rootDocId
            ? el("button", {
                className: "ch-prop-foot-btn",
                type: "button",
                onClick: () => bridge.openDoc(activeProp.rootDocId),
              }, [el("span", { className: "ch-btn-icon-xs", html: ICONS.fileText }), el("span", { text: "打开思源基金总纲" })])
            : el("button", {
                className: "ch-prop-foot-btn is-accent",
                type: "button",
                disabled: this.buildingBook,
                onClick: () => this.generateSiYuanFundBook(activeProp, activeCat),
              }, [el("span", { className: "ch-btn-icon-xs", html: ICONS.newDoc }), el("span", { text: this.buildingBook ? "生成本子中..." : "一键生成思源本子" })]),
          activeProp.linkedGrantId
            ? el("button", {
                className: "ch-prop-foot-btn",
                type: "button",
                onClick: () => store.setWorkspaceTab("grants"),
              }, [el("span", { className: "ch-btn-icon-xs", html: ICONS.flask }), el("span", { text: "已立项 · 进科研经费 →" })])
            : el("button", {
                className: "ch-prop-foot-btn",
                type: "button",
                onClick: () => this.openPromoteGrantModal(activeProp, activeCat),
              }, [el("span", { className: "ch-btn-icon-xs", html: ICONS.flag }), el("span", { text: "立项转入科研经费" })]),
          el("div", { className: "ch-prop-foot-mini-row" }, [
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "管本类提示词",
              onClick: () => {
                this.selectedCategoryId = activeCat?.id || "";
                this.selectedPromptId = boundPrompt?.id || activeCat?.prompts?.[0]?.id || "";
                this.activeView = "prompts";
                this.paint(container);
              },
            }),
            el("button", {
              className: "ch-mini-text-btn is-danger-hover",
              type: "button",
              text: "删课题",
              onClick: () => {
                store.deleteProposal(activeProp.id);
                bridge.notify(`已删除课题「${activeProp.title}」`);
              },
            }),
          ]),
        ])
      );

      grid.appendChild(left);
    }

    /* ---------- PANE 2: WIDE CENTER READING / EDITING / ANNOTATING PAPER ---------- */
    const center = el("section", { className: "ch-card ch-prop-paper-card" });

    if (activeSec) {
      const curChars = countProposalChars(activeSec.draft);
      const isOver = activeSec.wordLimit > 0 && curChars > activeSec.wordLimit;
      const curSt = SECTION_STATUSES.find((x) => x.key === activeSec.status) || SECTION_STATUSES[0];

      const counterEl = el("span", {
        className: `ch-prop-char-badge ${isOver ? "is-over" : ""}`,
        text: activeSec.wordLimit
          ? `${curChars} / ${activeSec.wordLimit} 字${isOver ? `（超 ${curChars - activeSec.wordLimit}）` : " ✓"}`
          : `${curChars} 字`,
      });

      // Clean Paper Toolbar
      center.appendChild(
        el("div", { className: "ch-prop-paper-bar" }, [
          el("div", { className: "ch-prop-paper-bar-left" }, [
            el("div", { className: "ch-view-switch" }, [
              el("button", {
                className: `ch-view-switch-btn ${this.docMode === "edit" ? "is-active" : ""}`,
                type: "button",
                text: "精修编辑",
                onClick: () => { this.docMode = "edit"; this.paint(container); },
              }),
              el("button", {
                className: `ch-view-switch-btn ${this.docMode === "annotate" ? "is-active" : ""}`,
                type: "button",
                text: `批注阅读${openAnnCount ? ` (${openAnnCount})` : ""}`,
                onClick: () => { this.docMode = "annotate"; this.paint(container); },
              }),
            ]),
            counterEl,
            el("button", {
              className: `ch-mini-text-btn ${activeSec.status === "done" ? "is-accent" : ""}`,
              type: "button",
              title: "点击流转：未开始 → 撰写中 → 已完稿",
              text: curSt.label,
              onClick: () => store.updateProposalSection(activeProp.id, activeSec.id, { status: curSt.next }),
            }),
          ]),
          el("div", { className: "ch-prop-paper-bar-right" }, [
            activeSec.prevDraft
              ? el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  title: "撤回上一次 AI 改稿或替换，恢复之前版本",
                  text: "↩ 撤回上版",
                  onClick: () => {
                    if (store.undoSectionDraft(activeProp.id, activeSec.id)) {
                      bridge.notify("已撤回并恢复上一版草稿 ✓");
                    }
                  },
                })
              : null,
            activeSec.docId
              ? el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: "打开思源页",
                  onClick: () => bridge.openDoc(activeSec.docId),
                })
              : null,
            el("button", {
              className: "ch-mini-text-btn is-accent",
              type: "button",
              text: activeSec.docId ? "追加写入思源" : "写入思源本子",
              onClick: () => this.syncSectionToSiYuan(activeProp, activeSec, boundPrompt, activeCat, activeSec.draft),
            }),
          ]),
        ])
      );

      // Manuscript Paper Title + Editable Section Title
      const paperScroll = el("div", { className: "ch-prop-paper-scroll" });
      paperScroll.appendChild(
        el("div", { className: "ch-prop-paper-meta" }, [
          el("span", { className: "ch-prop-paper-book-title", text: `《${activeProp.title}》` }),
          el("input", {
            className: "ch-prop-paper-sec-title",
            type: "text",
            value: activeSec.title,
            title: "点击可直接修改章节标题",
            onChange: (e) => {
              const v = e.target.value.trim();
              if (v) store.updateProposalSection(activeProp.id, activeSec.id, { title: v });
            },
          }),
        ])
      );

      // Selection Action Bar (appears cleanly when user highlights any sentence in Reading or Edit mode!)
      if (this.selectedQuote) {
        paperScroll.appendChild(
          el("div", { className: "ch-prop-sel-bar" }, [
            el("span", { className: "ch-prop-sel-quote", text: `已选中：「${this.selectedQuote.slice(0, 48)}${this.selectedQuote.length > 48 ? "…" : ""}」` }),
            el("div", { className: "ch-prop-sel-acts" }, [
              el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                text: "加批注",
                onClick: () => {
                  this.rightCollapsed = false;
                  this.rightTab = "annotations";
                  this.paint(container);
                  requestAnimationFrame(() => container.querySelector(".ch-prop-ann-input")?.focus());
                },
              }),
              el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                text: "✨ AI 润色此句",
                onClick: () => {
                  this.rightCollapsed = false;
                  this.rightTab = "ai";
                  this.customAiInstruction = "请重点打磨这段表述，使其更凝练、更具学术张力，同时保持全文连贯。";
                  this.paint(container);
                  this.runAiAction({
                    action: "custom",
                    label: "局部句子润色",
                    proposal: activeProp,
                    section: activeSec,
                    category: activeCat,
                    container,
                  });
                },
              }),
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                text: "×",
                onClick: () => { this.selectedQuote = ""; this.paint(container); },
              }),
            ]),
          ])
        );
      }

      if (this.docMode === "edit") {
        const draftTa = el("textarea", {
          className: "ch-prop-manuscript-ta",
          placeholder: boundPrompt?.skeleton
            ? `在此直接撰写或精修正文；右侧可一键让 AI 写初稿、润色、控字数或按批注改稿。\n\n【本类推荐骨架】\n${boundPrompt.skeleton}`
            : "在此开始撰写本节正文...",
          value: activeSec.draft || "",
          onInput: (e) => {
            const val = e.target.value;
            const cnt = countProposalChars(val);
            const over = activeSec.wordLimit > 0 && cnt > activeSec.wordLimit;
            counterEl.textContent = activeSec.wordLimit
              ? `${cnt} / ${activeSec.wordLimit} 字${over ? `（超 ${cnt - activeSec.wordLimit}）` : " ✓"}`
              : `${cnt} 字`;
            counterEl.classList.toggle("is-over", over);
          },
          onMouseup: (e) => {
            const ta = e.target;
            const sel = ta.value.slice(ta.selectionStart || 0, ta.selectionEnd || 0).trim();
            if (sel.length >= 4 && sel !== this.selectedQuote) {
              this.selectedQuote = sel.slice(0, 140);
              this.paint(container);
            }
          },
          onChange: (e) => {
            const val = e.target.value;
            store.updateProposalSection(activeProp.id, activeSec.id, {
              draft: val,
              status: val.trim() && activeSec.status === "todo" ? "writing" : activeSec.status,
            });
          },
        });
        paperScroll.appendChild(draftTa);
      } else {
        // ANNOTATE READING MODE: Editorial serif book reading canvas with colored inline highlights & mouse selection!
        const readCanvas = el("div", {
          className: "ch-prop-read-canvas",
          onMouseup: () => {
            const sel = window.getSelection?.()?.toString?.().trim() || "";
            if (sel.length >= 4 && sel !== this.selectedQuote) {
              this.selectedQuote = sel.slice(0, 140);
              this.paint(container);
            }
          },
        });

        const rawText = String(activeSec.draft || "").trim();
        if (!rawText) {
          readCanvas.appendChild(
            el("div", { className: "ch-card-empty" }, [
              el("div", { text: "本节暂无正文，可切回「精修编辑」手写，或在右侧点击「⚡ 依提示词写初稿」" }),
            ])
          );
        } else {
          readCanvas.appendChild(
            el("div", { className: "ch-prop-read-tip", text: "提示：用鼠标划选任意句子即可一键「加批注」或「AI 润色此句」；点击高亮句可定位对应批注。" })
          );
          rawText.split(/\n+/).forEach((para) => {
            const trimmed = para.trim();
            if (!trimmed) return;
            const pEl = el("p", { className: "ch-prop-read-p" });
            buildAnnotatedParagraphNodes(trimmed, annotations, (ann) => {
              this.activeAnnId = ann.id;
              this.rightCollapsed = false;
              this.rightTab = "annotations";
              this.paint(container);
            }).forEach((node) => pEl.appendChild(node));
            readCanvas.appendChild(pEl);
          });
        }
        paperScroll.appendChild(readCanvas);
      }

      center.appendChild(paperScroll);

      // Slim Paper Footer
      center.appendChild(
        el("div", { className: "ch-prop-paper-foot" }, [
          boundPrompt?.checklist
            ? el("span", { className: "ch-prop-foot-check", text: `自查：${boundPrompt.checklist}` })
            : el("span", { className: "ch-prop-foot-check", text: "划选任意句子可直接批注或定向润色" }),
          el("div", { className: "ch-prop-pane-mini-acts" }, [
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "复制正文",
              onClick: () => copyTextSafe(activeSec.draft || "", bridge, "已复制本节正文 ✓"),
            }),
            sections.length > 1
              ? el("button", {
                  className: "ch-mini-text-btn is-danger-hover",
                  type: "button",
                  text: "删本节",
                  onClick: () => {
                    store.deleteProposalSection(activeProp.id, activeSec.id);
                    this.activeSectionId = "";
                  },
                })
              : null,
          ]),
        ])
      );
    }
    grid.appendChild(center);

    /* ---------- PANE 3: RIGHT AI COPILOT & ANNOTATIONS COMPANION ---------- */
    if (!this.rightCollapsed && activeSec) {
      const right = el("aside", { className: "ch-card ch-prop-copilot-rail" });

      right.appendChild(
        el("div", { className: "ch-prop-copilot-tabs" }, [
          el("button", {
            className: `ch-prop-ctab ${this.rightTab === "ai" ? "is-active" : ""}`,
            type: "button",
            onClick: () => { this.rightTab = "ai"; this.paint(container); },
          }, [el("span", { className: "ch-btn-icon-xs", html: ICONS.sparkles }), el("span", { text: "AI 写作改稿" })]),
          el("button", {
            className: `ch-prop-ctab ${this.rightTab === "annotations" ? "is-active" : ""}`,
            type: "button",
            onClick: () => { this.rightTab = "annotations"; this.paint(container); },
          }, [el("span", { text: `批注与红线${openAnnCount ? ` (${openAnnCount})` : ""}` })]),
        ])
      );

      const rightBody = el("div", { className: "ch-prop-copilot-body" });

      if (this.rightTab === "ai") {
        // Ensure compiled prompt stays synchronized with active proposal & section
        const refSnippet = this.selectedRefDocId ? (this.refDocCache.get(this.selectedRefDocId) || "") : "";
        const pKey = `${activeProp.id}|${activeSec.id}|${boundPrompt?.id || ""}|${this.selectedRefDocId}|${activeProp.updatedAt}`;
        if (this.compiledPromptKey !== pKey) {
          this.compiledPromptKey = pKey;
          this.compiledPromptOverride = boundPrompt
            ? compileProposalPrompt({ promptItem: boundPrompt, proposal: activeProp, category: activeCat, refSnippet })
            : `请围绕课题《${activeProp.title}》撰写「${activeSec.title}」部分。`;
        }

        // 1. One-Click Academic AI Action Chips
        rightBody.appendChild(
          el("div", { className: "ch-prop-ai-actions" }, [
            el("div", { className: "ch-prop-sub-lbl", text: "一键 AI 写作与精修" }),
            el("div", { className: "ch-prop-ai-chip-grid" }, [
              el("button", {
                className: "ch-prop-ai-chip is-primary-soft",
                type: "button",
                disabled: this.aiRunning,
                text: "⚡ 依提示词写初稿",
                onClick: () => this.runAiDraftFromPrompt({ proposal: activeProp, section: activeSec, container }),
              }),
              el("button", {
                className: "ch-prop-ai-chip",
                type: "button",
                disabled: this.aiRunning,
                text: "✂️ 精简控字数",
                onClick: () => this.runAiAction({ action: "compress", label: "精简控字数", proposal: activeProp, section: activeSec, category: activeCat, container }),
              }),
              el("button", {
                className: "ch-prop-ai-chip",
                type: "button",
                disabled: this.aiRunning,
                text: "🎯 学术润色去AI味",
                onClick: () => this.runAiAction({ action: "polish", label: "学术润色", proposal: activeProp, section: activeSec, category: activeCat, container }),
              }),
              el("button", {
                className: "ch-prop-ai-chip",
                type: "button",
                disabled: this.aiRunning,
                text: `💬 按批注改稿${openAnnCount ? ` (${openAnnCount})` : ""}`,
                onClick: () => this.runAiAction({ action: "revise_by_notes", label: "按批注定向改稿", proposal: activeProp, section: activeSec, category: activeCat, container }),
              }),
              el("button", {
                className: "ch-prop-ai-chip is-full",
                type: "button",
                disabled: this.aiRunning,
                text: "🔍 模拟通信评审专家挑刺（可一键转批注）",
                onClick: () => this.runAiAction({ action: "critique", label: "评审专家挑刺", proposal: activeProp, section: activeSec, category: activeCat, container }),
              }),
            ]),
          ])
        );

        // 2. Compact Prompt Template & SiYuan Reference Drawer
        const promptBox = el("div", { className: "ch-prop-drawer-box" }, [
          el("div", { className: "ch-prop-drawer-head" }, [
            el("span", { className: "ch-prop-sub-lbl", text: "提示词与参考" }),
            el("div", { className: "ch-prop-pane-mini-acts" }, [
              el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                title: "复制已填入课题要素的完整提示词（可直接去 Claude / ChatGPT 粘贴）",
                text: "复制提示词",
                onClick: () => copyTextSafe(this.compiledPromptOverride, bridge, "已复制完整提示词 ✓"),
              }),
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                text: this.promptDrawerOpen ? "收起" : "展开微调",
                onClick: () => { this.promptDrawerOpen = !this.promptDrawerOpen; this.paint(container); },
              }),
            ]),
          ]),
          el("select", {
            className: "ch-input ch-prop-mini-sel",
            onChange: (e) => {
              const pObj = catPrompts.find((x) => x.id === e.target.value);
              store.updateProposalSection(activeProp.id, activeSec.id, {
                promptId: e.target.value,
                wordLimit: pObj?.wordLimit ?? activeSec.wordLimit,
              });
              this.compiledPromptKey = "";
            },
          }, [
            ...catPrompts.map((p) => el("option", { value: p.id, text: `模板：${p.sectionName}`, selected: p.id === boundPrompt?.id })),
            !catPrompts.length ? el("option", { value: "", text: "该类别暂无提示词" }) : null,
          ]),
          el("select", {
            className: "ch-input ch-prop-mini-sel",
            onChange: async (e) => {
              const docId = e.target.value;
              this.selectedRefDocId = docId;
              if (docId && !this.refDocCache.has(docId)) {
                const md = await bridge.exportDocMarkdown(docId);
                this.refDocCache.set(docId, md || "");
              }
              this.compiledPromptKey = "";
              this.paint(container);
            },
          }, [
            el("option", { value: "", text: "思源参考文档：未引入", selected: !this.selectedRefDocId }),
            ...(this.refDocs || []).map((d) => el("option", { value: d.id, text: `思源参考：${d.content}`, selected: d.id === this.selectedRefDocId })),
          ]),
          this.promptDrawerOpen
            ? el("textarea", {
                className: "ch-textarea ch-prop-mini-prompt-ta",
                rows: "7",
                value: this.compiledPromptOverride,
                onInput: (e) => { this.compiledPromptOverride = e.target.value; },
              })
            : null,
        ]);
        rightBody.appendChild(promptBox);

        // 3. Free-Form Custom AI Instruction Box
        rightBody.appendChild(
          el("div", { className: "ch-prop-custom-ai-box" }, [
            el("div", { className: "ch-prop-sub-lbl", text: "自由指令修改" }),
            this.selectedQuote
              ? el("div", { className: "ch-prop-quote-chip", text: `针对选中句：「${this.selectedQuote.slice(0, 34)}…」` })
              : null,
            el("textarea", {
              className: "ch-textarea ch-prop-custom-ai-ta",
              rows: "2",
              placeholder: "输入你的具体改稿要求，例如：把第三句改成递进设问，强化核心机制与政策落地...",
              value: this.customAiInstruction,
              onInput: (e) => { this.customAiInstruction = e.target.value; },
              onKeydown: (e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  this.runAiAction({ action: "custom", label: "定向修改", proposal: activeProp, section: activeSec, category: activeCat, container });
                }
              },
            }),
            el("div", { className: "ch-prop-pane-foot" }, [
              el("button", {
                className: "ch-gantt-btn is-primary",
                type: "button",
                disabled: this.aiRunning,
                text: this.aiRunning ? "AI 思考撰写中..." : "✨ 发送给 AI",
                onClick: () => this.runAiAction({ action: "custom", label: "定向修改", proposal: activeProp, section: activeSec, category: activeCat, container }),
              }),
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                title: "把当前修改指令和正文打包复制，粘贴到外部 Claude 桌面端",
                text: "复制指令包",
                onClick: () => {
                  const full = buildProposalAiActionPrompt({
                    action: "custom",
                    proposal: activeProp,
                    section: activeSec,
                    category: activeCat,
                    annotations,
                    customInstruction: this.customAiInstruction,
                    selectedQuote: this.selectedQuote,
                  });
                  copyTextSafe(full, bridge, "已复制定向改稿指令包 ✓");
                },
              }),
            ]),
          ])
        );

        // 4. Safe AI Output Preview & Accept Card (Never blindly overwrites!)
        if (this.aiOutput) {
          const out = this.aiOutput;
          rightBody.appendChild(
            el("div", { className: "ch-prop-ai-result" }, [
              el("div", { className: "ch-prop-ai-result-head" }, [
                el("strong", { text: `AI · ${out.actionLabel}` }),
                el("span", { className: "ch-soft-tag", text: `${out.prevChars} → ${out.nextChars} 字` }),
              ]),
              el("div", { className: "ch-prop-ai-result-body", text: out.text }),
              el("div", { className: "ch-prop-ai-result-acts" }, [
                !out.isCritique
                  ? el("button", {
                      className: "ch-mini-text-btn is-accent",
                      type: "button",
                      text: "✓ 替换正文（可撤回）",
                      onClick: () => {
                        store.applySectionDraftWithBackup(activeProp.id, activeSec.id, out.text);
                        this.aiOutput = null;
                        bridge.notify("已替换正文（点上方「↩ 撤回上版」可随时恢复）✓");
                      },
                    })
                  : null,
                !out.isCritique
                  ? el("button", {
                      className: "ch-mini-text-btn",
                      type: "button",
                      text: "+ 追加末尾",
                      onClick: () => {
                        const merged = `${(activeSec.draft || "").trim()}\n\n${out.text}`.trim();
                        store.applySectionDraftWithBackup(activeProp.id, activeSec.id, merged);
                        this.aiOutput = null;
                        bridge.notify("已追加到正文末尾 ✓");
                      },
                    })
                  : null,
                el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: "存为批注",
                  onClick: () => {
                    store.addSectionAnnotation(activeProp.id, activeSec.id, {
                      quote: this.selectedQuote,
                      comment: out.text.slice(0, 420),
                      tone: out.isCritique ? "issue" : "polish",
                    });
                    this.aiOutput = null;
                    this.rightTab = "annotations";
                    bridge.notify("已保存到本节批注栏 ✓");
                  },
                }),
                el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: "丢弃",
                  onClick: () => { this.aiOutput = null; this.paint(container); },
                }),
              ]),
            ])
          );
        }
      } else {
        /* TAB 2: ANNOTATIONS & REDLINES */
        const submitAnn = () => {
          if (!this.newAnnComment.trim()) {
            bridge.notify("请先输入批注意见", true);
            return;
          }
          store.addSectionAnnotation(activeProp.id, activeSec.id, {
            quote: this.selectedQuote,
            comment: this.newAnnComment,
            tone: this.newAnnTone,
          });
          this.newAnnComment = "";
          this.selectedQuote = "";
          bridge.notify("已添加批注 ✓");
        };

        rightBody.appendChild(
          el("div", { className: "ch-prop-ann-composer" }, [
            el("div", { className: "ch-prop-sub-lbl", text: "新增阅读批注" }),
            this.selectedQuote
              ? el("div", { className: "ch-prop-quote-chip" }, [
                  el("span", { text: `摘录：「${this.selectedQuote.slice(0, 40)}${this.selectedQuote.length > 40 ? "…" : ""}」` }),
                  el("button", { type: "button", className: "ch-prop-quote-clear", text: "×", onClick: () => { this.selectedQuote = ""; this.paint(container); } }),
                ])
              : null,
            el("div", { className: "ch-prop-tone-row" }, ANNOTATION_TONES.map((t) =>
              el("button", {
                className: `ch-prop-tone-pill ${this.newAnnTone === t.key ? "is-active" : ""}`,
                type: "button",
                style: { "--ann-color": t.color },
                text: t.label,
                onClick: () => { this.newAnnTone = t.key; this.paint(container); },
              })
            )),
            el("textarea", {
              className: "ch-textarea ch-prop-ann-input",
              rows: "2",
              placeholder: "写下修改思路、待补文献或评审质疑（⌘+Enter 保存）...",
              value: this.newAnnComment,
              onInput: (e) => { this.newAnnComment = e.target.value; },
              onKeydown: (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submitAnn(); },
            }),
            el("div", { className: "ch-prop-pane-foot" }, [
              el("button", { className: "ch-gantt-btn is-primary", type: "button", text: "+ 添加批注", onClick: submitAnn }),
              openAnnCount > 0
                ? el("button", {
                    className: "ch-mini-text-btn is-accent",
                    type: "button",
                    text: `✨ AI 按 ${openAnnCount} 条批注改稿`,
                    onClick: () => {
                      this.rightTab = "ai";
                      this.paint(container);
                      this.runAiAction({ action: "revise_by_notes", label: "按批注定向改稿", proposal: activeProp, section: activeSec, category: activeCat, container });
                    },
                  })
                : null,
            ]),
          ])
        );

        // Annotation Cards List
        const sortedAnns = [...annotations].sort((a, b) => Number(a.resolved) - Number(b.resolved) || (b.createdAt || 0) - (a.createdAt || 0));
        if (!sortedAnns.length) {
          rightBody.appendChild(el("div", { className: "ch-prop-ann-empty", text: "本节暂无批注。切换到中间「批注阅读」模式划选句子，或直接在上方记下修改思路。" }));
        } else {
          const annList = el("div", { className: "ch-prop-ann-list" });
          sortedAnns.forEach((ann) => {
            const tInfo = ANNOTATION_TONES.find((t) => t.key === ann.tone) || ANNOTATION_TONES[0];
            annList.appendChild(
              el("article", {
                className: `ch-prop-ann-card ${ann.resolved ? "is-resolved" : ""} ${this.activeAnnId === ann.id ? "is-focused" : ""}`,
                style: { "--ann-color": tInfo.color },
              }, [
                el("div", { className: "ch-prop-ann-head" }, [
                  el("span", { className: "ch-prop-ann-tag", text: tInfo.label }),
                  el("div", { className: "ch-prop-pane-mini-acts" }, [
                    !ann.resolved
                      ? el("button", {
                          className: "ch-mini-text-btn is-accent",
                          type: "button",
                          title: "只按这条批注让 AI 定向修订正文",
                          text: "AI 改此条",
                          onClick: () => {
                            this.rightTab = "ai";
                            this.selectedQuote = ann.quote || "";
                            this.customAiInstruction = ann.comment;
                            this.paint(container);
                            this.runAiAction({
                              action: "custom",
                              label: `落实批注：${tInfo.label}`,
                              proposal: activeProp,
                              section: activeSec,
                              category: activeCat,
                              container,
                            });
                          },
                        })
                      : null,
                    el("button", {
                      className: "ch-mini-text-btn",
                      type: "button",
                      text: ann.resolved ? "重开" : "已解决",
                      onClick: () => store.updateSectionAnnotation(activeProp.id, activeSec.id, ann.id, { resolved: !ann.resolved }),
                    }),
                    el("button", {
                      className: "ch-mini-text-btn is-danger-hover",
                      type: "button",
                      text: "×",
                      onClick: () => store.deleteSectionAnnotation(activeProp.id, activeSec.id, ann.id),
                    }),
                  ]),
                ]),
                ann.quote ? el("blockquote", { className: "ch-prop-ann-quote", text: `“${ann.quote}”` }) : null,
                el("div", { className: "ch-prop-ann-text", text: ann.comment }),
              ])
            );
          });
          rightBody.appendChild(annList);
        }

        // Category Compliance Redlines Box at bottom of Annotations Tab
        if (activeCat?.redlines?.length) {
          rightBody.appendChild(
            el("div", { className: "ch-prop-redline-list" }, [
              el("div", { className: "ch-prop-redline-title", text: `${activeCat.shortName} · 评审红线自查` }),
              el("ul", {}, activeCat.redlines.map((r) => el("li", { text: r }))),
            ])
          );
        }
      }

      right.appendChild(rightBody);
      grid.appendChild(right);
    }

    page.appendChild(grid);
  }

  /* ==========================================================================
     VIEW 2: FULL-WIDTH MASTER-DETAIL PROMPT & SKELETON READER / DIRECT EDITOR
     (Zero 145px truncated mini-boxes — comfortable reading & instant in-place editing!)
     ========================================================================== */
  renderDirectPromptStudio(page, container, categories) {
    const { store, bridge } = this.ctx;
    const activeCat = categories.find((c) => c.id === this.selectedCategoryId) || categories[0] || null;
    const prompts = activeCat?.prompts || [];
    const activePrompt = prompts.find((p) => p.id === this.selectedPromptId) || prompts[0] || null;
    if (activePrompt && activePrompt.id !== this.selectedPromptId) {
      this.selectedPromptId = activePrompt.id;
    }

    const split = el("div", { className: "ch-prop-lib-split" });

    /* Left Rail: Category + Nested Prompt Directory */
    const rail = el("aside", { className: "ch-card ch-prop-outline-rail" });
    rail.appendChild(
      el("div", { className: "ch-prop-outline-sec-head" }, [
        el("span", { text: "课题类型与提示词目录" }),
        el("button", {
          className: "ch-mini-text-btn is-accent",
          type: "button",
          text: "+ 类别",
          onClick: () => this.openCategoryEditorModal(null),
        }),
      ])
    );

    const treeWrap = el("div", { className: "ch-prop-lib-tree" });
    categories.forEach((c) => {
      const isCurCat = activeCat?.id === c.id;
      treeWrap.appendChild(
        el("button", {
          className: `ch-prop-lib-cat-row ${isCurCat ? "is-active" : ""}`,
          type: "button",
          onClick: () => {
            this.selectedCategoryId = c.id;
            this.selectedPromptId = c.prompts?.[0]?.id || "";
            this.paint(container);
          },
        }, [
          el("span", { className: "ch-acc-cat-dot", style: { background: c.color } }),
          el("span", { className: "ch-prop-lib-cat-name", text: c.name }),
          el("span", { className: "ch-prop-outline-cnt", text: `${(c.prompts || []).length}` }),
        ])
      );

      if (isCurCat) {
        const sub = el("div", { className: "ch-prop-lib-sub" });
        (c.prompts || []).forEach((p) => {
          sub.appendChild(
            el("button", {
              className: `ch-prop-lib-p-row ${activePrompt?.id === p.id ? "is-active" : ""}`,
              type: "button",
              onClick: () => { this.selectedPromptId = p.id; this.paint(container); },
            }, [
              el("span", { className: "ch-prop-outline-name", text: p.sectionName }),
              p.wordLimit ? el("span", { className: "ch-prop-outline-cnt", text: `${p.wordLimit}字` }) : null,
            ])
          );
        });
        sub.appendChild(
          el("button", {
            className: "ch-prop-lib-add-p",
            type: "button",
            text: "+ 新增本类提示词",
            onClick: () => {
              const created = store.addCategoryPrompt(c.id, {
                sectionName: `新写作章节 ${(c.prompts || []).length + 1}`,
                wordLimit: 1200,
                roleTag: "章节写作",
                prompt: "请为{{课题类别}}《{{题目}}》撰写本节：\n- 研究对象：{{研究对象}}\n- 核心困境：{{核心困境}}\n- 理论与方法：{{理论基础}}｜{{研究方法}}\n- {{字数限制}}",
              });
              this.selectedPromptId = created.id;
              bridge.notify("已新增提示词，可直接在右侧编辑 ✓");
            },
          })
        );
        treeWrap.appendChild(sub);
      }
    });
    rail.appendChild(treeWrap);

    // Import / Export Footer
    rail.appendChild(
      el("div", { className: "ch-prop-outline-foot" }, [
        el("div", { className: "ch-prop-foot-mini-row" }, [
          el("button", {
            className: "ch-mini-text-btn",
            type: "button",
            text: "导出 JSON",
            onClick: () => {
              const payload = { version: 1, exportedAt: todayISO(), proposalCategories: store.state.proposalCategories };
              const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `课题提示词库-${todayISO()}.json`;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              bridge.notify("已导出课题提示词库 JSON ✓");
            },
          }),
          el("button", {
            className: "ch-mini-text-btn",
            type: "button",
            text: "导入 JSON",
            onClick: () => {
              const inp = el("input", {
                type: "file",
                accept: ".json,application/json",
                onChange: async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const parsed = JSON.parse(await file.text());
                    const cats = Array.isArray(parsed) ? parsed : parsed?.proposalCategories;
                    if (!Array.isArray(cats) || !cats.length) throw new Error("bad");
                    store.mutate((s) => { s.proposalCategories = cats; }, "proposals");
                    bridge.notify(`已导入 ${cats.length} 类提示词库 ✓`);
                  } catch {
                    bridge.notify("导入失败：请选择本工作台导出的 JSON", true);
                  }
                },
              });
              inp.click();
            },
          }),
        ]),
      ])
    );
    split.appendChild(rail);

    /* Right Main: Full-Width Direct Reading & In-Place Prompt Editor */
    const editorCard = el("section", { className: "ch-card ch-prop-lib-editor" });

    if (activeCat) {
      const tplNb = this.resolveTemplateNotebook();
      editorCard.appendChild(
        el("div", { className: "ch-prop-lib-cat-strip" }, [
          el("div", { className: "ch-prop-badges-row" }, [
            el("span", { className: "ch-prop-cat-pill", style: { "--pcat-color": activeCat.color }, text: `${activeCat.fundLevel} · ${activeCat.name}` }),
            ...(this.refDocs || []).slice(0, 4).map((d) =>
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                title: `打开思源「${tplNb?.name || "课题模板"}」文档：${d.content}`,
                text: `📄 ${d.content}`,
                onClick: () => bridge.openDoc(d.id),
              })
            ),
          ]),
          el("div", { className: "ch-prop-pane-mini-acts" }, [
            el("button", {
              className: `ch-mini-text-btn ${this.redlinesOpen ? "is-accent" : ""}`,
              type: "button",
              text: `红线 (${(activeCat.redlines || []).length})`,
              onClick: () => { this.redlinesOpen = !this.redlinesOpen; this.paint(container); },
            }),
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "改类别/红线",
              onClick: () => this.openCategoryEditorModal(activeCat),
            }),
            el("button", {
              className: "ch-mini-text-btn is-accent",
              type: "button",
              text: "用此类写新课题",
              onClick: () => {
                this.activeView = "studio";
                this.openProposalEditorModal(null, activeCat.id);
              },
            }),
          ]),
        ])
      );

      if (this.redlinesOpen && activeCat.redlines?.length) {
        editorCard.appendChild(
          el("div", { className: "ch-prop-redline-list", style: { margin: "0 18px 4px" } }, [
            el("div", { className: "ch-prop-redline-title", text: `${activeCat.name} · 通用红线与写作约束` }),
            el("ul", {}, activeCat.redlines.map((r) => el("li", { text: r }))),
          ])
        );
      }

      if (activePrompt) {
        const bodyScroll = el("div", { className: "ch-prop-lib-scroll" });

        // Top inline metadata inputs (no modal needed!)
        bodyScroll.appendChild(
          el("div", { className: "ch-prop-lib-p-head" }, [
            el("input", {
              className: "ch-prop-paper-sec-title",
              type: "text",
              value: activePrompt.sectionName,
              title: "直接修改此提示词对应的章节名称",
              onChange: (e) => {
                const v = e.target.value.trim();
                if (v) store.updateCategoryPrompt(activeCat.id, activePrompt.id, { sectionName: v });
              },
            }),
            el("div", { className: "ch-prop-lib-p-controls" }, [
              el("input", {
                className: "ch-input ch-prop-tag-inp",
                type: "text",
                placeholder: "标签",
                value: activePrompt.roleTag || "",
                onChange: (e) => store.updateCategoryPrompt(activeCat.id, activePrompt.id, { roleTag: e.target.value }),
              }),
              el("div", { className: "ch-prop-limit-box" }, [
                el("span", { text: "字数" }),
                el("input", {
                  className: "ch-prop-limit-inp",
                  type: "number",
                  min: "0",
                  value: String(activePrompt.wordLimit || 0),
                  onChange: (e) => store.updateCategoryPrompt(activeCat.id, activePrompt.id, { wordLimit: Number(e.target.value) || 0 }),
                }),
              ]),
              el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                text: "复制提示词",
                onClick: () => copyTextSafe(activePrompt.prompt, bridge, `已复制「${activePrompt.sectionName}」提示词 ✓`),
              }),
              el("button", {
                className: "ch-mini-text-btn is-danger-hover",
                type: "button",
                text: "删除",
                onClick: () => {
                  store.deleteCategoryPrompt(activeCat.id, activePrompt.id);
                  this.selectedPromptId = "";
                  bridge.notify(`已删除提示词「${activePrompt.sectionName}」`);
                },
              }),
            ]),
          ])
        );

        // Full-height editable Prompt Body with 1-click variable pills
        const promptTa = el("textarea", {
          className: "ch-textarea ch-prop-lib-prompt-ta",
          rows: "11",
          value: activePrompt.prompt || "",
          placeholder: "编写本章节专属提示词，点击上方变量即可自动注入当前课题信息...",
          onChange: (e) => {
            store.updateCategoryPrompt(activeCat.id, activePrompt.id, { prompt: e.target.value });
            this.compiledPromptKey = "";
          },
        });

        bodyScroll.appendChild(
          el("div", { className: "ch-prop-lib-block" }, [
            el("div", { className: "ch-prop-lib-block-head" }, [
              el("strong", { text: "写作提示词正文（原地编辑自动保存）" }),
              el("span", { className: "ch-hint-text", text: "点击变量插入光标处" }),
            ]),
            el("div", { className: "ch-prop-var-bar" }, PROMPT_VARIABLES.map((v) =>
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                title: `插入 ${v.label}`,
                text: v.token,
                onClick: () => {
                  const s = promptTa.selectionStart ?? promptTa.value.length;
                  const end = promptTa.selectionEnd ?? s;
                  promptTa.value = promptTa.value.slice(0, s) + v.token + promptTa.value.slice(end);
                  store.updateCategoryPrompt(activeCat.id, activePrompt.id, { prompt: promptTa.value });
                  this.compiledPromptKey = "";
                  promptTa.focus();
                  promptTa.setSelectionRange(s + v.token.length, s + v.token.length);
                },
              })
            )),
            promptTa,
          ])
        );

        // Full-width editable Skeleton & Checklist side-by-side or clean stacked blocks
        bodyScroll.appendChild(
          el("div", { className: "ch-prop-lib-block" }, [
            el("div", { className: "ch-prop-lib-block-head" }, [
              el("strong", { text: "推荐挖空骨架 / 结构模板" }),
              el("span", { className: "ch-hint-text", text: "自动注入 {{参考骨架}} 与思源新章节默认骨架" }),
            ]),
            el("textarea", {
              className: "ch-textarea ch-prop-lib-skel-ta",
              rows: "4",
              value: activePrompt.skeleton || "",
              placeholder: "放入你总结的高立项率挖空骨架，同类课题按此逻辑自由填充不同内容...",
              onChange: (e) => store.updateCategoryPrompt(activeCat.id, activePrompt.id, { skeleton: e.target.value }),
            }),
          ])
        );

        bodyScroll.appendChild(
          el("div", { className: "ch-prop-lib-block" }, [
            el("div", { className: "ch-prop-lib-block-head" }, [
              el("strong", { text: "完稿自查要点" }),
            ]),
            el("input", {
              className: "ch-input",
              type: "text",
              value: activePrompt.checklist || "",
              placeholder: "例如：含标点 ≤300 字；有明确问题递进；未泄露姓名单位",
              onChange: (e) => store.updateCategoryPrompt(activeCat.id, activePrompt.id, { checklist: e.target.value }),
            }),
          ])
        );

        editorCard.appendChild(bodyScroll);
      } else {
        editorCard.appendChild(el("div", { className: "ch-card-empty", text: "点击左侧「+ 新增本类提示词」建立此类别的第一套写作提示词" }));
      }
    }

    split.appendChild(editorCard);
    page.appendChild(split);
  }

  /* ==========================================================================
     AI EXECUTION HELPERS (Safe Preview Card + Auto-Copy Fallback if Unconfigured)
     ========================================================================== */
  async runAiDraftFromPrompt({ proposal, section, container }) {
    const { ai, bridge } = this.ctx;
    if (this.aiRunning) return;
    if (!ai.isConfigured()) {
      copyTextSafe(this.compiledPromptOverride, bridge, "尚未配置 AI Key，已自动复制完整提示词，可直接粘贴给 Claude ✓");
      return;
    }
    this.aiRunning = true;
    this.paint(container);
    try {
      const reply = await ai.callLLM(
        "你是中国高校社科/自科基金申报写作专家。严格遵守用户的字数、匿名与学术论证规范，直接输出高质量申报书正文，不加寒暄废话。",
        this.compiledPromptOverride
      );
      if (reply && reply.trim()) {
        this.aiOutput = {
          actionLabel: "依提示词生成初稿",
          text: reply.trim(),
          isCritique: false,
          prevChars: countProposalChars(section.draft),
          nextChars: countProposalChars(reply.trim()),
        };
      } else {
        bridge.notify("AI 未返回内容，请检查 AI 设置或点「复制提示词」", true);
      }
    } finally {
      this.aiRunning = false;
      this.paint(container);
    }
  }

  async runAiAction({ action, label, proposal, section, category, container }) {
    const { ai, bridge } = this.ctx;
    if (this.aiRunning) return;
    if (!String(section?.draft || "").trim()) {
      bridge.notify("当前正文为空，可先点「⚡ 依提示词写初稿」或手写几句后再润色/改稿", true);
      return;
    }
    const promptStr = buildProposalAiActionPrompt({
      action,
      proposal,
      section,
      category,
      annotations: section.annotations || [],
      customInstruction: this.customAiInstruction,
      selectedQuote: this.selectedQuote,
    });
    if (!ai.isConfigured()) {
      copyTextSafe(promptStr, bridge, `尚未配置 AI Key，已把「${label}」完整指令复制到剪贴板 ✓`);
      return;
    }
    this.aiRunning = true;
    this.paint(container);
    try {
      const reply = await ai.callLLM(
        action === "critique"
          ? "你是严谨客观的中国高校基金匿名通信评审专家，直指论证逻辑与方法硬伤，给出可执行修改建议。"
          : "你是顶尖中文学术与基金本子写作编辑。直接输出修订后的完整高质量正文，不要寒暄或解释。",
        promptStr
      );
      if (reply && reply.trim()) {
        this.aiOutput = {
          actionLabel: label,
          text: reply.trim(),
          isCritique: action === "critique",
          prevChars: countProposalChars(section.draft),
          nextChars: countProposalChars(reply.trim()),
        };
      } else {
        bridge.notify("AI 接口未返回内容，请检查网络与 AI Key 配置", true);
      }
    } finally {
      this.aiRunning = false;
      this.paint(container);
    }
  }

  /* ==========================================================================
     SiYuan Fund-Book Actions & Compact Modals
     ========================================================================== */
  async generateSiYuanFundBook(proposal, category) {
    const { store, bridge, actions } = this.ctx;
    if (this.buildingBook) return;
    this.buildingBook = true;
    if (this.hostEl) this.paint(this.hostEl);
    try {
      const targetNb = this.resolveTemplateNotebook();
      const nbId = targetNb?.id || store.state.settings.defaultNewDocNotebookId || "";
      const safeTitle = String(proposal.title || "未命名课题本子").replace(/[\\/]/g, "-").slice(0, 48);
      const catPrompts = category?.prompts || [];

      const rootMd = buildProposalRootMarkdown(proposal, category);
      const rootId = await bridge.createDoc(nbId, safeTitle, rootMd, { openAfter: false });
      if (!rootId) return;

      for (const sec of proposal.sections || []) {
        const promptObj = catPrompts.find((p) => p.id === sec.promptId) || null;
        const secMd = buildProposalSectionMarkdown(proposal, sec, promptObj, category);
        const secTitle = String(sec.title || "章节").replace(/[\\/]/g, "-").slice(0, 44);
        const secDocId = await bridge.createDoc(nbId, secTitle, secMd, {
          openAfter: false,
          parentHpath: `/${safeTitle}`,
        });
        if (secDocId) {
          store.updateProposalSection(proposal.id, sec.id, { docId: secDocId, docTitle: secTitle });
        }
      }

      store.updateProposal(proposal.id, {
        notebookId: nbId,
        notebookName: targetNb?.name || "",
        rootDocId: rootId,
        rootDocTitle: safeTitle,
      });
      await actions.refreshSiYuanData();
      bridge.notify(`已在「${targetNb?.name || "思源"}」生成整套基金本子（总纲 + ${(proposal.sections || []).length} 章）✓`);
      bridge.openDoc(rootId);
    } finally {
      this.buildingBook = false;
      if (this.hostEl) this.paint(this.hostEl);
    }
  }

  async syncSectionToSiYuan(proposal, section, promptObj, category, latestDraft) {
    const { store, bridge } = this.ctx;
    const text = String(latestDraft || section.draft || "").trim();
    if (!text) {
      bridge.notify("当前草稿为空，请先撰写或由 AI 生成内容", true);
      return;
    }
    store.updateProposalSection(proposal.id, section.id, {
      draft: text,
      status: section.status === "todo" ? "writing" : section.status,
    });

    if (section.docId && bridge.isSiYuan) {
      const res = await bridge.post("/api/block/appendBlock", {
        dataType: "markdown",
        data: `\n\n---\n\n${text}`,
        parentID: section.docId,
      });
      if (res?.code === 0) {
        bridge.notify(`已追加写入思源章节「${section.title}」✓`);
        bridge.openDoc(section.docId);
        return;
      }
    }

    const targetNb = this.resolveTemplateNotebook();
    const nbId = proposal.notebookId || targetNb?.id || store.state.settings.defaultNewDocNotebookId || "";
    const safeBook = String(proposal.rootDocTitle || proposal.title || "基金本子").replace(/[\\/]/g, "-").slice(0, 48);
    const secTitle = String(section.title || "章节正文").replace(/[\\/]/g, "-").slice(0, 44);
    const md = buildProposalSectionMarkdown(proposal, { ...section, draft: text }, promptObj, category);
    const docId = await bridge.createDoc(nbId, secTitle, md, {
      openAfter: true,
      parentHpath: proposal.rootDocId ? `/${safeBook}` : "",
    });
    if (docId) {
      store.updateProposalSection(proposal.id, section.id, { docId, docTitle: secTitle });
      bridge.notify(`已写入思源章节「${secTitle}」并打开 ✓`);
    }
  }

  openProposalEditorModal(existing = null, defaultCategoryId = "") {
    const { store, bridge } = this.ctx;
    const categories = store.state.proposalCategories || [];
    const draft = {
      title: existing?.title || "",
      categoryId: existing?.categoryId || defaultCategoryId || categories[0]?.id || "",
      year: existing?.year || String(new Date().getFullYear()),
      deadline: existing?.deadline || "",
      elements: {
        target: existing?.elements?.target || "",
        problem: existing?.elements?.problem || "",
        theory: existing?.elements?.theory || "",
        method: existing?.elements?.method || "",
        dataContext: existing?.elements?.dataContext || "",
        output: existing?.elements?.output || "",
      },
    };

    this.ctx.openModal({
      title: existing ? "课题信息与核心要素（自动注入所有提示词）" : "新建课题项目（自动载入该类章节与提示词）",
      width: 620,
      bodyBuilder: (body) => {
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "课题题目 *" }),
            el("input", {
              className: "ch-input is-lg",
              type: "text",
              placeholder: "例如：数字化转型对中小制造企业绿色创新的影响机制与政策研究",
              value: draft.title,
              onInput: (e) => { draft.title = e.target.value; },
            }),
          ])
        );
        body.appendChild(
          el("div", { className: "ch-field-grid-3" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "课题类别" }),
              el("select", { className: "ch-input", onChange: (e) => { draft.categoryId = e.target.value; } },
                categories.map((c) => el("option", { value: c.id, text: c.name, selected: c.id === draft.categoryId }))
              ),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "申报年度" }),
              el("input", { className: "ch-input", type: "text", value: draft.year, onInput: (e) => { draft.year = e.target.value; } }),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "截止日期" }),
              el("input", { className: "ch-input", type: "date", value: draft.deadline, onChange: (e) => { draft.deadline = e.target.value; } }),
            ]),
          ])
        );
        body.appendChild(el("div", { className: "ch-md-studio-sub", text: "本课题独有核心要素（自动替换提示词 {{研究对象}} / {{核心困境}} / {{理论基础}} 等变量）" }));
        const fields = [
          ["target", "研究对象"],
          ["problem", "现实困境 / 核心痛点"],
          ["theory", "理论基础"],
          ["method", "研究方法"],
          ["dataContext", "数据 / 案例情境"],
          ["output", "预期学术与政策产出"],
        ];
        body.appendChild(
          el("div", { className: "ch-field-grid-2" }, fields.map(([k, lbl]) =>
            el("div", { className: "ch-field" }, [
              el("label", { text: lbl }),
              el("input", { className: "ch-input", type: "text", value: draft.elements[k], onInput: (e) => { draft.elements[k] = e.target.value; } }),
            ])
          ))
        );
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.ctx.closeModal() }));
        foot.appendChild(
          el("button", {
            className: "ch-btn is-primary",
            type: "button",
            text: existing ? "保存修改" : "创建课题项目",
            onClick: () => {
              if (!draft.title.trim()) {
                bridge.notify("请先填写课题题目", true);
                return;
              }
              if (existing) {
                store.updateProposal(existing.id, draft);
                this.compiledPromptKey = "";
                bridge.notify("已更新课题信息与核心要素 ✓");
              } else {
                const created = store.addProposal(draft);
                this.selectedProposalId = created.id;
                this.activeSectionId = created.sections?.[0]?.id || "";
                this.compiledPromptKey = "";
                this.aiOutput = null;
                bridge.notify(`已创建课题「${created.title}」并载入 ${created.sections.length} 个标准章节 ✓`);
              }
              this.ctx.closeModal();
            },
          })
        );
      },
    });
  }

  openCategoryEditorModal(existing = null) {
    const { store, bridge } = this.ctx;
    const draft = {
      name: existing?.name || "",
      shortName: existing?.shortName || "",
      fundLevel: existing?.fundLevel || "省部级",
      color: existing?.color || CAT_COLORS[0],
      redlinesText: (existing?.redlines || []).join("\n"),
    };

    this.ctx.openModal({
      title: existing ? `编辑课题类别与红线 · ${existing.name}` : "新增课题类别",
      width: 540,
      bodyBuilder: (body) => {
        body.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "类别全称 *" }),
              el("input", { className: "ch-input", type: "text", placeholder: "例如：中国博士后科学基金", value: draft.name, onInput: (e) => { draft.name = e.target.value; } }),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "简称标签（≤6字）" }),
              el("input", { className: "ch-input", type: "text", placeholder: "例如：博后基金", value: draft.shortName, onInput: (e) => { draft.shortName = e.target.value; } }),
            ]),
          ])
        );
        body.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "项目级别" }),
              el("select", { className: "ch-input", onChange: (e) => { draft.fundLevel = e.target.value; } },
                ["国家级", "省部级", "厅局级", "校级/横向"].map((lv) => el("option", { value: lv, text: lv, selected: lv === draft.fundLevel }))
              ),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "识别色标" }),
              el("div", { className: "ch-swatch-row" }, CAT_COLORS.map((col) =>
                el("button", {
                  className: `ch-swatch-btn ${draft.color === col ? "is-active" : ""}`,
                  type: "button",
                  style: { "--sw": col },
                  onClick: (e) => {
                    draft.color = col;
                    e.currentTarget.parentElement.querySelectorAll(".ch-swatch-btn").forEach((b) => b.classList.remove("is-active"));
                    e.currentTarget.classList.add("is-active");
                  },
                })
              )),
            ]),
          ])
        );
        body.appendChild(
          el("div", { className: "ch-field" }, [
            el("label", { text: "该类课题通用评审红线与约束（每行一条）" }),
            el("textarea", {
              className: "ch-textarea",
              rows: "4",
              value: draft.redlinesText,
              onInput: (e) => { draft.redlinesText = e.target.value; },
            }),
          ])
        );
      },
      footerBuilder: (foot) => {
        if (existing && (store.state.proposalCategories || []).length > 1) {
          foot.appendChild(
            el("button", {
              className: "ch-btn",
              type: "button",
              style: { marginRight: "auto", color: "var(--ch-warn)" },
              text: "删除类别",
              onClick: () => {
                store.deleteProposalCategory(existing.id);
                this.selectedCategoryId = "";
                this.ctx.closeModal();
                bridge.notify(`已删除类别「${existing.name}」`);
              },
            })
          );
        }
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.ctx.closeModal() }));
        foot.appendChild(
          el("button", {
            className: "ch-btn is-primary",
            type: "button",
            text: existing ? "保存类别" : "创建类别",
            onClick: () => {
              if (!draft.name.trim()) { bridge.notify("请填写类别名称", true); return; }
              if (existing) {
                store.updateProposalCategory(existing.id, {
                  name: draft.name,
                  shortName: draft.shortName || draft.name.slice(0, 6),
                  fundLevel: draft.fundLevel,
                  color: draft.color,
                  redlines: draft.redlinesText,
                });
                bridge.notify(`已更新「${draft.name}」✓`);
              } else {
                const created = store.addProposalCategory({
                  name: draft.name,
                  shortName: draft.shortName || draft.name.slice(0, 6),
                  fundLevel: draft.fundLevel,
                  color: draft.color,
                  redlines: draft.redlinesText,
                });
                this.selectedCategoryId = created.id;
                this.selectedPromptId = created.prompts?.[0]?.id || "";
                bridge.notify(`已新增类别「${created.name}」✓`);
              }
              this.ctx.closeModal();
            },
          })
        );
      },
    });
  }

  openPromoteGrantModal(proposal, category) {
    const { store, bridge } = this.ctx;
    const draft = {
      code: `${category?.shortName || "基金"}-${proposal.year || new Date().getFullYear()}`,
      totalBudget: category?.fundLevel === "国家级" ? "200000" : "50000",
      startDate: todayISO(),
      endDate: `${Number(proposal.year || new Date().getFullYear()) + 2}-12-31`,
    };

    this.ctx.openModal({
      title: `恭喜立项 · 一键转入「科研经费」台账`,
      width: 480,
      bodyBuilder: (body) => {
        body.appendChild(el("p", { className: "ch-hint-text", text: `课题《${proposal.title}》将在「科研经费」自动创建在研项目、标准科目预算与全周期保障材料档案。` }));
        body.appendChild(
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "批准立项编号" }),
              el("input", { className: "ch-input", type: "text", value: draft.code, onInput: (e) => { draft.code = e.target.value; } }),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "批准总经费（元）" }),
              el("input", { className: "ch-input", type: "number", value: draft.totalBudget, onInput: (e) => { draft.totalBudget = e.target.value; } }),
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
              el("label", { text: "计划结题日期" }),
              el("input", { className: "ch-input", type: "date", value: draft.endDate, onChange: (e) => { draft.endDate = e.target.value; } }),
            ]),
          ])
        );
      },
      footerBuilder: (foot) => {
        foot.appendChild(el("button", { className: "ch-btn", type: "button", text: "取消", onClick: () => this.ctx.closeModal() }));
        foot.appendChild(
          el("button", {
            className: "ch-btn is-primary",
            type: "button",
            text: "确认立项并转入科研经费",
            onClick: () => {
              const g = store.promoteProposalToGrant(proposal.id, {
                code: draft.code,
                totalBudget: Number(draft.totalBudget) || 50000,
                startDate: draft.startDate,
                endDate: draft.endDate,
              });
              this.ctx.closeModal();
              if (g) {
                bridge.notify(`🎉 已转入「科研经费」：${g.name}`);
                store.setWorkspaceTab("grants");
              }
            },
          })
        );
      },
    });
  }
}
