// 쪽 넘김 계산. 화면 그리기와 떨어져 있어서 어느 페이지에서나 쓸 수 있다 (components/pager.tsx 가 쓰는 예).
//
// 정한 규칙
// - 글 전체를 한 문단으로 잇는다(원문 줄바꿈·빈 줄은 띄어쓰기 하나). 대화와 같다.
// - 쪽은 문장 경계에서 끝난다. 다음 문장이 다 안 들어가면 그 문장은 다음 쪽으로 넘기고 이 쪽 아래는 비워 둔다.
//   한 문장이 한 쪽보다 길 때만 쪽을 꽉 채워 자르고, 잘린 단어는 다음 쪽 첫머리에 다시 보여 준다(lead)
//   (`도르` / `래` → 이 쪽 끝 `도르`, 다음 쪽 첫머리 `도르래`).
// - 문장은 . ? ! … 로 나눈다. "1-5." 같은 번호는 뒤 문장에 붙인다.
//   대화처럼 문장을 이미 알면 prepare 대신 { text, sents } 를 직접 만들어 넘긴다.
// - 초점은 '조각'(한 쪽 안에 든 문장 부분) 단위로 옮긴다. 한 문장이 두 쪽에 걸치면 조각이 둘이다.

export type Span = { start: number; end: number };
// 쪽. start~end 가 이 쪽에서 새로 나오는 글. lead 가 있으면 lead~start 는 앞 쪽 끝에서 잘린 단어의 앞부분을 다시 보여 주는 것
export type Page = Span & { lead?: number };
export type Piece = Span & { sent: number; page: number };

// 문장 끝: . ? ! … 뒤에 닫는 따옴표·괄호가 붙을 수 있고, 그 뒤가 공백이나 글 끝
const SENTENCE = /\S.*?(?:[.?!…]+["'”’)」』]*(?=\s|$)|$)/g;

// 글을 한 문단으로 잇고 문장으로 나눈다
export function prepare(raw: string): { text: string; sents: Span[] } {
  const text = raw.replace(/\s+/g, " ").trim();
  const sents: Span[] = [];
  let carry = -1; // "8-9." 같은 번호는 뒤 문장에 붙인다
  for (const m of text.matchAll(SENTENCE)) {
    const start = carry >= 0 ? carry : m.index;
    carry = -1;
    const end = m.index + m[0].length;
    if (/^[\d.\-–]+$/.test(m[0]) && end < text.length) {
      carry = start;
      continue;
    }
    sents.push({ start, end });
  }
  return { text, sents };
}

// 시작 위치로 정렬된 목록에서 offset 이 든(또는 그 앞의 마지막) 항목 번호
export function indexAt(list: { start: number }[], offset: number) {
  let lo = 0;
  let hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (list[mid].start <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

const isGap = (ch: string | undefined) => ch === undefined || ch === " " || ch === "\n";
// 여기서 문장이 끝났다: . ? ! … 뒤에 닫는 따옴표·괄호가 붙을 수 있다
const SENTENCE_END = /[.?!…]["'”’)」』]*$/;

// 숨긴 측정 칸(box)에 글을 채워 보고, 높이 h 를 넘는 첫 글자를 찾아 쪽을 나눈다.
// box 는 보이는 글 칸과 폭·글씨가 같아야 한다. 글이 길면 앞에서부터 조금씩(chunk) 잰다.
// from·lead: 앞쪽은 그대로 두고 from 부터 다시 잴 때. 그 쪽의 lead 를 같이 준다
export function paginate(text: string, box: HTMLElement, h: number, from = 0, lead?: number): Page[] {
  const pages: Page[] = [];
  const p = document.createElement("p");
  const node = document.createTextNode("");
  p.append(node);
  box.replaceChildren(p);
  const range = document.createRange();
  let start = from;
  let chunk = 1500;
  while (start < text.length) {
    const base = lead ?? start; // 다시 보여 주는 앞부분도 자리를 차지하므로 같이 잰다
    const end = Math.min(text.length, start + chunk);
    node.data = text.slice(base, end);
    const top = box.getBoundingClientRect().top;
    const over = (o: number) => {
      range.setStart(node, o - base);
      range.setEnd(node, o - base + 1);
      return range.getBoundingClientRect().bottom - top > h + 0.5;
    };
    if (!over(end - 1)) {
      if (end === text.length) {
        pages.push({ start, end, lead });
        break;
      }
      chunk *= 2; // 한 쪽이 다 안 찼다: 더 길게 재 본다
      continue;
    }
    // 넘치는 첫 글자 k = 넘치는 줄의 첫 글자
    let lo = start;
    let hi = end - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (over(mid)) hi = mid;
      else lo = mid + 1;
    }
    // 들어가는 데까지에서 마지막 문장 끝. 없으면(한 문장이 쪽보다 길다) 꽉 채워 자른다
    const fit = sentenceCut(text, start, lo);
    const cut = fit ?? Math.max(lo, start + 1);
    pages.push({ start, end: cut, lead });
    lead = fit === undefined ? leadOf(text, start, cut) : undefined;
    start = cut;
    while (start < text.length && isGap(text[start])) start++;
    chunk = 1500;
  }
  box.replaceChildren();
  return pages;
}

// start~limit(넘치는 첫 글자) 안에서 마지막 문장 끝 위치. 없으면 undefined
function sentenceCut(text: string, start: number, limit: number): number | undefined {
  for (let e = limit; e > start; e--) {
    if (isGap(text[e]) && SENTENCE_END.test(text.slice(Math.max(start, e - 8), e))) return e;
  }
  return undefined;
}

// 문장 중간에서 꽉 채워 잘랐을 때 다음 쪽이 다시 보여 줄 잘린 단어의 시작. 단어 사이에서 끊겼거나
// 단어가 쪽 첫머리부터 시작했으면(쪽보다 긴 단어) undefined
function leadOf(text: string, start: number, cut: number): number | undefined {
  if (isGap(text[cut]) || isGap(text[cut - 1])) return undefined;
  let w = cut;
  while (w > start && !isGap(text[w - 1])) w--;
  return w > start ? w : undefined;
}

// 문장 × 쪽 = 조각. 초점은 이 단위로 옮긴다
export function piecesOf(pages: Span[], sents: Span[]): Piece[] {
  const out: Piece[] = [];
  pages.forEach((pg, page) => {
    for (let s = indexAt(sents, pg.start); s < sents.length && sents[s].start < pg.end; s++) {
      const start = Math.max(sents[s].start, pg.start);
      const end = Math.min(sents[s].end, pg.end);
      if (start < end) out.push({ start, end, sent: s, page });
    }
  });
  return out;
}
