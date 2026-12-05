# 03 Video: English narration, excellent Indonesian subtitles, its own job, a better Prof. Arman

Brief for one subagent. Read `00_README.md` (fixed constraints 2 and 3) and `01_LANGUAGE_AND_STYLE.md` first. Also
read `../VIDEO_STUDIO.md` (how videos are made and rendered today).

**Clusters:** K03, A4, B3 (video part of K01, K04) · **Priority:** P1 (lowest-scoring feature: 3.70 of 5) · **Runs after:** 01, 07, 02

**Decided by the user:** narration stays in **English** (D1); the **Prof. Arman presenter stays**, in better quality (D2).
So this brief makes the English easy to follow, makes the Indonesian subtitles excellent, gives each video its own
job, and raises the presenter's visual and sound quality.

## 1. The problem in the students' words

77 students (56.6%) in K03; 193 actionable items mention Video. Codes in Video: **D1 AI presenter, voice, accent 67**,
C2 visuals 49, A3 feels AI 39, C1 monotonous 39, A5 35, **D2 subtitles 32**, A1 27, **A4 English hard to follow 19**,
**D3 just slides, wrong pace 19**, **B3 repeats the reading 12**.

English narration (A4, 24 students). The language stays, so these complaints are answered with easier English and
better subtitles:
- "Visual dan dubbing berbahasa inggris juga malah memperlambat proses mencerna bagi sebagian orang" (PT-0197, M8)
- "untuk orang yang tidak terlalu mengerti bahasa inggris terdapat kendala di subtitle yang agak telat dengan suara" (PT-0044, M7)
- "bahasa yang digunakan juga inggris yang kurang jelas" (PT-0196, M8)
- "pronounciation kurang jelas di bbrp kata bahasa Indonesia" (PT-0033, M7); "Pronunciation pada istilah agak membingungkan" (PT-0420, M9)
- accent: "logatnya india gitu dan harus baca subtitle spy paham" (PT-0414, M9); PT-0422

Subtitles (D2, 21 students):
- late or early: PT-0044, PT-0173, PT-0397, PT-1023; stacked and late: PT-0185, PT-0198, PT-0202, PT-1290
- too small: PT-0166, PT-0178, PT-0398, PT-0581, PT-0592, PT-0599; "Ketika diperbesar terjemahannya hanya terlihat setengah" (PT-0774, M11)
- not matching the speech: PT-0162, PT-0169, PT-0194; sometimes missing: PT-0189
- numbers written two ways: "kadang menggunakan angka (contoh 0,004) kadang …" (PT-0768, M11)
- Day 2 improvement noticed: "udah tidak delay subtitle nya" (PT-0763, M11)

The presenter and the voice (D1, 51 students):
- lips: "Di beberapa video ada yang mouthnya tidak align dengan suara" (PT-0026, M7)
- movement: "gerakan tangan dan mimik pembicara mungkin bisa lebih dikembangkan" (PT-0184, M8); "ada gerakan gerakan berlebih pada karakternya" (PT-0583, M10); "bagian yang gambar pengajarnya hilang" (PT-0040, M7)
- sound: "beberapa suara tersendat" (PT-0032), "suara 'hah' yang keluar dari pengajar berkali kali" (PT-0040), "kresek kresek" (PT-0174), "brecek" (PT-0181)
- intonation: "kalimatnya belum selesai, tetapi intonasi nada nya seperti sudah sampai titik, berhenti sebentar" (PT-0041, M7); flat or monotone (PT-0182, PT-0394, PT-0760)
- praise: "penjelasan dosen sudah sangat baik, tidak terlalu cepat dan to the point" (PT-0400, M9)

