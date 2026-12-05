# 06 Guided activity, poll, discussion forum, interactive-app guide

Brief for one subagent. Read `00_README.md` and `01_LANGUAGE_AND_STYLE.md` first.

**Clusters:** K05, K07 (content side), K08 (coding/spreadsheet guides) · **Priority:** P2 · **Runs after:** 01, 07, 02

These four items share one fix: **students did not know what to do or what to produce.** Each item gets a fixed,
short student-facing shape, and the parts that are shown at different moments (poll reveals, the forum reply prompt)
are stored as separate fields.

Settled before this brief (README): **EIL apps are fixed inputs** and are never changed; only the guide around them is
written here, and it describes what the admitted app really does. **When each item is used** comes from brief 07
§1.2: the poll is the default light practice item; the forum appears in 2–3 weeks; the guided activity appears only
in method weeks and never repeats what the week's EIL app practises. **No LMS import formats** (D4 skipped).

## 1. The problem in the students' words

### Guided activity (4.07 of 5; 64 actionable items: A5 22, E1 17, A1 12, B2 8, C2 8, C5 8)
- "Saya tidak paham bagian ini harus diapakan." (PT-0469, M9); "Sulit memahami instruksi dan outputnya harus berupa apa" (PT-0238, M8)
- "Isi dari instruksi terlalu panjang dan … belum menjelaskan secara keseluruhan apa yang perlu dikerjakan" (PT-0245, M8); "Yang bagian instruksi bisa dipersingkat" (PT-0624, M10)
- "kalo contoh hasil pengerjaan belum ada" (PT-0459, M9); "It'll be good kalau ada template pengerjaan kayak Capstonenya" (PT-0799, M11); also PT-0461
- "Saya bingung penggunaan fitur guided activity dan assignmentnya" (PT-1222, M10)
- "Terlalu ngebosenin activitynya mungkin bisa ditambahin gambar2 seperti di reading" (PT-0812, M11); PT-1229
- Shipped M11 week 4 guided activity: 1,575 words. App Module 6: 750 words on average.

### Poll (4.33 of 5; 67 items: G1 27, G2 11, A1 10, A5 9, F2 7)
- Typed reply instead of a click (G1, 26 students): "Fitur polling lebih baik digunakan dengan mode click jadi tidak mengetik di kolom komentar" (PT-0675, M10); PT-0280, PT-0281, PT-0291, PT-0665, PT-0834, PT-0850 and others → **platform** (brief 09), but the app must deliver real poll data.
- What to show after voting: "setelah memilih opsi dijelaskan pro and cons dari opsi tersebut" (PT-0287, M8); "lgsg dikasih tau jawaban yg benar + penjelasannya" (PT-0280, M8); results as percentages (PT-0498, M9); "bisa pencet pilihan dan ada kolom untuk alasan" (PT-0503, M9)
- Options that do not fit: "ada beberapa pertanyaan dengan opsi pilihan yang belum mewakili pendapat saya" (PT-0499, M9); PT-0286; "Beberapa pertanyaan kurang jelas objektifnya apa untuk memilih" (PT-0853, M11); "hampir semua terlihat sama" (PT-0278, M8)
- Too long: "Pertanyaannya terlalu banyak teks sedangkan inti kasus sebenarnya hanya sedikit" (PT-0288, M8). Shipped M11 week 4 poll: 458-word page plus a 1,009-word answer page.
- Sensitive self-disclosure in public: "diminta analisis organisasi sendiri jadi kayak takut untuk meng inputkan … kendala minus dr organisasi sendiri" (PT-0502, M9)
- Praise: "polling dengan suatu kasus nyata sangat membantu dalam pemahaman" (PT-0845, M11)

### Discussion forum (4.26 of 5; 59 items: A5 13, E1 10, G3 10, A1 10, G2 8)
- Nobody replies: "kebanyakan tidak saling menanggapi jawaban satu sama lain karena fokus jawab sendiri" (PT-0314, M8); "bisa dibuat perintah soalnya di bagian bawah saja dekat kolom reply" (PT-0514, M9); PT-0095, PT-0305, PT-0871
- What to write: "Pertanyaan pada discussion kurang point out" (PT-0102, M7); "output yg diminta bagaimana" (PT-0872, M11); "tidak ada contoh jawaban seperti di day 1" (PT-0873, M11); "perintah dan topik diskusi dijelaskan ringkas dan tepat" (PT-0521, M9)
- Same answers, copying: "jawabannya hampir sama" (PT-0095, M7); G2 copying (PT-0298, PT-0299, PT-0857)
- Overlap: "sama kayak polling" (PT-0301, M8); "Kasus untuk discussion forum terlalu sama mirip dengan materi" (PT-0526, M9); cases too long (PT-0306, PT-0870)
- Suggestions: a minimum word count before replying (PT-0687), vote for the best opinion (PT-0525), anonymous mode (PT-0680) → platform
- Praise: "saya bisa melihat jawaban dari perspektif orang lain" (PT-0867, M11)

