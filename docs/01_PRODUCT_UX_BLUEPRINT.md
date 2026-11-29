# RacikIlmu Studio: product and UX blueprint

Frontend prototype v0.1, 28 Nov 2026. Companion docs: [data model](02_DATA_MODEL.md),
[prompt-guide map](03_PROMPT_GUIDE_MAP.md).

## 1. What the product does

A university lecturer turns books, papers, figures and existing apps into a complete
eight-week course: outline, weekly content, micro-lecture videos, weekly quizzes and a
week-8 final assessment. Specialist AI agents do the drafting. The lecturer approves each
checkpoint, and nothing downstream reads an unapproved version.

Five principles shape every screen:

1. **Scope before speed.** Every AI request is bound to one node (a week, an item, a shot, a question). The model never sees the whole project.
2. **Proposals, not edits.** The copilot returns before/after pairs; you apply them, with undo.
3. **One week per run.** Content, quizzes and videos are generated per week or per video, matching how you avoid drift today.
4. **Approval binds to a hash.** G1 approves outline `v1.1.0 #c6b7b7f4`, not "the latest file".
5. **Files are views.** The week board, the document view and the video timeline are views of the same graph that exports to your current folder layout.

## 2. Users

| User | Job in the app | Can approve |
|---|---|---|
| Lecturer (primary) | admits sources, edits the outline, reviews drafts, decides gates | G0, G1, G2, G3 |
| Course producer | runs jobs, fixes failed checks, prepares exports | no |
| Reviewer (PITCheck) | reads the frozen candidate | separate system |

## 2b. Guided journey and plain language (v0.2)

The course is presented as **eight numbered steps in three phases**, not as features:

| Phase | Steps |
|---|---|
| Plan the course | 1 Add your references · 2 Check the course blueprint · 3 Arrange the 8 weeks · 4 Approve the outline |
| Build the materials | 5 Write the weekly materials · 6 Make the videos · 7 Build quizzes and the final assessment |
| Finish | 8 Package and deliver |

Every step page shows "Step N of 8", a status (Done / Waiting for you / In progress / Locked),
one sentence of what to do, a **How this step works** pop-up (numbered instructions, what
"finished" means, which assistant helps), and a sticky **Back / Next** bar. The left rail lists
all eight steps with a live status line. The overview offers one **Continue** button to the
next step that needs you. Definitions live in `src/store/journey.ts`.

**Plain-language rule.** Lecturers never see machine codes. `src/domain/labels.ts` turns them
into words: gate codes (G0–G5) become "Sources approved", "Outline approved"…; item keys are
hidden; competency codes show their titles; `L2 Understand` shows as "Bloom: Understand";
`SHOT_002` is "Slide 2"; `v1.1.0` is "version 1.1"; quality-check IDs show their meaning;
"wpm" is "words per minute". Codes remain available under a collapsed **Technical details**
section for course producers. The *AI instructions* page (prompt files) is marked "For course
producers".

**Everything that looks clickable does something.** Rows open a detail pop-up (sources,
issues, apps, competency parts, coverage cells, packages, video production steps) or go to the
exact place (`?item=`, `?week=`, `?tab=`, `?shot=`). A scripted click-through covers 36 of these
paths with no console errors.

## 3. Information architecture

```text
/                         Courses + "Waiting for you" decision queue
/new                      New course wizard: basics → references → production profile → review
/prompts                  Prompt library (every guide, status, inputs → outputs)
/c/:course                Course overview: pipeline, checkpoints, competency weights
  /design/sources         Feature 1 · admitted sources, gaps, apps, framework figures
  /design/blueprint       Feature 1 · competency map, outcomes & CPMK, policy decisions, guardrails
  /design/outline         Feature 1 · week board (drag & drop) + coverage matrix + item inspector
  /design/review          Feature 1 · changes, impact, 2.1 checks, G1 approval
  /content?week=N         Feature 2 · week runner, document view, 4.1 review
  /video                  Feature 3 · all videos by week, agent progress
  /video/:id?shot=        Feature 3 · scene studio (stage, timeline, shot inspector)
  /assessment             Feature 4 · weekly quizzes, week-8 final planner
  /deliver                Exports by role, readiness, G3
```

The course shell has three columns: the stage rail (left), the work area, and the copilot
dock (right, closable; it becomes an overlay below 1280 px). In-course layouts respond to the
work area's width through container queries, so opening the copilot never breaks a page.

## 4. The four features as flows

