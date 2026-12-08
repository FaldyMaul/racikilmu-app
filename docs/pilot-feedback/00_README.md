# Pilot feedback → RacikIlmu Studio refinements

Review and QA of the student pilot (21–22 November 2026, Modules 7–11), mapped onto what RacikIlmu Studio
(`racikilmu-app`) does today. Written 5 December 2026 to be run by subagents, **one brief file per subagent**.

## Files

| File | Feature | Clusters | Priority | Kind of work |
|---|---|---|---|---|
| `01_LANGUAGE_AND_STYLE.md` | Writing style for every student text | K01 (+A4 in text) | P1 | prompts, term list, checks |
| `02_READING_AND_VISUALS.md` | Reading material, visuals, formulas | K02, K08 | P1 | prompts, renderer, checks |
| `03_VIDEO.md` | Videos: English narration with excellent Indonesian subtitles, own job, better Prof. Arman presenter | K03 (+B3) | P1 | prompts, TTS, subtitles, presenter render, checks |
| `04_WEEKLY_QUIZ.md` | Weekly quizzes | K06 (quiz part) | P1 | key shuffle, feedback, checks |
| `05_FINAL_ASSESSMENT.md` | Week 8 final assessment | K06 (final), K05 | P1 | grading spec, brief shape, defaults |
| `06_ACTIVITIES_POLL_FORUM.md` | Guided activity, poll, forum, app guide | K05, K07 | P2 | formats, structured output |
| `07_WEEK_STRUCTURE_AND_LOAD.md` | Week shape, load, glossary, overviews | K04 (+K11) | P1 | outline planner, new items |
| `08_QC_AND_PACKAGING.md` | Pre-publish checks and LMS-ready export | K10 | P1 | export, QC gate |
| `09_PLATFORM_AND_EIL_HANDOFF.md` | What the e-Journey platform owns (EIL apps are fixed inputs: no requests) | K07, K11, platform | — | hand-off note only, no code |
| `10_QA_TEST_PLAN.md` | How to verify all of the above | all | — | test matrix for the QA agent |
| `11_AGENT_SKILLS.md` | Claude Code skills for the agents (humanizer and others), what is ported into the app, what was rejected | — | Step 0 | install list, no app code |
| `09_NOTE_FOR_PLATFORM_TEAM.md` | Forwardable note for the e-Journey platform team: faults, feature needs, what RacikIlmu delivers, item_ids only | 09 | — | note, no code |
| `QA_REPORT_2026-12-07.md` | Brief 10 QA report: before/after numbers, the follow-up that closed briefs 01 and 06, 16 planted defects, packages, fixed constraints, costs, failures to fix | all | — | report; state TECHNICALLY_TESTED / HUMAN_REVIEW_PENDING |
| `FINAL_REPORT_2026-12-08.html` | 25-slide plain-language final report for the director (16:9, opens offline in any browser; arrow keys to move). It replaces the 20-slide draft of 7 December (`DIRECTOR_REPORT_2026-12-07.html`, in Git history) and adds where cases come from (files, ticked web pages, else an everyday story) with made-up examples fixed while a module is written, the video builder as set by watching samples (two slides: what students hear and read, and what they see: voice, narration, subtitles, presenter, moving lips, slide look, worked-example scenes, cost), a two-slide recap of every refined part (the mistake before and what happens now), the one paid sample slide, and the status on 8 December (saved on GitHub, not online). It also covers how Modules 6, 9, 7, 8, 10 and 11 each improved, what the 136 students said module by module, which problems each module drew most, the complaint-to-change map, a problem-by-problem scorecard with the same count for Modules 6, 9, 7, 8, 10 and 11 as shipped and the new system (better / kept / same / not yet), week load, page length, leftovers, quiz hints, the last check, what is not proven yet, decisions and the road to Module 12. No technical terms | all | — | report; numbers measured read-only from the shipped modules, the test courses and the feedback file |
| `MODULE_COMPARISON_2026-12-07.md` | Numbers and counting rule behind the deck's module-by-module slides: share of each module's comments per problem (K01–K11), lowest score per part, and every problem measured the same way across Modules 6, 9, 7, 8, 10 and 11 as shipped (Module 6 from projects/module-06-startup-finance-intelligence) and the new system, with what is weaker (repeated text), the Module 6 habits that slipped later, and what cannot be counted from the files | all | — | report; read-only measurement, not a human review |
| `QA_REPORT_INTERIM_2026-12-06.md` | Interim QA report: Step 0 and brief 01 against this plan, the guide rules, planted defects | 01 | — | report, no code |
| `REPORT_07_WEEK_STRUCTURE_2026-12-06.md` | Brief 07 report: role map of the 7 weeks, words per week, acceptance criteria, shared test course `929d2553c4` | 07 | — | report, no code |
| `tools/content_metrics.mjs` | Read-only metrics of a course (before/after numbers for every brief) | — | — | `node docs/pilot-feedback/tools/content_metrics.mjs server-data/courses/<id>/course.json` |

