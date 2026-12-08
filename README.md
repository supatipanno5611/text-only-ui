# texi

A page that talks. Black text on white, typed out one question at a time; the visitor types answers inline, and the conversation flows on as a single paragraph, page by page.

Next.js 16 + React 19 + TypeScript. No CSS framework, no UI library.

## Try it

```bash
npm install
npm run dev   # http://localhost:3100
```

The home page is a short tour. Each question shows one feature:

| Question | Feature | Things to try |
| --- | --- | --- |
| What are you curious about these days? | Free text, default answer | Wait a few seconds: a faint default appears. Press Enter on an empty answer to use it |
| What made you think of {1}? | Earlier answers in later lines | `{1}` is your first answer |
| What year were you born? | Year format | `95`, `'95`, `born in 1995` → rewritten to `1995` |
| How tall are you? | Number + unit, retry | `172` → `172 cm`. Type `very tall` to be asked again |
| When did you last take a real day off? | Date format | `2026-11-21`, `11/21/2026`, `nov 21` |
| What time do you usually wake up? | Time format | `7`, `730`, `7:30am`, `half past 7` → `7:30 AM` |
| And what do you drink first? | Choice | Options appear faintly. `c` is enough for Coffee; empty Enter asks again |

Answers without punctuation get a period on screen. Once the conversation fills a page, it moves to the next one: move by sentence with ← →, by page with ↑ ↓ (buttons on mobile).

`/paging` shows the same paging on a long text (`content/sample.txt`).

## Make it yours

Everything you are likely to change lives in `content/`:

- `content/copy.ts`: every line on screen. Questions, default answers, the ending, retry lines, button names. Format examples are at the bottom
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

An answer that doesn't fit is left as typed, and the page asks again with the line in `copy.retry` (or `format.retry` for one question). Korean input such as `95년생`, `오후 2시 반` is understood too.

## Paging

Long text is read in pages instead of scrolling.

- Pages are filled to the edge. A word that would be cut on a page's last line moves whole to the next page
- The whole text is one paragraph; blank lines become a single space
- Focus moves one sentence at a time. The focused sentence is dark (1), other readable text is faint (0.6), unrevealed text fainter (0.25)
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
