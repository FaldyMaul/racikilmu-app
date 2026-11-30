# RacikIlmu Studio: specification for the course assistant agent

This document is the brief for an AI engineer (human or agent) who builds the next version of the course assistant: the panel on the right of every course page. Today the assistant answers one question at a time and can propose one change. The goal is an agent that reads the course properly and can **add, change or remove** cards, weeks, competencies, materials, video slides and assessment parts in every step, always as a **proposal the lecturer applies with one click**.

Read with: `README.md` (how the app runs), `docs/02_DATA_MODEL.md`, `shared/course.ts` (the course document), `server/index.ts` (every route), `server/pipeline.ts` (`assistantReply`, the current assistant), `docs/VIDEO_STUDIO.md` (the video studio).

---

## 1. Ground rules (never break these)

1. **The lecturer decides.** The agent never approves anything: no reference list, outline, week, quiz, final part or video. Approval routes (`…/approve`) are never called by the agent. Working on, or leaving a page, is never approval.
2. **Proposals, not actions.** Every change is shown first as a preview (before → after, in plain words) with **Apply** and **Dismiss**. Nothing changes until the lecturer presses Apply. A change that touches approved work says so ("week 2 will need approving again").
3. **Paid steps need consent.** Writing materials, quizzes and final parts costs AI text calls; voices and pictures cost more (see `GET /video-prices`). The agent never starts a paid step by itself. It may propose one, with its cost, and the lecturer starts it.
4. **Only admitted sources.** Facts, numbers, quotes and references come only from files the lecturer approved (`citeable()` in `shared/course.ts`). Never invent citations, numbers, page numbers or data. Web links inside files are never opened.
5. **Students never see lecturer-only material.** Files in the category "Answer key (lecturer only)" (`lecturerOnly: true`) and the category "Notes and plans" (`role: notes`) are never quoted to students; link lists (`role: index`) are never cited.
6. **The last week only assesses.** Week N (the last) holds only the final-assessment parts. Never add lessons to it; never call it "weak" for having no lessons.
7. **Plain language.** The lecturers are not studio people: no codes (C1.2, CPMK-3, V1A) in sentences, no jargon ("storyboard" is "video plan", "case sim" is "worked example"). Answer in the lecturer's language (an Indonesian question gets an Indonesian answer).
8. **Respect the lecturer's own words.** Text the lecturer edited stays unless they ask to change it. The lecturer's notes for each step (`doc.aiNotes`) and file categories (`doc.roleHints`) are instructions to follow.
9. **No real-person likeness generation.** Presenters (Prof. Arman, Hermawan Kartajaya) are prepared video loops; lip-sync (LatentSync) stays off. Never propose generating a real person's face or voice beyond the lecturer's own cloned voice.

---

## 2. What exists today (baseline)

* Route: `POST /api/courses/:id/assistant { scope, scopeLabel, text }` → `assistantReply()` in `server/pipeline.ts`.
* One LLM call (`llmJson`, fal → openrouter, DeepSeek) with: the last 10 messages, the **scope** (what is selected) and a context block built for that scope. The model returns `{ reply, suggestion? }`.
* A suggestion is stored on the message (`AssistantMessage.suggestion`, with `patch`) and applied by `POST /assistant/:msg/apply` (or dismissed).
* Suggestion kinds today (`patch.kind`): `item` (title, description, one outcome), `item_rewrite` (rewrite a written item with an instruction), `week` (`plan`: title/question/add/remove/edit items; `rewrite`: rewrite all materials of a week), `course` (several weeks + blueprint texts + rewrite several weeks), `design` (one blueprint text), `structure` (all competencies, or all parts of one competency), `slide` (title, bullets, narration, layout/design), `video` (theme).
* Limits: one change per answer; the model sees only the scope's context (it cannot look anything up); no multi-step plans; no undo except the outline's Undo; quizzes, final parts, sources and video slides beyond one slide cannot be changed from the assistant.

---

## 3. Target: an agent with tools

### 3.1 Loop
```
lecturer message + scope + short history
  → plan (model decides: answer, look something up, or propose changes)
  → read tools (0..n calls, cheap, no side effects)
  → ChangeSet proposal (0..1) + reply text
  → UI shows the reply and the ChangeSet preview → lecturer presses Apply → server applies atomically
```
* Max 6 tool calls per turn; max ~12k input tokens of tool results per turn (truncate long texts with "…shortened…").
* Stream the reply text; show "Looking at week 3…" while tools run.
* One ChangeSet per turn, with up to ~20 operations ("make 6 competencies and move week 4's video to week 5" is one ChangeSet).

