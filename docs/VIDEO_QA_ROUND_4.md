# Video builder (step 6): QA round 4

**Date:** 29 Nov 2026 · **Tester:** dummy lecturer, headless Chrome through CDP (1440×900 window, 1920×1080 slide pages)
**Data:** a copy of the Module 6 test course (`4c1cde5967`) on a separate test server (API :5190, web :5188), so the other
session's server and data on :5180 were not touched. **No AI calls were made during this QA.**

Scope: only feature 3, the video builder: the video list, the editor, the plan page, the dialogs, and the designed slide pages.

## 1. What the lecturer asked for (input to this round)

| # | Request | Where it lands |
|---|---|---|
| R1 | "I don't like the plan option, the slides visualization is better." | Remove the separate Plan page; keep everything on the slides canvas |
| R2 | The UI/UX and flow must be understandable | Start, check, make and approve as one clear path |
| R3 | Paid steps (text to speech, AI pictures) are chosen at the beginning; the AI can run the rest first | Set-up before planning, with the cost; the free parts run first |
| R4 | Use asset templates | Module 10/11 `design_principle/templates` (Hyperframes, Remotion, three.js isometric, whiteboard recipe) |
| R5 | Worked example (case sim) styles to choose from: block world ("Minecraft-like"), 3D motion, animation… | A look picker for worked examples |
| R6 | The AI must know how to design the HTML properly, using Hyperframes and Remotion features | Design rules in the planning prompts, plus page-level fixes |
| R7 | Use SVG for graphs and flows | SVG charts, connected-idea diagrams, flowing arrows |

## 2. Findings

Severity: **High** = wrong content or blocks the flow. **Medium** = confusing or poor quality. **Low** = polish.

### Flow and UX

| # | Sev | Finding | Evidence |
|---|---|---|---|
| F1 | Medium | There are two ways to look at the same video: a separate **Plan** page (long scrolling scene cards) and the **Slides** canvas. While the plan waits for approval, the Plan page opens first. The lecturer prefers the canvas (R1). | `before-03-v1a-plan.png`, `before-04-v1a-slides.png` |
| F2 | High | **Paid steps are not chosen at the start.** A new video shows only "Plan the video". The voice, presenter and look are set in a first-run dialog, but only after the plan exists. The cost appears only in the last dialog ("Make the video"), as "9 voice calls", "1 text call", with no money estimate (R3). | `before-10-v3a-empty.png`, `before-06-make.png` |
| F3 | Medium | After approving the plan the lecturer must come back and press "Make the video". Nothing runs on its own, even though everything was already decided. | code: `Primary` in `VideoEditor.tsx` |
| F4 | Medium | The course voice is "Expressive narrator" while the presenter on screen is Prof. Arman. Nothing warns that the voice does not belong to the person shown. | list header, make dialog |
| F5 | Low | Empty video header shows a "~–" duration chip and four unlabelled circles. | `before-10-v3a-empty.png` |
| F6 | Low | The four progress circles in the header have no labels at 1440 px. Their meaning is only in the hover text. | all editor shots |

### Worked examples (case simulations)

| # | Sev | Finding | Evidence |
|---|---|---|---|
| W1 | Medium | Only one look exists for a worked example (flat cards plus one 3D bar chart). There is no way to ask for a block world, 3D motion or a whiteboard (R5). | `Design.tsx` `CaseSimModal` |
| W2 | **High** | **Calculation shows 0 − 0 − 0 = 0.** V2B scene 10 stores `value: 0` for Revenue, COGS and Operating expenses. The number reader handles "1.500.000" but turns "Rp50,000,000" (English thousands) into 0. The numbers check ignores values under 10, so this passed unflagged. | `g-V2B-10.png`; `course.json` V2B slide 10 |
| W3 | **High** | **In a video with AI pictures, worked-example scenes show an empty placeholder on the canvas and in the strip.** The placeholder reads "The AI picture for this slide is made when you press Make the video". But these scenes are always text slides, and their page already exists. | `before-08-v1b-case.png` (V1B scene 8) |
| W4 | Medium | Key result tiles overflow: the third number ("Rp18,000,000") is cut off at the right edge. The number size is fixed at 96 px and never shrinks to fit. | `g-V2B-6.png` |
| W5 | Medium | 3D chart labels overlap ("2,200 cups" is covered by "1,900 cups"). | `g-V2B-9.png` |
| W6 | Low | Before/after cards are small and leave most of the frame empty. | `g-V2B-12.png` |