Repeats the reading (B3):
- "Isi video terkesan seperti hanya mengulang kembali isi dari materi reading" (PT-0418, M9); "cukup 60% redundant dengan Reading" (PT-0168, M8); also PT-0175, PT-0199, PT-0402, PT-0412, PT-0588, PT-0760, PT-1116, PT-1128
- "visual yang menandai atau mencoret bagian yang sedang dijelaskan" (PT-1143, M9); "voice over materi dengan kursor dan petunjuk dalam video nggak related" (PT-0163, M8)

Acceptance criteria from the feedback brief (§K03), adapted to English narration: each video has a purpose different
from its reading, said at the start; foreign words pronounced consistently; subtitles in sync, never stacked,
readable on a laptop; visuals point at what is being explained; numbers written the same way in subtitles.

### What research says (for this brief)
- **On-screen instructor.** Meta-analyses find a visible instructor gives a small gain in retention and clearer gains in motivation and social presence, no gain in transfer, and can add cognitive load; the effect depends on how large the instructor is on screen ([Alemdag 2022](https://avesis.metu.edu.tr/yayin/8df0f0a3-6154-4f4b-9333-5108f1e4b1f1/effects-of-instructor-present-videos-on-learning-cognitive-load-motivation-and-social-presence-a-meta-analysis); [instructor presence meta-analyses](https://www.deutsche-digitale-bibliothek.de/item/PBOMPA7MBJFP5UZOZIZ5TTKBWQG7UUP3?lang=en)).- **AI instructors.** Studies find similar learning to human instructors but lower engagement; students called the AI instructor distracting and uncomfortable ([IRRODL 2024](https://www.irrodl.org/index.php/irrodl/article/view/7815/6135)). So the presenter must look natural, or it costs attention.
- **Subtitles.** For second-language listeners, first-language subtitles act as an aid, not as redundant text ([Essex 2026 eye-tracking study](https://repository.essex.ac.uk/43425/1/Visual%20attention%20in%20bilingual%20instructional%20videos.pdf)), but beginners gain less because of cognitive load: plain English and accurate timing matter.
- **Pre-training.** Learners understand a multimedia lesson better when they already know the key concepts and their names ([Mayer, pre-training principle](https://www.cambridge.org/core/books/abs/multimedia-learning/pretraining-principle/01791D57F5D4164251269E6DF56A8BF1)). The reading and glossary do this before the video (briefs 02, 07).

## 2. What the app does today

- `server/video.ts:160`: narration and all slide text in English; Indonesian subtitles (correct per D1; keep).
- **Subtitles are translated after the voice and timed by guesswork.** `makeVoice` (`server/video.ts:592`) translates each slide's narration in one batch ("Keep business terms like "cash flow" in English"), then `cues()` (`:627`) splits the Indonesian text into ≤ 84-character parts and shares the slide's audio time **by character count**. Indonesian and English differ in length and word order, so cues drift inside each slide.
- **Subtitle band at the frame's edge.** `SUB_PRESETS.bottom = 995` on a 1080-pixel frame (`shared/video.ts:21`), size `m` = 32 px (`SUB_SIZE`, `server/video.ts:643`); player controls cover this band; the logo strip is at y 1007. The student package ships the burned-in MP4 **and** `.vtt`/`.srt` (`server/export.ts:45`): if the LMS shows the caption track, two layers stack.
- **Speech per slide** (`speech()`, `server/fal.ts:119`, MiniMax, `language_boost: 'English'`). No loudness normalisation, no artifact check. Numbers and Indonesian names are sent as written.
- **The presenter is a looping green-screen clip** of Prof. Arman: 4 gesture loops (`server/library.ts:40`), 720×1280 source, ping-pong, chroma key, placed at waist or close-up size (`docs/VIDEO_STUDIO.md` §3). **LatentSync lip-sync and the video2x upscale are switched off** (`docs/VIDEO_STUDIO.md` §4, "As asked"; §6 "The presenter's lips do not move with the voice"). `recommendAvatars` (`server/video.ts:110`) picks a pose per slide and alternates sides.
- **The video is built from the reading.** `makeStoryboard` (`server/video.ts:145`) passes "SOURCES — this week's reading"; part A is "explain the core concept clearly", which is the reading again.
- **Keep:** ≤ 3 bullets and 7-word titles; variety, numbers-from-sources, signs and zeros checks (`storyboardChecks`, `server/video.ts:248`); the "Living 3D scene" worked case for part B; reveals spread over the speech; no silent voice fallback.

## 3. Changes to make

### 3.1 Easy English for an IELTS 6–7 listener, with the real terms kept (D9)
The user set the level: **easy English that a student with IELTS 6–7 can follow** (IELTS 5.5–6.5 ≈ CEFR B2, 7–8 ≈ C1:
[ielts.org](https://ielts.org/about-ielts/ielts-in-cefr-scale)). Write at B2 so an IELTS 6 listener follows it
without effort. **Easier words everywhere except the subject's real terms**: a term that appears in the references or
the course term list (for example *accrual basis*, *burn rate*, *runway*, *working capital*, *cash conversion
cycle*) is said exactly as the literature says it, never replaced by a simpler synonym. The words around it are
simple.

Add an English narration block to the style layer (`shared/style.ts`, brief 01) and use it in the storyboard prompt:
- **Words:** everyday words a B2 learner knows. Choose the common word: "use" (not "utilise"), "help" (not "facilitate"), "show" (not "demonstrate"), "about" (not "approximately"), "start" (not "commence"), "enough" (not "sufficient"), "find out" (not "ascertain"). No idioms ("rule of thumb", "in the red"), no phrasal-verb chains, no humanizer word-list words (brief 01 §3.5 b).
- **Terms:** keep every term from the course term list (`terms[].en`) and from the admitted references exactly. When a term first appears in the video, add a short plain explanation in the same or the next sentence ("Runway is how many months the cash will last."), even though the reading and glossary already taught it.
- **Sentences:** one idea per sentence, 8–18 words, active voice, the subject first; numbers said simply ("about twelve million rupiah", not "approximately IDR 12.4 million" unless the exact figure matters).
- Warm, conversational lecturer tone ("you", "let's look at"), positive, not salesy.
- Speech speed default 0.95 for Prof. Arman's voice; `WPM` for length estimates measured on test clips.
- **Slide text** follows the same word rule (titles ≤ 7 words, bullets in common words, real terms kept).
- Check `narration_level` (check), deterministic:
  - average ≤ 16 words per sentence, none over 25;
  - **vocabulary:** words not in the common-word lists and not on the course term list ≤ 3% of the narration's words; list the words found so the lecturer sees them. Common-word lists: the [New General Service List and New Academic Word List](https://www.newgeneralservicelist.com/) (Browne, Culligan, Phillips; CC BY-SA 4.0). Ask the user before downloading them; store them in `shared/wordlists/` with their licence notice and source URL, and add them to `docs/THIRD_PARTY_NOTICES.md`;
  - no word from the "hard word → easy word" table above, no idiom from a small banned list.
- Prompt self-check (in the storyboard prompt, no extra call): "Before you answer, find any word a B2 learner may not know that is not a course term, and replace it."

Pronunciation of Indonesian words in English speech (PT-0033, PT-0420):
- New `spoken` field per slide: the text sent to speech. It is generated from the narration by a `speakable()` pass: numbers as words in English ("Rp12.5 million" → "twelve point five million rupiah"), Indonesian names and terms kept but listed for a listening check.
- First check whether the MiniMax speech endpoint on fal accepts a pronunciation dictionary; if it does, keep one per course (lecturer-editable). If not, the lecturer can give a respelling per name, used only in `spoken`; slides and subtitles keep the true spelling.

### 3.2 Excellent Indonesian subtitles
- **Write the subtitles with the narration, sentence by sentence.** The storyboard returns `narration: [{ en, id }]` pairs (one pair per English sentence); the lecturer reviews both in the storyboard step. The translator rules: natural Indonesian, same meaning, the course term list, numbers in Indonesian form ("Rp12,5 juta", "35%", "0,4"), ≤ 84 characters per pair or split into two cues inside the same sentence.
- **Time each sentence from the real audio.** Speak each slide in one call (whole sentences only: never split a sentence across calls, which caused the broken intonation in PT-0041). Then get sentence times, in this order of preference: (a) timestamps returned by the speech endpoint, if it offers them; (b) local forced alignment of the English audio against the known English text (for example a small Whisper model with word timestamps, run on this computer, no cost); (c) the current character-share split as the last fallback, flagged as `check`. Report which one was used.
- **Cue rules** (`subtitleChecks`), from Netflix's [Indonesian Timed Text Style Guide](https://partnerhelp.netflixstudios.com/hc/en-us/articles/216009727) and [General Requirements](https://partnerhelp.netflixstudios.com/hc/en-us/articles/215758617): ≤ 2 lines × 42 characters, one line when it fits; ≤ 17 characters per second (adult programmes); each cue ≥ 1.2 s (stricter than Netflix's 5/6 s, for readers of a second language) and ≤ 7 s; no cue starts before the previous ends (`fix`); every English sentence has its Indonesian line (`fix`). Line breaks after punctuation or before a conjunction or preposition; never between a noun and its adjective, a first and last name, or a verb and its negation. Use the single "…" character. English terms kept in the subtitle (on the term list as `keepEnglish`) in italics, as Netflix does for foreign words.
- **One number format** per course: `normalizeNumbers()` on subtitle text; `sub_numbers` (check) flags mixed forms in a video (PT-0768).
- **Readable and visible:** default size `l` (40 px) or larger; band raised to y ≈ 930 so player controls do not cover it; logo strip moved off the band (top-right). Preview at 1366 × 768 in the Video studio.
- **No stacking:** the student package gets the burned-in MP4 only; caption files go to the production package (accessibility copies).

### 3.3 The video has its own job (not a repeat of the reading)
- From brief 07, every video item has a `job`: `demonstration`, `worked_case`, `decision_walkthrough` or `visual_explainer`. A summary of the reading is not allowed.
- `makeStoryboard`: pass the reading as **"WHAT STUDENTS HAVE JUST READ (in Indonesian): they know these concepts and terms. Do not explain them again from the start; show them in action and answer the questions the reading asked them to watch for"**, plus the week's core concepts, the reading's "Sebelum menonton video" questions (brief 02) and the job.
- First slide: one sentence on what the student will see and why ("In this video you will see how …"), with its Indonesian subtitle.
- Part A default job: `visual_explainer` (the hardest core concept drawn as a moving diagram) or `demonstration`. Part B: `worked_case` (keep the case flow and the 3D scene). The case must differ from the reading's small example.
- Check `overlap` (check): share of the narration's 6-word sequences that also appear in an English translation of the reading ≤ 10%, or simpler: share of slide titles that repeat reading headings ≤ 30%. Show the overlapping parts.

### 3.4 Visuals point at what is being said
- Use the sentence times from 3.2: each slide part appears when the sentence that names it starts (match the part's label in the English sentence; fall back to the even spread).
- The part being explained gets a highlight (ring or underline); earlier parts dim slightly. CSS in the slide page, no image AI.

### 3.5 A better Prof. Arman (D2)
The presenter stays on by default. Raise quality in this order, testing each on one 20-second clip before any full
video (**each test is paid: ask the user first, with the count**):

1. **Lip-sync.** Re-test LatentSync (used for the Modules 10–11 benchmark, switched off on request: `docs/VIDEO_STUDIO.md` §4) and one or two other lip-sync models available on fal, on the same clip. Show the lecturer the clips side by side; the lecturer picks one or keeps it off. When on, sync only slides whose voice changed (cache by voice-clip hash). Re-tune the chroma key on synced clips (the Module 10 key ate into the blue suit after upscaling).
2. **Sharpness.** Upscale each of the 4 gesture loops once (offline, cached; video2x or similar), compare at the real on-screen size, keep the originals. If the upscale looks artificial, ask the production team for new 1080p (or higher) green-screen recordings; the app should accept higher-resolution loops with a matching `norm` setting.
3. **Calm, natural movement.** Default to the calm one-hand loop; use other gestures only on the slide's key sentence; at most one pose change per slide, with a short crossfade (no hard cut, no visible ping-pong reversal). This answers both "more gestures and expression" (PT-0184) and "too much movement" (PT-0583).
4. **Size and place.** Waist size on title, transition and summary slides; close-up and small (≤ 25% of frame width) on dense content slides; never over content (existing rule). Research: the instructor's size on screen changes the effect.
5. **Never disappears by mistake** (PT-0040). Check `presenter_track` (fix): on every slide where the plan says presenter on, the rendered presenter track has no gap longer than 2 frames.
6. **Clean sound.** After speech: loudness normalised to −16 LUFS (±1), peak ≤ −1 dBFS, export AAC 192 kbps; detect clipping, crackle and isolated breath bursts ("hah") with a simple energy/zero-crossing scan; flag silences longer than 1.5 s inside a sentence. Check `audio_clean` (check) lists the slide and time. Use the
bundled `ffmpeg-static` for this (`ebur128` or `loudnorm` to measure, `silencedetect` for gaps); no new tool is needed
(`11_AGENT_SKILLS.md`).
7. **Tone.** Narration prompt asks for a warm, positive lecturer voice; speech speed 0.95. Students praised a calm, clear lecturer who is "tidak terlalu cepat dan to the point" (PT-0400) and named flat intonation as a problem (PT-0182, PT-0394, PT-0760).

## 4. Keep

English narration; Prof. Arman's cloned voice; real cases with the source said aloud; the 3D worked-case scenes;
numbers-from-sources and sign checks; short slides; separate lecturer approval of storyboard, voice and final video.

## 5. Acceptance criteria

On one fresh video pair (A and B) of the local test course:
1. Storyboard: every English sentence has an Indonesian pair; `narration_level` passes (sentence length; ≤ 3% words outside the common-word lists and the term list); every term from the term list used in the video is said exactly as listed and explained in plain words at first use; the first slide states the purpose; `overlap` passes; the video job is not a summary.
2. Subtitles: 0 overlaps; every cue 1.2–7 s; ≤ 2 × 42 characters; ≤ 17 characters per second; one number format; drift ≤ 0.3 s on 10 random cues (listen and note times; say which timing method was used).
3. Subtitles readable at 1366 × 768 and not under the player bar (screenshot); the student zip has no `.vtt`/`.srt` next to the MP4.
4. Presenter: the lecturer has compared lip-sync options on a test clip and chosen; `presenter_track` passes; at most one pose change per slide.
5. Sound: `audio_clean` passes or each flag was heard and accepted by the lecturer; loudness −16 ±1 LUFS.
6. Existing videos are unchanged until the lecturer remakes them.
7. `npm run typecheck` passes.

## 6. How to verify

- Storyboards and subtitle text are text calls: free to repeat.
- **Paid, ask first:** lip-sync test clips (one per model), upscale test, voicing and rendering the two test videos. Give the count and expected cost before each.
- Report: the sentence-pair table for one slide, the drift table, two screenshots, the lip-sync comparison choice, the audio check output.

## 7. Out of scope

Video loading, buffering, Safe Exam Browser playback (platform, brief 09). Re-filming Prof. Arman (production; the app
only needs to accept better loops).

## 8. Open choices for the lecturer (inside this brief, not new decisions)

Which lip-sync model (after the side-by-side test); whether to request new green-screen recordings if upscaling is
not good enough.
