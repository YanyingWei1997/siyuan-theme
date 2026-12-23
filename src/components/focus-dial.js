/* Circular Focus Dial ("专注一刻") Pomodoro Timer component */

import { el, playSoftChime } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import { formatTimerMMSS } from "../utils/date.js";

export class FocusDialComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.container = null;
    this.menuOpen = false;
    this.intervalId = null;
  }

  startTicker() {
    if (this.intervalId) return;
    this.intervalId = setInterval(() => this.onTick(), 1000);
  }

  destroy() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  onTick() {
    const { store, bridge } = this.ctx;
    const f = store.state.focus;
    if (!f.running) return;
    const now = Date.now();
    const delta = f.lastTickAt ? Math.max(1, Math.round((now - f.lastTickAt) / 1000)) : 1;
    f.lastTickAt = now;
    f.remainingSec = Math.max(0, f.remainingSec - delta);

    if (f.remainingSec <= 0) {
      f.running = false;
      playSoftChime();
      if (f.mode === "focus") {
        f.sessionsToday = (f.sessionsToday || 0) + 1;
        if (f.taskId) {
          const task = store.state.tasks.find((t) => t.id === f.taskId);
          if (task) task.pomodoroCount = (task.pomodoroCount || 0) + 1;
        }
        bridge.notify("专注完成！休息一下吧 🍅");
        // Auto prepare break session
        f.mode = "break";
        f.durationSec = (store.state.settings.breakDurationMin || 5) * 60;
        f.remainingSec = f.durationSec;
      } else {
        bridge.notify("休息结束，准备好开始新一轮专注了吗？");
        f.mode = "focus";
        f.durationSec = (store.state.settings.focusDurationMin || 25) * 60;
        f.remainingSec = f.durationSec;
      }
      store.scheduleSave();
      store.emit("tasks");
    } else {
      store.scheduleSave();
    }

    if (this.container) this.updateTimerReadoutOnly();
  }

  startFocusForTask(taskId) {
    const { store, bridge } = this.ctx;
    const f = store.state.focus;
    const task = store.state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    if (task.status === "done") {
      bridge.notify("该任务已完成");
      return;
    }
    store.mutate((s) => {
      s.settings.showFocusDial = true;
      if (s.focus.taskId === taskId && s.focus.mode === "focus") {
        s.focus.running = true;
        s.focus.lastTickAt = Date.now();
      } else {
        s.focus.taskId = taskId;
        s.focus.mode = "focus";
        s.focus.durationSec = (s.settings.focusDurationMin || 25) * 60;
        s.focus.remainingSec = s.focus.durationSec;
        s.focus.running = true;
        s.focus.lastTickAt = Date.now();
      }
    }, "focus");
    bridge.notify(`开始专注：${task.title}`);
  }

  togglePlayPause() {
    const { store } = this.ctx;
    store.mutate((s) => {
      if (s.focus.remainingSec <= 0) {
        s.focus.remainingSec = s.focus.durationSec || 1500;
      }
      s.focus.running = !s.focus.running;
      s.focus.lastTickAt = s.focus.running ? Date.now() : null;
    }, "focus");
  }

  resetTimer(customMinutes = null, mode = null) {
    const { store } = this.ctx;
    store.mutate((s) => {
      const nextMode = mode || s.focus.mode || "focus";
      const mins = customMinutes ?? (nextMode === "break" ? s.settings.breakDurationMin : s.settings.focusDurationMin) ?? 25;
      s.focus.mode = nextMode;
      s.focus.durationSec = mins * 60;
      s.focus.remainingSec = mins * 60;
      s.focus.running = false;
      s.focus.lastTickAt = null;
    }, "focus");
  }

  setCustomDuration(minutes, mode = null) {
    const { store, bridge } = this.ctx;
    const raw = Math.round(Number(minutes));
    if (!Number.isFinite(raw) || raw < 1 || raw > 180) {
      bridge?.notify?.("请输入 1 ～ 180 之间的分钟数", true);
      return false;
    }
    const nextMode = mode || store.state.focus.mode || "focus";
    store.mutate((s) => {
      if (nextMode === "break") s.settings.breakDurationMin = raw;
      else s.settings.focusDurationMin = raw;
      s.focus.mode = nextMode;
      s.focus.durationSec = raw * 60;
      s.focus.remainingSec = raw * 60;
      s.focus.running = false;
      s.focus.lastTickAt = null;
    }, "focus");
    bridge?.notify?.(`已设定${nextMode === "break" ? "休息" : "专注"}时长为 ${raw} 分钟 ✓`);
    return true;
  }

  updateTimerReadoutOnly() {
    const f = this.ctx.store.state.focus;
    const timeEl = this.container?.querySelector("[data-focus-time]");
    if (timeEl) timeEl.textContent = formatTimerMMSS(f.remainingSec);

    const pillTimeEl = this.container?.querySelector("[data-focus-pill-time]");
    if (pillTimeEl) pillTimeEl.textContent = formatTimerMMSS(f.remainingSec);

    const progressCircle = this.container?.querySelector("[data-focus-progress]");
    if (progressCircle) {
      const r = Number(progressCircle.getAttribute("r")) || 82;
      const circ = 2 * Math.PI * r;
      const ratio = f.durationSec > 0 ? Math.max(0, Math.min(1, 1 - f.remainingSec / f.durationSec)) : 0;
      progressCircle.style.strokeDasharray = `${circ}`;
      progressCircle.style.strokeDashoffset = `${circ * (1 - ratio)}`;
    }
  }

  render(container) {
    this.container = container;
    this.startTicker();
    const { store, actions, bridge } = this.ctx;
    const settings = store.state.settings;
    const f = store.state.focus;

    container.innerHTML = "";
    if (!settings.showFocusDial) {
      container.classList.add("is-hidden");
      return;
    }
    container.classList.remove("is-hidden");

    const boundTask = store.state.tasks.find((t) => t.id === f.taskId) || null;
    const taskLabel = boundTask ? boundTask.title : "选择专注任务";
    const statusText = f.running
      ? f.mode === "break" ? "休息中" : "专注中"
      : f.remainingSec < f.durationSec
      ? "已暂停"
      : f.mode === "break" ? "待休息" : "待开始";

    // Folded right-aligned live countdown capsule
    if (settings.focusDialFolded) {
      const pill = el("button", {
        className: `ch-focus-pill ${f.running ? "is-running" : ""} ${f.mode === "break" ? "is-break" : ""}`,
        type: "button",
        title: "点击展开专注表盘",
        onClick: () => {
          store.mutate((s) => {
            s.settings.focusDialFolded = false;
          }, "focus");
        },
      }, [
        el("span", { className: "ch-focus-pill-icon", html: ICONS.tomato }),
        el("span", { className: "ch-focus-pill-time", dataset: { focusPillTime: "1" }, text: formatTimerMMSS(f.remainingSec) }),
        el("span", { className: "ch-focus-pill-task", text: taskLabel }),
      ]);
      container.appendChild(pill);
      return;
    }

    const wrap = el("div", { className: `ch-focus-dial-wrap ${f.running ? "is-running" : ""} ${f.mode === "break" ? "is-break" : ""}` });

    // Left fold chevron button (minimal accent arrow)
    const foldBtn = el("button", {
      className: "ch-focus-fold-btn",
      type: "button",
      title: "收起为计时胶囊",
      "aria-label": "收起专注圆盘",
      html: ICONS.chevronRight,
      onClick: () => {
        this.menuOpen = false;
        store.mutate((s) => {
          s.settings.focusDialFolded = true;
        }, "focus");
      },
    });
    wrap.appendChild(foldBtn);

    // Top-right more menu button
    const moreBtn = el("button", {
      className: "ch-focus-more-btn",
      type: "button",
      title: "专注时长与模式设置",
      "aria-label": "更多专注选项",
      html: ICONS.more,
      onClick: (e) => {
        e.stopPropagation();
        this.menuOpen = !this.menuOpen;
        this.render(container);
      },
    });
    wrap.appendChild(moreBtn);

    if (this.menuOpen) {
      let customMinDraft = String(Math.round((f.durationSec || 1500) / 60));
      const applyCustom = () => {
        if (this.setCustomDuration(customMinDraft, f.mode)) {
          this.menuOpen = false;
          this.render(container);
        }
      };
      const menu = el("div", { className: "ch-focus-popover", onClick: (e) => e.stopPropagation() }, [
        el("div", { className: "ch-popover-label", text: "快速选择时长" }),
        el("div", { className: "ch-popover-pills" }, [15, 25, 35, 45, 60].map((m) =>
          el("button", {
            className: `ch-popover-pill ${Math.round(f.durationSec / 60) === m && f.mode === "focus" ? "is-active" : ""}`,
            type: "button",
            text: `${m}分`,
            onClick: () => {
              this.menuOpen = false;
              this.setCustomDuration(m, "focus");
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
            placeholder: "自定义分钟",
            onInput: (e) => { customMinDraft = e.target.value; },
            onKeydown: (e) => { if (e.key === "Enter") applyCustom(); },
          }),
          el("span", { className: "ch-pomo-custom-unit", text: "分钟" }),
          el("button", { className: "ch-mini-text-btn is-accent", type: "button", text: "设定", onClick: applyCustom }),
        ]),
        el("div", { className: "ch-popover-sep" }),
        el("button", {
          className: "ch-popover-item",
          type: "button",
          text: f.mode === "focus" ? `切换到短休息 (${settings.breakDurationMin || 5}分钟)` : `切换回专注 (${settings.focusDurationMin || 25}分钟)`,
          onClick: () => {
            this.menuOpen = false;
            this.resetTimer(null, f.mode === "focus" ? "break" : "focus");
          },
        }),
        el("button", {
          className: "ch-popover-item",
          type: "button",
          text: "重置当前倒计时",
          onClick: () => {
            this.menuOpen = false;
            this.resetTimer();
          },
        }),
        el("div", { className: "ch-popover-meta", text: `今日已完成 ${f.sessionsToday || 0} 个番茄` }),
      ]);
      wrap.appendChild(menu);
    }

    // Circular Dial body with SVG progress arc
    const r = 82;
    const circ = 2 * Math.PI * r;
    const ratio = f.durationSec > 0 ? Math.max(0, Math.min(1, 1 - f.remainingSec / f.durationSec)) : 0;

    const dial = el("div", { className: "ch-focus-circle" });
    dial.innerHTML = `
      <svg class="ch-focus-ring" viewBox="0 0 180 180" aria-hidden="true">
        <circle class="ch-focus-ring-track" cx="90" cy="90" r="${r}" />
        <circle class="ch-focus-ring-progress" data-focus-progress="1" cx="90" cy="90" r="${r}"
          style="stroke-dasharray:${circ};stroke-dashoffset:${circ * (1 - ratio)};" />
      </svg>
    `;

    const inner = el("div", { className: "ch-focus-inner" }, [
      el("div", { className: "ch-focus-status", text: statusText }),
      el("div", { className: "ch-focus-time", dataset: { focusTime: "1" }, text: formatTimerMMSS(f.remainingSec) }),
      el("div", { className: "ch-focus-task-row" }, [
        el("button", {
          className: "ch-focus-task-name",
          type: "button",
          title: boundTask ? `${boundTask.title}（点击查看）` : "点击选择要专注的任务",
          text: taskLabel,
          onClick: () => {
            if (boundTask?.docId) {
              bridge.openDoc(boundTask.docId);
            } else if (boundTask) {
              actions.openTaskEditor(boundTask);
            } else {
              actions.openFocusTaskPicker();
            }
          },
        }),
        el("button", {
          className: "ch-focus-swap-btn",
          type: "button",
          title: "切换专注任务",
          "aria-label": "切换专注任务",
          html: ICONS.swap,
          onClick: () => actions.openFocusTaskPicker(),
        }),
      ]),
    ]);
    dial.appendChild(inner);
    wrap.appendChild(dial);

    // Floating play/pause accent button at bottom-right edge of the circle
    const playBtn = el("button", {
      className: `ch-focus-play-btn ${f.running ? "is-running" : ""}`,
      type: "button",
      title: f.running ? "暂停专注" : "开始专注",
      "aria-label": f.running ? "暂停专注" : "开始专注",
      html: f.running ? ICONS.pause : ICONS.play,
      onClick: () => this.togglePlayPause(),
    });
    wrap.appendChild(playBtn);

    container.appendChild(wrap);
  }
}
