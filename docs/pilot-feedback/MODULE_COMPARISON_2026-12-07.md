# Module-by-module comparison against the student feedback (2026-12-07)

This note holds the numbers behind slides 8, 10–14 and 16 of `FINAL_REPORT_2026-12-08.html` (slides 8 and 10–15 of the 7 December draft). Everything here was measured read-only: no module, course or feedback file was changed.

Module 6 is the shipped module from `projects/module-06-startup-finance-intelligence`, not the copy rewritten inside the app on 28 November. That copy now appears in only two places: the journey slide and the slide about the final check before publishing.

## Sources

| Source | Used for |
|---|---|
| `RacikIlmu/feedback/pilot_umpan_balik_kurikulum.xlsx` (sheet Data, coded K01–K11) | share of each module's comments per problem |
| `RacikIlmu/feedback/brief_modul12_masukan_pilot_test.md` (section 5 and codebook) | problem names, share of the 136 students, lowest score per part |
| `RacikIlmu/projects/module-06-startup-finance-intelligence/2026-08-11_v7_detailed_course_design/weeks/week_0{1..7}/items/` | Module 6 as shipped (latest design folder) |
| `RacikIlmu/projects/module-0{7,8,9,10,11}/*_v1_course_design/weeks/week_0{1..7}/items/` | Modules 9, 7, 8, 10, 11 as shipped |
| QA copy of test course `30f609bd7c` | the new system (weeks 1–3, final run) |

Module 6 was not part of the student test, so it has no column in section 1.

## Counting rule (the same for every module)

- **What counts.** Only text students read: reading, glossary, focus reading, practice-app guide, guided activity, poll pages and forum. In the new system, the week overview counts too. Quizzes and video scripts are not counted.
- **Which file is the student copy.**
  - Modules 7–11: the `_final.md` file when there is one. Production-note sections are removed from drafts only, which matters for Module 9 (about 6% of its words).
  - Module 6: the `_indo.md` file, kept whole. It has no separate glossary, because its terms sit inside the reading.
  - Module 6 poll: one page. The part before the verdict heading ("## 3. … Vonis / Evaluasi / Rationale") is what students read before voting.
  - New system: text after `## Catatan untuk dosen` is left out.
- **Words.** Whitespace-separated tokens.
- **Sentences.**
  - Taken from prose paragraphs and list items.
  - Headings, tables, pictures, code and formula blocks are left out.
  - A sentence needs at least 3 words.
- **Repeated text.** Runs of 8 words that appear on two pages of the same week.
- **Activity parts.** Found only in headings or bold labels. The six parts are goal, steps, example, template, marking and hand-in.
- **Narration.** The English voice script, by module:
  - Modules 6, 9 and 7: `Narration (EN)` lines (week 3 of Module 6 writes `Spoken Narration (EN)`).
  - Module 8: spoken-script files, so only 4 videos.
  - Modules 10 and 11: storyboard transcript.
  - New system: slide narration.
- **Quiz answer order.** Each week's answer key is a sequence such as `ABCDABCD`. The count is the number of weeks that share the most common sequence, and it is 0 when no two weeks match. The script recomputes this from the quiz files; earlier it was a typed-in figure. It gives the same result for Modules 9 (7 of 7 weeks) and 7 (5 of 7).

Scripts are kept in the session scratchpad, not the repo:
- `measure_cat.mjs` writes `cat_measure.json`;
- `measure_quiz.mjs` writes `quiz_measure.json`;
- `xlsx_cat.py` writes `feedback_cat.json`.

## 1. What students raised in each module

Values are the share of each module's comments that mention the problem. One comment can mention several problems.

