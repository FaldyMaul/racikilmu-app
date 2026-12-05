# 11 Skills for the agents, and where their content goes into the app

Not a coding brief. It says which Claude Code skills the agents running briefs 01–10 should have, and which skill
content is ported into the app's own prompts and checks. Checked on 5 December 2026: stars, licence and last update
from the GitHub API. Read in full: humanizer's `SKILL.md`, naskah-id's `pola-ai.md`, tutur's `pattern-bank.md`,
stop-slop's `SKILL.md`, and every file of the four installed skills. Not read yet: `skill-creator`. Whoever installs
a skill reads all its files first.

## Two different uses

1. **Inside RacikIlmu Studio.** The app writes with DeepSeek through fal. It cannot load a Claude skill, so useful
   skill content is **ported** into `shared/style.ts` (prompt rules) and deterministic checks, with the MIT notice
   kept. This is done by brief 01 §3.5 and brief 03 §3.1.
2. **For the agents that change the app.** Skills placed in `racikilmu-app/.claude/skills/` load in every Claude
   Code session opened in the repo (the project already has `case-sim` there). They make agents check their work
   and review text the same way.

## Install (after the user's OK; Step 0 in the README)

**Done on 5 December 2026** on the `pilot-feedback` branch: `humanizer`, `verification-before-completion`,
`systematic-debugging` and `test-driven-development` are in `.claude/skills/`, copied unchanged at the pinned commits,
each with its `LICENSE` and a `SOURCE.md`; listed in `docs/THIRD_PARTY_NOTICES.md`. Every file was read before
copying (the debugging skill's `find-polluter.sh` only runs `npm test`; its `.ts` example is outside the typecheck
paths). `skill-creator` is not installed yet.

How to add another one: copy the skill folder at a pinned commit into `.claude/skills/<name>/`, read every file
first (scripts included), and add it to the notices. Do not use one-line installers or whole plugins: plugins can add
hooks and workflows the briefs did not ask for.

**How the agents apply `test-driven-development` here:** test first for deterministic code (checks, parsers, number
and subtitle rules, packaging allowlists). Prompt text and format strings cannot be unit-tested; they are verified
with the metrics tool and sample runs on the test course, as each brief's "How to verify" says. That is the
exception the skill tells agents to ask about; this note answers it in advance.