### Slide design quality (R6, R7)

| # | Sev | Finding | Evidence |
|---|---|---|---|
| D1 | Medium | Layouts repeat. V2A uses *Cards* 4 times and *Steps* 2 times in 9 scenes; V1A uses *Cards* 4 times. The planner's own review says "the visual plan is repetitive". No check flags it. | `course.json` layouts; plan summary |
| D2 | Medium | There is no diagram for **how ideas connect** (A feeds B, B changes C). "Three financial statements" is drawn as three unconnected tiles with a large empty area below. | `before-04-v1a-slides.png` |
| D3 | Medium | Charts are plain HTML bars: no axis, gridlines or highlight. Arrows in *Arrows* (flow) are drawn once and then stand still. | `slide_page.ts` `chartHtml`, flow |
| D4 | Medium | Parts appear at evenly spaced times, not when the lecturer mentions them. Hyperframes keys each beat to the caption cue. | `revealTimes()` |
| D5 | Low | Text never shrinks to fit its box (no fit pass), so long labels can overflow (see W4). | `slide_page.ts` |
| D6 | Low | The planning prompt describes layouts but gives no design rules: when to use which look, variety, reading order = speaking order, SVG diagrams. | `makeStoryboard` prompt |

### Checked and fine
- Video list, editor, dialogs: no console errors, no failed requests, no covered controls.
- Timeline, presenter placement, logos and subtitles on the canvas match the render geometry.
- Make dialog lists what is redone and what is reused.

## 3. Refinement plan (what this round changes)

1. **One editor, no Plan page** (F1). The canvas is the only view. While the plan waits for approval, a slim **check bar** above the canvas shows the checks, the assistant's recommendations and "Approve the plan".
   - Per-slide recommendations (better look, files used, number warnings) move into the *Slide* panel.
   - Thumbnails get warning marks.
2. **Set up first, with the cost** (F2, F3, R3). A new video opens a set-up page:
   - look, presenter, voice, subtitles;
   - worked example: none, or one of four looks;
   - a cost table that marks which steps are free and which are paid.
   - "Plan it" runs the free part at once: plan, designed slides, worked example and preview.
   - The paid part (voice, AI pictures) runs only after the lecturer approves the plan. With "Make it as soon as I approve", it starts by itself after that approval. Approval is never assumed.
3. **Free preview voice**: before any voice is recorded, the preview can read the narration with the computer's built-in voice. The lecturer hears the pacing before paying.
4. **Worked-example looks** (W1, R4, R5), from the Module 10/11 templates:
   - *Motion graphics*: 2D animation, springs.
   - *3D world*: isometric three.js and camera moves.
   - *Block world*: voxel blocks, values as towers of blocks.
   - *Whiteboard*: hand-drawn strokes, marker pen.
5. **Numbers** (W2): one number reader for "50,000,000", "50.000.000", "Rp50 juta" and "1,5". A calculation with no numbers is flagged.
6. **Canvas fixes** (W3, W4, W5): worked-example scenes always show their page; numbers and labels shrink to fit; 3D labels no longer overlap.
7. **SVG visuals** (D2, D3, R7):
   - a new **Connections** diagram (ideas joined by labelled, animated arrows);
   - SVG charts with gridlines and highlight;
   - arrows with moving dots.
8. **Design rules for the AI** (D1, D4, D6, R6):
   - a design guide in the planning prompts: pick the look by what students must see, use variety, keep the order the narration uses, keep text short;
   - a new **Variety** check;
   - parts appear when the narration mentions them.

The results are in §4, added after the refinement.

## 4. Results after refinement (re-QA, same test copy, no AI calls)

### What changed, by finding

