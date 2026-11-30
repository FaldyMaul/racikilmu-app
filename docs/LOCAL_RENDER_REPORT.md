# Making videos on the lecturer's computer: report on phases 0, 1 and 2

**Written 2026-11-30** by the local-render developer session. It follows `docs/LOCAL_RENDER_SPEC.md`.

**Where the work is:**
- Git worktree `../racikilmu-localrender`, branch `local-render`, created from `9b0f90a`.
- Nothing is committed or pushed.
- Measurements ran on a mirror copy of `server-data` (course `4c1cde5967`) with **no `.env`**, so no fal key was present and no paid call could happen.

## Verdict

**Go for option A: making the video in the lecturer's browser (Chrome or Edge).**
- The browser spike met every pass mark in the spec on this laptop, in both Chrome 158 and Edge 158.
- It made the real 9-slide V1A video faster than the server's own pipeline does on the same laptop (306 s against 432 s).

Three things need care in phase 3:
- **Memory outside the tab.** The tab itself stays at 0.6–0.8 GB. Chrome's separate GPU process adds about 1 GB, so the whole browser peaks at 1.8–2.1 GB.
- **Not yet tested:** macOS, hidden tabs, weaker laptops.
- **The presenter clip** costs the most time. It can be made cheaper.

**Stopped here, as the spec asks (D2): the next step is your choice.**

## Phase 0: baseline (the server's current code, unchanged)

Video: V1A, 9 slides, Prof. Arman, logo strip, Indonesian subtitles burned in, closing clip.
- Length: 271.72 s plus the 3.07 s closing clip, 274.8 s in all.
- Normal mode (not low-memory), Windows 11, headless Edge 158.

| Step | Time | Peak memory (Windows working set) |
|---|---|---|
| Drawing the 9 slides (browser + one ffmpeg segment per slide) | 211.5 s | Edge 942 MB |
| Joining the voice | 0.5 s | |
| Final pass (presenter, logos, subtitles, closing clip; x264 medium) | 219.9 s | ffmpeg 1,872 MB |
| **Whole video** | **431.9 s** (1.57 s per video second) | **1,979 MB** all processes together |

- Output: 25,480,563 bytes.
- The brief measured 1,195 s in low-memory mode for the same video. Normal mode is 2.8× faster here.
- **Live hosts (your answer): Render only.** On Render free (512 MB), making videos crashes the server (QA report 6, F9). So local render is a fix, not a nice-to-have.

## Phase 1: the render plan

### What changed

| File | Change |
|---|---|
| `shared/render.ts` (new) | The `RenderPlan` type and the pure helpers every video maker shares: `timeline`, `pageReveals`/`pageContinuous` (read from the page markup), `frameTimes`/`frameHolds`/`framePictures` (which pictures to take and which one shows in each frame), `cues`, `wrap2`, `subtitleLayout`, `assText`/`vttText`/`srtText`, `finalPass` (the ffmpeg filter graph), `narrationFilter`, `canonical`. No file, ffmpeg or browser access. |
| `server/render.ts` (new) | `planRender(doc, v, style)` returns the plan plus the local path of each file. It writes nothing. `renderWithFfmpeg(plan, io, ctl)` makes the video from a plan. The ffmpeg helpers (`ffArgs`, low-memory mode) moved here unchanged. |
| `server/video.ts` | `assemble()` now writes the pages, then the plan, then `.vtt`/`.srt`, then `renderWithFfmpeg`. It sets `durationSec`, `videoUrl` and `built` exactly as before. |
| `server/slides_html.ts` | `captureSlide` takes the plan's reveal times. `pageMotion()` reads them from the live page, as a check. |
| `server/index.ts` | `GET /api/courses/:id/videos/:vid/render-plan`: read-only and behind `checkAccess`, like every route. |

### What the plan contains

The plan follows spec section 5.2, with a few additions:
- Each `FileRef` carries a `url`.
- Each logo keeps its index `i`, so the server's filter labels stay the same.
- Each presenter group carries its framing filter, its size and an optional `alpha` clip.
- `title` is marked per slide.
- `pageAssets` lists the fonts, the 3D engine and any figures the pages load. They are found from each page's relative links.
- `planHash` is the sha256 of the canonical JSON, which includes every file's sha256.
- Examples: VX `efa52d3d…`, V1A `a4676932…`. The VX plan is 12.8 KB.

One deviation from the spec's wording:
- **The plan step runs two read-only ffmpeg probes:** the closing clip's length and an AI picture's edge colour. Both values are needed inside the plan.
- **It writes nothing.**

### Golden check (required before anything else): passed

