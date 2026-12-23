/* Local Zotero & Academic PDF Deep-Reading Bridge
   - In SiYuan Desktop (Electron): invokes bundled scripts/zotero_paper_bridge.py (read-only snapshot of ~/Zotero/zotero.sqlite + PyMuPDF figure cropping + Pillow pixel HEX palette + sentence mining)
   - Fallback: Zotero 7 Local Web API (http://127.0.0.1:23119/api/users/0/...) via SiYuan forwardProxy
   - Standalone Preview: realistic sample Zotero library + figure gallery items for zero-error preview & QA */

function getNodeRequire() {
  if (typeof window !== "undefined" && typeof window.require === "function") {
    return window.require;
  }
  return null;
}

function resolveBridgeScriptPath(req) {
  const path = req("path");
  const fs = req("fs");
  const os = req("os");
  const candidates = [];

  try {
    const dataDir = window?.siyuan?.config?.system?.dataDir;
    if (dataDir) {
      candidates.push(path.join(dataDir, "plugins", "siyuan-plugin-carrot-home", "scripts", "zotero_paper_bridge.py"));
    }
  } catch {}
  try {
    const wsDir = window?.siyuan?.config?.system?.workspaceDir;
    if (wsDir) {
      candidates.push(path.join(wsDir, "data", "plugins", "siyuan-plugin-carrot-home", "scripts", "zotero_paper_bridge.py"));
    }
  } catch {}

  const home = os.homedir();
  candidates.push(
    path.join(home, "Documents", "SiYuan-Workspace", "data", "plugins", "siyuan-plugin-carrot-home", "scripts", "zotero_paper_bridge.py"),
    path.join(home, "Documents", "GitHub", "siyuan-theme", "scripts", "zotero_paper_bridge.py")
  );

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

function resolvePythonBin(req) {
  const fs = req("fs");
  const candidates = [
    "/Library/Frameworks/Python.framework/Versions/3.13/bin/python3",
    "/Library/Frameworks/Python.framework/Versions/3.12/bin/python3",
    "/Library/Frameworks/Python.framework/Versions/3.11/bin/python3",
    "/opt/homebrew/bin/python3",
    "/usr/local/bin/python3",
    "/usr/bin/python3",
    "python3",
  ];
  for (const c of candidates) {
    if (c === "python3" || fs.existsSync(c)) return c;
  }
  return "python3";
}

function runPythonBridge(req, args, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    const cp = req("child_process");
    const scriptPath = resolveBridgeScriptPath(req);
    const fs = req("fs");
    if (!fs.existsSync(scriptPath)) {
      reject(new Error(`未找到 Zotero 解析脚本：${scriptPath}`));
      return;
    }
    const pyBin = resolvePythonBin(req);
    const env = {
      ...process.env,
      PATH: `/opt/homebrew/bin:/Library/Frameworks/Python.framework/Versions/3.13/bin:/usr/local/bin:/usr/bin:/bin:${process.env?.PATH || ""}`,
      PYTHONIOENCODING: "utf-8",
    };
    cp.execFile(
      pyBin,
      [scriptPath, ...args],
      { maxBuffer: 24 * 1024 * 1024, timeout: timeoutMs, env },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error((stderr || err.message || "Python 执行失败").trim().slice(0, 320)));
          return;
        }
        try {
          resolve(JSON.parse(stdout));
        } catch (parseErr) {
          reject(new Error(`解析 Zotero 输出失败：${String(stdout || "").slice(0, 160)}`));
        }
      }
    );
  });
}

