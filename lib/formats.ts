// Answer formats. Attach one to a question in content/copy.ts as `format`.
// People type loosely (about 170cm, 5/3/1990, half past 7, 7pm …) and the answer is rewritten into one clean shape.
// Korean input (170이요, 90년 5월 3일생, 오후 2시 반 …) is understood as well. Output is English, or Korean with lang "ko".
// This file imports nothing, so it can be tried directly with node.

export type Format =
  // 170 → 170 cm, 1200 → 1,200 people
  | { type: "number"; unit?: string; min?: number; max?: number; integer?: boolean; retry?: string }
  // 1990-05-03, 19900503, 5/3/1990, May 3 1990 → May 3, 1990 (Nov 21, 11월 21일 → this year)
  // Relative days too: today, tomorrow, next friday, in 3 days, 내일, 모레, 다음 주 금요일, 3일 뒤
  | { type: "date"; retry?: string }
  // 1430, 14:30, 2:30pm, half past 2 → 2:30 PM
  | { type: "time"; retry?: string }
  // One of the given options. A prefix is enough when it narrows to one (co → Coffee)
  | { type: "choice"; options: string[]; retry?: string }
  // y, yes, yep, nope, 네, 응, ㅇㅇ, 아니, ㄴㄴ → Yes / No (예 / 아니요)
  | { type: "yesno"; retry?: string }
  // Any number of the options, split by commas or "and" (co, tea → Coffee and Tea). all / 다 → every option
  | { type: "multi"; options: string[]; retry?: string }
  // 30k, $1,200, 3만원, 1억 2천 → $30,000, $1,200, 30,000원 … Without a currency sign: currency, else $ in English and 원 in Korean
  | { type: "money"; currency?: "USD" | "KRW"; min?: number; max?: number; retry?: string }
  // 1h30m, 90 min, an hour and a half, 한 시간 반, 3년 2개월 → 1 hour 30 minutes, 3 years 2 months
  | { type: "duration"; retry?: string }
  // 4, 4점, four, ★★★★, 4/5 → 4 / 5 (out of max, 5 by default)
  | { type: "rating"; max?: number; retry?: string }
  // Checked and lowercased. A started domain is finished when it can only be one (jo@gm → jo@gmail.com)
  | { type: "email"; retry?: string }
  // 01012345678 → 010-1234-5678, 5551234567 → (555) 123-4567, +82 10 … → 010-…
  | { type: "phone"; retry?: string }
  // example.com → https://example.com
  | { type: "url"; retry?: string }
  // A number in a set unit, converted from others: 5'10" → 178 cm, 150 lb → 68 kg, 98.6 F → 37 °C
  // unit: mm cm m km in ft yd mi / g kg lb oz / ml l cup gal / °C °F
  | { type: "measure"; unit: string; min?: number; max?: number; retry?: string }
  // "i'm sam lee", "김철수입니다" → Sam Lee, 김철수
  | { type: "name"; retry?: string };

export type FormatType = Format["type"];

// Language of the rewritten answer: 170 cm / 170cm, May 3, 1990 / 1990년 5월 3일, 2:30 PM / 오후 2시 30분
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

// Today moved by some days, as year, month, day numbers
function shiftDays(days: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
}

const DAY_WORDS: Record<string, number> = {
  today: 0, tonight: 0, tomorrow: 1, tmr: 1, tmrw: 1, yesterday: -1,
  dayaftertomorrow: 2, thedayaftertomorrow: 2, daybeforeyesterday: -2, thedaybeforeyesterday: -2,
  오늘: 0, 내일: 1, 낼: 1, 모레: 2, 글피: 3, 어제: -1, 그제: -2, 그저께: -2,
};
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WEEKDAYS_KO = "일월화수목금토";

