/* Visual Notebook Shelf ("我的笔记本" 可视化书架):
   Combines Craft/obsidian-home-cards live doc preview cards + GoodNotes/Tsundoku tactile Kami book covers */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import { NOTEBOOK_PALETTES } from "../store.js";
import { formatSiYuanUpdated } from "../utils/date.js";

export function resolveNotebookPalette(nb, customMeta = {}, index = 0) {
  const customKey = customMeta?.[nb.id]?.palette;
  if (customKey) {
    const found = NOTEBOOK_PALETTES.find((p) => p.key === customKey);
    if (found) return found;
  }
  const name = String(nb.name || "");
  if (/文献|参考论文|阅读/.test(name)) return NOTEBOOK_PALETTES[0]; // sage
  if (/论文|科研|课题|研究/.test(name)) return NOTEBOOK_PALETTES[1]; // slate
  if (/教学|课程|python|教案/i.test(name)) return NOTEBOOK_PALETTES[2]; // amber
  if (/个人|生活|想法|随笔/.test(name)) return NOTEBOOK_PALETTES[3]; // lilac
  if (/daily|日记|日志/i.test(name)) return NOTEBOOK_PALETTES[4]; // rose
  if (/my notebook|默认|草稿|inbox/i.test(name)) return NOTEBOOK_PALETTES[5]; // ink
  return NOTEBOOK_PALETTES[(index + 5) % NOTEBOOK_PALETTES.length];
}

function getNotebookIconHtml(nb) {
  const name = String(nb.name || "");
  if (/文献|参考论文|阅读/.test(name)) return ICONS.bookOpen;
  if (/daily|日记|日志/i.test(name)) return ICONS.calendar;
  if (/论文|科研|课题/.test(name)) return ICONS.flask;
  return ICONS.book;
}

export class NotebookShelfComponent {
  constructor(ctx) {
    this.ctx = ctx;
  }

  sortNotebooks(list, customMeta) {
    return [...list].sort((a, b) => {
      const pa = customMeta?.[a.id]?.pinned ? 1 : 0;
      const pb = customMeta?.[b.id]?.pinned ? 1 : 0;
      if (pa !== pb) return pb - pa;
      return 0;
    });
  }

