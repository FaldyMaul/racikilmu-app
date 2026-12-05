# 02 Reading material, visuals and formulas

Brief for one subagent. Read `00_README.md` and `01_LANGUAGE_AND_STYLE.md` first (this brief uses the style layer).

**Clusters:** K02, K08 (and the reading part of K01, K10) · **Priority:** P1 · **Runs after:** 01, 07

## 1. The problem in the students' words

Reading scored 3.83 of 5 (3.38 counting every response), second lowest after video. 160 actionable items mention
Reading. The most frequent codes there: A1 and A5 (52 each, see brief 01), A2 terms 28, **C2 too few visuals 27**,
**C1 monotonous 19**, A3 18, **C5 layout and typography 15**, **C4 broken content 11**, **B4 order 11**, **H1 formulas 9**.

Text walls and visuals (K02: 95 students; in Reading 63 items):
- "Karena materi itu text wall jadi agak bikin sakit mata" (PT-1095, M9)
- "Terlalu banyak teks … membuat mengantuk, selain itu lebih ramaikan dengan gambar" (PT-0134, M8)
- "Perbanyak ilustrasi dari pada paragraf" (PT-0140, M8)
- "ada gambar mindmapnya itu jujur mempermudah tp better ditaruh di awal" (PT-0563, M10)
- "menambahkan bagian ringkasan/rangkuman" (PT-0148, M8)
- "Format penulisan ada yang dalam bentuk poin-poin, ada yang dalam bentuk paragraf. Tidak konsisten membuat bingung" (PT-0576, M10)
- "terlalu banyak perbedaan teks yang di bold dan yang tidak di bold" (PT-0739, M11)
- "font angka yang warna merah bikin sakit mata, dan ada angka angka lain yang tidak punya informasi berarti" (PT-0727, M11). Note the opposite view: "Penulisan angka dengan font dan warna yang berbeda lumayan memudahkan untuk mengarahkan fokus" (PT-1357, M11). Resolution: highlight only the numbers that matter, in a calm style, never as code.
- "Beberapa Gambar masih kurang bisa mengilustrasikan … ada beberapa SS an dari buku atau web" (PT-0126, M8); "beberapa gambar terlalu besar untuk dibaca" (PT-0150, M8)
- Students asked for storytelling like Module 8 (PT-1182, M11) and inductive, experience-first reading (PT-1142, M9).

Formulas (K08: 34 students, 54 items, 49 of them on Day 2, mostly Module 11):
- "beberapa konsep seperti MAPE MAE dsb cuma dijelaskan rumus tanpa diberi tahu itu apa dan untuk apa serta contoh ril nya" (PT-0746, M11)
- "Beberapa rumus masih tertulis belum menggunakan tanda rumus … boleh ditambahkan keterangan di setiap rumusnya juga biar tau arti variabelnya" (PT-0742, M11)
- "konten terkesan lompat2 tanpa memberi pembelajaran dasar terlebih dahulu, padahal konsep hitung2an" (PT-0724, M11)
- "contoh yang kurang (khususnya dalam bentuk visual excel)" (PT-0745, M11)
- "Hari pertama materi ada storytelling … hari kedua sangat banyak angka, dan sulit dimengerti" (PT-1302, M11)

Acceptance criteria from the feedback brief (§K02, §K08): each section opens with a short context or story before
the concept; each core concept has one visual (diagram, chart or table) and one real Indonesian example; each week
ends with a key-points summary; consistent rule for bullets vs paragraphs; every formula is preceded by the business
question it answers, written in proper notation with each variable explained, and followed by one step-by-step
worked calculation.

## 2. What Modules 7–11 did, and what the app does today

Module 11 week 4 reading (script pipeline): 1,969 words, emoji headings, every number in backticks (rendered red
monospace on the LMS), `$$…$$` LaTeX blocks the LMS did not render, page citations inside sentences, one
"(*kasus pembelajaran fiktif*)" label, ALL CAPS and exclamation marks for emphasis.

The app (`server/pipeline.ts:419` `FORMAT.reading_material`):
- 1,000–1,500 words; hook; 4–6 `##` sections; **one** worked example; summary; three reflection questions; Daftar pustaka.
- No rule for visuals, no rule for formulas, no rule for bullets vs paragraphs, no "core concepts first".
- Module 6 measurement: readings 1,118 words, 8.4 `##` headings, **0 images** in all 37 written items; no backticks, LaTeX or emoji (better than M7–M11).
- The student export is the raw `.md` file (`server/export.ts:34`), so tables and any formula show as plain Markdown text on any page that does not render it.
- The video side already has a strong visual kit that readings do not use: the `Diagram` type (`shared/course.ts:185`, nodes and labelled arrows), bar and line charts (`server/slide_looks.ts:33` `svgBars`, `:53` `svgLine`), tables and a `formula` layout (`shared/course.ts:263`), and admitted reference pictures (`figureSourceId`, sources with role `figure` in `server/admission.ts:41`).

