# UI reset plan: from vibe-coded to crafted

Status: direction decided 2026-12-02; port in progress (see §5). First written 2026-12-01, after a screen-by-screen review of v2, run locally at
1440, 1024 and 390 px in light and dark.

## 1. Diagnosis: why v2 reads as AI slop

The engine, coach runtime, domain and data layers are not the problem. The surface and the product
shape are. These are the specific tells, roughly in order of damage.

### A. Placeholder data from unfinished features

Correction from the owner: these are dummy data standing in for features that are not
implemented yet, not deliberate fakes. The risk is the same for a visitor to a deployed build,
who cannot tell placeholder from real. Rule: dummy data is fine in prototypes; in a deployed
build, an unfinished feature shows an empty state or stays hidden until it is real.

What the review found:

- The Sage panel opens on scripted conversations on every screen (`src/coach/seeds.ts`,
  `showcase-script.ts`). Some of them include **messages the user never sent**, such as "I'm
  stuck. Just tell me the answer." and "How did I miss b7?".
- "Sage sees: your last 9 games" appears on a fresh install with zero games. "Puzzle rating
  1482" appears while the puzzles are not even downloaded.
- The sidebar shows a **Mistakes badge of 7** while the Mistake Bank says "Nothing saved yet".
- The moment a user notices one fake number, every real number stops being believed.

### B. The USP is buried

- The core idea is "a grandmaster shows you where each candidate leads". It lives in a modal
  ("Calculation tree") behind the fourth button on the Analysis screen, and it opens on a
  _sample_ position.
- Meanwhile Today, the garden, the streak, Growth, Friends ("Soon") and five Sage personas
  (Planner, Grandmaster, Companion, Teacher, Open Q&A) all compete for the same attention.
- There are 24 routes and 11 nav items. Every one of them has equal visual weight.

### C. Not responsive at all

- Below 1024 px, `DesktopOnlyGate` replaces the app with a joke screen: "Whoa, this king is too
  big for your pocket… Pro tip: rotating your phone does not count. We checked."
- Lichess and chess.com both prove a phone board works. Most casual chess happens on phones.

### D. Visual defaults

- Inter for body text and Bricolage Grotesque for display: the two highest-probability AI font picks.
- Everything is a rounded bordered card, often a card inside a card. There are 382 `rounded-*`
  usages, and the chess board itself has rounded corners.
