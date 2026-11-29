# QA report 3: website readiness, blueprint, weekly mix, assistant, approval, layout (2026-11-29)

## What changed

| Request | Change | Where |
|---|---|---|
| Deploy as a website: no local paths | Reference files are uploaded from the browser. You can choose or drag a whole folder (sub-folders are kept, because folder names help sort books, apps and datasets) or single files. Files are streamed one by one with byte progress. You can add or remove files later on the references page. Reading a server path is only offered when the app runs on your own computer (`RACIKILMU_LOCAL_FOLDERS`, off when `NODE_ENV=production`). | `server/uploads.ts`, `src/components/upload/Upload.tsx`, `NewCourse.tsx`, `Sources.tsx` |
| Blueprint not clickable or editable, no way to give a part to the AI | Every text can be changed by clicking it (Enter or leaving the box saves; Escape cancels): summary, competency name, description and weight, parts (name, how students show it, where they struggle, thinking level, weight), outcomes, passing rules and facts to get right. Each part has a sparkle button that hands exactly that part to the assistant, which can suggest a change you apply with one click. Each part shows the weeks that teach it. | `Blueprint.tsx`, `EditText` in `common.tsx`, `PATCH /design`, blueprint scopes in `assistantReply` |
| Stutter when an AI step starts | Three causes: (1) the same progress appeared twice, in the page and in a tray sliding in at the bottom left; (2) the app refreshed every 2 s and redrew every page even when nothing had changed; (3) the progress card jumped in. Now the tray leaves out work the page already shows, a refresh with no news does nothing, and the card fades in. | `store/app.ts`, `Shells.tsx`, `common.tsx` |
| Progress bar with estimated time | Every running AI step shows a bar, a percentage, the time left ("about 2 minutes left", "Almost done", "Taking longer than usual") and the time so far. Estimates are learned from earlier runs of the same kind of work (`server-data/job_times.json`, median of the last 5), plus the steps already done. | `components/progress/JobProgress.tsx`, `store.ts` |
| Text blocked by cards | The sticky Back/Next bar covered content while scrolling: it now sits at the end of the page. The floating "Ask the assistant" button and the work tray covered text: both moved into the left step rail. A scan for covered or cut-off text found nothing on 14 pages at 1024, 1280, 1440 and 1920 px. | `guide.css`, `Shells.tsx`, `round4.css` |
| Recommend the item mix per week; not every week has everything | The course plan decides each week's mix in one pass over the whole course, by what each kind of item does for students. Only the reading and the graded quiz are fixed. If the plan comes back too uniform (polls or glossary in more than half the weeks, too few different mixes), it is sent back with the reason at most twice. Each week explains its mix ("Why these items") and each item says what it does. | `generateOutline`, `tooUniform` in `pipeline.ts` |
| Each week shows its competency map and references | Week columns show their competencies and the number of references. Week details show why these items were chosen, each competency with the items that teach it (main focus or also) and the other weeks that work on it, and every reference file used. The materials page has the same map. | `WeekMap.tsx`, `Outline.tsx`, `Content.tsx` |
| Competencies across several weeks | The planner is asked for about a third of the parts to come back in a later week for practice. Blueprint and week maps show "also in weeks …". | `pipeline.ts`, `WeekMap.tsx` |
| The AI could not do "edit full week 7 content" | A question that names a week ("week 7", "minggu 7") is answered about that week. The assistant can propose a **week rewrite** (all written materials, with your instruction, keeping facts tied to the sources) or a **week plan change** (title, question, remove, add or rename items). It can also rewrite a single item's material. Everything waits for "Apply change". | `assistantReply`, `/assistant/:msg/apply` |
| "Working on" path hard to find | It is now an @ chip inside the chat box. Click it to choose the whole course, the blueprint, this page or any week. Typing "week 7" offers "Use week 7". | `Copilot.tsx` |
| "Approve the outline": unclear what to do | The page explains what approval means and shows three numbered steps with live status: look through the weeks, no problems to fix (red stops approval, yellow does not), tick the box. Under a greyed-out button it says why ("Tick the box above to approve", "Fix the problem marked Fix this first"). | `Approve.tsx` |
| Looks better at 75% zoom: make it responsive | All sizes are now relative to one base size that follows the window width: about 80% at 1280 px, 85% at 1440 px, full size from 1920 px. Pixel sizes stay inside the 1920×1080 video canvas. | `src/styles/*.css`, `round4.css` |

Also fixed: saving a course could crash the whole server on Windows when another program held the file for a moment (EPERM). Saving now retries, then writes in place.

## QA (dummy lecturer, real mouse and keyboard, test course "QA test · Startup Finance (upload)")
- **Upload:** a 15-file folder with its sub-folders was sent through the API. Roles were read from the folder names. A `../../` path was stored inside the upload, not outside it.
- **Blueprint:** rename with real typing and Enter saves; Escape cancels; opening a competency works; Ask puts the part into the chat chip; the @ menu lists course, blueprint and weeks. All PASS.
- **Weekly mix:**
  - Before: every week had all 8 kinds of item.
  - First new run: 3 different mixes, polls in 5 weeks.
  - With the check: 5 different mixes for 7 weeks; polls, glossary and two-video weeks in 3 weeks each.
  - Competency parts in more than one week: 5 of 18.
- **Assistant:**
  - "In week 7, remove the poll … add a glossary" from the all-weeks view was answered about week 7 and applied; week 7 changed.
  - "Edit full week 7 content so it is simpler" proposed a rewrite of all week 7 materials. Not applied: week 7 has no written materials in the test course.
- **Approval:** steps and reasons are shown; ticking the box with a real click enables the button.
- **Layout:** 56 page-and-width checks clean after the fixes. The first scan found the sticky footer, the floating button and tray, and a duplicate entry in the chip menu.

## Deploying as a website: what is still needed
- **Sign-in and per-lecturer access.** There is none yet. Anyone who can reach the server can see and change every course, and use the AI key. Do not put it on the public internet without it.
- **Settings:**
  - `RACIKILMU_HOST=0.0.0.0` to listen beyond the machine itself;
  - `NODE_ENV=production`, which switches off server-path folders;
  - `RACIKILMU_ASSETS` for the avatar and logo files;
  - `RACIKILMU_MAX_FILE_MB` and `RACIKILMU_MAX_UPLOAD_MB` for the upload limits.
- **Storage:** uploads and courses live in `server-data/`. Use a persistent disk, with backups.
- **Video:** making videos needs ffmpeg and a Chrome or Edge browser on the server for the designed slides.
