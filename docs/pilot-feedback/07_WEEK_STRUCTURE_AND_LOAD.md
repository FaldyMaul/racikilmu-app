# 07 Week structure, load, glossary, and which practice items a week needs

Brief for one subagent. Read `00_README.md` first (fixed constraints, decisions D3 and D8). This brief changes the
**outline** (Arsitek), so briefs 02, 03, 05 and 06 build on its fields.

**Clusters:** K04 (B1, B3, B4, B5), the content part of K07 and K11 · **Priority:** P1 · **Runs after:** 01

## 1. Evidence

### 1.1 Load, flow and repetition (K04: 86 students, 63.2%)
B1 too much for the time 52 students, B3 repetition across features 30, B4 order jumps 29, B5 hard for beginners 17.
(The compressed pilot, eight weeks in one session, made B1 worse; B3 and B4 are design problems.)
- "Konten terlalu padat untuk satu minggu." (PT-0153, M8)
- "materi nya memang lengkap namun … akan kurang efisien dan efektif jika semua konten dimasukkan" (PT-0738, M11)
- "harapannya step by step setiap week nya itu tertata gitu ga loncat2" (PT-1126, M8)
- "di bagian week 8 itu terlalu banyak fitur numpuk jadi bingung ini step nya ngerjain yg mana dulu" (PT-0133, M8)
- "masih membingungkan kenapa harus banyak sekali bagian (reading, glosarium, dll)" (PT-0123, M8)
- "konten terkesan lompat2 tanpa memberi pembelajaran dasar terlebih dahulu" (PT-0724, M11); "seharusnya sebelum materi week 4 lebih dijelaskan" (PT-0723, M11)
- Understanding by module (grand test report, of 10): M7 6.17, M8 8.08, M9 7.98, M10 7.16, M11 6.47, while fit with needs stayed 7.81–8.77. The densest modules were understood least.

### 1.2 Re-check D8: are poll, guided activity and forum needed?
Feature scores from all 255 respondents (sentiment report), plus the open comments:

| Item | Satisfaction (of 5) | Content problems | Positive scores | Comments | Student time (app range) |
|---|---|---|---|---|---|
| EIL app (fixed input) | 4.44 | 5% | 86% | 39% positive; favourite of 124 of 255 | 30–120 min |
| Quiz | 4.36 | 8% | 86% | 40% negative (language, guessable) | 15–40 min |
| **Poll** | **4.33** | **4%** | 86% | 44% are suggestions, mostly "let us click" (platform) | **10–20 min** |
| **Forum** | **4.26** | 8% | 82% | 41% negative: hard case language, unclear task, nobody replies | **30–90 min** |
| **Guided activity** | **4.07** | **14%** | 75% | 44% negative: wordy, dense, unclear output; 13% say it helps understanding | **60–240 min** |
| Reading / Video | 3.83 / 3.70 | 26% / 30% | 70% / 59% | | |

"Features that ask students to do something (EIL, Quiz, Poll) were rated highest" (sentiment report). Overlap was
named twice: "ada section discussion itu mirip sama section polling" (PT-0093, M7); "sama kayak polling" (PT-0301, M8).
A practice step after the theory was praised: "habis materi ada tutorial atau cara pengaplikasiannya jadi kita bisa
langsung praktekin" (PT-1327, M11).

**Verdict:**
- **Poll: keep, as the default light practice item.** Best value per minute, fewest content problems; its complaints are about the platform's typing format. Use it in any week with a real decision or a common misconception (D8), short.
- **Forum: keep, but only in 2–3 weeks** where students must argue a trade-off or apply the idea to their own business. It costs 30–90 minutes and was passive; every forum needs a required reply (brief 06). Never a poll and a forum on the same case in the same week; if both appear, the poll's decision feeds the forum ("you chose A in the poll; defend it").
- **Guided activity: only in method weeks** (a calculation, a model, a template to fill) and **never when the week's EIL app already practises the same skill**. It scored lowest of the three and costs the most time; its value is step-by-step application.
- Every teaching week still has at least one practice item: the EIL app, a guided activity, a poll or a forum.