### Feature 1: course design
1. **New course**: basics, then one slot per reference role (curriculum brief, core books, key articles, interactive apps, framework images), then the production profile (videos per week, minutes, narration and subtitle languages, avatar, quiz vs final weights).
2. **Sources**: Maestro lists and hashes files under the allowed folders. Links stay metadata. Planned but unbuilt apps appear with a fallback note and a future "Build with Bengkel" action. You admit at **G0**.
3. **Blueprint**: Process 1 output: six weighted domains with sub-competencies and diagnostic triggers, CLO → CPMK, fidelity guardrails. Author-vs-standard conflicts are decision cards (radio choice, recorded).
4. **Week board**: Process 2 output as an eight-column board. Each card shows type, key, minutes, Bloom level. Drag to reorder or move between weeks (pointer or keyboard). Column headers show the workload meter against the profile budget and the focal dilemma. Click a title to open the **item inspector**: brief concept, outcomes (with automatic Bloom-verb check), competency mapping, sources and framework figures. Every field has an *Ask copilot* button scoped to that field.
5. **Review & approve**: the change list since the approved version, the downstream impact (which built content, videos or quizzes will need successors), the 2.1 checks, and a decision panel that names the exact hash. Approval plays a stamp animation and updates every stage.

### Feature 2: content builder
Week strip (W1–W8 with status). For the selected week: the item list (videos and quizzes link
to their own builders), then either a **slice preview** (what Pustaka will write, which sources
it may cite, *Generate week N*) or the **document** with per-section *Ask copilot* and
*Regenerate section* tools, a Student/Instructor preview switch, the **Review 4.1** tab with
gate results and the full report, and the sources tab. Approve or request changes per week.

