# Report to the master agent: video builder refinements, 7 and 8 December 2026

**Read this one first.** It gives the current state. The history of each round, with its measurements and sources, is in [REPORT_VIDEO_REFINEMENT_2026-12-07.md](REPORT_VIDEO_REFINEMENT_2026-12-07.md) (§1 to §14); where the two differ, this file is newer.

**Role and task:** video refinement agent. Over several rounds the user asked to improve the video builder (subtitles, voice pace, presenter, lip-sync, Module 10/11 house style), then to check that it is all in the app and to report it.

**State:** built and tested locally, branch `pilot-feedback` on top of `32c4e1e`. **Not committed, not pushed, not deployed.** Technical evidence only: this is not an academic, accessibility, PITCheck or release approval.

## 1. Current video setup

| Setting | At `32c4e1e` | Now | Modules 10 and 11 |
|---|---|---|---|
| Prof. Arman voice speed | 0.95 | **0.92** | 1.0 |
| Hermawan voice speed | 0.9 | 0.9 (not changed) | |
| Subtitle size (Large, the default) | 40 px | **42 px** | 32 px |
| Subtitle bottom place | y 930 | **y 1020** (box ends y 1050 to 1055) | box ends y 1025 |
| Subtitle length | 2 × 42 characters, up to 7 s | **2 × 50 characters, up to 10 s** | |
| Lead-in and pause per slide | 0 s and 0.6 s | 0.5 s and 0.9 s | |
| Sentence times | from pauses | from the words heard (local whisper.cpp) | |
| Close-up presenter | 780 px | 640 px, inside the frame | |
| Presenter picture | 720×768 | upscaled 2× before keying (local video2x) | upscaled |
| One-hand gesture | as filmed | mirrored when it would point off the screen | |
| Lip-sync | off unless set | **on by default** (paid, fal LatentSync, guidance 1.5) | on |
| Partner logos | top right | flush bottom right | bottom right |
| Loudness | −16 LUFS on the mono voice | not changed | finished file −20.3 |

The user set speed, size, place, length and lip-sync by watching samples. Pace was tried at 1.0, 0.95 and 0.85 before 0.92.

## 2. What the video builder does now

**Subtitles**
- A whole sentence is one subtitle when it fits two lines of 50 characters. On the test course that is 81% of sentences (68% before).
- A longer sentence is cut after a comma, else before a word that opens a clause (*karena, sehingga, untuk, misalnya* and similar), else before a preposition. A piece under 25 characters is avoided.
- A long bottom line moves left so it misses the logos. Slides and worked-example frames leave room for two lines.
- New translations are asked to be short: every number, name, term and step kept, about as long as the English sentence, under 100 characters. Before, the rule was "keep the full meaning (no summarising)". **This changes what students read and has not been run** (paid text call).

**Presenter and lip-sync**
- One LatentSync clip for each slide with the presenter, kept until the voice or gesture changes. A failed clip stops the build with the reason.
- The app shows fal's list price ($0.20 a clip up to 40 s, then $0.005 a second) in the cost table and under the lip-sync switch.
- The time estimate now counts the wait: about 6 minutes a clip, made one after another. The app waits up to 30 minutes for one clip.

**Studio screen**
- The canvas draws the subtitle at the video's size. Before, it set the same number in CSS as in libass, so it showed subtitles about a third too big.
- While nothing plays, the canvas shows the first subtitle cut as the video cuts it (it showed the sentence chopped at 90 characters).
- The set-up screen and the "Make the video" dialog no longer say the mouth does not move.

**Existing courses**
- A subtitle left at an old default (y 930, 990 or 995) moves to y 1020. A course still on the first default (y 995, Medium) also moves to Large. A place or size the lecturer chose stays.
- A voice already recorded keeps its old speed until it is recorded again (paid). A finished video must be made again to show the changes.

## 3. How it was checked

| Check | Result |
|---|---|
| `npm run typecheck`, `npm run build` | clean |
| `npm test` | 333 of 333 (some tests belong to another session working in the same folder) |
| The app's own server on a copy of the test course, no keys | old positions moved on opening; "make" built the video with 9 subtitles; usage counters unchanged |
| Studio screens in a headless browser | canvas (one subtitle line 571 px wide, 586 px in the video), Look tab price (6 clips, about $1.23), set-up cost table, "Make the video" dialog |
| Box edges drawn by libass, longest lines | right edge at most x 1437 (logos start at 1442), bottom at most y 1055 |
| One real paid slide (user approved) | 1 voice and 1 lip-sync call, list price about $0.23; the bill was not seen |

Scripts and previews are outside Git: `server-data/reports/video_2026-12-07/` (shows a real person). The newest preview is `preview_092_full_sentences_slide13.mp4`; its voice is the 0.95 recording slowed on this computer, not a new 0.92 recording.

