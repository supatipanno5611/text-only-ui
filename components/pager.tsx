"use client";

// 쪽 넘김으로 긴 글을 읽는 화면. 계산은 lib/paging.ts, 진하기·속도는 content/config.ts 의 paging, 문구는 content/copy.ts 의 paging.
//
// - <Pager text={...} /> : 글을 한 글자씩 쓰면서, 쪽이 차면 저절로 다음 쪽으로 넘긴다.
// - <PagerControls ... /> : 이동 버튼만 따로. 대화처럼 다른 화면에 쪽 넘김을 붙일 때 이것만 가져다 쓴다.
//   모바일(터치)은 아래 빈 자리(키보드가 뜰 자리)에 막대 두 줄. 위는 더 흐린 « 쪽 번호 » (쪽),
//   그 아래 엄지에 가까이 ‹ › (문장). 막대는 화면 폭 끝까지, 버튼은 막대를 반씩 나눠 가진다.
//   PC 는 버튼 없이 ← → 문장, ↑ ↓ 쪽. 안내 문구만 흐리게.
// - 초점이 간 문장만 진하고, 나머지는 흐리다(config.paging.pastOpacity). 지난 쪽으로 가도 같다.
// - 화면 누르기·밀기로는 넘기지 않는다. 버튼과 방향키로만.

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { copy } from "@/content/copy";
import { config } from "@/content/config";
import { indexAt, paginate, piecesOf, prepare, type Span } from "@/lib/paging";

// 터치 기기인가. 모바일은 버튼, PC 는 키보드
export function useTouch() {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const update = () => setTouch(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return touch;
}

export type PagerMoves = {
  prevSentence: () => void;
  nextSentence: () => void;
  prevPage: () => void;
  nextPage: () => void;
};

// PC: ← → 문장, ↑ ↓ 쪽. 입력칸이 있어도 커서를 끝에 붙잡아 두면 부딪히지 않는다
export function useArrowKeys(moves: PagerMoves) {
  const ref = useRef(moves);
  useEffect(() => {
    ref.current = moves;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
      const m = ref.current;
      const fn = {
        ArrowLeft: m.prevSentence,
        ArrowRight: m.nextSentence,
        ArrowUp: m.prevPage,
        ArrowDown: m.nextPage,
      }[e.key];
      if (!fn) return;
      e.preventDefault();
      fn();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export function PagerControls({
  touch,
  page,
  pages,
  moves,
}: {
  touch: boolean;
  page: number; // 0 부터
  pages: number;
  moves: PagerMoves;
}) {
  const t = copy.paging;
  const label = pages ? `${page + 1} / ${pages}` : "";
  return (
    <nav className="pager-controls" aria-label={t.nav}>
      {touch ? (
        <Fragment>
          <div className="pager-row pager-pages">
            <button type="button" aria-label={t.prevPage} onClick={moves.prevPage}>
              «
            </button>
            <span>{label}</span>
            <button type="button" aria-label={t.nextPage} onClick={moves.nextPage}>
              »
            </button>
          </div>
          <div className="pager-row pager-sents">
            <button type="button" aria-label={t.prevSentence} onClick={moves.prevSentence}>
              ‹
            </button>
            <button type="button" aria-label={t.nextSentence} onClick={moves.nextSentence}>
              ›
            </button>
          </div>
        </Fragment>
      ) : (
        <p className="pager-guide">
          {t.keyGuide} <span>{label}</span>
        </p>
      )}
    </nav>
  );
}

// 쪽 나누기. 글씨체가 다 불러와진 뒤, 그리고 글 칸 크기가 바뀔 때마다 다시 잰다.
// 글이 뒤로 늘어나기만 했으면(한 글자씩 쓰는 중) 마지막 쪽부터만 다시 잰다
export function usePages(text: string, box: RefObject<HTMLElement | null>, measure: RefObject<HTMLElement | null>) {
  const [pages, setPages] = useState<Span[]>([]);
  const [size, setSize] = useState(0); // 글씨체·칸 크기가 바뀔 때마다 1씩 는다. 0 이면 아직 잴 때가 아니다
  const prev = useRef<{ text: string; pages: Span[]; size: number }>({ text: "", pages: [], size: 0 });

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let alive = true;
    const bump = () => {
      if (alive) setSize((n) => n + 1);
    };
    document.fonts.ready.then(bump);
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(bump, 150);
    });
    ro.observe(b);
    return () => {
      alive = false;
      clearTimeout(timer);
      ro.disconnect();
    };
  }, [box]);

  useLayoutEffect(() => {
    const b = box.current;
    const m = measure.current;
    if (!b || !m || !size) return;
    const p = prev.current;
    let keep: Span[] = [];
    let from = 0;
    const last = p.pages.at(-1);
    if (p.size === size && last && text.startsWith(p.text.slice(0, last.start))) {
      keep = p.pages.slice(0, -1);
      from = last.start;
    }
    const tail = paginate(text.slice(from), m, b.clientHeight).map((s) => ({ start: s.start + from, end: s.end + from }));
    const next = [...keep, ...tail];
    prev.current = { text, pages: next, size };
    setPages(next);
  }, [text, size, box, measure]);

  return pages;
}

