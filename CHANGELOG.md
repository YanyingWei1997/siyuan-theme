# Changelog

## 2.6.15

- **macOS SiYuan Electron Bulletproof Pointer-Event Drag-and-Drop (`全面改用 Pointer 拖拽引擎`)**:
  - Replaced native HTML5 `draggable` / `dataTransfer` with a dedicated Pointer Events drag controller (`pointerdown` → `pointermove` ≥ 6px → `elementFromPoint` hit-testing → `pointerup` with click suppression), eliminating macOS Electron `<button>` drag interception and SiYuan global HTML5 drag conflicts so pressing and dragging anywhere on a document row (grip, icon, title, or card) glides smoothly with a real-time floating target pill (`📄 标题 → 移入「学习笔记」`), sidebar auto-scroll, and instant 0ms drop!

## 2.6.14

- **Drag-and-Drop Document & Folder Classification (`拖拽文档/文件夹到本子归类`)**:
  - Every document row (with subtle 6-dot grip handle) and subfolder card in **我的本子** can now be dragged directly onto **any notebook in the left sidebar**, **nested sub-books in the sidebar tree**, **subfolder cards**, **breadcrumb / `上一级` buttons**, or **collapsed notebook quick-strip pills** to reorganize notes instantly.
  - Supports **multi-select batch drag** (check multiple notes in `多选整理` and drag any checked row to move the whole selection together with a compact floating count badge), self/descendant cycle protection (`canDropDocsOnTarget`), and **0ms optimistic UI + `_pendingMovedDocs` SQLite-lag protection** so moved notes disappear from the source notebook and increment the target notebook's count immediately without bouncing back.
  - Fixed `.ch-mini-text-btn` flex alignment so the **`↻ 刷新`** toolbar button stays cleanly on a single line.

## 2.6.13

- **Instant Daily Note, New-Doc Rename & Local Timestamp Sync (`新建日记/改标题自动刷新 + 修复 8 小时时差`)**:
  - **Fix `更新于 8小时前` UTC Timezone Bug**: Replaced UTC `toISOString()` stamps in `SiYuanBridge` (`createDoc`, `createFolderDoc`, `openOrCreateDailyNote`, `appendToDailyNote`) with `formatLocalSiYuanTimestamp()` matching SiYuan's local-time `YYYYMMDDHHmmss` format, so brand-new notes show **`更新于 刚刚`** and sort cleanly at the top.
  - **Auto-Sync When Returning to Workbench or Renaming Docs**: Attached a `MutationObserver` directly onto the `我的工作台` tab head (`item--focus`), subscribed to SiYuan `ws-main` filetree events (`create` / `createdailynote` / `rename` / `removeDoc` / `move` / notebook events), patched `_pendingCreatedDocs` on live `rename`, retired pending entries as soon as SQLite catches up, and added atomic cache refresh + 950ms follow-up sync so renaming a freshly created `未命名笔记` inside SiYuan immediately updates its real title when you return to `我的工作台` without any loading flash.
  - **Instant Daily Note Refresh & Duplicate Guard**: Registered new Daily Notes into `_pendingCreatedDocs` and merged them into `getDailyNoteDatesForMonth` and `queryNotebooksOverview` so calendar dots and `Daily Note` counts update immediately without duplicate creation during SQLite indexing lag.
  - **1-Click Manual Refresh**: Added a compact **`↻ 刷新`** button right in the `我的本子` toolbar.

## 2.6.12

- **Hotfix — Blank Workbench Tab on Startup in SiYuan**: Fixed `ReferenceError: q is not defined` inside `SiYuanBridge.queryRecentDocs()` (introduced in `v2.6.10` when merging `_pendingCreatedDocs`), hardened `CarrotHomeWorkbench.mount()` against startup query failures, and added dedicated `isSiYuan: true` regression tests.

## 2.6.11

- **Multi-Task AI Batch Parsing & Review Tray (`多待办精准拆解 + 核对清单`)**:
  - Upgraded `parseTasksBatch` & `localParseTaskBatch` + top Omnibox (`header.js`) to split multi-line, numbered (`1. 2. 3.` / `①`), semicolon, or multi-clause Chinese task dumps into clean atomic tasks with exact Chinese weekday calendar reference (`明天/后天/本周X/下周X/月底`) and automatic project/category matching.
  - Replaced single-line task quick-add with an auto-growing multi-line textarea + **`拆解预览`** and automatic **Inline Batch Review Tray** whenever ≥2 tasks are parsed (edit titles/dates/priority/category/project or remove wrong items before committing).
- **Direct 1-Click Task Delete, Undo & Batch Cleanup (`随手删 + 撤销 + 批量管理`)**:
  - Added direct 1-click trash buttons right on every Kanban card, every Agenda list row, and every Overview `今日聚焦` task row.
  - Added an instant **`撤销删除`** bar after deleting tasks, plus **`批量管理`** multi-select mode (`全选当前` / `批量完成` / `批量删除` / `清理已完成`).

## 2.6.10

