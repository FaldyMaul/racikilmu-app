# 05 Final assessment (week 8)

Brief for one subagent. Read `00_README.md`, `01_LANGUAGE_AND_STYLE.md` and `04_WEEKLY_QUIZ.md` first.

**Clusters:** K06 (final part), K05 (final part), B1/B3 for week 8 · **Priority:** P1 · **Runs after:** 04

## 1. The problem in the students' words

Final assessment ("Grand Assessment") scored 4.07 of 5. 102 actionable items mention it, more problems than any
feature except Reading and Video. Codes: **F4 keyword-bound AI grading 35**, **B1 not enough time 20**, A5 18,
**F5 separate or duplicate files 17**, A3 14, A1 12, **E1 unclear instructions 12**, H1 11, B3 10, **F6 too heavy 10**.

AI essay grading matches words, not meaning (F4: 34 students, 52 items, mostly Modules 11 and 7):
- "koreksi ai tidak dapat mengindentikasi makna atau pun sinonim dari keyword yang diberi sehingga banyak jawaban yang benar menjadi salah" (PT-0889, M11)
- "menggunakan kata "miring" sedangkan di sistem kata kuncinya "menceng", kemudian menggunakan "4-6 kpi" sedangkan sistem menggunakan kata kunci "4 sampai 6 kpi"" (PT-0896, M11)
- "format angka saya sudah mengikuti format angka soal namun disalahkan dan format jawaban dari kunci jawabannya ini berbeda" (PT-0997, M11)
- "dinilai oleh AI yang hanya mempunyai 1 kalimat jawaban dan kata kunci yang mungkin salah di taruh di kunci jawaban" (PT-0118, M7)
- "perbedaan imbuhan atau kurang sedikit kata, tetap terdeteksi salah" (PT-0116, M7)
- "AI hanya membaca sesuai urutan" (PT-0324, M8); "ai bisa diakalin dengan kata" (PT-0542, M9)
- "Perlu penjelasan tambahan salahnya dibagian mana" (PT-0892, M11)
- also PT-0051, PT-0107, PT-0110, PT-0113, PT-0874, PT-0878, PT-0879, PT-0880, PT-0883, PT-0885, PT-0886, PT-0894, PT-0901, PT-1056

Separate files and duplicates (F5):
- "Word dan canvas sama saja isinya … jadi bingung untuk apa dibuat 2 file" (PT-0338, M8); also PT-0320, PT-0334, PT-0336, PT-0337, PT-0342
- "pengerjaan final assesment tidak perlu menggunakan aplikasi lain seperti microsoft word dan tidak perlu mengupload pdf lagi" (PT-0530, M9); also PT-0529, PT-0533, PT-0545, PT-0698, PT-0704, PT-0710
- Praise for the web version: "final assesment tidak perlu menggunakan aplikasi lain juga sudah diperbaiki" (PT-1271, M11)

Where to write and what to produce (E1, E2, E3):
- "tidak ada kolom untuk menulisakan jawabannya … di soal ada sub soal itu bisa diberi misal 3a, 3b lalu kolom jawabannya juga diberi 3a,3b" (PT-0531, M9)
- "disuruh membuat blueprint dll namun tidak disediakan template dan harus membuka kembali bagian guideline" (PT-0711, M10)
- "instruksi berada di kanan jadi tidak terbaca pertama kali" (PT-0353, M8); "kurang mudah diikuti "at a glance"" (PT-0326, M8)
- "bisa ditambahkan contoh pengisiannya lagi" (PT-0544, M9)

Too heavy or memory-based (F6, B1):
- "Assessment nya lebih ke hafalan sesi sesi sebelumnya yang kadang malah menyuruh mengingat video" (PT-0902, M11)
- "cukup sulit karena banyak dan panjang pertanyaan dan ceritanya" (PT-0706, M10); "harus merecall materi … cukup banyak 8 soal" (PT-0705, M10)
- time: PT-0325, PT-0330, PT-0335, PT-1049 (the compressed pilot made this worse; read B1 with that in mind)

Acceptance criteria from the feedback brief (§K06, §K05): essay keys list concepts and accepted synonyms, not one
answer sentence; equivalent number formats accepted ("4–6" and "4 sampai 6"); essay scores come with a reason per
part; the final is done in one place with one file; every task has purpose, numbered steps, output form with an
example, and criteria; instructions sit next to the answer field.

