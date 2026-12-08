# Video studio (feature 3)

**Date:** 29 Nov 2026 · **Tested on:** Module 6, week 1 (V1A, V1B)

The video studio is built on the Module 10 and 11 video builders. Their settings were measured in
`projects/module-10/.../W07_V7A_02_VIDEO_BUILDER_END_TO_END.md` and
`projects/module-11/.../render_video_w06_v6b_{hyperframes,master}.py`. They are now app settings
a lecturer can change.

## 1. What a lecturer can choose

| Choice | Options | Recommended first | Benchmark source |
|---|---|---|---|
| **Look** | *Designed slides* (HTML/CSS pages, parts appear with the voice, coral highlight ring) · *AI illustrated* (gpt-image-2.5 picture per slide) | Designed | M10/M11 “Hyperframes” highlight pages; Agent 3 PPT images |
| **Presenter** | Prof. Arman (4 gestures) · Hermawan Kartajaya (3 gestures) · No presenter | Prof. Arman | `projects/assets/avatar_loop/*.mp4` |
| **Presenter per slide** | Left · Right · None; Waist-up · Close-up; gesture | None on title/summary, then alternate right/left; close-up for one number or quote; gesture follows the slide | M11 storyboard `avatar.position/framing_mode` |
| **Voice** | Prof. Arman voice · Hermawan Kartajaya voice · 12 general MiniMax voices · custom voice made from a recording | The presenter's own voice | `Voiceb2cbdef81790612411`, `Voice121a46c21790779388` (speed 0.9, timbre +25) |
| **Subtitles** | In the picture or file only; drag anywhere vertically, or Bottom/Top; Small/Medium/Large; Dark box/Light box/Outline | Bottom, large (42 px), dark box ending at y 1050–1055, moved slightly away from the presenter | M10 Agent 5: centred, Segoe UI 32 bold, translucent black box at y≈995 |
| **Logos and pictures** | Built-in logos (partner strip, ITS, MB ITS, PSPI-KP, MarkPlus) or uploads; drag, resize, corner snap, transparency, hide on title | Partner strip bottom right, 478 px wide | `brand_logo_v4.png` 478×73 at x=1442, y=1007 |
| **Ending** | Closing logo animation on/off | On | `closing_logo_v4.mp4` (3.07 s) |
| **Scope** | All videos in the course, or only this video | All videos | — |

The setup dialog opens the first time a video is opened. Every recommendation is pre-selected and
marked “Recommended”.

## 2. How a video is made

```
storyboard (LLM: slides, narration, layout, icons) → lecturer approves the storyboard
→ visuals: designed pages written as HTML  |  AI pictures (only missing ones)
→ voice per slide with the chosen voice (only slides whose voice or words changed)
→ Indonesian subtitles (only missing ones)
→ render on this computer:
     designed pages photographed frame by frame in headless Edge/Chrome (full rate only while something moves)
     presenter loop: 720x768 upper body, ping-pong, chroma key, 750x800 (waist) or 780x780 (close-up)
     logos, burned ASS subtitles (one translucent panel per cue), closing animation
→ lecturer watches and approves
```

Only what changed is redone. A changed video keeps its old file watchable, marked “Changed: make it
again”, and its approval is reset.

## 3. The editor

- **Left:** slide strip with real thumbnails (the designed page or the AI picture, with the presenter).
- **Centre:** the canvas, drawn with the same geometry as the render (`shared/video.ts`), so what you see
  is what is rendered. Click the presenter, a logo or the subtitle bar to select it; drag logos and the
  subtitle bar. *Show safe area* outlines where slide content may go.
- **Below:** timeline with Slides, Presenter, Voice (recorded or still to record) and Subtitles tracks; play
  the preview with the recorded voice, the reveal animation and live subtitles.
- **Right:** *Slide* (layout tiles, title, parts with icons, narration with word count), *Presenter*,
  *Look*, *Assistant*.
- **Assistant:** works on the selected slide, or on the whole video when you click the empty canvas. It can suggest
  a new title, points or narration; nothing changes until you press “Apply change”.

## 4. Changes from the benchmark (measured, not assumed)