### 1.3 Re-check D3: a glossary every week?
- For: praised as the Day 2 improvement: "mulai ada ringkasan istilah dalam modul sehingga dapat direview ulang" (PT-1305, M8); "glossary sudah lebih singkat dan rapi" (PT-1360, M11); "glossary memudahkan memahami materi pembelajaran dalam waktu cepat" (PT-1377, M8); asked for: "daftar istilah" (PT-0388, M9). Terms not explained (A2) came from 32 students, 28 items in Reading.
- New reason from D1: videos stay in English, so students need the Indonesian–English pairs of the week's terms before they watch.
- Against: "kenapa harus banyak sekali bagian (reading, glosarium, dll)" (PT-0123, M8); one student wanted it after all the material (PT-1377); one wanted it separate (PT-1337).
- **Verdict: yes, every teaching week, but short (6–10 terms, ≤ 300 words), its own item (PT-1337), placed after the reading and before the video.** It repeats only the reading's definitions (no new content), so it adds little load.

## 2. What the app does today

- `ITEM_ORDER` (`server/pipeline.ts:163`): reading, glossary, video, quiz, guided activity, poll, forum, app. The graded quiz comes **before** the practice items.
- `tooUniform` (`:193`) rejects a plan with a glossary or a poll in more than half the weeks; the prompt says "polls only in 2-4 weeks" (`:230`).
- `ITEM_JOBS` (`:168`) is good guidance, but nothing checks that two items in a week do not do the same job, and the "at least one of guided_activity, discussion_forum, interactive_poll" rule does not count the EIL app as practice.
- `weekBudget` (`:184`): 1,020 minutes × sks/3 per week (a 16-week load packed into 8 weeks). `MINUTES` (`:362`) clamps each item; `fitBudget` fills the budget with item minutes. **No limit on student words per week.** Module 6 weeks: 3,100–3,700 student words (3,600–4,100 with lecturer notes).
- Weeks have a `question` and `competencies` but **no core concepts**, no role map, no week overview for students, no course start page.

## 3. Changes to make

### 3.1 Core concepts and a role map in the outline
- `Week` gets `coreConcepts: { id: string; name: string; en?: string; oneLine: string }[]` (2–3; `en` = the English term the video will use) and `prerequisites: string[]` (0–3 things a beginner must know first).
- `Item` gets `job` from a fixed list per type and `concepts: string[]` (the core concept ids it serves):

| Item | Allowed jobs |
|---|---|
| reading_material | `prepare` (always): introduce the concepts and terms, lead into the video |
| glossary | `term_pairs` (always): the week's terms, Indonesian with the English term used in the video |
| video_lecture | `demonstration`, `worked_case`, `decision_walkthrough`, `visual_explainer` (never a summary of the reading) |
| embedded_interactive_app | `practice` (fixed input; only the app named for the week) |
| guided_activity | `apply_method` (only in method weeks, not when the EIL practises the same skill) |
| interactive_poll | `decide` or `misconception_check`; `position: before | after` |
| discussion_forum | `argue` or `apply_to_own_business` (2–3 weeks per course) |
| interactive_quiz | `check` |

- Outline check `roles` (fix): no two items in a week share a job on the same concept; every core concept is served by the reading and at least one practice item (EIL app, guided activity, poll or forum); no guided activity in a week whose EIL app has the same concept; no poll and forum on the same case unless the forum is marked as following the poll.
- Outline prompt: "Pick 2–3 core concepts per week. Anything else becomes 'Pendalaman' in the reading, never a new item." Replace the "polls only in 2-4 weeks" sentence and the poll and glossary limits in `tooUniform` with the verdicts in §1.2 and §1.3. Keep the rule that weeks differ (`distinct`).
- The Outline page shows the role map as a small table per week (plain words, `../01_PRODUCT_UX_BLUEPRINT.md` §8).

