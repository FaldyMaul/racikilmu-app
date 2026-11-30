# QA report 6: the hosted copy after connecting storage, and the lecturer's list (2026-11-30)

The lecturer tested https://racikilmu.onrender.com after the Cloudflare R2 bucket was connected and sent this list:

1. Uploading a folder failed: "Could not send “AI_Sandbox_Research_Plan.md”". Use several files instead of a folder.
2. After uploading: no list of files, no "it worked" message, and the reference categories designed before were not visible. The categories should be suggested so the AI knows how to read each file.
3. The assistant pop-up covers the page; it should be a panel on the right that makes room and can be hidden.
4. Asking the AI for 6 competencies instead of 5 did nothing. Renaming a competency did not change its parts.
5. Stutter on `/c/<id>/outline`, `/videos/V1A` and `/videos/V1A?slide=4`.
6. "Arrange the weeks": a box for the lecturer's tips for the AI (optional, with examples); a way to choose the final assessment's parts and look; what "/1020 min" means; the capstone cannot be removed; the outline approval says "15 items have an outcome far above or below their level" but the weeks page shows no warning.
7. "Write the weekly materials": unclear what to do; before writing, show what will happen and take tips.
8. Make Prof. Arman and Hermawan Kartajaya available on the hosted copy (loops only, no lip-sync).
9. "Make the video" stopped at 67% with "Something went wrong (502)" repeating, then 502 Bad Gateway; after reopening, "Video made" showed a spinner for ever.
10. A video added in "Arrange the weeks" should appear in "Make the videos"; a new item should get an AI suggestion of what it could be.
11. A specification for an AI engineer to build a proper assistant agent.

The Render log the lecturer sent shows the storage working: after the crash the instance restarted with an empty disk and restored the course from the bucket (4 files, then 29 media files in the background).

## 1. Findings

| # | Sev | Finding | Cause |
|---|---|---|---|
| F1 | **Critical** | Making a video crashed the instance at 67% (the "draw and put the video together" step). | Render free has 512 MB and 0.1 CPU. The slide browser stayed open while ffmpeg encoded each slide. Measured on this computer (Windows, low-memory flags): browser up to ~930 MB across 11–15 processes, slide encode ~200 MB, the final join ~770 MB on Windows (238 MB on Linux per QA 5). Together they exceed 512 MB. |
| F2 | **High** | After the crash, "Video made" showed a spinner for ever. | A restart marked the job failed but left the video step `RUNNING`; nothing reset it. The same happened to weeks being written, quizzes and final parts. |
| F3 | **High** | While the server restarted, a new "Something went wrong (502)" pop-up appeared every 2 seconds. | Every poll that failed made an error toast. |
| F4 | High | "Could not send …md" during a folder upload. | The message appears when the host answers instead of the app (502/503 while the instance restarts). Sending the same request to the live site without a password gets the app's normal answer (401, JSON), so nothing in front of the app blocks `.md` files. No retry existed; one failure stopped the whole upload. |
| F5 | High | No categories at upload; folder-less files were guessed only from their names (every PDF/Word became "curriculum"). | Categories existed only on the references page, guessed from folder names. |
| F6 | High | A deleted course came back after a restart (found in the storage QA). | A save that was still waiting wrote `course.json` again after the delete, and the storage copied it to the bucket. |
| F7 | High | The assistant could not add or remove competencies; a renamed competency kept its old parts. | The assistant could only edit one text of the selected part. |
| F8 | Medium | The capstone could not be removed and the final assessment's look could not be chosen in step 3. | Final-week cards had no remove button; the parts were only in step 7, without formats. |
| F9 | Medium | "15 items" outcome warnings were only on the approval page. | The weeks page did not read the checks. |
| F10 | Medium | A video added by hand got an odd id ("V17xab"). | Its key did not follow the `week.2Letter` pattern. |
| F11 | Medium | Cloned voices and paid voice previews were lost on every restart. | Only course folders were copied to the bucket, not the studio library. |
| F12 | Low | "/1020 min" unexplained. | Label only. |
| F13 | Low | Stutter on the outline and video pages. | Not reproduced on an idle page (20 s, 0 long tasks, 0 layout shifts, 0 DOM changes, 0 frame reloads on all three pages, local production build). The likely cause on Render is F1/F3: while work runs the pages refresh every 2 s against a host with 0.1 CPU, and after a restart media came back on demand. |

## 2. What changed