| Change | Why |
|---|---|
| LatentSync lip-sync is back on when `LIPSYNC_ENGINE=latentsync` (5 December 2026, see §12); the presenter loop is upscaled with video2x since 7 December 2026 (§14) | Lip-sync was off on request in round 1, so the mouth did not follow the voice (pilot feedback PT-0026). The upscale uses the local copy in `../tools/video2x`; hosts without it use the 720×768 loop. |
| Chroma key `chromakey=…:0.11:0.05` + despill 0.25 instead of `colorkey=0x14a045:0.25:0.02` + despill 0.5 | The Module 10 key was tuned on upscaled lip-sync clips; on the raw loops it ate into Prof. Arman's shiny blue suit (blocky grey patches). Compared side by side on suit and hair edges. |
| Hermawan loops scaled to 72 % on matching green | His loops are 1080×1920 and filmed closer; without this he looked about 40 % larger than Prof. Arman. |
| Speech model stays `fal-ai/minimax/speech-2.8-turbo` | Same model as the course; it accepts Hermawan's `voice_modify` settings (checked). |
| No silent fallback voice | A failed voice now stops with an error instead of switching to another voice. |
| AI pictures fill the frame with their own edge colour | gpt-image backgrounds are `#F6F7F9`, not `#F8F9FA`; the difference showed as a rectangle. |

## 5. QA of this round

Click-through as a dummy lecturer (headless Chrome, 1440×900): **30 of 30** checks passed, no console
errors, no failed requests, no sideways scrolling. Covered:
- first-run setup with recommendations
- presenter side, framing and reset
- presenter switch (voice follows), a general voice, back to Prof. Arman
- subtitles top/bottom
- logo add, corner snap, drag and remove
- layout change
- preview playback, timeline seek
- assistant scope per slide and for the whole video
- assistant suggestion applied
- make dialog
- focus mode

Renders checked frame by frame:

| Video | Settings | Time to make | Length | Result |
|---|---|---|---|---|
| V1A | Designed, Prof. Arman, his voice (existing clips reused) | 3 min 57 s | 4:31.8 | Presenter alternates sides, content never under the presenter, reveals in sync, one subtitle panel, logos, outro |
| V1B | Own settings: AI illustrated, Hermawan Kartajaya, his voice (8 new clips) | 5 min 2 s | 5:05.2 | Same checks; picture seamless after the edge-colour fix |

Also checked:
- all 14 voices produce a preview
- uploads: PNG accepted; wrong type and non-pictures refused, and the refused file is removed
- deleting a picture also removes it from every video
- voice cloning without the consent box is refused

**Not tested live:** making a custom voice. It needs a real recording and the speaker's consent, and it
costs a voice-clone call. Its input fields were checked against fal's validation, without running a
job. Treat it as untested until the first real use.

## 6. Open points

- The presenter's lips do not move with the voice (lip-sync is off). Use the close-up framing sparingly.
- V1A was changed during this test (slide 2 title applied from the assistant). Both week-1 videos wait
  for the lecturer: V1A must be made again, then approved; V1B can be watched and approved.
- Designed slides use the storyboard's text. The V1A/V1B storyboards were written before slide text was forced into English,
  so some titles are still in Indonesian. Use the assistant's “Clearer title” or edit them.

---

# Round 2: case simulations, literature fidelity, design systems

## 7. What was added

