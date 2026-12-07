# QA report: pilot feedback changes (6 December 2026, branch pilot-feedback @ 0f32c12 + uncommitted work)

**Interim report.** It covers what is built so far: Step 0 (presenter and lip-sync switched on, never run) and brief 01
(language and style). Briefs 07, 02, 06, 03, 04, 05 and 08 are not built yet; their rows say *not built*. The full report
(`10_QA_TEST_PLAN.md`) runs after brief 08, on the shared test course, with the dev server and a click-through.

Test course: `dd94823435` "QA test · Startup Finance (upload)", used only as **in-memory copies** (the file on disk was
last changed on 30 Nov 2026; no content, terms or approvals were written to it). The "QA pilot feedback" course of
§2 is not created yet. Baseline: `4c1cde5967` Module 6 (read-only; last changed 29 Nov 2026).

Runs compared (all text calls, outputs in the session scratchpad `style-check/`):

| Run | What | Weeks |
|---|---|---|
| A | old prompts (before brief 01) | 1–2 |
| B | new prompts | 1–2 |
| B2 | new prompts after the fix to rule 3 (only readings define terms) | 1 |
| C, C2 | subtitles of 3 Module 6 V1B slides, old and new translator (read-only input) | – |

## 0. Do the guides hold? (asked by the user)

Checked against `00_README.md` (rules 1–14 and the fixed constraints), brief 01, `08_QC_AND_PACKAGING.md` and this plan.

| Guide rule | Status | Evidence or gap |
|---|---|---|
| README 1: read the briefs and the code they name | yes | brief 01 lines checked before building (`system()`, subtitle translator) |
| README 2: branch `pilot-feedback`, no push | yes | nothing pushed; **nothing committed since Step 0** (30 files changed, 5 new) |
| README 3: no hosted copy, no `RACIKILMU_S3_*` | yes | `grep -c RACIKILMU_S3 .env` → 0 at the start and the end |
| README 4: paid renders only with a yes | yes | 0 voice, image, video or lip-sync calls |
| README 5: `check` unless the brief says `fix` | yes, one approved change | `address_form` and `chat_residue` are fix as the brief says; `facts_kept` is check (approved refinement 6: the draft is kept, so the changed text never reaches students) |
| README 6: plain UI copy | yes | new check names: "Narration is plain English", "Subtitles follow the course style" |
| README 7: student-text rules in one place | **was not fully met, fixed in this audit** | subtitle rules, the polish steps and the language line were hand-written in `server/pipeline.ts` and `server/video.ts`; now `SUBTITLES_ID`, `SUBTITLE_TERMS_RULE`, `POLISH_STEPS`, `LANG_LINE` in `shared/style.ts` |
| README 8: typecheck and a click-through | **half** | typecheck passes; the click-through is not done (the dev server was stopped for low memory and waits for your OK) |
| README 9: item_ids only | yes | no student names anywhere |
| README 10: report | yes | brief 01 report given; this report |
| README 11: prompt library and guide map updated | yes | `src/domain/prompts.ts` P4, P4.1 and the quiz review; `docs/03_PROMPT_GUIDE_MAP.md` §3.1; `docs/VIDEO_STUDIO.md` §8 |
| README 12: one shared test course, created by the first agent | **no** | brief 01 used in-memory copies of the existing `dd94823435`; the "QA pilot feedback" course is not created |
| README 13: unit tests, one pass and one fail per check | yes | 32 tests, all pass (`style` 22, `quiz` 3, `video` 7) |
| README 14: licences of ported content | yes | humanizer, naskah-id, tutur (MIT) with commits and full licence texts in `docs/THIRD_PARTY_NOTICES.md` |
| Brief 01 §3.3: checks reused for quiz stems, final briefs, subtitles | **was missing, fixed in this audit** | `quizChecks`, `finalChecks` and `storyboardChecks` now run the same checks (narration added too) |
| Brief 08 | not built | nothing in 08 depends on more than brief 01 now gives: every check is in `contentChecks`, `quizChecks`, `finalChecks` and `storyboardChecks`, ready for `runQc` |
| Plan §1: EIL hashes at start and end | yes | 8 of 8 admitted app files unchanged (see Fixed constraints) |
| Plan §1: Module 6 never edited | yes | read-only scans only; file date unchanged |