// tomorrow, in 3 days, 2 weeks ago, friday, next friday, 내일, 3일 뒤, 금요일, 다음 주 금요일.
// "friday", "금요일": the coming one (today counts). "next friday", "다음 주 금요일": in next week (weeks start on Monday)
function relativeDay(s: string) {
  const c = s.toLowerCase().replace(/\s+/g, "");
  if (c in DAY_WORDS) return shiftDays(DAY_WORDS[c]);
  let m = c.match(/^in(\d+)(days?|weeks?)$/) ?? c.match(/^(\d+)(days?|weeks?|일|주)(later|fromnow|ago|뒤|후|전)$/);
  if (m) {
    const n = Number(m[1]) * (/^(w|주)/.test(m[2]) ? 7 : 1);
    return shiftDays(m[3] === "ago" || m[3] === "전" ? -n : n);
  }
  m = c.match(/^(this|next|coming|thiscoming|이번주|금주|다음주|담주|다다음주)?(?:on)?([a-z]+|[일월화수목금토](?:요일|욜))$/);
  if (!m) return null;
  const w = m[2];
  const wd = /^[a-z]/.test(w) ? (w.length >= 3 ? WEEKDAYS.findIndex((d) => d.startsWith(w)) : -1) : WEEKDAYS_KO.indexOf(w[0]);
  if (wd < 0) return null;
  const today = new Date().getDay();
  const weeks = { next: 1, 다음주: 1, 담주: 1, 다다음주: 2, 이번주: 0, 금주: 0 }[m[1] ?? ""];
  // A day in this week (0) or a later one, counted from Monday
  if (weeks !== undefined) return shiftDays(((wd + 6) % 7) - ((today + 6) % 7) + weeks * 7);
  return shiftDays((wd - today + 7) % 7);
}

