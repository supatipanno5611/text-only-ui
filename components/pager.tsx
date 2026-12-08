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
import type { Copy } from "@/content/copy";
import { config } from "@/content/config";
import { indexAt, paginate, piecesOf, prepare, type Page, type Span } from "@/lib/paging";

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

// 모바일 버튼 자리(= 키보드가 덮을 자리) 높이를 손으로 끌어 맞추는 핸들.
// 버튼 자리 윗선을 위아래로 끌면 높이가 바뀌고, 그 값을 dvh 로 바로 보여 준다. 이 기기에만 기억한다(localStorage).
// 기본값은 content/config.ts 의 paging.controlsHeight. reset 을 누르면 그 값으로 돌아간다
const HEIGHT_KEY = "texi.controlsHeight";

function setControlsHeight(dvh: number | null) {
  const root = document.documentElement.style;
  if (dvh === null) root.setProperty("--paging-controls", config.paging.controlsHeight);
  else root.setProperty("--paging-controls", `${dvh.toFixed(1)}dvh`);
}

function ControlsHandle({ nav }: { nav: RefObject<HTMLElement | null> }) {
  const [shown, setShown] = useState({ dvh: 0, px: 0, vh: 0 });
  const drag = useRef<{ y: number; h: number } | null>(null);

  const read = useCallback(() => {
    const el = nav.current;
    if (!el) return;
    const px = el.getBoundingClientRect().height;
    const vh = window.innerHeight;
    setShown({ dvh: (px / vh) * 100, px: Math.round(px), vh });
  }, [nav]);

  useEffect(() => {
    const saved = Number(localStorage.getItem(HEIGHT_KEY));
    if (saved > 0) setControlsHeight(saved);
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, [read]);

  const move = (y: number) => {
    const d = drag.current;
    if (!d) return;
    const vh = window.innerHeight;
    const px = Math.max(80, Math.min(vh * 0.8, d.h - (y - d.y)));
    setControlsHeight((px / vh) * 100);
    read();
  };

  return (
    <div
      className="controls-handle"
      onPointerDown={(e) => {
        e.preventDefault(); // 입력칸 초점을 뺏지 않는다(키보드가 떠 있는 채로 맞출 수 있게)
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { y: e.clientY, h: nav.current?.getBoundingClientRect().height ?? 0 };
      }}
      onPointerMove={(e) => move(e.clientY)}
      onPointerUp={() => {
        drag.current = null;
        localStorage.setItem(HEIGHT_KEY, String(shown.dvh));
      }}
      onPointerCancel={() => (drag.current = null)}
    >
      <span className="controls-handle-value">
        {shown.dvh.toFixed(1)}dvh · {shown.px}px / {shown.vh}px
      </span>
      <button
        type="button"
        className="controls-handle-reset"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => {
          localStorage.removeItem(HEIGHT_KEY);
          setControlsHeight(null);
          read(); // 높이 읽기가 바로 새 배치를 계산한다
        }}
      >
        reset
      </button>
    </div>
  );
}

