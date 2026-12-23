# SiYuan Academic & Personal Workbench (`siyuan-plugin-carrot-home`)

**English** | [简体中文](./README.zh-CN.md)

An all-in-one, local-first workbench homepage plugin crafted for **SiYuan Note (3.5+)**. Inspired by [carrot-tree/carrot-home](https://github.com/carrot-tree/carrot-home) and Claude Desktop's calm editorial aesthetic, it brings together **Notebook Organization, Zotero Literature Deep Reading, 3-Pane Research Proposal & Prompt Studio, Grant Compliance, Personal Accounting with Reimbursement Sync, Receivables, Tasks, and a Social/WeChat Creator Studio** — with zero runtime npm dependencies and 100% `.ch-`-scoped CSS (`0` global style leaks).

> Companion Markdown typography plugin: [siyuan-plugin-ying-kami-markdown](https://github.com/YanyingWei1997/siyuan-plugin-ying-kami-markdown) (12 classic Typora themes × 13 color palettes × 8 typography stacks with theme-synced code blocks).

![Workbench Overview](./docs/screenshots/01-overview.png)

---

## Key Features

- **Bento Overview Dashboard**: 4 customizable KPI cards (Personal Accounting, Literature, Research Grants, Receivables — any module can be hidden), Notebook Gallery (`Cards` / `Covers`), Milestone Countdowns linked to real SiYuan docs, 4-in-1 Utility Dock (Calendar / Sticky Notes / Bookmarks / Recent), customizable `1–180` min Pomodoro timer, and a fixed top Omnibox (`AI Quick Capture`, full-text search, `Daily Digest` append to a dedicated `Daily Note` notebook).
- **Notebook Workspace & Smart Organization**: Native `hpath` folder tree navigation, one-click AI/rule clustering (`智能归类成本子`), and multi-select batch moving into standalone notebooks or folders.
- **3-Pane Research Proposal & Prompt Studio**: Document-first 3-pane layout (`Outline` · `Serif Editor / Annotated Reading with 4-color inline highlights` · `AI Revision Copilot & Annotations`), exact CJK+punctuation character counter, undo-safe AI drafting/polishing/critique, full-width in-place Prompt & Skeleton Library across 5 grant categories, and one-click promotion to Research Grants.
- **Personal Accounting & Reimbursement Sync**: Fast 3-tier composer with inline arithmetic (`18+12.5`), editable quick presets, WeChat Pay / Alipay CSV import (auto UTF-8/GB18030 decoding + dedup), spending heatmap calendar, SVG donut & daily trend charts, **reimbursement & invoice tracking** (`Self-paid / Pending / Submitted / Reimbursed`), cross-month reimbursement summary export, and **one-click bidirectional sync** into Research Grants.
- **Research Grants & Compliance Assurance**: Budget tracking per category, 7-category voucher checklists, 10-item full-lifecycle project archive dossiers, compliance red-line checks, and one-click SiYuan archive page generation.
- **Literature Board & Zotero Deep Reading**: Native SiYuan `custom-lit-*` block-attribute Kanban/Matrix views plus optional local read-only Zotero bridge (`scripts/zotero_paper_bridge.py`) for structured deep-reading notes, figure palette extraction, and academic phrase collection.
- **Creator Studio (Xiaohongshu Cards & WeChat Publishing)**: Clean SiYuan Markdown export into 1080×1440 visual slide cards (including native Markdown tables) across 9 editorial palettes, clipboard PNG copy, drag-out images, client-side ZIP export, and direct WeChat Official Account draft push.
- **Open Live-Model AI Engine**: Supports DeepSeek, MiniMax, Zhipu GLM, Kimi, OpenAI-compatible proxies, and local Ollama via SiYuan's `/api/network/forwardProxy` with honest live `/models` fetching and built-in zero-config local NLP parsing when no API key is configured.

---

## Screenshots

| Notebook Organization | 3-Pane Proposal Studio |
| :---: | :---: |
| ![Notebooks](./docs/screenshots/02-notebooks.png) | ![Proposal Studio](./docs/screenshots/03-proposals-studio.png) |

| Full-Width Prompt Library | Personal Accounting & Reimbursements |
| :---: | :---: |
| ![Prompt Library](./docs/screenshots/04-proposals-prompts.png) | ![Accounting](./docs/screenshots/05-accounting.png) |

| Research Grants & Compliance | Literature Board |
| :---: | :---: |
| ![Grants](./docs/screenshots/06-grants.png) | ![Literature](./docs/screenshots/07-literature.png) |

| Creator Studio |
| :---: |
| ![Creator Studio](./docs/screenshots/08-creator-studio.png) |

---

## Installation

### Option 1: SiYuan Community Bazaar (Recommended)
Open **Settings → Bazaar → Plugins** inside SiYuan Note, search for **`SiYuan Academic & Personal Workbench`** (`siyuan-plugin-carrot-home`), and install.

### Option 2: Manual Install from GitHub Releases
1. Download `package.zip` from [GitHub Releases](https://github.com/YanyingWei1997/siyuan-theme/releases).
2. Extract it into `<Your-SiYuan-Workspace>/data/plugins/siyuan-plugin-carrot-home/`.
3. Restart SiYuan Note and enable the plugin under **Settings → Bazaar → Downloaded → Plugins**.

### Option 3: Build from Source
```bash
git clone https://github.com/YanyingWei1997/siyuan-theme.git
cd siyuan-theme
npm run build      # Bundle index.js & index.css
npm test           # Run unit test suite
npm run pack       # Validate & build SiYuan Bazaar dist/package.zip
SIYUAN_PLUGIN_DIR="/path/to/SiYuan/data/plugins/siyuan-plugin-carrot-home" npm run deploy
```

## Privacy & Local-First Design

All records, drafts, AI API keys, and optional WeChat credentials stay strictly inside your local SiYuan workspace (`data/storage/petal/siyuan-plugin-carrot-home/state.json`). No telemetry or external relay servers are used. Settings include one-click sample clearing and sanitized template export.

## License

[MIT](./LICENSE)
