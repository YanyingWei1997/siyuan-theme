/* Clothesline Sticky Notes ("随手晾晾") component */

import { el, esc, renderStickyMarkdown } from "../utils/dom.js";
import { ICONS, woodenClipSvg, foldedRopeLoopSvg } from "../utils/icons.js";

export class StickyNotesComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.pageIndex = 0;
    this.singleMode = false;
    this.dragSourceId = null;
  }

  render(container, singleMode = false) {
    this.singleMode = singleMode;
    const { store, actions } = this.ctx;
    const settings = store.state.settings;

    container.innerHTML = "";
    if (!settings.showStickyNotes) {
      container.classList.add("is-hidden");
      return;
    }
    container.classList.remove("is-hidden");

    // Folded state: single twine loop pinned to left tack
    if (settings.stickyNotesFolded) {
      const foldedBtn = el("button", {
        className: "ch-sticky-folded-loop",
        type: "button",
        title: "展开「随手晾晾」便签",
        "aria-label": "展开随手晾晾便签",
        html: `${foldedRopeLoopSvg()}<span class="ch-sticky-folded-tip">便签</span>`,
        onClick: () => {
          store.mutate((s) => {
            s.settings.stickyNotesFolded = false;
          }, "sticky");
        },
      });
      container.appendChild(foldedBtn);
      return;
    }

    const notes = store.getVisibleStickyNotes();
    const perPage = this.singleMode ? 1 : 2;
    const totalPages = Math.max(1, Math.ceil(notes.length / perPage));
    if (this.pageIndex >= totalPages) this.pageIndex = totalPages - 1;
    if (this.pageIndex < 0) this.pageIndex = 0;

    const visibleNotes = notes.slice(this.pageIndex * perPage, this.pageIndex * perPage + perPage);

    const wrap = el("div", { className: `ch-sticky-stage ${this.singleMode ? "is-single" : ""}` });

    // Twine rope + left tack + right fold chevron
    const ropeRow = el("div", { className: "ch-sticky-rope-bar" });
    ropeRow.innerHTML = `
      <span class="ch-sticky-tack" aria-hidden="true"></span>
      <svg class="ch-sticky-rope-svg" viewBox="0 0 260 22" preserveAspectRatio="none" aria-hidden="true">
        <path d="M 4 5 Q 130 20 254 6" stroke="#a7865e" stroke-width="2" fill="none" stroke-linecap="round"/>
        <path d="M 4 5 Q 130 20 254 6" stroke="#cfb089" stroke-width="0.9" stroke-dasharray="3 4" fill="none" stroke-linecap="round"/>
      </svg>
    `;
    const foldBtn = el("button", {
      className: "ch-sticky-fold-btn",
      type: "button",
      title: "向左收起便签架",
      "aria-label": "向左收起便签架",
      html: ICONS.chevronsLeft,
      onClick: () => {
        store.mutate((s) => {
          s.settings.stickyNotesFolded = true;
        }, "sticky");
      },
    });
    ropeRow.appendChild(foldBtn);
    wrap.appendChild(ropeRow);

    // Cards hanging from wooden clips
    const cardsRow = el("div", { className: "ch-sticky-cards" });

    if (visibleNotes.length === 0) {
      const emptyCard = el("button", {
        className: "ch-sticky-note ch-sticky-empty-card is-cream",
        type: "button",
        onClick: () => actions.openStickyEditor(null),
      }, [
        el("span", { className: "ch-sticky-clip is-left", html: woodenClipSvg() }),
        el("div", { className: "ch-sticky-empty-title", text: "随手晾晾" }),
        el("div", { className: "ch-sticky-empty-sub", text: "点击贴上第一张便签，灵感与临时待办一目了然。" }),
      ]);
      cardsRow.appendChild(emptyCard);
    } else {
      visibleNotes.forEach((note, idx) => {
        const displayTitle = note.title || (note.content.split(/\r?\n/)[0] || "空白便签").replace(/^[-*•#]\s+/, "").slice(0, 24);
        const bodyText = note.title ? note.content : note.content.split(/\r?\n/).slice(1).join("\n");
        const tiltClass = idx === 0 ? "is-left" : "is-right";
        const colorClass = `is-${note.color || "cream"}`;

        const card = el("article", {
          className: `ch-sticky-note ${tiltClass} ${colorClass}`,
          draggable: "true",
          dataset: { noteId: note.id },
          onClick: (e) => {
            if (e.target.closest(".ch-sticky-note-more")) return;
            actions.openStickyEditor(note);
          },
          onDragstart: (e) => {
            this.dragSourceId = note.id;
            card.classList.add("is-dragging");
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", note.id);
          },
          onDragend: () => {
            this.dragSourceId = null;
            card.classList.remove("is-dragging");
            cardsRow.querySelectorAll(".is-drop-target").forEach((n) => n.classList.remove("is-drop-target"));
          },
          onDragover: (e) => {
            if (!this.dragSourceId || this.dragSourceId === note.id) return;
            e.preventDefault();
            card.classList.add("is-drop-target");
          },
          onDragleave: () => {
            card.classList.remove("is-drop-target");
          },
          onDrop: (e) => {
            e.preventDefault();
            card.classList.remove("is-drop-target");
            const srcId = this.dragSourceId;
            if (!srcId || srcId === note.id) return;
            const ordered = notes.map((n) => n.id);
            const from = ordered.indexOf(srcId);
            const to = ordered.indexOf(note.id);
            if (from >= 0 && to >= 0) {
              ordered.splice(from, 1);
              ordered.splice(to, 0, srcId);
              store.reorderStickyNotes(ordered);
            }
          },
        });

        card.appendChild(el("span", { className: `ch-sticky-clip ${tiltClass}`, html: woodenClipSvg() }));

        const head = el("div", { className: "ch-sticky-note-head" }, [
          el("div", { className: "ch-sticky-note-title", text: displayTitle, title: displayTitle }),
          el("button", {
            className: "ch-sticky-note-more",
            type: "button",
            title: "编辑或收起便签",
            html: ICONS.more,
            onClick: (e) => {
              e.stopPropagation();
              actions.openStickyEditor(note);
            },
          }),
        ]);
        card.appendChild(head);

        const body = el("div", {
          className: "ch-sticky-note-body",
          html: renderStickyMarkdown(bodyText || (note.title ? "" : note.content)),
        });
        card.appendChild(body);

        cardsRow.appendChild(card);
      });
    }

    wrap.appendChild(cardsRow);

    // Bottom subtle action bar
    const footer = el("div", { className: "ch-sticky-footer" }, [
      el("button", {
        className: "ch-sticky-link-btn",
        type: "button",
        text: "+ 贴一张",
        onClick: () => actions.openStickyEditor(null),
      }),
      el("button", {
        className: "ch-sticky-link-btn",
        type: "button",
        text: "全部便签",
        onClick: () => actions.openStickyManager(),
      }),
      el("div", { className: "ch-sticky-pager" }, [
        el("button", {
          className: "ch-sticky-pager-btn",
          type: "button",
          disabled: this.pageIndex <= 0,
          "aria-label": "上一组便签",
          html: ICONS.chevronLeft,
          onClick: () => {
            this.pageIndex = Math.max(0, this.pageIndex - 1);
            this.render(container, this.singleMode);
          },
        }),
        el("span", { className: "ch-sticky-pager-num", text: `${this.pageIndex + 1}/${totalPages}` }),
        el("button", {
          className: "ch-sticky-pager-btn",
          type: "button",
          disabled: this.pageIndex >= totalPages - 1,
          "aria-label": "下一组便签",
          html: ICONS.chevronRight,
          onClick: () => {
            this.pageIndex = Math.min(totalPages - 1, this.pageIndex + 1);
            this.render(container, this.singleMode);
          },
        }),
      ]),
    ]);

    wrap.appendChild(footer);
    container.appendChild(wrap);
  }
}
