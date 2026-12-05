# 04 Weekly quiz

Brief for one subagent. Read `00_README.md` and `01_LANGUAGE_AND_STYLE.md` first.

**Clusters:** K06 (quiz part), the quiz part of K01 · **Priority:** P1 · **Runs after:** 01, 07, 02

## 1. The problem in the students' words

Quiz scored 4.36 of 5, the second best feature, and students praised explanations shown right after submitting
(PT-1308, M10) and harder, applied questions (PT-1366, M11). So this brief **keeps the quiz design and fixes four gaps**.
75 actionable items mention Quiz: A1 and A5 (18 each), **F1 easy to guess 12**, **F3 needs explanations 8**,
**F2 ambiguous 4**, F7 not aligned with the material 3, F6 too heavy or memory-based 3.

Guessable because of patterns (F1; 14 students overall):
- "quiz mudah ditebak jawabannya karena pola jawaban sama tiap week" (PT-0439, M9)
- "pilihan yang salah pasti yang dramatis menolak dan lain lain" (PT-0214, M8)
- "jawaban mudah ditebak karena terlalu kontras pro dan kontra perbandingannya 1:4" (PT-0783, M11)
- "bagian "jodohkan" itu ada yang berurutan dari atas-bawah" (PT-0435, M9)
- "lebih ke menyesuaikan pattern daripada betul2 memahami case" (PT-0781, M11); also PT-0056, PT-0060, PT-0223, PT-0447, PT-0603, PT-0614, PT-0618

Explanations (F3):
- "hsrusnya diberikan alasan mengapa jawaban itu yang benar bukan hanya menunjukan mana yang benar" (PT-0620, M10)
- "kurang di jelaskan kenapa jawaban itu salah dan kenapa itu benar" (PT-1162, M11)
- "selesai kuis terdapat evaluasi di bagian mana yg masih lemah dan terdapat link yg bisa langsung menuju page materi" (PT-1230, M11)
- "kalau salah ada pembahasannya berupa teks/video" (PT-1207, M9)

Wording and alignment (F2, F7, F6):
- "Bahasa yg digunakan terlalu berputar putar (mbelibet), jadi inti pertanyaannya tidak jelas" (PT-0434, M9); "soalnya kurang jelas, kata katanya susah untuk dicerna" (PT-0607, M10)
- "kuis terlalu berpatokan dengan reading dan video misalnya pertanyaan dengan kalimat rujukan "berdasarkan video x" seharusnya quiz menguji kepahaman bukan hafalan" (PT-0785, M11)
- "Ada beberapa pembahasan yang belum tertera di reading" (PT-0792, M11)

Matching questions not scored when filled in (PT-0437, PT-0442, PT-0449, PT-0610) is a platform fault (brief 09).

Acceptance criteria from the feedback brief (§K06): correct-answer positions randomised and distractors plausible,
no answer pattern repeated across weeks; questions test application, never "berdasarkan video X"; every question has
an explanation for the right and the wrong answers.

## 2. What Modules 7–11 did, and what the app does today

Module 11 week 4 quiz (scripts): internal codes in the student file (ITEM-4.4, COMP-EHT-02, CPMK-3), stems such as
"dari aplikasi Lab Uji A-B (APP-W4) … Kohavi dkk.", matching items with the right side in order.

The app is already strong here:
- `server/quiz.ts:12` `QUALITY_RULES`: similar option length (≤ 1.4×), real misconceptions with a `why` per option, no "all of the above", scenario questions for medium/hard, explanation without option letters, numbers only from the materials, arithmetic shown.
- An independent reviewer re-solves every question without the key (`reviewQuestions`, `server/quiz.ts:61`).
- Checks in `shared/quiz.ts`: spread over A–D, true/false mix, difficulty mix, points, leak.

Gaps found in review:
1. **The same key pattern every week.** `balanceKeys` (`shared/quiz.ts:43`) moves the correct answers to a fixed `PATTERN = [2,0,3,1,1,3,0,2,3,2,1,0]` that restarts at question 1 for every quiz, so **every weekly quiz gets the same sequence C A D B B D A C …**. This is exactly PT-0439. (The Module 6 course, made before this function, shows A B C D A B C D in every week.)
2. **Students never get the explanations from the app's package.** `server/export.ts:15` `quizMd` writes the student quiz as Markdown without explanations; the per-option `why` is lecturer-only (`shared/course.ts:318`) and written for lecturers ("the misconception it tests").
3. **No rule against referring to a source item.** Nothing forbids "berdasarkan video …", "menurut bacaan …", "seperti di aplikasi …" or author names in stems.
4. **Material = reading + glossary only** (`weekMaterial`, `server/quiz.ts:132`). Fine for alignment, but questions are not tied to a heading, so no "go back to this part" link is possible.
5. No deterministic check for: correct option is the longest, the correct option is the only nuanced one (the "1:4 pro/contra" pattern), stem length, rote stems. Rule 1 asks the writer for similar lengths, but nothing measures it: in Module 6 the right answer is the longest option in **62%** of one-answer questions (33–88% per week; chance is 25%). Re-measure on a fresh quiz before deciding how strict the check is.

