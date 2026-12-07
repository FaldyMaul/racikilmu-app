# Brief 07 report: one job per item, fixed week order, glossary from the reading

Date: 6 December 2026. Branch `pilot-feedback`, not committed.
State: TECHNICALLY_TESTED / HUMAN_REVIEW_PENDING. Technical checks are not academic or release approval; no gate was approved.

Modules 6–11 are training material (README fixed constraint 6): this work refines the design that builds Module 12. No existing module was changed. The runs below are training runs on copies; what they show is a design gap or a design result, never a fix to make in a module.

## 1. What changed

| Part | Files |
|---|---|
| Data: core concepts, prerequisites, item job and concepts, poll position, forum follows poll, `week_overview` item, course start page, words limit | `shared/course.ts` |
| Jobs per kind, fixed order, checks `roles`, `forum_weeks`, `order`, glossary checks, words per week, week overview and start page builders, bold limit, glossary trim and 10-entry cap, moving an unpractised concept to "Pendalaman" | `shared/outline.ts` (new), `shared/outline.test.ts` (new) |
| Glossary is the one place a list item starts with a bold term; entries written without bold are still read | `shared/style.ts`, `shared/style.test.ts` |
| Planner: concepts and jobs per week, app resolved to its source id, forums kept to the course plan, guided activity keeps only concepts the app does not practise, one targeted retry, then an unpractised concept leaves the core; writer: overview without AI, reading first, glossary from the reading and written once more when it misses a bold term, each writer told its job; new content checks; start page writer | `server/pipeline.ts` |
| Routes: week concepts, item job and concepts, items added in their place, start page (write, edit, approve), words limit | `server/index.ts`, `server/store.ts`, `server/export.ts` (`00-mulai-di-sini.md` in the student and lecturer packages) |
| Screens: week window with the role map and concept editing, flags for roles, order and forums, item panel job and concepts, start page card on step 5, reading load on the new course form | `src/pages/course/Outline.tsx`, `ItemEditor.tsx`, `Content.tsx`, `CourseStart.tsx` (new), `src/pages/NewCourse.tsx`, `src/domain/pipeline.ts` |
| Docs (README rule 11) | `src/domain/prompts.ts` (P2, P4), `docs/03_PROMPT_GUIDE_MAP.md` §2, §3, §3.2, `docs/02_DATA_MODEL.md` |

## 2. Checks and rules added

| Check or rule | Level | Where |
|---|---|---|
| `roles`: no two items share a job on one concept; every concept has the reading and a practice item; no guided activity on the app's concept; poll and forum on one concept only when the forum follows the poll | fix (check for outlines planned before brief 07) | outline |
| `forum_weeks`: forums in 2 to 3 of 7 teaching weeks | check | outline |
| `order`: overview, warm-up poll, reading, glossary, videos, app, activity, forum, poll after, quiz | check | outline |
| A concept still unpractised after the retry leaves the core and goes to the reading's "Pendalaman" (brief 07: "Anything else becomes 'Pendalaman' in the reading"); at least 2 core concepts stay | rule, no AI | planner |
| `glossary_sync`: glossary terms are in the reading; bold terms of the reading are in a glossary. A glossary that misses one is written once more (2 text calls, only when needed) | fix (check for old outlines) | content |
| `glossary_short`: 6 to 10 terms, at most 300 words. Over 10, the last entries the reading does not write in bold are left out | check; trim without AI | content |
| `week_words`: student words of the week, without "Pendalaman", at most `maxWeekWords` (2,800) | check | content |
| Week overview at most 200 words: over that, it drops the concepts' one-line meanings, then the third point of "what to know first", then the job sentence of each activity, then the second point | rule, no AI | content |

## 3. Training runs

All runs plan a new outline, write weeks 1 and 2 and the start page with the app's own code, on an in-memory copy of test course `dd94823435`. Nothing was saved into `server-data`. The start page code reads an approved outline, so the copy carries a marker `scratch-test-not-an-approval`; it is not a lecturer approval and never left the scratch folder.

| Run | What it showed | Text calls | Cost (USD) |
|---|---|---|---|
| 1 | glossary terms written without bold were not read (0 terms); the plan lost its apps; forums in 4 weeks; `roles` fix in week 7 | 33 | 0.0600 |
| 2 | apps back (P&L week 2, NPV-IRR week 7); forums in 3 weeks; the reading bolded 19 terms; the app rule removed a whole guided activity | 29 | 0.0439 |
| 3 | both glossaries pass; keeping weeks to the course plan's kinds left some weeks with one practice item, `roles` failed in 4 weeks | 28 | 0.0477 |
| 4 | `roles` failed in week 7 only; week 2 glossary missed one bold term; overviews up to 224 words on replay | 32 | 0.0547 |
| 5 (final) | see §4 | 34 | 0.0510 |
| Total | | 156 | 0.2573 |

Output: `D:\temp\claude\s\506765321489\scratchpad\qa\run07e\course.json` (final), measures in `analyze07e.txt` in the same folder.

## 4. Role map of the final run (7 teaching weeks)