| Finding | Status | What was done |
|---|---|---|
| F1 | Fixed | `PlanView.tsx` removed. The canvas is the only view. While the plan waits, a **check bar** sits under the header (`Review.tsx`): the planner's review, the recommendations, the checks, "what approving starts and costs" and **Approve the plan**. It can be collapsed. Per-scene recommendations moved into the *Slide* panel ("Suggested look … Use it", "Based on"), and warning marks appear on the thumbnails. |
| F2 | Fixed | New **set-up page** for an unplanned video (`Start.tsx`): 1 Slides, 2 Presenter and voice, 3 Worked example, 4 Subtitles and logos, 5 When to make it. A cost table on the right marks each step **Free** or **Paid**, split into "Runs now" and "After you approve the plan". "Plan the video" runs only text calls and the free page layout (`POST /videos/:vid/start` → `planFromSetup()`). |
| F3 | Fixed | "As soon as I approve the plan" (`VideoDoc.setup.autoMake`) can be chosen at set-up and switched in the check bar. Approving the plan then starts the making itself. The approval is still the lecturer's own click and is never assumed. |
| F4 | Fixed | A voice that does not belong to the presenter on screen is flagged on the set-up page and in the check bar, with "Use Prof. Arman's own voice". |
| F5, F6 | Fixed | No duration chip before there is a plan. The header progress is now numbered and labelled: Set up · Plan · Your check · Video made · Your approval. |
| W1 | Fixed | Four worked-example looks (`shared/themes.ts` `CASE_LOOKS`, `server/slide_looks.ts`): **Motion graphics**, **3D world** (three.js columns and camera, CSS 3D camera for cards), **Block world** (2×2 block pillars that stack up block by block on a grass platform, "1 layer of blocks = 250 cups"), **Whiteboard** (marker pen writes each part left to right, hand-drawn borders, hatched bars). They can be chosen at set-up, in "Add a worked example", and per worked example in the Slide panel. |
| W2 | Fixed | One number reader, `parseAmount()`: "Rp50,000,000", "Rp50.000.000", "1,5", "1,500.50", "1.500,50", "Rp500 juta", "3 million", "−Rp85 juta". There is a new **"Calculations and charts show numbers"** check at level *fix*, and the server refuses to approve a plan while any check says *fix*. V2B scene 10 in the real course still holds zeros and is now flagged; the lecturer must re-enter its values. |
| W3 | Fixed | Worked-example scenes always show their page, on the canvas and in the strip, also in AI-picture videos. |
| W4, D5 | Fixed | A fit pass shrinks numbers and labels that would overflow, and shrinks or enlarges the whole slide body to fit its area. The capture waits until fitting has finished (`window.__ready`). |
| W5 | Fixed | 3D and block-world labels that would touch are stacked above the previous label. |
| D1, D6 | Fixed in the prompts and checks (**not tested with the live model**, see §5) | A design guide (`DESIGN_GUIDE`) is part of every planning prompt: pick the look by what students must see, use at least 5 different looks, never the same look twice in a row, at most 2 *Cards*, at least one visual, reading order = speaking order, short text, plain numbers. A new **"Slides look varied"** check runs as well. |
| D2, D3, R7 | Fixed | New **Connections** look: ideas in columns, joined by SVG curves with arrowheads and labels; arrows that skip a column bend around the boxes in between; a pulse runs along each arrow once. There is an editor for its ideas and arrows. Charts are now SVG, with gridlines, a highlighted key bar, a line chart with a fading area, and a donut with a centre value. *Arrows* (flow) shows a pulse along each arrow. |
| D4 | Fixed | Parts appear when the narration first mentions them (`cueTimes()`), at least 0.7 s apart. When the narration names fewer than half of the parts, they are spaced evenly. |
| — | Fixed (found during re-QA) | **Hub and Connections boxes were drawn half a box off-centre.** The reveal animation overwrote their centring transform. Position and animation now sit on separate elements. This also fixes the older *Central idea* layout and the round framework drawing. |
| R3 | Done | **Free preview voice.** Before the real voice is recorded, the preview reads the narration with the computer's own voice ("Preview voice: computer (free)"). It can be switched off. |

### Re-QA results