| Feature | What the lecturer gets | Benchmark |
|---|---|---|
| **Case simulation** | *Add a case simulation* inserts 4–6 full-screen beats (no presenter), built from this week's reading: **Evidence card → Trap → Race or 3D world → Formula → Transfer table**. Each beat has its own narration and subtitles. *Remove the whole case simulation* takes it out again. | Module 10/11 `case_sim/` blocks (beats, evidence cards, trap, MAPE race, three.js world, framework simulation, transfer table, 0 % avatar) |
| **Framework register** | *Frameworks* in the editor. If a reference folder holds a `05 - Framework Fidelity Pack`, it is imported as is: elements, layout, display rule, the pack's module drawings and its fact register. Otherwise the frameworks are found in the curriculum document; names not found word for word are flagged; the lecturer ticks *Checked against the source*. | `frameworks.json` (Module 10 pipeline v2: `elements`, `layout`, `display` MODULE_DRAWN / MODULE_OWN / INTERNAL_ONLY / NARRATION_ONLY) |
| **Framework slide** | The framework is redrawn from its exact parts (hub, chain, cycle, groups, list, lanes, matrix, pyramid, formula) with “Redrawn from <source>”. Originals marked INTERNAL_ONLY are never shown. | “No AI recreation” rule of the fidelity packs |
| **Figure slide** | Shows a picture from the reference folders (not answer keys), with a reminder to show publisher figures only with permission. | ADMITTED_ASSET shots |
| **Design systems** | *Atelier* (rounded cards), *Executive* (accent kicker, accent headline phrase, page numbers), *Midnight* (dark grid, glow), *Editorial* (white page, rules, big numbers). | The lecturer's HTML decks in `ModelHub/Product_Document` (customer presentation, capacity brief, AI security reference) |
| **Palettes** | Navy & coral, Navy & red, Ink & violet, Teal & amber, Forest & gold, Charcoal & orange. | Same decks + RacikIlmu house colours |
| **Motion** | *Lively* (Remotion-style springs, counting numbers, growing charts, drawn arrows), *Calm* (fade and slide), *Still*. | Remotion spring / Hyperframes `seekToFrame` |
| **New layouts** | Number tiles (with waffles), Chart (bars, line, donut), Flow (drawn arrows), Hub, 2×2 matrix, Timeline, Before/after, plus the six case-simulation beats. Each has an editor (values, units, source line, table, formula, trap). | Stat tiles, flows, hub diagrams, charts and tables of the decks |
| **Assistant** | On a slide: “Suggest a better layout for this slide” returns a new layout with its data, which you can apply. On the whole video: “Suggest a design theme for this video”. | — |

## 8. Accuracy rules built in

- **Numbers come from your files.** Every number on a slide, case beat or chart must appear in the week's reading, the curriculum
  document or the fact register; “Rp500 juta”, “1,2 miliar” and “Rp60.000.000” are understood. Missing ones are listed in the
  storyboard check. Formula results are calculated by the app, never typed by the AI.
- **Frameworks are not improvised.** Slides draw the register's parts in order; unchecked frameworks are flagged.
- **Case beats keep their shape.** A race needs at least 3 runners, a 3D world at least 4 values; otherwise the beat becomes an evidence card or race.
- **Made-up cases are not labelled** “fictional” for students (since round 8): the provenance stays in the data; older videos lose the label when they are made again.
- **Plain language (brief 01).** The plan check lists two more rows: *Narration is plain English* (short sentences, no stock phrases or dashes, the course terms said in English) and *Subtitles follow the course style* (“Anda”, the course term for each idea, short sentences). They reuse the checks of the written materials (`shared/style.ts`); a chat leftover or another word than “Anda” in a subtitle is *Fix this*, the rest is *Check*.

## 9. QA of round 2 (Module 6, week 1)

**Gallery check** of all 21 layouts in the 4 design systems (rendered and looked at before building the editor). Fixed from it:
- content now fills the frame
- money is written "Rp500 juta" / "−Rp85 juta"
- the 3D camera frames every block
- trap tags are readable on the dark theme
- the timeline's slide blocks are no longer stacked by old prototype CSS

**Real run on Module 6:**
- Frameworks were found in the curriculum document (6: three financial statements, cash-flow activities, driver-based modelling, scenario analysis, financial ratios, funding options), each with its exact parts. All of them wait for the lecturer to check them, except the one checked during this test.
- V1A: slide 3 became a framework slide; the course look became *Executive · Navy & red · Lively*. Made again (8 min 37 s, no AI cost).
- V1B: a case simulation was added after slide 6 (6 beats, 6 new voice clips) and the video got its own *Executive* look. It is still *AI illustrated* for its own slides. Made again (16 min 18 s, 8:04 long).

**Found and fixed during the run:**

