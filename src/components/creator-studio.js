/* Creator Studio Component — 公众号排版 + 小红书 3:4 贴图卡片 + 公众号封面一体工作台
   - Reads real SiYuan documents directly via bridge.exportDocMarkdown()
   - Zero external dependencies: true 1080x1440 / 1800x766 Canvas PNG + pure-JS .zip batch export
   - 100% inline-styled WeChat HTML clipboard copy + AI Xiaohongshu adaptation */

import { el } from "../utils/dom.js";
import { ICONS } from "../utils/icons.js";
import { DEFAULT_YING_AVATAR_URL } from "../utils/default-avatar.js";
import { XHS_REWRITE_ANGLES } from "../ai-engine.js";
import {
  CREATOR_THEMES,
  XHS_LAYOUT_OPTIONS,
  cleanSiYuanMarkdown,
  parseMarkdownToXhsDeck,
  parsePipeTextToTable,
  tableDataToPipeText,
  renderXhsCardCanvas,
  renderWeChatCoverCanvas,
  renderWeChatHtml,
  buildZipBytes,
} from "../creator-engine.js";

const STARTER_SAMPLE_TITLE = "【中介效应】一个相关性，为什么可以有三套因果解释？";
const STARTER_SAMPLE_MD = `> 做实证论文时最容易踩的坑：看到 X→M→Y 三条回归都显著，就以为证明了因果机制。

## 一、为什么传统三步法经常站不住脚？
- **遗漏变量偏误**：即使 X 是随机分配的，中介变量 M 依然可能是内生的，M 和 Y 之间往往存在未观测混淆因子。
- **反向因果风险**：在截面或短面板数据里，M 和 Y 谁先谁后很难靠回归系数本身区分。
- **过度控制陷阱**：把受处理影响的中间结果放进回归，反而可能破坏主效应的无偏识别。

## 二、三种机制检验方案对比

| 检验方案 | 核心识别前提 | 顶刊接受度 | 实操建议 |
| --- | --- | --- | --- |
| 传统三步法 (Baron & Kenny) | 无未观测混淆 | 偏低 | 仅作探索性辅助，不单作核心结论 |
| 外生冲击 / 分组异质性 | 制度差异外生 | 高 | 优先结合理论机制设计交乘项 |
| 敏感性与反事实分析 | 量化混淆强度 | 较高 | 作为稳健性补充写进回复信 |

## 三、写进论文回复信的实操清单
- 明确区分「相关性机制证据」与「严格因果中介识别」的边界
- 展示主效应与核心机制变量的经济显著性，而不只汇报星号
- 在稳健性部分加入安慰剂检验与替代指标验证`;

function dataUrlToPngBlob(dataUrl = "") {
  const b64 = String(dataUrl).split(",")[1] || "";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: "image/png" });
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Canvas PNG 渲染失败"));
        return;
      }
      resolve(blob);
    }, "image/png");
  });
}

