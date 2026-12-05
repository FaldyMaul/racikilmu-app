# 08 Pre-publish checks and an LMS-ready package

Brief for one subagent. Read `00_README.md` first. Run this **after** briefs 01–07: it collects their checks into one
gate and changes the export.

**Clusters:** K10, plus the export side of K01, K02, K06, K07 · **Priority:** P1 · **Runs after:** 01–07

## 1. The problem in the students' words

K10: 21 students, 27 items, spread over every module. Few in number, but each one "directly damages trust in the
material" (feedback brief §K10).

| Problem | Items (item_id, module) |
|---|---|
| Code or symbols shown instead of text | PT-0549 M10 "masih berupa kode simbol", PT-0578 M10 "masi tertera code AI nya", PT-0734 M11, PT-0789 M11, PT-1367 M10 "lambang-lambang seperti pada bahasa pemrograman", PT-1374 M10 |
| Pictures do not load | PT-0018 M7, PT-0154 M8, PT-0155 M8, PT-0557 M10, PT-0578 M10, PT-0993 M10, PT-1263 M11 (not in the immersive reader) |
| Content or video from another module | PT-0029 M7 "video enterpreneurship development" in the legal module, PT-0723 M11, PT-0749 M11 "isi Modul saya sebelumnya terkait Product and Innovation", PT-0757 M11 |
| Title does not match the content | PT-1014 M8 week 1 |
| Outdated regulation | PT-0005 M7 "Seharusnya menggunakan hukum yang terbaru contohnya kbli" |
| Wrong or cut charts | PT-0764 M11 "beberapa grafik bahkan salah dalam penggambarannya", PT-0828 M11, PT-0420/PT-0423 M9 video cut off |
| Screenshots of books or web pages that explain nothing | PT-0126 M8 |
| Red monospace numbers (backticks) | PT-0727 M11 (see brief 02) |

Acceptance criteria from the feedback brief (§K10): before publishing, every page passes automatic checks for no
leftover Markdown, raw LaTeX or code; all images load; titles match content; no assets from another module; every
regulation and data reference checked for the year it is valid.

## 2. What the app does today

- Content checks (`server/pipeline.ts:516` `CODE_RE` and `contentChecks`): internal codes, links, length, citations, money short forms, copied instructions, cut-off endings, language. Video checks (`server/video.ts:248`): numbers from sources, frameworks checked, zeros, signs, variety, length, pace, busy, codes. Quiz and final checks (`shared/quiz.ts`).
- **Missing:** leftover Markdown after rendering, raw LaTeX, backticks, emoji, HTML; image references that resolve; title vs content; content from another course; regulation and data years; chart sanity; one place that runs every check before delivery.
- Export (`server/export.ts:18`): three zips (student, lecturer, production). **Student items are raw `.md` files** (`:34`). An LMS page that does not render Markdown shows `##`, `**`, `|---|` as text: the "kode" students saw. Quizzes are Markdown without feedback. The leak scan (`:64`) blocks any student file with `✔`, "kunci jawaban", "Catatan untuk dosen" or `"correct": true`.
- Production gets `course.json` and storyboards. No QC report in any package.

## 3. Changes to make

### 3.1 One pre-publish gate on the Deliver step
- `server/qc.ts` `runQc(doc)`: runs every check from briefs 01–07 plus the new ones below over the whole course and returns `{ itemKey, check, level, detail }[]`.
- Deliver page: a table grouped by week and item, "Fix this" rows block the export; "Look at this" rows need the lecturer to tick "Looked at" (stored with name and time). Nothing is approved automatically.
- `qc-report.md` and `qc-report.json` go into the production package with the run time, app version (git hash), and counts.

### 3.2 New checks

| id | Name (UI) | Level | Rule |
|---|---|---|---|
| `rendered_clean` | No code or symbols on the page | fix | render each student item to HTML (the exporter in 3.3), take the visible text, fail on `**`, `##`, `\|---`, `$$`, `\(`, `\frac`, backticks, `{{`, `<`/`>` tags, `[text](` leftovers, emoji |
| `images_load` | Every picture is there | fix | every image reference resolves to a file inside the package; each has alt text; each ≤ 300 KB (compress SVG/PNG) |
| `title_match` | Title fits the content | check | ≥ 1 content word of the title appears in the first 300 words; plus a question in the week review: "Does the content match the title?" |
| `other_module` | Nothing from another module | fix | (a) text mentions another course title or module number from the local course list; (b) 8-word sequences shared with another local course's items above 5%; (c) any video, figure or asset file whose path is outside this course's folder |
| `source_module` | Sources belong to this module | check | at admission (G0): a source whose file name or title names a different module number than the course is flagged before use |
| `regulation_year` | Laws and data are current | check | list every regulation (UU, PP, Perpres, Permen, POJK, Perda, KBLI, SNI, ISO …) and every statistic with a year; the lecturer confirms each as current or replaces it; statistics older than 5 years are flagged. No web lookup (AGENTS.md): this is a lecturer confirmation list |
| `chart_sanity` | Charts are drawn right | fix | bars start at zero; parts of a whole add up to 100% (±1); labels and values same count; units shown |
| `no_screenshots` | Pictures explain something | check | a picture admitted from a book or web page needs a caption that says what it shows |
| `invented_label` | Made-up examples read naturally | fix | no "fiktif", "fictional", "hipotetis", "hypothetical" in student text (the prompt forbids it since `437f0d3`, nothing enforces it; Module 6 has 25 in its readings). Store the fact that an example is invented as metadata on the item (AGENTS.md: provenance is machine metadata) |

