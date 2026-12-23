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
      this._onSwitchProtyle = () => this.syncFloatingReturnButton();
      this._onGlobalClick = () => setTimeout(() => this.syncFloatingReturnButton(), 40);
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
            pluginSelf.syncFloatingReturnButton();
            wb.store.subscribe((scope) => {
              if (scope === "settings" || scope === "theme" || scope === "all") {
                pluginSelf.syncFloatingReturnButton();
              }
            });
          });
        },
        destroy() {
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
      }
      if (typeof document !== "undefined") {
        document.addEventListener("click", this._onGlobalClick, true);
      }
      if (typeof window !== "undefined") {
        window.addEventListener("resize", this._onResize);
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

    getExistingHomeTab() {
      for (const entry of this.homeTabEntries) {
        const headEl =
          entry.tabModel?.tab?.headElement ||
          (entry.element?.dataset?.id && typeof document !== "undefined"
            ? document.querySelector(`.layout-tab-bar .item[data-id="${entry.element.dataset.id}"]`)
            : null);
        if (headEl && headEl.isConnected) {
          return { ...entry, headEl };
        }
      }
      return null;
    }

    isHomeTabActive() {
      const existing = this.getExistingHomeTab();
      if (!existing) return false;
      if (existing.headEl.classList.contains("item--focus")) return true;
      // Also check visible element in case pane focus differs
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
        } else if (toOverviewIfFocused && existing.wb?.store) {
          existing.wb.store.setWorkspaceTab("overview");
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
      if (this.eventBus?.off) {
        this.eventBus.off("switch-protyle", this._onSwitchProtyle);
        this.eventBus.off("loaded-protyle-static", this._onSwitchProtyle);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("click", this._onGlobalClick, true);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", this._onResize);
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