## Sources read (all local)

- `../../../feedback/brief_modul12_masukan_pilot_test.md`: the coded brief (11 clusters K01–K11, 39 issue codes, acceptance criteria).
- `../../../feedback/pilot_umpan_balik_kurikulum.xlsx`, sheet **Data**: 1,031 open answers (903 actionable, 113 praise). The CSV named in the brief is not in the folder; the XLSX has the same rows. Filter with `klaster`, `kode_isu`, `fitur`, `modul`, `nada`.
- `../../../feedback/Analisis Sentimen dan Kualitatif Pengguna Pilot Test Schoolpreneur.pdf`: scores per feature and module, sentiment, priorities.
- `../../../feedback/Schoolpreneur_Hasil_Grand_User_Testing.pdf`: pre-test, paired before/after, favourite features, quotes. **It contains student names: never copy names into code, prompts, docs or commits. Cite `item_id` (PT-xxxx) only.**
- Shipped courseware: `../../../projects/module-07` … `module-11` (script pipeline), the inputs in `main-project/02 - Kurikulum 2026 (Modul 6-12)/`, and the app's own Module 6 run (`server-data/courses/4c1cde5967`).

## What Modules 6–11 are

| Module | Title | How it was built | In the pilot | Final part tested |
|---|---|---|---|---|
| 6 | Startup Finance Intelligence | August script candidates (`projects/module-06-…`) and the app's local run (course `4c1cde5967`, 28–29 Nov) | no | — |
| 7 | Legal & Regulatory Foundation in Digital Business | Python build scripts, `projects/module-07/2026-10-12_v1_course_design` | Day 1 | Enrichment (AI-graded essays) |
| 8 | Digital Product Development & Innovation | scripts, `module-08/2026-10-30_v1_course_design` | Day 1 and 2 | Capstone (Word file + Canvas form) |
| 9 | Entrepreneurial Marketing & Market-Driven Growth | scripts, `module-09/2026-09-20_v1_course_design` | Day 1 | Case study (Word) |
| 10 | Operation and Service Design for Digital Business | scripts, `module-10/2026-11-16_v1_course_design` | Day 2 | Case study |
| 11 | Data Analytics for Entrepreneurial Decision Making | scripts, `module-11/2026-11-19_v1_course_design` | Day 2 | Enrichment (on the web) |

All share one shape: weeks 1–7 with reading (glossary added from Day 2), two videos (A concept, B case),
quiz, guided activity/assignment, interactive app (EIL), poll and forum; week 8 is the final assessment only.
The app reproduces this shape (`server/pipeline.ts` ITEM_ORDER, FINAL_DEFAULTS).

What the shipped Module 11 week 4 looked like (`projects/module-11/…/weeks/week_04`), as one concrete sample:
- reading 1,969 words; the seven text items of the week 7,636 words;
- every number wrapped in backticks (LMS shows these as red monospace "code": PT-0727, PT-0805), raw LaTeX `$$…$$` blocks (PT-0549, PT-0578, PT-0734, PT-0742), emoji in headings, inline citations with page numbers in running text, the label "(*kasus pembelajaran fiktif*)";
- video storyboards: English narration, 14 shots planned at a fixed 20 s each before any voice existed, Indonesian subtitles translated line by line, presenter in a corner on most shots;
- poll: a 458-word question page plus a 1,009-word answer page; guided activity 1,575 words;
- enrichment answer keys stored as one "Answer Model" text per question (`enrichment_data_m11_*.py`).

Scores (1–5) per feature: EIL 4.44, Quiz 4.36, Polling 4.33, Forum 4.26, Guided Activity 4.07, Final 4.07,
Reading 3.83, Video 3.70. Relevance 8.44/10, understanding 7.25/10: students find the content relevant, but only
about half feel they understood it. Modules 7 and 11 lag most (understanding 6.17 and 6.47).

## Review verdict: does the app still have each problem?

Measured on the app's Module 6 course (made with the 28 Nov prompts; prompts have changed since, so every brief
re-tests on a fresh course) and read from the current code on `main` (`52b300e`).

