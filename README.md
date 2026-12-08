# RacikIlmu Studio

A course studio for university lecturers. It walks you through eight numbered steps, from
adding references to delivering a complete eight-week course. You approve each step before
the next one starts, and the server enforces every approval.

| Step | What the lecturer does | What the server does |
|---|---|---|
| 1 Add your references | approve the file list | reads Word, PDF, Excel, notebooks, Markdown; web links stay “file needed” and are **never fetched**; link lists and answer keys are never quoted |
| 2 Check the course blueprint | read outcomes and competencies, answer open choices | drafts them from the curriculum document (LLM) |
| 3 Arrange the weeks | drag items, edit what each item teaches | plans weeks and items (LLM), keeps undo history |
| 4 Approve the outline | read the checks, approve this version | blocks approval while a check says “Fix this” |
| 5 Write the weekly materials | read, edit, rewrite one item, approve | writes each item, runs checks and a second AI review; week 1 must be approved first |
| 6 Make the videos | set up each video first (look, presenter, voice, worked example look, when to make it) with the cost of each step; check the scenes on the canvas; approve the plan, then the finished video | plan + worked example + slide pages (text calls only) → after approval: chosen voice, AI pictures if chosen, Indonesian subtitles → render with the presenter (lips follow the voice: a paid LatentSync clip per presenter slide), logos, subtitles, outro. See docs/VIDEO_STUDIO.md and docs/VIDEO_QA_ROUND_4.md |
| 7 Build quizzes and the final assessment | choose the number of questions and the difficulty mix, add notes; edit, add or rewrite any question; create each final part with its format and notes, edit its brief, lecturer guide and rubric; approve | quality rules of guide 05_1, an independent AI check of every answer, quality checks; final parts as student brief + lecturer-only guide + rubric (or an online quiz), adding up to the final weight |
| 8 Package and deliver | download packages, send for quality review | student / lecturer / production zips; the student zip is refused if answer keys or lecturer notes leak |

## Run it

```bash
npm install
npm run dev          # web on http://localhost:5178, API on http://localhost:5180
npm run build        # typecheck (web + server) and production build
npm start            # API server only (serves dist/ when built)
```

Put the fal.ai key in `.env` (never committed, read only by the server):

```text
FAL_KEY=...
```

Models (all through fal.ai, set in `server/util.ts`):

- text: `openrouter/router` with `deepseek/deepseek-v4.1-flash`
- slide images: `openai/gpt-image-2.5/flare/text-to-image` (1920×1080)
- voice: `fal-ai/minimax/speech-2.8-turbo` (Prof. Arman and Hermawan Kartajaya voices, 12 general voices, custom voices via `fal-ai/minimax/voice-clone`)

Presenter loops and logos are read from `../projects/assets` (set `RACIKILMU_ASSETS` to move it). Designed slides are drawn with a local Edge or Chrome (set `RACIKILMU_BROWSER` if neither is found).

Course data is stored in `server-data/courses/<id>/` (`course.json`, extracted source text, slide
images, voice clips, videos, export zips). Delete a course from the home page to remove it.
The rail shows what each course has spent on AI so far.

## Hosted test copy

- **Oracle Cloud Always Free VM: deprecated** (no free capacity was available; kept for reference). `deploy/oracle/` (Docker + Caddy HTTPS, data on the VM disk,
  updates from `main` every 5 minutes). Steps in `deploy/oracle/README.md`; one command on the VM:
  `curl -fsSL https://raw.githubusercontent.com/FaldyMaul/racikilmu-app/main/deploy/oracle/setup.sh | sudo bash`
- **Render (free):** `render.yaml` + `Dockerfile`. Create it once from
  https://dashboard.render.com/blueprint/new?repo=https://github.com/FaldyMaul/racikilmu-app and enter the keys
  when asked. Every push to `main` redeploys. 512 MB RAM: video rendering may run out of memory.
- **Hugging Face Space (needs PRO):** `python scripts/deploy_hf.py`.
- `RACIKILMU_ACCESS_PASSWORD` turns on a sign-in page (`server/access.ts`). Without it, anyone with the link can spend the fal credit.
- Presenter loops (`../projects/assets`) are not in the repo, so presenters show as missing.

### Keep courses safe (important on Render free)

Render's free disk is **wiped whenever the service restarts**: after 15 minutes without visitors, after a crash
(for example running out of memory while making a video) and on every push to `main`. Without storage, every course
is lost then ("This course does not exist"). Two ways to keep them:

1. **A storage bucket (works on the free plan).** Any S3-compatible bucket; Cloudflare R2 has a free tier (10 GB).
   Create a bucket and an API token with read and write access to it, then set these in Render → the service →
   *Environment* (never in the repo):
   `RACIKILMU_S3_BUCKET`, `RACIKILMU_S3_ENDPOINT` (for R2: `https://<account-id>.r2.cloudflarestorage.com`),
   `RACIKILMU_S3_ACCESS_KEY_ID`, `RACIKILMU_S3_SECRET_ACCESS_KEY` (`RACIKILMU_S3_REGION` is `auto` for R2).
   The server then copies every change to the bucket (`server/storage.ts`) and restores everything when it starts:
   the courses, and the studio library (the voice list with cloned voices, voice previews and the presenter clips).

   **Presenters on a hosted copy.** The presenter clips show real people, so they are never in this repository or the
   container image. To show Prof. Arman and Hermawan Kartajaya on a hosted copy, copy the prepared clips from your own
   computer into the private bucket once: start the app locally so it prepares them (`server-data/library/presenters`),
   then run `node scripts/push-presenters.mjs <file-with-the-bucket-keys>` (a file outside the repository with
   `RACIKILMU_S3_*` lines and a key with write access). The hosted app picks them up at its next start. Lip-sync is on by
   default and is a paid fal call for each presenter slide; `render.yaml` sets it explicitly, the server logs it at start
   and the studio warns with the price before each video. Set `LIPSYNC_ENGINE=none` on a copy that should not pay it
   (the presenter is then a short repeating clip with several poses).
2. **A Render persistent disk (paid plan).** Mount it, set `RACIKILMU_DATA` to the mount path and `RACIKILMU_DURABLE_DISK=1`.

Without either, the app shows a warning, and every browser keeps a copy of each course it opened: the home page
then offers to **put a lost course back** (texts, plans, materials, quizzes, video plans; reference files and videos
must be added or made again).

**Memory and CPU.** Making a video runs Chromium (to draw the designed slides) and ffmpeg (to encode); Render's free plan
has 512 MB and 0.1 CPU. The container sets `RACIKILMU_LOW_MEMORY=1` and `RACIKILMU_FFMPEG_THREADS=1`: the browser then
starts per slide (without its 3D engine unless the slide draws 3D) and closes before ffmpeg encodes, so the two never
run together. `RACIKILMU_FF_BENCH=1` logs each step's peak memory (`[capture]` and `[ffmpeg]` lines). If the service
still restarts during "Make the video", it ran out of memory: the course is kept (storage bucket), the video shows
"did not finish", and the video needs a plan with more memory (2 GB or more) or making on your own computer.

## Structure

```text
shared/      course.ts (the course document), journey.ts (the eight steps and their status; used by server and web)
server/      index.ts (HTTP routes and approval gates), store.ts (JSON storage, background jobs),
             admission.ts (step 1), pipeline.ts (steps 2–5, 7, assistant), video.ts (step 6), export.ts (step 8), fal.ts
src/         pages (Home, NewCourse, course/*), components (shell, guide, assistant, ui), store/app.ts (API client)
docs/        product blueprint, data model, prompt map, QA reports
```

## Quality reports

- `docs/QA_REPORT_1.md`: first end-to-end run on Module 6 (Startup Finance Intelligence) and the fixes it led to
- `docs/QA_REPORT_2.md`: second pass after the fixes
- `docs/VIDEO_STUDIO.md`: the video studio (choices, how a video is made, Module 10/11 benchmark, QA)
- `docs/VIDEO_QA_ROUND_4.md`: video builder QA round 4 (set-up first, one canvas, worked-example looks) and its results
- `docs/QA_REPORT_5_HOSTED.md`: the hosted (Render) end-to-end QA: lost courses, storage, assistant, write all weeks
- `docs/QA_REPORT_6_HOSTED.md`: after connecting storage: uploads with categories, assistant panel, competencies, final parts, review flags, notes for the AI, video crash recovery, presenters from the bucket
- `docs/QA_REPORT_8_ASSESSMENT.md`: step 7 quizzes and final assessment: settings and notes before writing, quality rules of guide 05_1, independent answer check, every question and part editable, every final part shown
- `docs/QA_REPORT_7_WORKED_EXAMPLES.md`: worked examples from real cases in the references, the Living 3D scene look, two live QA rounds
- `docs/AI_AGENT_SPEC.md`: specification for the next assistant agent (tools, change sets, evaluation)
- `.claude/skills/case-sim/SKILL.md`: how worked examples are built: real cases from the references, the "Living 3D scene" kit (`shared/casekit.ts`, `server/vendor/casekit.js`), preview with `scripts/casekit-preview.ts`
- `docs/LOCAL_RENDER_SPEC.md`: brief for making videos on the lecturer's own computer (browser or helper program), so a small host only does the light work

Automatic checks are technical evidence only. They do not replace the lecturer's reading,
academic review, or the quality-review decision.