### Changed during this audit

1. Quiz questions (stem, options, option feedback, explanation), the final student brief, the video narration and the
   Indonesian subtitles now get the brief 01 language checks (`shared/quiz.ts`, `server/video.ts`, callers in
   `server/index.ts`, `server/pipeline.ts`, `server/final.ts`, `Assessment.tsx`, `FinalAssessment.tsx`). In the video
   plan they fold into two rows (`styleSummary`). In English text the English term is the right one
   (`termVariants(…, lang)`). Short texts are not flagged for a normal opener such as "Berikut data kas …".
2. The rule lines moved into `shared/style.ts` (README rule 7).
3. A false alarm found on Module 6: "Customer Acquisition Cost" was flagged as a second word for "CAC". An acronym and its
   full name now count as one term (`isAcronymOf`, with a test).
4. Docs: guide map §3.1, video studio §8, prompt library.

## Results by brief

### Brief 01 (built)

Before = Module 6 (whole course) and run A; after = run B (weeks 1–2) and run B2 (week 1).

| Check (pass when) | Module 6 | Run A | Run B | Run B2 | Result |
|---|---|---|---|---|---|
| Average sentence ≤ 18 words | readings 15.1, forums 19.0 | 15.0 | 13.5 | 11.8 | pass |
| ≤ 5% sentences over 30 words, every item | forums 12.1%, app guides 7.2%, activities 6.9% | worst item 3.9% | worst item 23.1% (guided activity) | 0% in every item | pass on B2; week 2 not rewritten after the fix |
| Stock AI phrases 0 | 4 | 0 | 0 | 0 | pass |
| English terms ≤ 1 per 40 words outside the term list | words per italic term: readings 92, activities 50, forums 29 | `english_terms` 0 flags | 0 flags | 0 flags (reading 67, activity 154) | pass |
| Term variants 0 across weeks 1–2 | – | 1 | 2 | 0 (week 1 only) | partly: week 2 not run after the fix |
| `address_form` 0 ("Anda" only) | – | 3 | 0 | 0 | pass |
| Readings "not X but Y" ≤ 0.8 per 1,000 words | 1.8 | 0.4 | 0 | 0 | pass |
| Long dashes 0 | readings 4.9 per 1,000 | 5 dashes | 0 | 0 | pass |
| Bold-label bullets 0 in every item | readings 3, forums 13 | 0 | 0 | 0 | pass |
| `chat_residue` 0 | 0 | 0 | 0 | 0 | pass |
| `facts_kept` on every polished item | – | – | – | 5 of 5 polishes kept | pass |
| Glossary terms defined in the reading at first use (second review) | – | – | – | 17 of 17 appear; the review says 2 come before their explanation ("window dressing", "SAK EMKM" in item 1.1) | partly |
| Term list filled from the glossary; every term has `en` | – | – | – | 17 terms; 14 with an English term | partly |
| Subtitles use the course term (no "cash flow" in Indonesian) | old V1B subtitles: "cash flow" on 4 of 14 slides | – | – | run C2: 5 of 5 listed terms used; new subtitle check 0 flags (old text: 1 flag) | pass |
| Narration uses the English term | – | – | – | – | **not tested end to end** (no new storyboard written); writer gets the English list; check tested by unit tests |
| Unit tests | – | – | – | – | 32 of 32 pass |
| Typecheck | – | – | – | – | pass |
| English course still writes English | – | – | – | – | **not run** (run E was skipped with your approval); unit tests only |

Measured on the new checks, Module 6 read-only (regression of approved work): 70 quiz questions and 4 final briefs give
**0 blocking flags**; yellow only: long sentences in 4 questions, one "not X but Y" in 1 question; final briefs: dashes
and long sentences in the enrichment brief. Module 6 has no course term list, so the term check stays quiet there.

Other numbers the metrics tool gives (not brief 01 targets, for later briefs):

