# 01 Language and style for every student text

Brief for one subagent. Read `00_README.md` first (shared rules, order, decisions).

**Clusters:** K01 (and A4 inside text) · **Priority:** P1 · **Runs:** first · **Used by:** 02, 03, 04, 05, 06

## 1. The problem in the students' words

100 of 136 students (73.5%) said the language is hard, wordy or "AI-like". It appears in every module and almost
equally for business and non-business students (24 of the 100 are non-business; 33 of 126 overall).

| Code | Meaning | Students | Items | Where most |
|---|---|---|---|---|
| A5 | explanation hard to follow | 72 | 197 | Reading 52, Video 35, Guided activity 22, Final 18, Quiz 18 |
| A1 | wordy, convoluted, too formal | 71 | 160 | Reading 52, Video 27, Quiz 18 |
| A3 | feels written by AI | 47 | 96 | Video 39, Reading 18, Final 14 |
| A2 | terms not explained | 32 | 45 | Reading 28 |
| A4 | mixed English and Indonesian | 24 | 28 | Video 19, Reading 5 |

- "kendala kalimat dan bahasa yang terlalu generatif, sehingga sulit untuk dipahami" (PT-0006, M7)
- "reading materinya terlihat kayak rangkuman AI" (PT-0553, M10)
- "banyak menggunakan pemilihan kata yang terlalu baku, sehingga banyak kalimat yang harus dibaca berulang kali" (PT-0364, M9)
- "Bahasa yang digunakan banyak bahasa kiasan … sangat sulit dipahami terutama bagi yang baru memperlajari materi ini" (PT-0574, M10)
- "beberapa kosakata susah dipahami, bahasa yang digunakan tidak konsisten (campur indo-english)" (PT-0125, M8)
- "di page sebelumnya menggunakan istilah dalam bahasa inggris sedangkan di page selanju[tnya] …" (PT-0129, M8)
- "Terutama ketika terrapat istlah asing yang ditranslate, somehow translate nya malah membingungkan" (PT-0721, M11)
- "Konten terlalu AI dan sebaiknya tidak semua di translate ke Indonesia" (PT-0732, M11)
- "sebaiknya sertakan penjelasan singkat atau analogi sederhana untuk setiap istilah baru" (PT-0740, M11)

What students liked: storytelling and quick analogies (PT-0122 M8, PT-1282 M11); "bahasa yang digunakan sebenarnya
lebih mudah dipahami dibandingkan modul sebelumnya" (PT-0795, M11). Acceptance criteria in the brief (§K01): every
technical term explained at first use (Indonesian term, original term in brackets, one-sentence definition, one
example); a weekly glossary consistent with the reading; one term per concept across the module; a reader from
outside business can summarise each section after one read.

## 2. What the app does today

- `server/pipeline.ts:23` `system()`: for `id-ID` it says "formal, clear, for undergraduates. Keep established English business terms in English and in italics, for example *cash flow*." Every writer (blueprint, outline, materials, quiz, final, video) uses this.
- Measured on Module 6 (course `4c1cde5967`, `tools/content_metrics.mjs`): average sentence 15–19 words (fine), but 12% of forum sentences and 7% of guided-activity and app-guide sentences are over 30 words; **one italic English term every 29 words in forums, 30 in glossaries, 50 in guided activities, 92 in readings**. That is the "campur indo-english" pattern. Stock AI phrases are rare (4 in 37 items), so the "feels AI" complaint is mostly register, term handling and structure, not clichés.
- `server/video.ts:607` subtitle translator: "Keep business terms like "cash flow" in English" → "ketika cash diterima".
- No language checks besides "Written in the students' language" (share of Indonesian function words, `pipeline.ts` `contentChecks`).
- The second AI review (`reviewWeek`, `pipeline.ts:496`) looks for unsupported claims and "wrong language level" but has no plain-language rubric.

## 3. Changes to make

### 3.1 One style module for all student text
Create `shared/style.ts` (used by server prompts and by checks). It holds, per course language:

