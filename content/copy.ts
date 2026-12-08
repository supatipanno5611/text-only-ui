// Every line of text on screen lives here.
// {1}, {2} … inside a line become the 1st, 2nd … answer. (e.g. "What made you think of {1}?")
// Add or remove as many questions as you like.
//
// The questions below are a tour: each one asks the visitor to try one feature. Replace them with your own.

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
    // Free text. Answers get a capital letter and a period on screen
    {
      text: "Hi. Type anything you like and press Enter.",
    },
    // {1} brings back the 1st answer. A default answer shows up faintly after a few idle seconds
    {
      text: "“{1}”: earlier answers can come back like that. Now type nothing, wait a few seconds, then press Enter.",
      fallback: { shown: "This is a default answer", fill: "" },
    },
    // Year: 95 is rewritten to 1995
    {
      text: "Type a year. Two digits work too, like 95.",
      format: { type: "year" },
    },
    // Number + unit: a word instead of a number is asked again
    {
      text: "Now a number, in centimeters. Try a word first and see what happens.",
      format: { type: "number", unit: "cm", min: 1, max: 1000 },
    },
    // Date: 2026-11-21, 11/21/2026, nov 21 …
    {
      text: "Type a date, any way you usually write one.",
      format: { type: "date" },
    },
    // Time: 1930, 7pm, half past 7 …
    {
      text: "Type a time, like 1930, 7pm or half past 7.",
      format: { type: "time" },
    },
    // Choice: the options appear faintly as soon as the question ends
    {
      text: "Last one: which did you like best? One letter is enough.",
      format: { type: "choice", options: ["Year", "Number", "Date", "Time"] },
    },
  ] as Question[],

  // The line after the last answer. No more input after this
  ending:
    "{7}, good pick. That's the tour. Read it back sentence by sentence, then write your own questions in content/copy.ts.",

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