| # | Finding | Fix |
|---|---|---|
| 1 | Held frames froze counting numbers mid-way (showed −Rp75 million instead of −Rp85 million, −31 instead of −35) | Frames are captured until the slowest animation has finished (1.25 s after every timed part); 3D slides are captured frame by frame |
| 2 | “Rupiah” unit shown as a suffix | Recognised as currency: Rp60 million |
| 3 | A race with 2 runners; a 3D world with 2 values | Fewer than 3 runners → evidence card; fewer than 4 values → race or evidence |
| 4 | Negative cash shown as tall positive 3D blocks | Negative values in the warning colour with a minus sign |
| 5 | Numbers check missed “Rp500 juta”-style amounts and minus signs | Multipliers (ribu, juta, miliar; thousand, million, billion) and signs understood |
| 6 | A framework without groups was drawn as thin rows | Drawn as large numbered tiles |
| 7 | A slide request with an empty narration stored the word “null” (caused by my own test call) | The server accepts only text for titles and narration; the affected case simulation was removed and generated again |
| 8 | Assistant layout/theme suggestions shown as raw data | Shown in words: “Flow · Credit sale / Profit rises / …”, “Executive design · Navy & red” |

**Click-through:** 15 of 15 checks, no console errors. Covered:
- theme picker; switch to Midnight, palette, back to Executive
- framework register; case-simulation dialog
- grouped layout picker; framework slide picker; number-tile editor
- case-beat editing
- assistant layout suggestion applied (slide 4 became a Flow with drawn arrows)
- assistant theme suggestion

**Numbers check, honest result:** four of V1B's original slides (and V1A slide 6) still show amounts such as Rp500 million. These came from an earlier version of the week-1 reading, which was rewritten in QA round 1. The check flags them; the lecturer should edit those slides or write the storyboard again.

**Render time:** about 8.5 min for a 4.5-min designed video. Capture now waits for every count-up and chart; it is slower than before but correct.

## 10. Round 3: check the video plan first, plain language, smoothness (2026-11-29)

### What changed
- **Video plan page** (`src/pages/course/video/PlanView.tsx`). It opens first while the plan waits for the lecturer's check, and a **Plan / Slides** switch sits in the top bar.
  - The header gives a two-sentence review of the plan, plus three recommendations:
    - **Look of the slides**: slide style, colours and movement, with the reason. Accepted with one click ("Use this look").
    - **Worked example**: where it helps, why, and what it would show. Accepted with "Add it".
    - **Voice and presenter**.
  - The plan checks are listed under the recommendations.
- **Each scene card** shows the following, and every part can be edited or opened on the canvas:
  - a live thumbnail with the presenter in place;
  - the editable title;
  - **On screen**: the look and why it fits, plus a better look when the assistant has one ("Use it");
  - **Lecturer says**: editable, with the word count and seconds;
  - **Based on**: the course files, or "This week's reading", and the book model if one is used, with whether it was checked;
  - a number warning;
  - **Movement and highlight**: what appears when, with the same timing as the finished video;
  - **Presenter**: side, framing and pose, and whether this was the recommendation;
  - **Subtitles**.
- **Server**:
  - New `planVideo()`: one text call. It runs automatically after a plan is written, and again with "Recommend again" (`POST /videos/:vid/plan`).
  - `POST /videos/:vid/slide/:n/use-suggestion` applies a recommended look.
  - New fields: `Slide.refs`, `Slide.lookWhy`, `Slide.suggest` and `VideoDoc.plan`.
  - The recommendations never change the content on their own.
- **Stutter fixed**:
  - Presenter loops are re-timed 24→25 fps frame for frame. Before, one frame each second was shown twice.
  - The back-and-forth loop no longer repeats its two turning-point frames: 478 distinct frames out of 478, where the old loop had 500 frames with repeats.
  - Prepared files are versioned (`_v2`), so they rebuild by themselves.
  - In the editor preview, the slide is driven every animation frame from a shared clock. React updates only about 10 times a second, instead of re-rendering the whole editor on every frame.
- **Buttons that looked dead**:
  - Greyed-out buttons now show a "not allowed" cursor and say why on hover ("Approve the plan first", "Wait until the current task has finished").
  - Real mouse clicks were tested on scene pictures, thumbnails and the view switch.
