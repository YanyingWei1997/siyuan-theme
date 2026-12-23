#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Local Zotero & Academic PDF Deep-Reading Bridge for SiYuan Workbench.
Read-only safe: copies ~/Zotero/zotero.sqlite to a temporary file before querying
so it NEVER locks or mutates Zotero even while Zotero Desktop is running.

Commands:
  python3 zotero_paper_bridge.py list [--data-dir ~/Zotero] [--limit 300]
  python3 zotero_paper_bridge.py extract --pdf /abs/path.pdf --out /tmp/out_dir [--max-figs 10]
"""

from __future__ import annotations

import argparse
import colorsys
import json
import math
import os
import re
import shutil
import sqlite3
import sys
import tempfile
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

sys.dont_write_bytecode = True


def _resolve_zotero_dir(custom_dir: str = "") -> Path:
    candidates = []
    if custom_dir:
        candidates.append(Path(custom_dir).expanduser())
    candidates.extend([
        Path.home() / "Zotero",
        Path.home() / "Documents" / "Zotero",
    ])
    for c in candidates:
        if (c / "zotero.sqlite").exists():
            return c
    return candidates[0]


def _resolve_pdf_path(zotero_dir: Path, att_key: str, raw_path: str) -> str:
    if not raw_path:
        # Fallback: look inside storage/<att_key> for any pdf
        folder = zotero_dir / "storage" / att_key
        if folder.is_dir():
            for f in sorted(folder.iterdir()):
                if f.suffix.lower() == ".pdf":
                    return str(f)
        return ""
    if raw_path.startswith("storage:"):
        fname = raw_path[len("storage:"):]
        p = zotero_dir / "storage" / att_key / fname
        if p.exists():
            return str(p)
        folder = zotero_dir / "storage" / att_key
        if folder.is_dir():
            for f in sorted(folder.iterdir()):
                if f.suffix.lower() == ".pdf":
                    return str(f)
        return ""
    if raw_path.startswith("attachments:"):
        rel = raw_path[len("attachments:"):]
        for base in [zotero_dir, Path.home() / "Documents", Path.home()]:
            p = base / rel
            if p.exists():
                return str(p)
        return ""
    p = Path(raw_path).expanduser()
    return str(p) if p.exists() else ""


def cmd_list(data_dir: str, limit: int = 300) -> Dict[str, Any]:
    zdir = _resolve_zotero_dir(data_dir)
    db_src = zdir / "zotero.sqlite"
    if not db_src.exists():
        return {
            "ok": False,
            "error": f"未在 {zdir} 找到 zotero.sqlite，请在设置中确认 Zotero 数据目录。",
            "dataDir": str(zdir),
            "collections": [],
            "items": [],
        }

    tmp_dir = tempfile.mkdtemp(prefix="siyuan_zot_")
    tmp_db = Path(tmp_dir) / "zotero.sqlite"
    try:
        shutil.copy2(db_src, tmp_db)
        for ext in ("-wal", "-shm"):
            side = Path(str(db_src) + ext)
            if side.exists():
                try:
                    shutil.copy2(side, Path(str(tmp_db) + ext))
                except Exception:
                    pass

        con = sqlite3.connect(f"file:{tmp_db}?mode=ro", uri=True)
        con.row_factory = sqlite3.Row
        cur = con.cursor()

        # 1. Collections
        cols_raw = cur.execute("""
            SELECT collectionID, key, collectionName, parentCollectionID
            FROM collections
            WHERE collectionID NOT IN (SELECT collectionID FROM deletedCollections)
            ORDER BY collectionName COLLATE NOCASE
        """).fetchall()
        col_id_to_key = {r["collectionID"]: r["key"] for r in cols_raw}
        col_counts = dict(cur.execute("""
            SELECT ci.collectionID, COUNT(DISTINCT ci.itemID)
            FROM collectionItems ci
            JOIN items i ON ci.itemID = i.itemID
            JOIN itemTypes it ON i.itemTypeID = it.itemTypeID
            WHERE it.typeName NOT IN ('attachment', 'note', 'annotation')
              AND i.itemID NOT IN (SELECT itemID FROM deletedItems)
            GROUP BY ci.collectionID
        """).fetchall())

        collections = [
            {
                "key": r["key"],
                "name": r["collectionName"],
                "parentKey": col_id_to_key.get(r["parentCollectionID"], ""),
                "count": int(col_counts.get(r["collectionID"], 0)),
            }
            for r in cols_raw
        ]

        # 2. Items
        total_items = cur.execute("""
            SELECT COUNT(*) FROM items i
            JOIN itemTypes it ON i.itemTypeID = it.itemTypeID
            WHERE it.typeName NOT IN ('attachment', 'note', 'annotation')
              AND i.itemID NOT IN (SELECT itemID FROM deletedItems)
        """).fetchone()[0]

        items_rows = cur.execute("""
            SELECT i.itemID, i.key, it.typeName, i.dateAdded, i.dateModified
            FROM items i
            JOIN itemTypes it ON i.itemTypeID = it.itemTypeID
            WHERE it.typeName NOT IN ('attachment', 'note', 'annotation')
              AND i.itemID NOT IN (SELECT itemID FROM deletedItems)
            ORDER BY i.dateModified DESC
            LIMIT ?
        """, (limit,)).fetchall()

        item_ids = [r["itemID"] for r in items_rows]
        if not item_ids:
            con.close()
            return {
                "ok": True,
                "dataDir": str(zdir),
                "totalItems": 0,
                "pdfCount": 0,
                "collections": collections,
                "items": [],
            }

        placeholders = ",".join("?" for _ in item_ids)

        # Metadata fields
        fields_map: Dict[int, Dict[str, str]] = {iid: {} for iid in item_ids}
        for row in cur.execute(f"""
            SELECT d.itemID, f.fieldName, v.value
            FROM itemData d
            JOIN fields f ON d.fieldID = f.fieldID
            JOIN itemDataValues v ON d.valueID = v.valueID
            WHERE d.itemID IN ({placeholders})
              AND f.fieldName IN ('title', 'publicationTitle', 'bookTitle', 'proceedingsTitle', 'date', 'DOI', 'url', 'abstractNote', 'extra')
        """, item_ids):
            fields_map[row["itemID"]][row["fieldName"]] = row["value"] or ""

        # Creators (authors)
        creators_map: Dict[int, List[str]] = {iid: [] for iid in item_ids}
        for row in cur.execute(f"""
            SELECT ic.itemID, c.firstName, c.lastName
            FROM itemCreators ic
            JOIN creators c ON ic.creatorID = c.creatorID
            WHERE ic.itemID IN ({placeholders})
            ORDER BY ic.itemID, ic.orderIndex
        """, item_ids):
            fn = (row["firstName"] or "").strip()
            ln = (row["lastName"] or "").strip()
            if fn and ln:
                # Chinese names usually don't need space if CJK
                if re.search(r"[\u4e00-\u9fff]", ln):
                    creators_map[row["itemID"]].append(f"{ln}{fn}")
                else:
                    creators_map[row["itemID"]].append(f"{fn} {ln}")
            elif ln or fn:
                creators_map[row["itemID"]].append(ln or fn)

        # Tags
        tags_map: Dict[int, List[str]] = {iid: [] for iid in item_ids}
        for row in cur.execute(f"""
            SELECT it.itemID, t.name
            FROM itemTags it
            JOIN tags t ON it.tagID = t.tagID
            WHERE it.itemID IN ({placeholders})
        """, item_ids):
            if row["name"]:
                tags_map[row["itemID"]].append(row["name"])

        # Collections per item
        item_cols: Dict[int, List[str]] = {iid: [] for iid in item_ids}
        for row in cur.execute(f"""
            SELECT ci.itemID, c.key
            FROM collectionItems ci
            JOIN collections c ON ci.collectionID = c.collectionID
            WHERE ci.itemID IN ({placeholders})
        """, item_ids):
            item_cols[row["itemID"]].append(row["key"])

        # PDF attachments + annotations
        att_map: Dict[int, Dict[str, Any]] = {}
        att_id_to_parent: Dict[int, int] = {}
        for row in cur.execute(f"""
            SELECT ia.parentItemID, ia.itemID AS attItemID, ai.key AS attKey, ia.path
            FROM itemAttachments ia
            JOIN items ai ON ia.itemID = ai.itemID
            WHERE ia.parentItemID IN ({placeholders})
              AND ia.contentType = 'application/pdf'
              AND ai.itemID NOT IN (SELECT itemID FROM deletedItems)
        """, item_ids):
            pid = row["parentItemID"]
            pdf_path = _resolve_pdf_path(zdir, row["attKey"], row["path"] or "")
            att_id_to_parent[row["attItemID"]] = pid
            if pid not in att_map or (pdf_path and not att_map[pid].get("pdfPath")):
                att_map[pid] = {
                    "attKey": row["attKey"],
                    "pdfPath": pdf_path,
                }

        # Zotero native PDF highlights/annotations (if table exists in Zotero 6/7)
        ann_map: Dict[int, List[Dict[str, str]]] = {iid: [] for iid in item_ids}
        if att_id_to_parent:
            try:
                att_ids = list(att_id_to_parent.keys())
                ap = ",".join("?" for _ in att_ids)
                for row in cur.execute(f"""
                    SELECT parentItemID, text, comment, pageLabel, color
                    FROM itemAnnotations
                    WHERE parentItemID IN ({ap})
                      AND itemID NOT IN (SELECT itemID FROM deletedItems)
                    LIMIT 1200
                """, att_ids):
                    parent_paper = att_id_to_parent.get(row["parentItemID"])
                    if parent_paper and (row["text"] or row["comment"]):
                        ann_map[parent_paper].append({
                            "text": (row["text"] or "").strip()[:360],
                            "comment": (row["comment"] or "").strip()[:240],
                            "page": str(row["pageLabel"] or ""),
                            "color": str(row["color"] or ""),
                        })
            except Exception:
                pass

        items = []
        pdf_total = 0
        for r in items_rows:
            iid = r["itemID"]
            fm = fields_map.get(iid, {})
            title = (fm.get("title") or "").strip()
            if not title:
                continue
            date_str = fm.get("date") or ""
            ym = re.search(r"(19|20)\d{2}", date_str)
            year = ym.group(0) if ym else ""
            journal = fm.get("publicationTitle") or fm.get("proceedingsTitle") or fm.get("bookTitle") or ""
            att = att_map.get(iid, {})
            pdf_path = att.get("pdfPath", "")
            if pdf_path:
                pdf_total += 1
            items.append({
                "key": r["key"],
                "itemType": r["typeName"],
                "title": title,
                "authors": ", ".join(creators_map.get(iid, [])[:5]),
                "journal": journal.strip(),
                "year": year,
                "doi": (fm.get("DOI") or "").strip(),
                "url": (fm.get("url") or "").strip(),
                "abstract": (fm.get("abstractNote") or "").strip()[:1200],
                "tags": tags_map.get(iid, [])[:8],
                "collectionKeys": item_cols.get(iid, []),
                "pdfPath": pdf_path,
                "hasPdf": bool(pdf_path),
                "annotations": ann_map.get(iid, [])[:15],
                "zoteroUri": f"zotero://select/library/items/{r['key']}",
                "dateModified": r["dateModified"] or "",
            })

        con.close()
        return {
            "ok": True,
            "dataDir": str(zdir),
            "totalItems": int(total_items),
            "pdfCount": pdf_total,
            "collections": collections,
            "items": items,
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc), "dataDir": str(zdir), "collections": [], "items": []}
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


# ===== Pixel-Level Scientific Palette Extractor (Inspired by cns-figure-gallery) =====
def _rgb_to_hex(rgb: Tuple[int, int, int]) -> str:
    return f"#{rgb[0]:02X}{rgb[1]:02X}{rgb[2]:02X}"


def _rgb_dist(c1: Tuple[int, int, int], c2: Tuple[int, int, int]) -> float:
    rmean = (c1[0] + c2[0]) / 2.0
    dr, dg, db = c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]
    return math.sqrt((2.0 + rmean / 256.0) * dr * dr + 4.0 * dg * dg + (2.0 + (255.0 - rmean) / 256.0) * db * db)


def extract_image_palette(img_path: Path, top_n: int = 5) -> List[Dict[str, Any]]:
    try:
        from PIL import Image
    except ImportError:
        return []

    try:
        im = Image.open(img_path).convert("RGB")
        im.thumbnail((220, 220))
        quant = im.quantize(colors=24, method=Image.Quantize.MEDIANCUT).convert("RGB")
        raw_counts = quant.getcolors(maxcolors=256) or []
    except Exception:
        return []

    # Separate near-white background & near-black body text
    fg_clusters: List[Tuple[Tuple[int, int, int], int]] = []
    neutral_ink_px = 0
    for count, rgb in raw_counts:
        r, g, b = rgb
        if r >= 240 and g >= 240 and b >= 240:
            continue
        h, l, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
        if l < 0.16 and s < 0.2:
            neutral_ink_px += count
            continue
        if l > 0.94 and s < 0.12:
            continue
        fg_clusters.append((rgb, count))

    fg_clusters.sort(key=lambda x: x[1], reverse=True)
    merged: List[List[Any]] = []
    for rgb, cnt in fg_clusters:
        placed = False
        for m in merged:
            if _rgb_dist(rgb, m[4]) < 46.0:
                m[0] += rgb[0] * cnt
                m[1] += rgb[1] * cnt
                m[2] += rgb[2] * cnt
                m[3] += cnt
                placed = True
                break
        if not placed:
            merged.append([rgb[0] * cnt, rgb[1] * cnt, rgb[2] * cnt, cnt, rgb])

    merged.sort(key=lambda m: m[3], reverse=True)
    total_fg = sum(m[3] for m in merged) or 1
    roles = ["Primary 主色", "Secondary 辅色", "Accent 强调", "Support 辅助", "Neutral 中性"]
    out = []
    for idx, m in enumerate(merged[:top_n]):
        cnt = m[3]
        avg_rgb = (int(m[0] / cnt), int(m[1] / cnt), int(m[2] / cnt))
        pct = round(cnt * 100.0 / total_fg, 1)
        if pct < 1.5 and idx >= 3:
            continue
        out.append({
            "hex": _rgb_to_hex(avg_rgb),
            "pct": pct,
            "role": roles[min(idx, len(roles) - 1)],
        })
    return out


# ===== Bilingual Academic Figure & Table Cropper + Sentence Miner =====
CAP_RE = re.compile(
    r"^\s*(?:(?:Figure|FIGURE|Fig\.|FIG\.)\s*([A-Z]?\d+(?:\.\d+)?)|图\s*([一二三四五六七八九十\d]+(?:\.\d+)?))\s*(?:[:：.．\s]|$)"
)
TAB_RE = re.compile(
    r"^\s*(?:(?:Table|TABLE|Tab\.)\s*([A-Z]?\d+(?:\.\d+)?|[IVXL]+)|表\s*([一二三四五六七八九十\d]+(?:\.\d+)?))\s*(?:[:：.．\s]|$)"
)


def _norm_rect(fitz, r):
    r = fitz.Rect(min(r.x0, r.x1), min(r.y0, r.y1), max(r.x0, r.x1), max(r.y0, r.y1))
    if r.height < 0.5:
        r.y1 = r.y0 + 0.5
    if r.width < 0.5:
        r.x1 = r.x0 + 0.5
    return r


def _collect_visual_rects(fitz, page) -> List[Any]:
    pw, ph = page.rect.width, page.rect.height
    rects = []
    # Raster images (exclude running page headers/footers)
    for info in page.get_image_info():
        r = _norm_rect(fitz, fitz.Rect(info["bbox"]))
        if r.width < 28 or r.height < 28:
            continue
        if r.width > pw * 0.96 and r.height > ph * 0.92:
            continue
        if r.y1 < ph * 0.115 or r.y0 > ph * 0.915:
            continue
        rects.append(r)
    # Vector drawings (charts, Matplotlib/Stata/TikZ plots!)
    for d in page.get_drawings():
        r = _norm_rect(fitz, fitz.Rect(d["rect"]))
        if r.width > pw * 0.96 and r.height > ph * 0.92:
            continue
        # Ignore running header/footer decorations and rules
        if r.y1 < ph * 0.115 or r.y0 > ph * 0.915:
            continue
        if r.width < 2 and r.height < 2:
            continue
        rects.append(r)
    return rects


def _merge_rects(fitz, rects: List[Any], gap: float = 22.0) -> List[Any]:
    boxes = [fitz.Rect(r) for r in rects]
    changed = True
    while changed:
        changed = False
        out = []
        while boxes:
            cur = boxes.pop(0)
            i = 0
            while i < len(boxes):
                b = boxes[i]
                exp = fitz.Rect(cur.x0 - gap, cur.y0 - gap, cur.x1 + gap, cur.y1 + gap)
                if exp.intersects(b):
                    cur |= b
                    boxes.pop(i)
                    changed = True
                else:
                    i += 1
            out.append(cur)
        boxes = out
    return boxes


def mine_academic_phrases(full_text: str) -> List[Dict[str, str]]:
    """Extract reusable high-value academic sentences (both ZH & EN) across 6 scholarly moves."""
    # Clean PDF line breaks & spurious spaces between Chinese characters
    clean_text = re.sub(r"-\n([a-zA-Z])", r"\1", full_text)
    clean_text = re.sub(r"\s+", " ", clean_text)
    clean_text = re.sub(r"([\u4e00-\u9fff，。；：、！？（）])\s+([\u4e00-\u9fff，。；：、！？（）])", r"\1\2", clean_text)
    clean_text = re.sub(r"([\u4e00-\u9fff])\s+([\u4e00-\u9fff])", r"\1\2", clean_text)
    # Split cleanly without breaking decimal numbers (e.g. 0.85) or abbreviations (Fig. / et al.)
    raw_sents = re.split(r"(?<=[。！？；!?])|(?<![0-9A-Z])(?<!Fig)(?<!Tab)(?<!al)\.(?=\s+[A-Z])", clean_text)

    categories = [
        ("motivation", "立意破题与动机钩子", [
            r"(?:近年来|随着|在.*背景下|然而|亟需|值得深入探讨|如何.*成为.*关键)",
            r"\b(?:plays a pivotal role|remains poorly understood|despite growing|little is known|a central question|raises an important question)\b",
        ]),
        ("gap", "文献评述与缺口切入", [
            r"(?:既有研究|现有文献|已有研究|相比于|不同于已有|本文的边际贡献|补充了.*文献|拓展了.*研究)",
            r"\b(?:prior literature|existing studies|in contrast to|unlike previous|extends the literature|bridges the gap|to the best of our knowledge)\b",
        ]),
        ("method", "识别策略与方法论证", [
            r"(?:为缓解.*内生性|采用.*作为工具变量|构建.*双重差分|准自然实验|基准回归模型设定|控制.*固定效应|采用.*混合研究方法)",
            r"\b(?:to address endogeneity|instrumental variable|difference-in-differences|quasi-natural experiment|we exploit|identification strategy|fixed effects)\b",
        ]),
        ("results", "基准结果与置信表述", [
            r"(?:基准回归结果表明|实证结果显示|在.*水平上显著|稳健性检验.*依然成立|异质性分析表明|进一步检验发现)",
            r"\b(?:baseline results indicate|statistically significant|robust to|we find that|estimates suggest|associated with a|economically meaningful)\b",
        ]),
        ("mechanism", "机制拆解与政策启示", [
            r"(?:机制检验|传导渠道|作用路径|中介效应|政策启示|实践意义|为.*提供经验证据)",
            r"\b(?:mechanism analysis|channel through which|mediated by|policy implications|sheds light on|practical implications)\b",
        ]),
        ("hedging", "稳健对冲与局限反思", [
            r"(?:需要注意|尽管如此|受限于|未来研究可|在解释.*时应谨慎|剔除.*样本后)",
            r"\b(?:caution is warranted|subject to limitations|future research|caveat|cannot fully rule out|remains to be seen)\b",
        ]),
    ]

    found: List[Dict[str, str]] = []
    seen = set()

    for sent in raw_sents:
        s = sent.strip()
        # Filter noise / citations-only / tables / super-short or super-long strings
        if len(s) < 28 or len(s) > 210:
            continue
        if re.search(r"(?:\d+\.\d+\s+){4,}|https?://|doi:|©|All rights reserved|通讯作者|基金项目|收稿日期", s, re.I):
            continue
        if s.count(" ") > 45:
            continue

        for cat_key, cat_label, patterns in categories:
            if sum(1 for x in found if x["category"] == cat_key) >= 3:
                continue
            matched_pat = None
            for pat in patterns:
                m = re.search(pat, s, re.I)
                if m:
                    matched_pat = m.group(0)
                    break
            if matched_pat:
                norm = re.sub(r"\W+", "", s.lower())[:48]
                if norm in seen:
                    continue
                seen.add(norm)
                # Build reusable fill-in-the-blank template hint
                template = re.sub(r"（[^）]{6,}）|\([^)]{10,}\)", "（……）", s)
                found.append({
                    "category": cat_key,
                    "categoryLabel": cat_label,
                    "trigger": matched_pat,
                    "sentence": s,
                    "template": template[:160],
                })
                break

    return found


def cmd_extract(pdf_path: str, out_dir: str, max_figs: int = 8) -> Dict[str, Any]:
    try:
        import fitz  # PyMuPDF
    except ImportError:
        return {"ok": False, "error": "本机未安装 PyMuPDF (fitz)，请运行 pip install pymupdf"}

    p = Path(pdf_path).expanduser().resolve()
    if not p.exists():
        return {"ok": False, "error": f"找不到 PDF 文件：{p}"}

    out = Path(out_dir).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)

    doc = fitz.open(str(p))
    page_count = len(doc)
    pages_text: List[str] = []
    figures: List[Dict[str, Any]] = []
    seen_fig_keys = set()

    for pno in range(page_count):
        page = doc[pno]
        txt = page.get_text("text") or ""
        pages_text.append(txt)

        if len(figures) >= max_figs:
            continue

        pw, ph = page.rect.width, page.rect.height
        # Find caption lines on this page
        cap_lines = []
        for blk in page.get_text("dict").get("blocks", []):
            if blk.get("type") != 0:
                continue
            for ln in blk.get("lines", []):
                line_text = "".join(sp.get("text", "") for sp in ln.get("spans", [])).strip()
                if not line_text or len(line_text) > 180:
                    continue
                m_fig = CAP_RE.match(line_text)
                if m_fig:
                    # Exclude body references like "如图1所示..." or "Figure 1 shows..."
                    if re.search(r"^(?:Figure|Fig\.?)\s*\d+\s+(?:shows|illustrates|presents|reports|depicts|compares|displays)\b", line_text, re.I):
                        continue
                    if re.search(r"^图\s*[一二三四五六七八九十\d]+\s*(?:显示|表明|展示|呈现|对比|说明|可以看出)", line_text):
                        continue
                    num_id = m_fig.group(1) or m_fig.group(2)
                    fig_key = f"fig-{num_id}"
                    if fig_key not in seen_fig_keys:
                        cap_lines.append((fig_key, line_text, fitz.Rect(ln["bbox"])))

        visual_rects = _collect_visual_rects(fitz, page)
        merged_clusters = _merge_rects(fitz, visual_rects, gap=24.0)
        # Filter meaningful chart/diagram clusters
        big_clusters = [
            c for c in merged_clusters
            if c.width >= pw * 0.24 and c.height >= 72 and c.width * c.height >= 14000
        ]

        # Match each figure caption to its closest visual cluster (column-aware for 2-col journals!)
        used_clusters = set()
        for fig_key, cap_text, cap_rect in cap_lines:
            if len(figures) >= max_figs:
                break
            # Column-aware filtering so 2-column papers never pull in adjacent text column
            in_right_col = cap_rect.x0 >= pw * 0.45 and cap_rect.width <= pw * 0.54
            in_left_col = cap_rect.x1 <= pw * 0.55 and cap_rect.width <= pw * 0.54
            col_rects = [
                r for r in visual_rects
                if (not in_right_col or r.x0 >= pw * 0.43) and (not in_left_col or r.x1 <= pw * 0.57)
            ]
            col_clusters = _merge_rects(fitz, col_rects, gap=22.0)
            cand_clusters = [
                c for c in col_clusters
                if c.width >= pw * 0.20 and c.height >= 64 and c.width * c.height >= 11000
            ]
            if not cand_clusters:
                cand_clusters = big_clusters

            best_idx = -1
            best_dist = 1e9
            for ci, cl in enumerate(cand_clusters):
                key_id = (round(cl.x0), round(cl.y0), round(cl.x1), round(cl.y1))
                if key_id in used_clusters:
                    continue
                if cl.y1 <= cap_rect.y0 + 20:
                    dist = cap_rect.y0 - cl.y1
                elif cl.y0 >= cap_rect.y1 - 20:
                    dist = (cl.y0 - cap_rect.y1) + 25
                else:
                    dist = 0
                if dist < 130 and dist < best_dist:
                    best_dist = dist
                    best_idx = ci

            if best_idx >= 0:
                cl = cand_clusters[best_idx]
                used_clusters.add((round(cl.x0), round(cl.y0), round(cl.x1), round(cl.y1)))
                seen_fig_keys.add(fig_key)
                crop = fitz.Rect(cl)
                pad_x, pad_y = 12, 12
                crop = fitz.Rect(
                    max(pw * 0.44 if in_right_col else 0, crop.x0 - pad_x),
                    max(ph * 0.095, crop.y0 - pad_y),
                    min(pw * 0.56 if in_left_col else pw, crop.x1 + pad_x),
                    min(cap_rect.y0 - 2 if cl.y1 <= cap_rect.y0 + 18 else ph * 0.92, crop.y1 + pad_y),
                )
                if crop.width < 110 or crop.height < 64:
                    continue
                fname = f"fig_{len(figures) + 1:02d}_p{pno + 1}.png"
                fpath = out / fname
                scale = min(2.4, 1500.0 / max(crop.width, crop.height))
                pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), clip=crop, alpha=False)
                pix.save(str(fpath))
                palette = extract_image_palette(fpath, top_n=5)
                figures.append({
                    "id": fig_key,
                    "page": pno + 1,
                    "caption": cap_text[:180],
                    "fileName": fname,
                    "filePath": str(fpath),
                    "width": pix.width,
                    "height": pix.height,
                    "palette": palette,
                })

        # Fallback: if a page has prominent embedded charts/diagrams without matched caption
        if len(figures) < max_figs and not cap_lines:
            for info in page.get_image_info():
                if len(figures) >= max_figs:
                    break
                r = _norm_rect(fitz, fitz.Rect(info["bbox"]))
                if r.width < pw * 0.34 or r.height < 110:
                    continue
                if r.width > pw * 0.95 and r.height > ph * 0.85:
                    continue
                # Avoid tiny decorative logos on page 1 top
                if pno == 0 and r.y1 < ph * 0.18:
                    continue
                crop = fitz.Rect(max(0, r.x0 - 8), max(0, r.y0 - 8), min(pw, r.x1 + 8), min(ph, r.y1 + 8))
                fname = f"fig_{len(figures) + 1:02d}_p{pno + 1}.png"
                fpath = out / fname
                scale = min(2.2, 1400.0 / max(crop.width, crop.height))
                pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), clip=crop, alpha=False)
                pix.save(str(fpath))
                palette = extract_image_palette(fpath, top_n=5)
                # Try to find nearest text line as caption hint
                cap_hint = f"第 {pno + 1} 页核心图表"
                for blk in page.get_text("dict").get("blocks", []):
                    if blk.get("type") != 0:
                        continue
                    for ln in blk.get("lines", []):
                        lr = fitz.Rect(ln["bbox"])
                        if 0 <= lr.y0 - r.y1 <= 48 or 0 <= r.y0 - lr.y1 <= 48:
                            lt = "".join(sp.get("text", "") for sp in ln.get("spans", [])).strip()
                            if re.search(r"(?:图|Figure|Fig\.|表|Table)", lt, re.I) and len(lt) < 120:
                                cap_hint = lt
                                break
                figures.append({
                    "id": f"img-p{pno + 1}-{len(figures) + 1}",
                    "page": pno + 1,
                    "caption": cap_hint[:180],
                    "fileName": fname,
                    "filePath": str(fpath),
                    "width": pix.width,
                    "height": pix.height,
                    "palette": palette,
                })

    doc.close()

    full_text = "\n\n".join(pages_text)
    phrases = mine_academic_phrases(full_text)

    # Extract concise structured snippets (first 12k chars + ending conclusion 3k chars)
    clean_full = re.sub(r"\n{3,}", "\n\n", full_text).strip()
    if len(clean_full) > 15000:
        digest_text = clean_full[:11500] + "\n\n...[中间内容已精简]...\n\n" + clean_full[-3500:]
    else:
        digest_text = clean_full

    return {
        "ok": True,
        "pdfPath": str(p),
        "pageCount": page_count,
        "charCount": len(clean_full),
        "textDigest": digest_text,
        "figures": figures,
        "phrases": phrases,
    }


def main():
    parser = argparse.ArgumentParser(description="Zotero & Academic PDF Bridge")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_list = sub.add_parser("list")
    p_list.add_argument("--data-dir", default="")
    p_list.add_argument("--limit", type=int, default=300)

    p_ext = sub.add_parser("extract")
    p_ext.add_argument("--pdf", required=True)
    p_ext.add_argument("--out", required=True)
    p_ext.add_argument("--max-figs", type=int, default=8)

    args = parser.parse_args()
    if args.cmd == "list":
        res = cmd_list(args.data_dir, args.limit)
    else:
        res = cmd_extract(args.pdf, args.out, args.max_figs)

    sys.stdout.write(json.dumps(res, ensure_ascii=False))


if __name__ == "__main__":
    main()
