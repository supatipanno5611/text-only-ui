# texi

A page that talks. Black text on white, typed out one question at a time; the visitor types answers inline, and the conversation flows on as a single paragraph, page by page.

Next.js 16 + React 19 + TypeScript. No CSS framework, no UI library.

## Try it

```bash
npm install
npm run dev   # http://localhost:3100
```

The home page is a short tour: each question asks you to try one feature, and the format questions say which `type` they are. It starts by asking for a language: English (an empty Enter) or Korean (한국어).

| The page asks you to | Feature | What happens |
| --- | --- | --- |
| Type anything | Free text | `hello` shows as `Hello.`: capital letter and period added on screen |
| Wait, then press Enter on nothing | Earlier answers, default answer | Your first answer comes back in the question (`{1}`). After a few idle seconds a faint default appears; an empty Enter picks it |
| Type a number of people, a word first | Number + unit, retry | A word is asked again; `3` becomes `3 people` |
| Type a date | Date format | `2026-11-21`, `11/21/2026`, `nov 21`, `tomorrow`, `next friday` → `November 21, 2026` |
| Type a time | Time format | `19:30`, `7pm`, `half past 7` → `7:30 PM` |
| Pick one | Choice | Options appear faintly; one letter is enough (`t` → Tea). An empty Enter asks again |
| Say yes or no | Yes / no | `y`, `yep`, `nope` → `Yes` / `No` |
| Pick several | Multi | `phone, la` → `Phone and Laptop` |
| Name a price | Money | `4.5`, `$4.50`, `30k` → `$4.50`, `$30,000` |
| Say how long | Duration | `1h30m`, `90 min`, `an hour and a half` → `1 hour 30 minutes` |
| Rate the tour | Rating | `4`, `four`, `★★★★` → `4 / 5` |
| Give an email | Email | lowercased and checked; `jo@gm` → `jo@gmail.com` |
| Give a phone number | Phone | `5551234567` → `(555) 123-4567`, `01012345678` → `010-1234-5678` |
| Give a website | URL | `example.com` → `https://example.com` |
| Give your height | Measure | `5'10"` → `178 cm` |
| Give your name | Name | `i'm sam` → `Sam`; the ending greets you with it and links to this repo |

When the conversation fills a page, it stops with ▾ and waits: Enter, Space, ↓ or a tap turns to the next page, and typing goes on there. Move by sentence with ← →, by page with ↑ ↓ (buttons on mobile).

`/paging` shows the same paging on a long text (`content/sample.txt`).

## Make it yours

Everything you are likely to change lives in `content/`:

- `content/copy.ts`: every line on screen, in English (`en`) and Korean (`ko`), and the language question that picks one. Questions, default answers, the ending, retry lines, button names. Format examples are at the bottom
- `content/config.ts`: font, typing speed, fade, paging opacity
- `content/sample.txt`: the long text on `/paging`

When you change the font, also change the `@import` at the top of `app/globals.css`.

### Questions

```ts
{
  text: "What made you think of {1}?",          // {1} = the 1st answer
  fallback: { shown: "Hard to say", fill: "" }, // optional default answer
  format: { type: "date" },                     // optional answer format
}
```

Formats (parsing rules in `lib/formats.ts`):

| type | Accepts | Shows |
| --- | --- | --- |
| `number` (`unit`, `min`, `max`, `integer`) | `170`, `about 170cm`, `1,200` | `170 cm` |
| `date` | `19900503`, `1990-05-03`, `5/3/1990`, `May 3 1990`, `nov 21` | `May 3, 1990` |
| `time` | `1430`, `14:30`, `2:30pm`, `half past 2`, `noon` | `2:30 PM` |
| `choice` (`options`) | any unambiguous prefix | the option |
| `multi` (`options`) | prefixes split by `,` `/` `and` `랑` …, or `all` | `Coffee and Tea` |
| `yesno` | `y`, `yes`, `yep`, `nope`, `네`, `ㅇㅇ`, `ㄴㄴ` | `Yes` / `No` |
| `money` (`currency`, `min`, `max`) | `30k`, `$1,200`, `3만원`, `1억 2천` | `$30,000`, `$1,200`, `₩30,000` |
| `duration` | `1h30m`, `90 min`, `1:30`, `an hour and a half`, `한 시간 반` | `1 hour 30 minutes` |
| `rating` (`max`) | `4`, `four`, `★★★★`, `4/5`, `8/10` | `4 / 5` |
| `email` | `Jo@Example.com`, `jo@gm` | `jo@example.com`, `jo@gmail.com` |
| `phone` | `01012345678`, `+82 10 …`, `5551234567` | `010-1234-5678`, `(555) 123-4567` |
| `url` | `example.com`, `naver.com이요` | `https://example.com` |
| `measure` (`unit`, `min`, `max`) | `5'10"`, `150 lb`, `98.6 F` | `178 cm`, `68 kg`, `37 °C` |
| `name` | `i'm sam lee`, `저는 김철수입니다` | `Sam Lee`, `김철수` |

An answer that doesn't fit is left as typed, and the page asks again with the line in `retry` (or `format.retry` for one question). Korean input such as `90년 5월 3일생`, `오후 2시 반` is understood too, and in Korean the answer is rewritten in Korean: `3명`, `2026년 11월 21일`, `오후 7시 30분`, `예`, `3,500원`, `1시간 30분`, `5점 만점에 4점`. To put a link in a line, write `[label](https://…)`: only the label is shown, and it links to the address.

Korean text is drawn in Pretendard, which comes in many small files fetched as characters appear. `lib/fonts.ts` fetches the common ones ahead of time and holds back a typed character until its glyph has arrived, so typing Korean doesn't blink.

## Paging

Long text is read in pages instead of scrolling.

- Pages end at a sentence boundary: a sentence that doesn't fit moves whole to the next page, leaving the rest of the page blank. Only a sentence longer than a page is cut, and the next page shows the cut word again at the top
- Text is justified
- The whole text is one paragraph; blank lines become a single space
- Focus moves one sentence at a time. The focused sentence is dark (1), other readable text is faint (0.3), unrevealed text fainter (0.12)
- While text is being written, focus follows it. Going back stops following; returning to the end resumes it
- Desktop: ← → sentence, ↑ ↓ page, with a faint hint line. Mobile: two bars where the keyboard would be. Upper bar « page », lower bar ‹ sentence ›; each half of a bar is a button
- No swipe to turn pages, only buttons and arrow keys. In the conversation, a tap also turns a page that stopped at ▾
- An answer that overflows a page scrolls inside it while typing, and moves to the next page when sent

Building blocks, if you want paging on another screen:

- `lib/paging.ts`: splitting text into sentences and pages. No React
- `components/pager.tsx`: `<Pager text={...} />` for a whole reader, or `usePages`, `usePagerFocus`, `pageParts`, `PagerControls`, `useArrowKeys` separately
- `components/dialogue.tsx`: the conversation screen, built from the pieces above

## Deploy

It is a standard Next.js app. On [Vercel](https://vercel.com/new), import the repository and deploy with the default settings.

## License

[MIT](LICENSE)
