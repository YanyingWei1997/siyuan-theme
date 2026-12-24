# Changelog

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