| Measure | Module 6 | Run A | Run B2 |
|---|---|---|---|
| Reading words / `##` headings | 1,118 / 8.4 | 1,291 / 8 | 1,004 / 8 |
| Lists of three per 1,000 reading words | 3.7 | 4.3 | 4.0 (not lower) |
| Bold spans per 1,000 reading words | 7.3 | 14.7 | 0 |
| "fiktif" in readings | 25 | 0 | 0 |
| Student words per week | 3,114–3,706 | 3,249 / 2,350 | 2,365 |
| Images in written items | 0 of 37 | 0 | 0 |
| Stems or texts that point to other items | 0 | 0 | 1 (forum) |

Same paragraph job, before and after (week 1 reading, item 1.1):

> **Run A:** "Fenomena ini bukan anomali. Banyak bisnis muda tumbuh cepat, mencatat penjualan besar, dan tetap mati karena
> kehabisan uang tunai. Memahami mengapa hal itu bisa terjadi adalah keterampilan bertahan hidup pertama seorang founder.
> Pekan ini kita membongkar perbedaan mendasar antara laba akuntansi dan kas nyata, …"
>
> **Run B2:** "Laporan laba rugi (*income statement*) adalah laporan yang menunjukkan pendapatan dan beban sebuah usaha pada
> satu periode. Contohnya, sebuah startup mencatat pendapatan penjualan bulan Maret dan beban gaji bulan Maret dalam satu
> laporan. Laba bersih (*net income*) adalah sisa pendapatan setelah semua beban dikurangi. …"

Shorter sentences, one definition per sentence, the English term in brackets once. The opening hook is plainer than run
A's case, and the example uses round numbers that are not from a source (see Failures to fix).

### Step 0 (built, not run)

| Check | Result |
|---|---|
| Presenter on for new courses (D2) | `CourseProfile.presenter` true; new-course page says Prof. Arman presents |
| Lip-sync wired (LatentSync on fal) | `.env` has `LIPSYNC_ENGINE=latentsync`; free test mode off |
| Unit tests (on/off, which slides, re-make, cost units, overlay) | 7 of 7 pass |
| Paid calls | 0 (the fal upload and LatentSync reply are untested until the next module) |

### Briefs not built yet

| Brief | Matrix rows | Status |
|---|---|---|
| 07 week structure and load | outline and practice items, glossary, load, migration | not built, not tested (next in the queue) |
| 02 reading and visuals | bridge, no repetition, formulas | not built, not tested |
| 06 activities, poll, forum, app guide | activities, app guide | not built, not tested |
| 03 video | storyboard, easy English, voice and subtitles, placement, presenter, sound | not built, not tested |
| 04 weekly quiz | key positions, stems and feedback | not built, not tested |
| 05 final assessment | week 8 parts, grading spec, marking test, one place | not built, not tested |
| 08 QC and packaging | gate, packages | not built, not tested |

## Planted defects

Planted in in-memory copies of run B2 (never in Module 6), checked with the app's own `contentChecks`, `quizChecks`,
`finalChecks` and `storyboardChecks`. Unchanged run B2 week 1 gives no language flag and nothing blocking.

| # | Defect | Expected check and level | Caught |
|---|---|---|---|
| 8 | "Coba kamu hitung …" in guided activity 1.4 | `address_form`, fix | **yes**, fix, item 1.4 |
| 8a | a polish that turned "Rp12,5 juta" into "Rp12 juta" | `facts_kept`, fix | **yes**: `acceptPolish` refuses it (lost "12,5"), the draft stays; the check shows at **check** level (approved refinement 6) |
| 8b | "utilise", "ascertain" in a narration | `narration_level`, check | not built (brief 03) |
| extra | "Coba kamu tentukan …" in quiz question Q1.1 | `address_form`, fix | **yes**, fix, Q1.1 (blocks quiz approval) |
| extra | "kalian" and "Semoga bermanfaat." in a final brief | `address_form` and `chat_residue`, fix | **yes**, both fix |
| extra | narration with a dash, "not just", "!", "delve" | narration row, check | **yes**, check |
| extra | subtitle "Kamu perlu mencatat cash …" | subtitle row, fix | **yes**, fix ("kamu"; "cash" instead of "kas") |
| 1–7, 9–13 | rendering, images, title, other module, regulation year, chart, fiktif, cue overlap, glossary sync, roles, final points, bridge | per plan | not built (briefs 02, 03, 05, 06, 07, 08) |

