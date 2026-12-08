"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, KeyboardEvent, MouseEvent } from "react";
import { copy } from "@/content/copy";
import type { Lang } from "@/content/copy";
import { config } from "@/content/config";
import { ghostFor, parseAnswer, retryText } from "@/lib/formats";
import { indexAt, type Span } from "@/lib/paging";
import { fontReady, loadFont, preloadHangul } from "@/lib/fonts";
import { PagerControls, pageParts, unlink, usePagerFocus, usePages, useTouch, type Link } from "@/components/pager";

// typing: 페이지 문장(질문·다시 묻기·마무리)이 한 글자씩 나오는 중
// answering: 사용자 답을 받는 중
// writing: 낸 답을 정해진 모양으로 고쳐 쓰는 중 (172 → 172cm.)
// done: 마무리 문장까지 끝남
type Phase = "typing" | "answering" | "writing" | "done";

// 다 써진 문장 조각. 페이지 말과 사용자 말이 한 문단에 차례로 이어진다
type Seg = { by: "page" | "user"; text: string; links?: Link[] };

// "{1}" → 1번째 답
function fill(template: string, answers: string[]) {
  return template.replace(/\{(\d+)\}/g, (_, n: string) => answers[Number(n) - 1] ?? "");
}

const PUNCTUATION = /[.,?!…。]/;

const CLOSERS = "\"'”’)）」』]}>";
const EMOJI = /\p{Extended_Pictographic}/u;

// 답 끝에 문장부호가 없으면 마침표를 붙인다. 닫는 따옴표·괄호가 있으면 그 바깥에
function punctuate(answer: string) {
  const { enabled, mark, endMarks, skipEndings } = config.autoPeriod;
  if (!enabled) return answer;
  const chars = Array.from(answer);
  let end = chars.length;
  while (end > 0 && CLOSERS.includes(chars[end - 1])) end--;
  const core = chars.slice(0, end).join("").replace(/[️‍]+$/, "");
  if (!core) return answer;
  const last = Array.from(core).at(-1)!;
  if (endMarks.includes(last) || EMOJI.test(last)) return answer;
  if (skipEndings.some((s) => core.endsWith(s))) return answer;
  return answer + mark;
}

