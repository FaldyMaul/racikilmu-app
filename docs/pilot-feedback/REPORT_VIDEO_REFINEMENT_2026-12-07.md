# Report to the master agent: video refinement, round 1 (subtitles and presenter sharpness), 2026-12-07

**Current state:** see [REPORT_VIDEO_BUILDER_2026-12-08.md](REPORT_VIDEO_BUILDER_2026-12-08.md). This file is the history.

**Role and task:** video refinement agent. The user asked to refine video, avatar and speech: keep the MiniMax English speech and the current loudness, make subtitle timing readable (with delay), use an upscaled avatar, and leave the video loop and lip-sync for the next round. The user then approved free open-source tools, asked for research on how film subtitles are designed, and accepted the longer render.

**State:** built and tested locally on branch `pilot-feedback`, on top of `32c4e1e`. **Not committed.** Technical evidence only: no human has watched a video with sound, and this is not an academic, PITCheck or release approval.

## 1. Result

| | Before | After |
|---|---|---|
| Subtitles that appear at the instant the slide changes (V1A + V1B) | 22 | 0 |
| Subtitles glued to the previous one (no gap) | 39 | 0 |
| Flicker gaps under 0.5 s | 49 | 0 |
| Subtitles over 17 characters a second | 17 | 4 (17.9 to 18.9) |
| Fastest subtitle | 51.5 characters a second | 18.9 |
| Subtitles shown under 1.2 s | 1 | 0 |
| Sentence times come from | pauses | the words heard (22 of 22 slides) |
| Subtitle text, large size | 40 px, box wider than the text | 46 px, box hugs the text |
| Presenter picture keyed from | 720×768 | 1440×1536 |
| V1B length (14 slides) | 481.3 s | 492.5 s (+0.8 s a slide) |

Measured on the real MiniMax audio of test course `4c1cde5967` (V1A 8 voiced slides, V1B 14), on a scratch copy, with the same measurement for both columns.

**Unchanged:** speech model and voices; loudness (the sample render measured −16.01 LUFS on the mono voice, peak −1.5; the stereo file measures −13.0, see §12). The speed changed later with the Module 11 setup (§10).

## 2. What changed

**Slide timing.** The slide appears 0.5 s before the voice and stays 0.9 s after it (was 0 and 0.6).

**Which words are said when.** fal's MiniMax endpoint returns only the audio and its length ([no timestamps](https://fal.ai/models/fal-ai/minimax/speech-2.8-turbo/llms.txt)). [whisper.cpp](https://github.com/ggml-org/whisper.cpp) now listens to each clip on this computer and the heard words are matched to the known script. A pause beside the heard word gives the exact edge. If it is missing or hears too little, the pause method is used and the slide is marked.

**Reading time.** A subtitle stays up to 1 s after its sentence; subtitles are 2 frames apart or at least 0.5 s apart; a too-fast one stays longer and the next may start up to 0.5 s later.

**Design.** White sans-serif on one translucent box that hugs the words; 46 px; centred at the bottom, moved slightly away from the presenter; two lines at most; a line never ends on a conjunction, preposition, negation or helper word. The translator now writes numbers above ten, money and percentages as digits. The studio preview uses the same size, position and line breaks.

**Presenter.** video2x upscales each gesture loop once, before the green screen is removed. Free and local.

- Shader `anime4k-v4-a+a`, as in the guide and Module 11 (§10). It draws somewhat harder lines on a close-up face than `anime4k-v4-c`.
- A host without video2x, or in low-memory mode, uses the 720×768 loop. `built.presenterSize` records which was used.