### Feature 3: video creator
The catalog groups 14 videos by week with the pairing model (1, 2 or 3) and seven-segment
agent progress. The **scene studio** is the canvas:
- a 16:9 stage that plays the storyboard from stills, with safe-zone, avatar-corner and caption overlays, and the active highlight callout;
- a timeline with scene clips (proportional; the case-simulation block is a hatched band), narration, avatar and highlight tracks, and a scrubbable playhead;
- a shot inspector: teaching job, layout mode (avatar left, full slide, avatar right), narration with live wpm meter, highlight steps, checks (pace, shot window against the profile's 18–45 s, caption speed), and per-shot actions (*Fit narration*, *Regenerate slide*, *Re-voice*);
- the agent stepper above (2A case-sim storyboard → 2B motion (your check) → 1 storyboard → QA (your check) → 3 slides → 4 voice & avatar → 5 master (your check)), each step expandable to its guide, provider and outputs.

### Feature 4: assessment
Weekly quizzes: per week, the blueprint (difficulty, Bloom, correct-option spread), sub-competency
counts, and question cards with the key marked by an icon and a "Key" label, explanation on demand.
Week 8: choose branches (capstone, spoken interview, case study, enrichment) with points; a
total bar enforces the week-8 points; a coverage table flags any domain no branch assesses;
the built case study shows its rubric.

### Deliver
Readiness meters, four role-based exports (student, instructor, production, PITCheck) with what
each includes and excludes, and G3, locked until everything is approved.

## 5. Visual language

**Look: "academic atelier"**. Formal navy ink on paper-white, warm sand and coral as the
human, playful accents. It extends the course visual profile in
`projects/module-11/design_principle/` so the studio and the courses it makes feel related.

| Role | Token | Value | Use |
|---|---|---|---|
| Ink | `--c-ink` | `#122359` deep navy | headings, primary buttons |
| Primary | `--c-primary` | `#112F8D` cobalt | links, focus ring, selected states, data bars |
| Accent | `--c-accent` | `#F68D55` coral | the main call to action, highlighter, "your check" |
| Accent text | `--c-accent-text` | `#A6461A` | coral-family text (5.6:1) |
| Warm surface | `--c-surface-warm` | `#F4EFEA` sand | teaching-job notes, phase chips, empty states |
| Ice surface | `--c-surface-ice` | `#E9ECF4` | selected rows, tracks |
| Status | emerald / amber / crimson | `#1E824C`, `#B45309`, `#B91C1C` text on tints | pass / check / fail, always with an icon and a word |

Text on coral is always navy (6.5:1), never white (2.3:1). Item types have their own tinted
badges, always with an icon and a label, so colour never carries meaning alone.

**Type**: Plus Jakarta Sans (display, 700–800, tight tracking) over Inter (UI and body, 16 px
base, 14 px controls, 12 px only for uppercase labels). Tabular numerals for minutes, points,
timecodes. Both fonts are bundled locally (`@fontsource`) so the studio works offline.

**Playful, kept formal**
- a coral highlighter stroke draws under one phrase of each page title;
- generative Bauhaus-tile course covers, deterministic per course;
- the specialist agents (Maestro, Arsitek, Pustaka, Sinema, Asesor, Perakit) appear as coloured monograms, so you always see who is working;
- the G1 approval lands as a stamp;
- the dragged card tilts 2° while lifted.

Not used: gradient washes, emoji icons, left-border cards, glassmorphism, decorative stats.

## 6. Motion

Implemented with `motion` (`src/components/ui/index.tsx`), following jakubkrehel/better-motion.

| Interaction | Duration | Easing | Notes |
|---|---|---|---|
| Hover, press, row highlight | 150 ms | `cubic-bezier(0.2,0,0,1)` | press scales to 0.97 |
| Tabs ink, segmented thumb | spring 0.35 s, bounce 0 | spring | shared `layoutId` |
| Menus, popovers | 220–250 ms in, 120 ms out | ease-out | scale from 0.97 |
| Sheets, modals | 400 ms in, 150–180 ms out | ease-out | 40 px travel / scale 0.98 |
| Page enter | 300 ms | ease-out | opacity + 8 px |
| First-load lists | 60 ms stagger, 300 ms each | ease-out | opacity, 12 px, 4 px blur |
| Progress rings, meters | 600–800 ms | ease-out | only on first render |
| Approval stamp | spring 0.45 s, bounce 0.25 | spring | the one bouncy moment |

`MotionConfig reducedMotion="user"` honours the OS setting; CSS transitions collapse under
`prefers-reduced-motion`. `?static` in any URL skips entrance animations (screenshots, print).

## 7. Accessibility

- Real `<button>`, `<a>`, `<input>`/`<label>` throughout; icon-only buttons have `aria-label`.
- Visible 2 px cobalt focus ring; skip link; sheets and modals take focus, close on Escape and return focus.
- Drag and drop has a keyboard path (focus the handle, Space, arrows, Space) via dnd-kit, plus a "move up/down" alternative for outcomes.
- Text contrast ≥ 4.5:1 (tertiary text `#5A6782` is 5.4:1); status uses icon + word, not colour.
- Charts are labelled bar lists with values as text; the coverage matrix uses letters (P, S, A) as well as fills.
- Layouts reflow down to phone width; the rail becomes a horizontal strip.

Still to test with people: screen-reader pass of the board and the timeline, 200% zoom, Indonesian UI copy.

## 8. Copy rules

Plain verbs, concrete numbers, the same word for the same thing. Buttons say what happens
("Generate week 4", "Approve v1.2.0", "Apply edit"). Banned in UI copy: delve, leverage, utilize,
empower, streamline, robust, seamless, cutting-edge, elevate, supercharge, harness, "it's worth
noting", "let's dive in"; no exclamation marks, no "Oops". Errors say how to fix, next to the problem.

## 9. What is real and what is mocked

| Real (from your Module 10 run) | Mocked |
|---|---|
| outline, items, outcomes, competencies, sources, gaps, conflicts, guardrails | job execution (timed steps) |
| V1A storyboard: shots, narration, timings, highlight steps, case-sim scenes, slide renders | copilot answers (computed offline: Bloom verbs, wpm, key spread, workload) |
| W1 reading, activity and forum `_final.md`; W1 4.1 audit gates and report | content for weeks 2–7 (state only) |
| W1 quiz (10 questions), W8 case-study rubric | other 13 videos, quizzes W2–W7 |
| run profile limits (145 wpm, 18–45 s shots, 3–7 min videos) | Modules 06 and 11 (open Module 10 data) |

Edits persist in `localStorage`; *Reset demo data* is in the avatar menu.

## 10. Next steps

1. Backend skeleton (FastAPI or Node) with SQLite: runs, profiles, input records, outline versions, decisions, jobs (see data model §7).
2. Admission worker (hashing, role detection) and the G0/G1 decision endpoints.
3. One real job end to end: *Generate week N* through OpenRouter with the six-layer prompt and schema validation.
4. Replace the copilot mock with the contract in the prompt-guide map §6.
5. Video steps 3–5 against fal.ai for one shot, with cost display before running.