// A date as year, month, day numbers. null if it doesn't exist
export function dateOf(s: string): { y: number; m: number; d: number } | null {
  const t = tidy(s)
    .replace(/생$/, "")
    .replace(/(\d)(st|nd|rd|th)\b/gi, "$1")
    .replace(/^(on|the)\s+/i, "")
    .replace(/\s+of\s+/i, " ");
  const rel = relativeDay(t);
  if (rel) return rel;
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
    // No year (11월 21일): this year
    if (parts.length === 2 && /월/.test(t)) return realDate(new Date().getFullYear(), Number(parts[0]), Number(parts[1]));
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

const YES = /^(y|ye|yes|yep|yup|yeah|yea|ya|yah|sure|ok|okay|k|ofcourse|definitely|absolutely|certainly|correct|right|true|네|넵|넹|네네|예|응|웅|어|엉|ㅇ|ㅇㅇ|ㅇㅇㅇ|ㅇㅋ|그래|그래요|그럼|그럼요|맞아|맞아요|맞음|맞습니다|물론|물론이죠|당연|당연하지|당연하죠|오케이|좋아|좋아요|있어|있어요|있음|있습니다)$/;
const NO = /^(n|no|nope|nah|na|never|not|nay|false|아니|아니요|아뇨|아니오|아니야|아님|노|놉|ㄴ|ㄴㄴ|ㄴㄴㄴ|안|싫어|싫어요|없어|없어요|없음|없습니다)$/;

// The whole answer, or else its first word (yes I have, 네 써 봤어요)
function parseYesNo(s: string, lang: Lang): Parsed | null {
  const t = halfWidth(s).toLowerCase().trim().replace(/[.!~?,]+$/, "");
  const first = t.split(/[\s,.!~]+/)[0];
  const whole = t.replace(/\s+/g, "");
  const yes = YES.test(whole) || YES.test(first);
  const no = NO.test(whole) || NO.test(first);
  if (yes === no) return null;
  const shown = lang === "ko" ? (yes ? "예" : "아니요") : yes ? "Yes" : "No";
  return { shown, fill: shown };
}

// Separators between picks: commas, slashes, and, 그리고, 하고, 랑 …
const PICKS = /\s*(?:[,、/&+]|\band\b|\bor\b|그리고|이랑|하고|랑|및)\s*/i;
const ALL = /^(all|everything|all of them|both|전부|다|모두|둘 다|전부 다|다요|전부요|모두요|다 써요)$/;

// Spoken list: A, A and B, A, B and C (Korean: A, B, C)
function listOf(items: string[], lang: Lang) {
  if (lang === "ko" || items.length < 2) return items.join(", ");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function parseMulti(f: Extract<Format, { type: "multi" }>, s: string, lang: Lang): Parsed | null {
  const t = halfWidth(s).trim().replace(/[.!~?]+$/, "");
  if (ALL.test(t.toLowerCase())) return { shown: listOf(f.options, lang), fill: listOf(f.options, lang) };
  const choice = { type: "choice" as const, options: f.options };
  const picks: string[] = [];
  for (const piece of t.split(PICKS).filter(Boolean)) {
    // A whole piece first (Ice cream), then each word in it (coffee tea)
    const one = (x: string) => parseChoice(choice, x) ?? parseChoice(choice, x.replace(/(와|과|도)$/, ""));
    const hit = one(piece);
    const hits = hit ? [hit] : piece.split(/\s+/).map(one);
    if (hits.some((h) => !h)) return null;
    for (const h of hits) if (!picks.includes(h!.shown)) picks.push(h!.shown);
  }
  if (!picks.length) return null;
  const shown = listOf(picks, lang);
  return { shown, fill: shown };
}

// 3천5백 → 3500, 2천 → 2000, 1.5 → 1.5
function smallKo(t: string) {
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  let total = 0;
  let rest = t;
  for (const [u, v] of [["천", 1000], ["백", 100], ["십", 10]] as const) {
    const i = rest.indexOf(u);
    if (i < 0) continue;
    const head = rest.slice(0, i);
    if (head && !/^\d+(\.\d+)?$/.test(head)) return null;
    total += (head ? Number(head) : 1) * v;
    rest = rest.slice(i + 1);
  }
  if (rest) {
    if (!/^\d+$/.test(rest)) return null;
    total += Number(rest);
  }
  return total;
}

// 30k, 1.2m, 3만5천, 1억 2천(만) → a plain amount
function amountOf(t: string) {
  const m = t.match(/^(\d+(?:\.\d+)?)(k|thousand|m|mil|million|mm|b|bn|billion)?$/);
  if (m) {
    const scale: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mil: 1e6, million: 1e6, mm: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };
    return Number(m[1]) * (m[2] ? scale[m[2]] : 1);
  }
  if (!/^[\d.조억만천백십]+$/.test(t)) return null;
  let total = 0;
  let rest = t;
  for (const [u, v] of [["조", 1e12], ["억", 1e8], ["만", 1e4]] as const) {
    const i = rest.indexOf(u);
    if (i < 0) continue;
    const n = smallKo(rest.slice(0, i) || "1");
    if (n == null) return null;
    total += n * v;
    rest = rest.slice(i + 1);
  }
  if (rest) {
    let n = smallKo(rest);
    if (n == null) return null;
    // 1억 2천 means 1억 2천만
    if (total && !t.includes("만") && /[천백십]$/.test(rest)) n *= 1e4;
    total += n;
  }
  return total;
}

function parseMoney(f: Extract<Format, { type: "money" }>, s: string, lang: Lang): Parsed | null {
  let t = tidy(s).toLowerCase();
  const usd = /\$|달러|dollars?|bucks?|usd/;
  const krw = /₩|원|won|krw/;
  const found = usd.test(t) ? "USD" : krw.test(t) ? "KRW" : null;
  t = t.replace(new RegExp(`${usd.source}|${krw.source}`, "g"), "").replace(/[,\s]/g, "");
  const raw = amountOf(t);
  if (raw == null || !raw) return null;
  const currency = found ?? f.currency ?? (lang === "ko" ? "KRW" : "USD");
  const n = currency === "KRW" ? Math.round(raw) : Math.round(raw * 100) / 100;
  if ((f.min != null && n < f.min) || (f.max != null && n > f.max)) return null;
  const digits = n.toLocaleString("en-US", currency === "USD" && !Number.isInteger(n) ? { minimumFractionDigits: 2 } : {});
  const shown =
    currency === "KRW" ? (lang === "ko" ? `${digits}원` : `₩${digits}`) : lang === "ko" ? `${digits}달러` : `$${digits}`;
  return { shown, fill: shown };
}

const EN_NUMS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90,
};
const KO_NUMS: Record<string, number> = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 };
const DUR_UNITS: [string, string][] = [
  ["years?|yrs?|년|해|y", "y"],
  ["months?|mos?|개월|달", "mo"],
  ["weeks?|wks?|주일|주|w", "w"],
  ["days?|일|d", "d"],
  ["hours?|hrs?|시간|h", "h"],
  ["minutes?|mins?|분|m", "min"],
  ["seconds?|secs?|초|s", "s"],
];
const DUR_KEY = new Map<string, string>();
const DUR = new RegExp(
  `(\\d+(?:\\.\\d+)?)\\s*(${DUR_UNITS.flatMap(([a]) => a.split("|")).sort((a, b) => b.length - a.length).join("|")})(?![a-z])(\\s*반)?`,
  "g",
);
function durKey(unit: string) {
  if (!DUR_KEY.size) for (const [a, k] of DUR_UNITS) for (const x of a.split("|")) DUR_KEY.set(x, k);
  for (const [x, k] of DUR_KEY) if (new RegExp(`^(?:${x})$`).test(unit)) return k;
  return "";
}
const DUR_SECONDS: Record<string, number> = { d: 86400, h: 3600, min: 60, s: 1 };

