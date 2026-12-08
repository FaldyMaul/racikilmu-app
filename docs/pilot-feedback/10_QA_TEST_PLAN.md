# 10 QA test plan for the pilot-feedback changes

Brief for the QA subagent, run **after** briefs 01–08 are done (09 has no code) on the `pilot-feedback` branch. The QA agent does not
fix things: it measures, plants defects, records results and lists what failed with file and line.

## 1. Rules

- Local only. Before starting: `.env` must contain no `RACIKILMU_S3_` keys (`grep -c RACIKILMU_S3 .env` → 0). If it does, stop and tell the user.
- Never edit an existing course. Course `4c1cde5967` (Module 6) is the **read-only baseline**.
- Text AI calls on the test course are allowed. **Voice, image and video renders need the user's yes first**, with the number of clips stated.
- Results are technical evidence only. The report ends with the state `TECHNICALLY_TESTED / HUMAN_REVIEW_PENDING`; it never says approved or ready to release (AGENTS.md).
- No student names; item_ids only.
- EIL apps are fixed inputs (README, fixed constraint 1). At the start, record the SHA-256 of every admitted app file of the Module 6 inputs; compare at the end. Any difference is a failure, whatever caused it.
- Do not test or report against settled decisions (README "Decisions"): English narration, Prof. Arman on, "Anda", no import formats.

## 2. Setup

1. `git switch pilot-feedback`, `npm install`, `npm run typecheck` (must pass), `npm run dev` (web 5178, API 5180).
2. Create a new course "QA pilot feedback", Indonesian, 3 sks, 8 weeks, from the Module 6 inputs in `main-project/02 - Kurikulum 2026 (Modul 6-12)/Modul 06 - Startup Finance Intelligence/` (curriculum document, references, interactive apps). Note its id.
3. Go through sources → blueprint → outline (approve) → content weeks 1–2 → quizzes weeks 1–3 → one case-study final → storyboards for videos 1A and 1B. All text calls.
4. Baseline numbers: `node docs/pilot-feedback/tools/content_metrics.mjs server-data/courses/4c1cde5967/course.json` and the same on the new course (`--weeks 1,2`).

Module 6 baseline (28 Nov prompts), for the report's "before" column:

| Measure | Module 6 |
|---|---|
| Images in written items | 0 of 37 items |
| Reading words / `##` headings | 1,118 / 8.4 |
| Sentences over 30 words | readings 2%, guided activities 7%, app guides 7%, forums 12% |
| Words per italic English term | readings 92, guided activities 50, glossaries 30, forums 29 |
| Student words per week | 3,114–3,706 |
| "fiktif" in student text | 25 in readings, 18 in guided activities, 20 in glossaries |
| Quiz: right answer is the longest option | 62% (33–88% per week) |
| Quiz: weeks sharing one key pattern | 6 of 7 (A B C D A B …) |
| Quiz: options with student feedback | 0% |
| Video narration | English; subtitles translated after the voice, timed by character share |
| Week 8 parts selected at start | all four (15/5/5/5) |
| Writing tells per 1,000 words, readings | "not X but Y" 1.8, long dashes 4.9, lists of three 3.7, bold spans 7.3; bold-label bullets: 3 in readings, 13 in forums |

## 3. Test matrix

