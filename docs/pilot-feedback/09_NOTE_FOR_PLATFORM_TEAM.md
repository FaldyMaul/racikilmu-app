# Note for the e-Journey platform team: what the November pilot asks of the platform

From the RacikIlmu course team, 7 December 2026. Source: the student pilot of 21–22 November 2026 (Modules 7–11,
1,031 open answers). Students are cited by item number only (PT-xxxx); no names.

The course team has changed how it builds courses (shorter readings with pictures, English videos with better
Indonesian subtitles, quizzes with feedback per option, final assessments answered on the web). Some of what students
asked for can only be done in the platform. This note lists those needs, most urgent first, and says what the course
team now delivers for each.

## 1. Faults to fix first (122 comments from 71 students)

| What students hit | Comments | Examples |
|---|---|---|
| Answers not saved, not detected, or failed to submit | 50 | PT-0205, PT-0210, PT-0236, PT-0361, PT-0375, PT-0429, PT-0430 |
| Navigation and screens hard to follow | 37 | PT-0020, PT-0076, PT-0106, PT-0142, PT-0204, PT-0293, PT-0343 |
| Video does not play, buffers, or fails in Safe Exam Browser | 28 | PT-0034, PT-0356, PT-0360, PT-0393, PT-0395, PT-0409, PT-0595 |
| Lag when typing or scrolling | 16 | PT-0099, PT-0106, PT-0256, PT-0293, PT-0851, PT-0868, PT-0922 |
| Login and first access | 11 | PT-0561, PT-0702, PT-0703, PT-0923, PT-0938, PT-0942, PT-0956 |
| Network | 8 | PT-0356, PT-0547, PT-0860, PT-0928, PT-0948, PT-0962, PT-1030 |

Most of these got better on Day 2, except slow video loading. Module 9 had the most (51 comments). Lost answers
matter most: a student who loses an answer loses trust in the whole course.

## 2. Features the courses need

| # | Need | Why (student comments) | What the course team delivers |
|---|---|---|---|
| 1 | **Quiz:** show the explanation and the feedback for the chosen option right after submitting; link a wrong answer to the material to read again; matching questions always scored and fully visible | PT-1162, PT-1230, PT-0620; praise PT-1308; matching faults PT-0437, PT-0442, PT-0449, PT-0610 | `week-NN/quiz-answer-key.md` in the lecturer package: per question the key, the explanation, feedback for every option and a "Baca lagi" heading to link. The platform may shuffle options. |
| 2 | **AI essay grading:** score by meaning in any order; accept synonyms and equal number forms (Rp1,5 juta = Rp1.500.000); give a score and a reason per part; never reward a list of key words | 34 students (PT-0889, PT-0896, PT-0997, PT-0324, PT-0542) | `week-08/<part>-marking-guide.md`: for each sub-question the ideas to look for with accepted wordings, number forms with a tolerance, part credit, what earns nothing, sample answers at each level, a feedback sentence per idea, and a block of instructions for a person or an AI grader. Each guide is tested in the course tool with six blind answers per sub-question (worded differently, key words only, off-topic, partly right), and tested again after any edit. |
| 3 | **Final assessment on the web:** one labelled field per sub-question (1a, 1b) with its instruction beside it; a file upload only when the product is a file | PT-0530, PT-0531, PT-0353; praise PT-1271 | The final brief names each field ("Jawaban 1a") and says where to answer. It asks for a file only when the lecturer chose a file hand-in. |
| 4 | **Poll:** a real click poll with a short reason field, results as percentages, and the discussion of each option shown only after voting | 26 students (PT-0675, PT-0280, PT-0503, PT-0498) | The student page has the situation, the options and the reason prompt. `week-NN/<item>-poll-after-vote.md` in the lecturer package holds what to show after the vote, under "Tampilkan setelah peserta memilih". |
| 5 | **Hide others' answers** in polls and forums until the student has posted | 15 students (PT-0519, PT-0852, PT-0290) | A platform setting only. |
| 6 | **Forum:** the reply instruction next to the reply box; optional minimum words; optional anonymous posts; optional "best answer" vote | PT-0514, PT-0687, PT-0680, PT-0525 | The reply instruction is printed at the end of the forum page, ready to copy next to the reply box. |
| 7 | **Reading display:** font size control, line spacing, left alignment (no full justify), a highlight tool, the accessibility menu on the main page (images do not load in the immersive reader) | PT-0560, PT-0388, PT-1161, PT-1263 | Every student item is a self-contained web page (18 px text, 1.6 line height, left aligned, at most 72 characters per line, real tables, pictures with alt text and captions). The package opens at `index.html`. |
| 8 | **Pictures that load on weak networks** | PT-0154, PT-0155, PT-0557, PT-0993 | Pictures are small SVG or PNG files (checked at 300 KB or less) with alt text, next to the page that uses them. |
| 9 | **Video:** starts fast, plays in Safe Exam Browser, not cropped by the player, no second caption track over the subtitles in the picture | PT-0420, PT-0423 (cut off); doubled captions PT-0185, PT-0198 | One MP4 per video with Indonesian subtitles burned in near the bottom edge of the picture. Please make the player's control bar hide while the video plays, or sit below the picture, so it does not cover them. No caption file goes to students (the production package keeps `.vtt`/`.srt` for accessibility needs). Please do not add an automatic caption track. |
| 10 | **Study aids:** flashcards before the quiz, a progress tracker, deadlines and reminders, points, an AI mentor for questions about the material | 27 students (PT-1068, PT-1129, PT-1171) | Each teaching week has a short glossary (6–10 terms, Indonesian term with its English term and a one-line meaning) written so each entry can become a flashcard. |
| 11 | **Know where you are:** week colours or markers | PT-1084 | Each week has an index page and a "Pengantar minggu" item first; the course has a start page. |

## 3. The interactive apps (EIL) stay as they are

The interactive apps were the favourite feature (4.44 of 5, chosen by 124 of 255 responses). They are fixed inputs to
the course: **no change is requested from the app team.** Student comments about them (no back button, narrow
screen, no practice run, a lot of text at the start, intimidating code) are answered in the guide the course team
writes around each app: how to return to the week page, the browser zoom tip, numbered steps with the app's own button
names, and where to work and hand in.

## 4. What to check on the platform side with the next module

1. Answers save and submit for every item type, including on a weak connection and in Safe Exam Browser.
2. After a quiz, each option's feedback and the explanation appear, and the "Baca lagi" link opens the right page.
3. A final assessment shows one field per sub-question, and the AI grader uses the marking guide's instruction block.
4. A student page from the package looks the same in the platform as when opened on its own (no `##`, `**` or code
   symbols, pictures load, tables are tables).
5. Videos show only the burned-in subtitles, and the control bar does not cover them while playing.

Questions about the files: the course team (RacikIlmu). This note asks nothing of the EIL app team.
