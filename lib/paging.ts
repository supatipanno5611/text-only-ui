// 쪽 넘김 계산. 화면 그리기와 떨어져 있어서 어느 페이지에서나 쓸 수 있다 (components/pager.tsx 가 쓰는 예).
//
// 정한 규칙
// - 글 전체를 한 문단으로 잇는다(원문 줄바꿈·빈 줄은 띄어쓰기 하나). 대화와 같다.
// - 쪽을 꽉 채운다. 쪽 끝에서 문장이 잘리면 잘린 앞부분은 그 쪽에 그대로 두고,
//   다음 쪽은 그 문장을 처음부터 한 번 더 보여 주며 시작한다. 다시 보여 주는 앞부분이 쪽의 lead 다.
//   문장이 너무 길어 다시 보여 주면 쪽이 거의 안 나아갈 때(쪽의 40% 넘게)는 잘린 단어만 다시 보여 준다
//   (`도르` / `래` → 이 쪽 끝 `도르`, 다음 쪽 첫머리 `도르래`).
// - 문장은 . ? ! … 로 나눈다. "1-5." 같은 번호는 뒤 문장에 붙인다.
//   대화처럼 문장을 이미 알면 prepare 대신 { text, sents } 를 직접 만들어 넘긴다.
// - 초점은 '조각'(한 쪽 안에 든 문장 부분) 단위로 옮긴다. 한 문장이 두 쪽에 걸치면 조각이 둘이다.

export type Span = { start: number; end: number };
// 쪽. start~end 가 이 쪽에서 새로 나오는 글. lead 가 있으면 lead~start 는 앞 쪽 끝에서 잘린 문장(또는 단어)의 앞부분을 다시 보여 주는 것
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
// 다시 보여 줄 문장이 쪽 글자의 이만큼을 넘으면 단어만 다시 보여 준다
const LEAD_MAX = 0.4;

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
    const cut = Math.max(lo, start + 1);
    pages.push({ start, end: cut, lead });
    lead = leadOf(text, start, cut, cut - base);
    start = cut;
    while (start < text.length && isGap(text[start])) start++;
    chunk = 1500;
  }
  box.replaceChildren();
  return pages;
}

// 쪽이 start~cut 에서 끊겼을 때 다음 쪽이 다시 보여 줄 앞부분의 시작. 없으면 undefined.
// 문장이 잘렸으면 그 문장 첫머리부터. 문장이 이 쪽보다 앞에서 시작했거나 너무 길면(size 는 이 쪽 글자 수) 잘린 단어 첫머리부터.
// 단어도 쪽 첫머리부터 시작했으면(쪽보다 긴 단어) 다시 보여 주지 않는다
function leadOf(text: string, start: number, cut: number, size: number): number | undefined {
  let e = cut;
  while (e > start && isGap(text[e - 1])) e--;
  if (SENTENCE_END.test(text.slice(Math.max(start, e - 8), e))) return undefined; // 문장이 딱 끝났다
  let w = e;
  while (w > start && !(isGap(text[w - 1]) && SENTENCE_END.test(text.slice(Math.max(start, w - 9), w - 1)))) w--;
  if (w > start && cut - w <= size * LEAD_MAX) return w;
  if (isGap(text[cut]) || isGap(text[cut - 1])) return undefined; // 단어 사이에서 끊겼다
  w = cut;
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
