# RacikIlmu Studio: making videos on the lecturer's own computer (local render)

**Brief for the next agent (assess, then build).** Written 2026-11-30 after QA report 6 and the Oracle deploy (commits `df12bb2`, `9a51191`, `9b0f90a`).

**The idea:** the hosted server keeps the light work (planning, paid voice and pictures from fal, saving, approvals), and the lecturer's own laptop does the heavy part: drawing the slides frame by frame and joining everything into the MP4. The finished video is uploaded back and waits for the lecturer's approval as it does today.

**Why:** Render's free plan has 512 MB of memory and 0.1 CPU. Making a video there crashes the server (QA report 6, finding F9: "502 at 67 %"). Measured on the developer's Windows laptop (low-memory mode, video V1A, 9 slides, Prof. Arman, 271.7 s long):

| Step | Peak memory | Note |
|---|---|---|
| Headless browser drawing one designed slide | 832–930 MB (with the 3D engine), 694 MB without it | Windows working set |
| ffmpeg, one slide segment | 202 MB | |
| ffmpeg, final pass (presenter, logos, subtitles, outro) | 807 MB on Windows (subtitle fonts load `C:/Windows/Fonts`), 238 MB in low-memory mode on Linux | QA report 5 |
| Whole video, start to end | 1195 s (about 20 min) | one ffmpeg thread, browser restarted per slide |
| Output file | 22.7 MB | H.264 crf 19 + AAC 160k |

**The user's decisions (2026-11-30), binding for this work:**
- **D1 presenter clips on laptops: allowed**, with the consent of the people shown. Hand them only to signed-in users for one video, delete them after, and never cache them anywhere public.
- **D2 which option: still the user's call.** Agreed scope so far: phase 1 (render plan + golden check) and phase 2 (browser spike), then stop and report. Recommendation for after the spike: the helper program (B) quickly for the team (identical output), and the browser (A) for lecturers if the spike passes.
- **D3 Oracle VM: deprecated.** No Always Free capacity was available, so `deploy/oracle/` is not used. Render free is the only host, and local render is **the** way videos get made for hosted courses, not a backup.
- **D4 logos and closing clip: fixed** in the working tree (not pushed yet): `library/assets` (built-in logos, `outro.mp4`) is mirrored to the private bucket (`server/storage.ts` `LIB_KEEP`), `scripts/push-presenters.mjs` pushes them, and `outroFile()` / `builtInAssets()` in `server/library.ts` use the bucket copies on a hosted server. The render plan must include them as `FileRef`s.

**Read first:** `../AGENTS.md` (the product rules and prohibited actions apply), `README.md`, `docs/VIDEO_STUDIO.md`, `docs/VIDEO_QA_ROUND_4.md`, `docs/QA_REPORT_6_HOSTED.md` (sections on F9 and memory), `deploy/oracle/README.md`, then the code listed in section 3.

---

## 1. Ground rules (never break these)

1. **Keys and paid calls stay on the server.** `FAL_KEY` never leaves the server. The laptop only does free work: draw, join, encode. Planning, voice, AI pictures and the subtitle translation all finish on the server *before* anything is handed to the laptop.
2. **The lecturer approves; nothing else does.** A video made on a laptop arrives with `steps.approve = 'WAITING'`, exactly like a server-made one. Uploading, finishing, or a "done" message from the laptop is never approval.
3. **Presenter clips show real people.** Today they live only in the private bucket and on the server (never in the repo, the Docker image or `public/`). Sending the full-size clips to testers' laptops is a **new exposure** that needs the user's decision (section 9, D1). Until the user says yes, local render works only with "No presenter", and no presenter file is ever handed to a laptop.
4. **The access gate stays first.** `checkAccess` remains the first line of the request handler (`server/index.ts`). Any new route for a helper program checks its own ticket before it does anything else, and serves only files that the ticket's render plan lists.
5. **Never trust an uploaded video.** Check it before it replaces anything (section 5.3). Never run, open in a browser or unpack anything from it beyond reading its header.
6. **The server-made path keeps working.** Local development makes videos on the server today (the Oracle VM is deprecated, D3). Local render is an extra way, switched per host, not a replacement.
7. **No lip-sync** (LatentSync stays off: cost). **No new paid services.** No tracking or analytics that send personal data anywhere.
8. **Same output.** A video made on a laptop must look like the server-made one: same timing, layout, presenter position, subtitles and outro. "Close enough" is measured (section 7), not judged by eye alone.
9. **Coordinate.** Other Claude sessions edit `server/video.ts` and run the dev server with `--watch` (any save under `server/` or `shared/` restarts it and kills running jobs). Work in a mirror copy or tell the other session first. **Every push to `main` redeploys Render and restarts it.** Ask the user before pushing; documentation-only commits can carry `[skip render]` in the message.
10. **Plain language in the app.** Lecturers see "Make the video on this computer", never "render", "encode", "WebCodecs", "ticket" or "manifest".

