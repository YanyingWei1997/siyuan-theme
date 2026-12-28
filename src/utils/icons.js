/* Clean inline SVG icons — zero external font/CDN dependencies */

export const TOPBAR_ICON_SVG = `<symbol id="iconCarrotHome" viewBox="0 0 24 24">
  <path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M3.5 10.6 12 3.8l8.5 6.8"/>
  <path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M5.8 9.2V19a1.5 1.5 0 0 0 1.5 1.5h9.4a1.5 1.5 0 0 0 1.5-1.5V9.2"/>
  <rect x="9.6" y="13.2" width="4.8" height="7.3" rx="1" fill="none" stroke="currentColor" stroke-width="1.75"/>
</symbol>`;

const S = (body, vb = "0 0 24 24", extra = "") =>
  `<svg viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;

export const ICONS = {
  search: S(`<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>`),
  plus: S(`<path d="M12 5v14M5 12h14"/>`),
  newDoc: S(`<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 18v-6M9 15h6"/>`),
  doc: S(`<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>`),
  folder: S(`<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>`),
  book: S(`<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>`),
  calendar: S(`<rect x="3" y="4" width="18" height="18" rx="2.5"/><path d="M16 2v4M8 2v4M3 10h18"/>`),
  calendarEdit: S(`<rect x="3" y="4" width="18" height="18" rx="2.5"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M9 15h6M12 12v6"/>`),
  clock: S(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`),
  timer: S(`<path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/>`),
  tomato: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6c-4.5 0-8 2.9-8 7.2 0 4.1 3.3 7.3 8 7.3s8-3.2 8-7.3C20 8.9 16.5 6 12 6z"/><path d="M12 6c0-2 1.2-3.2 2.5-3.5M12 6c-1.8-.3-3.2.2-4 1M12 6c1.8-.3 3.2.2 4 1"/></svg>`,
  bookmark: S(`<path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4z"/>`),
  pin: S(`<path d="M12 17v5M9 4h6l-1 6 3 3v1H7v-1l3-3z"/>`),
  settings: S(`<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>`),
  filter: S(`<path d="M4 6h16M7 12h10M10 18h4"/>`),
  kanban: S(`<rect x="3" y="4" width="5" height="16" rx="1.2"/><rect x="9.5" y="4" width="5" height="11" rx="1.2"/><rect x="16" y="4" width="5" height="14" rx="1.2"/>`),
  list: S(`<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>`),
  checkSquare: S(`<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 2.8 2.8L16 9.5"/>`),
  check: S(`<path d="m5 12.5 4.2 4.2L19 7"/>`),
  chevronLeft: S(`<path d="m15 18-6-6 6-6"/>`),
  arrowLeft: S(`<path d="M19 12H5M12 19l-7-7 7-7"/>`),
  chevronRight: S(`<path d="m9 18 6-6-6-6"/>`),
  chevronDown: S(`<path d="m6 9 6 6 6-6"/>`),
  chevronsLeft: S(`<path d="m11 17-5-5 5-5M18 17l-5-5 5-5"/>`),
  chevronsRight: S(`<path d="m6 17 5-5-5-5M13 17l5-5-5-5"/>`),
  more: S(`<circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/>`),
  grip: `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="3.5" r="1.25"/><circle cx="10.5" cy="3.5" r="1.25"/><circle cx="5.5" cy="8" r="1.25"/><circle cx="10.5" cy="8" r="1.25"/><circle cx="5.5" cy="12.5" r="1.25"/><circle cx="10.5" cy="12.5" r="1.25"/></svg>`,
  play: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4.5" height="14" rx="1.2"/><rect x="13.5" y="5" width="4.5" height="14" rx="1.2"/></svg>`,
  swap: S(`<path d="M7 16V4m0 0-3 3m3-3 3 3M17 8v12m0 0 3-3m-3 3-3-3"/>`),
  refresh: S(`<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>`),
  sort: S(`<path d="M8 6v12m0 0-3-3m3 3 3-3M16 18V6m0 0-3 3m3-3 3 3"/>`),
  expand: S(`<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>`),
  trash: S(`<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>`),
  edit: S(`<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/>`),
  penTool: S(`<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/>`),
  link: S(`<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>`),
  tag: S(`<path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.2" fill="currentColor"/>`),
  sparkles: S(`<path d="m12 3 1.8 4.8L18.5 9.5l-4.7 1.7L12 16l-1.8-4.8-4.7-1.7 4.7-1.7z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>`),
  sun: S(`<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>`),
  moon: S(`<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>`),
  image: S(`<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>`),
  archive: S(`<rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9M10 13h4"/>`),
  close: S(`<path d="M18 6 6 18M6 6l12 12"/>`),
  hourglass: S(`<path d="M6 2h12M6 22h12M7 2v4.5a5 5 0 0 0 5 5 5 5 0 0 0 5-5V2M7 22v-4.5a5 5 0 0 1 5-5 5 5 0 0 1 5 5V22"/>`),
  inbox: S(`<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>`),
  home: S(`<path d="m3 10.5 9-7.5 9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9 21v-6h6v6"/>`),
  bookOpen: S(`<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>`),
  flask: S(`<path d="M9 3h6M10 3v6.2L4.6 18.4A2 2 0 0 0 6.3 21h11.4a2 2 0 0 0 1.7-2.6L14 9.2V3"/><path d="M7.5 15h9"/>`),
  coins: S(`<circle cx="9" cy="10" r="6"/><path d="M15 8.2a6 6 0 1 1-4.8 9.6"/><path d="M9 7v6M7.5 10h3"/>`),
  wallet: S(`<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2"/><path d="M16 12h5v4h-5a2 2 0 0 1 0-4z"/>`),
  download: S(`<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>`),
  fileText: S(`<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>`),
  star: S(`<path d="m12 2.6 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4 6.2 20.5l1.1-6.5-4.7-4.6 6.5-.9z"/>`),
  alert: S(`<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>`),
  shield: S(`<path d="M12 3 4 6.5v5.3c0 4.6 3.4 8.7 8 9.7 4.6-1 8-5.1 8-9.7V6.5L12 3z"/><path d="m9 12 2 2 4-4"/>`),
  flag: S(`<path d="M4 21V4"/><path d="M4 5h13l-2.2 4.5L17 14H4"/>`),
  palette: S(`<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="7.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="10" r="1.2" fill="currentColor" stroke="none"/><path d="M12 21c1.6 0 2.5-1 2.5-2.2 0-1.1-.7-1.8-.7-2.6 0-.7.5-1.2 1.3-1.2h2.2A3.7 3.7 0 0 0 21 11.3"/>`),
  layoutCard: S(`<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M3 9h18M9 21V9"/>`),
  gantt: S(`<path d="M3 5h18M3 12h18M3 19h18"/><rect x="5" y="3.5" width="7" height="3" rx="1.5" fill="currentColor" stroke="none"/><rect x="10" y="10.5" width="8" height="3" rx="1.5" fill="currentColor" stroke="none"/><rect x="7" y="17.5" width="6" height="3" rx="1.5" fill="currentColor" stroke="none"/>`),
};