## 2. What Modules 7–11 did, and what the app does today

Modules 7–11 used four final kinds: enrichment with AI-graded essays (M7, M11; the M11 keys were one "Answer Model"
text per question in `enrichment_data_m11_*.py`), a capstone with a Word file plus a Canvas form (M8), and case
studies answered in Word (M9, M10).

**How many week-8 parts each module used (re-check for D5, from each `weeks/week_08/00_WEEK_08_OVERVIEW_AND_MANIFEST.md`):**

| Module | Parts selected | Points | Unselected parts |
|---|---|---|---|
| 7 | Enrichment (100-question diagnostic, 90 min) | 30 | archived (`unselected_branches_archive/`) |
| 8 | Capstone project | 30 | — |
| 9 | Case study + spoken interview | 30 together | — |
| 10 | Case study only (135 min) | 30 | — |
| 11 | Enrichment only (90 min) | 30 | capstone, case study, spoken interview archived |

So the practice was **one part carrying all 30 points** (two in Module 9). The app's standard plan
(`STANDARD_PLAN`, `server/pipeline.ts:81`) lists all four kinds with 15/5/5/5 points, and every new course switches
all four on, so week 8 starts with four tasks: the "too many features piled up in week 8" complaint (PT-0133, M8).

The app (`server/final.ts`):
- `SHAPE.case_study` student brief already has "How to answer" with an example pattern, a case with a table, questions with "Case context" and sub-questions (a)/(b) with points. Good.
- The lecturer guide is **prose**: "Key concepts that must appear", "Ideal answer" (one model answer of 3–6 sentences), "What an excellent answer adds", common mistakes. **No accepted synonyms, no equivalent number forms, no partial-credit rules, no structured data an AI grader can use.** This is the shape that produced keyword grading.
- `SHAPE.capstone_project` asks for "files, length or slide count, template": nothing stops two overlapping files.
- `FINAL_DEFAULTS` (`server/pipeline.ts:177`) and `server/index.ts:226`: **all four parts are selected for every new course** (capstone 15, spoken 5, case 5, enrichment 5 points).
- `finalChecks` (`shared/quiz.ts:163`): rubric = 100%, guide present, leak, points add up. No check for length, time, files or answer slots.

## 3. Changes to make

### 3.1 A grading spec per sub-question (structured, for people and for the AI grader)
Add to `FinalBranch` a `grading` array, written together with the guide and stored as data:

```ts
interface GradingPart {
  ref: string;                 // "1a", "1b", "2a" … matches the label of the answer field
  points: number;
  concepts: {                  // what earns marks: meaning, not words
    id: string; meaning: string;           // one plain sentence of the idea
    accepted: string[];                    // 4–8 ways students may say it (synonyms, everyday words, English term)
    points: number; required: boolean;
  }[];
  numbers?: { label: string; value: number; tolerance: number; unit?: string; acceptedForms: string[] }[]; // "4–6", "4 sampai 6", "empat hingga enam", "Rp12,5 juta", "12.500.000"
  partialCredit: string;       // how to give part marks in plain words
  notCredit: string[];         // listing key words without explaining them, copying the case text, …
  examples: { answer: string; score: number; why: string }[]; // full, partial and weak sample answers
  feedback: { conceptId: string; ifMissing: string }[];         // the sentence the student sees when an idea is missing
}
```

- Writer prompt rules: credit meaning in any order and any wording; accept equivalent number forms and rounding within the tolerance; keyword lists without reasoning earn no marks; every concept is something taught in weeks 1–7 (name the week in the lecturer guide, never in the student brief).
- The lecturer guide Markdown is rendered **from** this data (so the two cannot disagree), plus "What an excellent answer adds".
- Export (D4 skipped: no import format): the lecturer package gets `<part>-marking-guide.md`, rendered from the spec: per sub-question the ideas that earn marks with their accepted phrasings, accepted number forms, part-credit rule, sample answers with scores, the feedback sentence per missing idea, and a short block of plain instructions that can be pasted into any AI grader or given to a human marker (score by meaning, any order, a score and a one-sentence reason per part, never reward keyword lists). The spec itself stays in the course document.