`scripts/render/golden.ts` runs `assemble()` of a code snapshot.
- ffmpeg's writing calls are recorded instead of run; probes still run.
- Slide photographs are replaced by a placeholder, but every page is still loaded in the real headless browser.
- It records:
  - every ffmpeg argument list;
  - every frame list, `segments.txt` and `filter.txt` that ffmpeg reads;
  - `subs.ass`, `.vtt` and `.srt`;
  - the video length.

It was run for the old code (`git archive 9b0f90a`) and the new code on the same data copy, with 6 video kinds:
- V1A designed, presenter, logo, subtitles.
- V1A with no presenter, logo, burned subtitles or outro.
- V1A with large subtitles at the top and no box, three logos (one missing, one at a fractional position with 0.55 opacity), and two bust framings with the `point_up` pose.
- V1A with small subtitles in a light box.
- V1B (AI pictures, 6 designed worked-example beats, Hermawan presenter, logo, subtitles).
- V1B with no presenter, logos or subtitles.

| Check | Result |
|---|---|
| Arguments, lists, filter graphs, subtitle files, length: normal mode | **30 of 30 identical** (about 200,000 characters of lists per V1A run) |
| Same, low-memory mode (`RACIKILMU_LOW_MEMORY=1`) | **30 of 30 identical** |
| Reveal times and "moves all the time", plan (from markup) vs live page | **19 of 19 pages identical**, including the 3D world and whiteboard pages |
| Real render of V1A by the new code vs the baseline file | **Byte-identical**: MD5 `ef12b468f1bb93f6af28b26ba1bef964` for both, 25,480,563 bytes, SSIM 1.000000 |

- That run took 551.5 s, compared with 431.9 s for the baseline. It ran at the same time as other tests; with identical ffmpeg arguments the speed is unchanged.
- **Nothing is invalidated**: no existing video needs making again.

**Not built yet from spec 5.3**, because these depend on D2:
- `make` with `where: 'here'`;
- upload, progress and cancel;
- tickets;
- `RACIKILMU_RENDER`;
- `/api/config`.

## Phase 2: the browser spike (option A)

### How it works

The page is `spike/local-render/index.html` with `main.ts`. It is throw-away, not linked from the app, and served by Vite on a spare port.
1. It fetches the render plan.
2. It draws every frame on one 1920×1080 canvas, in the server's order: slide picture, then presenter, then logos, then subtitles.
3. It encodes H.264 with WebCodecs `VideoEncoder`, in constant-quantizer mode (QP 22, hardware encoder).
4. It encodes the AAC audio from an `OfflineAudioContext` mix (48 kHz stereo, each voice placed and cut like the server does).
5. It puts both into an MP4 with Mediabunny and offers the file as a download.

**Slide pictures (method A1, SVG `foreignObject`):**
- The live page runs in a same-origin iframe and is set to time t.
- It is cloned, with its fonts inlined as data URLs.
- The 3D canvas goes in as the canvas element's CSS background, so layout and CSS selectors are unchanged.
- The clone is drawn as an SVG picture.
- A new picture is made only when the plan's `frameTimes` says something moves.
- **Trap found:** Chrome 158 taints the canvas when the SVG is loaded from a `blob:` URL ("VideoFrames can't be created from tainted sources"). A `data:` URL works.

**Presenter:**
- `<id>_<pose>_v2_alpha.webm`: 720×768, VP9 with transparency, made from the green loop with the server's own `keyFilter`. For Arman's `explain_both` pose it is 3.2 MB.
- Made in the mirror copy only, for all 4 Arman poses.
- Decoded with Mediabunny's `CanvasSink` (alpha). The frame shown is the output frame number modulo the loop length, like ffmpeg's `-stream_loop`.
- D1 = yes (your answer: consent is in place).

**MP4 library: Mediabunny 1.66.5** (MPL-2.0, last published 2026-11-26), vendored unmodified with its licence.
- `mp4-muxer` (MIT) is marked deprecated on npm in favour of Mediabunny.
- MPL-2.0 applies per file: using it unmodified is fine. If we change its files, those changes must be published under MPL.

### What the browsers support (Windows 11)

| | Chrome 158.0.8127.37 | Edge 158.0.4370.45 |
|---|---|---|
| H.264 1080p, constant quantizer (hardware) | yes | yes |
| H.264, constant quantizer, software only | no | no |
| H.264, variable bitrate | yes | yes |
| AAC encode / Opus encode | yes / yes | yes / yes |
| VP9 decode | yes | yes |
| HTML-in-canvas (A4), without flags | **present** | **present** |

### Test videos

- **VX** (made for the spike from existing slides and voice clips; no paid call). 4 slides, 118.88 s:
  1. a bar-chart race with counters;
  2. the whiteboard look (rough borders, Segoe Print, marker), a calculation with counters;
  3. a 3D world (moves on every frame);
  4. cards with the presenter.

  Logo strip and dark-box Indonesian/English subtitles on all of them.