**Files:** `shared/subtitles.ts`, `shared/video.ts`, `shared/style.ts`, `shared/course.ts`, `server/video.ts`, `server/whisper.ts` (new), `server/upscale.ts` (new), `server/library.ts`, `src/pages/course/video/{VideoEditor,Stage,Inspector}.tsx`, `src/styles/editor.css`, tests (`shared/subtitles.test.ts`, `shared/video.test.ts`, `server/{whisper,upscale,subtitle_style}.test.ts` new), `.env.example`, `docs/VIDEO_STUDIO.md` §14, `docs/03_PROMPT_GUIDE_MAP.md`. The changes to `00_README.md`, `DIRECTOR_REPORT_2026-12-07.html` and `MODULE_COMPARISON_2026-12-07.md` in the working tree are not mine.

**Checks:** `npm run typecheck` passes; `npm test` 286 of 286.

## 3. What the research says, and what was not adopted

| Source | Rule | Here |
|---|---|---|
| [Netflix timing](https://partnerhelp.netflixstudios.com/hc/en-us/articles/360051554394-Timed-Text-Style-Guide-Subtitle-Timing-Guidelines) | start with the audio; stay at least 0.5 s after it; gaps of 2 frames or 0.5 s and more; end 2 frames before a cut | followed (slide changes are the cuts) |
| [Netflix Indonesian](https://partnerhelp.netflixstudios.com/hc/en-us/articles/216009727-Indonesian-Timed-Text-Style-Guide) | 2 lines × 42, ≤ 17 characters a second, numbers above ten as digits | followed; 4 subtitles slightly over speed |
| Netflix Indonesian | shorter line on top | only when two breaks are about equal: forcing it would split phrases such as "piutang usaha" |
| [DCMP Captioning Key](https://dcmp.org/captioningkey/print) (educational captions) | white sans-serif, translucent box especially on light backgrounds, keep clear of faces and graphics | followed |
| DCMP | multi-line captions left-aligned; at most 6 s | not adopted: centred and 7 s, as Netflix does for Indonesian |

Neither Netflix nor DCMP gives a font size. The BBC guide could not be fetched, so no BBC rule is claimed. I found no study on subtitle speed for this exact case (Indonesian subtitles under English lecture narration).

## 4. Evidence for the timing

Word timing and the pause method disagreed by more than 0.6 s at 8 of 96 sentence starts. I cut the audio at both times and transcribed the cuts: the word time began with the sentence's opening words in all 8, the pause time in none. This uses the same recogniser, so it is not fully independent; 5 places confirmed earlier with the Windows speech recogniser agree with it too.

## 5. Not verified

- Nobody has listened to or watched the result in real time.
- The studio preview was not clicked in a browser.
- The sample used one image slide and one designed slide; the other layouts and the reveal animation were not watched.
- Hermawan's loops were not upscaled or looked at.
- The box style was checked with the Windows ffmpeg build only, not on the hosted Linux server.
- The new number rule applies to new translations; it was not run (no text calls were made after it).
- Lip-sync with the new lead-in was not run (paid).

## 6. Costs and effects

- Paid media calls: **none**. Two text calls earlier for Indonesian sentence pairs: $0.0017.
- Downloads, both MIT, SHA-256 checked, in `RacikIlmu/tools/whisper/` (outside the repository): `whisper-bin-x64.zip` (9 MB, release `b5907`) and `ggml-base.en.bin` (148 MB).
- Word timing adds about 4 s a slide, each time voices are made and each time a video is built.
- Rendering with the upscaled presenter takes about twice as long (accepted by the user).
- **Hosted server:** it has neither tool, so it keeps pause timing and the 720×768 presenter until someone installs them (Linux builds, memory to be measured).
- Existing courses keep their saved subtitle position and size choice (older ones: `y 995`, medium). Slide content moves up slightly where the large size is used.

## 7. Sample files (git-ignored: they show a real person)

`server-data/reports/video_2026-12-07/`

- `sample_two_slides.mp4` and `.srt`: close-up on the right, then waist on the left. Rendered with Prof. Arman over the Hermawan audio of this test course, so voice and face do not match.
- `video_frames.png`, `subtitle_sizes_40_46_52.png`, `upscale_shaders.png` (current, `v4-a`, `v4-b`, `v4-c`).

## 8. For the user

Watch the sample with sound and say whether the 0.5 s lead, the 1 s hold and the 46 px size feel right.

## 9. Next round (held, as asked)

Avatar video loop and lip-sync: LatentSync and other models on one clip each (paid: count and cost to be given first), upscaling the lip-synced clips after generation, loop smoothness and gesture changes, and caching each keyed loop to win back render time.

## 10. Module 11 setup applied (same day, later request)

The user asked for Module 11's voice, models, avatar, logo place, subtitle size and position, and closing scene to be the app's setup, and for the changes to be checked against the latest feedback. The full table is in `docs/VIDEO_STUDIO.md` §15.

- **Changed to match:** Arman's speed 1.0 (was 0.95); Module 11's speech settings and text clean-up; LatentSync guidance 1.5 (was 1.0); lip-synced clips upscaled before keying; upscale shader `anime4k-v4-a+a`; partner logos flush bottom right (new courses).
- **Already the same:** speech model and voice ID, avatar loops, framing and positions, closing logo clip, LatentSync switched on in the local `.env`.
- **Not copied:** keying (Module 11's `colorkey` made the suit see-through when reproduced here); loudness (kept at −16 on the user's earlier instruction).
- **Open, needs the user:** subtitle size and position (Module 11's 32 px at y 995 against five "too small" comments).
- **Against the feedback:** speed 1.0 gives up brief 03's calmer 0.95. Comments on pace are mixed (too fast: PT-0139, PT-0200, PT-0403, PT-0406, PT-0648; too slow or slow: PT-0173, PT-0202).
- **Checked:** `npm test` 300 of 300 (some tests belong to another session working in the same folder), typecheck clean; a free two-slide render in lip-sync test mode (`sample_module11_setup.mp4`), 6 minutes for 71 s of video.
- **Not run:** a real LatentSync clip or a new Arman voice clip (paid). A full video (test course V1B: 6 presenter slides, 245 s of presenter) may take about 20 to 25 minutes to render on this computer (estimate from the samples, not measured; an earlier "50 minutes" counted every slide).
- Pictures: `subtitles_module11-top_current-bottom.png`, `closeup_module11-left_softer-right.png` (left is Module 11's shader).

## 11. The user's choices on the Module 11 setup (same day)

This replaces the speed, subtitle and close-up lines of §10.

- **Speed:** 0.95 again for Prof. Arman (1.0 was too fast).
- **Subtitles:** slightly bigger, 50 px (was 46), same place.
- **Close-up:** 640 px (was 780), on the bottom edge and fully inside the frame.
- **One-hand gestures:** mirrored so that the hand reaches to the slide ("Making a point" when Arman stands on the left, "Explaining" when on the right). Mirroring also moves the wristwatch to the other wrist.
- **Lip-sync:** on by default. The app shows fal's list price under the switch and in the cost table: $0.20 a clip up to 40 seconds, then $0.005 a second. `LIPSYNC_ENGINE=none` switches it off. A hosted copy that is deployed without that line will pay for lip-sync.
- **Still not run:** a real LatentSync clip or a new voice clip (paid).
- **Checked:** a free three-slide render in lip-sync test mode (`sample_new_setup_closeups.mp4`) with both close-ups and the mirrored gestures; the cost table code gives 6 clips, about $1.20, for V1B. The studio screen itself was not looked at (browser extension not connected).

## 12. First real lip-sync clip (8 December 2026)

Approved by the user: one slide, one Arman voice clip and one LatentSync clip (list price about $0.20 for the lip-sync plus the voice; the actual bill was not seen).

| | Result |
|---|---|
| Calls | 1 voice, 1 lip-sync, on the scratch copy; no text AI, no bucket |
| Voice | 30.3 s for 68 words, about 135 words a minute at speed 0.95; subtitle times from the heard words |
| Lip-sync | the mouth opens and closes with the speech (still frames); the clip covers all the speech |
| Picture | upscaled clip: clean edges, no green fringe, sharper eyes than the raw clip |
| Time | 591 s for a 35 s video, of which fal took 7 minutes |

- **Not checked:** by ear. The user should watch `sample_real_lipsync_slide13.mp4`.
- **Changed:** the app waits 30 minutes for a lip-sync clip (was 15), so a slow one is not paid for and then dropped.
- **Render time corrected:** a full video with 6 presenter slides may take 30 to 40 minutes (estimate from one clip; fal's queue varies). This replaces "20 to 25 minutes", which left out the wait for fal.
- **Loudness corrected:** −16 LUFS is measured on the mono voice. The finished stereo files measure −13 LUFS (this one −13.6), about 7 dB louder than a finished Module 11 video (−20.3). It has been so since the app's first version and is kept on the user's instruction.
- The app's length estimate assumes 109 words a minute; this clip was 135. Not changed from one sample.
- Files in `server-data/reports/video_2026-12-07/`: `sample_real_lipsync_slide13.mp4`, `real_voice_arman_slide13.mp3`, `real_lipsync_raw_slide13.mp4`, `real_lipsync_raw-left_sharpened-right.png`.

## 13. Slower voice, smaller and lower subtitles (8 December 2026)

The user found the speech still too fast and the subtitle too big, and asked for it nearer the bottom, checked against Module 10.

| | Before | Now | Module 10 (11 is the same) |
|---|---|---|---|
| Arman's speed | 0.95 | 0.85 | 1.0 |
| Subtitle size (large) | 50 px | 42 px | 32 px |
| Subtitle box ends at | y ≈ 975 | y 1020–1025 | y 1025 |

- **Pace, measured:** Modules 10 and 11 average 115 and 117 words a minute (351 and 345 clips). The one app clip spoke 137 at 0.95, so faster than the modules although its setting is lower. The cause is not known; narration word length is the same (4.7 letters). While talking: 161 words a minute against 141 and 144.
- **Expected at 0.85:** about 123 words a minute (scaled from one clip, not measured).
- **Checked free:** box edges measured with the longest lines (clear of the logo by 19 px, 1 px under the slide content); the paid slide rebuilt with the new subtitles, reusing its voice and lip-sync clip.
- **Trade-off:** brief 03 §3.2 had raised the band so the player's control bar would not cover it. The platform notes (09) and QA plan (10) were reworded; if the note was already sent, the team needs the new sentence.
- **Previews:** `sample_real_slide13_new_subtitles.mp4`, `preview_pace_085_slide13.mp4` and `preview_voice_080.mp3` (stretched on this computer, not new voice renders), `subtitles_module10-top_new-bottom.png`.

## 14. Speed 0.92, lower and longer subtitles (8 December 2026)

The user set the speed to 0.92, asked for the subtitle lower and longer (a whole sentence, or cut at a comma or linking word), and still found the subtitles too fast.

| | §13 | Now |
|---|---|---|
| Arman's speed | 0.85 | 0.92 |
| Subtitle box ends at | y 1020–1025 | y 1050–1055 |
| Line length, longest stay | 42 characters, 7 s | 50 characters, 10 s |
| Sentences of the test course shown whole | 68% | 81% |

- **Cuts:** after a comma first, then before a clause word, then before a preposition. On the test slide the old rules had cut "jangka / pendek" and "pendek / dengan klien"; 10 subtitles are now 9, all at natural breaks.
- **Also fixed:** a worked-example frame reached about 19 px under a two-line subtitle.
- **Still fast:** the test slide's Indonesian is 531 characters for 30 s of English speech, about 17 characters a second, the top of the limit. Longer subtitles do not change that rate; a slower voice or a shorter translation would. 0.92 is faster than the 0.85 of §13.
- **Checked free:** box edges with the longest lines (right edge at most x 1437, logos start at 1442); the paid slide rebuilt, reusing its voice and lip-sync clip.
- **Previews:** `preview_092_full_sentences_slide13.mp4` (stretched on this computer), `sample_real_slide13_full_sentences.mp4` (original 0.95 voice).