- Pastel-green pill buttons with a thick orange bottom border ("Start · 2 min", "Water it
  today", "Bring in the puzzles"): a decorative 3D gimmick that matches nothing else.
- Dashed-border empty states everywhere, each with an icon in a circle, a title, a gray line and
  a pill button.
- Cute copy in place of information ("Your chess garden", "Seed · 3 more days to sprout", "A
  freeze keeps it watered", the phone joke).
- The permanent right chat panel takes about 25% of every screen, even on Play with no game.
- The board uses a low-contrast gray-green theme with a cartoonish piece set and rounded
  corners. The arrows are lavender, and lavender means nothing in chess.
- Purple appears as a "think" color in the prototype. Purple is the most common AI accent.

### E. What is already good (keep it)

- `prototype/think-mode.html` is the right product idea: candidates labelled A and B with
  lettered arrows on the board, "Ends for me: good / equal / bad", and "Check with engine".
  This _is_ the USP. Build the product around it.
- The Calculation tree's data model (named plans, evals per node, "Where each candidate ends
  up", the takeaway, "Test me") is strong. It only needs a better home and layout.
- Analysis has a sensible structure: an engine card, a Moves / Explorer / FEN tab set and an
  eval bar.
- The data honesty is mostly already in place: "on this device", "your key stays encrypted in
  this browser".

## 2. Direction (decided 2026-12-02)

The reference design is **`prototype/redesign.html`**. It is one file that has every page, the Think
mode and the Sage panel. When this plan and the prototype disagree, the prototype wins.
`prototype/today/d-board-native.html` is the original Today mock it grew from.

An earlier draft of this section proposed a minimal "chess book" look: four places, no cards, and
the coach in a closed drawer. The owner rejected it as amateur. These are the decisions that replaced it:

- **Shell: the app on the left, Sage on the right.**
  - A left sidebar that folds to icons on board pages.
  - A top bar with the breadcrumb, Ctrl+K search, "Ask Sage" and the theme toggle.
  - Sage docked as its own right column at 1280 px and wider. Below that it is an overlay sheet.
  - Below 1024 px a bottom tab bar replaces the sidebar.
  - Coach quotes and explanations sit **beside** the board in Sage, not stacked under it.
- **Visual direction: "board-native".** It keeps the dark premium shell but makes it read as chess,
  not as a generic SaaS dashboard.
  - A green-tinted graphite palette (cool stone in light mode) with one green accent.
  - Fraunces display for page titles, with Geist and Geist Mono for UI and notation.
  - Chess-vocabulary nav icons: a pawn for Today, a knight for Play, crossed swords for Puzzles,
    a toppled king for Mistakes.
  - A fading checker background at the top of every page. Today also gets a–h / 1–8 rulers.
  - A green board by default; Steel and Wood stay available in Settings.
- **Pages: keep the existing pages; don't cut to four.**
  - The nav is Today, Play, Puzzles and Mistakes, then Library (My games, Analysis, Openings),
    then You (Friends, Growth), then Settings.
  - **Learn is removed.** Static lessons exist in a thousand places and add nothing. Teaching moved
    to the two places only this app has:
    - Mistakes "Why is it bad?" steps through the engine's refutation of the user's own move, and
      Sage explains it.
    - The **Calculation ladder** (Drills): read a line, keep the board in your head, then play the
      next move on a board that hasn't moved. The ladder goes 2, then 4, then 6 moves deep. It needs
      no model.
- **Think is a mode of every board, not a page.**
  - Analysis opens in Think.
  - Play, Puzzles, Mistakes, Review and the ladder each have a Think button that works in place.
  - Nothing ever links to a separate "Open in Think".
- **Sage is bring-your-own endpoint.**
  - Settings asks for the API key, model and base URL, with presets for OpenAI, Anthropic, Gemini,
    OpenRouter, Ollama and Custom, plus a "Test connection" check.
  - The site ships no model, and there is no on-device option.
  - Everything except Sage's free chat works with no model configured.
- **Placeholder data.** Prototypes may use dummy data. In a deployed build, an unfinished feature
  shows an empty state or stays hidden until it is real.

## 3. Visual system

Every value comes from the prototype's `:root` tokens. Port them; don't re-derive them.

- **Colour.**
  - Surfaces: `--outer` (page), `--frame` (app frame), `--card`, `--card-2`, `--hover`,
    `--border`, `--border-2`.
  - Text: `--text`, `--muted`, `--faint`.
  - Accent: `--accent`, `--accent-text`, `--accent-soft`. The primary button uses the accent.
  - Candidate hues: `--A` blue, `--B` amber, `--C` teal, `--D` rose. They are used identically for
    the board arrow, the tile edge, the tag and Sage's quote edge.
  - Move quality: `--good`, `--inacc`, `--mistake`, `--blunder`, always with a glyph (✓ ?! ? ??).
  - Board squares are `--sq-light` and `--sq-dark`, with board themes green, steel and wood.
  - The checker texture is `--chk`.
  - No purple anywhere, no glows, no glassmorphism.
- **Type.**
  - `--display`: Fraunces 500/600 plus italic. Used for page `h1`s and the Today greeting, where the
    name is italic in the accent colour.
  - `--font`: Geist.
  - `--mono`: Geist Mono, with tabular figures for every number and move.
  - Figurine notation is an option in Settings.
- **Shape.** Cards have an 8 px radius and a 1 px border. Cards carry depth; don't strip it for
  minimalism.
- **Board.** Alpha pieces. Lettered candidate arrows appear in the candidate hues. A dashed faint
  arrow shows the engine's choice when the user missed it.
  **Never draw candidate arrows on a puzzle board**, because they give the answer away.
- **Motion.** Pieces slide. A line plays back at about 600 ms per ply. Respect
  `prefers-reduced-motion`.
- **Copy.** Plain and specific. No jokes in empty or error states.

## 4. The core screen: Think

### Flow

Product psychology is noted in brackets.

1. **Any board, one button.** Think opens on the current position of whatever board the user is on.
2. **Your candidates first.** The user plays up to four candidate moves on the board. Each gets a
   letter and an arrow, and nothing is actually played. _(Generation effect.)_
3. **Predict.** For each candidate the user marks whether it ends good, equal or bad. "Check with
   engine" stays disabled until every candidate has a guess. _(Curiosity gap.)_
4. **Reveal.** Each candidate gets a tile showing its eval, ✓ or ✗ against the guess, and its rank
   out of all legal moves.
   - If the user missed the engine's first choice, it is offered as a comparison candidate.
   - A stepper walks each line move by move.
   - Sage posts one quote per candidate in the right panel, edged in that candidate's hue, then a
     takeaway. _(Immediate feedback, progressive disclosure.)_
5. **Back.** "Done" (or "Back to game") returns to the board the user came from.

### Layout

- **1280 px and wider:** eval bar, then the board, then the Think column, with Sage docked on the right.
- **1024–1279 px:** the board and the Think column. Sage opens as an overlay through "Read Sage's notes".
- **Below 1024 px:** the board at full width, with the Think tiles under it. Touch targets are 44 px,
  and pieces support both tap-tap and drag.

## 5. Port plan: prototype to the React app

Keep `src/engine`, `src/chess`, `src/coach` (runtime and tools), `src/domain` and `src/data`.
Replace the look and the screens step by step. This is a reskin and refocus, not a rewrite.
Each step ends with these checks:

- `npm run validate` is green.
- Playwright screenshots at 390, 1100 and 1440 in both themes, compared against the prototype.
- No console errors.

| #   | Step                     | Main files                                                                                                                                                                         | Done when                                                                                               |
| --- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 0   | **Freeze the prototype** | `prototype/redesign.html`                                                                                                                                                          | The last small fixes are in and the owner has walked every page                                         |
| 1   | **Theme**                | `src/styles/globals.css` (tokens, fonts), `src/board/board.css`, `src/board/piece-sets.ts`, `src/design/theme/*`, nav icons in `src/app/navigation.ts`                             | The whole app wears the new palette, fonts, icons, board and checker; `no-raw-hex.test.ts` still passes |
| 2   | **Shell**                | `src/app/shell/*`: sidebar, top bar, Sage docked right with an overlay below 1280, bottom tab bar below 1024; delete `desktop-only-gate.tsx`; command palette                      | The app works at 390 px; Sage is docked or an overlay as in the prototype                               |
| 3   | **Board and Think**      | `src/board/*` (lettered arrows, marks), a new Think mode for any board, `src/features/analysis/*` opening in Think, Sage quotes through `src/coach/components`                     | Analysis runs the full predict, reveal and line flow on the live engine                                 |
| 4   | **Daily screens**        | `src/features/today`, `puzzles`, `mistakes` ("Why is it bad?"), `play` (a Think button that keeps the game going)                                                                  | These match the prototype; Today has no candidate arrows on the puzzle                                  |
| 5   | **Deploy** (deferred)    | `wrangler.jsonc`, README with a short GIF of Think                                                                                                                                 | Done last, by the owner, after testing locally                                                          |
| 6   | **The rest**             | `review`, `openings`, `drills` + the Calculation ladder, `settings` (BYO model endpoint), `onboarding`, `progress`, `friends`/`share` (dummy data hidden or shown as empty states) | Every prototype page exists in the app                                                                  |
| 7   | **Remove Learn**         | `src/features/learn`, its nav entry and routes; redirect `/learn` to the ladder                                                                                                    | No Learn code remains                                                                                   |

Order notes:

- Order decided 2026-12-02: 1 → 2 → 3 → 4 → 6 → 7, then clean up the lint, format and size
  failures that were already there. The owner tests locally, then deploys (step 5).
- Each step ends with the quick checks (typecheck, unit tests, build, screenshots). The owner
  does the full manual test pass.

## 6. Anti-slop checklist (run on every screen)

- [ ] In a deployed build, no number, message or badge exists that the user's own data didn't produce
- [ ] There is one primary action per screen
- [ ] No card inside a card; empty states are plain, with one action
- [ ] No Inter, no purple, no glow, no glassmorphism
- [ ] Colour carries chess meaning (candidate, move quality, side to move), or the element is neutral
- [ ] Notation is in mono with tabular figures, and evals are right-aligned
- [ ] It works at 390 px with no horizontal scroll and 44 px targets
- [ ] Empty, loading (engine thinking) and error states are designed, with plain copy
- [ ] The board is the largest element on every board screen
- [ ] No candidate arrows on a puzzle board before it is solved
- [ ] `prefers-reduced-motion` is honoured

## 7. Open decisions

1. Fraunces and Geist load from Google Fonts in the prototype. For the app, choose between
   self-hosting them (works offline, no third-party request) and Google Fonts. Recommendation:
   self-host, because the app is a PWA.
2. The Alpha piece set is "free for personal non commercial use" (`docs/licences.md`). That is fine
   for a free open-source project, but cburnett (GPLv2+) is the safe choice if that ever changes.
3. Friends, Share and Growth have no real backend data. At step 6, decide whether each one is hidden
   or shown as an honest empty state.