| Cluster | Students | App today | Brief |
|---|---|---|---|
| K01 language hard, "feels AI" | 100 (73.5%) | **Repeats.** The prompt asks for "formal" Indonesian and English terms in italics: one italic English term every ~30 words in forums and glossaries, every ~50 in guided activities, every ~90 in readings; 7–12% of forum, activity and app-guide sentences are over 30 words; no readability check; subtitles keep English words ("ketika cash diterima"). Stock "AI phrases" are rare (4 in 37 items); the "AI feel" is register, terms and sentence shape: per 1,000 reading words, 1.8 "bukan X, melainkan Y" contrasts, 4.9 long dashes, 3.7 lists of three (brief 01 §3.5). | 01 |
| K02 text walls, few visuals | 95 (69.9%) | **Repeats.** 0 images in all 37 written items; reading ≈ 1,100 words with 8 headings; 3,100–3,700 student words per week (3,600–4,100 with lecturer notes). | 02, 07 |
| K04 load, flow, repetition | 86 (63.2%) | **Partly.** Video storyboard is fed the reading as its source (repetition is built in); no core concepts per week; glossary limited to half the weeks. | 07, 03 |
| K03 AI presenter video | 77 (56.6%) | **Repeats.** English narration stays (user decision D1), so the Indonesian subtitles carry the meaning for most students, yet they are translated after the voice and timed by character share (drift), sit at the frame's bottom edge, size medium. The Prof. Arman presenter stays (D2), but today it is a looping green-screen clip with **lip-sync and upscaling switched off** (`docs/VIDEO_STUDIO.md` §4), exactly the "mouth does not match the voice" complaint (PT-0026). | 03 |
| K06 assessment and feedback | 68 (50.0%) | **Partly.** Quiz writing rules and the independent check are strong. But one fixed answer-letter pattern is used for every quiz; in Module 6 the right answer is the longest option in 62% of one-answer questions (chance would be 25%); explanations are not in the student export; final keys have one model answer, no synonyms; all four final parts selected by default. | 04, 05 |
| K05 instructions and scaffolds | 56 (41.2%) | **Partly.** Steps exist; no example output, no answer slots, no template. | 06, 05 |
| K11 engagement aids | 49 (36.0%) | Mostly platform; the app can write the glossary so it works as flashcards. | 07, 09 |
| K07 poll and forum | 40 (29.4%) | **Partly.** Poll per-option discussion is lecturer-only; the click UI is platform work. Poll, forum and guided activity are re-checked for need in brief 07 §1.2 (D8). | 06, 07, 09 |
| K08 formulas and code | 34 (25.0%) | **Partly.** No rule for explaining formulas; no formula rendering. | 02 |
| K09 EIL app design | 27 (19.9%) | **Not changeable.** EIL apps are fixed admitted inputs (user rule). The app only writes the guide around each app, describing what the app really does. | 06 |
| K10 content QC | 21 (15.4%) | **Partly.** Internal-code check exists; student package is Markdown; no checks for raw LaTeX, broken images, other-module content, outdated regulations. The prompt has forbidden the "fiktif" label since 30 Nov (`437f0d3`), but no check enforces it (Module 6, written 28 Nov, uses it 25 times in 7 readings). | 08 |

What already works and must be kept: real cases from the references with their source, the worked-example
"Living 3D scene" videos, the quiz quality rules and independent re-solve, student/lecturer separation with the
leak check, short slides (≤ 3 bullets), lecturer approval at every step. Students praised storytelling,
analogies, glossary, real cases in polls, quiz explanations right after submitting, and the final assessment
done on the web (`nada = pujian` rows; brief §6).

## Order to run the briefs

Several briefs edit the same files (`server/pipeline.ts`, `server/video.ts`, `shared/course.ts`). Run them
**one after another on one branch**, in this order:

0. Step 0 (**done 5 December 2026**): branch `pilot-feedback` created, these briefs committed, the skills in `11_AGENT_SKILLS.md` installed in `.claude/skills/`
1. `01` (shared style layer: every later brief uses it)
2. `07` (outline fields: core concepts, item jobs, glossary rule)
3. `02` (reading, uses 01 and 07)
4. `06` (activities, uses 01 and 07)
5. `03` (video, uses 01 and 07)
6. `04`, then `05` (assessment)
7. `08` (QC gate and export: checks everything above)
8. `10` (QA agent: runs the whole test plan)

`09` is a hand-off note for the e-Journey platform team; it needs no code. `11` lists the agent skills (installed in Step 0).

**Later, after this round:** the user plans to set these skills up inside RacikIlmu Studio itself, so the app's own
writing steps use them. Briefs 01 §3.5 and 03 §3.1 already port their rules into `shared/style.ts` and the checks;
build those so the rules sit in one place that a later in-app setup can reuse.

