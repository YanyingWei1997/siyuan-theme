/* Date & time helpers (Monday-first, local timezone safe) */

const WEEKDAYS_ZH = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const WEEKDAYS_SHORT_ZH = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const MONTHS_ZH = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];

export function pad2(n) {
  return String(n).padStart(2, "0");
}

export function formatISODate(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseISODate(str) {
  if (!str || typeof str !== "string") return null;
  const m = str.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function todayISO() {
  return formatISODate(new Date());
}

export function addDaysISO(iso, delta) {
  const d = parseISODate(iso) || new Date();
  d.setDate(d.getDate() + delta);
  return formatISODate(d);
}

export function diffDaysISO(fromISO, toISO) {
  const a = parseISODate(fromISO);
  const b = parseISODate(toISO);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

export function getGreetingZh(date = new Date()) {
  const h = date.getHours();
  if (h < 6) return "夜深了";
  if (h < 11) return "早上好";
  if (h < 14) return "中午好";
  if (h < 18) return "下午好";
  return "晚上好";
}

export function formatClockTime(date = new Date()) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function formatClockDateZh(date = new Date()) {
  return `${date.getMonth() + 1}月${date.getDate()}日${WEEKDAYS_ZH[date.getDay()]}`;
}

export function formatMonthTitleZh(year, monthIndex) {
  return `${MONTHS_ZH[monthIndex]} ${year}`;
}

export function formatMonthNameZh(monthIndex) {
  return MONTHS_ZH[monthIndex];
}

export function formatShortMD(iso) {
  const d = parseISODate(iso);
  if (!d) return "";
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function formatRelativeDateZh(iso, refISO = todayISO()) {
  if (!iso) return "";
  const diff = diffDaysISO(refISO, iso);
  if (diff === 0) return "今天";
  if (diff === 1) return "明天";
  if (diff === -1) return "昨天";
  if (diff > 1 && diff <= 6) {
    const d = parseISODate(iso);
    return WEEKDAYS_ZH[d.getDay()];
  }
  if (diff < -1 && diff >= -7) {
    return `${Math.abs(diff)}天前`;
  }
  const d = parseISODate(iso);
  const ref = parseISODate(refISO);
  if (d.getFullYear() === ref.getFullYear()) {
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

export function formatLocalSiYuanTimestamp(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
}

export function formatSiYuanUpdated(updatedStr) {
  if (!updatedStr || updatedStr.length < 14) return "";
  const y = Number(updatedStr.slice(0, 4));
  const m = Number(updatedStr.slice(4, 6)) - 1;
  const d = Number(updatedStr.slice(6, 8));
  const hh = Number(updatedStr.slice(8, 10));
  const mm = Number(updatedStr.slice(10, 12));
  const dt = new Date(y, m, d, hh, mm);
  const now = new Date();
  const diffMin = Math.floor((now - dt) / 60000);
  if (diffMin < 1) return "刚刚";
  if (diffMin < 60) return `${diffMin}分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}小时前`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}天前`;
  return `${m + 1}/${d}`;
}

export function buildMonthGrid(year, monthIndex) {
  const first = new Date(year, monthIndex, 1);
  // Monday-first: Mon=0 ... Sun=6
  const startOffset = (first.getDay() + 6) % 7;
  const startDate = new Date(year, monthIndex, 1 - startOffset);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    cells.push({
      date: d,
      iso: formatISODate(d),
      day: d.getDate(),
      inMonth: d.getMonth() === monthIndex,
      weekdayShort: WEEKDAYS_SHORT_ZH[d.getDay()],
    });
  }
  // Drop trailing week if completely outside month
  if (cells.slice(35).every((c) => !c.inMonth)) {
    return cells.slice(0, 35);
  }
  return cells;
}

export function buildWeekGrid(anchorISO) {
  const d = parseISODate(anchorISO) || new Date();
  const monOffset = (d.getDay() + 6) % 7;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - monOffset);
  const cells = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    cells.push({
      date: cur,
      iso: formatISODate(cur),
      day: cur.getDate(),
      month: cur.getMonth() + 1,
      weekdayShort: WEEKDAYS_SHORT_ZH[cur.getDay()],
      weekdayZh: WEEKDAYS_ZH[cur.getDay()],
    });
  }
  return cells;
}

export function formatTimerMMSS(totalSec) {
  const clamped = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${pad2(m)}:${pad2(s)}`;
}

export function getStartOfWeekISO(refISO = todayISO()) {
  const d = parseISODate(refISO) || new Date();
  const monOffset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - monOffset);
  return formatISODate(d);
}

export function isTaskOverdue(task, refISO = todayISO()) {
  if (!task || task.status === "done") return false;
  if (task.dueDate && task.dueDate < refISO) return true;
  return false;
}

export function isTaskToday(task, refISO = todayISO()) {
  if (!task || task.status === "done") return false;
  return task.scheduledDate === refISO || task.dueDate === refISO;
}

export function isTaskUnscheduled(task) {
  if (!task || task.status === "done") return false;
  return !task.scheduledDate && !task.dueDate;
}

export function getEffectiveTaskDate(task) {
  return task.scheduledDate || task.dueDate || "";
}
