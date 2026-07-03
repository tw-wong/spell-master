# Spelling & Dictation Data — JSON Schema Design

**Date:** 2026-07-04
**Owner:** TW
**Branch:** `feature/spelling-data-json`
**Source:** photographed "YEAR 2 SPELLING & DICTATION LIST" (Weeks 1–37), transcribed.

---

## 1. Goal

Define a JSON format that carries the whole school-year spelling/dictation
curriculum, that the app can fetch as its weekly data, and that is **rich enough
to drive the WeekPicker chips** (pencil = spelling, ear = dictation, star =
current week). Deliverables: this design, a formal JSON Schema, and the converted
37-week data file.

## 2. Decisions (agreed)

- **Two optional arrays per week** — `words[]` and `dictation[]`, either or both.
- **Optional `title`** — the picker falls back to `"Week {week}"` when absent (the
  source sheet has no theme names).
- **Current week derived from a top-level `startDate`** — auto-advances weekly.
- Spelling item field is **`text`** (not `word`) because many items are phrases
  ("eat ice cream", "watch television").

## 3. Format

### 3.1 Top-level object (the fetched file)
```json
{
  "version": 1,
  "year": 2,
  "startDate": "2026-01-05",
  "weeks": [ /* Week[] */ ]
}
```
- `version` (int, required): schema version, starts at 1.
- `year` (int, optional): school year (2 here).
- `startDate` (string, optional): ISO date (`YYYY-MM-DD`) of the **Monday of Week 1**.
  Drives the current-week star. **Placeholder in the data file — must be set to the
  real Week-1 Monday.** When absent, the app has no derivable current week (no star,
  or an app-side fallback).
- `weeks` (array, required): 1+ Week objects.

### 3.2 Week object
```json
{
  "week": 1,
  "title": "Days of the week",
  "words": [ { "text": "Thursday" } ],
  "dictation": [ { "text": "On Tuesday, I go swimming." } ]
}
```
- `week` (int, required, ≥1, unique across the file): the week number.
- `title` (string, optional): card title; picker uses `title ?? "Week " + week`.
- `words` (array, optional): spelling items (Word[]).
- `dictation` (array, optional): dictation items (Dictation[]).
- **Constraint:** at least one of `words`/`dictation` must be present and non-empty.

### 3.3 Word item
```json
{ "text": "eat ice cream", "sentence": "We eat ice cream.", "difficulty": "easy" }
```
- `text` (string, required, non-empty): the word **or phrase** to spell.
- `sentence` (string, optional): example sentence read aloud in Practice. The source
  has none → omitted.
- `difficulty` (string, optional): `"easy" | "medium" | "hard"`. Source has none → omitted.

### 3.4 Dictation item
```json
{ "text": "On Tuesday, I go swimming.", "focus": "Day names start with a capital." }
```
- `text` (string, required, non-empty): the sentence to dictate. Capitalisation and
  punctuation are part of the answer.
- `focus` (string, optional): a teaching hint. Source has none → omitted.

## 4. How the WeekPicker consumes it (the key requirement)

Per week card:
- **pencil** chip — rendered iff `week.words?.length > 0`; label `words.length`.
- **ear** chip — rendered iff `week.dictation?.length > 0`; label `dictation.length`.
- **star** chip — rendered iff `week.week === currentWeek`, where
  `currentWeek = clamp(floor((today − startDate) / 7 days) + 1, minWeek, maxWeek)`.
- **title** — `week.title ?? "Week " + week.week`.

This is sufficient to show all three icons. (App-side follow-up, out of this task:
the current picker shows the pencil chip unconditionally — wiring to this data makes
it conditional on `words.length > 0` so dictation-only weeks don't render "pencil 0".)

## 5. Deliverables & locations

- `data/spelling-data.schema.json` — formal JSON Schema (draft 2020-12) validating the
  format above.
- `data/spelling-data.json` — the full 37-week curriculum in this format, validated
  against the schema.
- Files live under `data/`; the app can bundle or fetch them later (existing PRD note:
  data access goes through helpers so the source can swap array → fetched JSON).

## 6. Transcription (verify against the source sheet)

OCR from the photos; **user-verified** the two ambiguous cells (Week 6 → "perfect",
"do sport"; Week 12 → jellyfish/tiger/camel/animal/whale). "jellyfish" is used (the
source note read "jellyfist" — corrected because this is a spelling list).

**Spelling weeks (`words`):** 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
17, 19, 21, 23, 25, 27.
**Dictation weeks (`dictation`):** 18, 20, 22, 24, 26, 28, 29, 30, 31, 32, 33, 34, 35,
36, 37. (Weeks 29 and 31 have two sentences; the rest one.)

Full content is authored verbatim in `data/spelling-data.json`. The teacher should do a
final read-through of that file against the sheet before it ships — handwriting OCR is
not authoritative, and correct spelling is essential for a spelling app.

## 7. Out of scope

- Wiring the app to fetch/consume this JSON (adapter `text`→existing `word`, conditional
  pencil chip, date-derived current week). Separate task.
- `title`, `sentence`, `difficulty`, `focus` enrichment — all optional, addable later
  without a schema change.
- Choosing the real `startDate` value — the teacher sets it.