// A length of time, kept as months (years, months), weeks and seconds (days … seconds)
export function durationOf(s: string) {
  let t = halfWidth(s).toLowerCase().trim().replace(/[.!~?]+$/, "");
  const hm = t.replace(/\s/g, "").match(/^(\d+):(\d{2})$/);
  if (hm) t = `${hm[1]}h ${hm[2]}m`;
  t = t
    .replace(/half\s+an?\s+hour|half\s+hour/g, "30 minutes")
    .replace(/\s*and\s+a\s+half/g, " 반")
    .replace(/하루/g, "1일").replace(/이틀/g, "2일").replace(/사흘/g, "3일").replace(/나흘/g, "4일")
    .replace(/반\s*년/g, "6개월").replace(/반\s*시간/g, "30분")
    .replace(/\b(an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety)\b(?=\s*[a-z])/g, (w) => String(EN_NUMS[w]))
    .replace(/(열\s*)?(한|두|세|네|다섯|여섯|일곱|여덟|아홉)?\s*(?=시간|달|해)/g, (w, ten: string | undefined, one: string | undefined) =>
      ten || one ? String((ten ? 10 : 0) + (one ? KO_NUMS[one] : 0)) : w,
    );
  let months = 0;
  let weeks = 0;
  let secs = 0;
  let any = false;
  const left = t.replace(DUR, (_, num: string, unit: string, half: string | undefined) => {
    const k = durKey(unit);
    const n = Number(num) + (half ? 0.5 : 0);
    any = true;
    if (k === "y") months += n * 12;
    else if (k === "mo") months += n;
    else if (k === "w") weeks += n;
    else secs += n * DUR_SECONDS[k];
    return " ";
  });
  const filler = /(about|around|roughly|approximately|maybe|like|or so|ish|and|약|대략|정도|쯤|가량|걸려요|걸립니다|걸려|이요|이에요|예요|입니다|요|그리고|하고|[,&+~]|\s)/g;
  if (!any || left.replace(filler, "")) return null;
  // Fractions spill into the next smaller unit: 1.5 months = 1 month 15 days
  secs += (months % 1) * 30 * 86400 + (weeks % 1) * 7 * 86400;
  months = Math.floor(months);
  weeks = Math.floor(weeks);
  secs = Math.round(secs);
  if (!months && !weeks && !secs) return null;
  return { months, weeks, secs };
}

function parseDuration(s: string, lang: Lang): Parsed | null {
  const r = durationOf(s);
  if (!r) return null;
  const parts: [number, string, string][] = [
    [Math.floor(r.months / 12), "year", "년"],
    [r.months % 12, "month", "개월"],
    [r.weeks, "week", "주"],
    [Math.floor(r.secs / 86400), "day", "일"],
    [Math.floor((r.secs % 86400) / 3600), "hour", "시간"],
    [Math.floor((r.secs % 3600) / 60), "minute", "분"],
    [r.secs % 60, "second", "초"],
  ];
  const shown = parts
    .filter(([n]) => n)
    .map(([n, en, ko]) => (lang === "ko" ? `${n}${ko}` : `${n} ${en}${n === 1 ? "" : "s"}`))
    .join(" ");
  return { shown, fill: shown };
}