| Week | Core concepts | Practice items | Videos | Minutes |
|---|---|---|---|---|
| 1 Dari laba ke kas | laba akrual vs kas, arus kas tiga aktivitas, integritas pelaporan | forum on the ethics of profit estimates (K3); poll after the video, "profit or cash?" (K1 K2) | 1 | 355 |
| 2 Laba rugi dan neraca | struktur laba rugi, neraca berimbang, margin dan titik impas | app Build Your Own P&L (K1 K3); guided activity, a balanced balance sheet from transactions (K2 only, what the app does not practise) | 2 | 540 |
| 3 Arus kas, burn rate, runway | arus kas, burn rate dan runway, siklus modal kerja | guided activity 13-week cash tracker (K1–K3); poll on which cost to cut at 3 months of runway (K2) | 1 | 460 |
| 4 Unit economics | margin kontribusi dan titik impas, CAC dan LTV, kelayakan unit | forum on when spending on customers still pays (K1–K3) | 2 | 375 |
| 5 Pemodelan berbasis driver | pemodelan driver, analisis skenario, proyeksi pro-forma | guided activity 12-month projection (K1–K3); poll on which scenario matters (K2) | 1 | 460 |
| 6 Diagnostik kesehatan keuangan | likuiditas dan solvabilitas, profitabilitas dan efisiensi, sinyal peringatan dini | guided activity ratio report (K1–K3); forum on doubling the marketing budget (K1–K3) | 1 | 520 |
| 7 Keputusan pendanaan | sumber modal, matematika pendanaan, dilusi | app NPV-IRR (K2); poll "debt or equity, who keeps control?" (K1 K3) | 1 | 400 |

Per kind across the 7 weeks: overview 7, reading 7, glossary 7, quiz 7, video 9, guided activity 4, poll 4, forum 3, app 2. Module 6 had 14 videos and forums in 6 weeks. No week needed the "Pendalaman" move in this run (the retry was enough); replayed on the run 4 plan, the move turns week 7's `roles` fix into ok.

## 5. Before and after, weeks 1 and 2

| Measure | Module 6 (4c1cde5967) | Final run |
|---|---|---|
| Student words, week 1 / week 2 | 3,393 / 3,706 (brief, `content_metrics.mjs`); 2,910 / 3,706 by the new `week_words` check | 1,561 / 1,951 |
| Glossary, week 1 / week 2 | 21 terms, 977 words / 21 terms, 650 words | 10 terms, 274 words / 11 terms, 250 words in the run; 10 terms when the new cap is replayed on it |
| Glossary agrees with the reading | no (terms the reading never uses, bold terms not in the glossary) | yes in both weeks (week 2 after its one rewrite) |
| Week overview | none | built from the outline; 168 to 195 words for all 7 weeks; every overview of all 5 runs (35) at most 200 on replay |
| Course start page | none | 417 words, 1 text call, all 8 weeks, no language flag |

## 6. Acceptance criteria (brief 07 §5)

| # | Criterion | Result |
|---|---|---|
| 1 | 2-3 core concepts with English terms, prerequisites, a `week_overview` item | met: 7 of 7 weeks |
| 2 | every item has a job; `roles` passes; no video summary job; no guided activity repeats the app; forums in 2-3 weeks | met: `roles` ok in 7 of 7 weeks, no summary job, no repeat of the app, forums in 3 weeks |
| 3 | fixed order in every week | met: `order` ok in 7 of 7 weeks |
| 4 | 6-10 glossary terms; `glossary_sync` and `glossary_short` pass | met with the cap: `glossary_sync` ok in both weeks; week 2 had 11 terms in the run (yellow), 10 with the cap that was added after it |
| 5 | `week_words` at most 2,800 in weeks 1-2 | met: 1,561 and 1,951 |
| 6 | a course start page listing all seven weeks | met |
| 7 | old courses open; missing jobs get the kind's default; approved outlines unchanged | met: the default is read at run time and never stored; Module 6 outline hash `8e70dc33ee04` before and after; 0 new blocking flags on Module 6 |
| 8 | `npm run typecheck` passes | met for brief 07's files (see §8, open 3); brief 07 tests pass |

## 7. Safety

- EIL app files: 12 of 12 unchanged (SHA-256 against the admitted hashes, courses `4c1cde5967`, `dd94823435`, `929d2553c4`).
- No hosted app, bucket or live course touched; no paid render; no download; no web retrieval.
- New shared training course (README rule 12): **`929d2553c4` "QA pilot feedback"**, from the Module 6 folder, 25 files scanned with 0 AI calls, reading load 2,800 stored. It is a training run of the design, not Module 6 work; it stops at the sources step.

## 8. Design gaps for Module 12 and open items

Design gaps the training runs found, and what the design does now:

- **D1, closed.** A core concept without a practice item: the planner retries once, then moves the concept to the reading's "Pendalaman". Run 5: `roles` ok in 7 weeks.
- **D2, closed.** A glossary that misses a bold term of the reading is written once more (week 2 of run 5: 2 more text calls; both weeks agree).
- **D3, closed.** A week overview over 200 words is shortened without AI (§2).
- **D4, open design choice.** Run 4 had one video in every week; run 5 has 9 (two weeks with two). Module 6 had 14. The planner picks a second video only for a week with two hard new ideas; whether Module 12 wants more is a choice for the planner rules.
- **D5, for brief 08.** In the Module 6 inputs, the P&L "Kunci" (answer key) and "Latihan" (practice) files are identical. The design lesson: admission should flag an answer-key file equal to its practice file, and the student package must never take a file marked as an answer key. Module 6 itself is not changed.
- **Seen, brief 01 rule.** Week 2's reading used "revenue" where the course's term is "pendapatan" (`terms_consistent`, yellow).

Open:

1. Browser click-through (README rule 8): the Chrome extension was not connected, and the local API was stopped by Claude Code because the computer ran low on memory. The new routes were tested through the API; the screens are only typechecked.
2. English-language course not run.
3. Another session is changing `shared/quiz.ts` (brief 04) at the same time in this working copy. While it works, `npm run typecheck` shows its errors (`balanceKeys` and `materialRefs` in `shared/quiz.ts`, `shared/quiz.test.ts`, and the two callers in `server/pipeline.ts` and `server/final.ts`) and 3 quiz tests fail. Brief 07's own tests (outline, style, video, server: 49) pass, and no brief 07 file has a type error.
4. Nothing committed since Step 0.