export function PagerControls({
  touch,
  page,
  pages,
  moves,
  labels = copy.en.paging,
}: {
  touch: boolean;
  page: number; // 0 부터
  pages: number;
  moves: PagerMoves;
  labels?: Copy["paging"]; // 버튼 이름·안내 줄. 대화 화면은 고른 언어의 것을 넘긴다
}) {
  const t = labels;
  const label = pages ? `${page + 1} / ${pages}` : "";
  const navRef = useRef<HTMLElement>(null);
  return (
    <nav className="pager-controls" aria-label={t.nav} ref={navRef}>
      {touch ? (
        <Fragment>
          <ControlsHandle nav={navRef} />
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
  const [pages, setPages] = useState<Page[]>([]);
  const [size, setSize] = useState(0); // 글씨체·칸 크기가 바뀔 때마다 1씩 는다. 0 이면 아직 잴 때가 아니다
  const prev = useRef<{ text: string; pages: Page[]; size: number }>({ text: "", pages: [], size: 0 });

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
    let keep: Page[] = [];
    let from = 0;
    let lead: number | undefined;
    const last = p.pages.at(-1);
    if (p.size === size && last && text.startsWith(p.text.slice(0, last.start))) {
      keep = p.pages.slice(0, -1);
      from = last.start;
      lead = last.lead;
    }
    const tail = paginate(text, m, b.clientHeight, from, lead);
    const next = [...keep, ...tail];
    prev.current = { text, pages: next, size };
    setPages(next);
  }, [text, size, box, measure]);

  return pages;
}

// 글 속 링크. start~end 글자가 href 로 간다
export type Link = { start: number; end: number; href: string };

// "[여기](https://…)" → 글에는 "여기"만 남기고, 그 자리를 링크로 적어 둔다
export function unlink(source: string): { text: string; links: Link[] } {
  const links: Link[] = [];
  let text = "";
  let at = 0;
  for (const m of source.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    text += source.slice(at, m.index);
    links.push({ start: text.length, end: text.length + m[1].length, href: m[2] });
    text += m[1];
    at = m.index + m[0].length;
  }
  return { text: text + source.slice(at), links };
}

// a~b 글자를 그리되, 링크와 겹치는 곳은 <a> 로. 쪽이나 문장 경계에서 잘린 조각도 같은 주소로 간다
function linked(text: string, a: number, b: number, key: string, links: Link[]): ReactNode {
  const out: ReactNode[] = [];
  let at = a;
  for (const l of links) {
    if (l.end <= a || l.start >= b) continue;
    const x = Math.max(a, l.start);
    const y = Math.min(b, l.end);
    if (x > at) out.push(text.slice(at, x));
    out.push(
      <a key={`${key}-${l.start}`} href={l.href} target="_blank" rel="noopener noreferrer">
        {text.slice(x, y)}
      </a>,
    );
    at = y;
  }
  if (at < b) out.push(text.slice(at, b));
  return out.length === 1 ? out[0] : <Fragment key={key}>{out}</Fragment>;
}

// 한 쪽에 든 글을 문장마다 span 으로 감싼다. stop 까지만(아직 안 써진 뒤는 뺀다).
// 앞 쪽 끝에서 잘린 문장(또는 단어)의 앞부분(lead)은 첫머리에 다시 보여 준다. 문장마다 그 문장과 진하기가 같다
export function pageParts(
  text: string,
  sents: Span[],
  pg: Page,
  stop: number,
  classOf: (sent: number) => string,
  links: Link[] = [],
) {
  const parts: ReactNode[] = [];
  if (pg.lead !== undefined && pg.lead < pg.start) {
    let at = pg.lead;
    for (let s = indexAt(sents, pg.lead); s < sents.length && sents[s].start < pg.start; s++) {
      const a = Math.max(pg.lead, sents[s].start);
      const b = Math.min(pg.start, sents[s].end);
      if (b <= a) continue;
      if (a > at) parts.push(linked(text, at, a, `lead-gap${s}`, links));
      parts.push(
        <span key={`lead${s}`} className={classOf(s)}>
          {linked(text, a, b, `lead${s}`, links)}
        </span>,
      );
      at = b;
    }
    if (pg.start > at) parts.push(linked(text, at, pg.start, "lead-end", links));
  }
  const end = Math.min(pg.end, stop);
  let at = pg.start;
  for (let s = indexAt(sents, pg.start); s < sents.length && sents[s].start < end; s++) {
    const a = Math.max(pg.start, sents[s].start);
    const b = Math.min(end, sents[s].end);
    if (b <= a) continue;
    if (a > at) parts.push(linked(text, at, a, `gap${s}`, links));
    parts.push(
      <span key={s} className={classOf(s)}>
        {linked(text, a, b, `s${s}`, links)}
      </span>,
    );
    at = b;
  }
  if (end > at) parts.push(linked(text, at, end, "end", links));
  return parts;
}

// 초점 옮기기. 조각(쪽 안의 문장 부분) 단위로, liveEnd(써진 끝)까지만 갈 수 있다.
// 따라가는 중이면 초점이 쓰이는 조각에 붙어 있고, 쪽이 차서 넘어가면 보는 쪽도 넘어간다.
// 앞으로 돌아가면 따라가기를 멈추고, 쓰이는 조각에 닿거나 resume() 하면 다시 따라간다.
// tail: 쪽에 재 넣지 않은 글이 마지막 쪽 끝에 하나 더 붙어 있다(대화에서 치는 중인 답). 그 글도 한 문장으로 친다.
// onEdge: 쓰이는 쪽에서 더 앞으로(↓ » ›) 가려 할 때 먼저 불린다. true 를 돌려주면 그걸로 끝(대화: 멈춘 쪽 넘기기)
export function usePagerFocus(pages: Page[], sents: Span[], liveEnd: number, tail = false, onEdge?: () => boolean) {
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
    nextSentence: () => {
      if (focus >= livePiece && onEdge?.()) return;
      goPiece(focus + 1);
    },
    prevPage: () => goPage(view - 1),
    nextPage: () => {
      if (view >= livePage && onEdge?.()) return;
      goPage(view + 1);
    },
  };
  useArrowKeys(moves);

  const resume = useCallback(() => setFollow(true), []);
  return { ready, view, dir, livePage, focusSent, follow, moves, resume };
}

export function Pager({ text: raw, charMs = config.paging.charMs }: { text: string; charMs?: number }) {
  // [여기](주소) 링크는 빼서 따로 둔다. 공백을 먼저 고르므로 prepare 가 글자 위치를 바꾸지 않는다
  const { text, sents, links } = useMemo(() => {
    const u = unlink(raw.replace(/\s+/g, " ").trim());
    return { ...prepare(u.text), links: u.links };
  }, [raw]);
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
  const parts = ready ? pageParts(text, sents, pages[view], typed, (s) => (s === focusSent ? "now" : "past"), links) : null;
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
