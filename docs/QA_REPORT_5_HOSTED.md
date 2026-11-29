# QA report 5: the hosted copy (Render), end to end (2026-11-30)

The lecturer tested https://racikilmu.onrender.com (Render free, built from GitHub `main`) and reported:

1. "This course does not exist" when making a video; the log showed `Instance … restarted`.
2. The assistant should be a character in the bottom-right corner that opens as a pop-up.
3. The assistant did not know the earlier messages.
4. Asking the assistant to edit the whole course did nothing.
5. Write the weekly materials: a button to write all weeks, with a caution and waiting pop-up.

## 1. Findings (before refinement)

| # | Sev | Finding | Cause |
|---|---|---|---|
| H1 | **Critical** | **Every course is lost whenever the Render service restarts.** | Render free has a temporary disk. `server-data/` (courses, uploaded files, slides, voice, videos) is wiped on every restart: after 15 minutes without visitors, after a crash, and on every push to `main` (auto-deploy). The next request for the course answers 404, "This course does not exist". It is not a session problem: nothing on the server survives a restart. |
| H2 | **High** | **Making a video on Render failed at the very end, after the paid voice was recorded.** | The default video style shows Prof. Arman, but the presenter clips are deliberately not in the repo (real people's likeness), so the last step stopped with "Avatar loop not found". |
| H3 | **High** | 512 MB is tight for making a video (headless Chromium for the slides, then ffmpeg). A memory crash restarts the service, and with H1 that also deletes the course. | No memory limits for Chromium or ffmpeg. |
| H4 | High | The assistant answered each question on its own; "do it" or "fix that week" meant nothing. | The prompt contained only the new question, not the conversation. |
| H5 | High | With the whole course selected, the assistant could not change anything. | Course scope had context (week titles) but no way to suggest a change. |
| H6 | Medium | No way to write several weeks; each week had to be started and waited for. | — |
| H7 | Medium | The assistant was a column docked on the right; the user wants a character that pops up. | — |
| H8 | **High** (found in QA) | Uploading two different files with the same name (Module 6 has two "SUMBER (Google Drive).md" and two "README.md" in different folders) made course creation fail with HTTP 500. | Both uploads wrote the same temporary file at the same moment. |
| H9 | Medium (found in QA) | The assistant called the final week "the weakest" because it has only the assessment, and wanted to add lessons to it. That would break the course's own rule: no new learning in the final week. | The prompt did not say the last week is assessment-only by design. |

## 2. What changed

| # | Change | Where |
|---|---|---|
| H1 | **Durable storage.** With an S3-compatible bucket configured (Cloudflare R2 free tier, AWS S3, B2, MinIO), every change under `server-data/courses` is copied to the bucket after each save. Course documents, reference texts and uploaded files are restored before the server answers its first request; slides, voice and videos follow in the background (anything requested earlier is fetched on demand, and making a video waits for them). Pending uploads finish when the host stops the service (SIGTERM). A persistent disk also counts as durable (`RACIKILMU_DURABLE_DISK=1`). | `server/storage.ts`, `store.ts` (`loadDocs`, sync after save), `index.ts` (start-up, `/files` fallback), `render.yaml` (keys with `sync: false`), README "Keep courses safe" |
| H1 | **Safety net without storage.** The browser keeps a copy of every course it opens (IndexedDB). A course the server lost shows "This course is not on the server any more" with **Put it back**, and the home page lists "Courses the server lost". Restoring brings back the blueprint, the weeks, the materials, the quizzes and the video plans. Reference files the server no longer has are marked as missing, with a "must fix" note to add them again, so the AI never writes from files that are not there. Finished media is cleared so it can be made again. While the server's storage is temporary, a note at the top says so. | `src/store/backup.ts`, `components/shell/Recover.tsx`, `POST /api/courses/restore` |
| H2 | A presenter whose clips are not on the server is shown as "Not on this server" and cannot be chosen. A set-up that had one switches to "No presenter". The server refuses to start making a video with such a presenter **before** any paid step, with a plain message. | `library.ts` (`presenterAvailable`), `Start.tsx`, `Inspector.tsx`, `startMake` |
| H3 | `RACIKILMU_LOW_MEMORY=1` (Chromium: one renderer, no background services, a smaller script heap) and `RACIKILMU_FFMPEG_THREADS=1` (encoder and filter threads) are set in the container. | `slides_html.ts`, `video.ts`, `Dockerfile` |
| H4 | The last 10 messages, with what was suggested and whether it was applied, go with every question. | `pipeline.ts` (`history`) |
| H5 | With the whole course selected, the assistant sees every week with its items, the blueprint competencies and which weeks are written. It can propose one **course-wide change**: plan changes in several weeks, blueprint texts, and "rewrite the materials of weeks …" with an instruction (run as one job). Applying needs one click. | `pipeline.ts`, `index.ts` (`describeCoursePlan`, `applyWeekPlan`) |
| H6 | **Write all weeks.** The pop-up first shows what will happen: which weeks (and which are skipped, and why), the total time, the AI calls and the cost. It enforces the example-week rule: week 1 must be approved before the bulk run. The run writes the weeks one after another, with a progress bar and time left. Waiting weeks are marked; a single week can't be started meanwhile; a week that fails doesn't stop the others. | `WriteAll.tsx`, `GET/POST /content/write-all`, `startWriteWeeks` |
| H7 | A round character (original drawing) in the bottom-right corner; it opens a chat window, shows a dot for an unread reply, and Escape closes it. Pages have room at the end, so it never covers the last lines. | `Mascot.tsx`, `Shells.tsx`, `round6.css` |
| H8 | Each upload uses its own temporary file. The picker keeps both files and names the second "SUMBER (Google Drive) (2).md". | `uploads.ts`, `Upload.tsx` |
| H9 | The assistant is told the last week is assessment-only by design. | `pipeline.ts` |

## 3. QA results

All runs used the **production build** (`NODE_ENV=production`, built web app, uploads instead of local folders, low-memory settings, `--max-old-space-size=384` like `render.yaml`), a dummy lecturer driving a real browser, a fresh data folder, and a local S3 server (`s3rver`, which checks signatures).

### Part 1: from an empty server to an approved outline, plus the assistant
| Check | Result |
|---|---|
| Home page with storage connected: no "temporary storage" note | PASS |
| New course: 15 files chosen through "Choose files" (the Word lock file `~$…` is skipped; the two same-name pairs kept as "(2)"), course created | PASS after H8 (the first run failed with HTTP 500) |
| Files read, roles assigned, curriculum found; reference list approved | PASS |
| Blueprint drafted (progress bar shown while it ran); every choice answered with real clicks | PASS |
| Weeks planned (mixes of 6–8 items per week); outline approved (tick, then approve) | PASS |
| The character sits at the bottom right (16 px from the edges) and opens the chat window | PASS |
| "Which week looks weakest?" gets an answer | PASS. It named week 8 (H9, fixed in the prompt) |
| "Fix that week" uses the conversation: the answer was about week 8, the week named before | PASS for history; no change was offered because week 8 is assessment-only (correct) |
| "Edit the whole course: make every week title shorter" gives one course-wide change; one click renamed 6 weeks | PASS |
| The changes are approved again | PASS |

### Part 2: write all weeks
| Check | Result |
|---|---|
| Before week 1 is approved, the pop-up explains that week 1 is the example and offers nothing to run | PASS |
| Week 1 written (34 s, 5 items, all checks fine) and approved | PASS |
| The pop-up lists 6 weeks, about 3 minutes, 27 AI text calls, about $0.06, and week 1 skipped as approved | PASS |
| While running: progress bar with time left; the 5 waiting weeks marked; starting a single week is refused | PASS (the message was made specific afterwards) |
| All 6 weeks written one after another in 133 s (estimate 192 s); week 1 untouched | PASS |

### Part 3: wipe the disk, restart, make a video (the Render case)
| Check | Result |
|---|---|
| Server stopped, its **whole data folder deleted**, restarted without presenter clips: the course is back from the bucket (25 files in 0.3 s): 7 written weeks, 13 reference texts, the uploaded files | PASS |
| Set-up page: both presenters "Not on this server" and greyed out; "No presenter" chosen | PASS |
| Video planned (text calls only), plan approved, video made with real clicks: 377 s, 8 scenes | PASS |
| The video plays (HTTP 206, `video/mp4`), and the finished MP4 is in the bucket | PASS |

### Memory (H3), measured
The first make used about 1 GB for ffmpeg. The final pass, measured by hand with ffmpeg's own `-benchmark` on the same files:

| Final pass (210 s video, subtitles burned in) | Peak memory of ffmpeg |
|---|---|
| Before (preset medium, default threads), on Linux | **578 MB**: over Render's 512 MB on its own, so the instance restarts |
| Same, on Windows (subtitles load every font in `C:\Windows\Fonts`; not done on Linux) | 1,093 MB |
| Low-memory mode (now default in the container) | **238 MB** |

In low-memory mode, ffmpeg gets one decoding thread per input, one encoding thread and filter threads 1. It uses a short look-ahead with one reference frame, and "veryfast" instead of "medium", which gave a similar file size (6.8 MB vs 7.4 MB). A unit check confirms the app builds exactly this command.

### Not run (the computer ran low on memory and stopped the test servers)
- **Part 4, the browser safety net.** Not run end to end: a server without storage loses its courses, the course page offers "Put it back", and the restore keeps the texts and marks lost reference files. The code typechecks and builds; it needs one run on a test server.
- **A full re-make through the app with the low-memory settings, and the slide browser's memory on Linux.** The headless browser and the slide encodes run at the same time while slides are drawn; their combined peak on 512 MB is not measured yet. `RACIKILMU_FF_BENCH=1` logs each ffmpeg step's peak memory on the real host.

## 4. What the lecturer needs to do on Render
1. **Connect a storage bucket** (README, "Keep courses safe"). Until then, every restart (15 minutes idle, a crash, every push) still deletes the courses on the server. Each browser keeps its own copy to put back, but uploaded files and made videos are only on the server.
2. Courses lost on the hosted copy before this deploy cannot come back: browsers only start keeping a copy with this version. From now on, a course that a browser has opened can be put back from that browser's home page ("Courses the server lost").
3. If "Make the video" still restarts the instance, set `RACIKILMU_FF_BENCH=1` once and read the `[ffmpeg] peak … MB` lines in the Render log, or move to a plan with more memory.