### 3.2 One fixed order in every week
1. **Pengantar minggu** (new item `week_overview`, always, ≤ 200 words): the week's question, the 2–3 core concepts, "Yang perlu Anda tahu sebelumnya" (prerequisites in 1–2 sentences each), the list of this week's items with their job in one line and minutes, the total time.
2. Poll with `position: before` (warm-up), if any
3. Reading (prepares and leads into the video, brief 02)
4. Glossary (term pairs, short)
5. Video A, Video B (English, with Indonesian subtitles)
6. EIL app, if the week has one
7. Guided activity, if any
8. Forum, if any
9. Poll with `position: after`, if any
10. Weekly quiz (last: the check)

### 3.3 Glossary every teaching week (D3)
- Make the glossary "always" like the reading; remove its cap from `tooUniform` and the prompt.
- Write it **after** the reading, from the reading: 6–10 terms, ≤ 300 words; each entry: **Indonesian term** (*English term as said in the video*): a one-sentence meaning identical to the reading's first-use definition; one short example. Plain list, no table.
- Checks: `glossary_sync` (fix): every glossary term appears in the week's reading, and every term the reading defines in bold is in this or an earlier week's glossary; `glossary_short` (check): 6–10 terms, ≤ 300 words.
- The glossary feeds the course term list (brief 01) and the subtitle translator (brief 03).
- The same entries can serve as flashcards if the platform offers them (brief 09); no export format is built (D4).

### 3.4 Load limits
- New course setting `maxWeekWords` (default 2,800 student words across all text items, excluding "Pendalaman" and lecturer notes). Shares: overview ≤ 200, reading core 700–1,000, glossary ≤ 300, guided activity ≤ 450, forum ≤ 300, poll ≤ 200, app guide ≤ 300.
- Check `week_words` (check) on the Content step.
- The minute budget stays as an upper bound of the official load; `fitBudget` must not grow text to fill it.

### 3.5 Course start page
New course-level item `course_overview` ("Mulai di sini", written after outline approval): what the module is for, a
one-line map of the seven weeks (title and core concepts), how each kind of item works (what to do with a poll, a
forum, an app; what is graded), that videos are in English with Indonesian subtitles and the glossary gives the
English terms, the final assessment in two sentences, the expected time per week.

## 4. Keep

Weeks that differ by what each topic needs (`mixWhy`), competencies that return in later weeks, the app only in the
week it practises, lecturer approval of the outline (hash and version), the final week without new lessons.

## 5. Acceptance criteria

On a fresh outline and weeks 1–2 of the local test course:
1. Every teaching week has 2–3 core concepts (with English terms), prerequisites (may be empty) and a `week_overview` item.
2. Every item has a `job`; `roles` passes; no video has a summary job; no guided activity duplicates the week's EIL app; forums appear in 2–3 weeks.
3. Items appear in the fixed order in every week.
4. Every teaching week has a glossary of 6–10 terms; `glossary_sync` and `glossary_short` pass.
5. `week_words` ≤ 2,800 for weeks 1–2 (Module 6 baseline 3,393 and 3,706 student words, `tools/content_metrics.mjs`).
6. A `course_overview` exists and lists all seven weeks.
7. Old courses still open; a migration fills missing `job` with the type's default and leaves approved outlines unchanged (no silent re-approval).
8. `npm run typecheck` passes.

## 6. How to verify

Text calls only. Generate a new outline and weeks 1–2; paste the role map of all seven weeks (which weeks got a poll, a
forum, a guided activity, and why) and the `week_words` numbers into the report. Open a copy of the Module 6 course
and confirm nothing approved changed.

## 7. Out of scope

Progress bar, deadlines, points, flashcard UI, AI mentor chat (platform: brief 09). Item writing details: briefs 02,
03, 06. EIL apps themselves (fixed inputs).
