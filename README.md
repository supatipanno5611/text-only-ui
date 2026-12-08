# texi

A page that talks. Black text on white, typed out one question at a time; the visitor types answers inline, and the conversation flows on as a single paragraph, page by page.

Next.js 16 + React 19 + TypeScript. No CSS framework, no UI library.

## Try it

```bash
npm install
npm run dev   # http://localhost:3100
```

The home page is a short tour: each question asks you to try one feature. It starts by asking for a language: English (an empty Enter) or Korean (한국어).

| The page asks you to | Feature | What happens |
| --- | --- | --- |
| Type anything | Free text | `hello` shows as `Hello.`: capital letter and period added on screen |
| Wait, then press Enter on nothing | Earlier answers, default answer | Your first answer comes back in the question (`{1}`). After a few idle seconds a faint default appears; an empty Enter picks it |
| Type a year | Year format | `95` is rewritten to `1995` |
| Type a number in cm, a word first | Number + unit, retry | A word is asked again; `172` becomes `172 cm` |
| Type a date | Date format | `2026-11-21`, `11/21/2026`, `nov 21` → `November 21, 2026` |
| Type a time | Time format | `1930`, `7pm`, `half past 7` → `7:30 PM` |
| Pick one | Choice | Options appear faintly; one letter is enough (`t` → Time). An empty Enter asks again |

Once the conversation fills a page, it moves to the next one: move by sentence with ← →, by page with ↑ ↓ (buttons on mobile).

`/paging` shows the same paging on a long text (`content/sample.txt`).

## Make it yours

Everything you are likely to change lives in `content/`:

- `content/copy.ts`: every line on screen, in English (`en`) and Korean (`ko`), and the language question that picks one. Questions, default answers, the ending, retry lines, button names. Format examples are at the bottom
- `content/config.ts`: font, typing speed, fade, alignment, paging opacity
- `content/sample.txt`: the long text on `/paging`

When you change the font, also change the `@import` at the top of `app/globals.css`.

### Questions

```ts
{
  text: "What made you think of {1}?",          // {1} = the 1st answer
  fallback: { shown: "Hard to say", fill: "" }, // optional default answer
  format: { type: "year" },                     // optional answer format
}
```

Formats (parsing rules in `lib/formats.ts`):

| type | Accepts | Shows |
| --- | --- | --- |
| `year` | `2000`, `95`, `'95`, `born in 95` | `1995` |
| `number` (`unit`, `min`, `max`, `integer`) | `170`, `about 170cm`, `1,200` | `170 cm` |
| `date` | `19900503`, `1990-05-03`, `5/3/1990`, `May 3 1990`, `nov 21` | `May 3, 1990` |
| `time` | `1430`, `14:30`, `2:30pm`, `half past 2`, `noon` | `2:30 PM` |
| `choice` (`options`) | any unambiguous prefix | the option |

An answer that doesn't fit is left as typed, and the page asks again with the line in `retry` (or `format.retry` for one question). Korean input such as `95년생`, `오후 2시 반` is understood too, and in Korean the answer is rewritten in Korean: `1995년`, `172cm`, `2026년 11월 21일`, `오후 7시 30분`.

Korean text is drawn in Pretendard, which comes in many small files fetched as characters appear. `lib/fonts.ts` fetches the common ones ahead of time and holds back a typed character until its glyph has arrived, so typing Korean doesn't blink.

## Paging

Long text is read in pages instead of scrolling.

- Pages are filled to the edge. A word cut at the end of a page stays there, and the next page starts by showing the whole word again
- The whole text is one paragraph; blank lines become a single space
- Focus moves one sentence at a time. The focused sentence is dark (1), other readable text is faint (0.3), unrevealed text fainter (0.12)
- While text is being written, focus follows it. Going back stops following; returning to the end resumes it
- Desktop: ← → sentence, ↑ ↓ page, with a faint hint line. Mobile: two bars where the keyboard would be. Upper bar « page », lower bar ‹ sentence ›; each half of a bar is a button
- No tap or swipe to turn pages, only buttons and arrow keys
- An answer that overflows a page scrolls inside it while typing, and moves to the next page when sent

Building blocks, if you want paging on another screen:

- `lib/paging.ts`: splitting text into sentences and pages. No React
- `components/pager.tsx`: `<Pager text={...} />` for a whole reader, or `usePages`, `usePagerFocus`, `pageParts`, `PagerControls`, `useArrowKeys` separately
- `components/dialogue.tsx`: the conversation screen, built from the pieces above

## Deploy

It is a standard Next.js app. On [Vercel](https://vercel.com/new), import the repository and deploy with the default settings.

## License

[MIT](LICENSE)