## 3. Changes to make

### 3.1 Key positions differ every week
- Replace the fixed pattern with a **seeded balanced shuffle**: seed = hash(course id + quiz id/week + version). Build a sequence with each letter used ⌊n/4⌋ or ⌈n/4⌉ times, no letter more than twice in a row, then place each correct answer.
- New check `pattern_repeat` (level `fix`): no two quizzes in the course share the same key sequence over their first 6 one-answer questions; no run of 3 identical letters.
- Matching (if brief 05 or a later version adds a `match` type): right-hand items always shuffled, and no item stays in its original row (check).

### 3.2 Feedback students see after submitting
- Add `feedback` to `QuizOption`: a student-facing sentence per option, written for the student ("Kurang tepat: … Yang benar memperhitungkan …"), separate from the lecturer `why`.
- Add `materialRef` to `Question`: the exact `##` heading of this week's reading (or glossary term) where the idea is explained. The writer must pick from the list of headings it is given; the server validates it.
- The question `explanation` stays (why the right answer is right, with arithmetic).
- Export (D4 skipped: no import format): the lecturer package's `quiz-answer-key.md` gets, per question, the key, the explanation, each option's student `feedback` and "Baca lagi: <heading>", laid out so whoever enters the quiz into the LMS can paste the feedback into each option's feedback field. The student zip keeps the printable copy with no answers (leak scan unchanged).

### 3.3 Stem rules
Add to `QUALITY_RULES` (and enforce with checks):
- Never refer to where something was taught: no "berdasarkan video/bacaan/aplikasi/reading/modul", no author names or "dkk.", no item titles. The question must stand alone.
- Stem ≤ 45 words for easy, ≤ 90 words for scenario questions (the scenario in 2–3 short sentences, then the question on its own line).
- One question per stem; no double negatives; key words of the question in plain Indonesian (style layer from brief 01).
- Options: no option may be the only "balanced/nuanced" one; if one option says "tergantung / sebaiknya mempertimbangkan / namun", at least one wrong option has the same tone.

New deterministic checks (`shared/quiz.ts` `quizChecks`):

| id | Name (UI) | Level | Rule |
|---|---|---|---|
| `refs` | Questions stand alone | fix | stem matches `/\b(berdasarkan|menurut|seperti (di|dalam)) (video|bacaan|reading|modul|aplikasi|materi)\b|\bdkk\.|\bet al\./i` |
| `longest` | Right answer is not the longest | check | correct option is the longest in > 40% of one-answer questions |
| `nuance` | Right answer does not stand out | check | correct option is the only one with hedge words in > 30% of questions |
| `stem_length` | Questions are short | check | limits above |
| `feedback` | Every option has feedback | fix | every option has `feedback`, every question has `materialRef` that exists |
| `pattern_repeat` | Answer pattern changes every week | fix | see 3.1 |

### 3.4 Review step
Extend the independent reviewer prompt: also answer "Could a student pick the right answer without the materials, from wording alone? yes/no + why". A "yes" becomes a note on the question.

## 4. Keep

The eight quality rules, the independent re-solve, the difficulty mix the lecturer sets, the lecturer edit lock
(`edited`), English business terms only where the course term list keeps them.

## 5. Acceptance criteria

On the weekly quizzes of weeks 1–3 of the local test course:
1. Key sequences differ between all three weeks; letter counts balanced (±1); no run of 3.
2. `refs` finds 0 stems; `feedback` passes (every option has student feedback, every question has a valid `materialRef`).
3. `longest` and `nuance` within limits.
4. The lecturer package's answer key shows, per option, the student feedback and the "Baca lagi" heading; the student zip has only the printable copy with no answers; the leak check still passes.
5. Re-generating one question keeps the other questions and their positions (lecturer edits kept).
6. `npm run typecheck` passes.

## 6. How to verify

Text calls only. Generate quizzes for weeks 1–3 before and after; print the key sequences and the check table for
both in the report. Open the lecturer answer key and confirm feedback and "Baca lagi" are present for every option.

## 7. Out of scope

Platform scoring of matching/drop-down items, double-click to open, lag (PT-0437, PT-0441, PT-0449): brief 09. Showing
the after-quiz review page and links: platform; the app only supplies the text. LMS import formats (D4 skipped).
