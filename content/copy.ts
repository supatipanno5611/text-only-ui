// Every line of text on screen lives here.
// {1}, {2} … inside a line become the 1st, 2nd … answer. (e.g. "What made you think of {1}?")
// Add or remove as many questions as you like.
//
// The questions below are a tour: each one shows off one feature. Replace them with your own.

import type { Format, FormatType } from "@/lib/formats";

export type Question = {
  text: string;
  // A default answer for people with nothing to say. Without it, an empty answer is not accepted
  fallback?: {
    shown: string; // Shown faintly after a few idle seconds. Pressing Enter on an empty answer picks it
    fill: string; // What goes into {n} in later lines when this answer is picked
  };
  // Answer format. Leave it out to accept anything. Types and examples at the bottom
  format?: Format;
};

export const copy = {
  // Browser tab title and search description
  meta: {
    title: "texi",
    description: "A page that talks: questions and answers in plain black text on white.",
  },

  // Shown one at a time, in order
  questions: [
    // Free text, a default answer after a few idle seconds, and {1} in later lines
    {
      text: "What are you curious about these days?",
      fallback: { shown: "Nothing in particular", fill: "that" },
    },
    {
      text: "What made you think of {1}?",
      fallback: { shown: "Hard to say", fill: "" },
    },
    // Year: try 95 or '95. It is rewritten to 1995
    {
      text: "What year were you born?",
      format: { type: "year" },
      fallback: { shown: "I'd rather not say", fill: "" },
    },
    // Number with a unit: try 172, or something that isn't a number to be asked again
    {
      text: "How tall are you?",
      format: { type: "number", unit: "cm", min: 50, max: 250 },
    },
    // Date: try 2026-11-21, 11/21/2026 or nov 21
    {
      text: "When did you last take a real day off?",
      format: { type: "date" },
    },
    // Time: try 7, 730, 7:30am or half past 7
    {
      text: "What time do you usually wake up?",
      format: { type: "time" },
    },
    // Choice: the options appear faintly as soon as the question ends. Type c or t
    {
      text: "And what do you drink first?",
      format: { type: "choice", options: ["Coffee", "Tea", "Water"] },
    },
  ] as Question[],

  // The line after the last answer. No more input after this
  ending: "Thank you for telling me. Let's keep talking about {1}.",

  // Placeholder hint for the default answer (screen readers read it)
  skipHint: "press Enter to use this",

  // What the page asks when an answer doesn't fit its format (override per question with format.retry)
  retry: {
    year: "Could you give me the year as a number, like 1995?",
    number: "Could you give me that as a number?",
    date: "Could you write it as a date, like 2026-11-21 or Nov 21, 2026?",
    time: "Could you write it like 7:30 AM or 19:30?",
    choice: "Could you pick one of these?", // The options follow faintly. Put {options} in to spell them out
  } satisfies Record<FormatType, string>,

  // Paging (components/pager.tsx). Screen readers read the button names
  paging: {
    nav: "Reading navigation",
    prevSentence: "Previous sentence",
    nextSentence: "Next sentence",
    prevPage: "Previous page",
    nextPage: "Next page",
    keyGuide: "← → to move by sentence, ↑ ↓ by page", // Desktop only. Buttons take its place on mobile
  },
};

// Format examples. Copy into questions above
//
// Year: 2000 → 2000, 95 → 1995, born in '95 → 1995
//   { text: "What year were you born?", format: { type: "year" } }
//   { text: "When did you join?", format: { type: "year", min: 1980 } }
//
// Number + unit: 170 → 170 cm, 1200 → 1,200 people
//   { text: "How tall are you?", format: { type: "number", unit: "cm", min: 50, max: 250 } }
//   { text: "How many people live with you?", format: { type: "number", unit: "people", integer: true, min: 0 } }
//
// Date: 19900503, 1990-05-03, 5/3/1990, May 3 1990 → May 3, 1990
//   { text: "When is your birthday?", format: { type: "date" } }
//
// Time: 1430, 14:30, 2:30pm, half past 2 → 2:30 PM
//   { text: "What time were you born?", format: { type: "time" } }
//
// One of the options: a prefix is enough when it narrows to one (co → Coffee)
//   The options appear faintly after the caret as soon as the question ends, so don't repeat them in the question.
//   An empty Enter asks again with retry.choice. With a fallback, an empty Enter picks the fallback instead
//   { text: "What do you drink first?", format: { type: "choice", options: ["Coffee", "Tea"] } }
//
// A different retry line for one question
//   format: { type: "year", retry: "Just the year, in numbers?" }
