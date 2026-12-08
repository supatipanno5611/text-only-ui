// Answer formats. Attach one to a question in content/copy.ts as `format`.
// People type loosely (95, born in '95, 5/3/1990, half past 7, 7pm …) and the answer is rewritten into one clean shape.
// Korean input (95년생이요, 오후 2시 반 …) is understood as well. Output is English, or Korean with lang "ko".
// This file imports nothing, so it can be tried directly with node.

export type Format =
  // 2000 → 2000, 95 → 1995
  | { type: "year"; min?: number; max?: number; retry?: string }
  // 170 → 170 cm, 1200 → 1,200 people
  | { type: "number"; unit?: string; min?: number; max?: number; integer?: boolean; retry?: string }
  // 1990-05-03, 19900503, 5/3/1990, May 3 1990 → May 3, 1990 (Nov 21 → this year)
  | { type: "date"; retry?: string }
  // 1430, 14:30, 2:30pm, half past 2 → 2:30 PM
  | { type: "time"; retry?: string }
  // One of the given options. A prefix is enough when it narrows to one (co → Coffee)
  | { type: "choice"; options: string[]; retry?: string };

export type FormatType = Format["type"];

// Language of the rewritten answer: 1995 / 1995년, May 3, 1990 / 1990년 5월 3일, 2:30 PM / 오후 2시 30분
export type Lang = "en" | "ko";

// shown: the answer as displayed, fill: what goes into {n} in later lines
export type Parsed = { shown: string; fill: string };

