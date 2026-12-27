/* SiYuan Plugin Entry Point (bundled to CJS index.js by scripts/build.mjs) */

import { SiYuanBridge } from "./siyuan-bridge.js";
import { CarrotHomeWorkbench } from "./workbench.js";
import { TOPBAR_ICON_SVG, ICONS } from "./utils/icons.js";

const TAB_TYPE = "carrot-home-workbench";

export function createSiYuanPluginClass(siyuanApi) {
  const { Plugin, openTab } = siyuanApi;

  return class CarrotHomePlugin extends Plugin {
    onload() {
      this.activeInstances = new Set();
      this.homeTabEntries = new Set(); // { tabModel, wb, element }
      this._floatingBtn = null;
      this._floatingObserver = null;
      this._wsSyncTimer = null;
      this._wasHomeActive = true;
      this._onSwitchProtyle = () => {
        this.syncFloatingReturnButton();
        this.checkHomeTabReturnRefresh();
      };
      this._onWsMain = (evt) => {
        const cmd = String(evt?.detail?.cmd || "").toLowerCase();
        // Refresh automatically whenever SiYuan creates/deletes/renames/moves docs, notebooks, or Daily Notes!
        if (/^(create|createdailynote|removedoc|remove|rename|renamedoc|move|createnotebook|removenotebook|renamenotebook|opennotebook|closenotebook|reloadfiletree|syncmergeresult)$/.test(cmd)) {
          const payload = evt?.detail?.data;
          for (const wb of this.activeInstances) {
            if (cmd === "rename" || cmd === "renamedoc") {
              wb.bridge?.patchPendingCreatedDoc?.(payload);
            } else if (cmd === "removedoc" || cmd === "remove") {
              wb.bridge?.clearPendingCreatedDocs?.(payload?.id || "");
            } else if (cmd === "move" || cmd === "reloadfiletree" || cmd === "syncmergeresult") {
              wb.bridge?.clearPendingCreatedDocs?.();
            }
            wb.markSiYuanDirty();
          }
          if (this.isHomeTabActive()) {
            clearTimeout(this._wsSyncTimer);
            this._wsSyncTimer = setTimeout(() => {
              for (const wb of this.activeInstances) wb.refreshIfStale({ force: true, minIntervalMs: 300 });
            }, 650);
          }
        }
      };
      this._onGlobalClick = () => setTimeout(() => {
        this.syncFloatingReturnButton();
        this.checkHomeTabReturnRefresh();
      }, 45);
      this._onWindowFocus = () => {
        if (this.isHomeTabActive()) {
          for (const wb of this.activeInstances) wb.refreshIfStale({ minIntervalMs: 1500 });
        }
      };
      this._onResize = () => this.syncFloatingReturnButton();

      this.addIcons(TOPBAR_ICON_SVG);

      const pluginSelf = this;

      this.addTab({
        type: TAB_TYPE,
        init() {
          this.element.classList.add("ch-siyuan-tab-host");
          const bridge = new SiYuanBridge(pluginSelf, siyuanApi);
          const wb = new CarrotHomeWorkbench(this.element, bridge);
          this._carrotWb = wb;
          const entry = { tabModel: this, wb, element: this.element };
          this._carrotEntry = entry;
          pluginSelf.activeInstances.add(wb);
          pluginSelf.homeTabEntries.add(entry);
          wb.mount().then(() => {
            pluginSelf.attachHomeTabObserver(entry);
            pluginSelf.syncFloatingReturnButton();
            wb.store.subscribe((scope) => {
              if (scope === "settings" || scope === "theme" || scope === "all") {
                pluginSelf.syncFloatingReturnButton();
              }
            });
          });
        },
        destroy() {
          if (this._carrotEntry?._headObserver) {
            this._carrotEntry._headObserver.disconnect();
            this._carrotEntry._headObserver = null;
          }
          if (this._carrotWb) {
            pluginSelf.activeInstances.delete(this._carrotWb);
            this._carrotWb.destroy();
            this._carrotWb = null;
          }
          if (this._carrotEntry) {
            pluginSelf.homeTabEntries.delete(this._carrotEntry);
            this._carrotEntry = null;
          }
          pluginSelf.syncFloatingReturnButton();
        },
      });

      this.addCommand({
        langKey: "openCarrotHome",
        langText: "返回 / 打开我的工作台",
        hotkey: "⌥⇧H",
        callback: () => this.openHomeTab({ toOverviewIfFocused: true }),
      });

      if (this.eventBus?.on) {
        this.eventBus.on("switch-protyle", this._onSwitchProtyle);
        this.eventBus.on("loaded-protyle-static", this._onSwitchProtyle);
        this.eventBus.on("ws-main", this._onWsMain);
      }
      if (typeof document !== "undefined") {
        document.addEventListener("click", this._onGlobalClick, true);
      }
      if (typeof window !== "undefined") {
        window.addEventListener("resize", this._onResize);
        window.addEventListener("focus", this._onWindowFocus);
      }
    }

    async onLayoutReady() {
      if (!this.isMobile) {
        // Place on right toolbar so it never collides with left-aligned tab bar when hideToolbar is enabled
        this.addTopBar({
          icon: "iconCarrotHome",
          title: "返回我的工作台 (⌥⇧H)",
          position: "right",
          callback: () => this.openHomeTab({ toOverviewIfFocused: true }),
        });

        this.mountFloatingReturnButton();

        try {
          const saved = await this.loadData("state.json");
          const autoOpen = saved?.settings?.autoOpenOnStartup ?? true;
          if (autoOpen) {
            setTimeout(() => {
              if (this.activeInstances.size === 0) {
                this.openHomeTab();
              } else {
                this.syncFloatingReturnButton();
              }
            }, 420);
          }
        } catch {
          setTimeout(() => {
            if (this.activeInstances.size === 0) {
              this.openHomeTab();
            }
          }, 420);
        }
      }
    }

    resolveEntryHeadEl(entry) {
      return (
        entry?.tabModel?.tab?.headElement ||
        (entry?.element?.dataset?.id && typeof document !== "undefined"
          ? document.querySelector(`.layout-tab-bar .item[data-id="${entry.element.dataset.id}"]`)
          : null)
      );
    }

    attachHomeTabObserver(entry, retry = 0) {
      if (!entry || typeof MutationObserver === "undefined") return;
      const headEl = this.resolveEntryHeadEl(entry);
      if (!headEl) {
        if (retry < 8) setTimeout(() => this.attachHomeTabObserver(entry, retry + 1), 150);
        return;
      }
      if (entry._headObserver) entry._headObserver.disconnect();
      let prevFocused = headEl.classList.contains("item--focus");
      const obs = new MutationObserver(() => {
        const nowFocused = headEl.classList.contains("item--focus");
        if (nowFocused && !prevFocused) {
          this._wasHomeActive = true;
          // Immediate refresh + 950ms follow-up sync catches Protyle title blur -> renameDoc SQLite lag!
          entry.wb?.markSiYuanDirty();
          entry.wb?.refreshIfStale({ force: true, minIntervalMs: 400, followUpMs: 950 });
          this.syncFloatingReturnButton();
        } else if (!nowFocused && prevFocused) {
          this._wasHomeActive = false;
          setTimeout(() => this.syncFloatingReturnButton(), 40);
        }
        prevFocused = nowFocused;
      });
      obs.observe(headEl, { attributes: true, attributeFilter: ["class"] });
      entry._headObserver = obs;
    }

    getExistingHomeTab() {
      for (const entry of this.homeTabEntries) {
        const headEl = this.resolveEntryHeadEl(entry);
        if (headEl && headEl.isConnected) {
          return { ...entry, headEl };
        }
      }
      return null;
    }

    isHomeTabActive() {
      const existing = this.getExistingHomeTab();
      if (!existing) return false;
      if (existing.headEl) return existing.headEl.classList.contains("item--focus");
      return Boolean(existing.element && existing.element.offsetParent !== null);
    }

    mountFloatingReturnButton() {
      // Zero fixed floating overlays — NEVER blocks 智能体 / 评论 / 目录 or any third-party dock plugin!
      this.syncFloatingReturnButton();
    }

    injectBreadcrumbReturnButtons(enabled) {
      if (typeof document === "undefined") return false;
      const bars = document.querySelectorAll(".layout__center .protyle:not(.fn__none) .protyle-breadcrumb");
      if (!enabled) {
        document.querySelectorAll(".ch-breadcrumb-home-btn").forEach((el) => el.remove());
        return false;
      }
      bars.forEach((bar) => {
        if (bar.querySelector(".ch-breadcrumb-home-btn")) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ch-breadcrumb-home-btn";
        btn.title = "返回我的工作台（快捷键 ⌥⇧H）";
        btn.setAttribute("aria-label", "返回我的工作台");
        btn.innerHTML = `<span class="ch-bc-home-ico">${ICONS.home}</span><span>工作台</span>`;
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openHomeTab({ toOverviewIfFocused: false });
        });
        bar.insertBefore(btn, bar.firstChild);
      });
      return true;
    }

    checkHomeTabReturnRefresh() {
      const isHome = this.isHomeTabActive();
      const justReturned = isHome && !this._wasHomeActive;
      this._wasHomeActive = isHome;
      if (justReturned) {
        for (const wb of this.activeInstances) {
          wb.markSiYuanDirty();
          wb.refreshIfStale({ force: true, minIntervalMs: 400, followUpMs: 950 });
        }
      }
    }

    syncFloatingReturnButton() {
      const firstWb = Array.from(this.activeInstances)[0];
      const settings = firstWb?.store?.state?.settings;
      const enabled = settings ? settings.showFloatingReturnBtn !== false : true;
      const isHome = this.isHomeTabActive();
      const hasOpenNotes =
        typeof document !== "undefined" &&
        Boolean(document.querySelector(".layout__center .protyle:not(.fn__none)"));
      if (hasOpenNotes && !isHome) {
        this.injectBreadcrumbReturnButtons(enabled);
      } else if (!enabled && typeof document !== "undefined") {
        document.querySelectorAll(".ch-breadcrumb-home-btn").forEach((el) => el.remove());
      }
    }

    openHomeTab({ toOverviewIfFocused = false } = {}) {
      const existing = this.getExistingHomeTab();
      if (existing) {
        const alreadyActive = existing.headEl.classList.contains("item--focus");
        if (!alreadyActive) {
          existing.headEl.click();
          existing.wb?.markSiYuanDirty();
          existing.wb?.refreshIfStale({ force: true, minIntervalMs: 400, followUpMs: 950 });
        } else if (toOverviewIfFocused && existing.wb?.store) {
          existing.wb.store.setWorkspaceTab("overview");
          existing.wb?.refreshIfStale({ minIntervalMs: 1500 });
        }
        setTimeout(() => this.syncFloatingReturnButton(), 60);
        return;
      }

      openTab({
        app: this.app,
        custom: {
          icon: "iconCarrotHome",
          title: "我的工作台",
          data: {},
          id: this.name + TAB_TYPE,
        },
      });
      setTimeout(() => this.syncFloatingReturnButton(), 120);
    }

    openSetting() {
      if (this.activeInstances.size > 0) {
        this.openHomeTab();
        const first = Array.from(this.activeInstances)[0];
        first.modals?.openSettingsModal("appearance");
      } else {
        this.openHomeTab();
        setTimeout(() => {
          const first = Array.from(this.activeInstances)[0];
          first?.modals?.openSettingsModal("appearance");
        }, 400);
      }
    }

    onunload() {
      if (this._wsSyncTimer) {
        clearTimeout(this._wsSyncTimer);
        this._wsSyncTimer = null;
      }
      if (this.eventBus?.off) {
        this.eventBus.off("switch-protyle", this._onSwitchProtyle);
        this.eventBus.off("loaded-protyle-static", this._onSwitchProtyle);
        this.eventBus.off("ws-main", this._onWsMain);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("click", this._onGlobalClick, true);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", this._onResize);
        window.removeEventListener("focus", this._onWindowFocus);
      }
      for (const entry of this.homeTabEntries) {
        if (entry._headObserver) {
          entry._headObserver.disconnect();
          entry._headObserver = null;
        }
      }
      if (this._floatingBtn) {
        this._floatingBtn.remove();
        this._floatingBtn = null;
      }
      if (typeof document !== "undefined") {
        document.querySelectorAll(".ch-breadcrumb-home-btn").forEach((el) => el.remove());
      }
      for (const wb of this.activeInstances) {
        wb.destroy();
      }
      this.activeInstances.clear();
      this.homeTabEntries.clear();
    }
  };
}