| Skill | Source (stars, licence, last update) | Pinned commit | Used by | What for |
|---|---|---|---|---|
| `humanizer` | [blader/humanizer](https://github.com/blader/humanizer) (77k, MIT, 19 Nov 2026) | `a32f24407364` | 01, 03, QA | Reference for the pattern rules in `STYLE_ID`/`STYLE_EN`; QA reviews sample paragraphs and narration with it. Built on Wikipedia's "Signs of AI writing". English-first; Indonesian forms come from the reference repos below. |
| `verification-before-completion` | [obra/superpowers](https://github.com/obra/superpowers) `skills/` (333k, MIT, 3 Nov 2026) | `22f0b463e7a5` | all | "Evidence before claims": run typecheck, tests and the metrics tool before saying a criterion is met (matches AGENTS.md: technical evidence only). |
| `systematic-debugging` | same | same | all | Find the root cause when a check, render or typecheck fails, instead of patching symptoms. |
| `test-driven-development` | same | same | 01, 02, 04, 05, 08 | Write the failing test vector first for each deterministic check (README rule 13). |
| `skill-creator` | [anthropics/skills](https://github.com/anthropics/skills) `skills/skill-creator` (204k, Apache-2.0, 4 Dec 2026) | `c82f95bc9d46` | after 01 | Optional, later: build a project skill `racikilmu-content-review` from `shared/style.ts` and the checks, so lecturers and QA agents review text with the same rules the app uses. |

Do **not** install `writing-plans`, `executing-plans` or `subagent-driven-development` from superpowers: they commit
after every task (we checked their `SKILL.md`), and the briefs say "do not commit until I say so". The launch
prompt already asks for a plan and waits for the user's OK.

Already available in this Claude Code setup, no install: `/code-review` (run it on the branch diff after each brief,
before the next one), `/simplify`, `dataviz` (brief 02 figures and `chart_sanity`), `case-sim` (brief 03 worked-case
scenes), Claude in Chrome (open exported pages at 1366 × 768 for briefs 08 and 10).

## Read and port, do not install

| Source | Stars, licence | What to take | Brief |
|---|---|---|---|
| [nothinx/naskah-id](https://github.com/nothinx/naskah-id) `references/pola-ai.md`, `kalimat-efektif.md`; `scripts/periksa.py --banding` | 143, MIT, Oct 2026 | Indonesian AI patterns and calques with their "weak alone" thresholds; the idea of a fact check between draft and rewrite (`facts_kept`). Academic-journal register: adapt examples to teaching text. | 01 |
| [RamaAditya49/tutur](https://github.com/RamaAditya49/tutur) `skills/tutur-humanizer/references/pattern-bank.md` | 21, MIT, Oct 2026 | Indonesian business-text patterns ("solusi inovatif", "ekosistem digital", "melakukan koordinasi"). Low star count: use as a word source only. | 01 |
| Netflix [Indonesian Timed Text Style Guide](https://partnerhelp.netflixstudios.com/hc/en-us/articles/216009727) and [General Requirements](https://partnerhelp.netflixstudios.com/hc/en-us/articles/215758617) | industry standard | 42 characters per line, 2 lines, 17 characters per second, ≤ 7 s per cue, line-break rules, "…" character, foreign words in italics | 03 |
| [New General Service List + New Academic Word List](https://www.newgeneralservicelist.com/) | CC BY-SA 4.0 | Common-word lists for the IELTS 6–7 vocabulary check `narration_level` (ask before downloading; keep the licence notice) | 03 |
| [m-bain/whisperX](https://github.com/m-bain/whisperX) | 26.5k, BSD-2, Nov 2026 | Word-level timestamps for subtitle timing (brief 03 §3.2 option b). A Python package that downloads a model: ask the user first. Not `stable-ts` (archived). | 03 |

## Looked at and not recommended

| Skill | Why not |
|---|---|
| [hardikpandya/stop-slop](https://github.com/hardikpandya/stop-slop) (19k, MIT) | Covers the same ground as humanizer with harsher rules ("kill all adverbs", "no passive constructions") that do not suit teaching text. Its 5-question score (directness, rhythm, trust, authenticity, density) could be added to the week review later. |
| `writing-clearly-and-concisely` in [davila7/claude-code-templates](https://github.com/davila7/claude-code-templates) (35k for the whole repo) | Strunk's 1918 *Elements of Style*, English only; humanizer plus the plain-language rules in brief 01 cover it. |
| Course and quiz skills: [lesson-assessment-designer-skill](https://github.com/chuonglife/lesson-assessment-designer-skill) (1 star), [agentic-course-creation](https://github.com/steffen74/agentic-course-creation) (0), [vishalsachdev/claude-skills](https://github.com/vishalsachdev/claude-skills) (2) | Weeks old, no track record; the app's quiz rules (brief 04) are already stricter. |
| [remotion-dev/skills](https://github.com/remotion-dev/skills) (8.8k) | For Remotion projects; the app renders with its own headless Chrome and ffmpeg. |
| [kajisho5/ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill) (14k, MIT, created Sep 2026) | Capable and local-only, but it needs a system ffmpeg 6.1+ and Python on PATH; the app already bundles `ffmpeg-static`, which can measure loudness (`ebur128`) and silences (`silencedetect`) for brief 03's `audio_clean`. Optional if the brief 03 agent wants its contact sheets; read its scripts first. |
| [webapp-testing](https://github.com/anthropics/skills/tree/main/skills/webapp-testing) (Anthropic, Apache-2.0) | Good, but needs Python Playwright and a browser download that are not installed; Claude in Chrome or the app's own headless Chrome do the same screenshots. Install only if the QA agent needs scripted clicks. |
| Awesome lists ([ComposioHQ](https://github.com/ComposioHQ/awesome-claude-skills) 81k, [travisvn](https://github.com/travisvn/awesome-claude-skills) 16k) | Indexes, not skills. Used to find the candidates above. |

## Unit tests for the checks (README rule 13)

The repo has no test runner (only `npm run typecheck`). Node 25 is installed and runs TypeScript directly, so add
`"test": "node --test"` with test files next to the code (`shared/style.test.ts`, `shared/quiz.test.ts`,
`server/qc.test.ts`). Every new deterministic check gets at least one text that passes and one that fails (the planted
defects in `10_QA_TEST_PLAN.md` are good test vectors). AGENTS.md asks for "deterministic registries and test vectors".
No new dependency is needed.