  render(container, notebooksOverview = []) {
    const { store, actions, bridge } = this.ctx;
    const shelfCfg = store.state.settings.notebookShelf || { viewMode: "cards", customMeta: {} };
    const viewMode = shelfCfg.viewMode || "cards";
    const customMeta = shelfCfg.customMeta || {};

    const ordered = this.sortNotebooks(notebooksOverview || [], customMeta);
    const visible = ordered.filter((nb) => !customMeta?.[nb.id]?.hidden);
    const hiddenCount = ordered.length - visible.length;
    const totalDocs = ordered.reduce((sum, nb) => sum + (Number(nb.docCount) || 0), 0);

    container.innerHTML = "";
    const card = el("section", { className: "ch-card ch-nb-shelf-card" });

    /* Header: Title + Total Stats + Dual View Switcher + Open Full Reading Room */
    card.appendChild(
      el("div", { className: "ch-card-head ch-module-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: "我的笔记本" }),
          el("span", { className: "ch-card-count", text: `${visible.length} 本 · ${totalDocs} 篇笔记` }),
        ]),
        el("div", { className: "ch-module-actions" }, [
          el("div", { className: "ch-view-switch" }, [
            el("button", {
              className: `ch-view-switch-btn ${viewMode === "cards" ? "is-active" : ""}`,
              type: "button",
              title: "内容卡片视图：直接看到每本最近更新的笔记",
              onClick: () => store.setNotebookShelfMode("cards"),
            }, [el("span", { className: "ch-btn-icon-xs", html: ICONS.list }), el("span", { text: "内容卡片" })]),
            el("button", {
              className: `ch-view-switch-btn ${viewMode === "covers" ? "is-active" : ""}`,
              type: "button",
              title: "实体封面书架视图：像纸质书架一样区分每个本子",
              onClick: () => store.setNotebookShelfMode("covers"),
            }, [el("span", { className: "ch-btn-icon-xs", html: ICONS.book }), el("span", { text: "封面书架" })]),
          ]),
          hiddenCount > 0
            ? el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                text: `含隐藏 ${hiddenCount} 本`,
                onClick: () => actions.openNotebookWorkspace(ordered[0], { showHidden: true }),
              })
            : null,
          el("button", {
            className: "ch-mini-text-btn",
            type: "button",
            title: "新建一个思源原生笔记本",
            text: "+ 新建本子",
            onClick: () => actions.openNewNotebookModal(),
          }),
          ordered.length
            ? el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                text: "进入文件空间 →",
                title: "进入双栏「我的本子」文件空间，按文件夹层级清晰浏览全部本子",
                onClick: () => actions.openNotebookWorkspace(visible[0] || ordered[0]),
              })
            : null,
        ]),
      ])
    );

    if (!visible.length) {
      card.appendChild(el("div", { className: "ch-card-empty", text: "暂无显示的笔记本，点击「双栏阅读室」管理笔记本" }));
      container.appendChild(card);
      return;
    }

    if (viewMode === "covers") {
      /* ===== MODE B: Tactile Kami Book Covers Shelf (GoodNotes / Tsundoku inspired) ===== */
      const shelf = el("div", { className: "ch-nb-covers-grid" });
      visible.forEach((nb, idx) => {
        const pal = resolveNotebookPalette(nb, customMeta, idx);
        const meta = customMeta[nb.id] || {};
        const subText = meta.subtitle || (nb.lastUpdated ? `更新 ${formatSiYuanUpdated(nb.lastUpdated)}` : "空白笔记本");
        const latestTitle = nb.recentDocs?.[0]?.content || "";

        const cover = el("article", {
          className: `ch-nb-book ${meta.pinned ? "is-pinned" : ""}`,
          style: {
            "--nb-spine": pal.spine,
            "--nb-cover": pal.cover,
            "--nb-ink": pal.ink,
          },
          onClick: () => actions.openNotebookWorkspace(nb),
        }, [
          el("div", { className: "ch-nb-book-spine" }),
          el("div", { className: "ch-nb-book-face" }, [
            el("div", { className: "ch-nb-book-top" }, [
              el("span", { className: "ch-nb-book-emblem", html: getNotebookIconHtml(nb) }),
              el("div", { className: "ch-nb-book-quick" }, [
                meta.pinned ? el("span", { className: "ch-nb-pin-mark", title: "已置顶", html: ICONS.pin }) : null,
                el("button", {
                  className: "ch-nb-icon-act",
                  type: "button",
                  title: "定制封面颜色、副标题或置顶",
                  html: ICONS.edit,
                  onClick: (e) => {
                    e.stopPropagation();
                    actions.openNotebookCustomizeModal(nb);
                  },
                }),
                el("button", {
                  className: "ch-nb-icon-act",
                  type: "button",
                  title: `在「${nb.name}」中新建笔记`,
                  html: ICONS.plus,
                  onClick: (e) => {
                    e.stopPropagation();
                    actions.openNewDocModal("", nb.id);
                  },
                }),
              ]),
            ]),
            el("div", { className: "ch-nb-book-plate" }, [
              el("h4", { className: "ch-nb-book-title", text: nb.name }),
              el("div", { className: "ch-nb-book-sub", text: subText }),
            ]),
            latestTitle
              ? el("button", {
                  className: "ch-nb-book-latest",
                  type: "button",
                  title: `直达最近文档：${latestTitle}`,
                  onClick: (e) => {
                    e.stopPropagation();
                    bridge.openDoc(nb.recentDocs[0].id);
                  },
                }, [
                  el("span", { className: "ch-btn-icon-xs", html: ICONS.doc }),
                  el("span", { text: latestTitle }),
                ])
              : el("div", { className: "ch-nb-book-latest is-empty", text: "点击新建第一篇笔记" }),
            el("div", { className: "ch-nb-book-foot" }, [
              el("span", { className: "ch-nb-count-pill", text: `${nb.docCount || 0} 篇` }),
              el("span", { className: "ch-nb-open-hint", text: "翻开 →" }),
            ]),
          ]),
        ]);
        shelf.appendChild(cover);
      });
      card.appendChild(shelf);
    } else {
      /* ===== MODE A: Live Content Preview Cards (Craft / obsidian-home-cards inspired) ===== */
      const grid = el("div", { className: "ch-nb-cards-grid" });
      visible.forEach((nb, idx) => {
        const pal = resolveNotebookPalette(nb, customMeta, idx);
        const meta = customMeta[nb.id] || {};
        const updatedStr = nb.lastUpdated ? `更新 ${formatSiYuanUpdated(nb.lastUpdated)}` : "暂无记录";

        const nbCard = el("article", {
          className: `ch-nb-card ${meta.pinned ? "is-pinned" : ""}`,
          style: {
            "--nb-spine": pal.spine,
            "--nb-cover": pal.cover,
            "--nb-ink": pal.ink,
          },
        }, [
          el("div", { className: "ch-nb-card-head", onClick: () => actions.openNotebookWorkspace(nb) }, [
            el("div", { className: "ch-nb-card-id" }, [
              el("span", { className: "ch-nb-card-emblem", html: getNotebookIconHtml(nb) }),
              el("div", { className: "ch-nb-card-titles" }, [
                el("div", { className: "ch-nb-card-title-row" }, [
                  el("h4", { className: "ch-nb-card-name", text: nb.name }),
                  meta.pinned ? el("span", { className: "ch-nb-pin-mark", title: "已置顶", html: ICONS.pin }) : null,
                ]),
                el("div", {
                  className: "ch-nb-card-sub",
                  text: meta.subtitle ? `${meta.subtitle} · ${updatedStr}` : updatedStr,
                }),
              ]),
            ]),
            el("span", { className: "ch-nb-count-pill", text: `${nb.docCount || 0} 篇` }),
          ]),

          // Live preview of top 2 recent notes inside this notebook (compact zero-scroll rhythm!)
          el("div", { className: "ch-nb-doc-list" }, (nb.recentDocs || []).length
            ? nb.recentDocs.slice(0, 2).map((doc) =>
                el("button", {
                  className: "ch-nb-doc-row",
                  type: "button",
                  title: `打开思源文档：${doc.content}`,
                  onClick: () => bridge.openDoc(doc.id),
                }, [
                  el("span", { className: "ch-nb-doc-dot" }),
                  el("span", { className: "ch-nb-doc-title", text: doc.content }),
                  doc.updated ? el("span", { className: "ch-nb-doc-time", text: formatSiYuanUpdated(doc.updated) }) : null,
                ])
              )
            : [
                el("button", {
                  className: "ch-nb-doc-empty",
                  type: "button",
                  text: "+ 新建本笔记本的第一篇笔记",
                  onClick: () => actions.openNewDocModal("", nb.id),
                }),
              ]
          ),

          // Card footer actions
          el("div", { className: "ch-nb-card-foot" }, [
            el("button", {
              className: "ch-nb-foot-link",
              type: "button",
              text: `进入浏览 ${nb.docCount || 0} 篇 →`,
              onClick: () => actions.openNotebookWorkspace(nb),
            }),
            el("div", { className: "ch-nb-foot-acts" }, [
              el("button", {
                className: "ch-nb-icon-act",
                type: "button",
                title: "定制封面色 / 副标题 / 置顶",
                html: ICONS.edit,
                onClick: () => actions.openNotebookCustomizeModal(nb),
              }),
              el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                text: "+ 新建",
                onClick: () => actions.openNewDocModal("", nb.id),
              }),
            ]),
          ]),
        ]);
        grid.appendChild(nbCard);
      });
      card.appendChild(grid);
    }

    container.appendChild(card);
  }
}
