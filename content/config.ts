// Font, speed and fading are tuned here.

// Paragraph alignment. Try one for a moment by adding ?align=pretty to the address
//   justify        1. Justified, breaks between words (gaps can open up on narrow screens)
//   justify-char   2. Justified, Korean/CJK may break between characters; English still breaks between words (hyphenated)
//   justify-inter  3. Justified, spreads leftover space between characters (browser support varies)
//   pretty         4. Left-aligned, avoids a single word on the last line
//   center         5. Centered
//   responsive     6. 1 on desktop, 4 on mobile (under 768px)
export const ALIGNS = ["justify", "justify-char", "justify-inter", "pretty", "center", "responsive"] as const;
export type Align = (typeof ALIGNS)[number];

export const config = {
  align: "justify-char" as Align,

  // To change the font: 1) change family below 2) change the @import at the top of app/globals.css
  font: {
    family: '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
    weight: 500,
  },

  // Typewriter speed (milliseconds)
  typing: {
    startDelayMs: 500, // Before the first character on load
    charMs: 60, // Per character
    punctuationPauseMs: 280, // Extra pause after . , ? !
    nextDelayMs: 500, // After an answer, before the next question
    deleteMs: 35, // Per deleted character when an answer is rewritten (2026-11-21 → November 21, 2026)
  },

  // Default answer (fallback in content/copy.ts). Shown faintly after this long without input
  fallback: {
    delayMs: 4000,
  },

  // Capitalizes an answer's first letter on screen (the stars → The stars). {1} gets the answer as typed
  autoCapitalize: true,

  // Adds a period to an answer that doesn't end in punctuation.
  // Only on screen: {1} in later lines gets the answer as typed.
  autoPeriod: {
    enabled: true,
    mark: ".",
    // Ending in one of these counts as already finished
    endMarks: ".?!…~。？！",
    // No period after these (or after an emoji)
    skipEndings: [":)", ":(", ":D", ";)", "^^", ";", "lol", "haha", "ㅋ", "ㅎ", "ㅠ", "ㅜ"],
  },

  // Fading of past text
  fade: {
    pastOpacity: 0.25, // 0 = invisible, 1 = unchanged
    durationMs: 600,
  },

  // Paging (components/pager.tsx, example at /paging). The focused sentence is 1 (unchanged)
  paging: {
    pastOpacity: 0.3, // Readable sentences outside the focus
    hiddenOpacity: 0.12, // Not-yet-revealed (scrambled) text, for a scramble effect
    charMs: 20, // Typing speed for long text. 0 shows it all at once
    controlsHeight: "52.7dvh", // Mobile button area: the room the keyboard takes up, used for buttons when it's closed. Drag the dashed line on a phone to find yours
    flipMs: 260, // Slide-in time when the page changes
  },
};
