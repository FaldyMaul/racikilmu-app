# 09 Hand-off: what the e-Journey platform team owns (and why the EIL apps stay as they are)

Not a coding brief for RacikIlmu Studio. The user can forward section 1 to the platform team as is, or a subagent
can turn it into a short note. **No code changes in `racikilmu-app` from this file.** No import formats are built
(D4 skipped): the platform team gets the needs; the app's side is the readable student pages and lecturer copies
from briefs 03–08.

## 1. e-Journey platform (LMS)

### 1.1 Platform faults (sheet "Platform (di luar cakupan)": 122 items from 71 students)

| Code | Problem | Items | Example item_ids |
|---|---|---|---|
| X4 | Answers not saved, not detected, or failed to submit | 50 | PT-0205, PT-0210, PT-0236, PT-0361, PT-0375, PT-0429, PT-0430 |
| X5 | LMS navigation and interface | 37 | PT-0020, PT-0076, PT-0106, PT-0142, PT-0204, PT-0293, PT-0343 |
| X3 | Video does not play, buffers, or fails in Safe Exam Browser | 28 | PT-0034, PT-0356, PT-0360, PT-0393, PT-0395, PT-0409, PT-0595 |
| X6 | Lag when typing or scrolling | 16 | PT-0099, PT-0106, PT-0256, PT-0293, PT-0851, PT-0868, PT-0922 |
| X1 | Login and first access | 11 | PT-0561, PT-0702, PT-0703, PT-0923, PT-0938, PT-0942, PT-0956 |
| X2 | Network | 8 | PT-0356, PT-0547, PT-0860, PT-0928, PT-0948, PT-0962, PT-1030 |

Most improved on Day 2, except slow video loading. Module 9 had the most (51 items).

### 1.2 Features the curriculum needs from the platform

| Need | Evidence | What RacikIlmu Studio provides |
|---|---|---|
| Native click poll with a short reason field, results as percentages, per-option discussion shown after voting | G1: 26 students (PT-0675, PT-0280, PT-0503, PT-0498) | student poll page plus `poll-after-vote.md` in the lecturer package (brief 06) |
| Others' poll and forum answers hidden until the student has posted | G2: 15 students (PT-0519, PT-0852, PT-0290) | — (a platform setting) |
| Forum: reply prompt next to the reply box; optional minimum words; optional anonymous mode; optional "best answer" vote | G3 (PT-0514, PT-0687, PT-0680, PT-0525) | the reply prompt printed separately at the end of the forum page (brief 06) |
| Quiz: show the explanation and the per-option feedback right after submitting; link a missed question to the material page; matching items always scored and fully visible | F3 (PT-1162, PT-1230, PT-0620); praise PT-1308; matching faults PT-0437, PT-0442, PT-0449, PT-0610 | per-option feedback and "Baca lagi" heading in the lecturer answer key (brief 04) |
| AI essay grader: score by meaning, any order, accept synonyms and equivalent number forms, give a score and a reason per part, never reward keyword lists | F4: 34 students (PT-0889, PT-0896, PT-0997, PT-0324, PT-0542) | the marking guide with accepted phrasings, number forms, sample answers and a grader instruction block, plus the marking-test evidence (brief 05) |
| Final assessment answered on the web in labelled fields (1a, 1b) with the instruction beside each field; one upload only when the product is a file | F5, E2 (PT-0530, PT-0531, PT-0353); praise PT-1271 | answer-field labels and per-field instructions in the brief (brief 05) |
| Reading display: font size control, line spacing, left alignment (no full justify), highlight tool, accessibility menu on the main page (not only the immersive reader, where images do not load) | C5 (PT-0560, PT-0388, PT-1161, PT-1263) | HTML pages with readable defaults (brief 08) |
| Images that load on weak networks | PT-0154, PT-0155, PT-0557, PT-0993 | compressed figures ≤ 300 KB with alt text (brief 08) |
| Video: fast start, works in Safe Exam Browser, not cropped in the player, captions not doubled over burned-in subtitles | X3; PT-0420, PT-0423 (cut off); D2 stacking (PT-0185, PT-0198) | MP4 with burned-in subtitles only, subtitles near the bottom edge (8 December 2026, user's choice), so the player bar must hide while playing; caption files only in the production package (brief 03) |
| Study aids: flashcards before the quiz, progress tracker, deadlines and reminders, points, an AI mentor to ask about the material | I2: 27 students (PT-1068, PT-1129, PT-1171) | the weekly glossary, written so each entry can be a flashcard (brief 07) |
| Week colours or markers so students know where they are | PT-1084 | week index pages and the "Pengantar minggu" item (briefs 07, 08) |

## 2. EIL apps: fixed inputs, no requests

The EIL apps are admitted inputs to RacikIlmu; **nobody changes them as part of this work**, and no change request
goes to the EIL team from this review. EIL was the favourite feature (4.44 of 5, chosen by 124 of 255 responses:
"serasa belajar sambil bermain game", PT-0647, M10).

The EIL comments (J1 navigation 16, J2 screen and pace 20, E1 instructions 16, H2 coding 9, more apps I1 24) are
answered only through the app-guide item RacikIlmu writes (brief 06 §3.4):

| Student comment | What the guide does (the app stays the same) |
|---|---|
| No back or next button (PT-0270, PT-0274, PT-1034) | "Sebelum mulai" says how to return to the week page |
| Screen too narrow, cannot scroll (PT-0643, PT-0272) | "Gunakan laptop" and the browser zoom tip |
| No practice before a scored part (PT-0663, PT-0650) | "Coba dulu" only where the app already allows a restart or an unscored run |
| Lots of small text at the start (PT-0659) | 4–6 numbered steps with the app's own button names |
| Coding intimidating, unclear what to change (PT-0833, PT-0819) | "Anda tidak perlu memahami seluruh kode", which cells or lines to change, the expected result from the app's own files |
| Download or work on the page? (PT-0818) | "Kerjakan di" and "Dikumpulkan?" lines |
| More apps across weeks (I1) | Out of scope: the outline uses only the admitted apps, each in the week it practises (brief 07) |

## 3. How to send

One note to the platform team with section 1, the item_ids and the matching student pages or lecturer copies. No
student names: item_ids only. Nothing goes to the EIL team.