const EN_SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const KO_SMALL = ["영", "하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];

function parseRating(f: Extract<Format, { type: "rating" }>, s: string, lang: Lang): Parsed | null {
  const max = f.max ?? 5;
  const raw = halfWidth(s).trim();
  let v: number;
  if (/^[★☆⭐✩\s]+$/.test(raw)) v = (raw.match(/[★⭐]/g) ?? []).length;
  else {
    let t = tidy(raw).toLowerCase().replace(/\s+/g, " ");
    const word = EN_SMALL.indexOf(t.replace(/\s*stars?$/, ""));
    const koWord = KO_SMALL.indexOf(t.replace(/\s*(점|개)$/, ""));
    if (word >= 0) t = String(word);
    else if (koWord >= 0) t = String(koWord);
    // 4, 4점, 4 stars, 4/5, 4 out of 5, 5점 만점에 4점
    const of = t.match(/^(\d+)\s*점?\s*만점에\s*(\d+(?:\.\d+)?)\s*점?$/);
    const m = of ? [of[0], of[2], of[1]] : t.match(/^(\d+(?:\.\d+)?)\s*(?:(?:\/|out of)\s*(\d+))?\s*(?:stars?|점|개|별)?$/);
    if (!m) return null;
    v = Number(m[1]);
    if (m[2]) v = (v / Number(m[2])) * max;
  }
  v = Math.round(v * 2) / 2;
  if (v < 0 || v > max) return null;
  const shown = lang === "ko" ? `${max}점 만점에 ${v}점` : `${v} / ${max}`;
  return { shown, fill: shown };
}

// Common mail domains, most used first. A started domain is finished when only one fits
const MAIL_DOMAINS: Record<Lang, string[]> = {
  en: ["gmail.com", "outlook.com", "yahoo.com", "icloud.com", "hotmail.com", "proton.me"],
  ko: ["naver.com", "gmail.com", "daum.net", "hanmail.net", "kakao.com", "nate.com"],
};
function domainFor(part: string, lang: Lang) {
  if (!part || part.includes(".")) return null;
  const hits = MAIL_DOMAINS[lang].filter((d) => d.startsWith(part));
  return hits.length === 1 ? hits[0] : null;
}

function parseEmail(s: string, lang: Lang): Parsed | null {
  const t = halfWidth(s).trim().replace(/＠/g, "@").toLowerCase();
  const short = t.match(/^([a-z0-9._%+-]+)@([a-z0-9-]+)$/);
  const full = short ? domainFor(short[2], lang) : null;
  const m = (full ? `${short![1]}@${full}` : t).match(/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/);
  if (!m) return null;
  return { shown: m[0], fill: m[0] };
}

function parsePhone(s: string): Parsed | null {
  const t = tidy(s);
  if (!/^\+?[\d\s\-.()]+$/.test(t)) return null;
  let d = t.replace(/\D/g, "");
  if (t.startsWith("+")) {
    if (d.startsWith("82")) d = `0${d.slice(2)}`;
    else if (d.startsWith("1") && d.length === 11) d = d.slice(1);
    else return d.length >= 8 && d.length <= 15 ? { shown: `+${d}`, fill: `+${d}` } : null;
  }
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  let m: RegExpMatchArray | null;
  let shown: string;
  if ((m = d.match(/^(02)(\d{3,4})(\d{4})$/)) || (m = d.match(/^(0\d{2})(\d{3,4})(\d{4})$/))) shown = `${m[1]}-${m[2]}-${m[3]}`;
  else if ((m = d.match(/^(1[5-9]\d{2})(\d{4})$/))) shown = `${m[1]}-${m[2]}`;
  else if ((m = d.match(/^([2-9]\d{2})(\d{3})(\d{4})$/))) shown = `(${m[1]}) ${m[2]}-${m[3]}`;
  else return null;
  return { shown, fill: shown };
}

function parseUrl(s: string): Parsed | null {
  const word = halfWidth(s)
    .trim()
    .split(/\s+/)
    .find((w) => /\./.test(w) && !/@/.test(w));
  if (!word) return null;
  let t = word.replace(/[가-힣]+$/, "").replace(/[.,!?)]+$/, "");
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = `https://${t}`;
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname)) return null;
  const shown = u.pathname === "/" && !u.search && !u.hash ? u.origin : u.href;
  return { shown, fill: shown };
}