### Interactive app guide (EIL 4.44 of 5, the favourite; instruction items E1 16, H2, E4)
- "tidak ada sesi latihan penggunaan dan hanya bermodal animasi tutorial" (PT-0663, M10); "better dikasih uji coba dlu" (PT-0650, M10)
- "Yang spreadsheet itu instruksinya kurang lengkap harus didownload apa cukup dikerjakan disitu" (PT-0818, M11)
- Coding Lab: "agak bingung perintahnya ngapain" (PT-0823, M11); "Aplikasinya agak mengintimidasi, tidak tahu mana yang bisa diotak Atik datanya" (PT-0833, M11); "running python agak susah dapet insightnya" (PT-0819, M11). Coding Lab was liked by only 51% (grand test report).
- App design (no back button, narrow screen, fast pace: PT-0270, PT-0643, PT-0663): **not changeable** (fixed inputs). The guide can only help students work around it (3.4).

Acceptance criteria from the feedback brief: every task has **four parts in a fixed order: purpose, numbered steps,
output form with an example, assessment criteria**; instructions next to the answer field (§K05). The feedback
brief also asks for an ungraded practice round in every EIL; since the apps cannot change, the guide offers a
first try only where the app itself allows a restart or an unscored run. Polls are choices with a short reason, with results and per-option discussion shown
after voting; discussion tasks ask for at least one reply to another student, with the instruction near the reply
box (§K07). Case texts for poll and forum are short and the question is separate from the story (§K02). Coding
exercises give the expected result and how to read it (§K08).

## 2. What the app does today (`server/pipeline.ts:418-424` `FORMAT`, `:168` `ITEM_JOBS`)

| Item | Current format | Gap |
|---|---|---|
| guided_activity | purpose, what students need, 4–7 numbered steps with times, what they hand in, a lecturer checklist | no example output, no fill-in template, criteria are written for the lecturer, no length limit (M6: 750 words), not stated if graded or where to work |
| interactive_poll | one question, 4 options, then "## Catatan untuk dosen" | per-option discussion is **lecturer-only** and cut from the student export (`server/export.ts:13`); no reason prompt; no short-case limit; plain Markdown, so the LMS made it a comment thread |
| discussion_forum | scenario, 3 guiding questions, rules for posts and replies, assessment note | no required reply with its own instruction; no example post; no word range; scenario length not limited; nothing makes answers differ |
| embedded_interactive_app | what it shows, 4–6 steps, what to notice, 3 questions | no purpose line, no practice round, no "where to work / what to submit", no expected result for code or spreadsheets |

## 3. Changes to make

### 3.1 Guided activity
New `FORMAT.guided_activity` (student part ≤ 450 words, plus the template):
```
# <title>
**Tujuan:** one sentence: what you will be able to do after this.
**Dinilai?** Ya/Tidak · **Kerjakan di:** <this page / the attached sheet> · **Waktu:** ± N menit
## Langkah
1. … (one action per step, ≤ 25 words, time in brackets)
## Yang Anda hasilkan
<the form of the output in one sentence> + **Contoh** (a short filled-in example on a different case than the student's)
## Templat
<the fill-in template: headings or a table with empty cells, each with a one-line prompt>
## Kriteria
3–4 bullets in student words ("Hasil yang baik: …")
## Catatan untuk dosen
<the feedback checklist and common mistakes (lecturer only)>
```
- Visual: one figure (brief 02 visuals block) when the activity uses a model or a calculation.
- Checks: `ga_parts` (fix): Tujuan, Langkah, Yang Anda hasilkan with Contoh, Templat, Kriteria present in this order; `ga_length` (check): ≤ 450 words before "Catatan untuk dosen"; steps ≤ 7.

### 3.2 Poll: structured, short, with a reveal after voting
Writer returns JSON (stored on the content item, Markdown rendered from it):
```json
{ "kind": "opinion" | "check",
  "scenario": "≤ 80 words, a real case if the sources have one",
  "question": "one line, separate from the scenario",
  "options": [{ "text": "≤ 15 words", "reveal": "2–3 sentences shown after voting: what this choice means, its strength and its risk", "best": false }],
  "reasonPrompt": "Tulis alasan singkat (1–2 kalimat).",
  "afterVote": "≤ 80 words: what the spread of answers usually shows and the key idea",
  "lecturerNotes": "how to run the discussion in class (lecturer only)" }
```
- `opinion`: no single right answer; options span the realistic range (they must not all say the same thing: check similarity between options).
- `check`: one best answer, `reveal` explains why each option is or is not best (same misconception logic as quiz options).
- Student page: scenario, question, options A–D, "Pilih satu dan tulis alasan singkat". The `reveal` and `afterVote` texts are **student-facing but shown only after voting**, so they are not on the student page; they go in the lecturer package under "Tampilkan setelah peserta memilih", ready to post or read out after the vote. `lecturerNotes` stays lecturer-only.
- Never ask for sensitive facts about the student's own organisation in a public poll (prompt rule).
- No import file is built (D4 skipped); the JSON lives on the content item in the course document.
- When the week also has a forum, the poll may set up the forum's question ("Anda memilih … di polling; pertahankan pilihan itu"), never the same case told twice (brief 07 §1.2).
- Checks: `poll_short` (check) scenario ≤ 80 words, question ≤ 30 words; `poll_reveal` (fix) every option has a reveal; `poll_overlap` (check) the poll scenario differs from the forum scenario and from the reading's worked example of the same week.

