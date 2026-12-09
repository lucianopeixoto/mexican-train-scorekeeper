# Mexican Train Scorekeeper

A standalone scorekeeper for Mexican Train (Mexican dominoes) games.
Photograph each player's remaining tiles at the end of a round, review
the counted tiles, and keep a running score table with CSV export.
No account, no cloud service: the app runs on your own machine and
stores its data in a local SQLite database.

The interface is available in Brazilian Portuguese (default), English,
Spanish, French, Italian, and Simplified Chinese, with a language
switcher in the header.

## Mexican Train scoring, in short

- A match uses one domino set: double-9, double-12, double-15, or
  double-18.
- There is one round per double, starting at the set's highest double
  and going down to double-blank (0-0). A double-12 set has 13 rounds.
- In each round, every player counts the pips left in the tiles still
  in their hand. The player who went out (dominoed) scores 0 for the
  round.
- After the last round, the player with the fewest total points wins.
- This app records one score per player per round and shows the live
  standings, fewest points first.

## Running it

Requirements: Node.js 20 or newer, npm.

```sh
npm install
npm run dev     # development: client on http://localhost:5173
```

Production:

```sh
npm run build
npm start       # serves the built client and the API on port 3000
```

Set `PORT` to change the port, and `DATA_DIR` to move the database and
uploaded photos elsewhere (default: `server/data`, gitignored).

The app starts empty. Create a match, add 2 to 8 players, and record
each round as it is played.

## Photo tile counting (vision)

The score editor can photograph a player's remaining tiles and ask a
vision-capable chat model to count them. The counted tiles are always
shown for review first: add, remove, or edit tiles, and the total
updates live. Nothing is saved until you press save.

Configuration is server-side only, through environment variables (see
`.env.example`). The API key is never sent to the browser.

```sh
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.openai.com/v1   # any OpenAI-compatible endpoint
OPENAI_VISION_MODEL=gpt-4o-mini            # any vision-capable chat model
```

With no `OPENAI_API_KEY` configured, the scan endpoint answers with a
`vision_not_configured` error and the app falls back to manual tile
entry. The app stays fully usable without a key.

The scan request includes the active UI language, and the server sends
the vision prompt in that language (pt-BR, en, es, fr, it, zh-CN;
English fallback). The structured answer (tile list, pip total,
confidence, uncertain tile indices) is the same in every language.

### Low-light handling

Table photos are often dark, and dim photos used to fail the scan most
of the time. The app handles this on the client before anything is
uploaded:

- The photo's average brightness is measured on a canvas. Dark photos
  are auto-enhanced (gamma, brightness, and contrast) and the enhanced
  version is sent to the vision service.
- If the first scan comes back with low confidence or fails, the app
  retries once with a more aggressively enhanced version before
  reporting failure.
- The in-app camera shows a live brightness warning ("too dark, add
  light or turn on the torch"), a torch toggle when the device
  supports it, tap-to-focus where supported, and framing guidance.
- The vision prompt instructs the model to count tiles even in dim or
  low-contrast photos and never to refuse solely because of lighting,
  and to report which tiles it is unsure about. Uncertain tiles are
  flagged on the review screen.
- If canvas enhancement is unavailable, the original photo is used
  unchanged, so the flow never breaks because of enhancement.

## CSV export

The "Export spreadsheet (CSV)" button downloads a semicolon-separated
CSV with a UTF-8 BOM, which opens correctly in Excel and Google
Sheets. The filename includes the match date
(`mexican-train-YYYY-MM-DD.csv`). Column headers use the active UI
language at export time. Contents:

1. One row per round per player with a recorded score: round, player,
   tiles (as `a-b` pairs), points.
2. One totals row per player.
3. The final standings, best (fewest points) first.

## API

JSON REST API under `/api`:

| Method | Route | Purpose |
| ------ | ----- | ------- |
| POST | `/api/matches` | Create a match (`setSize`, `playerNames`) |
| GET | `/api/state` | All matches with players, scores, photo URLs |
| POST | `/api/matches/:id/scores` | Save or replace one player's round score |
| DELETE | `/api/matches/:id/scores/:round/:player` | Delete one score (and its photo) |
| POST | `/api/matches/:id/finish` | Finish a match, freezing standings |
| POST | `/api/matches/:id/reopen` | Reopen a finished match for editing |
| DELETE | `/api/matches/:id` | Delete a match, its scores, and photos |
| POST | `/api/photos` | Upload a photo (multipart), returns a key and URL |
| GET | `/api/photos/:key` | Serve an uploaded photo |
| DELETE | `/api/photos/:key` | Delete an unreferenced photo |
| POST | `/api/scan` | Count tiles in an uploaded photo (multipart `photo` plus `locale` field) |

A finished match rejects score edits until reopened. Deleting a score
or a match deletes its photo files too.

## Project layout

```text
client/
  src/
    locales/            JSON dictionaries, one per language
    components/         ScoreEditor, CameraCapture
    lib/photo.ts        brightness measurement and enhancement
    api.ts              REST client
    csv.ts              CSV export builder
    i18n.tsx            locale context, persistence, Intl formatters
    App.tsx             match list, match detail, standings, rounds
server/
  src/
    index.ts            Express app, routes, photo storage
    db.ts               SQLite access (node:sqlite)
    scan.ts             vision service client
    prompts.ts          vision prompts in all 6 languages
    validation.ts       Zod schemas for the API boundary
scripts/
  i18n-add.mjs         scaffold a new language
  i18n-check.mjs       validate locale files against the reference
```

## Data storage

Scores live in SQLite (`server/data/mexican-train.db`) with three
tables: `matches`, `players`, `scores`. Photos are stored as files
under `server/data/photos`; the database stores only the photo key.
Storage uses Node's built-in `node:sqlite` module (Node 20+), so there
is no native build step and no separate database server. The data
directory is gitignored and never committed.

## Internationalization

User-facing strings live in plain JSON files under
`client/src/locales/`, one file per language, all sharing the key
structure of the English reference (`en.json`). Code, identifiers,
routes, and docs stay in English; only UI strings are translated.

The dictionary type is derived from `en.json`, and every other locale
is typed against it in `locales/index.ts`, so a missing key fails the
TypeScript build. At runtime a missing key falls back to English.
Dates and numbers use `Intl` formatters with the active locale. The
choice persists in `localStorage` and defaults to Brazilian
Portuguese.

### Adding a new language

Three steps, nothing else:

1. Scaffold the files:
   ```sh
   npm run i18n:add -- de "Deutsch"
   ```
   This copies the English reference to `client/src/locales/de.json`
   and adds the one registry line in `client/src/locales/index.ts`.
2. Translate the values in the new JSON file. Do not rename keys:
   keys are stable and semantic, and every locale file must keep the
   same key structure. If a key must be renamed, rename it in all
   locale files at once.
3. Check completeness:
   ```sh
   npm run i18n:check
   ```
   The check reports missing and extra keys per language, verifies the
   registry matches the locale files, and exits non-zero on mismatch.
   It also runs as part of `npm run build`.

To add the matching vision prompt, add the prompt text in
`server/src/prompts.ts` under the same locale code; the server falls
back to English for codes without a prompt.