function createPreviewZoteroData() {
  return {
    ok: true,
    mode: "preview",
    dataDir: "~/Zotero",
    totalItems: 508,
    pdfCount: 244,
    collections: [
      { key: "COL_FIN", name: "金融数字化与银行信贷", count: 86 },
      { key: "COL_EDU", name: "AI 赋能高等教育与教学", count: 64 },
      { key: "COL_METHOD", name: "因果推断与实证方法", count: 42 },
    ],
    items: [
      {
        key: "E85U6ZLQ",
        itemType: "journalArticle",
        title: "数字化对高等教育高质量发展的影响路径及演化趋势——基于扎根理论、定性比较分析和过程追踪的混合方法研究",
        authors: "刘紫玉 等",
        journal: "中国电化教育",
        year: "2025",
        doi: "",
        abstract: "随着人工智能、大数据等数字化技术对教育行业的渗透与融合，本文结合扎根理论、fsQCA 与过程追踪混合方法，系统揭示物理层面、事理层面与人理层面组态联动赋能高等教育高质量发展的演化机制。",
        tags: ["教育数字化", "混合研究", "fsQCA"],
        collectionKeys: ["COL_EDU", "COL_METHOD"],
        pdfPath: "/mock/zotero/EFHC5U69/paper1.pdf",
        hasPdf: true,
        annotations: [
          { text: "不同数字化因素对高等教育高质量发展的影响并不独立，它们通过组态效应联动。", comment: "核心理论假设，可借鉴用于讨论多维机制交互", page: "4", color: "#ffd400" },
        ],
        zoteroUri: "zotero://select/library/items/E85U6ZLQ",
      },
      {
        key: "ZOT_JFE24",
        itemType: "journalArticle",
        title: "Bank Digitalization, Information Frictions, and SME Credit Allocation",
        authors: "Chen, Li, & Zhang",
        journal: "Journal of Financial Economics",
        year: "2024",
        doi: "10.1016/j.jfineco.2024.103812",
        abstract: "Exploiting staggered fintech infrastructure rollouts as a quasi-natural experiment, we show that bank digitalization significantly mitigates soft-information frictions and shifts credit allocation toward underserved SMEs.",
        tags: ["Bank Digitalization", "Staggered DID", "SME Credit"],
        collectionKeys: ["COL_FIN", "COL_METHOD"],
        pdfPath: "/mock/zotero/JFE24/paper2.pdf",
        hasPdf: true,
        annotations: [],
        zoteroUri: "zotero://select/library/items/ZOT_JFE24",
      },
      {
        key: "YI2ERRAA",
        itemType: "journalArticle",
        title: "AI 赋能 CDIO + 混合式英语教学模式与实证研究——以理工科大学英语教学实践为例",
        authors: "吴少跃, 刘思雯",
        journal: "中国电化教育",
        year: "2026",
        doi: "",
        abstract: "面向高校课程数字化教学改革痛点，构建 AI 辅助 CDIO 混合教学闭环，并通过准实验对照验证其在高阶思维与课堂参与度上的显著提升效应。",
        tags: ["AI 教学", "混合式课程", "准实验"],
        collectionKeys: ["COL_EDU"],
        pdfPath: "/mock/zotero/YI2ERRAA/paper3.pdf",
        hasPdf: true,
        annotations: [],
        zoteroUri: "zotero://select/library/items/YI2ERRAA",
      },
      {
        key: "ZJF8SZI8",
        itemType: "journalArticle",
        title: "生成式人工智能何以赋能学生数字素养培育——基于信息科技课程的实证研究",
        authors: "王明 等",
        journal: "电化教育研究",
        year: "2025",
        doi: "",
        abstract: "基于信息科技课程实证样本，考察生成式人工智能介入课堂后对学生信息甄别、批判建构与协作创新维度的差异化促进机制。",
        tags: ["生成式 AI", "数字素养"],
        collectionKeys: ["COL_EDU"],
        pdfPath: "",
        hasPdf: false,
        annotations: [],
        zoteroUri: "zotero://select/library/items/ZJF8SZI8",
      },
    ],
  };
}