- **Context-Aware Nested Sub-Book / Subfolder Creation (`本子内新建子本` vs `顶层独立笔记本`)**:
  - Clicking **`+ 新建子本` / `+ 新建子目录`** inside a notebook (e.g., `学习笔记`) now defaults to creating a **nested sub-book / folder** directly underneath that notebook (tagged with native SiYuan attribute `custom-ch-folder="1"` so even empty sub-books immediately appear indented under the parent notebook in both the sidebar tree and folder grid).
  - Upgraded `openNewNotebookModal` with a clear 2-mode hierarchy toggle (`建为子本 / 文件夹` vs `建为顶层独立笔记本`) and live **`创建位置：学习笔记 / 咨政报告`** path preview so top-level and nested creation are never confused.
  - Added a dedicated **`+ 新建顶层本子`** button at the bottom of the sidebar's notebook list for creating top-level SiYuan notebooks, plus short-TTL `_pendingCreatedDocs` overlay in `SiYuanBridge` so freshly created sub-books/notes show up with zero flicker despite SQLite indexing lag.

## 2.6.9

- **Instant Refresh After Deleting Docs / Notebooks (`删除后 0ms 立即刷新`)**:
  - Added synchronous optimistic removal in `NotebookWorkspaceComponent` & `CarrotHomeWorkbench` so deleted documents (including child documents) and deleted notebooks vanish immediately from the list, sidebar counts, recent docs, and literature views the instant confirmation succeeds.
  - Added a 12-second bridge tombstone filter (`_deletedDocs` / `_deletedNotebooks` + `NOT IN` SQL clause) in `SiYuanBridge` so SiYuan's asynchronous SQLite index lag (`removeDocByID` flushing in background) can never resurrect a just-deleted document on immediate refresh, paired with a quiet background sync after ~950ms and a monotonic load-sequence guard against out-of-order reloads.

## 2.6.8

- **Complex & Long-Article Two-Stage AI Engine (`复杂长文深度解析引擎`)**:
  - **Smart Full-Span Preprocessor (`prepareComplexArticleForAI`)**: Compacts verbose code blocks (>6 lines), strips raw image paths/base64/HTML/callout clutter, slices the entire document into `S1..Sn` sections (including auto-chunking headingless long essays), and allocates proportional budget across ALL sections — never blindly truncating the second half or conclusions of long notes.
  - **Automatic Two-Stage Pipeline (`拆纲 → 按原文证据精写`)**: Complex notes (`>=2,200` chars, `>=4` sections, or containing tables/code) automatically run Stage 1 (`analyzeArticleForXhs`: full-document diagnosis, noise filtering, per-slide `sourceRefs` & concrete `keyFacts`) followed by Stage 2 (`generateDeckFromOutline`: evidence-grounded card writing with resilient outline fallback) with live progress feedback.
  - **Interactive `📋 先析大纲` Outline Workbench**: Users can analyze any complex article into an editable outline first — check/uncheck chapters, edit the main thesis, edit key facts, pick per-slide layouts, reorder slides (`↑`/`↓`), or add custom focus slides before generating cards — and also reopen `调整大纲` after 1-click generation.

## 2.6.7

- **Major Creator Studio AI & Card Rendering Upgrade (`贴图重点清晰化 + 零裁切排版`)**:
  - **Two-Stage Structured AI Extraction**: AI now plans `articleThesis` (one-sentence core thesis) and non-overlapping `slidePlan` before writing slides, preserves real article hooks/entities/numbers/human voice, bans stiff AI clichés, adds a per-page one-sentence `lead` conclusion, keeps concise 2–3 bullet density per card, and extends timeout to `120s` for reasoning models with trailing-comma JSON recovery.
  - **Live AI Thesis & Slide Map Strip**: Shows the extracted main thesis and clickable slide-plan chips right above the card gallery, plus an inline `本页核心结论句 (lead)` field for 1-second tweaking.
  - **Zero-Clip Auto-Fit Canvas Renderer**: Automatically scales font/spacing across `points`, `steps`, `compare`, `dark`, `keynote`, and `table` cards so bullets and table rows are never silently dropped off the bottom; removes the forced `"检查："` prefix on `404-editorial` takeaways; renders `【关键词】` cover badge highlights and real `outro` resource links cleanly.

## 2.6.6

- **Critical Fix for SiYuan AI Requests (`POST /api/network/forwardProxy`)**: Removed `payloadEncoding: "text"` from `callLLM` and `fetchAvailableModels`. SiYuan kernel's `network.go` `case "text":` omits `fallthrough`, which silently dropped the HTTP POST body on every `chat/completions` call while `GET /models` succeeded. Omitting `payloadEncoding` sends JSON payloads intact across all SiYuan versions (DeepSeek, MiniMax, Zhipu, Kimi, OpenAI, Ollama).
- **Per-Provider API Key Vault & Key Mismatch Guard**:
  - Save each provider's `{ apiUrl, apiKey, model }` independently in `settings.ai.providerConfigs`, so switching provider presets never leaks one provider's key into another provider's endpoint (preventing false `HTTP 401` errors) and switching back restores your saved key/model automatically.
  - Detect common mismatched key prefixes (`sk-cp-` MiniMax Coding Plan, `sk-kimi-` Kimi Code, `sk-ant-` Anthropic) and provide a 1-click switch button instead of failing with a raw 401.
  - Ensure `buildShareTemplateState()` strips both active `apiKey` and all `providerConfigs` when exporting share templates.

