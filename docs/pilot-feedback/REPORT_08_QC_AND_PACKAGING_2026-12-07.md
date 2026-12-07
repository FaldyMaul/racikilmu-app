# Report: brief 08 (QC and packaging) and the text-model question, 2026-12-07

Nothing is committed. No paid renders, downloads or web lookups were done. Technical evidence only: none of this is an academic, PITCheck or release approval.

## 1. What was built

| Part | Files |
|---|---|
| Rules as pure functions: leftover symbols on a rendered page, invented-example words, title fit, chart sanity, picture checks, other-module mentions and shared 8-word runs, regulation names and years, statistics older than five years | `shared/qc.ts`, `shared/qc.test.ts` (12 tests) |
| New QC rows applied to a whole course: `rendered_clean`, `images_load`, `title_match`, `other_module`, `source_module`, `regulation_year`, `chart_sanity`, `no_screenshots`, `invented_label`; rows from older checks collapsed to one row per message | `server/qc_rules.ts`, `server/qc_rules.test.ts` (11) |
| `runQc(doc)`, `qcReport()` (md + json, with run time and git hash) | `server/qc.ts` |
| One Markdown renderer for the preview and the student pages | `shared/mdrender.ts`, `server/render.ts`, `server/render.test.ts` (4), `src/pages/course/common.tsx` |
| Role allowlists as code, lecturer-only headings for the leak scan (now also "Baca lagi" and "Panduan penilaian") | `server/allowlist.ts`, `server/allowlist.test.ts` (5) |
| Export: self-contained HTML page per item, `index.html` per week, `README.md` per zip, `<key>-poll-after-vote.md` and the existing quiz and marking guides for lecturers, `qc-report.*` in production, QC gate and allowlist check before any zip is written | `server/export.ts`, `server/export.test.ts` (2) |
| API and Deliver page: `GET /qc`, `POST /qc/ack` (name and time stored in `doc.qcAck`), QC table, "Prepare the packages" disabled while "Fix this" rows exist | `server/index.ts`, `src/pages/course/Qc.tsx`, `Deliver.tsx`, `shared/course.ts` |
| Prompt change: the narration prompt says never to call an example fictional, made-up or hypothetical | `shared/narration.ts` (+1 test), `docs/03_PROMPT_GUIDE_MAP.md` |

## 2. Checks run

- `npm run typecheck`: passes.
- `npm test`: 209 of 209 pass (was 174).
- Planted defects, on an in-memory copy of the generated week-1 content (`run08.mts`, nothing saved): a `$$` formula, a missing picture, a wrong title, "Modul 11", "KBLI 2015", a bar chart with a negative value, the word "fiktif". **All seven rows appeared** (`rendered_clean`, `images_load`, `title_match`, `other_module`, `regulation_year`, `chart_sanity`, `invented_label`).
- Run time: 641 ms for the clean copy (22 rows), 296 ms with the planted copy (31 rows). Brief target: under 10 s.
- Export gate: the planted copy and the real local test course are both stopped with "Stopped: N “Fix this” rows …"; no file is written (tested in `export.test.ts`).
- Package contents (synthetic one-week course in `export.test.ts`): every file in each zip passes its role's allowlist; the student pages show no Markdown or LaTeX symbols; the student zip has no answer key, poll reveal text or "✔"; the lecturer zip has `quiz-answer-key.md` and `1_2-poll-after-vote.md`; production has `qc-report.md` and `qc-report.json`.
- API against a temporary server on a spare port (stopped afterwards): `GET /qc` on the local test course returned 10 rows in 40 ms; `POST /qc/ack` refuses a "Fix this" row and refuses a tick without a name.

## 3. What the checks found on real content

- Video V1A of the local test course says "fictional" on slides 1, 4 and 5, so `invented_label` blocks it. That is older content; the storyboard prompt now forbids the word in general (it did only for part B).
- In my scratch copy the pictures `figures/…svg` do not exist in the course's figures folder, so `images_load` reported them missing. That is the scratch setup, not an app defect. It shows the check works.
- While building the export test I found `pollMarkdown` prints the text "undefined" when `afterVote` or `lecturerNotes` is missing. Real polls always have both, so I did not change it, but a poll saved without them would be caught by the `ending` check.

## 4. Decisions for you

1. **Only "Fix this" rows block the packages.** "Look at this" rows are listed with a "Looked at" tick (name and time) and appear in `qc-report.md` as "not looked at yet", but do not block. Say if you want unticked rows to block too.
2. `invented_label` is a "Fix this" as the brief says. `AGENTS.md` allows natural wording such as "fictional teaching case" depending on the run profile; the app's own style rule already says never "fiktif". I followed the brief and the app rule.
3. `no_screenshots` is a weak heuristic (a picture whose title is under 3 or 4 words). It cannot see whether an image is a screenshot.

## 5. Not verified

- The Deliver table and "Looked at" buttons were **not** clicked in a browser: the Chrome extension was not connected. Typecheck and the API calls above are the only evidence for the UI.
- `source_module` and `other_module` (shared text) were tested on synthetic data only; there is one local course.
- A full package build of a real, complete course was not run, because the local test course still has "Fix this" rows (invented_label, plus older outline checks in my scratch copy).
- `/code-review` has not been run on the whole diff.

## 6. Text model: "upgrade with similar cost"

Same week-1 content (7 calls, in memory, text only), current model against two candidates:

| Model | Result | Cost | Time | Reading words | Checks not ok |
|---|---|---|---|---|---|
| `deepseek/deepseek-v4.1-flash` (current) | ok | $0.0074 | 41 s | 955 (target 700–1000) | 3 (one is a short reading) |
| `anthropic/claude-haiku-5.5` | ok | $0.0101 | 113 s | 681, and 519 in the core | 3 (reading too short, an item too short) |
| `google/gemini-3.8-flash` | refused (422): the endpoint requires reasoning mode, which the app does not request | none | none | none | none |

Haiku costs about 36% more, is nearly three times slower and wrote shorter readings. Its text read well, but one run on one week is not enough to prefer it for Indonesian. **I kept the current model.** Nothing in the code or `.env` changed. Gemini would need reasoning support in `server/fal.ts` first. `RACIKILMU_LLM_MODEL` stays the switch if you want to try another.

## 7. Next in the queue

Merge with lane B, skills check (`11_AGENT_SKILLS.md`), brief 10 (QA test plan), a `/code-review` of the diff. Still waiting for your answers on the NGSL/NAWL download, a Whisper model, the paid lip-sync, upscale and render tests, and a 1080p recording.
