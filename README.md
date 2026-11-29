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
| 6 Make the videos | set up each video first (look, presenter, voice, worked example look, when to make it) with the cost of each step; check the scenes on the canvas; approve the plan, then the finished video | plan + worked example + slide pages (text calls only) → after approval: chosen voice, AI pictures if chosen, Indonesian subtitles → render with presenter loop (no lip-sync), logos, subtitles, outro. See docs/VIDEO_STUDIO.md and docs/VIDEO_QA_ROUND_4.md |
| 7 Build quizzes and the final assessment | approve quizzes and final parts | 10 auto-marked questions per week; final parts must add up to the final weight |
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

- **Render (free):** `render.yaml` + `Dockerfile`. Create it once from
  https://dashboard.render.com/blueprint/new?repo=https://github.com/FaldyMaul/racikilmu-app and enter the keys
  when asked. Every push to `main` redeploys. 512 MB RAM: video rendering may run out of memory.
- **Hugging Face Space (needs PRO):** `python scripts/deploy_hf.py`.
- `RACIKILMU_ACCESS_PASSWORD` turns on a sign-in page (`server/access.ts`). Without it, anyone with the link can spend the fal credit.
- Hosted data is not kept: courses are lost when the service restarts. Presenter loops (`../projects/assets`) are not in the repo, so presenters show as missing.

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

Automatic checks are technical evidence only. They do not replace the lecturer's reading,
academic review, or the quality-review decision.