// 한 쪽에 든 글을 문장마다 span 으로 감싼다. stop 까지만(아직 안 써진 뒤는 뺀다)
export function pageParts(text: string, sents: Span[], pg: Span, stop: number, classOf: (sent: number) => string) {
  const parts: ReactNode[] = [];
  const end = Math.min(pg.end, stop);
  let at = pg.start;
  for (let s = indexAt(sents, pg.start); s < sents.length && sents[s].start < end; s++) {
    const a = Math.max(pg.start, sents[s].start);
    const b = Math.min(end, sents[s].end);
    if (b <= a) continue;
    if (a > at) parts.push(text.slice(at, a));
    parts.push(
      <span key={s} className={classOf(s)}>
        {text.slice(a, b)}
      </span>,
    );
    at = b;
  }
  if (end > at) parts.push(text.slice(at, end));
  return parts;
}

// 초점 옮기기. 조각(쪽 안의 문장 부분) 단위로, liveEnd(써진 끝)까지만 갈 수 있다.
// 따라가는 중이면 초점이 쓰이는 조각에 붙어 있고, 쪽이 차서 넘어가면 보는 쪽도 넘어간다.
// 앞으로 돌아가면 따라가기를 멈추고, 쓰이는 조각에 닿거나 resume() 하면 다시 따라간다.
// tail: 쪽에 재 넣지 않은 글이 마지막 쪽 끝에 하나 더 붙어 있다(대화에서 치는 중인 답). 그 글도 한 문장으로 친다
export function usePagerFocus(pages: Span[], sents: Span[], liveEnd: number, tail = false) {
  const [follow, setFollow] = useState(true);
  const [anchor, setAnchor] = useState(0); // 따라가지 않을 때 초점 조각의 시작 위치
  const lastView = useRef(0);

  const list = useMemo(() => piecesOf(pages, sents), [pages, sents]);
  const ready = list.length > 0;
  const livePiece = !ready ? 0 : tail ? list.length : indexAt(list, Math.max(0, liveEnd - 1));
  const focus = ready ? (follow ? livePiece : Math.min(indexAt(list, anchor), livePiece)) : 0;
  const onTail = ready && focus === list.length; // 초점이 붙은 글(tail)에 있다
  const view = !ready ? 0 : onTail ? pages.length - 1 : list[focus].page;
  const livePage = !ready ? 0 : tail ? pages.length - 1 : list[livePiece].page;
  const focusSent = ready && !onTail ? list[focus].sent : -1;

  const dir: "next" | "prev" = view >= lastView.current ? "next" : "prev";
  useEffect(() => {
    lastView.current = view;
  }, [view]);

  const goPiece = useCallback(
    (i: number) => {
      if (!ready) return;
      const j = Math.max(0, Math.min(i, livePiece));
      setFollow(j === livePiece);
      if (j < list.length) setAnchor(list[j].start);
    },
    [ready, list, livePiece],
  );
  const goPage = useCallback(
    (p: number) => {
      if (!ready) return;
      // 써진 마지막 쪽(또는 그 너머)으로 가면 쓰이는 조각으로 돌아가 다시 따라간다
      if (p >= livePage) goPiece(livePiece);
      else goPiece(indexAt(list, pages[Math.max(0, p)].start));
    },
    [ready, livePage, livePiece, goPiece, list, pages],
  );

  const moves: PagerMoves = {
    prevSentence: () => goPiece(focus - 1),
    nextSentence: () => goPiece(focus + 1),
    prevPage: () => goPage(view - 1),
    nextPage: () => goPage(view + 1),
  };
  useArrowKeys(moves);

  const resume = useCallback(() => setFollow(true), []);
  return { ready, view, dir, livePage, focusSent, follow, moves, resume };
}

export function Pager({ text: raw, charMs = config.paging.charMs }: { text: string; charMs?: number }) {
  const { text, sents } = useMemo(() => prepare(raw), [raw]);
  const touch = useTouch();

  const boxRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const pages = usePages(text, boxRef, measureRef);

  const [typed, setTyped] = useState(charMs > 0 ? 0 : text.length); // 여기까지 써졌다
  // 한 글자씩 쓴다. 화면이 숨으면 멈추는 requestAnimationFrame 대신 setTimeout
  useEffect(() => {
    if (!pages.length || typed >= text.length || charMs <= 0) return;
    const step = charMs < 16 ? Math.ceil(16 / charMs) : 1;
    const timer = setTimeout(() => setTyped((t) => Math.min(text.length, t + step)), Math.max(16, charMs));
    return () => clearTimeout(timer);
  }, [pages.length, typed, text.length, charMs]);

  const { ready, view, dir, livePage, focusSent, follow, moves } = usePagerFocus(pages, sents, typed);

  // 지금 보는 쪽. 써진 데까지만
  const parts = ready ? pageParts(text, sents, pages[view], typed, (s) => (s === focusSent ? "now" : "past")) : null;
  const spoken = ready && !follow ? text.slice(sents[focusSent].start, sents[focusSent].end) : "";

  return (
    <main className="pager" data-touch={touch ? "" : undefined}>
      <div className="pager-page">
        <div className="pager-box" ref={boxRef}>
          <div key={view} className="pager-text pager-flip" data-dir={dir}>
            <p>{parts}</p>
          </div>
          <div ref={measureRef} className="pager-text pager-measure" aria-hidden="true" />
        </div>
      </div>
      <PagerControls touch={touch} page={view} pages={livePage + 1} moves={moves} />
      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
    </main>
  );
}