- **V1A**: the real 9-slide video, 271.72 s, presenter on 6 slides in 2 poses. The outro is not drawn by the spike yet.

### Results against the pass marks

| Check | Target | Measured | |
|---|---|---|---|
| SSIM per slide (mean) | ≥ 0.97 | VX: 0.9927 / 0.9912 / 0.9867 (3D) / 0.9889 (presenter). V1A: 0.9866 to 0.9948 | pass |
| Lowest single frame | ≥ 0.93 | VX 0.9782; V1A 0.9724; frames below 0.93: **0** | pass |
| Elements | nothing missing or misplaced | 24 VX and 54 V1A side-by-side stills. Checked by eye: titles, icons, counters, chart bars, rough borders, marker, 3D bars and labels, presenter, logo strip and subtitle panels are all present and in place. | pass |
| Fonts | identical | Jakarta, Inter, Segoe Print (whiteboard) and Segoe UI (subtitles) match | pass |
| Duration | within one frame of the plan | VX 118.89 s (plan 118.88); V1A 271.72 s (plan 271.72) | pass |
| Speed | 6-minute video in ≤ 30 min | V1A: **306.5 s for 271.7 s (1.13 s per second) → about 6.8 min for 6 min**. VX: 123.9 s Chrome, 121.2 s Edge (1.02–1.04). Worst slide type, the 3D world: 2.10 s per second → 12.6 min even if all 6 min were 3D | pass |
| Memory | the tab under 1.5 GB | Tab (renderer): **592 MB** (V1A), 765 MB (VX Chrome), 730 MB (VX Edge); JS heap ≤ 97 MB | pass, but see below |
| Browsers | Chrome and Edge on Windows | both made VX with identical quality (SSIM 0.9899 each) | pass (macOS not tested: no Mac here) |

- **SSIM method:** both files were converted to RGB first (`scripts/render/compare.ts`) and compared frame-aligned.
- **Colour tags:**
  - The server's file is tagged BT.601.
  - The browser's file has no colour tag.
  - Reading the browser's file as BT.709 scores 0.9899 and as BT.601 scores 0.9898, so practically the same.
  - PSNR averages about 33.5 dB.

**Same video, both ways (VX):**

| | Browser (Chrome) | Server (headless Edge + ffmpeg) |
|---|---|---|
| Time | 123.9 s | 323.0 s |
| All its processes at peak | 1,931 MB (tab 765, GPU process 1,026, browser 344, utility 197) | 1,760 MB (ffmpeg 1,645, Edge 951) |
| File | 13.8 MB | 10.4 MB |

Stills (server left, browser right):
- `docs/local_render/vx_whiteboard_44.96s.jpg`
- `docs/local_render/vx_3d_world_73.84s.jpg`
- `docs/local_render/v1a_worst_frame_230.20s.jpg`

All stills and logs are in `server-data/_bench/` of the worktree (not in git).

### What I found that phase 3 must handle

1. **Memory outside the tab.**
   - Chrome's GPU process peaks at about 1 GB: hardware encoder, canvas, WebGL.
   - So the whole browser reaches 1.8–2.1 GB, about the same as the server pipeline.
   - The tab stays well under 1.5 GB.
   - On an 8 GB laptop that is fine. On a 4 GB laptop it is tight, so the "weak laptop" QA (11) matters.
2. **The browser is about one frame ahead during fade-ins.**
   - The lowest-SSIM frames are all mid-reveal. Example: the second card at 230.2 s is slightly further along in the browser.
   - `framePictures` should copy ffmpeg's `fps` filter rounding exactly.
3. **Speed: where the time goes.**
   - V1A: presenter decoding 154 s and encoding 114 s of the 306 s.
   - VX 3D slide: copying the WebGL canvas into the picture took 28.7 s for 730 frames.
   - Fixes to try:
     - draw decoded presenter frames directly (`VideoSampleSink`) instead of going through a canvas copy;
     - decode in a worker;
     - copy the 3D canvas more cheaply (HTML-in-canvas does it natively, see item 6).
4. **File size.**
   - QP 22 gives files about 1.3× the server's size: V1A 33.4 MB without the outro, against 25.5 MB with it.
   - A 6-minute video is about 44 MB, under Render's 100 MB upload limit.
   - QP 24 would be closer to the server's size; measure it.
5. **Colour tag.**
   - The browser's H.264 has no colour description and the server's says BT.601.
   - Players may show them very slightly differently.
   - Write the tag when muxing (or after upload, without re-encoding) and check.
