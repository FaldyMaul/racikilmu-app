---
name: case-sim
description: Build, refine or QA a RacikIlmu worked example (case simulation) in the "Living 3D scene" look ("Claude motion" isometric worlds). Use when asked to make worked examples richer, add props or motions to the scene kit, find real cases in the lecturer's references, fix how a case looks, or preview case beats without AI calls.
---

# Worked examples: real cases, living scenes ("Claude motion")

A worked example is 4-6 full-screen beats inside a lecture video, without the presenter. The benchmark is the Module 10/11
case simulations (`../projects/module-10|11/*/weeks/week_*/video_assets_*/case_sim/`, QA stills in `out/`). Those show
**a real cited case first**, then **a small isometric world where things happen**, the mistake, a ledger of numbers with
pages, and a "your turn" sheet. They are never "just numbers and chat".

## Rules (never break)

1. **A real case first.** Look for a named organisation, person or event in the lecturer's *admitted* references
   (`server/cases.ts`: passages scored without AI, then one AI call; every quote is checked word for word against the file;
   every number of a fact must be in its quote). Show the source and page on screen (`caseSource`).
2. **Never say "fictional".** No "fictional teaching case", "contoh fiktif", "hypothetical company" on screen or in the
   narration. When the files hold no real case, the example is a practice situation that starts with
   "Imagine…" / "Bayangkan…", and the plan check says which published case to add (`v.cases.suggestions`, names only).
3. **No web retrieval** unless the user authorises it for this task (AGENTS.md). Cases come from admitted files only.
   Suggestions from the AI's memory are names and where they are published, never numbers.
4. **Every number** on a label, chip, ledger row, tile or formula comes from the case's checked facts or the week's
   sources. The plan check ("Numbers come from your files") flags the rest; do not hide it.
5. **No real-person likeness** is generated. People in scenes are simple figures (`person`, `crowd`).
6. **The lecturer approves.** A worked example is part of the video plan the lecturer checks; never approve it.
7. **Plain words** for lecturers ("Living 3D scene", "Numbers and sources", "Your turn"); no codes in student text.

## Where things are

| What | File |
|---|---|
| Catalogue (props, motions, scene format, `cleanScene`, `kitGuide` for the prompt) | `shared/casekit.ts` |
| Browser runtime (three.js r128; pure function of time) | `server/vendor/casekit.js` (copied next to the pages by `ensureVendor`) |
| Beat pages: evidence, scene, trap, ledger, formula, table | `server/case_scene.ts` (`scenePage`) |
| Real-case finder | `server/cases.ts` (`casePassages`, `findRealCases`) |
| The AI director (prompt, beat clean-up, `unlabel`) | `server/video.ts` (`makeCaseSim`, `SCENE_GUIDE`, `chooseCase`) |
| Routes | `POST /api/courses/:id/videos/:vid/find-cases`, `…/casesim {after, focus, look, caseId}`, `…/start {caseId}` |
| Lecturer screens | `src/pages/course/video/CasePicker.tsx`, `Start.tsx`, `Design.tsx` (`CaseSimModal`), `Review.tsx`, `Inspector.tsx` |
| Preview without AI | `node scripts/casekit-preview.ts [fixture.json] [out-dir] [--at=0.3,0.6,0.97]` → stills + `sheet.jpg` |
| Sample fixture (practice situation, every motion) | `scripts/fixtures/casekit-sample.json` |

## The story arc (layouts)

1. `evidence`: hero card (source line, headline, 2-4 counting numbers, one line). If the beat has a `scene`, the card
   moves aside at 45% and the world builds on the right (motion guide rule 8: evidence zoom-in first, then simulation).
2. `scene`: the mechanism as a living world: people, money, goods or data moving; queues; tanks draining; alerts.
3. `trap`: the tempting idea (struck through) vs. what the case shows, with the mistake happening in the world
   (`alert`, then `shatter` or `stamp` x).
4. `ledger`: one number per line with its page; the key row's note starts with "key:"; the lesson in `bullets[0]`.
5. `formula` (optional): the calculation; the app recomputes the result.
6. `table`: "your turn": check / what the case did / blanks for the student's own business.

## Writing a scene that looks good

- **4-9 props**, listed **left to right in story order**. The kit lays them in one sequence across the screen (no prop
  hides another) and fits the camera to them. `row`: `back` for buildings/systems, `front` for people, `mid` otherwise.
  `near: "<id>"` puts a small prop beside another (a person at a counter).
- **Motions follow the narration**: `at` is the share of the beat spoken (0.4 = 40%). Something should move in every
  third of the beat. Use `flow` for anything that travels (money, goods, customers, data); `fill` for balances;
  `queue` for waiting; `alert`/`ok` for problem/fixed; `focus` to move in on the key prop; `label` (max 4 words,
  optional counting `value`) to name things when they are mentioned.
- Max 3 `chips` along the bottom (max 6 words each). Keep labels short; long text belongs in the narration.
- Pick props by meaning (`shared/casekit.ts` `PROPS[].use`): an AI model = `server`, a WhatsApp/QRIS app = `phone`,
  stock = `boxes`, a reserve = `tank`, a decision = `gate`, an audit = `magnifier`.

## Workflow for an agent

1. Read this file, `shared/casekit.ts`, and one benchmark folder's QA stills (look at them).
2. Draft or change beats as a fixture JSON (same shape as `scripts/fixtures/casekit-sample.json`; real cases need
   `caseSource: {kind: "real", source, where}`).
3. Preview: `node scripts/casekit-preview.ts <fixture> <out>`; open `<out>/sheet.jpg` and a few full stills. Check:
   nothing cut at the frame edge, labels readable and not overlapping, motion visible in the mid still, numbers right.
   Scrub interactively: open `<out>/html/slide_NN.html?t=7.5` in Chrome/Edge.
4. To add a **prop**: add it to `PropKind`/`PROPS` in `shared/casekit.ts` **and** a builder in `BUILD` in
   `server/vendor/casekit.js` (flat boxes/cylinders, palette colours, `return { w, d, h, light?, fill?, tick? }`),
   then preview a fixture that uses it. To add a **motion**: `ACTIONS` + `cleanScene` + `stateAt`/`render` in the runtime.
5. Run `npx tsc -p tsconfig.server.json --noEmit` and `npx tsc -p tsconfig.json --noEmit`.
6. Live AI test (costs a little): only with the user's go-ahead. Use a course whose references contain real cases.

## Lessons from the live QA (docs/QA_REPORT_7_WORKED_EXAMPLES.md)

- A guideline, standard or law is not a case; a named organisation applying it, with a result, is.
- Topic words fail across languages (Indonesian title, English report): keep slots for the most case-like passages.
- The AI fills charts with 1s for categories and invents small counts for ledgers: only numbers in checked quotes
  survive (number words count; thousands/millions/billions count).
- A camera move-in needs an end; more than two per scene makes the camera bounce.
- Six or more props read better in two staggered lines than in one long thin line.

## Traps

- The runtime must stay a pure function of `t`: no timers, no `Math.random` (use `rng(seed)`), no network.
- A CSS rule for a label `span` also hits the counting number `span` inside `b`: use child selectors (`>`).
- Long Bash heredocs mangle backslashes and quotes: write patch scripts with the Write tool, then run them with node.
- The vendored three.js is r128: no newer APIs.
- Captions burned in at the bottom: the frame ends above `subs.y - 64`; keep content inside it.