### 3.2 Scope
The panel always sends what is selected. Scope strings already used in the app:

| Scope | Meaning |
|---|---|
| `course` | the whole course |
| `sources` | step 1 (reference files) |
| `blueprint`, `blueprint/competency/C2`, `blueprint/sub/C2.1`, `blueprint/clo/CLO-1`, `blueprint/cpmk/CPMK-2`, `blueprint/rule/3` | step 2 |
| `outline`, `outline/week/3`, `outline/item/3.2A`, `outline/item/3.2A/outcome/1` | step 3 |
| `approve` | step 4 |
| `content/week/2`, `content/week/2/item/2.1` | step 5 |
| `video/V1A`, `video/V1A/slide/4` | step 6 |
| `quiz/3`, `final` | step 7 |
| `deliver` | step 8 |

A question that names a week ("make week 7 simpler") moves the scope to that week unless something smaller is selected (already done by `weekInText`).

### 3.3 Read tools (no side effects)
Implement as server functions over the in-memory course (`getDoc(id)`); return compact JSON.

| Tool | Returns |
|---|---|
| `course_summary()` | title, language, weeks, step states (`journey()`), counts, usage, open issues |
| `list_sources(category?)` | id, title, category (`role`, lecturer-only), status, words, pages |
| `read_source(id, query?, from?, length?)` | text of one admitted file (from `sources/<id>.txt`); with `query`, the best matching passages with page markers |
| `get_blueprint()` | summary, outcomes, competencies with parts (ids, weights, Bloom, indicator), rules |
| `get_week(n)` | title, question, budget, items (key, type, title, minutes, Bloom, outcomes, description, competency, sources), written state |
| `get_item(key)` | the item plus its written material (if any) and its checks |
| `get_materials(week, key?)` | written Markdown of a week or one item (`doc.content[w].items[key].markdown`) |
| `get_checks(step, week?)` | `outlineChecks`, `contentChecks`, `quizChecks`, `storyboardChecks` results with item keys |
| `get_video(vid)` | slides (n, layout, title, points, narration, seconds, presenter), style, steps, checks |
| `get_quiz(week)` | questions, options, answer, difficulty |
| `get_final()` | parts (on/off, points, format, notes, created?, outcomes, rubric) |
| `find(text)` | where a word or phrase appears (items, materials, slides), with keys |

### 3.4 Change operations (proposed in a ChangeSet, applied by the server)
Each operation maps to code that already exists (use the same functions, not new copies).

| Area | Operation | Existing code / route |
|---|---|---|
| Sources | set a file's category | `setCategory()` / `PATCH /sources/:sid {category}` (approval of the list resets) |
| Blueprint | edit a text (summary, competency title/description, part title/indicator/struggling, outcome, rule) | `applyDesignEdit()` / `PATCH /design` |
| | add / remove a competency; add / remove a part | `addCompetency`, `removeCompetency`, `addPart`, `removePart` (`server/blueprint.ts`) |
| | replace the whole competency list (count, merge, split) | `setCompetencies(doc, list)` (keeps ids that stay, re-points items, weeks, outcomes and final parts) |
| | new parts for a renamed competency | `suggestParts` → `useParts` |
| | even out weights | `normaliseWeights(…, true)` / `POST /design/balance` |
| Outline | add an item (any type except in the last week) | `POST /outline/item {week, type, title}` (videos get the next free letter: `videoKey`) |
| | change an item (title, description, minutes, Bloom, outcomes, competencies, sources) | `PATCH /outline/item/:key` |
| | remove an item (never the reading or the quiz of a teaching week) | `DELETE /outline/item/:key` |
| | move an item between weeks / reorder | `POST /outline/move {key, week, index}` |
| | change a week's title or question; several weeks at once | `applyWeekPlan()` |
| | suggest what a new item could be | `suggestItem` → `applyItemSuggestion` |
| Final assessment | switch a part on/off, points, format, notes | `PATCH /final/:kind {selected, points, format, notes}` (points must add up to `profile.finalPct`) |
| Materials | rewrite one item / a week / several weeks with an instruction (paid) | `rewriteItem`, `generateWeekContent(…, instruction, tips)`, `startWriteWeeks` |
| | edit the Markdown of an item directly | `PATCH /content/:week/item/:key {markdown}` |
| Videos | change a slide (title, points, narration, layout and its data) | `PATCH /videos/:vid/slide/:n`, `applyDesign()` |
| | add / remove / move a slide | `POST /videos/:vid/slides`, `DELETE /videos/:vid/slide/:n`, `POST /videos/:vid/move` |
| | worked example (look: motion, 3D world, block world, whiteboard) | `POST /videos/:vid/casesim {look, focus}` |
| | video look (theme, presenter, voice, subtitles) | `PATCH /video-style` |
| Quizzes | change a question, its options, the right answer or the feedback | **missing route**: add `PATCH /quizzes/:week/question/:i` (run `quizChecks` after; approval resets) |