## Fixed constraints (user decisions of 5 December 2026: do not reopen them)

1. **EIL apps are fixed inputs.** Never edit, re-style, wrap or rebuild an interactive app or any file under an admitted app folder. Only the guide item around an app is written by RacikIlmu Studio, and it may describe only what the admitted app really does.
2. **Video narration stays in English** (D1), in **easy English for an IELTS 6–7 listener** (D9): everyday words, but every real term from the references kept exactly. Indonesian subtitles are the main help for students and must be excellent.
3. **The Prof. Arman presenter stays on** (D2), with better visual and sound quality.
4. **No LMS import formats** (D4 skipped). Structured data stays in the course document; the lecturer package gets readable copies for whoever enters content into the LMS.
5. **Students are addressed as "Anda"** everywhere (D7); no per-course setting.
6. **Modules 6–11 are training material** (user decision of 6 December 2026). Never refine, fix, rewrite or re-approve an existing module or its course. What is refined is the design (prompts, planner, checks, screens, defaults) that builds the next module, Module 12. Test courses and scratch runs from Module 6 inputs are training runs: a flag they show is a design gap to close in the system, not a fix for the lecturer in a module.

## How to launch a brief

Open a **new interactive Claude Code session** in `racikilmu-app` for each brief (not a background subagent: the
agent must be able to ask you before paid renders and wait for your OK on its plan). Paste this, filling the two
`<…>` parts:

```
You are a software engineer improving RacikIlmu Studio (this repo, racikilmu-app: a React + Node app that drafts
university courses with AI). You change the app's code; you are not writing a course module.

Task: implement docs/pilot-feedback/<NN_FILE>.md, refinements from the November 2026 student pilot.

First get the context, reading each file completely, in this order:
1. docs/pilot-feedback/00_README.md (shared rules, run order, fixed constraints, the user's decisions)
2. docs/pilot-feedback/<NN_FILE>.md (your brief)
3. README.md, docs/02_DATA_MODEL.md, docs/03_PROMPT_GUIDE_MAP.md (and docs/VIDEO_STUDIO.md for brief 03)
   and docs/pilot-feedback/11_AGENT_SKILLS.md (which skills to use for your brief; they are in .claude/skills/)
4. shared/course.ts, then every file and line your brief cites; check each cited line still says what the brief
   claims (earlier briefs may have moved code) and tell me if not
From ../AGENTS.md follow the product rules and the prohibited actions. Its course-production prompt chain
(BASE_PROMPT, 10_ to 19_, role prompts) is for building course modules, not app code; you do not need it.

The "Fixed constraints" and "Decisions" in the README are settled: do not reopen them. EIL apps are fixed inputs:
never change them.

Then stop and give me a short plan: files you will change, new fields, new checks, how you will test, and any paid
call. Wait for my OK before editing.

Rules: branch pilot-feedback. No push, deploy or pull request. Never touch the hosted app, its bucket (no
RACIKILMU_S3_* in .env) or any existing course. Test course: <course id, or "create it as in 10_QA_TEST_PLAN.md §2">.
Ask me before any voice, image or video render, and before any download (word lists, models, packages), with the
count. Every new check gets unit tests (README rule 13). Before saying a criterion is met, show the evidence
(verification-before-completion). When done: npm run typecheck and npm test pass, run
node docs/pilot-feedback/tools/content_metrics.mjs on the test course, and give me the report from README rule 10.
Do not commit until I say so.
```

For `10_QA_TEST_PLAN.md` use the same prompt with: "You are the QA agent. Follow docs/pilot-feedback/10_QA_TEST_PLAN.md.
Do not change any code or course; measure, plant defects only in a copy of the test course, and report."

`09_PLATFORM_AND_EIL_HANDOFF.md` needs no agent: forward it to the e-Journey platform team.

## Rules for every subagent