| Problem (share of 136 students) | M9 (n=193) | M7 (n=129) | M8 (n=273) | M10 (n=198) | M11 (n=238) |
|---|---|---|---|---|---|
| K01 Hard or machine-like language (74%) | 30.6 | **45.7** | 31.5 | 32.3 | 40.8 |
| K02 Walls of text, few pictures (70%) | **31.1** | 25.6 | 27.1 | 22.2 | 23.9 |
| K04 Too much in a week, repeats (63%) | 14.5 | 16.3 | **21.2** | 11.6 | 16.4 |
| K03 AI presenter videos (57%) | 10.9 | **14.0** | 13.9 | 9.1 | 8.8 |
| K06 Quizzes, final test, feedback (50%) | 8.3 | **18.6** | 9.2 | 10.1 | 17.6 |
| K05 Unclear instructions (41%) | **13.5** | 5.4 | 13.2 | 6.6 | 10.9 |
| K11 Study aids wanted, platform team (36%) | **8.8** | 6.2 | 4.8 | 5.1 | 4.2 |
| K07 Polls and forums felt passive (29%) | **9.8** | 2.3 | 6.6 | 7.6 | 5.0 |
| K08 Hard numbers and formulas (25%) | 1.0 | 1.6 | 1.8 | 5.1 | **14.7** |
| K09 Practice-app design, app team (20%) | 2.6 | 0.8 | 5.1 | **7.1** | 0.8 |
| K10 Mistakes in the content (15%) | 1.6 | 3.1 | 1.8 | 3.0 | **3.8** |

Lowest score per part (survey report, out of 5):

| Part | Lowest score | Module |
|---|---|---|
| Video | 3.50 | M7 |
| Reading | 3.61 | M7 |
| Guided activity | 3.78 | M10 |
| Final test | 3.92 | M8 |
| Forum | 4.16 | M10 |
| Poll | 4.18 | M10 |
| Quiz | 4.23 | M11 |
| Practice app | 4.37 | M9 |

The workbook's per-module part scores come only from students who also commented, so the groups are small. They are not used here.

## 2. Problem by problem, the same count in every module

Modules 6 to 11 as shipped are counted over weeks 1–7; the new system over weeks 1–3. Modules are listed in build order.

| Problem | Measure | M6 | M9 | M7 | M8 | M10 | M11 | New | Result |
|---|---|---|---|---|---|---|---|---|---|
| K01 | Words per sentence | 17.8 | 17.0 | 17.9 | 17.7 | 22.2 | 19.5 | 11.1 | better |
| K01 | Sentences over 25 words | 20% | 17% | 24% | 23% | 40% | 29% | 0% | better |
| K02 | Pictures per 1,000 words | 0.0 | 0.4 | 0.1 | 0.9 | 1.0 | 0.6 | 1.3 | better per page |
| K02 | Pictures per week | 0 | 3.6 | 0.6 | 7.6 | 9.7 | 4.3 | 3 | fewer than M8 and M10 (about 4× the text) |
| K02 | Bold phrases per 1,000 words | 31.3 | 25.5 | 24.7 | 18.5 | 27.3 | 34.3 | 9.4 | better |
| K04 | Words a student reads in a week | 5,667 | 8,772 | 8,297 | 8,910 | 9,738 | 7,006 | 2,263 | better, 2.5–4× lighter |
| K04 | Text repeated between pages | 2% | 0% | 1% | 4% | 4% | 1% | 5% | **not yet** |
| K08 | Numbers in a code font, per 1,000 | 0.7 | 0.4 | 0 | 0 | 19.2 | 34.6 | 0.1 | better |
| K08 | Formulas shown as raw code, per 1,000 | 3.9 | 1.5 | 0.3 | 0.4 | 0.7 | 1.2 | 0 | better |
| K10 | Emoji, per 1,000 | 0.8 | 3.2 | 3.4 | 4.0 | 3.2 | 4.5 | 0 | better |
| K10 | "Fictional" label shown, per 1,000 | 0 | 0.1 | 0.1 | 0.2 | 0.7 | 0.9 | 0 | better |
| K10 | Picture links to no file | 0 | 0 | 0 | 0 | 0 | 0 | 0 | same |
| K10 | Leftover placeholders | 0 | 0 | 0 | 0 | 0 | 0 | 0 | same |
| K03 | Narration words per sentence (EN) | 16.2 | 17.0 | 19.7 | 12.7 | 11.2 | 11.5 | 11.4 | kept (short since M8) |
| K03 | Narration sentences over 25 words | 10% | 11% | 21% | 3% | 1% | 1% | 0% | kept |
| K05 | Activities with all six parts | 14% | 33% | 0% | 0% | 29% | 0% | 100% | better (2 activities) |
| K05 | Activities with an example | 29% | 33% | 0% | 14% | 57% | 43% | 100% | better |
| K05 | Activities with a template | 14% | 100% | 100% | 100% | 100% | 100% | 100% | kept |
| K05 | Activities that say what to hand in | 57% | 100% | 25% | 14% | 29% | 14% | 100% | better than most |
| K06 | Right answer is the longest option | 18% | 36% | 23% | 59% | 37% | 29% | 0% | better |
| K06 | Same answer order every week | no | yes (7/7) | yes (5/7) | no | no | no | no | kept |
| K06 | Every wrong answer explained | 100% | 100% | 100% | 92% | 100% | 100% | 100% | kept |
| K07 | Words before students vote | 600 | 525 | 567 | 597 | 527 | 412 | 102 | better |
| K07 | Forums that ask for a reply to a classmate | 100% | 100% | 100% | 100% | 100% | 100% | 100% | same |