---

## 2. Options

| | **A. In the lecturer's browser** | **B. Small helper program on the laptop** | **C. Make videos on a bigger server** (exists) |
|---|---|---|---|
| How | The "Make the videos" page draws each slide into a canvas, encodes the MP4 with the browser's built-in video encoder (WebCodecs) and uploads it | The tester runs a small Node program that downloads the render plan and files, runs the existing code with their Chrome/Edge and ffmpeg, and uploads the MP4 | The Oracle Always Free VM (`deploy/oracle/`) or the app run on one's own computer (`npm run dev`) |
| Effort for the lecturer | None: click, keep the tab open | Install Node, run one command | None (but someone runs the server) |
| Same output as today | Close, rebuilt: the slide "page → picture" step can miss some effects; presenter, subtitles and outro need their own drawing code | Identical (same code) | Identical |
| Works on | Chrome or Edge on a desktop/laptop (not Safari, not phones): to be confirmed by the spike | Windows, macOS, Linux with Node 25 | any browser |
| Rough work estimate (deploy agent's) | 2–3 days + QA, plus keeping a second video maker in step | about 1 day | done; needs the VM set up and kept from idle reclaim |
| Cost | free | free | free within Oracle's Always Free limits |

**The hard part of A is turning a live HTML page into pixels without a screen recorder.** Candidate ways, to be tested in the spike (phase 2):

- **A1. SVG `foreignObject` snapshot** (the html-to-image technique). It works without permission prompts and at any screen size. Risks:
  - fonts must be inlined as data URLs;
  - images (figures) must be inlined;
  - the three.js canvas must be copied separately (`preserveDrawingBuffer`, then drawn on top);
  - the whiteboard look uses an SVG filter `url(#rough)`, so its `<defs>` must travel with the markup;
  - `filter: drop-shadow`, `clip-path` and `backdrop-filter` need checking;
  - it costs time per snapshot, but a snapshot is only needed when something moves (see `captureSlide`).
- **A2. Tab or element capture** (`getDisplayMedia` with region or element capture). The pixels are exact, but:
  - it needs a "share this tab" click;
  - the tab must be visible;
  - it runs in real time;
  - the capture size depends on the screen (a 1366×768 laptop cannot show 1920×1080 at 1:1).

  Probably rejected; measure before deciding.
- **A3. Redraw the slides natively on a canvas.** This means rewriting the slide runtime: too big unless A1 fails and A is still wanted.
- **A4. HTML-in-canvas (a browser proposal).** Check its status when you build. Never ship anything that needs browser flags.

**Recommendation:**
1. Build the shared render plan first (phase 1), because every option needs it.
2. Then run the A spike (phase 2) with measured pass criteria.
3. If A passes, build A for lecturers. If it fails, build B (the team can use it straight away).
4. Keep C (the app on the team's own computer) as a fallback.
5. Ask the user before starting phase 3 (D2).

---

## 3. What happens today (baseline)

**The make job.** `POST /api/courses/:id/videos/:vid/make` (`server/index.ts`) calls `startMake()`, which:
- checks `presenterAvailable()` before anything paid;
- runs `runJob` with three steps:
  - `makeVisuals`: writes the designed HTML pages, or makes the AI pictures in picture mode;
  - `makeVoice`: fal voice per slide, then the Indonesian subtitle translation;
  - `assemble`.
- After a restart, `settleInterrupted()` (`server/store.ts`) marks `RUNNING` steps as `FAILED` with a plain message.

**`assemble()`** (`server/video.ts`) has five stages:

1. **Timeline.** Each slide lasts `slideDur(s)` = voice length + 0.6 s (`shared/video.ts`), rounded to whole frames at 25 fps.
2. **One silent picture segment per slide.**
   - Designed pages: `Capture` + `captureSlide()` (`server/slides_html.ts`) load `videos/<vid>/html/slide_NN.html` in headless Chrome or Edge over CDP.
     - The script calls `window.setTime(t)` and takes a JPEG (quality 92).
     - It takes every frame only while something moves (1.25 s after each `data-at` reveal; every frame for continuous 3D worlds, `window.__world`) and one held frame in between.
     - The frames go through an ffmpeg concat list to x264 veryfast crf 17.
   - Picture mode: the AI picture is placed in `pictureBox()` on its own edge colour (`edgeColour()`).
   - Then `segments.txt` is joined into `base.mp4`.
3. **Narration.** Each `voice_NN.mp3` is padded or trimmed to its slide length, then joined into `narration.wav` (44.1 kHz mono).
4. **Subtitles.** `cues()` splits the text by sentence (84 characters at most), timed by character share.
   - It writes `.vtt` and `.srt` files.
   - `assFile()` makes the burn-in subtitles:
     - Segoe UI; centred at (960, y);
     - two balanced lines (`wrap2`);
     - one translucent panel per cue for the boxed styles.
5. **Final pass** (one ffmpeg filter graph, written to `build/filter.txt`):
   - **Presenter** loops grouped by pose and framing:
     - `chromakey=<key>:0.11:0.05,despill=type=green:mix=0.25` (`keyFilter`);
     - waist framing `scale=750:800`, bust framing `crop=540:540:90:30,scale=780:780` (`FRAMES`, `AVATAR_BOX`);
     - each overlay is switched on only during its slides.
   - **Logos** (`style.overlays`): scaled, with opacity, optionally hidden on title slides.
   - **Subtitles** burned in when chosen.
   - **Audio:** 48 kHz stereo.
   - **Outro** (`closing_logo_v4.mp4`), joined with silence.
   - **Encoding:** x264 medium crf 19, AAC 160k, `+faststart`.
   - Finally it sets `v.videoUrl`, `v.vttUrl` and `v.built`.

**Slide pages** (`server/slide_page.ts`, `server/slide_looks.ts`):
- **Deterministic:** `window.setTime(t)` draws the exact frame at time t, and `window.__ready` turns true after fonts load and text is fitted.
- **Files they use:**
  - fonts at `files/<course>/fonts/` (Inter and Plus Jakarta Sans woff2, `ensureFonts`);
  - three.js at `files/<course>/vendor/` (`ensureVendor`);
  - figures at `files/<course>/figures/`.

  All of these are relative links such as `../../../fonts`.
- **Effects to check in the spike:**
  - whiteboard look: SVG filter `#rough`;
  - "executive" and "midnight" systems: orb and glow;
  - `drop-shadow`, `clip-path`;
  - counters, which need the 1.25 s hold or numbers freeze mid-count.

**Presenters** (`server/library.ts`). Each pose has three prepared files in `library/presenters/`:

| File | What it is |
|---|---|
| `<id>_<pose>_v2_loop.mp4` | 720×768, green background, 25 fps ping-pong; used by the final pass |
| `<id>_<pose>_v2.webm` | 375×400, VP9 with alpha; the editor preview, already reaches signed-in browsers |
| `<id>_<pose>_v2.png` | still picture |

Hosted copies get these files only from the private bucket (`scripts/push-presenters.mjs`).

**Built-in logos and outro.** They come from `../projects/assets/logo` (`builtInAssets`, `OUTRO_SRC`), which is **not** on a hosted copy and not mirrored to the bucket. So videos made on Render or Oracle today have no built-in logos and no outro. Compare like with like in tests, and list this in the report. Putting them in the bucket is a separate user decision: they are other organisations' marks.

**Files and access:**
- Course files are served at `/files/<course>/…` and the library at `/library/…`, both behind the access gate (cookie `racik_access`, `server/access.ts`).
- Uploads are streamed to disk (`server/uploads.ts` `receiveFile`; limits `RACIKILMU_MAX_FILE_MB`, 100 MB on Render).
- The storage mirror (`server/storage.ts`) copies media to R2 and restores it at start; `mediaReady()` waits for that.

---

## 4. Phase 0: assess (half a day, no code pushed)

1. Confirm the baseline above against the code: line numbers move, and other sessions edit these files.
2. Ask the user which hosts are live (Render, Oracle VM, or both) and the four decisions in section 9. If the Oracle VM is running and makes videos, local render becomes "nice to have": say so plainly.
3. Measure, on the test laptop, one server-made video in normal (not low-memory) mode: time, peak memory and output size. This is the baseline for every comparison.
4. Write the findings at the top of a new `docs/LOCAL_RENDER_REPORT.md`.

## 5. Phase 1: the render plan (needed by every option)

### 5.1 Split `assemble()` into plan and executor

- `planRender(doc, v): RenderPlan` makes pure data, with no file writes and no ffmpeg. Put the type and the pure helpers in `shared/render.ts`:
  - move `cues`, `wrap2`, the ASS text builder and the panel geometry there from `server/video.ts`;
  - `shared/video.ts` already holds the geometry.
- `renderWithFfmpeg(plan, io)` (server and helper B) runs the stages from the plan. `io` resolves each file reference to a local path.
- **Golden check (required before anything else):**
  - For V1A (HTML, presenter), V1B, one picture-mode video and one "No presenter" video, each with and without logos and subtitles:
    - the new code writes **the same `filter.txt`, the same ffmpeg arguments and the same segment list** as the old code;
    - save the old outputs first.
  - The server-made video must still pass the existing QA flows.

### 5.2 What the plan contains

```ts
interface RenderPlan {
  version: 1; planHash: string;            // sha256 of everything below plus every input file's hash
  course: string; video: string; fps: 25; size: { w: 1920; h: 1080 };
  slides: { n: number; start: number; frames: number; dur: number;
            kind: 'html' | 'image'; page?: FileRef; image?: FileRef; bg?: string; box?: Box;
            reveals: number[]; continuous: boolean }[];             // what captureSlide reads from the page today
  audio: { file: FileRef; dur: number }[];                            // one per slide, in order
  cues: { a: number; b: number; text: string }[]; subtitles: SubtitleStyle; ass: string;
  presenter: null | { id: PresenterId; key: string; groups: { pose: string; frame: 'waist' | 'bust'; loop: FileRef; alpha?: FileRef;
            spans: { start: number; dur: number; side: 'left' | 'right'; x: number; y: number }[] }[] };
  overlays: { file: FileRef; x: number; y: number; w: number; opacity: number; hide: [number, number][] }[];
  outro: null | { file: FileRef; dur: number };
  encode: { crf: 19; preset: 'medium'; audioKbps: 160; audioHz: 48000 };
  total: number;                                                      // seconds before the outro
}
type FileRef = { name: string; bytes: number; sha256: string };     // served only through this plan
```

### 5.3 Server routes

**A: the browser is already signed in with the cookie, so no ticket is needed:**
- `POST /api/courses/:id/videos/:vid/make` gains `{ where: 'server' | 'here' }`. With `here`, the job runs `makeVisuals` and `makeVoice` only (the paid steps, as today) and then stops with:
  - `steps.assemble = 'WAITING'`;
  - `v.localRender = { planHash, startedAt }`.
  - Never use `RUNNING` here: the server is not running anything, so `settleInterrupted()` must not mark it failed.
- `GET /api/courses/:id/videos/:vid/render-plan` returns the plan. Its files are served from `/files/…` and `/library/…`, which are already behind the gate.

**B: the helper program needs a ticket instead of the site password:**
- `POST …/render-ticket` returns a link the lecturer copies into the helper. The ticket is `payload.HMAC`, with:
  - payload `{ course, video, planHash, exp }`, valid for 2 hours;
  - secret `RACIKILMU_RENDER_SECRET`, a host secret, or one derived from `RACIKILMU_ACCESS_PASSWORD` the way `access.ts` does.

  Because the ticket is stateless, it survives a Render restart. Never log a ticket.
- `GET /api/render/:ticket/plan` and `GET /api/render/:ticket/file/:name`: only names listed in the plan; no path segments; `../` refused.

**Both:**
- **Upload:**
  - Route: `PUT …/videos/:vid/rendered` (A) or `PUT /api/render/:ticket/video` (B).
  - Stream to a temporary file with the `receiveFile` pattern (never buffer in memory), then wait for `mediaReady()`.
  - Refuse when:
    - the plan hash no longer matches ("This video changed while it was being made. Make it again.");
    - the size is over the limit;
    - the header check fails: one H.264 video stream at 1920×1080 and 25 fps, one AAC (or allowed) audio stream, and a duration within one frame of `total + outro`.
  - Then rename it to `<vid>.mp4` and set:
    - `videoUrl`, `vttUrl` (the `.vtt` and `.srt` files are written on the server from `cues`);
    - `built = { …, where: 'local', tool: '<name>@<version>', planHash }`;
    - `steps.assemble = 'DONE'`, `steps.approve = 'WAITING'`.
  - Mirror the file to the bucket.
- **Progress:** `POST …/render-progress { done, of, note }`, every 30–60 s.
  - It shows progress on the video card.
  - It keeps Render free awake: it sleeps after 15 minutes without requests.
- **Cancel:** sets `assemble` back to `NOT_STARTED`, with no error.

**If the browser cannot encode AAC audio:** accept another audio codec in the upload and convert only the audio on the server (`-c:v copy -c:a aac`). Measure the memory first: it must stay well under 300 MB on Render free.

**A new host setting** `RACIKILMU_RENDER = server | here | both`:
- Render free: `here` (the Render blueprint gets the variable; never set secrets in `render.yaml`).
- Oracle and local development: `both`.
- `GET /api/config` reports it, so the page knows which buttons to show.

## 6. Phase 2: spike for option A (at most one day, then stop and report)

1. Build a throw-away page (not linked from the app) that:
   - loads three existing V1A slides: a chart or bullets slide, a whiteboard-look slide and a 3D-world slide;
   - plays each slide's voice;
   - encodes a short MP4 in the browser.
2. Composite each output frame on one canvas: slide snapshot (re-taken only when something moves), presenter frame, logo and subtitle panel. Encode with `VideoEncoder` (H.264 High) and mux it.
   - Pick the MP4 muxer library by licence and upkeep, and record your choice.
   - Check support with `VideoEncoder.isConfigSupported` and `AudioEncoder.isConfigSupported` on Chrome and Edge, Windows and macOS.
3. **Presenter in the browser.** Do not re-implement the chroma key unless you must.
   - Preferred: a full-size alpha clip per pose (`<id>_<pose>_v2_alpha.webm`, 720×768, VP9 with alpha) made with the same `keyFilter` by ffmpeg on the machine that has the original recordings, and pushed with `scripts/push-presenters.mjs`.
   - Use a **new file name**. Do not bump `LOOP_VERSION`: hosted copies cannot rebuild the loops, because they have no original recordings.
   - Decode the loop frames exactly: WebCodecs `VideoDecoder`, frame index = output frame mod loop length. Seeking an HTML `<video>` element per frame is too slow and inexact.
   - **Needs D1** before any real clip is used; for the spike, use the existing small preview `.webm` scaled up, or no presenter.
4. **Audio.** `decodeAudioData` each MP3, then lay the clips out in an `OfflineAudioContext` with each slide's padding. Output 48 kHz stereo.
5. **Compare with the server's output for the same seconds:**
   - `ffmpeg -i server.mp4 -i browser.mp4 -lavfi "[0:v][1:v]ssim;[0:v][1:v]psnr" -f null -`, frame-aligned;
   - plus side-by-side stills at five fixed times per slide.
6. **Pass criteria** (all of them):

   | Check | Target |
   |---|---|
   | Average SSIM | ≥ 0.97 per slide, and no single frame below 0.93 |
   | Elements | nothing missing or misplaced in the stills: text, icons, counters, chart bars, rough borders, 3D scene |
   | Fonts | identical |
   | Duration | within one frame of the plan |
   | Speed | a 6-minute video in ≤ 30 min on the test laptop, extrapolated from the measured seconds per second; report the real number |
   | Memory | the browser tab stays under 1.5 GB |
   | Browsers | works in current Chrome **and** Edge on Windows |

7. Report in `docs/LOCAL_RENDER_REPORT.md`: numbers, stills, what failed and why, and a go or no-go for A. **Stop and show the user** (D2).

## 7. Phase 3: build

### 7.1 If A: "Make the video on this computer"

**Where:** the video page (`src/pages/course/video/Start.tsx`, `Review.tsx`, `VideoEditor.tsx`; words in `words.ts`).

**Before it starts**, tell the lecturer in plain words:
- that it is free;
- about how many minutes it takes (from the measured speed);
- that they should keep the tab open and the laptop plugged in;
- that it needs Chrome or Edge on a laptop or desktop.

**While it runs:**
- Hold the screen awake (Wake Lock API).
- Show progress by slide.
- If the tab is hidden, warn and pause: background tabs slow down timers and drawing.
- Do the heavy drawing in a worker with `OffscreenCanvas` where the snapshot method allows it.

**Resume:**
- Keep finished slide parts in the browser's private storage (OPFS), keyed by `planHash`, so a crash or a closed tab resumes where it stopped.
- Delete them after a successful upload, or after 7 days.

**Upload:**
- Use the retry rules of `src/components/upload/Upload.tsx` (3 retries on "away" errors, plain message).
- After the upload the page shows "Your video is ready. Watch it and approve it."

**Unsupported browser** (Firefox, Safari, phone): the plain message says what works instead (Chrome or Edge on a laptop, or ask the team to make it on the server).

### 7.2 If B: the helper program

**Location and command:** `tools/render-helper/` (Node 25, plain TypeScript like the server). Run it with:

```
node tools/render-helper/index.ts "<ticket link>"
```

**How it works:**
- It uses `renderWithFfmpeg` from phase 1, so the output is identical.
- It uses `ffmpeg-static` and the local Chrome or Edge (the same `browserPath()` order).
- It downloads into a fresh temporary folder, deletes that folder at the end (presenter clips included), and prints plain-language progress.
- It never prints the ticket or any key.

**Later, if the team wants it:** a single executable file (Node's single-executable feature), so testers do not need Node.

## 8. QA: what must pass before it ships

Run these in the mirror copy (`scratchpad/qa7`-style harness: app on a spare port, s3rver as the bucket, headless Chrome over CDP). Record every number.

1. **Golden refactor** (5.1): same `filter.txt` and arguments for the four video kinds. The server-made V1A has the same size within ±2 % and SSIM ≥ 0.995 against the video made before the refactor.
2. **Laptop-made V1A** (the full 9 slides): it finishes, and the duration is within one frame. It meets the spike's SSIM targets against the server-made V1A, and the presenter edge and subtitle position are checked in stills (±2 px).
3. **Upload on a Render-like host** (512 MB, `RACIKILMU_LOW_MEMORY=1`):
   - peak memory during upload and checks under 300 MB, logged;
   - the course survives;
   - the MP4 arrives in the bucket;
   - after a restart the video is still there.
4. **Gate and tickets.** Each of these is refused with a plain message:
   - no cookie on A's routes;
   - an expired ticket, or a ticket for another course or video;
   - a file name not in the plan, or `../` in the path.

   Also confirm that `checkAccess` is still first, and that the ticket and password are not in any log.
5. **Plan changed mid-way.** Editing a slide's narration while the laptop is drawing gets the upload refused, and nothing is replaced.
6. **Interruptions:**
   - Close the tab at about 50 %: the card says it did not finish on the laptop, nothing is approved, and "Make it again" resumes from the saved parts.
   - A server restart during the laptop's work: the upload is still accepted after the restart.
7. **Approval.** After a successful upload, `approve = 'WAITING'`. Approval happens only by the lecturer's click (run the QA without clicking it).
8. **No-presenter mode:** works when D1 is "no". With the presenter switched off, the plan has no presenter files and the file route refuses presenter names.
9. **Effects:** whiteboard rough borders, 3D world, "blocks" look, counters (no frozen mid-count numbers), drop shadows, dark themes, a picture-mode video, an Indonesian subtitle with long words, and subtitles switched off (no burn-in, `.vtt` still delivered).
10. **Browsers:** Chrome and Edge on Windows (and macOS if available) work. Firefox and Safari show the plain "use Chrome or Edge" message without crashing.
11. **Weak laptop:** report the speed with power saving on, and with the tab hidden for 30 s (it pauses and warns, then resumes).
12. **Cost:** no fal call happens during the laptop step: check the course's spend before and after.

## 9. Decisions the user must make (ask, do not assume)

- **D1. Presenter clips on testers' laptops.** The full-size clips of Prof. Arman and Hermawan Kartajaya would be downloaded to each tester's browser or computer for the length of one video.
  - Is that allowed, with the consent of the people shown?
  - If not: local render offers "No presenter" only, and presenter videos are made on the server (Oracle VM or the user's own computer).
- **D2. After the spike: A, B, or both** (A for lecturers, B for the team).
- **D3. Is the Oracle VM running?** If it is, and it makes videos well, local render is a backup and a way to scale, not a fix. Is it still wanted now?
- **D4. Built-in logos and the outro on hosted copies** (other organisations' marks): push them to the private bucket like the presenters, or leave hosted videos without them?

## 10. Files likely to change

| Area | Files |
|---|---|
| Plan and executor | `shared/render.ts` (new), `shared/video.ts`, `server/video.ts` (`assemble` → `planRender` + `renderWithFfmpeg`), `server/slides_html.ts` (reveal list, page assets) |
| Routes and state | `server/index.ts` (make `where`, render-plan, ticket, upload, progress, cancel; `/api/config`), `server/store.ts` (`settleInterrupted` leaves `WAITING` alone), `shared/course.ts` (`VideoDoc.localRender`, `built.where`) |
| Upload | `server/uploads.ts` (stream pattern reused), `server/storage.ts` (mirror the uploaded MP4) |
| Presenters | `server/library.ts` (full-size alpha clip name), `scripts/push-presenters.mjs` (push it too) |
| Web | `src/pages/course/video/Start.tsx`, `Review.tsx`, `VideoEditor.tsx`, `words.ts`, a new `src/render/` folder for the browser renderer (lazy-loaded: lecturers who never use it must not download it) |
| Helper | `tools/render-helper/` (new) |
| Hosting | `render.yaml` (`RACIKILMU_RENDER=here`, `RACIKILMU_RENDER_SECRET` as `sync: false`), `deploy/oracle/docker-compose.yml` (`both`), `README.md` |

## 11. Known traps from earlier rounds

- Frame capture must hold 1.25 s after each reveal, or counters freeze mid-count.
- In `.rv` elements the reveal script overwrites the CSS `transform`. Positioning sits on a wrapper (`.at`).
- Node's TypeScript stripping forbids constructor parameter properties (write the field and assign it).
- Pages loaded with `lazy()` must export only components.
- Write code that contains backticks with the Write and Edit tools, never `node -e "…"` in Bash.
- Never use `sed` for regex edits (`\b` became a backspace byte once).
- In Git Bash, set `MSYS_NO_PATHCONV=1` for arguments starting with `/c/…`.
- Write prepared files under a temporary name, then rename them (a restart can leave half-written files).
- When stopping background test servers, stop the node or ffmpeg child by its PID after checking its command line. The safety check refuses killing all ffmpeg processes.
- On Windows the final pass loads every system font for the subtitles (`fontsdir`): that is the 807 MB. Do not judge Linux memory by Windows numbers.

## 12. Completion report (required at the end of each phase)

Following `../AGENTS.md`, report:
- your role and the task;
- exact inputs (course id, video id, `planHash`, commit);
- output paths;
- the plan and tool versions;
- deterministic checks with numbers (SSIM, duration, memory, time);
- what students, lecturers and production can see;
- limitations;
- the decisions still needed from the user;
- anything invalidated (for example, videos that need making again);
- the next checkpoint.

Never report a check as passed without its measured number, and never treat a technical pass as the lecturer's approval.