- **Header**: the title keeps at least 220 px and is clamped to two lines. Below 1640 px, finished steps shrink to dots with a tooltip, so "Approve the video" no longer runs off the screen.
- **Plain language** (one word list in `src/pages/course/video/words.ts` and `shared/themes.ts`):

  | Before | After |
  |---|---|
  | case simulation, beats | worked example; Key result, Common mistake, Comparison, 3D chart, Calculation, Apply it |
  | storyboard | video plan, scenes |
  | framework register, fidelity pack | Models from books, your team's framework list |
  | design system, palette, motion | slide style, colours, movement |
  | Designed / AI illustrated | Slides built from text / AI-drawn pictures |
  | safe area | text area |
  | lip-sync | the mouth does not move with the voice yet |
  | Hub, 2×2, Number tiles, Figure | Central idea, Four boxes, Key numbers, Picture from your files |

  Job labels, error messages and the step 6 guide were rewritten the same way. The planner is told to name looks only by these names.

### QA (dummy lecturer, CDP, real mouse and keyboard), 1440×900 and 1280×860
| Check | Result |
|---|---|
| Plan page opens with recommendations and 9 scene cards | PASS |
| Scene card has all six parts | PASS |
| Better-look recommendation is offered and clickable | PASS |
| Typing in "Lecturer says" saves on leaving the box | PASS |
| Scene picture opens that scene on the canvas | PASS |
| Thumbnails take real clicks (earlier "unclickable" was the strip being below the fold, not a covered button) | PASS |
| Worked example is grouped on the V1B plan | PASS |
| No covered controls (plan top, scrolled, V1B) | PASS |
| Header fits at 1440 and 1280 | PASS, after the fix |
| Preview 53–54 fps, worst gap 67 ms | PASS |
| No studio words on the plan, the canvas (Slide, Presenter, Look tabs) or the video list | PASS, after one fix ("case simulations" in the Midnight style description) |

Found and fixed during QA:
- The scene number covered the slide title.
- The header overflowed.
- The planner wrote "The trap slide…".
- The number check said "Check slides 6: 500, 300"; it now says "Check scene 6: these numbers are not in your files (500, 300)".

Known limits:
- A planner reason can describe its *recommended* style rather than the current one (for example "dark look" while the video is still light).
- The mouth still does not move with the voice.
- Editing a scene's narration drops that scene's recorded voice, even if the text is later changed back.

## 11. Round 4: set up first, one canvas, worked-example looks (2026-11-30)

QA findings and results: `docs/VIDEO_QA_ROUND_4.md`.

**Flow now**

```
Set up (Start.tsx): slides · presenter and voice · worked example look · subtitles/logos · when to make it   [cost table: free / paid]
  → "Plan the video"  POST /videos/:vid/start → planFromSetup(): plan + recommendations + worked example + slide pages (text calls only)
  → Check on the canvas (Review.tsx check bar; per-scene notes in the Slide panel; free computer voice in the preview)
  → Approve the plan   (blocked while a check says "fix"; with setup.autoMake the making starts right away)
  → Make: voice clips, AI pictures (if chosen), subtitles, render   → Watch and approve
```

- The separate Plan page is gone (`?view=plan` no longer exists).
- New data: `VideoDoc.setup`, `Slide.caseLook`, `Slide.diagram`, and the layout `diagram` ("Connections").
- New routes: `POST /videos/:vid/start`, `PATCH /videos/:vid/setup`, `GET /courses/:id/video-prices`. The `/casesim` route takes `look`; `PATCH /slide/:n` takes `diagram` and `caseLook`; the latter applies to the whole worked example.
- Worked-example looks live in `server/slide_looks.ts`: motion graphics, 3D world, block world and whiteboard. Each is drawn on this computer from the same numbers, following the Module 10/11 motion guide (`projects/module-1x/design_principle/AGENT_GUIDE_MOTION_VIDEO_BUILDER.md`).
- Every visual is a pure function of time (Hyperframes `seekToFrame`), with Remotion-style springs and seeded randomness only.
- The AI never writes HTML. It fills data under `DESIGN_GUIDE` (in `server/video.ts`), and the app draws the page.
- Parts appear when the narration mentions them (`cueTimes` in `shared/video.ts`), the same in the editor and in the render.
- Numbers are read by `parseAmount` (English and Indonesian separators, juta/million, signs).
- Prices: text calls use this course's measured spend per call. Voice and pictures need `RACIKILMU_PRICE_VOICE_PER_1K_CHARS` and `RACIKILMU_PRICE_IMAGE` in `.env`.
- Test servers: `RACIKILMU_DATA` (in `server/util.ts`) moves the data folder, and `RACIKILMU_PORT` / `RACIKILMU_WEB_PORT` (in `vite.config.ts`) move the ports, so a test copy can run beside the main one.