// Units for measure: dimension, size in the base unit (m, kg, l), and how people write it
type Unit = { dim: "len" | "mass" | "vol" | "temp"; size: number; names: string };
const UNITS: Record<string, Unit> = {
  mm: { dim: "len", size: 0.001, names: "mm|millimeters?|millimetres?|밀리미터|밀리" },
  cm: { dim: "len", size: 0.01, names: "cm|centimeters?|centimetres?|센티미터|센티|센치|㎝" },
  m: { dim: "len", size: 1, names: "m|meters?|metres?|미터" },
  km: { dim: "len", size: 1000, names: "km|kilometers?|kilometres?|킬로미터|키로미터|킬로|키로|㎞" },
  in: { dim: "len", size: 0.0254, names: 'in|inch|inches|인치|"|″|”' },
  ft: { dim: "len", size: 0.3048, names: "ft|feet|foot|피트|'|′|’" },
  yd: { dim: "len", size: 0.9144, names: "yd|yds|yards?|야드" },
  mi: { dim: "len", size: 1609.344, names: "mi|miles?|마일" },
  g: { dim: "mass", size: 0.001, names: "g|grams?|그램|㎎" },
  kg: { dim: "mass", size: 1, names: "kg|kgs|kilos?|kilograms?|킬로그램|킬로|키로|㎏" },
  lb: { dim: "mass", size: 0.45359237, names: "lb|lbs|pounds?|파운드" },
  oz: { dim: "mass", size: 0.028349523125, names: "oz|ounces?|온스" },
  ml: { dim: "vol", size: 0.001, names: "ml|milliliters?|millilitres?|밀리리터|밀리|㎖" },
  l: { dim: "vol", size: 1, names: "l|liters?|litres?|리터|ℓ" },
  cup: { dim: "vol", size: 0.2365882365, names: "cups?|컵" },
  gal: { dim: "vol", size: 3.785411784, names: "gal|gallons?|갤런" },
  "°C": { dim: "temp", size: 1, names: "°c|℃|c|celsius|섭씨|도" },
  "°F": { dim: "temp", size: 1, names: "°f|℉|f|fahrenheit|화씨" },
};

function toBase(key: string, n: number) {
  return key === "°F" ? ((n - 32) * 5) / 9 : n * UNITS[key].size;
}
function fromBase(key: string, n: number) {
  return key === "°F" ? (n * 9) / 5 + 32 : n / UNITS[key].size;
}