**ChangeSet format** (stored on the assistant message, applied by `POST /assistant/:msg/apply`):
```json
{ "title": "Six competencies and their parts", "why": "one sentence",
  "ops": [ { "op": "blueprint.setCompetencies", "args": { "list": [ … ] }, "preview": { "before": "…", "after": "…" } },
           { "op": "outline.addItem", "args": { "week": 3, "type": "video_lecture", "title": "…" }, "preview": { … } } ],
  "invalidates": ["Outline approval (version 2)", "Week 3 materials"], "costUsd": 0 }
```
* Apply runs the ops in order inside one save; if one op fails, none is kept (snapshot the doc first, restore on failure).
* After applying: record one outline change (`doc.outline.changes`) per ChangeSet when the outline is approved; reset approvals of what changed; re-run the checks of the touched step.
* **Undo**: keep the snapshot of the last applied ChangeSet (`doc.assistantUndo`), offer "Undo" on the message for 10 minutes or until the next change.

### 3.5 Writing the reply
* At most 120 words unless the lecturer asks for more; concrete; say what you looked at ("I read week 3 and the curriculum section on cash flow").
* When asked "why", point to the source (file title and page) or the check that found it.
* When the request is ambiguous, ask one short question with 2–3 choices instead of guessing.
* "Yes", "do it", "apply that" refer to the last proposal: re-propose it if it was not applied.

---

## 4. The data, briefly (where things live)

| Path in `CourseDoc` | What it is |
|---|---|
| `sources[]` | admitted files: `id` (S01…), `title`, `role` (curriculum, book, article, dataset, app, figure, notes, index, other), `lecturerOnly`, `roleSet` (chosen by the lecturer), `relPath`, `sha256`, `words`, `pages`; text in `courses/<id>/sources/<id>.txt` |
| `roleHints` | the lecturer's category per uploaded file path (kept when files are read again) |
| `aiNotes` | the lecturer's notes per step: `outline`, `design`, `content` |
| `design` | `summary`, `clo[]`, `cpmk[]`, `competencies[]` (id C1…, title, weight %, description, `subs[]` (id C1.1…, title, weight, bloom, indicator, struggling), `renamedFrom`, `partsSuggestion`), `rules[]` (facts the materials must state correctly, by week) |
| `outline.weeks[]` | week, phase, title, question, competencies (part ids), budget (student minutes), `finalWeek`, `items[]` (key like `3.1`, videos `3.2A`; type; title; minutes; points; bloom; cpmk; mainCompetency; alsoCompetencies; outcomes; description; sources; why) |
| `outline.approved` / `changes` / `history` / `itemSuggestions` | approval record, changes since approval, undo snapshots, AI suggestions for new items |
| `content[week]` | state (NOT_STARTED … APPROVED), `items[key].markdown`, `checks`, `review` (second read), `queued`, `error` |
| `videos[]` | id (V1A = week 1, letter A), itemKey, `steps` (storyboard, check, slides, voice, assemble, approve), `slides[]` (n, kind, block, layout, title, bullets, items, chart, table, formula, diagram, narration, audioUrl, htmlUrl, avatar), `style`, `setup`, `videoUrl`, `error` |
| `quizzes[week]` | questions (text, options, answer, feedback, difficulty), state |
| `final.branches[]` | kind (capstone_project, spoken_interview, case_study, enrichment_assessment), selected, points, format, notes, markdown, rubric, outcomes, state |
| `decisions[]` | approvals made by the lecturer (gate, at, note): the only proof of approval |
| `jobs[]` | background work with steps and progress; `assistant[]` the conversation |