## 12. Presenter and lip-sync switched on, not run yet (5 December 2026)

Asked by the user: switch on every presenter feature for the next module, without running any paid step now.

- **Presenter:** on by default (decision D2). `CourseProfile.presenter` is now `true` for new courses; the new-course page says Prof. Arman presents the videos. Each video can still choose "No presenter".
- **Lip-sync (LatentSync on fal):** on by default since 7 December 2026 (`LIPSYNC_ENGINE=none` switches it off), when the video's "Lips follow the voice" switch (Look › Presenter, `VideoStyle.lipSync`) is not off.
  - Stays on, with a warning (the user, 8 December 2026). `render.yaml` sets `LIPSYNC_ENGINE=latentsync` explicitly, the server logs a `[lip-sync] ON` line at start, and the studio shows a yellow "Paid lip-sync is on" note with the number of clips, the price at fal's list price and the wait, and where to switch it off: in the "Make the video" dialog, in the set-up (which now has the switch too) and under Look › Presenter (`lipSyncWarning` in `shared/video.ts`). Test mode shows no warning.
  - The wait is shown as a range (`lipSyncWait`): the app sends two clips at a time; whether fal runs them together was not measured, so 6 clips read "18–36 minutes" (one real clip of 32 s took 7 minutes).
  - When the video is put together (`assemble` → `makeLipSync` in `server/video.ts`), each slide that shows the presenter gets one clip from `fal-ai/latentsync`: the slide's gesture loop (720×768, 25 fps) and its voice with 1.5 s of silence after it (`LIPSYNC_TAIL`; LatentSync cuts the last syllable without it, guide `03_5_AVATAR_GENERATION.md`). Input: `video_url`, `audio_url`, `guidance_scale` 1.5, `loop_mode` pingpong, `seed` 42.
  - Files go to fal through its file storage (`uploadFile` in `server/fal.ts`: ask for an upload address, then PUT the bytes).
  - The clip is kept as `lipsync_NN.mp4` with `Slide.lipSync` (key = mode, presenter/gesture, voice-file hash) and made again only when the voice or the gesture changes.
  - In the master pass each clip is keyed, framed, moved to its slide's start (`setpts=PTS-STARTPTS+start/TB`) and shown only during the slide (`lipSyncOverlay` in `shared/video.ts`, `eof_action=pass`). Slides without a clip keep the plain loop.
  - A failed clip stops the build with the slide number and how to build without lip-sync (no silent switch back).
  - Cost: one paid call per presenter slide (about 6 per 5-minute video). The cost table shows "Move the presenter's lips with the voice (N clips)" with the minutes of presenter video and the dollars: fal's list price, $0.20 a clip up to 40 seconds and then $0.005 a second (`lipSyncUsd`), or `RACIKILMU_PRICE_LIPSYNC_PER_MIN` when set. The same price is written under the lip-sync switch.
- **Test mode (free):** `RACIKILMU_LIPSYNC_TEST=1` makes stand-in clips on this computer instead (the loop cut to the speech; lips do not move), so the whole build path can be tested without paying. The built video records `built.lipSync` as `latentsync`, `test` or `off`.

**Checked (no paid call made):** unit tests in `shared/video.test.ts` (engine, on/off, which slides need a clip, re-make after a new voice or gesture, cost units, the overlay filter). A free render on this computer put a stand-in clip made from Prof. Arman's real loop through the app's own filter lines: presenter pixels in the presenter box 0 % before the slide, 35 % and 34 % during it, 0 % after; the green key was clean.

**Not checked yet, because nothing paid was run:** the fal upload call, the LatentSync reply, and how the green key behaves on a LatentSync clip (Module 10 needed a different key for upscaled lip-sync clips). First run for the next module: one short video, then look at the presenter before making the rest. Brief 03 §3.5 adds the side-by-side test of lip-sync models.

## 13. Videos after a new outline, and the video's own case (QA, 7 December 2026)