- `STYLE_ID` (Indonesian) and `STYLE_EN` prompt blocks;
- `BANNED_PHRASES_ID` / `_EN` (editable lists);
- the address form: always "Anda" (D7: one general style for every course; no per-course setting, no "kamu").

Rules for `STYLE_ID` (write them as instructions for the model, in English, with Indonesian examples):
1. Reader: a first-year student from any major who has never studied this topic.
2. One idea per sentence. Aim for 12–18 words; never over 30. Active voice. Paragraphs of 2–4 sentences.
3. Tone: a lecturer explaining in class: warm, direct, semi-formal. Address the student as "Anda" every time (never "kamu", "kalian" or "Saudara"). No figurative language or idioms, no rhetorical questions in a row, no exclamation marks, no words in capitals for emphasis.
4. Terms: at first use write the Indonesian term, the original term in brackets and italics once, a one-sentence definition and one short example. After that, use **the same term every time** (from the course term list, 3.2). Keep a term in English only when Indonesian practitioners normally say it in English (for example *startup*, *cash flow*); then do not translate it at all. Never invent a stiff literal translation.
5. Each core concept gets one everyday analogy (1–2 sentences), clearly marked as an analogy.
6. Prefer examples from Indonesia; a real case from the sources first; otherwise "Bayangkan …" (never "fiktif").
7. Citations: author and year in brackets at the end of a sentence; page numbers only in the reference list, not in running text.
8. No machine formatting: no backticks, no emoji, no raw LaTeX, no ALL CAPS, at most one bold phrase per paragraph.

`BANNED_PHRASES_ID` starting list (extend it from the dataset rows with `kode_isu` containing `A3_GAYA_AI`):
"Dalam era digital yang terus berkembang", "Tidak dapat dipungkiri", "Perlu dicatat bahwa", "Perlu diingat bahwa",
"Mari kita selami", "Mari kita jelajahi", "memainkan peran (penting|krusial|vital)", "lanskap", "secara holistik",
"sinergi", "paradigma baru", "di tengah dinamika", "kunci keberhasilan", "fondasi yang kokoh", "Pada akhirnya,",
"Dengan demikian, dapat disimpulkan", "Bukan sekadar … melainkan", "menjadi kian", "tak ternilai".

Wire it in: `system()` appends the style block for every role that writes student text (materials, quiz, final,
video narration and slides, subtitles). Keep the lecturer-only text (guides, notes) under the same tone rules.

### 3.2 Course term list (one term per concept)
- Add `terms?: { term: string; en?: string; definition: string; firstWeek: number; keepEnglish?: boolean }[]` to `CourseDoc` (`shared/course.ts`). `en` is the English term **exactly as the English video says it** (D1: narration stays English), so the reading, glossary, subtitles and narration all pair the same two words.
- Fill it from each approved glossary (parse the bold term + italic English term pattern the glossary format already uses) and from blueprint competency titles. The lecturer can edit it (simple table on the Blueprint or Content page; plain-language labels).
- Pass the list (terms up to this week) to every writer: "Use exactly these terms; define a new term at first use."
- Subtitle translator (`video.ts:607`) and the English narration writer (brief 03): replace the "keep business terms in English" line with "use the course term list": subtitles use `term` (or the English word when `keepEnglish`), narration uses `en`.

### 3.3 Deterministic language checks
Add to `contentChecks` (and reuse for quiz stems, final briefs, subtitles): all `check` level except `address_form` (`fix`).

| id | Name (UI) | Rule |
|---|---|---|
| `sentences` | Sentences are short | average ≤ 18 words and ≤ 5% of sentences over 30 words (prose lines only, as in the QA script) |
| `ai_phrases` | No stock AI phrases | 0 matches of `BANNED_PHRASES_*` |
| `english_terms` | English terms kept in check | italic or untranslated English words ≤ 1 per 40 words, terms on the course list excluded |
| `terms_consistent` | One term per concept | no item uses a variant (English vs Indonesian) other than the one on the term list |
| `emphasis` | Calm emphasis | no `!`, no words of 4+ capital letters (except acronyms on the term list) |
| `address_form` | Students are called "Anda" | no "kamu", "kalian", "Saudara" or "-mu" addressed to the student (quoted source text excluded) |