6. **Option A4 (HTML-in-canvas) is shipped without flags in Chrome/Edge 158.**
   - The spelling in 158 is `<canvas content="drawable">` with a `drawable` attribute on the child.
   - A short probe (`spike/local-render/a4.html`):
     - drew a same-origin slide iframe into the canvas;
     - the canvas was **not** tainted;
     - drawing took 23–34 ms per frame in Chrome.
   - **But** the WebGL 3D picture came out from a different moment than the rest of the page. One test gave SSIM 0.889 against the server frame; that figure also includes the subtitles and logo, which the probe does not draw.
   - It could replace the SVG method (exact pixels, no font inlining), but only after the 3D timing is solved and Firefox/Safari fallbacks are decided.
   - **Not ready to rely on.**
7. **Not measured: A2 (tab capture).** I did not measure it, because:
   - A1 already passes;
   - A2 needs a "share this tab" click, a visible tab and real-time playback.

   The spec asked for a measurement before rejecting it, so say if you want it.
8. **Not covered by the spike:**
   - the outro;
   - AI-picture slides (the code path exists but VX has none);
   - the light/none subtitle boxes and bust framing in the browser (code exists, untested);
   - the "blocks" look;
   - hidden tab;
   - macOS;
   - Firefox/Safari message;
   - running with the access password on.

   These are in the phase-3 QA list.
9. **Outro on hosted copies.**
   - `assemble()` at `9b0f90a` takes the closing clip only from the original folder (`OUTRO_SRC()`), so Render videos had no outro.
   - Another session reports that main now uses `outroFile()`, and that D4 (logos and outro in the bucket) is decided.
   - The plan here still uses `OUTRO_SRC()`, so the golden check compares like with like. It switches over when merged.

## Coordination

Another Claude session (`racikilmu-app-96`) has **uncommitted** changes in main's `server/video.ts`, `slides_html.ts`, `slide_page.ts`, `index.ts` and `shared/course.ts`:
- `outroFile()`;
- a new `casekit.js` vendor file;
- a new `scene` worked-example page that moves on every frame;
- new layouts and routes.

They overlap with this branch in `assemble()`. Merging needs a hand rebase:
- `pageContinuous` already detects pages that define `window.__world`, so `scene` pages will be drawn every frame;
- `pageAssets` will pick up `casekit.js`;
- after the merge, re-run `golden.ts`, comparing main's code with the merged code.

That session also relayed two of your answers. Please confirm them:
- **D3:** the Oracle VM is deprecated.
- **D4:** the logos and closing clip go in the bucket.

## Decisions needed from you

- **D2: A, B, or both?**
  - My recommendation: **A for lecturers.**
  - **B (helper program) is optional for the team.** Phase 1's `renderWithFfmpeg` makes B about a day's work.
- **Merging phase 1:** may I commit it on `local-render`? Then, when the other session's changes land in main, I rebase and re-run the golden check. Nothing is pushed without your yes. A push to `main` redeploys Render.
- **D3, D4:** please confirm (see Coordination).

## Completion report (AGENTS.md)

- **Role and task:** developer; phases 0–2 of `docs/LOCAL_RENDER_SPEC.md`.
- **Inputs:**
  - course `4c1cde5967`;
  - V1A (plan `a4676932e48de505a02a59c6a0cb7f66775d8c1daab6f4db1de8f6d50c2e9191`);
  - V1B;
  - VX (test video, plan `efa52d3dd5fa13dee972cecf13173e65cdf66b9617b7dcff8b096aa5561bf434`);
  - base commit `9b0f90a`.
- **Outputs:**
  - code: `shared/render.ts`, `server/render.ts`, edits to `server/video.ts`, `server/slides_html.ts` and `server/index.ts`;
  - tools: `scripts/render/` (bench, measure, memwatch, golden, compare, spike-run, spike-video);
  - spike: `spike/local-render/`;
  - this report and its stills.
- **Versions:** render plan v1; Mediabunny 1.66.5; Node 25.9.0; ffmpeg-static 5.3; Chrome 158.0.8127.37; Edge 158.0.4370.45.
- **Checks:** all numbers above. Server typecheck (`tsc -p tsconfig.server.json`) passes.
- **Who sees what:**
  - Students: nothing changes.
  - Lecturers: nothing changes; the spike page is not linked.
  - Production: the new read-only route, behind the access check. It lists only files already served to signed-in users under `/files` and `/library`.
- **Accessibility and localisation:** the subtitles (Indonesian) are burned in the same way, and `.vtt`/`.srt` are still written on the server. No new lecturer-facing words yet.
- **Maturity:**
  - Phase 1 code: technically checked (golden, byte-identical render), not yet reviewed.
  - Spike: throw-away.
  - **No technical result here is the lecturer's approval:** every video still waits for the lecturer's click.
- **Limitations:** see "What I found" above.
- **Invalidated:** nothing.
- **Next checkpoint:** your D2 answer, then phase 3.
