// Every line of text on screen lives here.
// {1}, {2} … inside a line become the 1st, 2nd … answer. (e.g. "What made you think of {1}?")
// Add or remove as many questions as you like.
//
// The page first asks which language to use (language below), then goes on in English (en) or Korean (ko).
// The language answer doesn't count: {1} is still the 1st answer after it.
// The questions below are a tour: each one asks the visitor to try one feature. Replace them with your own.

import type { Format, FormatType, Lang } from "@/lib/formats";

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

// Every line in one language
export type Copy = {
  questions: Question[];
  ending: string;
  skipHint: string;
  retry: Record<FormatType, string>;
  paging: Record<"nav" | "prevSentence" | "nextSentence" | "prevPage" | "nextPage" | "keyGuide" | "more", string>;
};

const en: Copy = {
  // Shown one at a time, in order
  questions: [
    // Free text. Answers get a capital letter and a period on screen
    {
      text: "Type anything you like and press Enter.",
    },
    // {1} brings back the 1st answer. A default answer shows up faintly after a few idle seconds
    {
      text: "“{1}”: earlier answers can come back like that. Now type nothing, wait a few seconds, then press Enter.",
      fallback: { shown: "This is a default answer", fill: "" },
    },
    // Number + unit: a word instead of a number is asked again
    {
      text: "A number question (type: number) takes a number with a unit, here people. How many live with you? Try a word first and see what happens.",
      format: { type: "number", unit: "people", integer: true, min: 0, max: 1000 },
    },
    // Date: 2026-11-21, 11/21/2026, nov 21, tomorrow, next friday …
    {
      text: "A date question (type: date). Write it the way you usually do: 2026-11-21, nov 21, even tomorrow or next friday. It comes out in one shape.",
      format: { type: "date" },
    },
    // Time: 19:30, 7pm, half past 7 …
    {
      text: "A time question (type: time). Write a time like 19:30, 7pm or half past 7, and it becomes 7:30 PM.",
      format: { type: "time" },
    },
    // Choice: the options appear faintly as soon as the question ends
    {
      text: "A choice question (type: choice): only the options count, and one letter is enough. What do you drink first?",
      format: { type: "choice", options: ["Coffee", "Tea"] },
    },
    // Yes or no
    {
      text: "A yes-or-no question (type: yesno): y, yep and nope all work. Have you seen a page like this before?",
      format: { type: "yesno" },
    },
    // Several options at once
    {
      text: "Pick as many as you like (type: multi), with commas or “and” between. Which of these do you use?",
      format: { type: "multi", options: ["Phone", "Laptop", "Tablet", "Desktop"] },
    },
    // Money: 4.5, $4.50, 30k …
    {
      text: "An amount of money (type: money): 4.5, $4.50 and 30k all work. What would you pay for a good coffee?",
      format: { type: "money" },
    },
    // A length of time: 1h30m, 90 min, an hour and a half …
    {
      text: "A length of time (type: duration): 1h30m, 90 min, an hour and a half. How long is your way to work?",
      format: { type: "duration" },
    },
    // A rating out of 5
    {
      text: "A rating out of 5 (type: rating): a number, a word or ★★★★. How is the tour so far?",
      format: { type: "rating" },
    },
    // Email: checked, lowercased, a started domain finished
    {
      text: "An email address (type: email). A made-up one is fine. Start a domain, like jo@gm, and it gets finished.",
      format: { type: "email" },
    },
    // Phone number
    {
      text: "A phone number (type: phone), made up is fine: 5551234567 becomes (555) 123-4567.",
      format: { type: "phone" },
    },
    // Web address
    {
      text: "A web address (type: url): https:// is added for you. A site you like?",
      format: { type: "url" },
    },
    // A measurement in one unit, converted from others
    {
      text: "A measurement (type: measure) comes out in one unit, here centimeters: 5'10\" becomes 178 cm. How tall are you?",
      format: { type: "measure", unit: "cm", min: 30, max: 300 },
    },
    // A name: "i'm sam" → Sam
    {
      text: "Last, a name (type: name): “i'm sam” becomes Sam. What should I call you?",
      format: { type: "name" },
    },
  ],

  // The line after the last answer. No more input after this. [label](https://…) in any line shows the label as a link
  ending:
    "Nice to meet you, {16}. That's the tour. Read it back sentence by sentence, then write your own questions in content/copy.ts. Want to use this UI yourself? Start [here](https://github.com/supatipanno5611/text-only-ui).",

  // Placeholder hint for the default answer (screen readers read it)
  skipHint: "press Enter to use this",

  // What the page asks when an answer doesn't fit its format (override per question with format.retry)
  retry: {
    number: "Could you give me that as a number?",
    date: "Could you write it as a date, like 2026-11-21 or Nov 21, 2026?",
    time: "Could you write it like 7:30 AM or 19:30?",
    choice: "Could you pick one of these?", // The options follow faintly. Put {options} in to spell them out
    yesno: "Yes or no?",
    multi: "Could you pick from these? Commas between are fine.",
    money: "Could you write it as an amount, like $4.50 or 30k?",
    duration: "Could you write it like 1h30m or 90 minutes?",
    rating: "Could you rate it with a number, like 4?",
    email: "That doesn't look like an email address. Could you check it?",
    phone: "Could you write just the number, like 555-123-4567?",
    url: "Could you write a web address, like example.com?",
    measure: "Could you give it as a number with a unit?",
    name: "What should I call you?",
  },

  // Paging (components/pager.tsx). Screen readers read the button names
  paging: {
    nav: "Reading navigation",
    prevSentence: "Previous sentence",
    nextSentence: "Next sentence",
    prevPage: "Previous page",
    nextPage: "Next page",
    keyGuide: "← → to move by sentence, ↑ ↓ by page", // Desktop only. Buttons take its place on mobile
    more: "Continued on the next page. Press Enter or tap to go on.", // Read out when a full page stops at ▾
  },
};

