/* Currency, IAL attribute parsing, and UTF-8 CSV export helpers */

export function formatMoney(amount, showSymbol = true) {
  const num = Number(amount) || 0;
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  const formatted = abs.toLocaleString("zh-CN", {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return showSymbol ? `${sign}¥${formatted}` : `${sign}${formatted}`;
}

export function formatMoneyCompact(amount) {
  const num = Number(amount) || 0;
  if (Math.abs(num) >= 10000) {
    const wan = num / 10000;
    return `¥${wan % 1 === 0 ? wan.toFixed(0) : wan.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}万`;
  }
  return formatMoney(num);
}

export function formatPercent(part, total) {
  const t = Number(total) || 0;
  if (t <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((Number(part) || 0) / t) * 100)));
}

/* Parse SiYuan block IAL string `{: key="val" custom-lit-status="reading"}` into an object */
export function parseIAL(ialStr) {
  const attrs = {};
  if (!ialStr || typeof ialStr !== "string") return attrs;
  const re = /([a-zA-Z0-9_-]+)="((?:\\.|[^"\\])*)"/g;
  let m;
  while ((m = re.exec(ialStr)) !== null) {
    attrs[m[1]] = m[2].replace(/\\"/g, '"').replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  }
  return attrs;
}

/* Trigger browser download of UTF-8 BOM CSV (Excel-safe Chinese) */
export function downloadCSV(filename, headers, rows) {
  const escCell = (val) => {
    const s = String(val ?? "");
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.map(escCell).join(","), ...rows.map((r) => r.map(escCell).join(","))];
  const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