/* Hand-crafted wooden clothespin SVG (tilted via CSS on left vs right note) */
export function woodenClipSvg() {
  return `<svg class="ch-clip-svg" viewBox="0 0 20 34" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="chWood" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#c49a6c"/>
        <stop offset="48%" stop-color="#dbb485"/>
        <stop offset="100%" stop-color="#b58858"/>
      </linearGradient>
    </defs>
    <rect x="4" y="1.5" width="12" height="30.5" rx="3" fill="url(#chWood)" stroke="#8b6239" stroke-width="1"/>
    <line x1="10" y1="2" x2="10" y2="15" stroke="#8b6239" stroke-width="0.9" stroke-opacity="0.55"/>
    <rect x="3.2" y="14" width="13.6" height="3.2" rx="1" fill="#7d6e61" stroke="#5b4e43" stroke-width="0.7"/>
    <circle cx="10" cy="24.5" r="1.4" fill="#8b6239" fill-opacity="0.45"/>
  </svg>`;
}

/* Folded single twine rope loop hanging on a small brass/wood tack */
export function foldedRopeLoopSvg() {
  return `<svg class="ch-rope-loop-svg" viewBox="0 0 46 38" fill="none" aria-hidden="true">
    <path d="M12 9 C26 10, 38 14, 34 24 C30 32, 16 29, 13 20 C11 14, 15 11, 21 12" stroke="#a6845c" stroke-width="2.2" stroke-linecap="round" fill="none"/>
    <path d="M12 9 C24 12, 34 16, 31 24" stroke="#c8a77e" stroke-width="1" stroke-dasharray="2 3" stroke-linecap="round" fill="none"/>
    <circle cx="12" cy="9" r="4" fill="#b78b5b" stroke="#7c5733" stroke-width="1.2"/>
    <circle cx="11" cy="8" r="1.2" fill="#ebd2b0"/>
  </svg>`;
}