| # | Change | Where |
|---|---|---|
| F1 | Low-memory video making: the slide browser starts per slide and **closes before ffmpeg encodes** (measured: browser and encoder overlapped 1 second in a whole video, before: every slide). Slides without a 3D scene start the browser without its software 3D engine. Smaller browser caches. `RACIKILMU_FF_BENCH=1` now also logs the browser's memory per slide on Linux (`[capture]` lines). | `server/video.ts`, `server/slides_html.ts` (`Capture.shut`, `needsWebgl`, `treeRssMb`) |
| F2 | After a restart, every "working on it" state becomes "did not finish" with a plain reason ("…usually means it ran out of memory. Your slides and voice are kept. Press “Make the video” to try again"): jobs, video steps, weeks being written, quizzes, final parts. | `server/store.ts` (`settleInterrupted`) |
| F3 | One calm "Reconnecting" bar while the server does not answer (502/503/504, no connection); no repeated error pop-ups; the same message is never shown twice at once. An action tried meanwhile says once that it was not done. | `src/store/app.ts`, `Shells.tsx` (`AwayBar`) |
| F4, F5 | **Choose files** (several at once, or drag files or folders) instead of "Choose a folder". One row per file with its size, a **category suggested from the name** (curriculum, book, article, dataset, app, picture, notes, answer key, list of links, other; dashed = suggestion) and a guide to what the AI does with each. Each file is sent with its own status and **tried up to 3 times** when the host does not answer; files that still fail are listed with the reason, with "Send again" (only those) or "Continue without them". After sending: "All N files arrived" / which arrived. The server keeps the chosen categories (`roleHints`) and uses them when reading the files (and again after "Read again"). The references page explains the categories and lets the lecturer change a file's category (the list must then be approved again); "No curriculum document" now says to mark one. | `src/components/upload/Upload.tsx`, `NewCourse.tsx`, `Sources.tsx`, `shared/course.ts` (`FILE_CATEGORIES`, `CATEGORY_USE`, `guessCategory`), `server/admission.ts` (`setCategory`, `roleGaps`), `PATCH /sources/:sid` |
| F6 | A deleted course is never written again (pending save cancelled; saves of a deleted course ignored); the bucket removal waits for an upload in progress and refuses later uploads of that course. | `server/store.ts`, `server/storage.ts` |
| F7 | Blueprint: **Add a competency**, remove one, **Add a part**, remove one, **Even out the weights**; items, weeks, outcomes and final parts follow (no item points to a removed part). "Draft again" first asks **how many competencies** (AI decides, 3–8), parts per competency (2–5) and the lecturer's notes. After a rename: "You changed this competency… its parts may still describe the old meaning" → **Suggest new parts** (AI) → "Use these parts" / "They still fit". The assistant can now propose the whole competency list ("make 6 competencies") or new parts for one competency, applied with one click. | `server/blueprint.ts`, `Blueprint.tsx`, `server/pipeline.ts`, `server/index.ts` |
| F8 | "Final assessment parts" in the final week: switch a part on/off (removing the capstone), points (total must equal the final share), **what it looks like** (formats per part, or your own) and notes for the AI, used when the part is created. A final-week card has "Switch this part off". | `FinalParts.tsx`, `ItemEditor.tsx`, `shared/course.ts` (`FINAL_FORMATS`), `PATCH /final/:kind {format, notes}` |
| F9 | Cards that the checks flag get a coloured border and a "Review"/"Fix" chip; a bar above the weeks says how many and why, with "Show only these"; the item window says exactly why. | `Outline.tsx` (`useFlags`), `ItemEditor.tsx` |
| F10 | A video item gets the next free letter (V1C) and appears in "Make the videos"; removing it removes the video. A new or thin item offers **Suggest with AI** (title, what it covers, outcomes, level, time, competency, sources, and for a video how it could look: shape, worked example, chart or diagram); "Use this" / "Suggest another" / "Dismiss". | `server/index.ts` (`videoKey`, `/outline/item/:key/suggest`), `server/pipeline.ts` (`suggestItem`) |
| F11, 8 | The bucket also keeps the studio library: voice list (cloned voices), voice previews and **presenter clips**. Presenter clips are put there once from the lecturer's computer with `scripts/push-presenters.mjs` (never in the repo or the image). A presenter counts as available when its prepared clips are there, also while they are still coming back after a restart (so the set-up page does not switch to "No presenter"). Lip-sync stays off; the presenter is a loop with 3–4 poses. | `server/storage.ts`, `server/library.ts`, `scripts/push-presenters.mjs`, README |
| 3 | The assistant is a **panel on the right that makes room** (the page is never under it), opened and hidden from the **Assistant** button in the top bar (remembered). On medium screens the step list shrinks to its numbers; on small screens the panel slides over with its own Hide button. | `Shells.tsx`, `Copilot.tsx`, `round7.css` |
| 6, 7 | **Notes for the AI** (optional, with click-to-add examples, kept per step) before planning the weeks, drafting the blueprint, writing a week and writing all weeks; each of these first shows **what will happen** (calls, time, what it replaces). The materials page shows the three steps in order. Each week says "560 of 1020 min" and "Student study time this week", with the explanation (17 hours for 3 credits over 8 weeks). | `NotesForAI.tsx`, `Outline.tsx`, `Blueprint.tsx`, `Content.tsx`, `WriteAll.tsx`, `server/pipeline.ts` (`generateOutline(…, notes)`, `generateWeekContent(…, tips)`) |
| 11 | Specification for the assistant agent: ground rules, read tools, change operations mapped to existing code, ChangeSet with preview/apply/undo, context budget, 12 evaluation scenarios, build plan. | `docs/AI_AGENT_SPEC.md` |