function buildPreviewSvgDataUrl(title, colors) {
  const [c1 = "#2F5D50", c2 = "#065279", c3 = "#D99B1E", c4 = "#8C5832"] = colors;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="440" viewBox="0 0 840 440">
    <rect width="840" height="440" fill="#ffffff"/>
    <text x="44" y="48" font-family="PingFang SC, Inter, sans-serif" font-size="18" font-weight="700" fill="#1f2329">${String(title || "Figure").replace(/[<>&"]/g, "")}</text>
    <line x1="68" y1="360" x2="780" y2="360" stroke="#d5d9e2" stroke-width="1.5"/>
    <line x1="68" y1="88" x2="68" y2="360" stroke="#d5d9e2" stroke-width="1.5"/>
    <rect x="120" y="210" width="64" height="150" rx="5" fill="${c1}"/>
    <rect x="200" y="158" width="64" height="202" rx="5" fill="${c2}"/>
    <rect x="330" y="182" width="64" height="178" rx="5" fill="${c1}"/>
    <rect x="410" y="118" width="64" height="242" rx="5" fill="${c2}"/>
    <rect x="540" y="148" width="64" height="212" rx="5" fill="${c3}"/>
    <rect x="620" y="102" width="64" height="258" rx="5" fill="${c4}"/>
    <path d="M152 204 L362 174 L572 138 L652 94" fill="none" stroke="${c3}" stroke-width="3" stroke-dasharray="6 4"/>
    <circle cx="152" cy="204" r="5" fill="${c3}"/>
    <circle cx="362" cy="174" r="5" fill="${c3}"/>
    <circle cx="572" cy="138" r="5" fill="${c3}"/>
    <circle cx="652" cy="94" r="5" fill="${c3}"/>
    <text x="155" y="388" font-family="Inter, sans-serif" font-size="13" fill="#64748b">t - 2</text>
    <text x="365" y="388" font-family="Inter, sans-serif" font-size="13" fill="#64748b">t = 0 (Policy)</text>
    <text x="580" y="388" font-family="Inter, sans-serif" font-size="13" fill="#64748b">t + 2</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export class ZoteroBridge {
  constructor(bridge, store) {
    this.bridge = bridge;
    this.store = store;
    this.cache = null;
  }

  getSettings() {
    return this.store.state.settings?.zotero || { dataDir: "", localApiUrl: "http://127.0.0.1:23119", maxFigs: 8 };
  }

  async listLibrary({ force = false, limit = 300 } = {}) {
    if (!force && this.cache?.ok) return this.cache;

    const req = getNodeRequire();
    const cfg = this.getSettings();

    // 1. SiYuan Desktop Electron -> direct read-only SQLite snapshot via bundled Python bridge
    if (req) {
      try {
        const args = ["list", "--limit", String(limit)];
        if (cfg.dataDir) args.push("--data-dir", cfg.dataDir);
        const res = await runPythonBridge(req, args, 25000);
        if (res && res.ok) {
          this.cache = { ...res, mode: "local-sqlite" };
          return this.cache;
        }
        return { ...(res || { ok: false, error: "读取 Zotero 数据库失败" }), mode: "local-sqlite" };
      } catch (err) {
        // Fall through to Zotero 7 Local HTTP API
        console.warn("[carrot-home] local Zotero sqlite fallback:", err.message);
      }
    }

    // 2. Zotero 7 Local HTTP API fallback (works when Zotero 7 is running & local API enabled)
    if (this.bridge.isSiYuan && cfg.localApiUrl) {
      try {
        const base = String(cfg.localApiUrl || "http://127.0.0.1:23119").replace(/\/+$/, "");
        const proxyRes = await this.bridge.post("/api/network/forwardProxy", {
          url: `${base}/api/users/0/items/top?limit=${Math.min(100, limit)}&format=json`,
          method: "GET",
          timeout: 6000,
          contentType: "application/json",
          headers: [{ "Zotero-API-Version": "3" }],
        });
        if (proxyRes?.status === 200 && proxyRes?.body) {
          const arr = JSON.parse(proxyRes.body);
          if (Array.isArray(arr)) {
            const items = arr
              .filter((x) => x?.data?.title && !["attachment", "note"].includes(x.data.itemType))
              .map((x) => ({
                key: x.key,
                itemType: x.data.itemType,
                title: x.data.title,
                authors: (x.data.creators || []).map((c) => c.name || `${c.lastName || ""} ${c.firstName || ""}`.trim()).filter(Boolean).slice(0, 5).join(", "),
                journal: x.data.publicationTitle || x.data.proceedingsTitle || x.data.bookTitle || "",
                year: String(x.data.date || "").match(/(19|20)\d{2}/)?.[0] || "",
                doi: x.data.DOI || "",
                abstract: x.data.abstractNote || "",
                tags: (x.data.tags || []).map((t) => t.tag).slice(0, 8),
                collectionKeys: x.data.collections || [],
                pdfPath: "",
                hasPdf: false,
                annotations: [],
                zoteroUri: `zotero://select/library/items/${x.key}`,
              }));
            this.cache = {
              ok: true,
              mode: "local-http",
              dataDir: base,
              totalItems: items.length,
              pdfCount: 0,
              collections: [],
              items,
            };
            return this.cache;
          }
        }
      } catch {
        // ignore
      }
    }

    // 3. Preview / Demo Mode fallback
    if (!this.bridge.isSiYuan) {
      this.cache = createPreviewZoteroData();
      return this.cache;
    }

    return {
      ok: false,
      mode: "none",
      error: "未能读取本地 Zotero（请确认本机已安装 Zotero 且数据目录位于 ~/Zotero，或在设置中手动指定 Zotero 目录）。",
      collections: [],
      items: [],
    };
  }

  async pickLocalPdf() {
    const req = getNodeRequire();
    if (req) {
      try {
        const electron = req("electron");
        const dialog = electron?.remote?.dialog || electron?.dialog;
        if (dialog?.showOpenDialog) {
          const picked = await dialog.showOpenDialog({
            title: "选择要精读并提取图表的论文 PDF",
            filters: [{ name: "PDF 论文", extensions: ["pdf"] }],
            properties: ["openFile"],
          });
          if (!picked.canceled && picked.filePaths?.[0]) {
            return picked.filePaths[0];
          }
          return "";
        }
      } catch {}
    }
    return "";
  }

  async extractPdfBundle(pdfPath, { paperTitle = "", maxFigs = 8 } = {}) {
    const req = getNodeRequire();
    if (req && pdfPath && !pdfPath.startsWith("/mock/")) {
      const os = req("os");
      const path = req("path");
      const fs = req("fs");
      const tmpOut = path.join(os.tmpdir(), `siyuan_paper_figs_${Date.now()}`);
      const res = await runPythonBridge(req, ["extract", "--pdf", pdfPath, "--out", tmpOut, "--max-figs", String(maxFigs)], 60000);
      if (!res?.ok) throw new Error(res?.error || "PDF 提取失败");

      // Upload extracted PNGs into SiYuan /assets/paper-figs/ + create preview dataUrls
      const slug = String(paperTitle || path.basename(pdfPath, ".pdf"))
        .replace(/[^\u4e00-\u9fffa-zA-Z0-9_-]+/g, "_")
        .slice(0, 28) || "paper";
      const enrichedFigures = [];
      for (let i = 0; i < (res.figures || []).length; i++) {
        const fig = res.figures[i];
        let dataUrl = "";
        let siyuanAssetPath = "";
        try {
          if (fig.filePath && fs.existsSync(fig.filePath)) {
            const buf = fs.readFileSync(fig.filePath);
            dataUrl = `data:image/png;base64,${buf.toString("base64")}`;
            const assetRel = `assets/paper-figs/${slug}_${Date.now()}_${i + 1}.png`;
            const uploaded = await this.uploadPngBufferToSiYuan(buf, assetRel);
            if (uploaded) siyuanAssetPath = uploaded;
          }
        } catch (err) {
          console.warn("[carrot-home] figure upload warning:", err.message);
        }
        enrichedFigures.push({
          ...fig,
          paperTitle,
          dataUrl,
          assetPath: siyuanAssetPath,
        });
      }
      try { fs.rmSync(tmpOut, { recursive: true, force: true }); } catch {}
      return { ...res, figures: enrichedFigures };
    }

    // Preview / Mock extraction for browser preview & QA testing
    const fig1Colors = ["#2F5D50", "#065279", "#D99B1E", "#8C5832"];
    const fig2Colors = ["#065279", "#4F73A8", "#B85A3A", "#64748B"];
    return {
      ok: true,
      pdfPath: pdfPath || "",
      pageCount: 14,
      charCount: 24800,
      textDigest: `${paperTitle}\n摘要：本文针对核心研究问题，采用多期双重差分与机制检验框架，系统识别关键因果路径并开展多维度异质性与稳健性检验。`,
      figures: [
        {
          id: "fig-1",
          page: 4,
          caption: `图 1  ${(paperTitle || "核心机制").slice(0, 22)}动态效应与趋势演进图`,
          fileName: "fig_01_p4.png",
          width: 840,
          height: 440,
          paperTitle,
          dataUrl: buildPreviewSvgDataUrl("Fig 1. Dynamic Treatment Effects & Parallel Trends", fig1Colors),
          assetPath: "",
          palette: [
            { hex: "#2F5D50", pct: 41.2, role: "Primary 主色" },
            { hex: "#065279", pct: 29.8, role: "Secondary 辅色" },
            { hex: "#D99B1E", pct: 18.4, role: "Accent 强调" },
            { hex: "#8C5832", pct: 10.6, role: "Support 辅助" },
          ],
        },
        {
          id: "fig-2",
          page: 8,
          caption: "图 2  分组异质性与传导机制贡献度分解",
          fileName: "fig_02_p8.png",
          width: 840,
          height: 440,
          paperTitle,
          dataUrl: buildPreviewSvgDataUrl("Fig 2. Mechanism Decomposition across Subgroups", fig2Colors),
          assetPath: "",
          palette: [
            { hex: "#065279", pct: 44.5, role: "Primary 主色" },
            { hex: "#4F73A8", pct: 26.3, role: "Secondary 辅色" },
            { hex: "#B85A3A", pct: 19.2, role: "Accent 强调" },
            { hex: "#64748B", pct: 10.0, role: "Support 辅助" },
          ],
        },
      ],
      phrases: [
        {
          category: "gap",
          categoryLabel: "文献评述与缺口切入",
          trigger: "区别于既有研究",
          sentence: "区别于既有研究仅从单一维度考察静态相关关系，本文进一步揭示了多维要素组态联动对高质量发展的作用机制。",
          template: "区别于既有研究仅从【单一维度】考察【静态现象】，本文进一步揭示了【核心变量】对【结果变量】的动态传导机制。",
        },
        {
          category: "method",
          categoryLabel: "识别策略与方法论证",
          trigger: "为缓解潜在内生性问题",
          sentence: "为缓解潜在内生性问题与遗漏变量偏误，本文以政策分批试点作为准自然实验，构建多期双重差分模型并辅以工具变量稳健检验。",
          template: "为缓解潜在内生性问题与遗漏变量偏误，本文以【外生冲击/试点】作为准自然实验，构建【识别模型】并辅以【稳健检验】。",
        },
        {
          category: "results",
          categoryLabel: "基准结果与置信表述",
          trigger: "基准回归结果表明",
          sentence: "基准回归结果表明，在控制双向固定效应与一系列时变协变量后，核心解释变量在 1% 水平上呈现统计与经济双重显著性。",
          template: "基准回归结果表明，在控制【固定效应】与【协变量】后，【核心变量】在【显著性水平】上呈现统计与经济双重显著性。",
        },
      ],
    };
  }

  async uploadPngBufferToSiYuan(buffer, assetRelPath) {
    if (!this.bridge.isSiYuan || typeof fetch === "undefined") return "";
    try {
      const form = new FormData();
      form.append("path", `/data/${assetRelPath}`);
      form.append("isDir", "false");
      form.append("file", new Blob([buffer], { type: "image/png" }), assetRelPath.split("/").pop());
      const res = await fetch("/api/file/putFile", { method: "POST", body: form });
      const json = await res.json();
      if (json && json.code === 0) return assetRelPath;
    } catch {
      // ignore
    }
    return "";
  }
}
