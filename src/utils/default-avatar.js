/* Clean neutral editorial avatar placeholder (offline SVG Data URL, zero CORS taint) */
const DEFAULT_AVATAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f5f4ef"/>
      <stop offset="100%" stop-color="#ebe8df"/>
    </linearGradient>
  </defs>
  <rect width="120" height="120" rx="60" fill="url(#bg)"/>
  <circle cx="60" cy="60" r="54" fill="none" stroke="#c96442" stroke-width="2.5" stroke-opacity="0.35"/>
  <path d="M40 76 L60 36 L80 76 M47 64 L73 64" fill="none" stroke="#141413" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="60" cy="84" r="3.5" fill="#c96442"/>
</svg>`;

export const DEFAULT_YING_AVATAR_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(DEFAULT_AVATAR_SVG)}`;