## Packages

Not built (brief 08). No zip was made.

## Fixed constraints

| Constraint | Result |
|---|---|
| 1. EIL apps unchanged | SHA-256 of 8 admitted files under the app folders (4 in Module 6, 4 in the test course): admission = start = end, 0 changed or missing. Git does not track the app folders, so the hashes are the evidence. |
| 2. Narration in English | unchanged; narration writers get `STYLE_EN` + `SPEECH_EN`; Module 6 V1B narration passes the new narration check with 0 flags |
| 3. Presenter on | on by default (Step 0) |
| 4. "Anda" only | `address_form` (fix) now runs on materials, quizzes, final briefs and subtitles |
| 5. Three zips, no import package | not built (brief 08); no import format added |

**Note on an admitted input (not changed):** in Module 6 the files `Modul 6 - Build Your Own P&L (Kunci).xlsx` and
`(Latihan).xlsx` have the same SHA-256 (`e3d6e237f521…`): they are the same bytes. Either students get the answer key or the
key is the blank sheet. Module 6 is training material and is not changed (README fixed constraints 1 and 6). The lesson goes
into the design for Module 12: admission should flag an answer-key file that equals its practice file, and brief 08's
packaging must never put a file marked as an answer key in the student package.

## Costs

| Run | Text calls | Cost (USD) |
|---|---|---|
| A | 10 | 0.0143 |
| B | 18 | 0.0279 |
| B2 | 11 | 0.0118 |
| C + C2 | 2 | 0.0006 |
| This audit | 0 | 0 |
| **Total** | **41** | **0.055** |

Voice clips 0, image calls 0, renders 0, lip-sync clips 0.

## Failures to fix

| Brief | Where | What is wrong | Suggested fix |
|---|---|---|---|
| all | README rule 8 | no click-through of the brief 01 screens (Course terms, "Make the language simpler", "Fix long dashes", Quality tab, the new quiz and video rows) | start `npm run dev` with your OK and click through once |
| all | README rule 12 | the "QA pilot feedback" course is not created; runs used copies of `dd94823435` | create it at the start of brief 07 and report its id |
| 01 | criterion 4 | week 2 was not rewritten after the rule 3 fix (run B week 2 had 2 term variants) | one text run of weeks 1–2 on the test course, about 20 calls, about USD 0.03 |
| 01 | `server/pipeline.ts:587` | the review finds 2 glossary terms used in the reading before their explanation | brief 02 builds the reading's term order (English term in brackets at first use); re-measure then |
| 01 | `server/pipeline.ts:443` | 3 of 17 glossary terms have no English term ("the English term in italics if different") | brief 07 (D3): every glossary entry has its English term |
| 01 | criterion 7 | no English-course run (run E skipped) | one week of an English test course in the full QA |
| 01 | run B2 reading 1.1 | example numbers (Rp100 juta, Rp80 juta) are not from a source and not marked as a teaching example | brief 02 (formulas, six-part rule) and brief 08 (`invented_label`); human review |
| 01 | lists of three | 4.0 per 1,000 reading words (Module 6 3.7): no check for it | watch in brief 02; add a count to the QC table if it stays high |
| 01 | metrics tool vs app check | the tool counts "not X but Y" more widely (run B2 forum: 1 in 267 words) than `contrast_pattern` (≤ 1 per 600 words) | keep the tool as it is so the numbers compare with the baseline; note it in the full report |
| all | git | nothing since Step 0 is committed | commit when you ask |

## Human checks pending

- Click-through of the brief 01 screens on the dev server (README rule 8).
- Your read of the before and after paragraph above, and of run B2 week 1 in full.
- From the plan §4: the read test with three first-year non-business students; the watch test with video 1B; your G2
  review of week 1 and the final brief before any bulk writing; the listening test of Prof. Arman's English voice; your
  choice of lip-sync model from side-by-side clips; the Module 12 survey and pre/post test.

State: TECHNICALLY_TESTED / HUMAN_REVIEW_PENDING