Sample sizes:

| | M6 | M9 | M7 | M8 | M10 | M11 | New |
|---|---|---|---|---|---|---|---|
| Videos | 14 | 14 | 14 | 4 | 14 | 11 | 1 |
| Activities | 7 | 6 | 4 | 7 | 7 | 7 | 2 |
| Quiz questions | 56 | 56 | 56 | 49 | 49 | 49 | 21 |

The new system's activity and video figures rest on very few items.

## 3. Reading the results honestly

- **Clearly better:**
  - sentence length and long sentences;
  - visual clutter;
  - week load;
  - pictures per 1,000 words;
  - numbers and formulas;
  - emoji and the "fictional" label;
  - activity parts;
  - quiz length hints;
  - poll length.
- **No difference, because every module already did it:**
  - forum reply prompts;
  - explained wrong answers;
  - no missing pictures and no placeholders;
  - short narration sentences (since Module 8).
- **Some good habits of Module 6 slipped in later modules and only partly came back:**
  - **Week load.** Module 6 was the lightest old module (5,667 words). From Module 9 on, weeks grew to 7,000–9,700 words.
  - **Emoji.** Module 6 had 0.8 per 1,000 words; Modules 9–11 had 3.2–4.5.
  - **Answer order.** Module 6 shuffled the answer order, and the right answer was the longest option in only 18% of questions. Modules 9 and 7 used the same A-B-C-D order every week, and Module 9 had the right answer longest in 36% of questions. Shuffling came back from Module 8.
  - The deck therefore no longer says "each module was better than the last". It says each module added something new, and some habits slipped along the way.
- **Where Module 6 was weakest:**
  - no pictures;
  - the most raw formulas (3.9 per 1,000 words);
  - a template in only 1 of 7 activities.
- **Weaker in the new system:**
  - **Repeated text, 5%.** The glossary restated the reading's definitions word for word: its instruction said "the same as the reading definition", and every writer got the stored meaning of each course term. Fixed on 8 December 2026 (glossary in its own words, terms given without their meanings, a second pass and the `repeated_text` check). On a copy of the same test course, with its 3 glossaries, the week 2 app guide and the week 3 reading written again (39 text calls, about $0.05), the same counting rule gives **1%** (Modules 6–11: 0–4%). Left: the week overview names the other pages, a glossary entry repeats its term, and each page carries the same reference list.
  - **Pictures per week.** Modules 8 and 10 had more, but also about four times the text.
- **Not countable from the files:**
  - subtitle timing, and how much a video repeats the reading (Modules 10 and 11 have no Indonesian subtitle text in their files, and the new system has no rendered video yet);
  - the final-test format (the test course has no final test selected; the marking test covers it);
  - how natural the presenter sounds (needs the paid video test).
- **Other teams:** K09 (practice-app design, app team) and K11 (study aids, platform team). See `09_NOTE_FOR_PLATFORM_TEAM.md`.

## What changed from the first version of this note

The first version used Module 6 as rewritten inside the app (test course `4c1cde5967`, weeks 1–3) as its Module 6 column. On the user's correction, it now uses the shipped Module 6 from the projects folder, over weeks 1–7 like the other shipped modules. The app copy's figures are still in `cat_measure.json` under "M6 app", for reference only. The final-check slide (95 problems) still describes that app copy, and now says so.

State: technical measurement only, not a human review or a release decision.