// 답 첫 글자가 영어 소문자면 대문자로 (the stars → The stars). 화면에만, {1} 에는 원래 답이 들어간다
function capitalize(answer: string) {
  if (!config.autoCapitalize) return answer;
  return answer.replace(/^(["'“‘(]*)([a-z])/, (_, open: string, ch: string) => open + ch.toUpperCase());
}

// 화면에 보일 답 모양
function shape(answer: string) {
  return capitalize(punctuate(answer));
}

// 첫 질문(언어)의 답. 보기 앞글자 말고도 k, ko, korean, 한, 영, eng … 를 알아듣는다
function languageOf(raw: string): Lang | null {
  const t = raw.trim().toLowerCase();
  if (/^(k|한|ㅎ)/.test(t)) return "ko";
  if (/^(e|영|ㅇ)/.test(t)) return "en";
  return null;
}

// 한국어로 갈 때 미리 받아 둘 글자: 한국어 문구 전부 + 답을 고쳐 쓸 때 나오는 말
const KO_TEXT = [...copy.ko.questions.map((q) => q.text), copy.ko.ending, ...Object.values(copy.ko.retry), "오전 오후 년 월 일 시 분 예 아니요 원 달러 개월 주 초 만점에 점"].join("");

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Dialogue() {
  const [lang, setLang] = useState<Lang>("en");
  const c = copy[lang];
  const total = c.questions.length;
  const [segs, setSegs] = useState<Seg[]>([]);
  const [live, setLive] = useState(""); // 지금 써지고 있는 조각
  const [liveLinks, setLiveLinks] = useState<Link[]>([]); // 그 조각 속 링크 ([여기](주소))
  const [phase, setPhase] = useState<Phase>("typing");
  const [step, setStep] = useState(-1); // -1: 언어 질문, 0 ~ total-1: 질문, total: 마무리 문장
  const [draft, setDraft] = useState(""); // 입력칸의 값
  // 화면에 그리는 답. 줄어드는 변화(지우기)만 잠깐 늦게 따라간다.
  // 일부 모바일 키보드는 한글을 조합할 때 지우고 다시 넣는데(ㅎ → "" → 하), 그 사이가 화면에 그려지면 깜빡인다
  const [shownDraft, setShownDraft] = useState("");
  const [hintVisible, setHintVisible] = useState(false);
  // 페이지가 쓰는 말 전체. 쪽은 이 말을 끝까지 넣어 나눈다(써진 데까지가 아니라). 그래야 쪽이 문장 경계에서 끝난다
  const [target, setTarget] = useState("");
  // 쪽이 차서 멈췄다(▾). 사용자가 넘겨야 이어서 쓴다
  const [waiting, setWaiting] = useState(false);
  // 사용자가 연 마지막 쪽의 시작 위치. 그 쪽 끝까지만 쓴다
  const [openedAt, setOpenedAt] = useState(0);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const phaseRef = useRef<Phase>("typing");
  const stepRef = useRef(-1);
  const langRef = useRef<Lang>("en");
  const fillsRef = useRef<string[]>([]); // 뒤 문구의 {n} 에 들어갈 말
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pendingSubmit = useRef(false);
  const gateRef = useRef(0); // 지금 쓰는 말에서 몇 글자까지 써도 되나 (연 쪽 끝)
  const waitingRef = useRef(false);
  const edgeRef = useRef<() => boolean>(() => false); // 멈춘 쪽 넘기기 (아래 advance)
  const composing = useRef(false);

  // 늘어나는 변화는 바로, 단 새 글자의 글꼴이 아직 안 왔으면 올 때까지 기다린다 (lib/fonts.ts).
  // 안 기다리면 다른 글꼴로 잠깐 그렸다가 바뀌면서 깜빡이고 줄이 흔들린다
  useLayoutEffect(() => {
    if (draft.length >= shownDraft.length) {
      if (draft === shownDraft) return;
      if (fontReady(draft)) {
        setShownDraft(draft);
        return;
      }
      let on = true;
      loadFont(draft).then(() => on && setShownDraft(draft));
      return () => {
        on = false;
      };
    }
    const timer = setTimeout(() => setShownDraft(draft), 50);
    return () => clearTimeout(timer);
  }, [draft, shownDraft]);

  const question = step < 0 ? copy.language : step < total ? c.questions[step] : undefined;
  const format = question?.format;
  const fallback = question?.fallback;
  const lastPage = [...segs].reverse().find((s) => s.by === "page")?.text ?? "";

  function go(p: Phase) {
    phaseRef.current = p;
    setPhase(p);
  }

  function later(fn: () => void, ms: number) {
    const list = timers.current;
    const t = setTimeout(() => {
      list.splice(list.indexOf(t), 1);
      fn();
    }, ms);
    list.push(t);
  }

  // from 을 to 로 고쳐 쓴다: 같은 앞부분은 두고, 다른 뒷부분을 지운 뒤 새로 친다.
  // gated: 연 쪽 끝(gateRef)에 닿으면 멈추고(▾) 사용자가 넘길 때까지 기다린다. 페이지 말만. 답은 Enter 가 곧 넘김이다
  function write(from: string, to: string, done: () => void, gated = false) {
    // 움직임 줄이기: 한 글자씩 대신 한 번에. 멈출 데가 있으면 거기까지 한 번에
    const instant = reducedMotion();
    if (instant && !gated) {
      setLive(to);
      done();
      return;
    }
    const target = Array.from(to);
    let cur = Array.from(from);
    let keep = 0;
    while (keep < cur.length && keep < target.length && cur[keep] === target[keep]) keep++;
    // 먼저 다른 뒷부분을 다 지우고, 그다음 새로 친다. 치기 시작하면 다시 지우지 않는다
    let erasing = cur.length > keep;
    if (instant) {
      cur = cur.slice(0, keep);
      erasing = false;
    }
    const tick = () => {
      if (erasing && cur.length > keep) {
        cur = cur.slice(0, -1);
        setLive(cur.join(""));
        later(tick, config.typing.deleteMs);
        return;
      }
      erasing = false;
      if (cur.length >= target.length) {
        done();
        return;
      }
      // gateRef 는 글자 위치(UTF-16) 단위라 써진 글의 길이로 잰다
      const gate = gated ? gateRef.current : Infinity;
      if (cur.join("").length >= gate) {
        if (!waitingRef.current) {
          waitingRef.current = true;
          setWaiting(true);
        }
        later(tick, 50);
        return;
      }
      if (waitingRef.current) {
        waitingRef.current = false;
        setWaiting(false);
      }
      if (instant) {
        cur = Array.from(to.slice(0, gate));
        setLive(cur.join(""));
        later(tick, 0);
        return;
      }
      const ch = target[cur.length];
      cur = [...cur, ch];
      setLive(cur.join(""));
      if (cur.length >= target.length) done();
      else later(tick, config.typing.charMs + (PUNCTUATION.test(ch) ? config.typing.punctuationPauseMs : 0));
    };
    setLive(from);
    later(tick, from === to ? 0 : config.typing.charMs);
  }

  // 답 없이 Enter 를 누르면 같은 질문을 다른 말로 다시 묻는다
  function askAgain(text: string) {
    setHintVisible(false);
    say(text, "answering");
  }

  // 페이지가 한 문장을 말한다
  // 말 속 [여기](주소) 는 "여기"만 쓰고 링크로 건다
  function say(source: string, after: Phase) {
    const { text, links } = unlink(source);
    go("typing");
    setLiveLinks(links);
    setTarget(text);
    write(
      "",
      text,
      () => {
        setSegs((prev) => [...prev, { by: "page", text, links }]);
        setLiveLinks([]);
        setTarget("");
        setLive("");
        go(after);
      },
      true,
    );
  }

  function ask(n: number) {
    stepRef.current = n;
    setStep(n);
    const cc = copy[langRef.current];
    if (n < 0) say(copy.language.text, "answering");
    else if (n >= cc.questions.length) say(fill(cc.ending, fillsRef.current), "done");
    else say(fill(cc.questions[n].text, fillsRef.current), "answering");
  }

  function chooseLanguage(l: Lang) {
    langRef.current = l;
    setLang(l);
    document.documentElement.lang = l;
  }

  // 처음 접속하면 첫 질문
  useEffect(() => {
    later(() => ask(-1), config.typing.startDelayMs);
    const list = timers.current;
    return () => {
      list.forEach(clearTimeout);
      list.length = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 질문이 다 나오고 몇 초 지나면 기본 답을 흐리게 보여준다
  useEffect(() => {
    if (phase !== "answering" || !fallback) return;
    const timer = setTimeout(() => setHintVisible(true), config.fallback.delayMs);
    return () => clearTimeout(timer);
  }, [phase, fallback, segs.length]);

  // PC 는 들어오자마자 입력 가능. 모바일은 화면을 한 번 눌러야 키보드가 뜬다
  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  function submit(value: string) {
    if (phaseRef.current !== "answering") return;
    const n = stepRef.current;
    const cc = copy[langRef.current];
    const q = n < 0 ? copy.language : cc.questions[n];
    const raw = value.replace(/\s+/g, " ").trim();

    // 빈 답: 기본 답이 있으면 그걸로, 없으면 무시
    let result: { shown: string; fill: string } | null;
    if (!raw) {
      if (!q.fallback) {
        if (q.format?.type === "choice" || q.format?.type === "multi") askAgain(retryText(q.format, cc.retry));
        return;
      }
      result = q.fallback;
    } else if (n < 0) {
      const l = languageOf(raw);
      result = l ? { shown: l === "ko" ? "한국어" : "English", fill: l } : null;
    } else if (q.format) {
      result = parseAnswer(q.format, raw, langRef.current);
    } else {
      result = { shown: raw, fill: raw };
    }

    go("writing");
    resume();
    setDraft("");
    setShownDraft("");
    setHintVisible(false);

    // 양식에 안 맞으면 쓴 그대로 두고, 페이지가 문장으로 다시 묻는다
    if (!result) {
      const text = shape(raw);
      write(raw, text, () => {
        setSegs((prev) => [...prev, { by: "user", text }]);
        setLive("");
        later(() => say(retryText(q.format!, cc.retry), "answering"), config.typing.nextDelayMs);
      });
      return;
    }

    // 이메일·웹 주소는 대문자·마침표를 붙이지 않는다 (jo@gmail.com. 이 되지 않게)
    const exact = q.format?.type === "email" || q.format?.type === "url";
    const shown = exact ? result.shown : shape(result.shown);
    const fillText = result.fill;
    // 한국어를 고르면 한국어 글꼴을 받아 둔 뒤 다음 질문으로. 질문이 한 글자씩 나올 때도 깜빡이지 않게
    const fontsIn = n < 0 && fillText === "ko" ? preloadHangul(KO_TEXT) : Promise.resolve();
    write(raw, shown, () => {
      if (n < 0) chooseLanguage(fillText as Lang);
      else fillsRef.current[n] = fillText;
      setSegs((prev) => [...prev, { by: "user", text: shown }]);
      setLive("");
      fontsIn.then(() => later(() => ask(n + 1), config.typing.nextDelayMs));
    });
  }

  function onChange(e: ChangeEvent<HTMLTextAreaElement>) {
    if (phaseRef.current !== "answering") return;
    const value = e.target.value;
    // 모바일 키보드의 Enter 는 keydown 없이 줄바꿈으로만 들어오기도 한다
    if (value.includes("\n")) {
      submit(value.replace(/\n/g, ""));
      return;
    }
    resume(); // 답을 치면 초점이 다시 그 답으로
    setDraft(value);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter") return;
    // 한글 조합 중 Enter: 조합이 끝난 뒤 제출
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      pendingSubmit.current = true;
      return;
    }
    e.preventDefault();
    submit(e.currentTarget.value);
  }

  // 한글을 치기 시작하면 자주 쓰는 한글 글꼴 파일을 받아 둔다 (처음 한 번만 실제로 받는다)
  function onCompositionStart() {
    composing.current = true;
    preloadHangul();
  }

  function onCompositionEnd() {
    composing.current = false;
    if (!pendingSubmit.current) return;
    pendingSubmit.current = false;
    setTimeout(() => submit(inputRef.current?.value ?? ""), 0);
  }

  // 커서는 항상 맨 끝. 한글 조합 중에 옮기면 조합이 끊기므로 그때는 두지 않는다
  function keepCaretAtEnd(e: { currentTarget: HTMLTextAreaElement }) {
    if (composing.current) return;
    const el = e.currentTarget;
    const end = el.value.length;
    if (el.selectionStart !== end || el.selectionEnd !== end) el.setSelectionRange(end, end);
  }

  const answering = phase === "answering";
  // 보기 질문이면 보기를 늘어놓은 말 (연인, 부부, 썸)
  const choices = format?.type === "choice" || format?.type === "multi" ? format.options.join(", ") : "";
  // 커서 뒤 흐린 글자: 치는 중이면 양식 단위(년, cm …)나 보기의 나머지 글자.
  // 아무것도 안 쳤으면 보기 질문은 보기 목록(질문이 끝나자마자), 아니면 몇 초 뒤 기본 답
  const ghost = shownDraft
    ? format
      ? ghostFor(format, shownDraft, lang)
      : ""
    : !answering
      ? ""
      : choices || (hintVisible && fallback ? fallback.shown : "");
  // 화면 읽기 프로그램은 흐린 글자를 읽지 않으므로, 보기는 질문 뒤에 이어서 읽어 준다
  const spoken = answering && choices ? `${lastPage} ${choices}` : lastPage;

  // 쪽 넘김. 페이지 말 한 조각, 사용자 답 하나가 각각 한 문장이고, 모두 한 문단으로 이어진다.
  // 페이지가 쓰는 말은 다 쓴 모양(target)으로 미리 쪽을 나눈다. 쓰다가 연 쪽 끝에 닿으면 ▾ 를 띄우고 멈춘다.
  // Enter·Space·↓·» ›·화면 누르기로 넘기면 다음 쪽에서 이어 쓴다.
  // 사용자가 치는 답(draft)은 재지 않는다: 쪽을 넘치면 그 쪽 안에서 스크롤되고, 내면(Enter 가 곧 넘김) 다음 쪽으로 간다
  const showLive = phase !== "done";
  const writingLive = (phase === "typing" || phase === "writing") && live !== "";
  const { text, sents, links } = useMemo(() => {
    const all: Seg[] = writingLive ? [...segs, { by: "page", text: live, links: liveLinks }] : segs;
    const spans: Span[] = [];
    const links: Link[] = [];
    let at = 0;
    for (const t of all) {
      spans.push({ start: at, end: at + t.text.length });
      for (const l of t.links ?? []) links.push({ ...l, start: at + l.start, end: at + l.end });
      at += t.text.length + 1;
    }
    return { text: all.map((t) => t.text).join(" "), sents: spans, links };
  }, [segs, live, liveLinks, writingLive]);
  const said = useMemo(() => segs.map((t) => t.text).join(" "), [segs]);
  const liveBase = said ? said.length + 1 : 0; // 쓰는 말이 text 에서 시작하는 위치
  // 쪽을 나눌 글: 페이지가 쓰는 중이면 그 말을 끝까지 넣는다. 써진 앞부분은 text 와 글자 위치가 같다
  const measured = phase === "typing" && target ? (said ? `${said} ${target}` : target) : text;
  const touch = useTouch();
  const pages = usePages(measured, boxRef, measureRef);
  const { ready, view, dir, livePage, focusSent, follow, moves, resume } = usePagerFocus(
    pages,
    sents,
    text.length,
    answering && shownDraft !== "",
    () => edgeRef.current(),
  );
  const onLive = !ready || view === livePage; // 쓰이는 쪽을 보고 있다

  // 연 쪽 끝 = 쓸 수 있는 데까지. 써진 쪽은 저절로 연 쪽이 된다(답을 낸 Enter 로 넘어간 쪽 포함)
  const opened = pages.length ? indexAt(pages, Math.max(openedAt, ready ? pages[livePage].start : 0)) : 0;
  useLayoutEffect(() => {
    gateRef.current = pages.length ? pages[opened].end - liveBase : 0;
  });
  useEffect(() => {
    if (ready) setOpenedAt((o) => Math.max(o, pages[livePage].start));
  }, [ready, pages, livePage]);

  // 멈춘 쪽을 넘긴다. 멈춰 있지 않으면 false (↓ » › 는 평소대로)
  function advance() {
    if (!waitingRef.current || !pages.length) return false;
    waitingRef.current = false;
    setWaiting(false);
    if (opened + 1 < pages.length) setOpenedAt(pages[opened + 1].start);
    resume();
    return true;
  }
  useEffect(() => {
    edgeRef.current = advance;
  });

  // Enter·Space 로 넘긴다. 입력칸에 초점이 있어도(페이지가 쓰는 중이라 답 내기와 부딪히지 않는다)
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || !waitingRef.current) return;
      if ((e.target as Element | null)?.closest?.("button, a")) return; // 버튼·링크는 제 할 일
      e.preventDefault();
      edgeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // 초점이 간 문장만 검게, 나머지는 흐리게. 치는 중인 답도 한 문장이다
  const classOf = (s: number) => (s === focusSent ? "now" : "past");
  const parts = ready ? pageParts(text, sents, pages[view], text.length, classOf, links) : null;

  // 넘친 답은 쪽 안에서 끝이 보이게. 쪽이 바뀌면 맨 위부터
  useEffect(() => {
    const b = boxRef.current;
    if (b) b.scrollTop = onLive ? b.scrollHeight : 0;
  }, [shownDraft, ghost, view, onLive]);

  // 화면을 누르면: 멈춰 있으면 다음 쪽, 아니면 입력칸으로 (모바일은 키보드가 뜬다). 버튼·링크를 누를 땐 빼고
  function onPageClick(e: MouseEvent) {
    const t = e.target as Element;
    if (t.closest(".pager-controls") || t.closest("a")) return;
    if (advance()) return;
    inputRef.current?.focus({ preventScroll: true });
  }
  const paused = waiting && phase === "typing";

  return (
    <main className="pager" data-touch={touch ? "" : undefined} onClick={onPageClick}>
      <div className="pager-page dialogue-page">
        <div className="pager-box" ref={boxRef}>
          <div key={view} className="pager-text turn pager-flip" data-dir={dir}>
            <p>
              {parts}
              {paused && onLive && (
                <span className="more" aria-hidden="true">
                  ▾
                </span>
              )}
              {showLive && !paused && onLive && (
                <>
                  {answering && (
                    <>
                      {text && " "}
                      <span className={follow ? "now" : "past"}>{shownDraft}</span>
                    </>
                  )}
                  <span className={answering ? "caret" : "caret typing"} aria-hidden="true" />
                  {ghost && (
                    <span className="hint" aria-hidden="true">
                      {ghost}
                    </span>
                  )}
                </>
              )}
            </p>
          </div>
          <div ref={measureRef} className="pager-text turn pager-measure" aria-hidden="true" />
        </div>
      </div>
      <PagerControls touch={touch} page={view} pages={livePage + 1} moves={moves} labels={c.paging} />

      <textarea
        ref={inputRef}
        className="input-sink"
        value={draft}
        onChange={onChange}
        onKeyDown={onKeyDown}
        onCompositionStart={onCompositionStart}
        onCompositionEnd={onCompositionEnd}
        onSelect={keepCaretAtEnd}
        disabled={phase === "done"}
        rows={1}
        inputMode="text" // 숫자 질문도 일반 키보드. 숫자 키패드면 "사과"처럼 글자로 답해 볼 수 없다
        aria-label={spoken}
        placeholder={fallback ? `${fallback.shown} (${c.skipHint})` : undefined}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="send"
      />

      <p className="sr-only" aria-live="polite">
        {paused ? `${live} ${c.paging.more}` : answering || phase === "done" ? spoken : ""}
      </p>
    </main>
  );
}