Found in the brief 10 test run, fixed in code:

- **A video the outline no longer plans.** After the outline was planned again with one video a week instead of two, the old records (V1B, V2B, …) stayed. Their plan button failed with "This video is no longer in the outline", and the video step could never be done.
  - Now `ensureVideos` keeps a record only when the outline still plans its item or when work was made for it (slides or a made video). Nothing made is deleted (`keepVideos` in `shared/outline.ts`).
  - The journey counts only videos the outline plans, and the video list hides empty records the outline no longer plans.
- **The video retold the reading's example.** V1A told the reading's opening case again in other words (the same 200 catering packs and Rp30 juta). The five-word overlap check stayed at 7%, because the words were different.
  - The storyboard prompt now lists the distinctive numbers of the reading's examples and asks for a different case, with other people and other numbers (`caseNumbers` in `shared/narration.ts`).
  - The new storyboard check `same_case` ("The video has its own case") flags a video that uses two of those numbers, or one number with one of the reading's names (a second run told the reading's "online shop in Bandung, Rp80 juta" again). Years and counts under 10 are not counted.
  - The NUMBERS rule no longer forces the reading's numbers: facts and statistics still come only from the sources, but a practice situation (an everyday story; before 2026-12-07 introduced with "Imagine…") may use simple round numbers of its own.

## 14. Subtitle timing, slide pauses and the presenter upscale (7 December 2026)

Speech (MiniMax) and loudness are unchanged (−16 LUFS per channel, about −13 LUFS for the stereo file).

**Slide timing.** The slide appears 0.5 s before the voice starts (`LEAD`) and stays 0.9 s after it ends (`PAD`, was 0.6). The voice track, subtitles, reveal times, studio preview and lip-sync input all use the same lead.

**Sentence times.** fal's MiniMax endpoint returns no timestamps, so whisper.cpp (MIT licence, model `base.en`) listens to each clip on this computer (`server/whisper.ts`). The heard words are only matched to the known script (`wordSentenceTimes`): a sentence starts where its first word is heard, and a pause beside that point gives the exact edge. Settings: `RACIKILMU_WHISPER=0` (off), `RACIKILMU_WHISPER_DIR` (default `../tools/whisper`). Without it (hosted server, low-memory mode, a non-English voice, or under 60% of the words recognised), `sentenceTimes` matches the boundaries to the pauses; that is an estimate and can take a pause after a colon for a sentence end. `slide.timing` records `words`, `silence` or `share`.

