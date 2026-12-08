// Korean glyphs without the flicker.
// Pretendard (app/globals.css) is split into ~90 small files by unicode-range; a file is fetched only when a
// character in it first appears. Until then the browser draws a fallback font and swaps it a moment later,
// which makes freshly typed Korean blink and the justified line jump.
// Two fixes: fetch the common Korean files ahead of time (preloadHangul), and hold back typed text until its
// glyphs are in (fontReady / loadFont in components/dialogue.tsx).
// Change the font and this still works: the checks run against config.font, whatever it is.

import { config } from "@/content/config";

const FONT = `${config.font.weight} 16px ${config.font.family}`;

// One character from each Pretendard subset that holds 20+ of the 2,350 common syllables (KS X 1001),
// plus each subset with compatibility jamo (ㄱ ㅏ …). Loading these fetches ~30 files, about 850 KB.
const HANGUL_SUBSETS =
  "ㄱㄲㄳㄶㄷㅇㅊㅋㅍㅎㅏㅑㅓㅠ" +
  "각간갇갈감갬갸겔곪깖섄솽엶웝읾졈횃";

function fonts() {
  return typeof document !== "undefined" && "fonts" in document ? document.fonts : null;
}

// Are the glyphs for this text already loaded?
export function fontReady(text: string) {
  const f = fonts();
  if (!f) return true;
  try {
    return f.check(FONT, text);
  } catch {
    return true;
  }
}

// Load the glyphs for this text. Resolves when they're in, or after ms on a slow network
export function loadFont(text: string, ms = 400): Promise<void> {
  const f = fonts();
  if (!f) return Promise.resolve();
  return Promise.race([
    f.load(FONT, text).then(
      () => undefined,
      () => undefined,
    ),
    new Promise<void>((r) => setTimeout(r, ms)),
  ]);
}

// Fetch the common Korean files, plus whatever extra text is about to be shown
export function preloadHangul(extra = "", ms = 1500) {
  return loadFont(HANGUL_SUBSETS + extra, ms);
}