async function canvasToPngBytes(canvas) {
  const blob = await canvasToPngBlob(canvas);
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

export function buildImageDragPayloads(filename = "card.png", dataUrl = "") {
  const safeName = String(filename || "card.png").replace(/[\\/:*?"<>|\r\n]+/g, "_");
  const safeAlt = safeName.replace(/"/g, "&quot;");
  return {
    downloadUrl: `image/png:${safeName}:${dataUrl}`,
    html: `<img src="${dataUrl}" alt="${safeAlt}" />`,
    uriList: dataUrl,
    plain: safeName,
  };
}

function attachNativeImageDrag(imgNode, getPayload) {
  imgNode.draggable = true;
  imgNode.addEventListener("dragstart", (e) => {
    const { filename, dataUrl } = getPayload() || {};
    if (!dataUrl || !e.dataTransfer) return;
    const pl = buildImageDragPayloads(filename, dataUrl);
    e.dataTransfer.effectAllowed = "copy";
    try { e.dataTransfer.setData("DownloadURL", pl.downloadUrl); } catch {}
    try { e.dataTransfer.setData("text/html", pl.html); } catch {}
    try { e.dataTransfer.setData("text/uri-list", pl.uriList); } catch {}
    try { e.dataTransfer.setData("text/plain", pl.plain); } catch {}
    try {
      const rect = imgNode.getBoundingClientRect();
      e.dataTransfer.setDragImage(imgNode, Math.round(rect.width / 2), Math.round(rect.height / 2));
    } catch {}
  });
}

async function copyPngBlobToClipboard(blob, dataUrl = "") {
  // 1. Native Clipboard API (works in SiYuan Electron on 127.0.0.1 & modern browsers)
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.write === "function" && typeof ClipboardItem !== "undefined") {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      return { ok: true, method: "clipboard-api" };
    } catch {
      // Fall through to Electron nativeImage fallback
    }
  }
  // 2. Electron renderer fallback (if exposed)
  try {
    const req = typeof window !== "undefined" && typeof window.require === "function" ? window.require : null;
    const electron = req ? req("electron") : null;
    if (electron?.clipboard && electron?.nativeImage && dataUrl) {
      const img = electron.nativeImage.createFromDataURL(dataUrl);
      electron.clipboard.writeImage(img);
      return { ok: true, method: "electron-clipboard" };
    }
  } catch {
    // ignore
  }
  return { ok: false, method: "unsupported" };
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function copyRichHtmlToClipboard(html, plainText) {
  // Primary: Modern Clipboard API with text/html + text/plain (best for mp.weixin.qq.com)
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof ClipboardItem !== "undefined") {
    try {
      const item = new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plainText], { type: "text/plain" }),
      });
      await navigator.clipboard.write([item]);
      return true;
    } catch {
      // Fall through to execCommand DOM selection copy (Electron-friendly!)
    }
  }
  try {
    const holder = document.createElement("div");
    holder.contentEditable = "true";
    holder.style.position = "fixed";
    holder.style.left = "-9999px";
    holder.style.top = "0";
    holder.style.opacity = "0";
    holder.innerHTML = html;
    document.body.appendChild(holder);
    const range = document.createRange();
    range.selectNodeContents(holder);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const ok = document.execCommand("copy");
    sel.removeAllRanges();
    holder.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

export class CreatorStudioComponent {
  constructor(ctx) {
    this.ctx = ctx;
    this.selectedDocId = "";
    this.notebookFilter = "all";
    this.docTitle = STARTER_SAMPLE_TITLE;
    this.markdown = STARTER_SAMPLE_MD;
    this.coverKicker = "深度笔记";
    this.coverSubtitle = "3 分钟拆解实证论文机制检验与稳健写法";
    this.cards = [];
    this.xhsCaption = "";
    this.activeCardIdx = 0;
    this.aiLoading = false;
    this.cardAiLoading = false;
    this.aiAngle = "faithful";
    this.aiFocusNote = "";
    this.aiThesis = "";
    this.aiSlidePlan = [];
    this.aiOutline = null;
    this.aiPreparedStats = null;
    this.outlinePanelOpen = false;
    this.aiProgressMsg = "";
    this.exporting = false;
    this.pushingStatus = "";
    this.brandDrawerOpen = false;
    this.copiedCardKeys = new Set();
    this._cardRenderCache = new Map();
    this._coverDataUrl = "";
    this._coverFilename = "wechat_cover.png";
    this._avatarImg = null;
    this._loadedAvatarUrl = "";
    this._avatarPromise = null;
    this._rebuildTimer = null;
    this._host = null;
    this._allDocs = [];
    this._lightboxEl = null;
    this._lightboxKeyHandler = null;
    this._lightboxZoom100 = false;

    this.rebuildDeckFromMarkdown();
    this.ensureAvatarLoaded();
  }

  getCreatorState() {
    const st = this.ctx.store.state;
    if (!st.creator) {
      st.creator = {
        themeKey: "404-editorial",
        outputMode: "xhs",
        coverRatio: "2.35:1",
        authorName: "创作者",
        authorBio: "知识管理 · 科研写作 · AI 效率实践",
        avatarUrl: "",
        publishStatus: {},
      };
    }
    return st.creator;
  }

  ensureAvatarLoaded() {
    if (typeof Image === "undefined") return Promise.resolve(null);
    const url = this.getCreatorState().avatarUrl || DEFAULT_YING_AVATAR_URL;
    if (!url) {
      this._avatarImg = null;
      this._loadedAvatarUrl = "";
      this._avatarPromise = Promise.resolve(null);
      return this._avatarPromise;
    }
    if (url === this._loadedAvatarUrl && this._avatarPromise) return this._avatarPromise;
    this._loadedAvatarUrl = url;
    this._avatarPromise = new Promise((resolve) => {
      const img = new Image();
      if (!url.startsWith("data:")) img.crossOrigin = "anonymous";
      img.onload = () => {
        this._avatarImg = img;
        if (this._host) this.paintPreviewPane();
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = url;
      if (img.complete && img.naturalWidth > 0) {
        this._avatarImg = img;
        resolve(img);
      }
    });
    return this._avatarPromise;
  }

  rebuildDeckFromMarkdown() {
    const c = this.getCreatorState();
    const deck = parseMarkdownToXhsDeck(this.docTitle, this.markdown, {
      authorName: c.authorName || "创作者",
      authorBio: c.authorBio || "教学 · 科研 · AI 效率方法论",
    });
    this.cards = deck.cards;
    this.xhsCaption = deck.xhsCaption;
    this.coverSubtitle = deck.coverSubtitle || this.coverSubtitle;
    this.aiThesis = "";
    this.aiSlidePlan = [];
    this.aiOutline = null;
    this.aiPreparedStats = null;
    this.outlinePanelOpen = false;
    if (this.activeCardIdx >= this.cards.length) this.activeCardIdx = 0;
  }

  async loadSiYuanDoc(docId) {
    if (!docId) return;
    const { bridge } = this.ctx;
    const found = this._allDocs.find((d) => d.id === docId);
    const md = await bridge.exportDocMarkdown(docId);
    this.selectedDocId = docId;
    this.docTitle = found?.content || "未命名思源笔记";
    this.markdown = cleanSiYuanMarkdown(md || "");
    this.coverKicker = found?.notebookName ? `${found.notebookName} · 精选` : "深度笔记";
    this.rebuildDeckFromMarkdown();
    this.activeCardIdx = 0;
    if (this._host) this.render(this._host, { recentDocs: this._allDocs });
    bridge.notify(`已载入思源笔记「${this.docTitle}」，自动生成 ${this.cards.length} 张贴图卡片`);
  }

  async runAiOutlineAnalyze() {
    if (this.aiLoading) return;
    const { ai, bridge } = this.ctx;
    this.aiLoading = true;
    this.aiProgressMsg = "① 正在深度通读全文、拆解章节骨架与核心论点...";
    this.paintPreviewPane();
    try {
      const res = await ai.analyzeArticleForXhs(this.docTitle, this.markdown, {
        angle: this.aiAngle,
        focusNote: this.aiFocusNote,
        onProgress: (msg) => {
          this.aiProgressMsg = msg;
          this.paintPreviewPane();
        },
      });
      if (res?.ok && res.outline?.sections?.length) {
        this.aiOutline = res.outline;
        this.aiPreparedStats = res.prepared || null;
        this.aiThesis = res.outline.articleThesis || "";
        this.aiSlidePlan = res.outline.sections.map((s, i) => `P${i + 2} ${s.role || s.title}`);
        this.outlinePanelOpen = true;
        bridge.notify(`📋 已析出 ${res.outline.sections.length} 页重点大纲，可勾选或微调后生成贴图 ✓`);
      } else {
        bridge.notify(`大纲解析失败（${res?.message || "请检查 AI 连接"}）`, true);
      }
    } finally {
      this.aiLoading = false;
      this.aiProgressMsg = "";
      if (this._host) this.render(this._host, { recentDocs: this._allDocs });
    }
  }

  async runAiAdapt({ useOutline = false } = {}) {
    if (this.aiLoading) return;
    const { ai, bridge } = this.ctx;
    this.aiLoading = true;
    this.aiProgressMsg = useOutline
      ? "正在按已确认的重点大纲对照原文证据精写卡片..."
      : "正在解析文章结构与核心重点...";
    if (this._host) this.render(this._host, { recentDocs: this._allDocs });
    try {
      const res = await ai.adaptForXiaohongshu(this.docTitle, this.markdown, {
        angle: this.aiAngle,
        focusNote: this.aiFocusNote,
        outline: useOutline ? this.aiOutline : null,
        onProgress: (msg) => {
          this.aiProgressMsg = msg;
          this.paintPreviewPane();
        },
      });
      if (res?.deck?.cards?.length) {
        this.cards = res.deck.cards;
        this.xhsCaption = res.deck.xhsCaption || this.xhsCaption;
        this.coverSubtitle = res.deck.coverSubtitle || this.coverSubtitle;
        this.aiThesis = res.source === "ai" ? (res.deck.thesis || "") : "";
        this.aiSlidePlan = res.source === "ai" && Array.isArray(res.deck.slidePlan) ? res.deck.slidePlan : [];
        if (res.deck.outline) this.aiOutline = res.deck.outline;
        this.outlinePanelOpen = false;
        this.activeCardIdx = 0;
        const angleLbl = XHS_REWRITE_ANGLES.find((a) => a.key === this.aiAngle)?.label || "忠实提炼";
        if (res.source === "ai") {
          const modeHint = res.twoStage ? "两阶段深度提炼" : angleLbl;
          bridge.notify(
            res.partialFallback
              ? `✨ ${res.partialFallback}（共 ${this.cards.length} 张）`
              : `✨ AI 已通过「${modeHint}」生成 ${this.cards.length} 张干货贴图与配文 ✓`
          );
        } else if (res.fallbackReason) {
          bridge.notify(`AI 改写失败（${res.fallbackReason}），已先用本地规则拆解`, true);
        } else {
          bridge.notify(`⚡ 本地拆解生成 ${this.cards.length} 张贴图（配置 AI Key 后支持深度提炼）`);
        }
      } else if (res?.fallbackReason) {
        bridge.notify(res.fallbackReason, true);
      }
    } finally {
      this.aiLoading = false;
      this.aiProgressMsg = "";
      if (this._host) this.render(this._host, { recentDocs: this._allDocs });
    }
  }

  async runSingleCardAiRewrite(idx) {
    if (this.cardAiLoading || !this.cards[idx]) return;
    const { ai, bridge } = this.ctx;
    this.cardAiLoading = true;
    this.paintPreviewPane();
    try {
      const res = await ai.rewriteSingleXhsCard({
        docTitle: this.docTitle,
        rawMarkdown: this.markdown,
        cards: this.cards,
        cardIndex: idx,
        instruction: this.aiFocusNote,
      });
      if (res?.ok && res.patch) {
        Object.assign(this.cards[idx], res.patch);
        bridge.notify(`✨ 已按原文重点精修 P${idx + 1} 卡片 ✓`);
      } else {
        bridge.notify(res?.message || "单页 AI 重写失败", true);
      }
    } finally {
      this.cardAiLoading = false;
      this.paintPreviewPane();
    }
  }

  getCardFilename(idx) {
    const card = this.cards[idx];
    const tag = idx === 0 ? "封面" : idx === this.cards.length - 1 ? "尾页" : (card?.heading || `干货${idx}`);
    const safeName = String(tag).replace(/[\\/:*?"<>|【】\s]+/g, "_").slice(0, 18);
    return `${String(idx + 1).padStart(2, "0")}_${safeName}.png`;
  }

  renderCardOffscreen(idx) {
    const card = this.cards[idx];
    if (!card) return null;
    const c = this.getCreatorState();
    const offscreen = document.createElement("canvas");
    renderXhsCardCanvas(offscreen, card, {
      themeKey: c.themeKey || "ying-brand",
      pageIndex: idx,
      totalPages: this.cards.length,
      authorName: c.authorName || "创作者",
      authorBio: c.authorBio || "",
      avatarImg: this._avatarImg,
    });
    const dataUrl = offscreen.toDataURL("image/png");
    const filename = this.getCardFilename(idx);
    const entry = { canvas: offscreen, dataUrl, filename };
    this._cardRenderCache.set(idx, entry);
    return entry;
  }

  async copySingleCardImage(idx, triggerBtn = null) {
    const card = this.cards[idx];
    if (!card) return;
    // Use cached/synchronous PNG dataUrl -> Blob so navigator.clipboard.write runs inside the exact user click gesture!
    const rendered = this._cardRenderCache.get(idx) || this.renderCardOffscreen(idx);
    if (!rendered?.dataUrl) return;
    const blob = dataUrlToPngBlob(rendered.dataUrl);
    const res = await copyPngBlobToClipboard(blob, rendered.dataUrl);
    if (res.ok) {
      this.copiedCardKeys.add(card.id || String(idx));
      if (triggerBtn) {
        triggerBtn.textContent = "✓ 已复制";
        triggerBtn.classList.add("is-copied");
        setTimeout(() => {
          if (triggerBtn.isConnected) {
            triggerBtn.textContent = "复制图";
            triggerBtn.classList.remove("is-copied");
          }
        }, 1600);
      }
      const lbl = this.previewPaneEl?.querySelector(`.ch-cr-card-tile[data-card-idx="${idx}"] .ch-cr-tile-lbl`);
      if (lbl && !lbl.textContent.includes("✓")) lbl.textContent = `${lbl.textContent} ✓`;
      this.ctx.bridge.notify(`已复制「${rendered.filename}」到剪贴板，去浏览器 / 微信按 ⌘V 即可粘贴 ✓`);
    } else {
      this.ctx.bridge.notify("当前预览环境限制写入图片剪贴板，请直接按住图片拖出，或在思源客户端内点击复制", true);
    }
  }

  async copyWeChatCoverImage(triggerBtn = null) {
    if (!this._coverDataUrl) {
      const c = this.getCreatorState();
      const offscreen = document.createElement("canvas");
      renderWeChatCoverCanvas(offscreen, {
        title: this.docTitle,
        subtitle: this.coverSubtitle,
        kicker: this.coverKicker,
        ratio: c.coverRatio || "2.35:1",
        themeKey: c.themeKey || "ying-brand",
        authorName: c.authorName || "创作者",
        avatarImg: this._avatarImg,
      });
      this._coverDataUrl = offscreen.toDataURL("image/png");
    }
    const blob = dataUrlToPngBlob(this._coverDataUrl);
    const res = await copyPngBlobToClipboard(blob, this._coverDataUrl);
    if (res.ok) {
      if (triggerBtn) {
        const prev = triggerBtn.textContent;
        triggerBtn.textContent = "✓ 已复制封面";
        setTimeout(() => { if (triggerBtn.isConnected) triggerBtn.textContent = prev; }, 1600);
      }
      this.ctx.bridge.notify("已复制高清公众号封面到剪贴板，切到微信后台按 ⌘V 即可粘贴 ✓");
    } else {
      this.ctx.bridge.notify("当前环境限制图片剪贴板，请直接按住封面图拖出或点击下载", true);
    }
  }

  async exportCardsToDragFolder() {
    if (this.exporting || !this.cards.length) return;
    this.exporting = true;
    await this.ensureAvatarLoaded();
    try {
      const files = [];
      for (let i = 0; i < this.cards.length; i++) {
        const rendered = this.renderCardOffscreen(i);
        const bytes = await canvasToPngBytes(rendered.canvas);
        files.push({ name: rendered.filename, bytes });
      }
      if (this.xhsCaption) {
        files.push({ name: "小红书配文与标签.txt", bytes: new TextEncoder().encode(this.xhsCaption) });
      }
      const res = await this.ctx.bridge.exportCreatorPngsToFolder("最新贴图", files);
      if (res.isPreview) {
        this.ctx.bridge.notify("离线预览模式下可直接点卡片「复制图」⌘V 粘贴，或按住图片拖出；在思源桌面端可一键打开访达直拖目录");
      } else if (res.ok && res.openedFinder) {
        this.ctx.bridge.notify(`已将 ${this.cards.length} 张免解压 PNG 写入并打开访达，⌘A 即可一次拖进浏览器 ✓`);
      } else if (res.ok) {
        if (res.absDir) {
          try { await navigator.clipboard.writeText(res.absDir); } catch {}
        }
        this.ctx.bridge.notify(`已免解压输出 ${this.cards.length} 张 PNG 至 ${res.absDir || res.relDir}（路径已复制）✓`);
      } else {
        this.ctx.bridge.notify("写入导出目录失败，请改用「复制图」或打包下载", true);
      }
    } finally {
      this.exporting = false;
    }
  }

  async downloadSingleCard(idx) {
    const card = this.cards[idx];
    if (!card) return;
    await this.ensureAvatarLoaded();
    const rendered = this.renderCardOffscreen(idx);
    const bytes = await canvasToPngBytes(rendered.canvas);
    triggerBlobDownload(new Blob([bytes], { type: "image/png" }), rendered.filename);
    this.ctx.bridge.notify(`已导出高清贴图 ${rendered.filename} (1080×1440)`);
  }

  async downloadAllCardsZip() {
    if (this.exporting || !this.cards.length) return;
    this.exporting = true;
    await this.ensureAvatarLoaded();
    const c = this.getCreatorState();
    try {
      const files = [];
      const offscreen = document.createElement("canvas");
      for (let i = 0; i < this.cards.length; i++) {
        renderXhsCardCanvas(offscreen, this.cards[i], {
          themeKey: c.themeKey,
          pageIndex: i,
          totalPages: this.cards.length,
          authorName: c.authorName || "创作者",
          authorBio: c.authorBio || "",
          avatarImg: this._avatarImg,
        });
        const bytes = await canvasToPngBytes(offscreen);
        const tag = i === 0 ? "封面" : i === this.cards.length - 1 ? "尾页" : `干货${i}`;
        files.push({ name: `${String(i + 1).padStart(2, "0")}_${tag}.png`, bytes });
      }
      // Include ready-to-paste Xiaohongshu caption txt inside the zip!
      if (this.xhsCaption) {
        files.push({ name: "小红书配文与标签.txt", bytes: new TextEncoder().encode(this.xhsCaption) });
      }
      const zipBytes = buildZipBytes(files);
      const safeTitle = (this.docTitle || "小红书贴图").replace(/[\\/:*?"<>|【】\s]+/g, "_").slice(0, 20);
      triggerBlobDownload(new Blob([zipBytes], { type: "application/zip" }), `${safeTitle}_小红书贴图(${this.cards.length}张).zip`);
      this.ctx.bridge.notify(`已打包下载 ${this.cards.length} 张 1080×1440 高清贴图 + 配文 (.zip) ✓`);
    } finally {
      this.exporting = false;
    }
  }

  async downloadWeChatCover() {
    await this.ensureAvatarLoaded();
    const c = this.getCreatorState();
    const offscreen = document.createElement("canvas");
    renderWeChatCoverCanvas(offscreen, {
      title: this.docTitle,
      subtitle: this.coverSubtitle,
      kicker: this.coverKicker,
      ratio: c.coverRatio || "2.35:1",
      themeKey: c.themeKey || "ying-brand",
      authorName: c.authorName || "创作者",
      avatarImg: this._avatarImg,
    });
    const bytes = await canvasToPngBytes(offscreen);
    const ratioTag = c.coverRatio === "1:1" ? "1x1方图" : "2.35x1头条封面";
    const safeTitle = (this.docTitle || "公众号封面").replace(/[\\/:*?"<>|【】\s]+/g, "_").slice(0, 18);
    triggerBlobDownload(new Blob([bytes], { type: "image/png" }), `${safeTitle}_${ratioTag}.png`);
    this.ctx.bridge.notify(`已导出高清公众号封面 (${c.coverRatio === "1:1" ? "1080×1080" : "1800×766"}) ✓`);
  }

  async copyWeChatRichText() {
    const c = this.getCreatorState();
    const html = renderWeChatHtml(this.docTitle, this.markdown, {
      themeKey: c.themeKey || "ying-brand",
      authorName: c.authorName || "创作者",
    });
    const ok = await copyRichHtmlToClipboard(html, this.markdown);
    this.ctx.bridge.notify(
      ok
        ? "已复制公众号无损富文本！直接去微信后台 Cmd+V 粘贴即可 ✓"
        : "复制受限，请点击「复制 HTML」或手动全选右侧预览复制",
      !ok
    );
  }

  async pushNewspicToWeChat() {
    const { wechat, actions, bridge, store } = this.ctx;
    if (this.pushingStatus) return;
    if (!wechat.isConfigured()) {
      bridge.notify("请先填写公众号 AppID 与 AppSecret（只需配置一次）");
      actions.openWeChatConfigModal();
      return;
    }
    await this.ensureAvatarLoaded();
    const c = this.getCreatorState();
    const setStatus = (msg) => {
      this.pushingStatus = msg;
      if (this._host) this.render(this._host, { recentDocs: this._allDocs });
    };
    try {
      setStatus("正在渲染全部高清贴图 PNG...");
      const offscreen = document.createElement("canvas");
      const pngList = [];
      for (let i = 0; i < Math.min(this.cards.length, 20); i++) {
        renderXhsCardCanvas(offscreen, this.cards[i], {
          themeKey: c.themeKey || "ying-brand",
          pageIndex: i,
          totalPages: this.cards.length,
          authorName: c.authorName || "创作者",
          authorBio: c.authorBio || "",
          avatarImg: this._avatarImg,
        });
        const bytes = await canvasToPngBytes(offscreen);
        pngList.push({ name: `card_${String(i + 1).padStart(2, "0")}.png`, bytes });
      }
      const res = await wechat.pushNewspicDraft({
        title: this.docTitle,
        author: c.authorName || "创作者",
        content: this.xhsCaption,
        cardPngList: pngList,
        onProgress: setStatus,
      });
      if (this.selectedDocId) {
        const cur = c.publishStatus?.[this.selectedDocId] || {};
        if (!cur.wechat) store.toggleCreatorPublish(this.selectedDocId, "wechat");
      }
      bridge.notify(`已成功推送 ${res.imageCount} 张贴图至公众号「草稿箱 · 图片消息」✓`);
    } catch (err) {
      bridge.notify(err?.message || "推送公众号贴图失败", true);
    } finally {
      this.pushingStatus = "";
      if (this._host) this.render(this._host, { recentDocs: this._allDocs });
    }
  }

  async pushNewsArticleToWeChat() {
    const { wechat, actions, bridge, store } = this.ctx;
    if (this.pushingStatus) return;
    if (!wechat.isConfigured()) {
      bridge.notify("请先填写公众号 AppID 与 AppSecret（只需配置一次）");
      actions.openWeChatConfigModal();
      return;
    }
    await this.ensureAvatarLoaded();
    const c = this.getCreatorState();
    const setStatus = (msg) => {
      this.pushingStatus = msg;
      if (this._host) this.render(this._host, { recentDocs: this._allDocs });
    };
    try {
      setStatus("正在渲染 2.35:1 公众号封面与富文本...");
      const offscreen = document.createElement("canvas");
      renderWeChatCoverCanvas(offscreen, {
        title: this.docTitle,
        subtitle: this.coverSubtitle,
        kicker: this.coverKicker,
        ratio: "2.35:1",
        themeKey: c.themeKey || "ying-brand",
        authorName: c.authorName || "创作者",
        avatarImg: this._avatarImg,
      });
      const coverBytes = await canvasToPngBytes(offscreen);
      const html = renderWeChatHtml(this.docTitle, this.markdown, {
        themeKey: c.themeKey || "ying-brand",
        authorName: c.authorName || "创作者",
      });
      await wechat.pushNewsArticleDraft({
        title: this.docTitle,
        author: c.authorName || "创作者",
        digest: this.coverSubtitle,
        htmlContent: html,
        coverPngBytes: coverBytes,
        onProgress: setStatus,
      });
      if (this.selectedDocId) {
        const cur = c.publishStatus?.[this.selectedDocId] || {};
        if (!cur.wechat) store.toggleCreatorPublish(this.selectedDocId, "wechat");
      }
      bridge.notify("已成功推送长图文与封面至公众号草稿箱 ✓");
    } catch (err) {
      bridge.notify(err?.message || "推送公众号长图文失败", true);
    } finally {
      this.pushingStatus = "";
      if (this._host) this.render(this._host, { recentDocs: this._allDocs });
    }
  }

  render(container, { recentDocs = [] } = {}) {
    this._host = container;
    this._allDocs = recentDocs || [];
    this.ensureAvatarLoaded();

    const { store, bridge, notebooks } = this.ctx;
    const c = this.getCreatorState();
    const mode = c.outputMode || "xhs";
    const themeKey = c.themeKey || "ying-brand";

    container.innerHTML = "";
    const wrap = el("div", { className: "ch-cr-stage" });

    /* ===== 1. Top Studio Toolbar (Row 1: Modes & Push/Export | Row 2: 8 Editorial Palettes) ===== */
    const wxConfigured = this.ctx.wechat?.isConfigured();
    const primaryCta =
      mode === "xhs"
        ? el("button", {
            className: "ch-btn is-primary",
            type: "button",
            text: `📦 打包 ${this.cards.length} 张 PNG (.zip)`,
            onClick: () => this.downloadAllCardsZip(),
          })
        : mode === "wechat"
        ? el("button", {
            className: "ch-btn is-primary",
            type: "button",
            text: "📋 复制富文本",
            onClick: () => this.copyWeChatRichText(),
          })
        : el("button", {
            className: "ch-btn is-primary",
            type: "button",
            text: "⬇ 导出封面 PNG",
            onClick: () => this.downloadWeChatCover(),
          });

    const wxPushBtn =
      mode === "xhs"
        ? el("button", {
            className: "ch-btn ch-cr-wx-push-btn",
            type: "button",
            disabled: Boolean(this.pushingStatus),
            title: "将当前全部 3:4 卡片直接上传至微信公众号「草稿箱 · 贴图/图片消息 (newspic)」",
            text: this.pushingStatus ? "推送中..." : "推公众号贴图号",
            onClick: () => this.pushNewspicToWeChat(),
          })
        : mode === "wechat"
        ? el("button", {
            className: "ch-btn ch-cr-wx-push-btn",
            type: "button",
            disabled: Boolean(this.pushingStatus),
            title: "自动上传 2.35:1 封面与排版正文至微信公众号草稿箱 (news)",
            text: this.pushingStatus ? "推送中..." : "推公众号草稿箱",
            onClick: () => this.pushNewsArticleToWeChat(),
          })
        : mode === "cover"
        ? el("button", {
            className: "ch-btn ch-cr-wx-push-btn",
            type: "button",
            text: "复制封面图 (⌘V)",
            onClick: (e) => this.copyWeChatCoverImage(e.currentTarget),
          })
        : null;

    wrap.appendChild(
      el("div", { className: "ch-card ch-cr-toolbar-stack" }, [
        el("div", { className: "ch-cr-toolbar-row" }, [
          el("div", { className: "ch-cr-mode-tabs" }, [
            ["xhs", "贴图卡片 (小红书 / 公众号)"],
            ["wechat", "公众号排版"],
            ["cover", "公众号封面"],
          ].map(([k, lbl]) =>
            el("button", {
              className: `ch-cr-mode-tab ${mode === k ? "is-active" : ""}`,
              type: "button",
              text: lbl,
              onClick: () => store.updateCreatorSettings({ outputMode: k }),
            })
          )),

          el("div", { className: "ch-cr-toolbar-right" }, [
            el("button", {
              className: "ch-btn is-sm ch-cr-wx-cfg-btn",
              type: "button",
              title: wxConfigured ? "公众号直推已配置（点击管理 AppID/Secret）" : "配置公众号 AppID/Secret 以开通草稿箱一键直推",
              onClick: () => this.ctx.actions.openWeChatConfigModal(),
            }, [
              el("span", { className: `ch-wx-dot ${wxConfigured ? "is-ok" : ""}` }),
              el("span", { text: wxConfigured ? "公众号已连" : "公众号配置" }),
            ]),
            mode === "xhs"
              ? el("button", {
                  className: "ch-btn is-sm ch-cr-ai-btn",
                  type: "button",
                  disabled: this.aiLoading,
                  onClick: () => this.runAiAdapt(),
                }, [
                  el("span", { className: "ch-btn-icon-xs", html: ICONS.sparkles }),
                  el("span", { text: this.aiLoading ? "AI 改写中..." : "AI 改写贴图" }),
                ])
              : null,
            wxPushBtn,
            primaryCta,
          ]),
        ]),

        el("div", { className: "ch-cr-palette-strip", "aria-label": "贴图与排版配色方案" }, [
          el("span", { className: "ch-cr-palette-lbl", text: "配色" }),
          ...Object.values(CREATOR_THEMES).map((th) =>
            el("button", {
              className: `ch-cr-theme-pill ${themeKey === th.key ? "is-active" : ""}`,
              type: "button",
              title: th.desc,
              onClick: () => store.updateCreatorSettings({ themeKey: th.key }),
            }, [
              el("span", {
                className: "ch-cr-theme-dot",
                style: { background: `linear-gradient(135deg, ${th.bg} 50%, ${th.accent} 50%)`, borderColor: th.coverBorder },
              }),
              el("span", { text: th.label }),
            ])
          ),
        ]),

        this.pushingStatus
          ? el("div", { className: "ch-cr-push-banner", text: this.pushingStatus })
          : null,
      ])
    );

    /* ===== 2. Split Studio Grid (Left Source + Right Live Preview) ===== */
    const split = el("div", { className: "ch-cr-split" });

    /* --- Left Pane: SiYuan Source Picker + Title + Markdown + Caption --- */
    const leftPane = el("section", { className: "ch-card ch-cr-source-pane" });

    // SiYuan Document Import Bar
    const filteredDocs = this.notebookFilter === "all"
      ? this._allDocs
      : this._allDocs.filter((d) => d.box === this.notebookFilter);
    const pubStatus = this.selectedDocId ? (c.publishStatus?.[this.selectedDocId] || {}) : {};

    leftPane.appendChild(
      el("div", { className: "ch-cr-src-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: "思源笔记素材" }),
        ]),
        el("div", { className: "ch-cr-src-acts" }, [
          this.selectedDocId
            ? el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                text: "打开原笔记 ↗",
                onClick: () => bridge.openDoc(this.selectedDocId),
              })
            : null,
          el("button", {
            className: "ch-mini-text-btn",
            type: "button",
            text: this.brandDrawerOpen ? "收起署名" : "署名与头像",
            onClick: () => {
              this.brandDrawerOpen = !this.brandDrawerOpen;
              this.render(container, { recentDocs: this._allDocs });
            },
          }),
        ]),
      ])
    );

    leftPane.appendChild(
      el("div", { className: "ch-cr-doc-picker" }, [
        el("select", {
          className: "ch-input ch-cr-nb-sel",
          "aria-label": "按笔记本筛选",
          onChange: (e) => {
            this.notebookFilter = e.target.value;
            this.render(container, { recentDocs: this._allDocs });
          },
        }, [
          el("option", { value: "all", text: "全部本子", selected: this.notebookFilter === "all" }),
          ...(notebooks || []).map((nb) => el("option", { value: nb.id, text: nb.name, selected: this.notebookFilter === nb.id })),
        ]),
        el("select", {
          className: "ch-input ch-cr-doc-sel",
          "aria-label": "选择思源笔记",
          onChange: (e) => {
            if (e.target.value) this.loadSiYuanDoc(e.target.value);
          },
        }, [
          el("option", { value: "", text: "从思源笔记一键导入文章...", selected: !this.selectedDocId }),
          ...filteredDocs.map((d) =>
            el("option", {
              value: d.id,
              text: `${d.content}${d.notebookName ? ` (${d.notebookName})` : ""}`,
              selected: d.id === this.selectedDocId,
            })
          ),
        ]),
      ])
    );

    // Publish Status Tracker pills for linked doc
    if (this.selectedDocId) {
      leftPane.appendChild(
        el("div", { className: "ch-cr-pub-bar" }, [
          el("span", { className: "ch-cr-pub-lbl", text: "分发状态：" }),
          el("button", {
            className: `ch-cr-pub-chip ${pubStatus.wechat ? "is-done" : ""}`,
            type: "button",
            text: pubStatus.wechat ? "✓ 公众号已发" : "○ 公众号待发",
            onClick: () => store.toggleCreatorPublish(this.selectedDocId, "wechat"),
          }),
          el("button", {
            className: `ch-cr-pub-chip ${pubStatus.xhs ? "is-done" : ""}`,
            type: "button",
            text: pubStatus.xhs ? "✓ 小红书已发" : "○ 小红书待发",
            onClick: () => store.toggleCreatorPublish(this.selectedDocId, "xhs"),
          }),
        ])
      );
    }

    // Optional Brand Signature & Avatar Drawer
    if (this.brandDrawerOpen) {
      const avatarInput = el("input", {
        type: "file",
        accept: "image/*",
        style: { display: "none" },
        onChange: async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const url = await bridge.uploadWallpaperFile(file);
          store.updateCreatorSettings({ avatarUrl: url });
          bridge.notify("已更新创作者头像 ✓");
        },
      });
      leftPane.appendChild(
        el("div", { className: "ch-cr-brand-drawer" }, [
          el("div", { className: "ch-field-grid-2" }, [
            el("div", { className: "ch-field" }, [
              el("label", { text: "署名名称" }),
              el("input", {
                className: "ch-input",
                type: "text",
                value: c.authorName || "创作者",
                onInput: (e) => store.updateCreatorSettings({ authorName: e.target.value }),
              }),
            ]),
            el("div", { className: "ch-field" }, [
              el("label", { text: "一句话介绍" }),
              el("input", {
                className: "ch-input",
                type: "text",
                value: c.authorBio || "",
                onInput: (e) => store.updateCreatorSettings({ authorBio: e.target.value }),
              }),
            ]),
          ]),
          el("div", { className: "ch-cr-avatar-row" }, [
            el("img", {
              className: "ch-cr-avatar-thumb",
              src: c.avatarUrl || DEFAULT_YING_AVATAR_URL,
              alt: c.authorName || "创作者",
            }),
            el("button", { className: "ch-btn is-sm", type: "button", text: "上传自定义头像...", onClick: () => avatarInput.click() }),
            c.avatarUrl
              ? el("button", {
                  className: "ch-mini-text-btn",
                  type: "button",
                  text: "恢复默认头像",
                  onClick: () => store.updateCreatorSettings({ avatarUrl: "" }),
                })
              : el("span", { className: "ch-hint-text", text: "当前使用内置极简默认头像，可上传个人头像自动带入贴图与封面" }),
            avatarInput,
          ]),
        ])
      );
    }

    // Editable Title
    leftPane.appendChild(
      el("div", { className: "ch-field" }, [
        el("label", { text: "标题（用【关键词】包住可自动高亮为靛蓝封面色块）" }),
        el("input", {
          className: "ch-input",
          type: "text",
          value: this.docTitle,
          onInput: (e) => {
            this.docTitle = e.target.value;
            this.schedulePreviewRefresh();
          },
        }),
      ])
    );

    // Markdown Body Editor
    const mdArea = el("textarea", {
      className: "ch-textarea ch-cr-md-editor",
      rows: mode === "xhs" ? 11 : 16,
      placeholder: "在此粘贴或直接编辑思源 Markdown 正文；输入 --- 可手动切分小红书卡片...",
      value: this.markdown,
      onInput: (e) => {
        this.markdown = e.target.value;
        this.schedulePreviewRefresh();
      },
    });

    leftPane.appendChild(
      el("div", { className: "ch-field ch-cr-md-field" }, [
        el("div", { className: "ch-cr-md-head" }, [
          el("label", { text: "正文 Markdown（自动清理思源块属性）" }),
          el("button", {
            className: "ch-mini-text-btn",
            type: "button",
            text: "+ 插入分页 ---",
            onClick: () => {
              const pos = mdArea.selectionStart ?? this.markdown.length;
              this.markdown = `${this.markdown.slice(0, pos)}\n\n---\n\n${this.markdown.slice(pos)}`;
              mdArea.value = this.markdown;
              this.rebuildDeckFromMarkdown();
              this.paintPreviewPane();
            },
          }),
        ]),
        mdArea,
      ])
    );

    // Xiaohongshu Caption & Hashtags Box (shown in XHS mode)
    if (mode === "xhs") {
      leftPane.appendChild(
        el("div", { className: "ch-cr-caption-box" }, [
          el("div", { className: "ch-cr-md-head" }, [
            el("label", { text: "小红书发布配文与 #话题标签" }),
            el("button", {
              className: "ch-mini-text-btn is-accent",
              type: "button",
              text: "📋 复制配文",
              onClick: async () => {
                try {
                  await navigator.clipboard.writeText(this.xhsCaption);
                  bridge.notify("已复制小红书配文与标签 ✓");
                } catch {
                  bridge.notify("已选中配文，请按 Cmd+C 复制");
                }
              },
            }),
          ]),
          el("textarea", {
            className: "ch-textarea ch-cr-caption-input",
            rows: 5,
            value: this.xhsCaption,
            onInput: (e) => { this.xhsCaption = e.target.value; },
          }),
        ])
      );
    }

    split.appendChild(leftPane);

    /* --- Right Pane: Live Visual Output Preview --- */
    this.previewPaneEl = el("section", { className: "ch-card ch-cr-preview-pane" });
    this.paintPreviewPane();
    split.appendChild(this.previewPaneEl);

    wrap.appendChild(split);
    container.appendChild(wrap);
  }

  schedulePreviewRefresh() {
    clearTimeout(this._rebuildTimer);
    this._rebuildTimer = setTimeout(() => {
      this.rebuildDeckFromMarkdown();
      this.paintPreviewPane();
    }, 220);
  }

  paintPreviewPane() {
    if (!this.previewPaneEl) return;
    const { store } = this.ctx;
    const c = this.getCreatorState();
    const mode = c.outputMode || "xhs";
    const themeKey = c.themeKey || "ying-brand";

    this.previewPaneEl.innerHTML = "";

    /* ===== MODE A: Xiaohongshu 3:4 Cards Gallery + Inline Card Tweaker ===== */
    if (mode === "xhs") {
      const curCard = this.cards[this.activeCardIdx] || this.cards[0];

      this.previewPaneEl.appendChild(
        el("div", { className: "ch-cr-pv-head" }, [
          el("div", { className: "ch-card-title-group" }, [
            el("span", { className: "ch-card-accent-bar" }),
            el("span", { className: "ch-card-title", text: `贴图卡片预览 · ${this.cards.length} 张 (1080×1440)` }),
          ]),
          el("div", { className: "ch-bento-head-acts" }, [
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              title: "把全部 PNG 直接存为免解压散图并打开访达目录，方便 ⌘A 一次拖入浏览器上传",
              text: "📂 访达直拖",
              onClick: () => this.exportCardsToDragFolder(),
            }),
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "+ 新增一页",
              onClick: () => {
                const insertAt = Math.max(1, this.cards.length - 1);
                this.cards.splice(insertAt, 0, {
                  id: `card-new-${Date.now()}`,
                  type: "content",
                  layout: "points",
                  badge: `PART ${String(insertAt).padStart(2, "0")}`,
                  heading: "补充干货要点",
                  subtitle: "",
                  bullets: ["在这里补充本页的核心论点或操作步骤"],
                  takeaway: "",
                });
                this.activeCardIdx = insertAt;
                this.paintPreviewPane();
              },
            }),
            el("button", {
              className: "ch-mini-text-btn is-accent",
              type: "button",
              text: "重新按正文分页",
              onClick: () => {
                this.rebuildDeckFromMarkdown();
                this.paintPreviewPane();
              },
            }),
          ]),
        ])
      );

      // Compact AI Focus & Angle Bar (controls what key points AI extracts without clutter!)
      this.previewPaneEl.appendChild(
        el("div", { className: "ch-cr-ai-focus-bar" }, [
          el("div", { className: "ch-cr-angle-pills" }, XHS_REWRITE_ANGLES.map((ang) =>
            el("button", {
              className: `ch-cr-angle-pill ${this.aiAngle === ang.key ? "is-active" : ""}`,
              type: "button",
              title: ang.desc,
              text: ang.label,
              onClick: () => {
                this.aiAngle = ang.key;
                this.paintPreviewPane();
              },
            })
          )),
          el("input", {
            className: "ch-input ch-cr-focus-inp",
            type: "text",
            placeholder: "可选：告诉 AI 这篇重点讲什么（如「重点讲清核心原理和 3 个避坑点，保留原文案例」）回车改写",
            value: this.aiFocusNote,
            onInput: (e) => { this.aiFocusNote = e.target.value; },
            onKeydown: (e) => { if (e.key === "Enter" && !e.isComposing) this.runAiAdapt(); },
          }),
          el("button", {
            className: "ch-mini-text-btn ch-cr-focus-go",
            type: "button",
            disabled: this.aiLoading,
            title: "复杂/长文推荐：先让 AI 通读全文析出重点大纲，勾选并微调每页重点后再成图",
            text: this.aiLoading ? "解析中..." : "📋 先析大纲",
            onClick: () => this.runAiOutlineAnalyze(),
          }),
          el("button", {
            className: "ch-mini-text-btn is-accent ch-cr-focus-go",
            type: "button",
            disabled: this.aiLoading,
            text: this.aiLoading ? "提炼中..." : "按重点改写",
            onClick: () => this.runAiAdapt(),
          }),
        ])
      );

      // Live Two-Stage Progress Banner (shows exact stage on complex/long notes!)
      if (this.aiLoading && this.aiProgressMsg) {
        this.previewPaneEl.appendChild(
          el("div", { className: "ch-cr-ai-progress", text: this.aiProgressMsg })
        );
      }

      // Interactive Outline Workbench (expandable for complex/long notes!)
      if (this.aiOutline && this.outlinePanelOpen) {
        const out = this.aiOutline;
        const secs = out.sections || [];
        const keptCount = secs.filter((s) => s.keep !== false).length;
        const statsParts = [];
        if (this.aiPreparedStats?.rawChars) statsParts.push(`原文 ${this.aiPreparedStats.rawChars} 字`);
        if (this.aiPreparedStats?.sectionCount) statsParts.push(`${this.aiPreparedStats.sectionCount} 章节`);
        if (this.aiPreparedStats?.tableCount) statsParts.push(`${this.aiPreparedStats.tableCount} 表格`);
        if (this.aiPreparedStats?.compactedCodeBlocks) statsParts.push(`压缩 ${this.aiPreparedStats.compactedCodeBlocks} 段代码`);

        this.previewPaneEl.appendChild(
          el("div", { className: "ch-cr-outline-panel" }, [
            el("div", { className: "ch-cr-outline-head" }, [
              el("div", { className: "ch-cr-outline-title-row" }, [
                el("span", { className: "ch-cr-thesis-tag", text: `重点大纲 · ${out.articleType || "深度拆解"}` }),
                statsParts.length ? el("span", { className: "ch-cr-outline-stats", text: statsParts.join(" · ") }) : null,
              ]),
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                text: "收起大纲",
                onClick: () => {
                  this.outlinePanelOpen = false;
                  this.paintPreviewPane();
                },
              }),
            ]),
            el("input", {
              className: "ch-input",
              type: "text",
              placeholder: "全文一句话核心主线（决定全套卡片的叙事焦点）",
              value: out.articleThesis || "",
              onInput: (e) => {
                out.articleThesis = e.target.value;
                this.aiThesis = e.target.value;
              },
            }),
            el("div", { className: "ch-cr-outline-list" }, secs.map((sec, sIdx) =>
              el("div", { className: `ch-cr-outline-row ${sec.keep === false ? "is-skipped" : ""}` }, [
                el("input", {
                  className: "ch-cr-outline-chk",
                  type: "checkbox",
                  checked: sec.keep !== false,
                  title: "勾选则生成此页，取消勾选则跳过",
                  onChange: (e) => {
                    sec.keep = e.target.checked;
                    this.paintPreviewPane();
                  },
                }),
                el("div", { className: "ch-cr-outline-fields" }, [
                  el("div", { className: "ch-cr-outline-top" }, [
                    el("input", {
                      className: "ch-input ch-cr-outline-role",
                      type: "text",
                      placeholder: "标签",
                      value: sec.role || "",
                      onInput: (e) => { sec.role = e.target.value; },
                    }),
                    el("input", {
                      className: "ch-input",
                      type: "text",
                      placeholder: "这一页的核心结论标题",
                      value: sec.title || "",
                      onInput: (e) => { sec.title = e.target.value; },
                    }),
                    el("select", {
                      className: "ch-input ch-cr-outline-layout",
                      onChange: (e) => { sec.preferLayout = e.target.value; },
                    }, XHS_LAYOUT_OPTIONS.map((opt) =>
                      el("option", { value: opt.key, text: opt.label, selected: (sec.preferLayout || "points") === opt.key })
                    )),
                  ]),
                  el("input", {
                    className: "ch-input ch-cr-outline-facts",
                    type: "text",
                    placeholder: "本页必须保留的原文硬事实/数字/原话（用「；」分隔）",
                    value: (sec.keyFacts || []).join("；"),
                    onInput: (e) => {
                      sec.keyFacts = e.target.value.split(/[；;]/).map((x) => x.trim()).filter(Boolean);
                    },
                  }),
                ]),
                el("div", { className: "ch-cr-outline-row-acts" }, [
                  sIdx > 0
                    ? el("button", {
                        className: "ch-mini-text-btn",
                        type: "button",
                        text: "↑",
                        title: "上移",
                        onClick: () => {
                          [secs[sIdx - 1], secs[sIdx]] = [secs[sIdx], secs[sIdx - 1]];
                          this.paintPreviewPane();
                        },
                      })
                    : null,
                  sIdx < secs.length - 1
                    ? el("button", {
                        className: "ch-mini-text-btn",
                        type: "button",
                        text: "↓",
                        title: "下移",
                        onClick: () => {
                          [secs[sIdx + 1], secs[sIdx]] = [secs[sIdx], secs[sIdx + 1]];
                          this.paintPreviewPane();
                        },
                      })
                    : null,
                ]),
              ])
            )),
            out.dropNoise?.length
              ? el("div", {
                  className: "ch-cr-outline-noise",
                  text: `已自动过滤噪音：${out.dropNoise.join(" · ")}`,
                })
              : null,
            el("div", { className: "ch-cr-outline-foot" }, [
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                text: "+ 增加一页重点",
                onClick: () => {
                  secs.push({
                    id: `sec-${Date.now()}`,
                    keep: true,
                    role: "补充重点",
                    title: "补充本页核心结论",
                    lead: "",
                    keyFacts: [],
                    preferLayout: "points",
                    sourceRefs: [],
                  });
                  this.paintPreviewPane();
                },
              }),
              el("button", {
                className: "ch-btn is-primary is-sm",
                type: "button",
                disabled: this.aiLoading || keptCount === 0,
                text: this.aiLoading ? "正在按大纲成图..." : `✨ 按确认大纲生成贴图（已选 ${keptCount} 页）`,
                onClick: () => this.runAiAdapt({ useOutline: true }),
              }),
            ]),
          ])
        );
      }

      // AI-extracted Thesis & Non-Overlapping Slide Map strip (instant transparency on what focus AI picked!)
      if (this.aiThesis && !this.outlinePanelOpen) {
        this.previewPaneEl.appendChild(
          el("div", { className: "ch-cr-thesis-strip" }, [
            el("div", { className: "ch-cr-thesis-main" }, [
              el("span", { className: "ch-cr-thesis-tag", text: "AI 抓取主线" }),
              el("span", { className: "ch-cr-thesis-text", text: this.aiThesis }),
              this.aiOutline
                ? el("button", {
                    className: "ch-mini-text-btn",
                    type: "button",
                    text: `调整大纲 (${(this.aiOutline.sections || []).length}页)`,
                    onClick: () => {
                      this.outlinePanelOpen = true;
                      this.paintPreviewPane();
                    },
                  })
                : null,
            ]),
            this.aiSlidePlan?.length
              ? el("div", { className: "ch-cr-thesis-plan" }, this.aiSlidePlan.slice(0, 10).map((step, sIdx) =>
                  el("button", {
                    className: `ch-cr-plan-chip ${this.activeCardIdx === sIdx + 1 ? "is-active" : ""}`,
                    type: "button",
                    text: step,
                    onClick: () => {
                      if (sIdx + 1 < this.cards.length) {
                        this.activeCardIdx = sIdx + 1;
                        this.paintPreviewPane();
                      }
                    },
                  })
                ))
              : null,
          ])
        );
      }

      // Inline Active Card Quick Tweaker
      if (curCard) {
        const isContent = curCard.type === "content";
        const editorBar = el("div", { className: "ch-cr-card-editor" }, [
          el("div", { className: "ch-cr-ce-top" }, [
            el("span", {
              className: "ch-cr-ce-tag",
              text: `精修 P${this.activeCardIdx + 1}/${this.cards.length} · ${curCard.type === "cover" ? "封面" : curCard.type === "outro" ? "尾页" : "内容页"}`,
            }),
            isContent
              ? el("div", { className: "ch-cr-layout-row" }, XHS_LAYOUT_OPTIONS.map((opt) =>
                  el("button", {
                    className: `ch-cr-layout-chip ${curCard.layout === opt.key ? "is-active" : ""}`,
                    type: "button",
                    text: opt.label,
                    onClick: () => {
                      curCard.layout = opt.key;
                      if (opt.key === "table" && !curCard.tableData?.headers?.length) {
                        const rows = (curCard.bullets || []).map((b, i) => {
                          const m = b.match(/^([^：:]{2,18})[：:]\s*(.+)$/);
                          return m ? [m[1], m[2]] : [`要点 ${i + 1}`, b];
                        });
                        curCard.tableData = {
                          headers: ["维度", "核心说明"],
                          rows: rows.length ? rows : [["项目 A", "填写对比说明"], ["项目 B", "填写对比说明"]],
                        };
                      }
                      this.paintPreviewPane();
                    },
                  })
                ))
              : null,
            el("div", { className: "ch-cr-ce-acts" }, [
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                disabled: this.cardAiLoading,
                title: "结合全文与上方重点要求，只重写当前这一页（不影响其他已满意的卡片）",
                text: this.cardAiLoading ? "重写中..." : "✨ AI 重写此页",
                onClick: () => this.runSingleCardAiRewrite(this.activeCardIdx),
              }),
              el("button", {
                className: "ch-mini-text-btn",
                type: "button",
                title: "点击放大查看当前页高清大图（支持 ← / → 翻页）",
                text: "放大预览",
                onClick: () => this.openImageLightbox({ kind: "card", index: this.activeCardIdx }),
              }),
              el("button", {
                className: "ch-mini-text-btn is-accent",
                type: "button",
                text: "复制本页图",
                onClick: (e) => this.copySingleCardImage(this.activeCardIdx, e.currentTarget),
              }),
              isContent && this.cards.length > 3
                ? el("button", {
                    className: "ch-mini-text-btn is-warn",
                    type: "button",
                    text: "删除此页",
                    onClick: () => {
                      this.cards.splice(this.activeCardIdx, 1);
                      this.activeCardIdx = Math.max(0, this.activeCardIdx - 1);
                      this.paintPreviewPane();
                    },
                  })
                : null,
            ]),
          ]),
          el("div", { className: "ch-field-grid-2" }, [
            el("input", {
              className: "ch-input",
              type: "text",
              placeholder: curCard.type === "cover" ? "封面主标题（【关键词】自动高亮）" : "本页主标题（带核心结论）",
              value: curCard.heading || "",
              onInput: (e) => {
                curCard.heading = e.target.value;
                this.repaintSingleCanvas(this.activeCardIdx);
              },
            }),
            el("input", {
              className: "ch-input",
              type: "text",
              placeholder: curCard.type === "cover" ? "封面副标题" : "底部一句话提醒 / 金句（可选）",
              value: curCard.type === "cover" ? (curCard.subtitle || "") : (curCard.takeaway || ""),
              onInput: (e) => {
                if (curCard.type === "cover") curCard.subtitle = e.target.value;
                else curCard.takeaway = e.target.value;
                this.repaintSingleCanvas(this.activeCardIdx);
              },
            }),
          ]),
          isContent
            ? el("input", {
                className: "ch-input ch-cr-lead-inp",
                type: "text",
                placeholder: "本页核心结论句（1 句话点透这页重点，紧跟标题下方显示，可选）",
                value: curCard.subtitle || "",
                onInput: (e) => {
                  curCard.subtitle = e.target.value;
                  this.repaintSingleCanvas(this.activeCardIdx);
                },
              })
            : null,
          isContent && curCard.layout === "table"
            ? el("textarea", {
                className: "ch-textarea ch-cr-ce-bullets ch-cr-table-edit",
                rows: 4,
                placeholder: "第一行为表头，每行用 | 分隔列（例如：方案 | 优势 | 适用场景）",
                value: tableDataToPipeText(curCard.tableData),
                onInput: (e) => {
                  curCard.tableData = parsePipeTextToTable(e.target.value);
                  this.repaintSingleCanvas(this.activeCardIdx);
                },
              })
            : isContent
            ? el("textarea", {
                className: "ch-textarea ch-cr-ce-bullets",
                rows: 3,
                placeholder: "每行一条要点（支持「短词：解释」自动加粗前缀）",
                value: (curCard.bullets || []).join("\n"),
                onInput: (e) => {
                  curCard.bullets = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean);
                  this.repaintSingleCanvas(this.activeCardIdx);
                },
              })
            : curCard.type === "cover"
            ? el("textarea", {
                className: "ch-textarea ch-cr-ce-bullets",
                rows: 2,
                placeholder: "封面看点速览（每行 1 条，最多 2 条，直接显示在封面导读块里）",
                value: (curCard.bullets || []).join("\n"),
                onInput: (e) => {
                  curCard.bullets = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 2);
                  curCard.takeaway = curCard.bullets.join(" · ");
                  this.repaintSingleCanvas(this.activeCardIdx);
                },
              })
            : null,
        ]);
        this.previewPaneEl.appendChild(editorBar);
      }

      // Live WYSIWYG Draggable PNG Image Grid (real <img> so native drag & copy work smoothly!)
      const grid = el("div", { className: "ch-cr-cards-grid" });
      this._cardRenderCache.clear();
      this.cards.forEach((card, idx) => {
        const rendered = this.renderCardOffscreen(idx);
        const imgNode = el("img", {
          className: "ch-cr-card-img",
          src: rendered.dataUrl,
          alt: rendered.filename,
          title: "点击放大查看高清大图 · 按住可直接拖出图片",
          "data-card-idx": String(idx),
          onClick: (e) => {
            e.stopPropagation();
            if (this.activeCardIdx !== idx) {
              this.activeCardIdx = idx;
              this.paintPreviewPane();
            }
            this.openImageLightbox({ kind: "card", index: idx });
          },
        });
        attachNativeImageDrag(imgNode, () => this._cardRenderCache.get(idx));

        const wasCopied = this.copiedCardKeys.has(card.id || String(idx));
        const baseLbl = `P${idx + 1} · ${card.type === "cover" ? "封面" : card.type === "outro" ? "尾页" : (XHS_LAYOUT_OPTIONS.find((o) => o.key === card.layout)?.label || "内容")}`;

        const tile = el("div", {
          className: `ch-cr-card-tile ${idx === this.activeCardIdx ? "is-selected" : ""}`,
          "data-card-idx": String(idx),
          onClick: () => {
            this.activeCardIdx = idx;
            this.paintPreviewPane();
          },
        }, [
          el("div", { className: "ch-cr-canvas-frame" }, [
            imgNode,
            el("span", { className: "ch-cr-drag-pill", text: "点击放大 · 按住拖出" }),
          ]),
          el("div", { className: "ch-cr-tile-foot" }, [
            el("span", {
              className: `ch-cr-tile-lbl ${wasCopied ? "is-copied" : ""}`,
              text: wasCopied ? `${baseLbl} ✓` : baseLbl,
            }),
            el("div", { className: "ch-cr-tile-acts" }, [
              el("button", {
                className: "ch-mini-text-btn is-accent ch-cr-copy-img-btn",
                type: "button",
                title: "一键复制 1080×1440 高清 PNG 到剪贴板（去浏览器 / 微信按 ⌘V 粘贴）",
                text: "复制图",
                onClick: (e) => {
                  e.stopPropagation();
                  this.copySingleCardImage(idx, e.currentTarget);
                },
              }),
              el("button", {
                className: "ch-mini-text-btn ch-cr-dl-icon-btn",
                type: "button",
                title: "下载单张 PNG",
                text: "⬇",
                onClick: (e) => {
                  e.stopPropagation();
                  this.downloadSingleCard(idx);
                },
              }),
            ]),
          ]),
        ]);
        grid.appendChild(tile);
      });
      this.previewPaneEl.appendChild(grid);
      return;
    }

    /* ===== MODE B: WeChat Official Account Rich-Text Preview ===== */
    if (mode === "wechat") {
      const html = renderWeChatHtml(this.docTitle, this.markdown, {
        themeKey,
        authorName: c.authorName || "创作者",
      });
      const charCount = cleanSiYuanMarkdown(this.markdown).replace(/\s+/g, "").length;
      const readMin = Math.max(1, Math.round(charCount / 420));

      this.previewPaneEl.appendChild(
        el("div", { className: "ch-cr-pv-head" }, [
          el("div", { className: "ch-card-title-group" }, [
            el("span", { className: "ch-card-accent-bar" }),
            el("span", { className: "ch-card-title", text: "公众号排版实时预览" }),
            el("span", { className: "ch-card-count", text: `约 ${charCount} 字 · 阅读 ${readMin} 分钟` }),
          ]),
          el("div", { className: "ch-bento-head-acts" }, [
            el("button", {
              className: "ch-mini-text-btn",
              type: "button",
              text: "复制 HTML 源码",
              onClick: async () => {
                try {
                  await navigator.clipboard.writeText(html);
                  this.ctx.bridge.notify("已复制内联 HTML 源码 ✓");
                } catch {
                  this.ctx.bridge.notify("复制失败", true);
                }
              },
            }),
            el("button", {
              className: "ch-mini-text-btn is-accent",
              type: "button",
              text: "📋 复制富文本",
              onClick: () => this.copyWeChatRichText(),
            }),
          ]),
        ])
      );

      this.previewPaneEl.appendChild(
        el("div", { className: "ch-cr-wx-shell" }, [
          el("div", { className: "ch-cr-wx-article", html }),
        ])
      );
      return;
    }

    /* ===== MODE C: WeChat Cover PNG Generator (2.35:1 / 1:1) ===== */
    const ratio = c.coverRatio || "2.35:1";
    this.previewPaneEl.appendChild(
      el("div", { className: "ch-cr-pv-head" }, [
        el("div", { className: "ch-card-title-group" }, [
          el("span", { className: "ch-card-accent-bar" }),
          el("span", { className: "ch-card-title", text: "公众号封面图生成器" }),
        ]),
        el("div", { className: "ch-view-switch" }, [
          ["2.35:1", "头条横版 2.35:1 (1800×766)"],
          ["1:1", "次条方图 1:1 (1080×1080)"],
        ].map(([rKey, lbl]) =>
          el("button", {
            className: `ch-view-switch-btn ${ratio === rKey ? "is-active" : ""}`,
            type: "button",
            text: lbl,
            onClick: () => store.updateCreatorSettings({ coverRatio: rKey }),
          })
        )),
      ])
    );

    const coverCanvas = document.createElement("canvas");
    const coverImg = el("img", {
      className: `ch-cr-cover-canvas ch-cr-cover-img ${ratio === "1:1" ? "is-square" : ""}`,
      alt: "公众号封面预览",
      title: "点击放大查看高清封面 · 按住可直接拖出图片",
      onClick: () => this.openImageLightbox({ kind: "cover" }),
    });
    const paintCover = () => {
      renderWeChatCoverCanvas(coverCanvas, {
        title: this.docTitle,
        subtitle: this.coverSubtitle,
        kicker: this.coverKicker,
        ratio,
        themeKey,
        authorName: c.authorName || "创作者",
        avatarImg: this._avatarImg,
      });
      this._coverDataUrl = coverCanvas.toDataURL("image/png");
      const safeTitle = (this.docTitle || "公众号封面").replace(/[\\/:*?"<>|【】\s]+/g, "_").slice(0, 18);
      this._coverFilename = `${safeTitle}_${ratio === "1:1" ? "1x1" : "2.35x1"}.png`;
      coverImg.src = this._coverDataUrl;
    };
    paintCover();
    attachNativeImageDrag(coverImg, () => ({ filename: this._coverFilename, dataUrl: this._coverDataUrl }));

    this.previewPaneEl.appendChild(
      el("div", { className: "ch-cr-cover-controls" }, [
        el("div", { className: "ch-field" }, [
          el("label", { text: "左上角栏目短签" }),
          el("input", {
            className: "ch-input",
            type: "text",
            value: this.coverKicker,
            onInput: (e) => { this.coverKicker = e.target.value; paintCover(); },
          }),
        ]),
        el("div", { className: "ch-field" }, [
          el("label", { text: "封面副标题" }),
          el("input", {
            className: "ch-input",
            type: "text",
            value: this.coverSubtitle,
            onInput: (e) => { this.coverSubtitle = e.target.value; paintCover(); },
          }),
        ]),
      ])
    );

    this.previewPaneEl.appendChild(
      el("div", { className: "ch-cr-cover-stage" }, [
        el("div", { className: "ch-cr-cover-wrap" }, [
          coverImg,
          el("span", { className: "ch-cr-drag-pill", text: "点击放大 · 按住拖出封面" }),
        ]),
      ])
    );
  }

  closeImageLightbox() {
    if (this._lightboxKeyHandler) {
      window.removeEventListener("keydown", this._lightboxKeyHandler);
      this._lightboxKeyHandler = null;
    }
    if (this._lightboxEl) {
      this._lightboxEl.remove();
      this._lightboxEl = null;
    }
    this._lightboxZoom100 = false;
  }

  openImageLightbox({ kind = "card", index = 0 } = {}) {
    this.closeImageLightbox();
    const mountRoot = this._host?.closest(".ch-root") || this._host || document.body;
    let curIdx = Math.max(0, Math.min(index, Math.max(0, this.cards.length - 1)));
    this._lightboxZoom100 = false;

    const backdrop = el("div", {
      className: "ch-cr-lightbox-backdrop",
      onClick: (e) => {
        if (e.target === backdrop) this.closeImageLightbox();
      },
    });
    this._lightboxEl = backdrop;

    const paintLightbox = () => {
      backdrop.innerHTML = "";
      const isCard = kind === "card";
      let dataUrl = "";
      let filename = "";
      let titleText = "";
      let dimText = "";

      if (isCard) {
        const rendered = this._cardRenderCache.get(curIdx) || this.renderCardOffscreen(curIdx);
        if (!rendered) { this.closeImageLightbox(); return; }
        dataUrl = rendered.dataUrl;
        filename = rendered.filename;
        const card = this.cards[curIdx];
        const typeLbl = card?.type === "cover"
          ? "封面"
          : card?.type === "outro"
            ? "尾页"
            : (XHS_LAYOUT_OPTIONS.find((o) => o.key === card?.layout)?.label || "内容");
        titleText = `P${curIdx + 1} / ${this.cards.length} · ${typeLbl}`;
        dimText = "1080 × 1440";
      } else {
        const ratio = this.getCreatorState().coverRatio || "2.35:1";
        dataUrl = this._coverDataUrl;
        filename = this._coverFilename || "wechat_cover.png";
        titleText = `公众号封面 · ${ratio === "1:1" ? "次条方图 1:1" : "头条横版 2.35:1"}`;
        dimText = ratio === "1:1" ? "1080 × 1080" : "1800 × 766";
      }

      const bigImg = el("img", {
        className: `ch-cr-lb-img ${this._lightboxZoom100 ? "is-actual" : ""}`,
        src: dataUrl,
        alt: filename,
        title: this._lightboxZoom100 ? "点击恢复适配屏幕（按住可拖出图片）" : "点击切换 100% 原图细节（按住可拖出图片）",
        onClick: (e) => {
          e.stopPropagation();
          this._lightboxZoom100 = !this._lightboxZoom100;
          paintLightbox();
        },
      });
      attachNativeImageDrag(bigImg, () => ({ filename, dataUrl }));

      const topBar = el("div", {
        className: "ch-cr-lb-topbar",
        onClick: (e) => e.stopPropagation(),
      }, [
        el("div", { className: "ch-cr-lb-title-group" }, [
          el("strong", { text: titleText }),
          el("span", { className: "ch-cr-lb-dim", text: dimText }),
        ]),
        el("div", { className: "ch-cr-lb-acts" }, [
          el("button", {
            className: `ch-cr-lb-btn ${this._lightboxZoom100 ? "is-active" : ""}`,
            type: "button",
            text: this._lightboxZoom100 ? "适配屏幕" : "100% 原图",
            onClick: () => {
              this._lightboxZoom100 = !this._lightboxZoom100;
              paintLightbox();
            },
          }),
          el("button", {
            className: "ch-cr-lb-btn is-primary",
            type: "button",
            text: "复制高清图 (⌘V)",
            onClick: async (e) => {
              const btn = e.currentTarget;
              if (isCard) {
                await this.copySingleCardImage(curIdx, btn);
              } else {
                await this.copyWeChatCoverImage(btn);
              }
            },
          }),
          el("button", {
            className: "ch-cr-lb-btn",
            type: "button",
            text: "下载 PNG",
            onClick: () => {
              if (isCard) this.downloadSingleCard(curIdx);
              else this.downloadWeChatCover();
            },
          }),
          isCard
            ? el("button", {
                className: "ch-cr-lb-btn",
                type: "button",
                text: "编辑此页",
                onClick: () => {
                  this.activeCardIdx = curIdx;
                  this.closeImageLightbox();
                  this.paintPreviewPane();
                  this.previewPaneEl?.querySelector(".ch-cr-card-editor input")?.focus();
                },
              })
            : null,
          el("button", {
            className: "ch-cr-lb-close",
            type: "button",
            title: "关闭预览 (Esc)",
            html: ICONS.close,
            onClick: () => this.closeImageLightbox(),
          }),
        ]),
      ]);

      const stageChildren = [];
      if (isCard && this.cards.length > 1) {
        stageChildren.push(
          el("button", {
            className: "ch-cr-lb-nav is-prev",
            type: "button",
            title: "上一张 (←)",
            html: ICONS.chevronLeft,
            onClick: (e) => {
              e.stopPropagation();
              curIdx = (curIdx - 1 + this.cards.length) % this.cards.length;
              this.activeCardIdx = curIdx;
              this._lightboxZoom100 = false;
              paintLightbox();
            },
          })
        );
      }

      stageChildren.push(
        el("div", {
          className: `ch-cr-lb-img-scroll ${this._lightboxZoom100 ? "is-actual" : ""}`,
          onClick: (e) => {
            if (e.target === e.currentTarget) this.closeImageLightbox();
          },
        }, [bigImg])
      );

      if (isCard && this.cards.length > 1) {
        stageChildren.push(
          el("button", {
            className: "ch-cr-lb-nav is-next",
            type: "button",
            title: "下一张 (→)",
            html: ICONS.chevronRight,
            onClick: (e) => {
              e.stopPropagation();
              curIdx = (curIdx + 1) % this.cards.length;
              this.activeCardIdx = curIdx;
              this._lightboxZoom100 = false;
              paintLightbox();
            },
          })
        );
      }

      const stage = el("div", {
        className: "ch-cr-lb-stage",
        onClick: (e) => {
          if (e.target === stage) this.closeImageLightbox();
        },
      }, stageChildren);

      const shellChildren = [topBar, stage];
      if (isCard && this.cards.length > 1) {
        shellChildren.push(
          el("div", {
            className: "ch-cr-lb-dots",
            onClick: (e) => e.stopPropagation(),
          }, this.cards.map((_, i) =>
            el("button", {
              className: `ch-cr-lb-dot ${i === curIdx ? "is-active" : ""}`,
              type: "button",
              text: `P${i + 1}`,
              onClick: () => {
                curIdx = i;
                this.activeCardIdx = curIdx;
                this._lightboxZoom100 = false;
                paintLightbox();
              },
            })
          ))
        );
      }

      backdrop.appendChild(el("div", { className: "ch-cr-lb-shell" }, shellChildren));
    };

    this._lightboxKeyHandler = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        this.closeImageLightbox();
      } else if (kind === "card" && this.cards.length > 1 && e.key === "ArrowLeft") {
        e.preventDefault();
        curIdx = (curIdx - 1 + this.cards.length) % this.cards.length;
        this.activeCardIdx = curIdx;
        this._lightboxZoom100 = false;
        paintLightbox();
      } else if (kind === "card" && this.cards.length > 1 && e.key === "ArrowRight") {
        e.preventDefault();
        curIdx = (curIdx + 1) % this.cards.length;
        this.activeCardIdx = curIdx;
        this._lightboxZoom100 = false;
        paintLightbox();
      }
    };
    window.addEventListener("keydown", this._lightboxKeyHandler);

    paintLightbox();
    mountRoot.appendChild(backdrop);
  }

  repaintSingleCanvas(idx) {
    if (!this.previewPaneEl) return;
    const imgNode = this.previewPaneEl.querySelector(`img[data-card-idx="${idx}"]`);
    const card = this.cards[idx];
    if (!imgNode || !card) return;
    const rendered = this.renderCardOffscreen(idx);
    if (rendered) {
      imgNode.src = rendered.dataUrl;
      imgNode.alt = rendered.filename;
    }
  }
}