1. Read, in order: this README, your brief, `../../README.md`, `../02_DATA_MODEL.md`, `../../shared/course.ts`, and the parts of `../../server/*.ts` your brief names. Also respect `../../../AGENTS.md` (lecturer approval, no fabricated facts, no web retrieval).
2. Work in `racikilmu-app` on the branch `pilot-feedback` (create it from `main` if it does not exist). Never push, deploy or open a pull request unless the user asks.
3. **Never touch the hosted copy, its storage bucket, or a live course.** Do not add `RACIKILMU_S3_*` to `.env`. Test only on a new local test course (see `10_QA_TEST_PLAN.md`).
4. AI calls: text calls through fal are cheap and allowed on the local test course. **Voice, image or video renders cost money: ask the user first** and say how many clips or pictures.
5. Keep the lecturer in charge: new rules are prompts and checks; checks are `check` (yellow) unless the brief says `fix` (blocks approval). Nothing changes approved work silently.
6. UI copy follows `../01_PRODUCT_UX_BLUEPRINT.md` §8 (plain words, no machine codes, no exclamation marks).
7. Student-facing text rules live in one place (brief 01). Do not copy style rules into each prompt by hand.
8. After changes: `npm run typecheck` must pass; start the app (`npm run dev`) and click through the step you changed.
9. Do not copy student names from the PDFs. Quote feedback only with its `item_id`.
10. End with a report: what changed (files), the checks added, a before/after sample from the test course, acceptance criteria met or not (with numbers), costs spent, open questions.
11. When you change what an AI step is asked to do, update its one-line summary in `../../src/domain/prompts.ts` (`asks`, `inputs`, `outputs`; shown in the app's Prompt library) and the matching section of `../03_PROMPT_GUIDE_MAP.md`, so the lecturer sees the real behaviour.
12. One local test course is shared by all briefs: the first agent creates it (`10_QA_TEST_PLAN.md` §2) and reports its id; later prompts pass that id.
13. Every new deterministic check has unit tests: at least one text that passes and one that fails, in a `*.test.ts` file next to the code, run by `npm test` (`node --test`; add the script in brief 01 if it does not exist). No new test dependency.
14. Ported skill content keeps its licence: a source comment in the file and an entry in `docs/THIRD_PARTY_NOTICES.md` (humanizer, naskah-id, tutur: MIT; NGSL/NAWL: CC BY-SA 4.0).

## Decisions (made by the user on 5 December 2026, re-checked against the data)

| # | Decision | Result | What the re-check found | Brief |
|---|---|---|---|---|
| D1 | Video narration language | **English stays** | Subtitles become the main channel: they must be written with the narration, sentence-timed from the real audio, larger and higher on screen. The reading and glossary pre-teach the English terms students will hear. | 03, 02, 07 |
| D2 | Presenter | **Prof. Arman stays, better quality** | Lip-sync and upscaling are off today; voice artifacts and stiff loops were named by students; research says presenters help motivation, not test scores, and only when natural. | 03 |
| D3 | Glossary every teaching week | **Yes (checked)** | Praised on Day 2 (PT-1305, PT-1360, PT-1377); 32 students said terms were not explained; with English videos it carries the Indonesian–English term pairs. Kept short (6–10 terms), as its own item (PT-1337), placed after the reading and before the video. | 07 |
| D4 | LMS import formats | **Skipped** | Structured data stays in the course document; readable copies go to the lecturer package. | 04, 05, 06, 08 |
| D5 | Final parts pre-selected | **None (checked)** | Modules 7–11 each used one week-8 part worth all 30 points (Module 9 used two); the app switches on all four (15/5/5/5). | 05 |
| D6 | Reading | **A bridge to the video, not a repeat (researched)** | Pre-training principle: knowing the key concepts and terms before a multimedia lesson improves transfer; pre-questions before short videos help attention. The reading ends with "Sebelum menonton video". | 02 |
| D7 | Address form | **"Anda"**, one general rule | No per-course setting. | 01 |
| D8 | Poll, guided activity, forum: needed? | **Poll yes, forum in some weeks, guided activity only for methods (checked)** | Poll: 4.33/5, 4% content problems, 10–20 minutes. Forum: 4.26/5 but passive and 30–90 minutes. Guided activity: lowest of the three (4.07/5, 44% negative comments) but needed to practise a method, unless the week's EIL app already practises it. | 07, 06 |
| D9 | English level of narration and slides | **Easy English, IELTS 6–7 (≈ CEFR B2); real terms kept** | ielts.org maps IELTS 5.5–6.5 to B2 and 7–8 to C1, so writing at B2 lets an IELTS 6 student follow. Terms from the references and the term list are said exactly and explained plainly at first use; a vocabulary check counts other words outside open common-word lists (NGSL/NAWL). | 03, 01 |
| D10 | Where a case comes from (7 December) | **Your files, then web pages you tick, then an everyday story** | The user did not like made-up cases. The app now searches the web (Tavily by default: free for 1,000 searches a month; Exa, Perplexity and SearXNG can be switched in) and lists the pages. Only the pages the lecturer ticks become references, and they get the same word-for-word check as files. A practice situation is told as a plain everyday story: no "Bayangkan …" opener, no "fiktif" label, no real company names. It is marked as a practice situation in the lecturer notes only. See `docs/03_PROMPT_GUIDE_MAP.md`. | 03, 08 |