| Brief | What to test | How | Pass when | Paid? |
|---|---|---|---|---|
| 01 | Style layer and checks | metrics tool; QC table | avg sentence ≤ 18, ≤ 5% over 30 words in every item; 0 AI phrases; ≤ 1 English term per 40 words outside the term list; 0 term variants; `address_form` 0 ("Anda" only, D7) | no |
| 01 | Writing patterns and polish | metrics tool (tells table); QC table | readings: "not X but Y" ≤ 0.8 per 1,000 words, 0 long dashes, 0 bold-label bullets in every item, `chat_residue` 0; `facts_kept` passes on every polished item | no |
| 01 | Term list | open the course document | `terms` filled from the glossaries; every term used in a video has `en`; subtitles use `term`, narration uses `en` | no |
| 02 | Reading as a bridge (D6) | metrics + open the preview | 2–3 core concept sections; ≥ 1 visual per concept with alt text; core 700–1,000 words; Ringkasan; "Sebelum menonton video" with 2–3 questions in weeks with a video (else Cek pemahaman); English term in brackets at first use; `bridge` passes | no |
| 02 | No repetition | reading vs storyboard 1B | the reading's example is not the video's worked case (different name and numbers); the storyboard answers the reading's "Perhatikan di video" questions | no |
| 02 | Formulas | week with a calculation | six-part rule; `formula_math` passes; plant a wrong result → `fix` | no |
| 03 | Storyboard (D1, D9) | generate 1A, 1B | English narration with an Indonesian pair for every sentence; `narration_level` passes (avg ≤ 16 words, none > 25; ≤ 3% words outside the common-word lists and the term list); every term-list term said exactly as listed and explained plainly at first use; first slide states the purpose; job is not a summary; `overlap` within limit | no |
| 03 | Easy English, by a person | read the 1B narration aloud | the lecturer (or a colleague) marks any word an IELTS 6 student may not know that is not a real term; target 0–2 per video | no |
| 03 | Voice and subtitles | 2 short videos | every English sentence has its Indonesian cue; 0 overlaps; cues 1.2–7 s; ≤ 2 × 42 characters; ≤ 17 characters per second; drift ≤ 0.3 s on 10 cues; one number format; timing method reported | **yes, ask** |
| 03 | Subtitle placement | render preview at 1366 × 768 | size l or larger; box ends at y ≈ 1055 (user's choice, 8 December 2026), readable once the player bar hides; logo off the band; student zip has no `.vtt`/`.srt` | **yes (same render)** |
| 03 | Prof. Arman (D2) | lip-sync and upscale test clips (20 s each) | the lecturer compared the options side by side and chose; `presenter_track` passes (no gap > 2 frames where planned); ≤ 1 pose change per slide with a crossfade; presenter never over content | **yes, ask (count per model)** |
| 03 | Sound | the 2 test videos | `audio_clean` passes or each flag heard and accepted; loudness −16 ±1 LUFS; peak ≤ −1 dBFS | **yes (same render)** |
| 04 | Key positions | quizzes weeks 1–3 | 3 different sequences; letters balanced ±1; no run of 3 | no |
| 04 | Stems and feedback | QC table; lecturer zip | `refs` 0; every option has student feedback; every question has a valid `materialRef`; `longest` ≤ 40%; the lecturer answer key shows feedback and "Baca lagi" per option | no |
| 05 | Week 8 parts (D5) | new course; Final step | no part selected at start; outline cannot plan week 8 until one is picked; one part = 30 points; `final_points` passes; Module 6 selection unchanged | no |
| 05 | Grading spec | case study | ≥ 2 concepts × ≥ 4 phrasings per sub-question; numbers with ≥ 3 forms and a tolerance; marking guide in the lecturer zip only | no |
| 05 | Marking test | "Test the marking" | paraphrase ≥ 80%; keyword stuffing ≤ 30%; off-topic 0 | no |
| 05 | One place | brief text | labelled answer fields; no second file | no |
| 06 | Activities | week 1 items | guided activity has the five parts and ≤ 450 words; poll JSON with reveals, scenario ≤ 80 words, after-vote texts in the lecturer zip; forum reply task with `replyPrompt` | no |
| 06 | App guide, EIL untouched | week with an EIL app | Tujuan, Sebelum mulai (way back, zoom tip), Kerjakan di / Dikumpulkan?; `app_grounded` passes (every button name is in the app's files); **hashes of every admitted EIL file equal the admission snapshot; `git status` shows no change under the app folders** | no |
| 07 | Outline and practice items (D8) | new outline | 2–3 core concepts with English terms; every item has a job; `roles` passes; forums in 2–3 weeks; no guided activity in a week whose EIL app practises the same concept; every teaching week has ≥ 1 practice item; fixed order | no |
| 07 | Glossary (D3) | weeks 1–2 | a glossary in every teaching week, after the reading and before the video; 6–10 terms, ≤ 300 words; each entry has the English term; `glossary_sync` passes | no |
| 07 | Load | metrics tool | `week_words` ≤ 2,800; `week_overview` and `course_overview` present | no |
| 07 | Migration | open the Module 6 course | opens; nothing approved changed; no re-approval asked silently | no |
| 08 | Gate | plant the defects (below) | each caught with the right level; cleared after removal; export blocked while a `fix` is open | no |
| 08 | Packages | export, unzip | three zips only (student, lecturer, production); HTML page per item; no Markdown symbols visible; images load offline; keys, after-vote texts and marking guides only in the lecturer zip; student leak scan passes | no |
| all | Unit tests | `npm test` | every new check has a passing and a failing test vector; all pass | no |
| all | Regression | typecheck; an English course week 1 | typecheck passes; English course still writes in English | no |

### Planted defects (in a copy of the test course, never in Module 6)

1. A reading paragraph with `$$ ROI = \frac{a}{b} $$` → `rendered_clean` and `formatting` (fix).
2. An image reference to a missing file → `images_load` (fix).
3. An item titled "Arus kas" whose text is about pricing → `title_match` (check).
4. A sentence copied from a Module 6 reading into the test course → `other_module` (fix).
5. "Sesuai KBLI 2015 …" → `regulation_year` (check, lecturer confirmation).
6. A bar chart whose axis starts at 40 → `chart_sanity` (fix).
7. "*Contoh fiktif.*" → `invented_label` (fix).
8. "Coba kamu hitung …" in a guided activity → `address_form` (fix).
8a. A polished reading where "Rp12,5 juta" became "Rp12 juta" → `facts_kept` (fix).
8b. "We will utilise this metric to ascertain liquidity" in a narration → `narration_level` (check) lists "utilise" and "ascertain"; "liquidity" passes only if it is on the term list.
9. Two subtitle cues that overlap by 0.5 s → `subtitleChecks` (fix).
10. A glossary term that the reading never mentions → `glossary_sync` (fix).
11. A guided activity added to a week whose EIL app practises the same concept → `roles` (fix).
12. Two final parts selected at 15 + 5 points with a final weight of 30 → `final_points` (fix).
13. A reading whose worked example uses the same case name and numbers as video 1B → `bridge` (check).

## 4. Human checks (outside the agent; list them in the report as pending)

- Read test: three first-year non-business students read week 1 once and summarise each section; target 2 of 3 per section (feedback brief §K01, §7.2).
- Watch test: the same students watch video 1B after the reading and glossary; can they follow the English with the subtitles, and name one thing the video showed that the reading did not?
- Lecturer review of week 1 and the final brief at G2 (sample-week gate) before any bulk generation.
- Lecturer listening test of Prof. Arman's English voice: Indonesian names and terms pronounced right; no breath bursts or cut-off intonation.
- Lecturer choice of lip-sync model from the side-by-side clips.
- Module 12 pilot: repeat the feature satisfaction survey and the pre/post test to see if Reading (3.83) and Video (3.70) move (feedback brief §10.5).

## 5. Report template

```
# QA report: pilot feedback changes (<date>, branch pilot-feedback @ <hash>)
Test course: <id>. Baseline: 4c1cde5967 (read-only).
## Results by brief        (table: check, before, after, pass/fail, file:line of the cause if failed)
## Planted defects         (table: defect, expected check and level, caught yes/no)
## Packages                (file counts per zip; leak scan result; three HTML pages opened: yes/no)
## Fixed constraints       (EIL file hashes before/after; narration English; presenter on; "Anda" only; three zips, no import package)
## Costs                   (text calls; voice clips; renders, each with the user's yes)
## Failures to fix         (brief, file:line, what is wrong, suggested fix)
## Human checks pending    (section 4)
State: TECHNICALLY_TESTED / HUMAN_REVIEW_PENDING
```