| Check | Result |
|---|---|
| Click-through at 1440×900: set-up page, cost table, look choice, paid picture row, voice mismatch, check bar, labelled progress, free voice toggle, cost of approving, Connections editor, collapse, worked example in an AI-picture video, look picker, make dialog, no studio words | **18 of 18 PASS**, no console errors, no failed requests, no covered controls, no sideways scroll |
| Same click-through at 1280×860 | **18 of 18 PASS** (the open check bar is capped in height on short screens) |
| Unit checks: number reader (14 cases), cue timing (3 cases) | **17 of 17 PASS** |
| Pages photographed at 1920×1080 in all four looks (evidence, mistake, comparison, 3D chart, calculation, apply it), SVG bar and line charts, Connections, Central idea | Looked at one by one; problems found were fixed and photographed again |
| The render's own frame capture (`captureSlide`) on a block-world scene and a Connections scene, encoded with ffmpeg | Works: blocks drop in one by one; 201 frames for 8 s (3D is captured frame by frame) and 108 frames for 12 s (Connections) |
| `tsc -b` (web) and `tsc -p tsconfig.server.json` on the merged app | Both clean |

## 5. Not tested, and limits

- **No live AI run in this round.** One planning run (about 4 text calls) on the test copy was blocked by this session's permission check. The new design guide, the Connections data and the look hints for worked examples have therefore not been tried against the real model. The first real "Plan the video" is the test. Look at the *Slides look varied* check and at whether Connections slides appear.
- **Prices.** Text calls are priced from this course's own spend so far (about $0.0017 per call). Voice clips and AI pictures show "Paid" without a dollar amount until `RACIKILMU_PRICE_VOICE_PER_1K_CHARS` and `RACIKILMU_PRICE_IMAGE` are set in `.env` (from fal.ai's price list). The app does not look prices up by itself.
- **Render time.** 3D-world and block-world scenes are captured frame by frame, at about 3.4 frames per second with SwiftShader. A 30-second block-world scene adds about 4 minutes to a render.
- **Free preview voice** uses the browser's own English voice. Pace and sound differ from the MiniMax voice; it is for checking timing only.
- **Not done:** a full video render with the new looks (it was not needed to check the pages, and the machine was low on memory), and a screen-reader check of the new set-up page.
- The Block world is an original voxel style (blocks, grass, sky). It does not use any game's textures, characters or name.


## 6. Independent QA and refinement (second session, 2026-11-30)

The open items were tested on the test course "QA test · Startup Finance (upload)", video 1A: a real AI planning run and the four worked-example looks. Only text calls were used (3–5 per plan, about $0.002 each). No pictures and no voice were made.

### Confirmed working
- **Set-up page:** works with real clicks. Choosing Block world for "Only this video" is stored.
- **Planning:** a progress bar shows while it runs. Planning uses text calls only (no pictures, no voice), as the cost table promises.
- **Plain words:** none of 21 studio terms appear on the set-up page, the check bar or the Slide, Presenter and Look tabs.
- **Covered or cut-off controls:** none on the set-up page (1024, 1280, 1440 px) or on the editor with the check bar (1280, 1440 px).
- **Slide pages:** all 14 slide pages render inside the frame.
- **Earlier screens:** the layout scan across 14 pages and 4 widths (56 checks) still passes after the merge.

