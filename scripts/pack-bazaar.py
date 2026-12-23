#!/usr/bin/env python3
"""Validate and package siyuan-plugin-carrot-home for SiYuan Community Bazaar."""

from __future__ import annotations

import json
import re
import struct
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
PACKAGE = DIST / "package.zip"

MAX_ICON_BYTES = 64 * 1024
MAX_PREVIEW_BYTES = 512 * 1024

REQUIRED_FILES = (
    "plugin.json",
    "index.js",
    "index.css",
    "icon.png",
    "preview.png",
    "README.md",
    "README.zh-CN.md",
    "CHANGELOG.md",
    "LICENSE",
    "scripts/zotero_paper_bridge.py",
)


def png_size(path: Path) -> tuple[int, int]:
    data = path.read_bytes()[:24]
    if len(data) != 24 or data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path.name} is not a valid PNG")
    return struct.unpack(">II", data[16:24])


def validate() -> dict[str, object]:
    missing = [rel for rel in REQUIRED_FILES if not (ROOT / rel).is_file()]
    if missing:
        raise FileNotFoundError(f"Missing required Bazaar files: {', '.join(missing)}")

    manifest = json.loads((ROOT / "plugin.json").read_text(encoding="utf-8"))
    for key in ("name", "author", "url", "version", "displayName", "description", "readme"):
        if not manifest.get(key):
            raise ValueError(f"plugin.json missing required field: {key}")

    if not re.fullmatch(r"\d+\.\d+\.\d+", str(manifest["version"])):
        raise ValueError(f"Invalid semver version: {manifest['version']}")

    if str(manifest["url"]).endswith("/") or str(manifest["url"]).endswith(".git"):
        raise ValueError("plugin.json url must not end with '/' or '.git'")

    icon_path = ROOT / "icon.png"
    preview_path = ROOT / "preview.png"
    icon_dim = png_size(icon_path)
    preview_dim = png_size(preview_path)
    icon_bytes = icon_path.stat().st_size
    preview_bytes = preview_path.stat().st_size

    if icon_bytes > MAX_ICON_BYTES:
        raise ValueError(f"icon.png exceeds 64KB limit ({icon_bytes} bytes)")
    if preview_bytes > MAX_PREVIEW_BYTES:
        raise ValueError(f"preview.png exceeds 512KB limit ({preview_bytes} bytes)")

    return {
        "name": manifest["name"],
        "version": manifest["version"],
        "icon": f"{icon_dim[0]}x{icon_dim[1]} ({icon_bytes/1024:.1f} KB)",
        "preview": f"{preview_dim[0]}x{preview_dim[1]} ({preview_bytes/1024:.1f} KB)",
    }


def build() -> None:
    info = validate()
    DIST.mkdir(exist_ok=True)
    if PACKAGE.exists():
        PACKAGE.unlink()
    with zipfile.ZipFile(PACKAGE, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel in REQUIRED_FILES:
            src = ROOT / rel
            # Enforce forward slashes and regular file entries per SiYuan Bazaar zip rules
            zf.write(src, arcname=rel.replace("\\", "/"))
    print(
        json.dumps(
            {**info, "package": str(PACKAGE), "packageKB": round(PACKAGE.stat().st_size / 1024, 1)},
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    build()