## 4. Not verified

- A voice recorded at 0.92. The length estimate still assumes 109 words a minute; the one app clip spoke 137 at 0.95, Modules 10 and 11 spoke 115 to 117 at 1.0, and the cause of the gap is unknown.
- The short-translation rule (no text call was made). On the test slide the old translation runs at about 17 characters a second, the top of the limit, and the app flags it "Check".
- A full video with lip-sync. The 36 to 40 minute estimate comes from one clip.
- Whether the lips match the sounds (nobody has reported listening for it).
- **The hosted server.** It has no Segoe UI (its image installs Liberation and Noto), so lines will be drawn in another font and may be wider than measured here. It has no video2x or whisper.cpp either.
- Hermawan's presenter loops upscaled or lip-synced.

## 5. Decisions needed before this goes further

1. **Deploying turns paid lip-sync on for the hosted copy.** `render.yaml` does not set `LIPSYNC_ENGINE`, and every push to `main` redeploys. Choose before merging: leave on, or set `LIPSYNC_ENGINE=none` there.
2. **Player control bar.** The subtitle was raised to y 930 so a player's bar would not cover it (brief 03 §3.2). The user chose the bottom. The platform note (`09_NOTE_FOR_PLATFORM_TEAM.md`) now asks for a bar that hides while playing; if it was already sent, send the new sentence.
3. **Longer than the subtitle standard.** 2 × 50 characters and 10 s exceed Netflix Indonesian (2 × 42, 7 s). It is the user's choice; the 17 characters a second limit is unchanged.
4. **Size against feedback.** 42 px is larger than Modules 10 and 11 (32 px), which five students called too small (PT-0178, PT-0398, PT-0581, PT-0592, PT-0599).
5. **Local-render work.** `docs/LOCAL_RENDER_SPEC.md` still says no lip-sync (§7) and describes the old 84-character splitting. Whoever merges `local-render` must bring it in line with this report.

## 6. Suggested next improvements for the video builder

1. Record one voice clip at 0.92 and translate one slide with the new rule (both paid, small). Compare pace and reading speed, then correct the 109 words a minute estimate.
2. Make the lip-sync clips in parallel (two or three at a time) to shorten the 36 minutes. Check fal's limits first.
3. Offer "shorten the subtitles" for existing videos, so old long translations can be redone on purpose, with the price shown. Nothing is rewritten without the lecturer asking.
4. Ship one subtitle font with the app (for example Noto Sans) so Windows and the hosted server draw the same widths, then re-measure the logo margin.
5. Presenter video loop: smoother joins and caching each keyed loop (held since round 1).

## 7. Handoff record

| Field | Content |
|---|---|
| Inputs | `32c4e1e`; `projects/module-10` and `module-11` guides, scripts and finished videos (read only); test course `4c1cde5967` (copy) |
| Outputs | code and tests below; this report; `docs/VIDEO_STUDIO.md` §14 and §15 |
| Run, profile, graph versions | none: this is product code, no course run |
| Affected content keys | none in any course; test slide V1B slide 13 on a copy |
| Source gaps | no study found on subtitle speed for Indonesian subtitles under English lecture speech |
| Visibility | students see the video; the student package has no `.vtt`/`.srt` next to it; cost texts are lecturer-only |
| Accessibility, language | burned-in Indonesian subtitles; caption files kept in the production package; reading speed checked in the app |
| Maturity | technical checks passed; user has viewed samples; no academic, PITCheck or release review |
| Invalidated | videos made before show the old setup until made again; their approval is asked again then |
| Next checkpoint | the user's answer on §5.1, then commit |

**Video files changed:** `shared/{video,subtitles,style,course}.ts`, `server/{video,library,fal,case_scene}.ts`, `server/{whisper,upscale}.ts` (new), `src/pages/course/video/{VideoEditor,Stage,Inspector,Start,cost}.tsx`, `src/styles/editor.css`, `.env.example`, `README.md`, `docs/{VIDEO_STUDIO,03_PROMPT_GUIDE_MAP}.md`, `docs/pilot-feedback/{09_NOTE_FOR_PLATFORM_TEAM,09_PLATFORM_AND_EIL_HANDOFF,10_QA_TEST_PLAN}.md`, tests `shared/{subtitles,video}.test.ts`, `server/{house_style,subtitle_style,whisper,upscale}.test.ts`.

The working tree also holds another session's uncommitted work (web search for real cases, and other course-builder files). Commit the two separately; `server/video.ts` and `shared/course.ts` may hold changes from both.

**Local tools** (outside the repository, free and open source): `RacikIlmu/tools/whisper/`, `RacikIlmu/tools/video2x/`.