**Look.** White Segoe UI bold on one translucent box that hugs the words (libass BorderStyle 4), centred, at most two lines of 50 characters (was 42), moved slightly away from the presenter; a long bottom line moves left to miss the logos. Large is 42 px (was 40, 46, then 50) and medium 34 px (was 32) on the 1920×1080 frame; slide content leaves room for two lines. A line does not end on a conjunction, preposition, article, negation or helper word. Sources: [Netflix timing](https://partnerhelp.netflixstudios.com/hc/en-us/articles/360051554394-Timed-Text-Style-Guide-Subtitle-Timing-Guidelines), [Netflix Indonesian](https://partnerhelp.netflixstudios.com/hc/en-us/articles/216009727-Indonesian-Timed-Text-Style-Guide), [DCMP Captioning Key](https://dcmp.org/captioningkey/print). Neither gives a font size; the user set it by watching samples (50 px was too big). Bottom is y 1020, so the box ends about 25 px above the edge (§15).

**Where a subtitle changes** (8 December 2026): a whole sentence stays one subtitle when it fits two lines, for up to 10 s (was 7); a longer one is cut after a comma, else before a word that opens a clause, else before a preposition. This is longer than Netflix's 2 × 42 and 7 s, on the user's request.

**Reading time** (`buildCues`):
- a subtitle stays up to 1 s after its sentence;
- two subtitles are 2 frames apart, and a gap under 0.5 s is closed to 2 frames;
- a subtitle that is too fast (over 17 characters a second) stays longer, and the next may start up to 0.5 s later;
- no subtitle passes the end of its slide.

Times are read from the audio again at every build, so videos voiced earlier get these rules when they are made again.

**Presenter** (`server/upscale.ts`). The green-screen loop is upscaled to 1440×1536 with video2x (`libplacebo`, shader `anime4k-v4-a+a`) before keying, once per gesture, and kept beside the loop. Lip-synced clips are upscaled the same way, then keyed and sized into one small clip per slide before the final pass. Settings: `RACIKILMU_UPSCALE=0` (off), `RACIKILMU_UPSCALE_SHADER`, `RACIKILMU_VIDEO2X`. `built.presenterSize` records which size a video used.

## 15. The Module 11 setup is the default (7 December 2026)

Source: `projects/module-11/storyboard_guides` and the week scripts. `server/house_style.test.ts` holds these values.

| | Setting | Same as Module 11 |
|---|---|---|
| Voice | `fal-ai/minimax/speech-2.8-turbo`, `Voiceb2cbdef81790612411`, speed 0.92 (set by the user after trying 1.0, 0.95 and 0.85), 44.1 kHz at 256 kbps, normalisation −18 / 8 / −0.5; breath tags and a leading "um" removed; 20 ms fade-in | yes, except the speed (and mp3 instead of flac) |
| Lip-sync | `fal-ai/latentsync`, guidance 1.5 (was 1.0), ping-pong, 1.5 s tail | yes. Module 11 also sent `num_inference_steps`, which the model does not accept |
| Presenter | the four `Arman_*.mp4` loops, crop 720×768, waist 750×800 at the same positions, upscaled 2× with `anime4k-v4-a+a` | yes |
| Close-up | 640×640 (was 780×780, too soft), standing on the bottom edge at x 1280 or 0, fully inside the frame | no, on request |
| One-hand gestures | mirrored when the hand would reach to the edge of the screen ("Making a point" on the left, "Explaining" on the right), in the preview and the video (`mirrorPresenter`) | new |
| Keying | `chromakey` 0.11 | no: Module 11's `colorkey` 0.25 made the suit see-through when reproduced here |
| Logos | partner strip 478 px, flush bottom right (x 1442, y 1007); was top right | yes |
| Closing | `closing_logo_v4.mp4`, 3.07 s, silent | yes (already) |
| Loudness | −16 LUFS on the mono voice, about −13 LUFS for the finished stereo file | no: kept on request (a finished Module 11 video measures −20.3) |
| Subtitles | 42 px, bottom y 1020, box ending at y 1050–1055 | no, on request: lower than their y 1025 (Modules 10 and 11 are identical), and they used 32 px, and five students called subtitles of that size too small (PT-0178, PT-0398, PT-0581, PT-0592, PT-0599). The player's control bar can cover this band while it shows (it was y 930 to avoid that, brief 03 §3.2) |

Existing courses keep the logo place and any subtitle position the lecturer chose; one that saved an old default (y 930, 990 or 995) is read at y 1020, and a course still on the first default (y 995, Medium) is read as Large too (`currentStyle` in `shared/video.ts`, used by the server's `styleOf` and the studio). Since 8 December 2026 this is done when the style is read, not written back: opening a course changes nothing that is saved. Likewise an old "fictional teaching case" label on a worked example comes off when the video is made again (`unlabelCaseSlides`, at the start of the voice and assembly steps), not when the course is opened. The new large size, close-up and mirroring apply when a video is made again. A voice already recorded keeps its old speed until it is recorded again (paid).

**Translation, canvas and waiting time (8 December 2026).** New subtitle translations are asked to be short (every fact kept, about as long as the English sentence, under 100 characters; not yet run). The studio canvas draws subtitles at the video's size (`subtitlePreview`: libass sizes a font by its line height). With lip-sync on, the app says to allow about 6 minutes a clip. Consolidated report: `pilot-feedback/REPORT_VIDEO_BUILDER_2026-12-08.md`.

**First real lip-sync clip (8 December 2026, one slide, approved by the user).** Arman's voice (30.3 s, 68 words, about 135 a minute) and one `fal-ai/latentsync` clip with the close-up, mirrored "Making a point" gesture. In still frames the mouth opens and closes with the speech, and the upscaled, keyed clip has clean edges with no green fringe. Not checked by ear: whether the lips match the sounds. fal took 7 minutes for the clip; the app now waits up to 30 minutes (was 15).