### 3.4 Plain-language review and a one-click rewrite
- Extend the `reviewWeek` prompt with a plain-language rubric: list up to 5 sentences a first-year non-business student would need to read twice, each with a simpler rewrite; and any term used before it is explained.
- On the item page add "Make the language simpler" (reuses `rewriteItem` with a fixed instruction built from the review's sentences). Nothing changes until the lecturer presses it.

### 3.5 Writing patterns that make text feel machine-made, and a polish pass
Stock phrases are rare in Module 6 (most of `BANNED_PHRASES_ID` finds nothing). What remains is **sentence shape**.
Measured with `tools/content_metrics.mjs` (per 1,000 student words):

| Item | "bukan X, melainkan Y" contrasts | long dashes (—, –) | lists of three | bold spans | bold-label bullets (total) |
|---|---|---|---|---|---|
| Reading | 1.8 | 4.9 | 3.7 | 7.3 | 3 |
| Forum | 1.0 | 6.2 | 2.4 | 16.6 | 13 |
| Glossary | 0.2 | 12.7 | 3.9 | 28.7 | 0 |
| Poll | 0.8 | 7.4 | 0.8 | 32.9 | 0 |

Example sentences from the Module 6 readings: "Persamaan ini bukan sekadar rumus, melainkan pernyataan bahwa …"; "Perbedaannya bukan pada
keberuntungan, melainkan pada …"; "… laba akrual dan kas likuid—dua konsep yang sering tertukar …".

These are the top patterns of the **humanizer** skill ([blader/humanizer](https://github.com/blader/humanizer), 77k stars,
MIT, built on Wikipedia's [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing)). Two
Indonesian skills list the Indonesian forms: [nothinx/naskah-id](https://github.com/nothinx/naskah-id)
(`references/pola-ai.md`, MIT, academic register) and [RamaAditya49/tutur](https://github.com/RamaAditya49/tutur)
(`skills/tutur-humanizer/references/pattern-bank.md`, MIT). The app's text model (DeepSeek through fal) cannot load a
Claude skill, so **port the content**: rules into `STYLE_ID`/`STYLE_EN`, patterns into checks. Keep the MIT notices:
a comment at the top of `shared/style.ts` naming the three sources, and the three licence texts in
`docs/THIRD_PARTY_NOTICES.md`.

Purpose: text students can follow. It is not meant to hide that the material is AI-assisted. Wikipedia's guide
warns that these signs are not proof and that patching them one by one does not make writing good; so the prompt
says what to write, and the checks only count.

**a. Add to `STYLE_ID` (short; a long ban list in a prompt makes models write around it):**
1. State the point directly. No "bukan X, melainkan Y" unless the reader really believes X; no "lebih dari sekadar".
2. No closing sentence that repeats the paragraph ("Dengan demikian …", "Secara keseluruhan …", "Hal ini menunjukkan bahwa …" at the end of a paragraph).
3. Lists of three only when there are really three things.
4. No long dashes (— or –): use a comma, colon, brackets or a new sentence.
5. Direct Indonesian verbs, not English calques: "berperan" (not "memainkan peran"), "berlangsung" (not "mengambil tempat"), "untuk" (not "dalam rangka"), "memantau" (not "melakukan pemantauan"), "yang/tempat/saat" (not "di mana" or "yang mana" as connectors).
6. Name the thing instead of "hal ini" or "berbagai aspek"; name the effect instead of "penting", "krusial", "kunci".
7. No bold labels on list items ("- **Arus kas:** …"); bold at most one key phrase per paragraph (brief 02).
8. No chat leftovers ("Berikut adalah …", "Semoga bermanfaat").
Give 4–5 before/after pairs in Indonesian, written for this course's register (semi-formal teaching text, not
academic journal prose), not copied from the skills.

**b. English (`STYLE_EN`, also used for the video narration and slides, brief 03):** easy English for an IELTS 6–7
reader or listener (≈ CEFR B2, decision D9): everyday words, one idea per sentence, **every real term from the
references and the course term list kept exactly**, with a plain explanation at first use. The same pattern rules
as a. in English, plus humanizer's word list (§12: "delve", "crucial", "pivotal", "landscape", "showcase",
"underscore", "testament", "robust" …). For speech: no dashes or brackets at all (the voice pauses oddly on them).
The vocabulary check `narration_level` is specified in brief 03 §3.1.

**c. Checks** (`check` level; count only, in `contentChecks` and on the QC page):

| id | Name (UI) | Flags when |
|---|---|---|
| `contrast_pattern` | Few "not X but Y" sentences | more than 1 per 600 words in an item |
| `dashes` | No long dashes | any — or – in student text (offer an automatic fix to a comma) |
| `calques` | Plain Indonesian verbs | any calque from the list in a.5; "hal ini", "selain itu", "oleh karena itu" only from the 3rd use in an item (naskah-id's "weak alone" rule) |
| `bold_labels` | No bold labels on lists | any list item that starts with a bold label and a colon |
| `chat_residue` | No chat leftovers | any phrase from a.8 (level `fix`) |

**d. A polish pass after writing (one extra text call per item, cheap):** after `writeItem`
(`server/pipeline.ts:438`) and before `contentChecks`, run `polishItem`: an editing prompt that follows the
humanizer's four steps (mark the patterns above, rewrite, check that no fact changed, write the final), on the
student part only (lecturer notes untouched). Then a deterministic **`facts_kept`** check (`fix`), modelled on
naskah-id's `--banding` mode: every number, money amount, percentage, year, citation (Author, year), name in capitals,
quoted text, heading and image reference in the draft appears unchanged in the polished text. If not, keep the draft
and show the failed check. Store the draft's hash on the item so the lecturer can see that a polish happened.
The same pass is used by "Make the language simpler" (3.4).

## 4. Keep (do not break)

Real cases with their source; the "Bayangkan …" rule; the existing checks; the second review; the lecturer's
notes for the AI (`aiNotes`); English courses (`en-US`) keep working with `STYLE_EN`.

## 5. Acceptance criteria

On a fresh week written with the new prompts on the local test course:
1. `sentences`: average ≤ 18 words; ≤ 5% over 30 words, in every item.
2. `ai_phrases`: 0 matches in the week.
3. `english_terms`: ≤ 1 per 40 words outside the course term list, in every item type (Module 6 baseline: 1 per 29 in forums, 1 per 50 in guided activities; glossaries list the English term by design, so their listed terms are excluded).
4. `terms_consistent`: 0 variants across weeks 1–2.
5. Every term in the week's glossary is defined in the reading at its first use (verified by the plain-language review).
6. Subtitles use the course term list (no "cash" in Indonesian subtitles unless "cash" is on the list as kept-English); every term with a video has its `en` filled.
6a. `address_form`: 0 matches in student text.
6b. Writing tells per 1,000 words in readings (metrics tool) fall below the Module 6 baseline: "not X but Y" ≤ 0.8 (baseline 1.8), dashes 0 (4.9), bold-label bullets 0 in every item; `chat_residue` 0.
6c. `facts_kept` passes on every polished item; plant one changed number in a polished text and show it is caught.
6d. Unit tests (README rule 13) for every new check, each with one passing and one failing example.
7. `npm run typecheck` passes; English courses still generate.

## 6. How to verify

- Write weeks 1–2 of the test course before and after the change (text calls only). Run the metrics script from `10_QA_TEST_PLAN.md` on both and put the numbers side by side in the report.
- Paste one paragraph before/after into the report.
- Human check (later, by the user): three non-business students summarise each section after one read (brief §K01).

## 7. Out of scope

Reading structure and visuals (02), video language (03), quiz stem rules (04). This brief only builds the shared
style layer, the term list and the language checks that they use.

## 8. Settled

D7: "Anda" in every course, built into `STYLE_ID` (no setting). Add a check `address_form` (fix): no "kamu",
"kalian" or "-mu" forms addressed to the student in student text (quotes from a real source excluded).