function parseMeasure(f: Extract<Format, { type: "measure" }>, s: string, lang: Lang): Parsed | null {
  const target = UNITS[f.unit];
  if (!target) return null;
  let t = tidy(s).toLowerCase();
  let n: number;
  if (/^-?\d+(\.\d+)?$/.test(t.replace(/,/g, ""))) n = Number(t.replace(/,/g, ""));
  else {
    // 5'10 → 5 ft 10 in, 1m 75 → 1 m 75 cm, 섭씨 36.5도 → 36.5 °C
    t = t
      .replace(/(\d)\s*('|′|’|ft|feet|foot|피트)\s*(\d+(?:\.\d+)?)$/, "$1ft $3in")
      .replace(/(\d)\s*(m|미터)\s*(\d+)$/, "$1m $3cm")
      .replace(/(\d)\s*(lbs?|파운드)\s*(\d+(?:\.\d+)?)$/, "$1lb $3oz")
      .replace(/화씨\s*(-?\d+(?:\.\d+)?)\s*도?/, "$1°f")
      .replace(/섭씨\s*(-?\d+(?:\.\d+)?)\s*도?/, "$1°c");
    const keys = Object.keys(UNITS).filter((k) => UNITS[k].dim === target.dim);
    // Unit names are regex pieces (pounds? = pound or pounds). Longest first, so km wins over m
    const names = keys.flatMap((k) => UNITS[k].names.split("|").map((x) => [x, k] as const)).sort((a, b) => b[0].length - a[0].length);
    const re = new RegExp(`(-?\\d+(?:\\.\\d+)?)\\s*(${names.map(([x]) => x).join("|")})(?![a-z])`, "g");
    let base = 0;
    let terms = 0;
    const left = t.replace(re, (_, num: string, unit: string) => {
      const key = names.find(([x]) => new RegExp(`^(?:${x})$`).test(unit))![1];
      base += toBase(key, Number(num));
      terms++;
      return " ";
    });
    if (!terms || left.replace(/(and|[,\s])/g, "") || (target.dim === "temp" && terms > 1)) return null;
    const exact = fromBase(f.unit, base);
    n = Number(exact.toPrecision(3));
    if (Math.abs(n) >= 100) n = Math.round(exact);
  }
  if ((f.min != null && n < f.min) || (f.max != null && n > f.max)) return null;
  const shown = `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}${lang === "ko" ? "" : " "}${f.unit}`;
  return { shown, fill: shown };
}

// "i'm sam lee", "my name is Sam", "저는 김철수입니다", "민지예요" → Sam Lee, Sam, 김철수, 민지
function parseName(s: string): Parsed | null {
  let t = halfWidth(s).trim().replace(/[.!~?,]+$/, "");
  t = t
    .replace(/^(hi|hello|hey|안녕하세요|안녕)[,!.\s]+/i, "")
    .replace(/^(i'?m|i am|my name is|my name's|name's|it's|its|this is|you can call me|call me|just)\s+/i, "")
    .replace(/^(저는|전|나는|난|제 이름은|내 이름은|이름은)\s*/, "")
    .replace(/\s*(이라고\s*(합니다|해요|해|불러\s*주세요)|라고\s*(합니다|해요|해|불러\s*주세요)|입니다|이에요|예요|이요|요)$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t || t.length > 50 || /[\d@#$%^&*=<>{}[\]\\|/_]/.test(t)) return null;
  // All lowercase or all capitals → Sam Lee, Mary-Jane. Mixed case (McDonald) stays as typed
  const shown = t
    .split(" ")
    .map((w) => (w === w.toLowerCase() || w === w.toUpperCase() ? w.toLowerCase().replace(/(^|[-'])\p{L}/gu, (c) => c.toUpperCase()) : w))
    .join(" ");
  return { shown, fill: shown };
}

export function parseAnswer(f: Format, s: string, lang: Lang = "en"): Parsed | null {
  switch (f.type) {
    case "number":
      return parseNumber(f, s, lang);
    case "date":
      return parseDate(s, lang);
    case "time":
      return parseTime(s, lang);
    case "choice":
      return parseChoice(f, s);
    case "yesno":
      return parseYesNo(s, lang);
    case "multi":
      return parseMulti(f, s, lang);
    case "money":
      return parseMoney(f, s, lang);
    case "duration":
      return parseDuration(s, lang);
    case "rating":
      return parseRating(f, s, lang);
    case "email":
      return parseEmail(s, lang);
    case "phone":
      return parsePhone(s);
    case "url":
      return parseUrl(s);
    case "measure":
      return parseMeasure(f, s, lang);
    case "name":
      return parseName(s);
  }
}

// Faint text shown after the caret while typing (170| cm, Co|ffee)
export function ghostFor(f: Format, draft: string, lang: Lang = "en"): string {
  const t = halfWidth(draft).trim();
  if (!t) return "";
  switch (f.type) {
    case "number":
      return f.unit && /^\d[\d,.]*$/.test(t) ? `${lang === "ko" ? "" : " "}${f.unit}` : "";
    case "measure":
      return /^\d[\d,.]*$/.test(t) ? `${lang === "ko" ? "" : " "}${f.unit}` : "";
    case "rating":
      return /^\d(\.5)?$/.test(t) ? (lang === "ko" ? "점" : ` / ${f.max ?? 5}`) : "";
    case "choice":
      return restOf(f.options, draft);
    case "multi":
      // The pick being typed now: the part after the last comma, "and" …
      return restOf(f.options, draft.split(PICKS).at(-1) ?? "");
    case "email": {
      const m = t.toLowerCase().match(/@([a-z0-9-]+)$/);
      const d = m ? domainFor(m[1], lang) : null;
      return d ? d.slice(m![1].length) : "";
    }
    default:
      return "";
  }
}

// The rest of the one option this start fits (Co → ffee)
function restOf(options: string[], start: string) {
  if (!start) return "";
  const lower = start.toLowerCase();
  const hits = options.filter((o) => o.toLowerCase().startsWith(lower));
  return hits.length === 1 ? hits[0].slice(start.length) : "";
}

// What the page asks again when an answer doesn't fit. {options} becomes the option list
export function retryText(f: Format, defaults: Record<FormatType, string>) {
  const text = f.retry ?? defaults[f.type];
  return f.type === "choice" || f.type === "multi" ? text.replace("{options}", f.options.join(", ")) : text;
}
