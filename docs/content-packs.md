# Authoring a content pack

A content pack is one JSON file holding lessons, puzzles, or both. It is the only
way content gets into Chess King other than the puzzles that ship with the app,
and the same format is used by the builtin lesson pack, so nothing about your pack
is second class.

Validate it before you share it:

```sh
npm run content:validate path/to/your-pack.json
```

Exit codes: `0` everything valid · `1` problems found (they are printed, one line
per problem, naming the field) · `2` the check could not run.

---

## The smallest pack that works

```json
{
  "id": "knight-forks",
  "formatVersion": 1,
  "version": "1.0",
  "name": "Knight forks",
  "kind": "lessons",
  "licence": "CC BY-SA 4.0",
  "description": "Six positions where the knight hits two pieces at once.",
  "author": "Your name",
  "homepage": "https://example.com/knight-forks",
  "itemCount": 1,
  "lessons": [
    {
      "id": "knight-forks-intro",
      "packId": "knight-forks",
      "title": "The family fork",
      "summary": "King, queen and rook, all at once.",
      "difficulty": "beginner",
      "estimatedMinutes": 4,
      "themes": ["fork"],
      "prerequisites": [],
      "version": 1,
      "steps": [
        {
          "id": "knight-forks-intro-0",
          "index": 0,
          "kind": "info",
          "fen": "r3k2r/ppp2ppp/8/4N3/8/8/PPP2PPP/R3K2R w KQkq - 0 1",
          "orientation": "white",
          "prompt": "Find the square that hits everything.",
          "text": "The knight on e5 has one jump that attacks three pieces."
        },
        {
          "id": "knight-forks-intro-1",
          "index": 1,
          "kind": "move",
          "fen": "r3k2r/ppp2ppp/8/4N3/8/8/PPP2PPP/R3K2R w KQkq - 0 1",
          "orientation": "white",
          "prompt": "Play the fork.",
          "expectedMoves": ["Nd7"],
          "focusSquares": ["d7"],
          "arrows": [{ "from": "e5", "to": "d7", "kind": "best" }],
          "hints": ["Look for a square touching both rooks.", "The knight jumps to d7."],
          "successText": "That is the family fork.",
          "keyIdea": "A knight forks best from a square the king cannot reach."
        }
      ]
    }
  ],
  "puzzles": []
}
```

## The fields

**The pack itself** — `id` (unique, kebab-case), `formatVersion` (`1` today; a
pack claiming a higher number is refused with a readable message rather than a
stack trace), `version` (your own revision, any string), `name`, `kind`
(`lessons` · `puzzles` · `openings` · `drills`), `licence` (**required** — an SPDX
id such as `CC-BY-SA-4.0`, or the licence text), `itemCount` (must equal
`lessons.length + puzzles.length`; a count that lies makes progress bars lie, so
it is checked), and the optional `description`, `author` and `homepage`.

`source`, `importedAt` and `updatedAt` describe _this installation's copy_ of a
pack and are stamped on import. Do not put them in the file.

**A lesson** — `id`, `packId`, `title`, `summary`, `difficulty` (`beginner` ·
`intermediate` · `advanced`), `estimatedMinutes`, `themes`, `prerequisites`
(lesson ids that lock this one on the course map), `version`, and `steps`.

**A step** — `id`, `index` (0-based and consecutive; gaps are rejected), `kind`
(`info` · `move` · `choice` · `quiz`), `fen` (the position **before** the move),
`orientation`, `prompt` (the headline), and optionally `text`, `expectedMoves`
(SAN), `alternativeMoves` + `alternativeText` (accepted, but answered differently),
`focusSquares`, `arrows` (`{from, to, kind}` where kind is `best` · `threat` ·
`sage`), `marks`, `hints` (at most three, in ladder order), `successText`,
`failureText`, `keyIdea`.

**A puzzle** inside a pack uses the same shape as the shipped ones — see
`src/domain/puzzle.ts`, where every field names the CSV column it came from. The
importer stamps `packId` onto a pack's puzzles so removing the pack can find them
again.

## Rules the validator enforces

- The schema in `src/domain` — every field, every enum, FEN structure, SAN and
  UCI shape.
- `formatVersion` no higher than this app reads.
- `itemCount` matches what the pack carries.
- No duplicate lesson or puzzle id inside one pack.
- Step `index` values consecutive from 0.
- A licence is present.

Two packs may not claim the same lesson id; the registry refuses the second,
because progress would otherwise be ambiguous.

## Importing

```ts
import { importContentPackFromFile, importContentPackFromUrl } from '@/content'

const result = await importContentPackFromFile(file)
if (!result.ok) console.error(formatPackReport(result.error))
```

Both return a `Result`; a failure is a `PackValidationReport` with one problem per
offending field, which is what the import dialog renders. Nothing throws.

---

## The builtin lesson pack

None. The tutorial pack that used to be converted from `public/tutorial/` has been
removed; lessons come only from community packs a user imports.