### 3.3 LMS-ready student package
- For every student item write **HTML** next to the Markdown: `week-01/01_reading-<slug>.html` (one self-contained page; inline CSS with readable defaults: 18 px text, 1.6 line height, left-aligned, max 72 characters per line; figures as relative `<img>` with alt and caption; tables as real tables; formulas as plain Unicode lines from brief 02). Keep the Markdown in the lecturer package for editing.
- Use the same Markdown renderer for the app preview and the export so what the lecturer approves is what students see.
- An `index.html` per week listing the items in the fixed order (brief 07) with minutes.
- **No LMS import package** (D4 skipped). Whoever builds the course in the LMS copies from two places: the student pages, and readable lecturer copies of everything shown later or hidden from students:
  - `quiz-answer-key.md` per week: key, explanation, per-option student feedback and "Baca lagi" heading (brief 04);
  - `poll-after-vote.md` per week: the reveal texts and the after-vote note under "Tampilkan setelah peserta memilih" (brief 06);
  - `<part>-marking-guide.md` for the final: the marking guide rendered from the grading spec, with the grader instruction block (brief 05);
  - the forum's `replyPrompt` is printed on the student page itself (brief 06).
  Structured data (quiz feedback, poll reveals, grading spec) stays in the course document; no extra machine files.
- Video in the student package: the MP4 only (burned-in subtitles). Caption files go to production (brief 03 §3.2).
- README in every zip: what each folder is for, who may see it.

### 3.4 Package allowlists (AGENTS.md: role-specific allowlists)
Write the allowlist per package as code (file patterns per role) and test it: student = rendered pages, figures, MP4;
lecturer = everything students see plus guides, answer keys, after-vote texts, marking guides and notes; production =
storyboards, caption files, `course.json`, QC report. Extend the student leak scan to the new lecturer-only headings
("Tampilkan setelah peserta memilih", "Baca lagi", "Panduan penilaian").

## 4. Keep

The leak scan on the student package, the separate lecturer package, the production package with `course.json`, the
existing checks and their plain-language names.

## 5. Acceptance criteria

On the local test course after briefs 01–07:
1. `runQc` runs in under 10 seconds on 7 weeks and lists every check from briefs 01–07 and 3.2.
2. A planted defect for each new check (a `$$` formula, a missing image, a wrong title, a sentence copied from a Module 6 item, a "KBLI 2015" mention, a bar chart not starting at zero) is caught; removing it clears the row.
3. The Deliver step blocks export while a "Fix this" row is open.
4. The student zip has an HTML page per item; opening three random pages offline shows no Markdown symbols and every image loads; `rendered_clean` passes.
5. The lecturer zip contains the answer keys with feedback, the after-vote texts and the marking guide; the student zip contains none of them (leak scan passes, including the new headings); there is no fourth zip.
6. `qc-report.md` is in the production zip.
7. `npm run typecheck` passes.

## 6. How to verify

No paid calls. Plant the six defects in a copy of the test course, run the gate, paste the QC table into the report,
then remove them and show the clean run. Unzip the student package and open pages in a browser at 1366 × 768.

## 7. Out of scope

Immersive reader images, video cut-off in the player, slow image loading on weak networks (platform: brief 09). LMS
import formats (D4 skipped). Any check or rewrite of EIL app files (fixed inputs): `other_module` and `rendered_clean`
skip them; the app guide around them is checked as usual.

## 8. Related gap, not part of this brief: local → hosted transfer

The user plans to build the next module locally and move it to the hosted app later. Today there is no transfer path:
`course.json` stores absolute Windows paths (`roots`, `uploadRoot`, `source.root`), and `/api/courses/restore`
restores texts only. A separate brief should design a path-independent course bundle (course document + files with
relative paths + hashes) and an import on the hosted side. Do not add `RACIKILMU_S3_*` to the local `.env` to "sync":
that would write to the live bucket.