## 3. QA results (local copy that behaves like Render)

Production build, `NODE_ENV=production`, password on, `RACIKILMU_LOW_MEMORY=1`, `--max-old-space-size=384`, a local S3 server, no original presenter recordings (`RACIKILMU_ASSETS` empty), the Module 6 course copied in. No AI calls were made (none of the checks below needs one).

| Check | Result |
|---|---|
| Click-through part 1: sign-in, assistant panel at 1440/1280/1100/800 px (page never under the panel, no covered controls, no sideways scroll after two fixes), hide and remember | 21 / 21 PASS |
| References: category guide; change a file's category → used and marked as chosen; list must be approved again | PASS |
| New course with 5 files: one row each; suggestions right (syllabus → curriculum, answer key, dataset, picture, plan → notes); changing one removes "suggested"; summary by category; server uses the categories; kept after "Read again"; no "No curriculum document" issue | PASS |
| Click-through part 2: add / rename / remove competency and part; rename shows "Suggest new parts"; ids kept; no item points to a missing part; "Draft again" asks how many; 14 flagged cards = 14 from the checks; review bar; "Show only these"; item window says why; final parts (capstone off → gone from week 8; on again; format saved); new video V1C listed in "Make the videos" and removed with its item; plan/write pop-ups with notes | 26 / 27 PASS (the one fail was the test reading the time label's text across two lines; the label is correct on screen) |
| Storage: course copy in the bucket matches the server (sources, jobs, videos, written weeks, quizzes, decisions, last change; 92 / 92 media files; extracted texts) | 12 / 12 PASS |
| Restart with the whole data folder deleted: course back from the bucket (15 files in 0.4 s, 121 media in the background), presenters back from the bucket and available | PASS |
| Delete while saving (0, 300, 1200 ms after creating): nothing left on disk or in the bucket | PASS (failed before the fix at 0 ms) |
| Restart in the middle of making a video / writing / creating: nothing keeps "working" | 4 / 4 PASS |
| Server away: one "Reconnecting" bar, no pop-ups, course still on screen; bar gone when the server is back | PASS |
| Idle pages 20 s (outline, video, video slide 4): long tasks, layout shift, DOM changes, frame reloads | all 0 |
| Type checks (web and server), production build | clean |

### Memory while making video 1A (9 designed slides) in low-memory mode, sampled every second (Windows)
The whole step ran to the end: a 271.7 s video with Prof. Arman (his clips restored from the bucket), 1,195 s on one encoder thread.

| Part | Peak |
|---|---|
| Slide browser (Chrome, 11–15 processes, working set) | 832–930 MB with the 3D engine; one ordinary slide 792 MB with it, **694 MB without it** (now the default for slides without a 3D scene) |
| ffmpeg per slide segment | 202 MB |
| ffmpeg final join with the presenter (Windows loads every system font for subtitles) | 807 MB (QA 5: 238 MB on Linux without a presenter) |
| Browser and ffmpeg at the same time | 6 seconds in 20 minutes, only at the hand-over between slides (before: during every slide) |

Note: Windows Chrome's working set counts shared memory in every process and is much larger than headless Chromium on Linux; the real number on Render comes from the new `[capture] … MB` log lines (`RACIKILMU_FF_BENCH=1`).

## 4. Not done / still open
* **Not tested on the live copy.** These changes are not pushed yet: pushing to `main` redeploys and restarts the Render service. The live storage QA script (`qa_live.mjs`: bucket ↔ server comparison, restart test, delete test) is ready and needs the test password and a read-only R2 key in a local file.
* **Making videos on Render free is still likely to fail**: 0.1 CPU makes the final encode very slow, and the browser alone may not fit in 512 MB with the server. The course is safe if it crashes, and the video then says what happened. For reliable videos: a plan with 2 GB or more, or make videos on the lecturer's own computer.
* **AI paths not run live** (to avoid paid calls without a separate go-ahead): "Suggest new parts", "Suggest with AI" for a new item, the assistant's competency list, notes passed to planning and writing. They type-check and their non-AI halves are tested.
* The presenter clips are not in the real R2 bucket yet: run `node scripts/push-presenters.mjs <keys file>` once (needs a key with write access).
* The assistant agent in `docs/AI_AGENT_SPEC.md` is a specification; the current assistant gained competency and part changes only.