### Found and fixed
| # | Sev | Finding | Fix |
|---|---|---|---|
| Q1 | High | **The live AI ignored the design rules.** The first real plan was Title, Points, Points, Side by side, Cards, Cards, Points, Takeaways: two repeats in a row and no visual. The "Slides look varied" check only warned. | `tooAlike()` in `server/video.ts` checks the rules after planning: no layout twice in a row, Cards and Points at most twice each, at least 5 layouts, at least one visual. If they are broken, the slide designer is asked again with the reasons (`designSlides(…, feedback)`), at most twice, and the better result is kept. Re-plan: Title, Points, Side by side, Arrows, Cards, Steps, Takeaways. The check now says "Varied". |
| Q2 | High | **Wrong arithmetic from the AI:** "Starting cash + Cash collected + Salary paid = 45,000,000" (the salary is added). A calculation has only one operator, so it could not mix + and −. The Module 6 course has a similar case: V1B scene 11 subtracts "Cash inflows". | (a) In a "+" calculation a negative part is drawn as "− 15,000,000", and the AI is told to give amounts taken away as negative values. (b) A new check, "Money in is added, money out is taken away", flags a sum that adds money going out (paid, salary, cost, tax, gaji, biaya, pajak …) or a difference that takes away money coming in (inflow, revenue, collected, pendapatan …). It is a "Please check", because it guesses from the labels and must never block approval. |
| Q3 | High | **The slide editor's number boxes** read with `Number()`, so "50.000.000" and "Rp50,000,000" became 0, and typing a minus sign reset the box to 0 (a negative value could not be entered). This is the same bug class as W2, but on the lecturer's side. | `parseAmount` moved to `shared/numbers.ts`, so the editor and the server read numbers the same way. New `NumberInput` keeps what is typed and reads it when the box is left or Enter is pressed. Real-key test: "-15.000.000" was saved as −15,000,000 and the result became 15,000,000. |
| Q4 | Medium | **3D world:** the tallest column and its label went off the top of the frame. On the calculation scene the columns were cut off at the bottom and their labels covered the formula line. | The camera is now framed from the scene's real extent for every camera angle, as Block world already did. |
| Q5 | Medium | **Labels in 3D and Block world still overlapped:** the old rule only compared each label with the one before it. Block-world labels are also anchored differently. | One shared `placeLabels()` (`WORLD_HELPERS`) measures each label's real box, moves it up past every earlier label, and moves it below them instead when the top of the frame is reached. |
| Q6 | Low | Block world said "1 months", and "1 layer of blocks = 0.4 months". | Singular units; small whole numbers use one block each. |
| Q7 | Low | "Rp2,3 M" was read as 2.3. | "M" with rupiah = miliar, otherwise million; "T" with rupiah = triliun; "B", "K". 22 extra cases pass, on top of the earlier 14. |

All four looks were re-checked on every worked-example scene, at the start and at the end. Nothing is outside the frame, no labels overlap, and no label sits on the title.

### Development start-up
- `npm run dev` crashed with EADDRINUSE when another copy was running, and Vite then moved to 5179 without saying so. `scripts/dev.mjs` now checks both ports first and explains what to do. It starts node and Vite without a shell (no DEP0190 warning), and Vite uses `--strictPort`.
- The server itself also prints a clear message instead of a crash when its port is taken.

### Still open
- **V2B scene 10:** Revenue, COGS and Operating expenses are all 0. Enter the real values; the plan can't be approved until then.
- **V1B scene 11:** it subtracts "Cash inflows". Change it to "+", with outflows entered as negative numbers.
- **Not tested:**
  - **Full render:** a complete video render with the new looks.
  - **AI design pass:** whether the retried design pass always reaches the rules; the better of the tries is kept either way.
  - **Dollar prices** for voice and pictures; this needs `RACIKILMU_PRICE_*`.

## 7. Hosted-copy fixes in the video files (other session, 2026-11-30; see docs/QA_REPORT_5_HOSTED.md)

- `server/video.ts`: low-memory ffmpeg mode (`RACIKILMU_LOW_MEMORY=1` / `RACIKILMU_FFMPEG_THREADS`). It sets one thread per input, an encoder look-ahead of 10 frames with one reference frame, and "veryfast" instead of "medium". Measured on the final pass: 578 MB down to 238 MB. Also `RACIKILMU_FF_BENCH=1`, which logs each ffmpeg peak; and `ffArgs` is exported for a unit check.
- `server/slides_html.ts`: Chromium low-memory flags when `RACIKILMU_LOW_MEMORY=1`.
- `server/library.ts`: `presenterAvailable()`; the library lists `available` per presenter.
- `server/index.ts` `startMake`: refuses a presenter whose clips are not on the server before any paid step. With "make right after approval", the error goes to `v.error`.
- `src/pages/course/video/Start.tsx` and `Inspector.tsx`: unavailable presenters show "Not on this server" and are disabled. Set-up switches to "No presenter" (the hook sits above the early return).
- `startMake` waits for `mediaReady()`, so slides and voice restored from storage are back first.