// Full-width digits (０-９) to plain digits
function halfWidth(s: string) {
  return s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

// Drop trailing punctuation and filler: "about", "maybe", "I think", Korean endings (요, 쯤 …)
const LEAD = /^(i think|i guess|maybe|about|around|roughly|approximately|approx\.?|probably|like|~|약|대략|한)\s*/i;
const TAIL = /(이에요|예요|입니다|이요|요|쯤|정도|경|에|or so|ish|i think|maybe|probably)$/i;
function tidy(s: string) {
  let t = halfWidth(s).trim().replace(/[.!~?,\s]+$/, "");
  let prev;
  do {
    prev = t;
    t = t.replace(LEAD, "").replace(TAIL, "").replace(/[.!~?,\s]+$/, "");
  } while (t !== prev);
  return t;
}

// Two-digit years: up to this year's last two digits → 2000s, above → 1900s (in 2026: 26 → 2026, 27 → 1927)
function fullYear(y: string) {
  const n = Number(y);
  if (y.length === 4) return n;
  const now = new Date().getFullYear();
  return n + (n <= now % 100 ? 2000 : 1900);
}

function parseYear(f: Extract<Format, { type: "year" }>, s: string, lang: Lang): Parsed | null {
  const t = tidy(s)
    .toLowerCase()
    .replace(/^(i was born in|born in|in|since|the year)\s*/, "")
    .replace(/^['’]/, "")
    .replace(/\s+/g, "")
    .replace(/(년생|년도|년|생)$/, "");
  if (!/^(\d{2}|\d{4})$/.test(t)) return null;
  const y = fullYear(t);
  if (y < (f.min ?? 1900) || y > (f.max ?? new Date().getFullYear())) return null;
  const shown = lang === "ko" ? `${y}년` : `${y}`;
  return { shown, fill: shown };
}

function parseNumber(f: Extract<Format, { type: "number" }>, s: string, lang: Lang): Parsed | null {
  let t = tidy(s);
  if (f.unit) t = t.split(f.unit).join("");
  t = t.replace(/[,\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  if (f.integer && !Number.isInteger(n)) return null;
  if ((f.min != null && n < f.min) || (f.max != null && n > f.max)) return null;
  // Korean puts the unit right after the number (172cm, 3명)
  const shown = `${n.toLocaleString("en-US")}${f.unit ? `${lang === "ko" ? "" : " "}${f.unit}` : ""}`;
  return { shown, fill: shown };
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

// "may", "May", "sept", "Sep." → 5, 9
function monthOf(word: string) {
  const w = word.toLowerCase().replace(/\.$/, "");
  if (w.length < 3) return 0;
  const i = MONTHS.findIndex((m) => m.startsWith(w) || (w === "sept" && m === "september"));
  return i + 1;
}

function realDate(y: number, m: number, d: number) {
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? { y, m, d } : null;
}

// A date as year, month, day numbers. null if it doesn't exist
export function dateOf(s: string): { y: number; m: number; d: number } | null {
  const t = tidy(s)
    .replace(/생$/, "")
    .replace(/(\d)(st|nd|rd|th)\b/gi, "$1")
    .replace(/^(on|the)\s+/i, "")
    .replace(/\s+of\s+/i, " ");
  const compact = t.replace(/\s/g, "");

  // Month written as a word: May 3 1990, May 3, 1990, 3 May 1990, Nov 21
  const word = t.match(/[a-z]+\.?/i);
  if (word) {
    const m = monthOf(word[0]);
    if (!m) return null;
    const nums = t.replace(word[0], " ").match(/\d+/g) ?? [];
    // No year (Nov 21): this year
    if (nums.length === 1) return realDate(new Date().getFullYear(), m, Number(nums[0]));
    if (nums.length !== 2) return null;
    const [a, b] = nums;
    const yi = a.length === 4 || (b.length !== 4 && Number(a) > 31) ? 0 : 1;
    const y = nums[yi];
    const d = nums[1 - yi];
    if (!/^(\d{2}|\d{4})$/.test(y)) return null;
    return realDate(fullYear(y), m, Number(d));
  }

  let parts: string[];
  if (/^\d{8}$/.test(compact)) parts = [compact.slice(0, 4), compact.slice(4, 6), compact.slice(6)];
  else if (/^\d{6}$/.test(compact)) parts = [compact.slice(0, 2), compact.slice(2, 4), compact.slice(4)];
  else {
    if (/[^\d년월일\s.\-/]/.test(t)) return null;
    parts = t.match(/\d+/g) ?? [];
  }
  if (parts.length !== 3) return null;
  // 5/3/1990 (month/day/year) when the year comes last
  if (parts[2].length === 4) parts = [parts[2], parts[0], parts[1]];
  if (!/^(\d{2}|\d{4})$/.test(parts[0])) return null;
  return realDate(fullYear(parts[0]), Number(parts[1]), Number(parts[2]));
}

function parseDate(s: string, lang: Lang): Parsed | null {
  const r = dateOf(s);
  if (!r) return null;
  if (lang === "ko") {
    const shown = `${r.y}년 ${r.m}월 ${r.d}일`;
    return { shown, fill: shown };
  }
  const name = MONTHS[r.m - 1];
  const shown = `${name[0].toUpperCase()}${name.slice(1)} ${r.d}, ${r.y}`;
  return { shown, fill: shown };
}

// A time as 24-hour numbers. sure: AM/PM was given, or it can't be misread (13+, 0, a leading 0 as in 02:30)
export function timeOf(s: string): { h: number; m: number; sure: boolean } | null {
  let t = tidy(s).toLowerCase().replace(/\s+/g, " ").trim();
  t = t.replace(/^(at|around|usually|by)\s+/, "").replace(/\s*o'?clock$/, "");
  if (t === "noon" || t === "midday" || t === "정오") return { h: 12, m: 0, sure: true };
  if (t === "midnight" || t === "자정") return { h: 0, m: 0, sure: true };
  // half past 7, quarter past 7, quarter to 8
  let rel = 0;
  let match: RegExpMatchArray | null;
  if ((match = t.match(/^(half|quarter) (past|after|to) (.+)$/))) {
    const mins = match[1] === "half" ? 30 : 15;
    rel = match[2] === "to" ? -mins : mins;
    t = match[3];
  }
  t = t.replace(/\s+/g, "");

  const pm = /(오후|저녁|밤|낮|pm|p\.m\.?|inthe(evening|afternoon)|tonight)/;
  const am = /(오전|새벽|아침|am|a\.m\.?|inthemorning)/;
  let half: "am" | "pm" | null = null;
  const night = /밤/.test(t);
  if (pm.test(t)) {
    half = "pm";
    t = t.replace(pm, "");
  } else if (am.test(t)) {
    half = "am";
    t = t.replace(am, "");
  }
  t = t.replace(/반$/, "30분").replace(/정각$/, "");

  let h: number;
  let m = 0;
  if ((match = t.match(/^(\d{1,2})[:시.](\d{1,2})?분?$/))) {
    h = Number(match[1]);
    m = match[2] ? Number(match[2]) : 0;
  } else if ((match = t.match(/^(\d{1,2})(\d{2})$/))) {
    h = Number(match[1]);
    m = Number(match[2]);
  } else if ((match = t.match(/^(\d{1,2})$/))) {
    h = Number(match[1]);
  } else return null;

  if (h > 24 || m > 59 || (rel && m)) return null;
  const sure = half !== null || h === 0 || h >= 13 || /^0\d/.test(t);
  if (h === 24) h = 0;
  if (half === "pm" && h < 12) h += 12;
  if ((half === "am" || night) && h === 12) h = 0; // 밤 12시 = midnight
  if (rel) {
    const total = (h * 60 + rel + 1440) % 1440;
    h = Math.floor(total / 60);
    m = total % 60;
  }
  return { h, m, sure };
}

// 24-hour numbers → "2:30 PM", or "오후 2시 30분" in Korean (on the hour: "오후 2시")
export function timeLabel(h: number, m: number, lang: Lang = "en") {
  if (lang === "ko") {
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h < 12 ? "오전" : "오후"} ${h12}시${m ? ` ${m}분` : ""}`;
  }
  const label = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${label}`;
}

function parseTime(s: string, lang: Lang): Parsed | null {
  const r = timeOf(s);
  if (!r) return null;
  const shown = timeLabel(r.h, r.m, lang);
  return { shown, fill: shown };
}

function parseChoice(f: Extract<Format, { type: "choice" }>, s: string): Parsed | null {
  const norm = (x: string) =>
    halfWidth(x)
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/[.!~?]+$/, "")
      .replace(/(이에요|예요|입니다|이요|요|please)$/, "");
  const t = norm(s);
  if (!t) return null;
  const pick = (list: string[]) => (list.length === 1 ? { shown: list[0], fill: list[0] } : null);
  const exact = f.options.find((o) => norm(o) === t);
  if (exact) return { shown: exact, fill: exact };
  return (
    pick(f.options.filter((o) => norm(o).startsWith(t))) ??
    pick(f.options.filter((o) => t.includes(norm(o))))
  );
}

export function parseAnswer(f: Format, s: string, lang: Lang = "en"): Parsed | null {
  switch (f.type) {
    case "year":
      return parseYear(f, s, lang);
    case "number":
      return parseNumber(f, s, lang);
    case "date":
      return parseDate(s, lang);
    case "time":
      return parseTime(s, lang);
    case "choice":
      return parseChoice(f, s);
  }
}

// Faint text shown after the caret while typing (170| cm, Co|ffee). Years show 년 in Korean (1995|년)
export function ghostFor(f: Format, draft: string, lang: Lang = "en"): string {
  const t = halfWidth(draft).trim();
  if (!t) return "";
  switch (f.type) {
    case "year":
      return lang === "ko" && /^\d+$/.test(t) ? "년" : "";
    case "number":
      return f.unit && /^\d[\d,.]*$/.test(t) ? `${lang === "ko" ? "" : " "}${f.unit}` : "";
    case "choice": {
      const lower = draft.toLowerCase();
      const hits = f.options.filter((o) => o.toLowerCase().startsWith(lower));
      return hits.length === 1 ? hits[0].slice(draft.length) : "";
    }
    default:
      return "";
  }
}

// Which mobile keyboard to show
export function inputModeFor(f: Format | undefined): "numeric" | "decimal" | "text" {
  if (!f) return "text";
  if (f.type === "year") return "numeric";
  if (f.type === "number") return "decimal";
  return "text";
}

// What the page asks again when an answer doesn't fit. {options} becomes the option list
export function retryText(f: Format, defaults: Record<FormatType, string>) {
  const text = f.retry ?? defaults[f.type];
  return f.type === "choice" ? text.replace("{options}", f.options.join(", ")) : text;
}
