#!/usr/bin/env node
/* Zero-dependency ESM -> Single-file CommonJS bundler + SiYuan plugin deployer */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const MODULE_ORDER = [
  "src/utils/date.js",
  "src/utils/format.js",
  "src/utils/icons.js",
  "src/utils/default-avatar.js",
  "src/utils/dom.js",
  "src/siyuan-bridge.js",
  "src/grant-compliance.js",
  "src/proposal-engine.js",
  "src/accounting-engine.js",
  "src/store.js",
  "src/creator-engine.js",
  "src/wechat-publisher.js",
  "src/zotero-bridge.js",
  "src/ai-engine.js",
  "src/components/sticky-notes.js",
  "src/components/focus-dial.js",
  "src/components/left-cards.js",
  "src/components/notebook-shelf.js",
  "src/components/notebook-workspace.js",
  "src/components/sidebar.js",
  "src/components/header.js",
  "src/components/overview.js",
  "src/components/literature.js",
  "src/components/proposals.js",
  "src/components/grants.js",
  "src/components/receivables.js",
  "src/components/accounting.js",
  "src/components/tasks-workspace.js",
  "src/components/creator-studio.js",
  "src/components/modals.js",
  "src/workbench.js",
  "src/plugin-entry.js",
];

function stripModuleSyntax(code, relPath) {
  let out = code
    // Strip multi-line and single-line import statements
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^\s*export\s+(?=(const|let|var|function|async\s+function|class)\b)/gm, "");
  return `/* ===== ${relPath} ===== */\n${out.trim()}\n`;
}

function buildBundle() {
  const parts = MODULE_ORDER.map((rel) => {
    const abs = path.join(ROOT, rel);
    const raw = fs.readFileSync(abs, "utf8");
    return stripModuleSyntax(raw, rel);
  });

  const banner = `/*
 * siyuan-plugin-carrot-home — Built bundle (do not edit directly; edit src/* and run npm run build)
 * Inspired by carrot-tree/carrot-home & Claude Desktop / Kami editorial design language.
 */
"use strict";
`;

  const siyuanFooter = `
/* ===== Runtime Bootstrap (SiYuan CJS & Standalone Preview) ===== */
if (typeof module !== "undefined" && module.exports && typeof require === "function") {
  let siyuanApi = null;
  try {
    siyuanApi = require("siyuan");
  } catch (e) {
    siyuanApi = null;
  }
  if (siyuanApi && siyuanApi.Plugin) {
    module.exports = createSiYuanPluginClass(siyuanApi);
  } else {
    module.exports = {
      SiYuanBridge,
      WorkbenchStore,
      FocusDialComponent,
      localClusterNotebookDocs,
      THEME_PALETTES,
      FONT_PROFILES,
      SCENE_TEMPLATES,
      buildDailyDigestMarkdown,
      CREATOR_THEMES,
      cleanSiYuanMarkdown,
      parseMarkdownToXhsDeck,
      parsePipeTextToTable,
      tableDataToPipeText,
      renderWeChatHtml,
      buildZipBytes,
      buildMultipartPngPayload,
      buildNewspicDraftPayload,
      buildNewsArticleDraftPayload,
      formatWeChatApiError,
      WeChatPublisher,
      buildImageDragPayloads,
      AIEngine,
      AI_PROVIDER_PRESETS,
      detectApiKeyProviderHint,
      prepareComplexArticleForAI,
      localParseTaskBatch,
      XHS_REWRITE_ANGLES,
      buildDeepReadSiYuanMarkdown,
      ZoteroBridge,
      DEFAULT_ACCOUNTING_PRESETS,
      REIMBURSE_STATUS_META,
      normalizeReimburseStatus,
      detectReimburseInfo,
      suggestGrantCategoryForAccounting,
      evalQuickAmountExpr,
      parseBillCsvText,
      decodeBillBytes,
      classifyBillMerchant,
      inferGrantCategoryType,
      EXPENSE_MATERIAL_TEMPLATES,
      GRANT_LIFECYCLE_STAGES,
      GRANT_COMPLIANCE_GUIDE,
      createMaterialsForCategory,
      getExpenseMaterialStats,
      createDefaultGrantArchives,
      getGrantArchiveStats,
      evaluateExpenseCompliance,
      autoTickMaterialsFromText,
      buildExpenseArchiveMarkdown,
      buildGrantArchiveItemMarkdown,
      PROPOSAL_STAGES,
      PROMPT_VARIABLES,
      ANNOTATION_TONES,
      createDefaultProposalCategories,
      countProposalChars,
      compileProposalPrompt,
      buildProposalAiActionPrompt,
      buildProposalRootMarkdown,
      buildProposalSectionMarkdown,
      buildNotebookFolderTree,
      findTreeNodeByHpath,
      canDropDocsOnTarget,
      localParseAccountingBatch,
      localParseLiterature,
      localParseGrantExpense,
      localParseGrantProject,
      localParseReceivable,
      localParseTask,
      CarrotHomeWorkbench,
      createDefaultState,
      createSiYuanPluginClass,
      formatISODate,
      formatLocalSiYuanTimestamp,
      formatSiYuanUpdated,
      addDaysISO,
      diffDaysISO,
      buildMonthGrid,
      isTaskOverdue,
      isTaskToday,
    };
  }
}
if (typeof window !== "undefined") {
  window.CarrotHomeRuntime = {
    SiYuanBridge,
    WorkbenchStore,
    CarrotHomeWorkbench,
  };
}
`;

  const fullJs = `${banner}\n(function () {\n${parts.join("\n")}\n${siyuanFooter}\n})();\n`;
  fs.writeFileSync(path.join(ROOT, "index.js"), fullJs, "utf8");

  const cssRaw = fs.readFileSync(path.join(ROOT, "styles/main.css"), "utf8");
  fs.writeFileSync(path.join(ROOT, "index.css"), cssRaw, "utf8");

  console.log(`[build] Generated index.js (${(fullJs.length / 1024).toFixed(1)} KB) and index.css (${(cssRaw.length / 1024).toFixed(1)} KB)`);
}

function deployToSiYuan() {
  const workspacePluginDir =
    process.env.SIYUAN_PLUGIN_DIR ||
    path.join(os.homedir(), "Documents", "SiYuan-Workspace", "data", "plugins", "siyuan-plugin-carrot-home");
  fs.mkdirSync(workspacePluginDir, { recursive: true });
  const filesToCopy = ["plugin.json", "index.js", "index.css", "icon.png", "README.md", "README.zh-CN.md"];
  for (const f of filesToCopy) {
    const src = path.join(ROOT, f);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(workspacePluginDir, f));
    }
  }
  const pySrc = path.join(ROOT, "scripts", "zotero_paper_bridge.py");
  if (fs.existsSync(pySrc)) {
    const pyDestDir = path.join(workspacePluginDir, "scripts");
    fs.mkdirSync(pyDestDir, { recursive: true });
    fs.copyFileSync(pySrc, path.join(pyDestDir, "zotero_paper_bridge.py"));
  }
  console.log(`[deploy] Installed plugin files to ${workspacePluginDir}`);
}

buildBundle();
if (process.argv.includes("--deploy")) {
  deployToSiYuan();
}