### 3.2 Test the grading spec before release (text calls only)
New button "Test the marking" on the final step:
1. For each sub-question, generate six test answers: correct in other words; correct with synonyms and a different number format; correct but in a different order; partly correct; wrong but stuffed with key words; off-topic.
2. Grade them with the spec (one LLM call per part, temperature 0).
3. Show a table: expected band vs given score. Check `marking_test` (level `fix`): the three correct variants score ≥ 80% of the part points; keyword-stuffed ≤ 30%; off-topic 0; partly correct in between.
The lecturer can edit `accepted`, `numbers` or `examples` and re-run.

### 3.3 One place, one file, answer fields
- Default hand-in for every kind: **answers written on the web in labelled fields** ("Jawaban 1a", "Jawaban 1b"). A file upload only when the product itself is a file (a pitch deck, a spreadsheet), and then exactly one file per milestone.
- Student brief: each sub-question ends with its own answer field line: `**Jawaban 1a** (≈ 80–120 kata): …`, so the instruction sits next to the field (PT-0531, PT-0353).
- Capstone: add an answer template (headings and prompts to fill, with a one-line example under each) as part of the brief (PT-0711, PT-0544).
- Check `one_place` (fix): no milestone asks for two files; no "kerjakan di Word" / "unggah PDF" unless the lecturer turned on file hand-in; check `answer_fields`: every sub-question has a labelled field.

### 3.4 Lighter and applied
- Case text ≤ 250 words, data in one small table; 2–3 questions, each with at most 2 sub-questions; open-book stated in the instructions.
- No question asks students to recall a specific video, reading or app ("seperti di video …"): reuse the `refs` check from brief 04.
- Each sub-question gets `minutes` (estimate); check `time_fits` (check): total ≤ the time allowed in the instructions.
### 3.5 Week 8 parts: none pre-selected (D5, checked)
- New courses start with **no final part selected** (`server/index.ts:226`: `selected: false`). The outline step asks the lecturer to pick one part (at most two) before it can plan week 8; the Blueprint or Final step says "Modules 7–11 each used one main part worth all 30 points".
- When one part is selected it gets the whole final weight (`profile.finalPct`, 30 by default); with two, the lecturer sets the split. Check `final_points` (fix): selected parts add up to the final weight.
- Update `STANDARD_PLAN` (`server/pipeline.ts:81`) so the outline writer is told "one main final part worth 30 points (rarely two)", not four fixed parts.
- Existing courses keep their selection (no silent change).

## 4. Keep

The "How to answer" pattern with an example, case context per question, the rubric with four levels, the leak check,
the lecturer's choice of final kind and points, the quiz-format final (it reuses brief 04).

## 5. Acceptance criteria

On a fresh case study and a capstone for the local test course:
1. Every sub-question has a `GradingPart` with ≥ 2 concepts, each with ≥ 4 accepted phrasings; every number answer has ≥ 3 accepted forms and a tolerance.
2. `marking_test` passes for every sub-question (correct paraphrase ≥ 80%, keyword stuffing ≤ 30%, off-topic 0).
3. The lecturer guide is generated from the spec and agrees with it.
4. `one_place` and `answer_fields` pass; the capstone brief contains a fill-in template.
5. Case ≤ 250 words, ≤ 3 questions; `time_fits` passes.
6. A new course starts with no final part selected; the outline cannot plan week 8 until one is picked; a single selected part carries 30 points; `final_points` passes; an existing course's selection is unchanged.
7. The marking guide is in the lecturer package and never in the student package (leak check covers it).
8. `npm run typecheck` passes.

## 6. How to verify

Text calls only. Put the `marking_test` table for one sub-question (six answers, scores, reasons) and the before/after
lecturer guide for that sub-question in the report.

## 7. Out of scope

The e-Journey grader engine, showing scores and per-part reasons to students, upload and submit failures (PT-0972):
brief 09. The app supplies the marking guide and the test evidence; whoever runs the grader decides how to use them.
LMS import formats (D4 skipped).

## 8. Open for the lecturer (not a new decision)

Whether high-stakes essays are marked by the lecturer rather than an AI grader (students asked for it: PT-0542); the
marking guide works for both.
