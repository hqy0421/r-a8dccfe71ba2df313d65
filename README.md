# TileLingo

TileLingo is a local translation workbench for Lightbox, a synthetic photo-selection app. It supports French and Arabic and compares a draft with the English source in a working product preview. The local suggestion provider uses translation memory with context-specific alternatives. It can be replaced through `createWorkbench({ adapter })`; no model service, account or network request is needed for the built-in provider.

## Run

Use Node.js 22 or later with full ICU data. There are no application packages to install.

```sh
npm start
npm test
```

Open http://127.0.0.1:4400. The local, single-process server writes to `var/workspace.json` on the first save. Set `TILELINGO_STATE` to use a different workspace. Set `PORT` if 4400 is in use.

## Review a catalog

1. Select Arabic and `selection.ready`. Request suggestions and copy one into the editor. Compare the six plural forms. Try counts 0, 2, 3, 11 and 100 in the selection tray.
2. Remove `{album}` from one form. The workbench identifies the branch with the missing placeholder and excludes the invalid draft from proof. Save Draft stores work in progress. Approve requires all locale forms and preserves a distinct approved snapshot.
3. Restore the form and try the compact card with long or mixed-script arguments. The proof table compares the real browser scroll width to the box width per visible slot. Open Album and Keep Selection exercise the product controls.
4. Approve every key in a language and export the catalog. Open the downloaded JSON using the file input to render it independently of the workspace's drafts. Export uses the last approved text even if a later draft exists.

## Two Open buttons

`collection.open` and `share.open` share the English source word "Open". Each offline
candidate states the action it performs and the slot it occupies: "Collection ·
open album (button) — Opens the Selection tray" versus "Share card · open preview
(button) — Opens the Collection". When a translator is editing one of them, the
suggestion list also shows the *other* action as a reference card, including the wording
already saved for it (approved or draft), so the two can be compared. That reference is
read-only: its wording is never offered as a candidate and is never copied into the current
draft. Previewing a candidate renders it in the matching proof card without changing the
editor text; the sibling card can be previewed the same way to try its destination.

## Message contract

The review tools above the editor use the same Lightbox messages and runtime. The message inventory separates current drafts from approved export, and the release review collects missing approvals without changing any messages. The suggestion lab can compare the same message under the installed provider's product and compact wording briefs. The layout matrix measures rendered panels with the browser's loaded fonts.

The catalog comparison opens two exported files and shows the resulting app side by side. Review briefs and screen review passes live in this browser. Findings and notes can be exported separately from translations. The string inspector shows the current editor text, expected placeholders and examples that exercise the locale's branches.

### Runtime entry

Catalogs use `tilelingo.messages.v1`. Each message has locale-specific branch strings. Non-plural messages use `text`. A contract declares required `{name}` placeholders, admits non-negative safe integers for counts and uses `Intl.PluralRules` to select a form. The runtime formats count values with the message language and passes text to the DOM as text. Arabic explicitly uses Arabic-Indic digits so the proof and a deployed catalog agree across ICU versions. Missing approved messages use English in draft proof. A released catalog must cover all keys.

`src/runtime/messages.mjs` exports `loadCatalog(document)` and `resolveMessage(catalog, key, args)`. `src/runtime/screen.mjs` is the DOM consumer. The suggestion adapter exposes an `id` and a synchronous or asynchronous `propose(request)` returning candidate IDs, notes and branch maps. The workbench checks each returned map before offering it for use.

`npm run test:browser` runs the browser journey with separately installed Playwright and Chromium. Set `TILELINGO_PLAYWRIGHT` to an absolute Playwright package path if it is installed outside this repo. An optional `TILELINGO_SCREENSHOT` path saves the final proof. Browser geometry reflects the installed fonts and browser engine. The sample assets are synthetic labels, IDs and CSS color swatches.