## 2.6.5

- Refine `我的本子` toolbar layout: keep notebook metadata actions (`置顶本子` / `重命名·封面` / `删除本子`) in the banner and move `+ 新建本子` & `+ 在此本新建笔记` right next to the breadcrumb in the toolbar strip for cleaner visual balance.

## 2.6.4

- **Notebook Rename & Safe Delete (`重命名 / 删除本子`)**: Rename notebooks directly inside `重命名 / 封面` and delete unwanted notebooks cleanly from `我的本子` (1-click confirm for empty notebooks, typed-name confirmation guard for non-empty notebooks).
- **Sharper AI Card Rewriting in Creator Studio (`AI 改写贴图`)**:
  - Expanded full-article reading window (`4,200 → 14,000` chars) with automatic H1–H3 outline & table map extraction and `90s` timeout for deep reasoning models (`MiniMax-M4`, `deepseek-reasoner`, etc.).
  - Added 4 focus angles (`忠实原文` / `实操避坑` / `表格对比` / `观点金句`) + optional custom focus instruction bar (`按重点改写`) + per-slide **`✨ AI 重写此页`** (refine one slide without overwriting others).
  - Enabled native AI `table` card generation (`tableData`), real article cover highlights (replacing generic filler text), automatic filtering of WeChat CTA fluff & bare link-only slides, and transparent error reporting if AI fallback occurs.

## 2.6.3

- Fix `✨ 测试 AI 连接` button staying stuck on `"测试中..."` (captured `e.currentTarget` before `await` + `try/finally` reset, also hardened document delete confirmation button).
- Improve `callLLM` & `testConnection`: add hard client-side timeout (`20s` for ping / `35s` for generation), support reasoning models (`MiniMax-M4`, `deepseek-reasoner`, etc.) with `reasoning_content` & `base_resp` handling, and display exact server error messages and latency.

## 2.6.2

- **Creator Studio Click-to-Zoom Lightbox**: Click any 3:4 slide card or WeChat cover image to open a full-screen high-resolution preview lightbox with `←` / `→` slide navigation, `100% 原图 / 适配屏幕` toggle, direct `复制高清图 (⌘V)`, `下载 PNG`, and `编辑此页` jump.
- Strip stray `#` / `##` heading markers cleanly when multiple headings appear inside a manually split (`---`) slide segment.

## 2.6.1

- Add direct **`+ 新建本子` (Create New Notebook)** entry in `我的本子` banner, Overview `我的笔记本` header, and top bar `+ 新建 ▾` menu, with built-in book-spine color picker, optional subtitle, pin-to-top toggle, and optional starter document creation.
- Replace dummy WeChat AppID placeholder string to avoid GitHub secret-scanning false positives.

## 2.6.0

- **Personal Accounting Reimbursement & Grant Sync**: Mark expenses as reimbursable (`自费 / 可报销 / 报销中 / 已报销`), track invoice readiness (`有票 ✓ / 待开票`), auto-detect reimbursement keywords & `公务卡` in AI/NLP and CSV bill imports, view cross-month pending reimbursements, export SiYuan reimbursement checklists, and one-click transfer expenses into Research Grants with bidirectional status sync.
- **Proposal Writing & Fund Prompt Studio (3-Pane Redesign)**: Document-first 3-pane workspace (`Outline Rail` · `Edit / Annotated Reading Paper` · `AI Copilot & Annotations Rail`) with mouse text-selection annotations, 4-color inline highlights, undo-safe AI drafting/revision actions, exact Chinese punctuation character counting, and a full-width in-place Prompt & Skeleton Library.
- **Smart Notebook Organization**: One-click AI/rule clustering (`智能归类成本子`) and multi-select batch moving into new notebooks, existing notebooks, or folders inside `我的本子`.
- **Custom Pomodoro Duration**: Inline popover in the sidebar and focus dial supporting custom `1–180` minute focus/break timers.
- **Honest Live AI Model Fetching**: Fetches live model lists from OpenAI-compatible endpoints via SiYuan's native proxy with search filtering and transparent error feedback (no fabricated hardcoded fallback lists).
- **Zero-Interference Style Architecture & Bazaar Readiness**: 100% `.ch-`-scoped CSS (`0` global leaks), module visibility toggles + sanitized share-template export, and full SiYuan Community Bazaar (`package.zip`) compliance.

## 2.5.0

- Added Zotero local bridge & deep paper reading workflow (`导入 PDF 精读`, figure palette extraction, rhetorical phrase library).
- Added Creator Studio (`内容工坊`) with 9 editorial palettes, native Markdown table cards, clipboard PNG copy, drag-out images, ZIP export, and direct WeChat Official Account draft publishing.
- Added Claude Desktop calm stone/white/terracotta default aesthetic synchronized with `siyuan-plugin-ying-kami-markdown`.