// The same tour in Korean. Answers are rewritten in Korean too (3명, 2026년 11월 21일, 오후 7시 30분, 예, 3,500원 …)
const ko: Copy = {
  questions: [
    {
      text: "아무 말이나 쓰고 Enter를 눌러 보세요.",
    },
    {
      text: "“{1}”: 앞에서 한 답은 이렇게 다시 불러올 수 있어요. 이번엔 아무것도 치지 말고 몇 초 기다렸다가 Enter를 눌러 보세요.",
      fallback: { shown: "이건 기본 답이에요", fill: "" },
    },
    {
      text: "숫자 질문(type: number)은 단위가 붙는 숫자를 받아요. 여기선 사람 수예요. 몇 명이 같이 사나요? 먼저 글자를 써 보면 어떻게 되는지 보세요.",
      format: { type: "number", unit: "명", integer: true, min: 0, max: 1000 },
    },
    {
      text: "날짜 질문(type: date)이에요. 2026-11-21, 11월 21일, 내일, 다음 주 금요일처럼 평소 쓰는 대로 써 보세요. 한 가지 모양으로 바뀌어요.",
      format: { type: "date" },
    },
    {
      text: "시간 질문(type: time)이에요. 19:30, 7pm, 오후 7시 반처럼 써 보세요. 오후 7시 30분 모양으로 바뀌어요.",
      format: { type: "time" },
    },
    {
      text: "보기 질문(type: choice)은 보기 중에서만 고를 수 있고, 한 글자면 돼요. 뭘 먼저 마시나요?",
      format: { type: "choice", options: ["커피", "차"] },
    },
    {
      text: "예·아니요 질문(type: yesno)이에요. 네, 응, ㅇㅇ, 아니, ㄴㄴ 다 돼요. 이런 페이지를 본 적 있나요?",
      format: { type: "yesno" },
    },
    {
      text: "여러 개 고르기(type: multi)예요. 쉼표나 ‘랑’으로 이어 쓰면 돼요. 이 중에 뭘 쓰나요?",
      format: { type: "multi", options: ["폰", "노트북", "태블릿", "데스크톱"] },
    },
    {
      text: "금액(type: money)이에요. 4500, 4천5백원, 3만원처럼 써 보세요. 좋은 커피 한 잔이면 얼마까지 낼 수 있나요?",
      format: { type: "money" },
    },
    {
      text: "기간(type: duration)이에요. 1시간 30분, 한 시간 반, 90분 다 돼요. 출퇴근에 얼마나 걸리나요?",
      format: { type: "duration" },
    },
    {
      text: "점수(type: rating)는 5점 만점이에요. 4, 4점, 넷, ★★★★ 다 돼요. 지금까지 둘러보기는 어때요?",
      format: { type: "rating" },
    },
    {
      text: "이메일(type: email)이에요. 지어낸 주소도 괜찮아요. jo@nav처럼 도메인을 쓰다 말면 채워 줘요.",
      format: { type: "email" },
    },
    {
      text: "전화번호(type: phone)예요. 지어낸 번호도 괜찮아요. 01012345678은 010-1234-5678이 돼요.",
      format: { type: "phone" },
    },
    {
      text: "웹 주소(type: url)예요. https:// 는 알아서 붙어요. 좋아하는 사이트가 있나요?",
      format: { type: "url" },
    },
    {
      text: "측정값(type: measure)은 정한 단위로 바꿔 받아요. 여기선 센티미터라 5피트 10인치는 178cm가 돼요. 키가 몇이에요?",
      format: { type: "measure", unit: "cm", min: 30, max: 300 },
    },
    {
      text: "마지막은 이름(type: name)이에요. ‘저는 김철수입니다’는 김철수가 돼요. 뭐라고 부를까요?",
      format: { type: "name" },
    },
  ],

  ending:
    "반가워요, {16}. 둘러보기는 여기까지예요. 한 문장씩 다시 읽어 보고, content/copy.ts 에 나만의 질문을 써 보세요. 이 UI를 사용하고 싶다면 [여기](https://github.com/supatipanno5611/text-only-ui)로.",

  skipHint: "Enter를 누르면 이 답으로",

  retry: {
    number: "숫자로 써 주시겠어요?",
    date: "2026-11-21 이나 2026년 11월 21일처럼 써 주시겠어요?",
    time: "오후 7시 30분이나 19:30처럼 써 주시겠어요?",
    choice: "이 중에서 하나 골라 주시겠어요?",
    yesno: "네, 아니요로 답해 주시겠어요?",
    multi: "이 중에서 골라 주시겠어요? 여러 개면 쉼표로 이어 쓰면 돼요.",
    money: "4500원이나 3만원처럼 금액으로 써 주시겠어요?",
    duration: "1시간 30분이나 90분처럼 써 주시겠어요?",
    rating: "4처럼 숫자로 매겨 주시겠어요?",
    email: "이메일 주소 모양이 아니에요. 다시 확인해 주시겠어요?",
    phone: "010-1234-5678처럼 번호만 써 주시겠어요?",
    url: "example.com처럼 웹 주소로 써 주시겠어요?",
    measure: "단위가 붙은 숫자로 써 주시겠어요?",
    name: "뭐라고 부르면 될까요?",
  },

  paging: {
    nav: "읽기 이동",
    prevSentence: "이전 문장",
    nextSentence: "다음 문장",
    prevPage: "이전 쪽",
    nextPage: "다음 쪽",
    keyGuide: "← → 문장 이동, ↑ ↓ 쪽 이동",
    more: "다음 쪽에 이어집니다. Enter를 누르거나 화면을 눌러 넘기세요.",
  },
};

