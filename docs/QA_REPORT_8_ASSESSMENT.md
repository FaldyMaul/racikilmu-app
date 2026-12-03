# QA report 8: quizzes and the final assessment, editable and checked (2026-12-03)

## What the lecturer asked
- **Editing.** Quizzes in step 7 could not be edited.
- **Notes before generating.** Before the AI writes a quiz or a final part, the lecturer wants to add notes and tips, as in other steps.
- **Size and difficulty.** The lecturer wants to set the number of questions and the weight of each difficulty level.
- **Quality.** Questions and options should follow guide `05_1_QUIZ_REVIEW_ANSWER_REFINEMENT.md`, so the correct answer cannot be guessed.
- **Final assessment.** It should follow the same logic and look like the week 8 outputs of Modules 7-11. Choosing two parts showed only one.

## Why only one final part showed
On the live Musical Theatre course both chosen parts had been created: the case study (15 points, 3,831 characters) and the enrichment assessment (15 points, 2,300 characters). The step 7 page showed one part at a time, behind small switch chips, so the second looked missing.

Now every chosen part is on the page, one card after another, with a sticky jump bar at the top. Each card has its own state, create, edit and approve.

## What changed

### Weekly quizzes
- **"Write the quiz…" window**:
  - number of questions (3-40), difficulty mix and question types, each as shares in % with the resulting counts;
  - "use for every week";
  - notes and tips with examples;
  - what happens and what it costs.
- **Quality rules from guide 05_1**, written for any subject:
  - **Length:** similar option length (at most 1.4 times), and the correct answer not the longest.
  - **Wrong options:** each one is a real misconception, with a "why" for the lecturer.
  - **No give-aways:** no "all of the above" and no giveaway absolutes.
  - **Question style:** situations instead of definitions for medium and hard questions; explanations without option letters.
  - **Keys:** spread over A-D, and true/false about half false.
- **Independent check**: a second AI call solves every question without the key. Questions where it chooses differently are flagged.
- **Every question is editable**:
  - question, type, level, competency part, options, correct answer(s), reasons and explanation;
  - live hints while editing: "correct answer is the longest", length ratio.
- **Question tools**:
  - add an empty question, or one written by the AI (with a note);
  - "Rewrite with AI" (with a note);
  - delete, with a second click to confirm;
  - "Improve N flagged questions" (questions the lecturer edited are kept);
  - "Check every answer" again after edits.
- **Approved quizzes stay editable**: an edit sends the quiz back to "Read & approve". Checks run in the page with the current rules, so quizzes approved earlier show the new flags.

### Final assessment
- **Shaped after week 8 of Modules 7-11**: every part has a **student brief** and a separate **lecturer guide**, which goes into the lecturer package only.
  - **Case study:** instructions, how to answer, the case with data, questions with sub-questions and points, marks. The guide has key concepts, model answers with calculations and points, what an excellent answer adds, common mistakes and marking notes. It uses a real case from the references when one fits.
  - **Capstone:** tasks and milestones, deliverables, rules. The guide has what a strong project shows, pitfalls, defence questions and moderation notes.
  - **Spoken interview:** the student brief, plus an examiner's pack with role and setting, opening question, a question bank with probes, strong-answer signs, red flags, timing and scoring.
  - **Enrichment:** a stretch task, or an **auto-marked online quiz**. The quiz uses the same writer, independent check and question editor as the weekly quizzes.
- **"Create…" window per part**: format chips (or your own format), notes and tips with examples, and the quiz size and difficulty for an online quiz. Parts know about each other (for example an interview about the capstone).
- **Everything is editable**: student brief and lecturer guide as Markdown, the rubric as a table (criteria, weights, 4 levels), and the questions.
- **Checks per part**:
  - rubric weights add up to 100% (must be fixed before approving);
  - the lecturer guide is there;
  - the student brief holds no answers (must be fixed);
  - the case-study question points add up;
  - plus all quiz checks for an online quiz.
- **One failing part no longer stops the others** when several are created at once.

### Code
| File | What it holds |
|---|---|
| `shared/quiz.ts` | settings, counts, checks, key spreading, final-part checks |
| `server/quiz.ts` | AI writer, independent review, rewrite, improve |
| `server/final.ts` | the shapes for the four kinds of final part |
| `server/index.ts` | the question routes under `/questions/:bank` (`w3` or `final-<kind>`) |
| `src/pages/course/QuizEditor.tsx`, `FinalAssessment.tsx` | the screens |
| `server/export.ts` | lecturer guide and answer keys with reasons, in the lecturer package only |

## How it was tested
Tested on a disposable copy of Startup Finance (production build, headless browser), with 13 AI calls and US$0.02 in total.

**Before any AI call**, the new checks were run on the 70 existing Startup Finance quiz questions (weeks 1-7):
- 7 weeks flagged for options of very different length. For example, a correct answer of 140 characters against wrong ones of 80-94.
- 7 weeks: no reasons for the wrong options.
- 4 weeks: all true/false statements had the same answer.
- 2 weeks: the correct answer is usually the longest.

**Click-through results:**
- **Final parts on the page:** all 4 chosen parts shown at once, with 4 in the jump bar. Old parts are flagged "lecturer guide missing".
- **Week 2 quiz written again** with 12 questions at 30/40/30 and a note:
  - 4 easy, 4 medium, 4 hard (asked 4/5/3; the check allows 1 off);
  - keys A2 B2 C2 D2;
  - every wrong option has its misconception;
  - the correct answer clearly longest in only 1 of 8 one-answer questions;
  - the independent check agreed on all 12.
- **Question tools:**
  - a hand edit was saved and marked "edited by you";
  - the AI added a 13th question (hard, about credit sales) with its own check;
  - "Improve" rewrote the flagged question and kept the edited one;
  - delete with confirmation worked.
- **Case study created again:**
  - 5,352-character brief, 6,052-character lecturer guide, rubric with 5 criteria adding up to 100%;
  - question points 2 + 2 + 1 = 5, and all checks passed;
  - the guide's calculations were checked by hand: current ratio 1.78×, quick ratio 1.56×, runway 3 months.
- **Enrichment as an online quiz:** 10 questions, all checked independently.

**Found and fixed during QA:**
- The headings of an Indonesian case study were in English. They are now in the course language: Petunjuk, Cara menjawab, Kasus, Pertanyaan 1: … (1,5 poin), Rekap nilai, Panduan Dosen.
- Both true/false answers were "true". The writer now asks for about half false, and "Improve" turns one around when they are all the same. It turned TT into TF, and the review agreed.

## Open
- **The question-type mix is asked for, not enforced.** The AI wrote 8/2/2 when 7/3/2 was asked; the difficulty mix is checked within ±1.
- **No matching questions yet.** Guide 05_1 also has matching items; they need their own editor and export.
- **The independent check is an AI too.** Its disagreements are shown as "look at this", never as an automatic change of the key.
- **Live courses keep their current parts and quizzes.** A part created before this change shows "lecturer guide missing" until it is created again or the guide is written by hand.