## 3. Changes to make

### 3.1 The reading's job: a bridge into the video (D6)
The user decided the reading must **prepare students for the video, not repeat it**. The research supports this split:

| Finding | What it means for the reading |
|---|---|
| **Pre-training principle**: people learn more from a multimedia lesson when they already know the names and characteristics of its key concepts (it moves part of the effort to before the lesson, so the lesson itself is easier to follow) ([Mayer, *Multimedia Learning*, Cambridge](https://www.cambridge.org/core/books/abs/multimedia-learning/pretraining-principle/01791D57F5D4164251269E6DF56A8BF1)) | The reading introduces the 2–3 core concepts: what each is, why it matters, its parts. The video then **uses** them. Because the video is in English (D1), the reading gives the English term for each concept, exactly as the video will say it. |
| **Pre-questions before a video**: students who answered short questions before each segment of a short video learned more, also on content not asked about ([Carpenter & Toftness 2017](https://link.springer.com/10.1186/s41235-017-0078-z)); the effect was weaker for long, real lectures ([Toftness et al.](https://pure.royalholloway.ac.uk/en/publications/the-limited-effects-of-prequestions-on-learning-from-authentic-le/)) | End the reading with 2–3 "watch for" questions about the next video. Our videos are short (3–7 minutes), where the effect was found. |
| **Signaling, segmenting, coherence** (Mayer's principles, same source) | Clear headings, one concept per section, a concept map at the top, no decorative text. |
| **Worked examples** help novices; the full case belongs where it can be shown step by step | The reading has one **small** example per concept. The full worked case is the video's job (part B), so the two never tell the same case. |
| **Students in the pilot**: storytelling and quick analogies worked (PT-0122, PT-1282); "the video only repeats the reading" (PT-0418 and 11 more) | Open with a short story, one analogy per concept, and hand over to the video instead of re-telling. |

One student felt the video would work better as an introduction before the reading (PT-0026). The user chose reading
first; the "watch for" questions and the short story opening keep the reading light enough to serve as the warm-up.

### 3.2 New reading shape (replace `FORMAT.reading_material`)
Build the reading around the week's core concepts (from brief 07: `coreConcepts` on each week, 2–3 items).

```
# <title>
<Pembuka: a 60–120 word real situation (Indonesian case from the sources, or "Bayangkan …")>
## Yang akan Anda pelajari        (the 2–3 core concepts as one line each; a concept map when there are 3)
## <Core concept 1>               (context → idea → analogy → visual → one small real example)
                                   first use of each term: Indonesian term (English term as said in the video) + one-sentence meaning
## <Core concept 2>
## [<Core concept 3>]
## Ringkasan                      (3–5 bullet key points)
## Sebelum menonton video         (only when the week has a video: one sentence on what the video shows that
                                   the reading did not, then 2–3 "Perhatikan di video" questions; no answers here)
## Cek pemahaman                  (only when the week has no video: 3 short questions answered in the text)
## Pendalaman (opsional)          (extra material, clearly optional; may be empty)
## Daftar pustaka
```

- The full step-by-step worked case moves to the video (part B). When the week has no part-B video, the reading keeps a "Contoh langkah demi langkah" section before "Ringkasan".
- The writer receives the week's video items with their `job` and title (brief 07), so "Sebelum menonton video" points at the right video.
- The video writer (brief 03) receives the reading's "Perhatikan di video" questions and must answer them on screen.
- Length: core 700–1,000 words (about 5 minutes of reading); "Pendalaman" up to 400 words. The week budget (brief 07) counts only the core.
- Bullets vs paragraphs rule (in the format text): explanations are paragraphs of 2–4 sentences; lists of 3+ parallel things are bullets; steps are numbered. Headings are plain words (no emoji, no numbering like "1.2.3").
- Bold: at most one key phrase per paragraph.
- Numbers: write normally ("Rp12 juta", "35%"); never in backticks. Optional: allow the lecturer to turn on "highlight key numbers" (rendered in the HTML export as a calm bold accent, not red monospace).

### 3.3 Visuals in every core concept
Add to the reading writer an output block the server turns into real pictures (no image AI needed):

```json
"visuals": [
  { "after": "<exact heading>", "kind": "diagram" | "table" | "bars" | "line" | "steps" | "figure",
    "title": "<caption, plain words>", "alt": "<one sentence for screen readers>",
    "diagram": {...}, "table": {...}, "series": [...], "steps": [...], "figureSourceId": "<admitted figure>" }
]
```

- Reuse the existing types (`Diagram`, `ChartData`, table, `figureSourceId`) and the existing renderers in `server/slide_looks.ts` to produce static SVG (no animation; times all zero). Save them in `courses/<id>/content/figures/<itemKey>-<n>.svg` and put `![<alt>](figures/…)` plus a caption line in the Markdown.
- A concept map (`diagram`) at the top of week 1 and in "Yang akan Anda pelajari" when the week has 3 concepts (students liked the mind map at the start: PT-0563).
- Every number shown in a chart or table must come from the sources or from the worked example (same rule as the slide "numbers" check). Add a check `visual_numbers`: each number in a visual appears in the reading text or SOURCES.
- Admitted pictures from the references (`role: figure`) can be used with their source in the caption. No screenshots of web pages or books unless admitted as a figure; captions must say what the picture shows (PT-0126).
- Size: figures render at most 720 px wide, readable on a 1366 × 768 laptop (PT-0150).

### 3.4 Formula rule (only when the week has calculations)
Add to `FORMAT.reading_material` (and reuse in guided activity and video worked examples):
1. Before the formula, one sentence: the business question it answers ("Berapa bulan lagi uang kas kita habis?").
2. The formula in plain notation on its own line, using words for variables where possible: `Runway (bulan) = Saldo kas ÷ Burn rate bulanan`. Use ×, ÷, −, not `*`, `/`, LaTeX or code.
3. A small "Arti setiap bagian" list: each variable, its unit, where to find it.
4. A step-by-step worked calculation with real numbers (numbered steps, units shown, result rounded the same way every time).
5. One sentence on how to read the result and what decision it supports.
6. Common mistake to avoid (one line).
Store formulas also as structured data (`formulas: [{ name, question, expression, variables: [{symbol, meaning, unit}], example: { inputs, steps, result } }]` on the content item) so the QC step (brief 08) can recompute the result.

### 3.5 Checks (add to `contentChecks`, readings only unless noted)
| id | Name (UI) | Level | Rule |
|---|---|---|---|
| `shape` | Reading has its parts | fix | 2–3 core concept sections; "Ringkasan" and "Daftar pustaka"; "Sebelum menonton video" with 2–3 questions when the week has a video, otherwise "Cek pemahaman" |
| `bridge` | Reading leads into the video | check | the reading's example differs from the part-B video case (no shared case name or numbers); every core concept term has its English term in brackets at first use when the week has an English video |
| `visuals` | One picture per core concept | check | count of visuals ≥ number of core concepts; each has alt text and caption |
| `core_length` | Core part is short enough | check | words before "Pendalaman" within 700–1,000 (or the course setting) |
| `formula_explained` | Formulas are explained | check | each line with `=` and a variable is followed within 15 lines by a variable list and a numbered calculation |
| `formula_math` | Worked calculation adds up | fix | recompute each structured formula example; mismatch > 0.5% fails |
| `formatting` | No machine formatting | fix | no backticks, `$$`, `\frac`, emoji, HTML tags, ALL CAPS words (also for every student item; brief 08 reuses it) |
| `bold_density` | Calm emphasis | check | ≤ 1 bold span per paragraph |

### 3.6 Review page
On the Content step, show the figures inline in the preview (the Markdown preview already uses `react-markdown`; serve `content/figures/*` from the API). The lecturer can remove or regenerate a single figure.

## 4. Keep

Real cases with their named source; "Bayangkan …" for made-up situations; the hook; Daftar pustaka limited to the
admitted sources; the second review; no "fiktif" labels.

## 5. Acceptance criteria

On weeks 1–2 of a fresh local test course (one with calculations: use the Module 6 finance sources):
1. Every reading has 2–3 core concept sections, Ringkasan and Daftar pustaka, and ends with "Sebelum menonton video" (2–3 questions) in weeks with a video (`shape` passes); `bridge` passes.
1a. The test video's storyboard (brief 03, or a text-only storyboard if brief 03 has not run yet) answers the reading's "Perhatikan di video" questions without retelling the reading's example.
2. Each core concept has a visual; every visual has alt text and a caption; at least one is a diagram or table built from data (not an admitted picture).
3. Core part 700–1,000 words.
4. Every formula follows the six-part rule; `formula_math` passes on all examples.
5. `formatting` finds 0 backticks, LaTeX, emoji or HTML in all student items.
6. The figures open in the exported student package (relative paths work when the folder is unzipped).
7. `npm run typecheck` passes.

## 6. How to verify

- Metrics script from `10_QA_TEST_PLAN.md` before/after (words, images, headings, sentence length).
- Open the exported student zip, open a reading in a Markdown viewer and in the HTML export (brief 08), check figures load at 1366 × 768.
- Paste one before/after section into the report.

## 7. Out of scope

Font size, line spacing, justified text, highlight tool, dark mode (PT-0560, PT-0388, PT-1161): e-Journey page
style; list them in brief 09. Video visuals: brief 03.

## 8. Settled and open

Settled (D6): the reading is a bridge into the video, core 700–1,000 words plus optional "Pendalaman". Open, small,
for the lecturer in the app: the "highlight key numbers" switch (PT-1357 liked coloured numbers; PT-0727 disliked red
monospace), default off.