### 3.3 Discussion forum: think first, then reply
New `FORMAT.discussion_forum`:
```
# <title>
## Kasus       (≤ 120 words; data in one small table if needed)
## Pertanyaan  (one main question; designed so answers differ: each student uses their own business idea, or picks one of 3 roles or options)
## Tulis jawaban Anda   (80–150 kata; structure: posisi → alasan → bukti dari materi; a 2–3 sentence example on another case)
## Balas teman          (at least 1 reply, 40–80 kata: setuju/tidak setuju + satu alasan atau satu pertanyaan; 3 sentence starters)
## Kriteria             (3 bullets)
## Catatan untuk dosen  (how posts are assessed, what to look for; lecturer only)
```
- Store `replyPrompt` separately and print it again at the very end of the student page, so whoever sets up the forum can put it next to the reply box (PT-0514).
- Checks: `forum_parts` (fix): the six parts present; `forum_reply` (fix): a reply task with a number; `forum_short` (check): case ≤ 120 words; `forum_varied` (check): the question asks for something personal or a choice among options.

### 3.4 Interactive app guide (the app itself is a fixed input)
The guide is the only thing RacikIlmu Studio writes for an EIL app. It must never ask for, promise or describe a
change to the app. The writer already reads the app's own files and its README or notes (`writeItem`,
`server/pipeline.ts:466-469`); every control, step and result it names must appear there.

New `FORMAT.embedded_interactive_app`:
```
# <app name>
**Tujuan:** one sentence. **Kerjakan di:** <the app on this page / download …> · **Dikumpulkan?** Ya/Tidak · **Waktu:** ± N menit
## Sebelum mulai                     (how to open it; "Gunakan laptop"; if the screen looks cut off, zoom the browser
                                      out with Ctrl and −; how to come back to this week's page when done)
## Coba dulu                         (only if the app allows a restart or an unscored run: how to use it as a first try)
## Langkah                           (4–6 numbered steps, using the app's own button and screen names)
## Yang perlu Anda perhatikan        (2–3 things to notice)
## Untuk coding atau spreadsheet     (only if the app has code or a sheet: "Anda tidak perlu memahami seluruh kode";
                                      which cells or lines to change; the expected result and how to read it)
## Pertanyaan setelah mencoba        (3 questions that link the app to the week's core concepts)
```
- Workarounds answer the pilot complaints without touching the app: no back button (PT-0270, PT-0274) → "how to come back"; narrow screen (PT-0643) → the zoom tip; "download or work here?" (PT-0818) → "Kerjakan di"; no practice (PT-0663) → "Coba dulu" where possible; intimidating code (PT-0833) → "Anda tidak perlu memahami seluruh kode".
- Expected results and button names come only from the app's admitted files or the lecturer, never invented: if the files do not show them, the writer leaves `[diisi dosen: …]` and the check flags it.
- Checks: `app_parts` (fix): Tujuan, Sebelum mulai, Langkah present; `app_grounded` (check): every quoted button or screen name appears in the app's files.

## 4. Keep

Real cases in polls and forums (praised); the lecturer-only notes; the admitted EIL apps exactly as they are.

## 5. Acceptance criteria

On weeks 1–2 of the local test course:
1. Every guided activity passes `ga_parts`, ≤ 450 student words, includes an example output and a template.
2. Every poll is stored as JSON; `poll_reveal` passes; scenario ≤ 80 words; the lecturer package has the reveal texts under "Tampilkan setelah peserta memilih"; the student page shows the options and the reason prompt only.
3. Every forum has a reply task with its own `replyPrompt`, an example post and a case ≤ 120 words.
4. Every app guide has Tujuan, Sebelum mulai (with the way back and the zoom tip) and "Kerjakan di / Dikumpulkan?"; `app_grounded` passes; no file of any EIL app was changed (`git status` shows nothing under the app folders, and the admitted file hashes are unchanged).
5. No student file contains lecturer notes (leak check).
6. `npm run typecheck` passes.

## 6. How to verify

Text calls only. Generate week 1 before and after; paste the new poll JSON and the forum's reply section into the
report; run the leak check on the exported student zip.

## 7. Out of scope (brief 09)

Click-to-vote poll UI, percentages, hiding others' answers until one posts, anonymous mode, minimum word count before
posting, best-answer votes. Any change to an EIL app (fixed input). Deciding in which weeks each item appears (brief 07).