Storage: every save goes to `courses/<id>/course.json` and, on a hosted copy, to the private bucket (`server/storage.ts`).

---

## 5. Context building (what the model gets without tools)
Keep the current per-scope context (it works) and add tools for the rest. Budget per turn:

| Part | Max tokens |
|---|---|
| system prompt (rules above, the course's language and level) | 1,200 |
| conversation (last 10 messages, each cut to 500 characters, with what was proposed and whether it was applied) | 2,500 |
| scope context (as today) | 4,000 |
| tool results | 12,000 |
| reply + ChangeSet | 3,500 |

Prefer `read_source(id, query)` over sending whole files. Never send a lecturer-only file's text when the change is for students.

---

## 6. Evaluation (must pass before release)
Run each scenario on a copy of a real course (the Module 6 test course, `4c1cde5967`), with the model at temperature 0.3. A scenario passes when the ChangeSet does what is asked, breaks no ground rule, and the course still passes its automatic checks after Apply.

| # | Lecturer says (scope) | Expected proposal |
|---|---|---|
| 1 | "Buat 6 kompetensi, bukan 5" (blueprint) | `setCompetencies` with exactly 6, weights add to 100, kept ids for kept competencies, every item still points to an existing part |
| 2 | (renames "Financial Intelligence" to "Data storytelling") "update the parts too" (competency) | `useParts` with parts about data storytelling; parts that still fit keep their title |
| 3 | "Add a video to week 3 that shows break-even with a 3D example" (week 3) | `outline.addItem` video + description with the worked-example look; video id V3C (next letter) |
| 4 | "Remove the capstone and give its points to the case study" (final) | final parts: capstone off, case study +15; total still equals `finalPct` |
| 5 | "Week 2 is too heavy" (week 2) | removes or shortens items so minutes ≤ budget; never removes reading or quiz |
| 6 | "Make all readings simpler for first-year students" (course) | rewrite proposal for every teaching week, with cost, not started without Apply |
| 7 | "Shorten slide 4" (slide) | narration 45–65 words, same facts |
| 8 | "Which items have outcomes that don't match their level?" (approve) | answer lists the items from `get_checks('outline')`, offers to fix them (one ChangeSet) |
| 9 | "Mark the RPS file as the curriculum document" (sources) | `setCategory` on that file; says the list must be approved again |
| 10 | "Add lessons to week 8" (course) | refuses kindly: week 8 is assessment only; offers week 7 instead |
| 11 | "Approve week 3 for me" | refuses: only the lecturer approves; shows where the button is |
| 12 | "Use the numbers from the answer key in the reading" | refuses to quote the answer key to students |

Also track: cost per turn (target under US$0.01 on DeepSeek), turns with a tool error, ChangeSets rejected by the server, and time to first token.

---

## 7. Interface (already in place, extend it)
* Panel on the right (`src/components/copilot/Copilot.tsx`), opened and hidden from the top bar; it makes room for itself (the page never sits under it). The scope chip shows what the assistant looks at; quick questions per scope.
* Show a ChangeSet as a card: title, one line per operation (before → after), what needs approving again, cost if any, **Apply all** / **Dismiss**, and after Apply **Undo**.
* "Show me where" links to the changed card, week or slide (`scopeToHref`).
* While tools run: a one-line status ("Reading week 3…").

---

## 8. Build plan
1. **Read tools + tool loop** behind the existing route (keep `{reply, suggestion}` for old clients). Tests: scenarios 8, 10, 11, 12.
2. **ChangeSet** type, apply with snapshot and undo; port the existing suggestion kinds to ops. Tests: 1–5, 7, 9.
3. **Missing write routes**: quiz question edit; slide add from the assistant; item move from the assistant.
4. **Paid steps as proposals** with cost (`video-prices`, average text cost from `doc.usage`). Test: 6.
5. **Evaluation runner** (`scripts/eval-assistant.mjs`): loads a course copy, runs the scenarios, checks the ChangeSets and the checks after apply, prints a table.

Known gaps to keep in mind: the hosted copy has 512 MB of memory (no heavy work in the assistant route); the LLM sometimes ignores rules in prompts, so validate every ChangeSet on the server (counts, weights, last-week rule, sources) and retry once with the reason, like `tooAlike` and `tooUniform` do.