export const copy = {
  // Browser tab title and search description
  meta: {
    title: "text-only-ui",
    description: "A page that talks: questions and answers in plain black text on white.",
  },

  // The very first question. Written in both languages, since none is picked yet.
  // An empty Enter picks English. k, ko, korean, 한 … pick Korean (components/dialogue.tsx)
  language: {
    text: "Hi. Which language? 어떤 언어로 할까요?",
    fallback: { shown: "English", fill: "en" },
    format: { type: "choice", options: ["English", "한국어"], retry: "English or 한국어?" },
  } as Question,

  en,
  ko,
};

export type { Lang };

// Format examples. Copy into questions above. What each one accepts: lib/formats.ts
//
// Number + unit: 170 → 170 cm, 1200 → 1,200 people
//   { text: "How tall are you?", format: { type: "number", unit: "cm", min: 50, max: 250 } }
//   { text: "How many people live with you?", format: { type: "number", unit: "people", integer: true, min: 0 } }
//
// Date: 19900503, 1990-05-03, 5/3/1990, May 3 1990 → May 3, 1990. Also tomorrow, next friday, in 3 days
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
// Any number of the options: "co, tea", "coffee and tea" → Coffee and Tea. all → every option
//   { text: "What do you drink?", format: { type: "multi", options: ["Coffee", "Tea", "Water"] } }
//
// Yes or no: y, yep, nope, 네, ㄴㄴ → Yes / No
//   { text: "Do you drink coffee?", format: { type: "yesno" } }
//
// Money: 30k, $1,200, 3만원 → $30,000, $1,200, ₩30,000. currency: "USD" or "KRW" for answers without a sign
//   { text: "What's your budget?", format: { type: "money", currency: "USD", min: 1 } }
//
// Length of time: 1h30m, 90 min, an hour and a half → 1 hour 30 minutes
//   { text: "How long have you lived here?", format: { type: "duration" } }
//
// Rating: 4, four, ★★★★, 8/10 → 4 / 5. max sets the top (5 by default)
//   { text: "Out of 10, how was it?", format: { type: "rating", max: 10 } }
//
// Email, phone, web address: checked and written one way
//   { text: "Your email?", format: { type: "email" } }
//   { text: "Your phone number?", format: { type: "phone" } }
//   { text: "Your website?", format: { type: "url" } }
//
// Measurement in one unit, converted: 150 lb → 68 kg. Units: mm cm m km in ft yd mi g kg lb oz ml l cup gal °C °F
//   { text: "How much do you weigh?", format: { type: "measure", unit: "kg", min: 2, max: 400 } }
//
// Name: "i'm sam lee" → Sam Lee
//   { text: "What should I call you?", format: { type: "name" } }
//
// A different retry line for one question
//   format: { type: "number", unit: "cm", retry: "Just the number, in centimeters?" }
