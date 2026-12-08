# RacikIlmu Studio: prompt-guide map

This page maps every button in the app to the prompt guide it will run, what the AI is asked,
what goes in, what comes out, and which provider does the work. The machine-readable twin is
[`src/domain/prompts.ts`](../src/domain/prompts.ts) (shown in the app under **Prompt library**).

## 1. How one AI call is assembled

The app never pastes a folder into a chat. Each job sends six layers, in this order:

| Layer | Content | Source |
|---|---|---|
| 1. Preamble | Orientation and non-negotiables (reading order, no inferred approval, no fabricated citations) | `guide/prompts/00_NEW_CHAT_ORIENTATION.md`, `agents/_shared/BASE_PROMPT.md` |
| 2. Governing guide | The process prompt for this step | table below |
| 3. Run profile | Language, media, assessment and gate policy | `CourseRunProfile` (`course_run_profile.yaml`) |
| 4. Typed slice | Only the nodes in scope, their edges and the admitted sources they cite | resolved from the scope path |
| 5. Work order | The exact unit: "week 3 only, items 3.1, 3.1b, 3.4–3.6" | job parameters |
| 6. Output schema | JSON the backend validates before anything is saved | `types.ts` |

The response is validated, stored as a **candidate** with its prompt version and input hashes,
and shown for review. It becomes approved only through a recorded decision.

## 2. Feature 1: course design

| UI action | Job | Guide(s) | Unit | AI is asked to | Output | Provider | Gate after |
|---|---|---|---|---|---|---|---|
| New course → *Create run and list sources* | admission | `00_PREPIPELINE_ADMISSION_AND_CONTROL.md` | course | list, classify and hash files under the declared roots; report gaps and policy conflicts | intake manifests, `input_snapshot.json` | local compiler + LLM for classification | **G0** |
| Blueprint → *Draft course design* | `PROPOSE_DESIGN` | `01_COURSE_DESIGN_COMPETENCY_MAPPING.md` | course | write CLOs, CPMKs, 4–6 weighted domains with sub-competencies, workload, assessment and media architecture, from admitted sources only | `course_design_parameters.json`, `competency_mapping_parameters.json`, two spec `.md` files | OpenRouter | review 1.1 |
| Blueprint → *Run ground check* | `GROUND_CHECK` | `01_1_REVIEWER_REFERENCE_GROUND_CHECK.md` | course | check each claim, locator and weight against the bytes; list findings, do not fix | 1.1 report + audit JSON | OpenRouter + local checks | lecturer resolves conflicts |
| Week board → *Propose outline* | `PROPOSE_OUTLINE` | `02_COURSE_STRUCTURE_8_WEEK_DESIGN.md` | course | turn the design into weeks and items; per week: 2–3 core concepts (with the English term the video says) and what to know first; per item: its job in the week, the concepts it serves, outcomes, competency mapping, Bloom level, brief concept (brief 07, §3.2) | week manifests + item `.md/.json` scaffolds | OpenRouter | review 2.1 |
| Review → *Run checks* | `GROUND_CHECK` | `02_1_REVIEWER_REFERENCE_GROUND_CHECK.md` | course | resolve citations; run structure checks (outcomes present, citation present, Bloom fit, workload, coverage, week 8 has no new learning) | 2.1 report + audit JSON | local checks + OpenRouter | **G1** |
| Edit after approval | `CHANGE_IMPACT` | `07_REVIEW_UPDATE_COURSE_DESIGN.md` | scope | list every built artifact the edit invalidates and draft successor work orders | invalidation list | local + OpenRouter | G1 again |

The six structure checks on the Review page are already deterministic in the prototype
(`runChecks()` in `src/pages/course/design/Review.tsx`).

## 3. Feature 2: content builder (one week per run)

| UI action | Guide(s) | Unit | AI is asked to | Output |
|---|---|---|---|---|
| *Generate week N* | `04_CONTENT_GENERATION_LEARNING_ITEMS.md` | week | build the week overview from the outline (no AI); write the reading first, then the glossary from the reading, then the guided activity, poll and forum, each told its job and its core concepts (§3.2); cite admitted sources with locators; then polish the wording of each item (§3.1); readings get one more JSON call that designs their pictures, drawn by the server as SVG (§3.3); polls are JSON rendered to Markdown (§3.4) | `items/*_final.md`, `html/*_final.html`, `content/figures/*.svg` |
| Materials → *Course start page* | `04_CONTENT_GENERATION_LEARNING_ITEMS.md` | course | write 2–4 sentences on what the module is for (1 call); the week map, how each kind of item works, the video language, the final assessment and the study time are built from the approved outline (§3.2) | `00-mulai-di-sini.md` in the student and lecturer exports |
| automatic, then *Approve week N* | `04_1_CONTENT_REVIEW_REFINEMENT.md` | week | run the 4.1 gates (internal codes, currency notation, KaTeX, Mermaid, framework fidelity, links, glossary) and return findings plus a refined successor | 4.1 report + `process_4_1_week_NN_audit_evidence.json` |
| Section ✦ *Ask copilot* / ↻ *Regenerate section* | copilot contract (§6) with P4 as governing guide | section | improve or check one section only | `CopilotSuggestion` |

The first approved week is the **G2 sample**: it fixes tone, depth and format before weeks 2–7 run.

### 3.1 Language and style for student text (pilot-feedback brief 01)

Every writer of student text gets the rules for the language **it writes**, not the course language
(`system(doc, role, 'id' | 'en')` in `server/pipeline.ts`; the rules are in `shared/style.ts`):

| Writer | Rules | Term list |
|---|---|---|
| Materials writer (Pustaka), reviewer, language editor | `STYLE_ID` (Indonesian course) or `STYLE_EN` | terms up to this week, plus this week's glossary |
| Quiz writer (`server/quiz.ts`) and final assessment writer (`server/final.ts`) | same, except a question never defines a term or adds a hint | the week's terms (final: all) |
| Video producer, worked-example director (narration) | `STYLE_EN` + `SPEECH_EN` (easy English, IELTS 6–7) | English term of each listed concept |
| Slide designer | `STYLE_EN` | none |
| Subtitle translator (`translateSubtitles`) | short line: "Anda", short sentences, no dashes | only the listed terms the narrations say (a long list was skipped in run C) |
| Outline, blueprint, video planner, assistant | short language line only | none |

Order of a week: glossary first (its terms are read out and passed on), then the other items three at a time.
Each item is written, then **polished** (`polishItem`: the humanizer's four editing steps, wording only, the
reference list and the lecturer's notes are not sent). The polished text is kept only when `acceptPolish` finds
every number, citation, name, quote, picture and heading of the draft unchanged; otherwise the draft stays and the
check *Polish kept every fact* says why. Calls per week: 2 × items + 1 review.

The second review adds a plain-language rubric: up to 5 sentences a first-year student from any major would read
twice (each must be quoted exactly from the item, or it is dropped), with a simpler version, and terms used before
they are explained. *Make the language simpler* runs the polish again with those sentences
(`POST /content/:week/item/:key/simplify`). *Fix long dashes* is deterministic (`POST /content/:week/fix-dashes`).

The checks (`languageChecks`), all *check* (yellow) except the two that block approval:

| id | Name | Level |
|---|---|---|
| `sentences` | Sentences are short (average ≤ 18 words, ≤ 5% over 30) | check |
| `ai_phrases` | No stock AI phrases | check |
| `english_terms` | English terms kept in check (≤ 1 italic term per 40 words outside the term list; Indonesian text only) | check |
| `terms_consistent` | One term per concept (English word in running text where the list has an Indonesian one, or the reverse) | check |
| `emphasis` | Calm emphasis (no "!", no ordinary words in capitals; acronyms are fine) | check |
| `address_form` | Students are called "Anda" (quotes excluded; ilmu, bertemu, semu … are not "-mu") | **fix** |
| `contrast_pattern` | Few "not X but Y" sentences (≤ 1 per 600 words) | check |
| `dashes` | No long dashes (number ranges are fine) | check |
| `calques` | Plain Indonesian verbs (calques always; "hal ini", "selain itu" … only when repeated; "di mana" as a question is fine) | check |
| `bold_labels` | No bold labels on list items | check |
| `chat_residue` | No chat leftovers ("Berikut adalah …" only as a first or last line) | **fix** |
| `facts_kept` | Polish kept every fact (the draft is used when it did not) | check |

The same checks run, with the same levels, on:

- **quiz questions** (stem, options, option feedback and explanation of each question; `quizChecks(qs, settings, textStyle(doc))`): a *fix* blocks quiz approval, and *Improve the flagged questions* sends the check names to the rewriter;
- **the final assessment student brief** (`finalChecks(b, textStyle(doc))`);
- **the video plan**, folded into two rows (`styleSummary`): *Narration is plain English* (narration against `STYLE_EN`; here the English term is the right one and the Indonesian word is the variant) and *Subtitles follow the course style* (Indonesian subtitles, once they exist).

For these short texts *chat_residue* looks only for chat phrases anywhere in the text, not at a first line such as "Berikut data kas …", which is a normal question opener. The subtitle translator's wording rules are `SUBTITLES_ID` and `SUBTITLE_TERMS_RULE`, the polish steps are `POLISH_STEPS`, and the short language line for planners is `LANG_LINE`, all in `shared/style.ts` (README rule 7: student-text rules live in one place).

The course term list (`CourseDoc.terms`) fills from each glossary when its week is approved; the lecturer edits it
in *Course terms* under the week (`PUT /terms`).

### 3.2 One job per item, in a fixed order (pilot-feedback brief 07)

The pilot showed items repeating each other (a guided activity that redid the app, a poll and a forum on the same
question) and weeks of 3,100–3,700 student words. The outline planner now gives each teaching week:

- **2–3 core concepts** (`Week.coreConcepts`, ids K1–K3, with the English term the video says) and **what to know first** (`Week.prerequisites`);
- per item, **one job** from a fixed list for its kind (`Item.job`; `JOBS` and `JOB_LABEL` in `shared/outline.ts`) and **the concepts it serves** (`Item.concepts`); a poll is a warm-up before the reading or comes after the videos (`Item.position`); a forum may build on the poll (`Item.followsPoll`);
- a **week overview** item (`week_overview`, key `N.0`, 5 minutes), built from the outline without AI;
- the **fixed order**: overview, warm-up poll, reading, glossary, videos, app, guided activity, forum, poll after, quiz. The planner sorts items into it; a new item goes to its place; the lecturer can still drag.

Pre-publish checks (brief 08, `server/qc.ts` `runQc`): every check above plus `rendered_clean`, `images_load`, `title_match`, `other_module`, `source_module`, `regulation_year`, `chart_sanity`, `no_screenshots` and `invented_label`, on every page students read: items, the course start page, the weekly quizzes (stem, options, feedback, explanation) and the final briefs. Each row says where it is fixed. Where examples come from is stored on each item as machine metadata (`ContentItem.examples`: openings of imagined situations, number of cited sources), never as a "fiktif" label. Admission flags files with the same bytes, and says plainly when an answer key equals its practice file.

Outline checks: `roles` (*fix*: two items do the same job for one concept, a concept has no reading or no practice item, a guided activity repeats the app, a poll and a forum work on one concept without the forum building on the poll), `forum_weeks` (*check*: forums in 2–3 of 7 teaching weeks), `order` (*check*: an item comes earlier than the fixed order). For an outline planned before core concepts existed, `roles` is a *check* and items show the usual job of their kind (`jobOf`); nothing stored or approved changes.

The planner resolves the app the course plan names to its admitted source id (an app named by title is no longer lost), keeps the forums (2–3 weeks) and the number of videos the course plan chose while a week may add a poll or a guided activity so that every core concept has a practice item, and lets a guided activity keep only the concepts the week's app does not practise. A week whose roles still fail is planned once more with its practice items listed; the version with fewer problems is kept. A core concept that is still without a practice item after that is no longer core (`demoteUnpractised`, no AI): it leaves the week's core concepts, the reading is asked to cover it in "Pendalaman", and the week note says why. A week keeps at least 2 core concepts; a concept that still has no practice item then gets the default practice item, a poll (D8; `practiseEveryConcept`, no AI): the week's poll takes the concept on, or one 15-minute poll is added, and the week note says so. Competency part ids in the AI answer are read tolerantly (`partIdOf`: "C2.2 Burn & Runway", "c2.2:" or the part's name); before 7 December 2026 anything but the exact id fell back to the week's first part, so whole weeks were tagged with one part and `coverage` blocked the outline. A part of the week that no item names still goes to the item whose title and description share most words with it, else to the reading (`backfillParts`).

The week writer writes the reading first (each core concept in bold at first use, with the English term), then the glossary **from the reading** (6–10 terms, at most 300 words; the writer gets the reading's bold terms as a list; each meaning is the reading's, said in new, shorter words with a new example: never 8 words in a row from the reading), then the other items. Since 8 December 2026 the writers and the editor of the week's pages get the course terms without their stored meanings (`termsPrompt(…, { definitions: false })`): given the meaning sentence, the reading, glossary and app guide of a later week each copied it word for word. Quizzes, the final assessment and marking keep the meanings. A glossary whose meaning still copies the reading is written once more, naming the entries (`writeGlossary`, also on Rewrite); an activity, poll, forum or app guide that copies 8 or more words of the reading is too (`activityFit`). The `repeated_text` check (yellow) lists any 8-word run two pages of a week share, leaving out headings, reference lists, the lecturer's notes, glossary term names and the week overview (`shared/repeats.ts`). Two formatting steps follow without AI (`fitToReading`): the reading keeps bold on at most 10 terms, core concepts first (only the asterisks go), and the glossary leaves out an entry whose term the reading never uses, and above 10 entries the last ones the reading does not write in bold, as long as 6 entries stay. The week overview stays at most 200 words: it drops the concepts' one-line meanings, then points of "what to know first", then the job sentence of each activity. A glossary that misses a bold term of the reading is written once more with the missing terms named (2 more text calls, only when needed); the version that misses fewer terms is kept. Content checks: `glossary_sync` (*fix* for weeks with core concepts: every glossary term is in the reading, and every bold term of the reading is in this or an earlier glossary), `glossary_short` (*check*), `week_words` (*check*: student words of the week, without "Pendalaman", against `CourseProfile.maxWeekWords`, default 2,800).

### Reading shape, pictures and activity formats (pilot-feedback briefs 02 and 06)

- **Reading** (`shared/reading.ts`): the writer format is `readingFormat(lang, {videos, concepts})`; the checks `shape` (*fix* when the outline planned core concepts), `bridge`, `visuals`, `visual_numbers`, `core_length` (700–1000 words before "Pendalaman"), `formula_explained`, `formula_math` (*fix*, the worked result recomputed, 0.5 % tolerance), `formatting` (*fix*: no backticks, LaTeX, emoji, HTML, shouting capitals; app guides and activities may show file names, cells and formulas in code font, but never a number) and `bold_density`. Since 8 December 2026 `uncodeNumbers` runs after every written item (`writeAndPolish`): a number or amount in code font (`` `Rp120,000,000` ``, `` `35%` ``) becomes plain text with Indonesian separators; formulas (`=SUM(...)`), cells, names and fenced code stay. It was the last number in code font in the test course (0.1 per 1,000 words, in a week 2 app guide). The bridge asks for the English term only when the outline's English label is one or two words.
- **Pictures** (`shared/figures.ts`, `server/reading_visuals.ts`): one JSON call (`designReading`, one retry) chooses at least one picture per concept; a picture whose numbers are not in the reading, sources or facts is dropped, and so is a bar chart whose bars differ more than 30 times. The server draws diagram, steps, bars and line as 720 px SVG (one hue, text in ink colours, title and description for screen readers); tables stay Markdown. Files go to `content/figures/` and into `week-XX/figures/` of the student and lecturer packages. The lecturer can remove one picture or draw them again (`Pictures` on the Materials step).
- **Guided activity / forum / app guide** (`shared/activities.ts`): fixed parts, checks `ga_parts`, `ga_length` (450 words, 7 steps), `forum_parts`, `forum_reply`, `forum_short` (case 120 words), `forum_varied`, `app_parts`, `app_grounded` (quoted names must be in the app's own files; placeholders are counted). The writer sees the week's reading and poll so that it tells another case. The forum's reply instruction is also stored as `replyPrompt` for the reply box.
- **Poll** (`PollDoc`): JSON in, Markdown out. The student part has the scenario, question, options and reason prompt; the texts shown after voting sit in the lecturer's part under "Tampilkan setelah peserta memilih". Checks `poll_parts`, `poll_reveal` (*fix*), `poll_short`, `poll_options`, `poll_overlap`. The poll is not polished (its wording is checked, not rewritten). An edit of the Markdown updates the stored poll data.

The **course start page** (`CourseDoc.courseOverview`, "Mulai di sini") is written after the outline is approved: one call for the purpose, the rest compiled by `courseOverviewMarkdown`. The lecturer reads, edits and approves it on the Materials step.

## 4. Feature 3: video creator

Today you run these one conversation at a time. The app runs them as steps of one video.

| Step | UI | Guide(s) | AI is asked to | Output | Provider | You check |
|---|---|---|---|---|---|---|
| 0 | *Plan video concepts* | `03_CONTENT_GENERATION_VIDEO.md` (lines 1–84), `03_CONTENT_GENERATION_VIDEO_V2_CASE_STUDY_AND_SIMULATION.md` (principles), `03_1_V3_STORYBOARD_HTML_AND_MOTION_EXPLAINER_ARCHITECT.md`, `03_1_STORYBOARD_CASE_STUDY_AND_SIMULATION_ARCHITECT.md` (pacing rules) | plan all videos: pairing model, duration, case-sim share, framework assets; write per-video work orders | `storyboard_guides/INDEX_STORYBOARD_GUIDES.md`, `WXX_VYY/*.md` | OpenRouter | concept QA |
| 0.5 | *Concept QA* | `00_GENERAL_STORYBOARD_AND_NARRATION_REVIEWER_QA_GUIDE.md` + your weekly QA prompt | check similarity, alignment, asset use, model type 1/2/3 and case relevance | QA findings per week | OpenRouter (+ web research only if authorised for this job) | yes |
| 1 | Case-sim storyboard | `WXX_VYY/02A_AGENT_CASE_SIM_STORYBOARD.md`, `00_MASTER_CASE_SIM_VIDEO_SETUP_AND_PROMPT_REFINEMENT_GUIDE.md` (G1–G12) | write scenes, beats, narration and number registry anchored in admitted evidence | `case_sim_storyboard.json`, `number_registry.json` | OpenRouter | — |
| 2 | Case-sim motion | `WXX_VYY/02_AGENT_CASE_STUDY_AND_SIMULATION_MOTION.md`, `00_HYPERFRAMES_HITL_AND_POST_RENDER_QA_REFINEMENT_GUIDE.md`, `00_SEPARATE_AGENT_MOTION_AND_SIMULATION_PLAYBOOK.md` | build Hyperframes/Three.js/Remotion HTML; render MP4 after your browser check | `case_sim/index.html`, `case_sim/out/*.mp4` | OpenRouter + local render | **yes (HITL)** |
| 3 | Lecture storyboard | `WXX_VYY/01_AGENT_STORYBOARD_AND_TIMELINE_SPLITTER.md` | write shots around the case-sim block: teaching job, layout mode, narration, highlight steps, timing | `video_wNN_vX_storyboard.json/.md` | OpenRouter | — |
| 3.5 | Storyboard QA | `00_GENERAL_STORYBOARD_AND_NARRATION_REVIEWER_QA_GUIDE.md` (13 gates) | check narration, evidence and asset rules before media money is spent | QA certification | OpenRouter | **yes** |
| 4 | Slides & highlights | `WXX_VYY/03_AGENT_FAL_IMAGE_AND_SLIDE_HIGHLIGHTS.md` | generate each slide image; calibrate highlight rings to spoken clauses | `images/shot_NNN.png`, `card_calibration.json` | fal.ai image (`openai/gpt-image-2.5/flare` in the current guides) | — |
| 5 | Voice & avatar | `WXX_VYY/04_AGENT_SPEECH_TTS_AND_PINGPONG_AVATAR.md` | synthesise narration per shot, measure timing, lip-sync the presenter loop | `speech/*`, `avatar/batch_*.mp4`, `speech_calibration.json` | fal.ai speech (`fal-ai/minimax/speech-2.8-turbo`) + fal.ai lip-sync (LatentSync) + local upscale | — |
| 6 | Master render | `WXX_VYY/05_AGENT_MASTER_SEQUENCE_COMBINER.md`, `00_MASTER_VIDEO_SETUP_QA_REPORT_AND_REFINEMENT_GUIDE.md` | combine, burn subtitles, run post-render QA | `output_final/*_master.mp4`, `.vtt`, `.srt` | local render (ffmpeg) | **yes** |

**Obsolete or partial** (from the obsolescence audit in `projects/module-11/storyboard_guides/INDEX_STORYBOARD_GUIDES.md`):
`03_CONTENT_GENERATION_VIDEO.md` lines 86–226 (Module 06 tooling) are obsolete;
`03_1_STORYBOARD_CONCEPTOR.md` is largely obsolete; the diffusion-video tooling in
`03_CONTENT_GENERATION_VIDEO_V2_…` and `03_1_STORYBOARD_CASE_STUDY_…` is superseded by code-first motion.
The app never sends an obsolete section; the registry marks them `PARTIAL` or `OBSOLETE`.

Per-shot copilot actions in the Scene Studio (*Fit narration*, *Regenerate slide*, *Re-voice*)
run steps 3–5 for **one shot** and create successor assets for that shot only.

## 5. Feature 4: assessment

| UI action | Guide(s) | Unit | AI is asked to | Output |
|---|---|---|---|---|
| *Generate week N quiz* | `05_WEEKLY_QUIZ_GENERATION.md` | week | write auto-gradable questions (fixed difficulty mix, no short answer), balance keys, write option-agnostic explanations, map each question to a sub-competency | `NN_item_X.3_interactive_quiz.json/.md`, QTI XML |
| automatic, then *Approve quiz* | `05_1_QUIZ_REVIEW_ANSWER_REFINEMENT.md` | week | check keys, distractors, key distribution and coverage | 5.1 report |
| Week 8 → *Choose branches* | `06_FINAL_ASSESSMENT_CONCEPTOR.md` | course | decide selected branches with purpose, weight, coverage and work orders; never generate unselected branches | branch matrix + work orders |
| *Generate N branches* | `06_1_ENRICHMENT_…`, `06_2_SPOKEN_INTERVIEW_…`, `06_3_CASE_STUDY_…`, `06_4_CAPSTONE_PROJECT_…` | branch | build the selected instrument and its rubric, split student and instructor files | `weeks/week_08/items/*` |

The app blocks *Generate* until the selected weights equal the profile's week-8 points
and every competency domain is covered (see the coverage table on the page).

## 6. Copilot contract (to author as a guide)

The copilot is a scoped assistant. It proposes; the lecturer applies.

**Request**

```json
{
  "scope": "design/weeks/1/items/ITEM-1.2A/learningGoals/2",
  "instruction": "Check Bloom alignment",
  "governingGuide": "P2",
  "outlineHash": "c6b7b7f4",
  "profile": { "learnerLanguage": "id-ID", "termStyle": "RETAIN_ENGLISH_ITALIC", "fictionalCaseLabel": "kasus pembelajaran fiktif" },
  "slice": {
    "item": { "key": "ITEM-1.2A", "type": "video_lecture", "bloom": "L2 Understand", "learningGoals": ["…"], "overview": "…" },
    "week": { "week": 1, "focalDilemma": "…", "subCompetencies": ["COMP-SSM-01", "COMP-SSM-02", "COMP-SSM-03"] },
    "sources": [{ "id": "REF-FREI-2008", "citation": "Frei (2008) HBR 86(4)", "locators": ["PDF p. 1-14"] }]
  }
}
```

**Response** (validated; anything else is rejected)

```json
{
  "reply": "2 of 3 outcomes sit above this item's level…",
  "steps": ["Classified 3 outcome verbs", "Compared with L2 Understand"],
  "suggestions": [{
    "field": "learningGoals[2]",
    "before": "Menolak desain layanan serba unggul …",
    "after": "Menjelaskan alasan menolak desain layanan serba unggul …",
    "rationale": "Keeps the outcome at L2 so the item, quiz tier and competency map agree.",
    "citations": [{ "sourceId": "REF-FREI-2008", "locator": "PDF p. 2" }]
  }],
  "refusal": null
}
```

`refusal.code` is one of `OUT_OF_SCOPE`, `SOURCE_NEEDED`, `POLICY_LOCKED`, `APPROVAL_REQUESTED`.

**System prompt draft**

```text
You are the RacikIlmu copilot for one course run. You work only on the node named by `scope`
and the slice provided. You never see or change anything else.

Rules
1. Propose, never apply. Return suggestions as before/after pairs for named fields.
2. Cite only sourceIds present in slice.sources, with a locator. If a claim needs a source
   that is not in the slice, return refusal SOURCE_NEEDED instead of guessing.
3. Follow the profile: learner language, term style, fictional-case wording. Never put
   machine labels (GENERATED_EXAMPLE, ITEM-, CPMK codes) into learner-facing text.
4. Do not approve, waive, or describe anything as approved. If asked, return APPROVAL_REQUESTED.
5. Keep content keys, edges, weights and policy values unchanged unless the scope is that value
   and the instruction asks for it. Policy-locked fields return POLICY_LOCKED.
6. Write plainly: lead with the finding, give numbers, no filler.
7. Follow the governing guide for format and depth: {{governingGuide.text}}
```

In the prototype, `src/mock/copilot.ts` answers offline with computed checks
(Bloom verb level, words per minute, key distribution, workload) using the same reply shape.

## 7. Providers

| Need | Provider | Where it is called | Notes |
|---|---|---|---|
| Text generation and review | OpenRouter (chat completions API) | backend job worker | Model per job type is a workspace setting. Use a stronger model (for example Claude Opus 5.5) for Process 1, 2 and all reviewers, and a faster one (for example Claude Sonnet 5.5) for weekly bulk runs. |
| Slide images | fal.ai | video step 4 | model id as in the module guides; text stays deterministic HTML overlay |
| Speech | fal.ai | video step 5 | voice id and `0% atempo` from the profile |
| Lip-sync | fal.ai (LatentSync) | video step 5 | batched; long calls need timeouts and resume |
| Motion explainers | local (Hyperframes, Three.js, Remotion) | video step 2 | human browser check before render |
| Master render, subtitles | local (ffmpeg) | video step 6 | watch disk space before bulk renders |

All provider calls are **off by default** (`networkPolicy: LOCAL_ONLY`) and need an explicit,
logged authorisation per run, matching AGENTS.md. Web research for case benchmarks is a
separate per-job switch; what it finds stays `METADATA_ONLY` until the bytes are admitted.

## Weekly quiz rules (brief 04)

`server/quiz.ts` writes the questions (`QUALITY_RULES`, rules 1 to 12) and `shared/quiz.ts` checks them. What changed after the November pilot:

| What | Where | Rule |
|---|---|---|
| Correct-answer positions | `keySequence`, `balanceKeys` | a seeded balanced sequence (course id, week, version): each letter floor or ceil of n/4 times, no letter three times in a row, never the same first six letters as another quiz of the course. A lecturer-edited question stays where it is. "Shuffle the answer positions" on the quiz page makes a new one. |
| Feedback for the student | `QuizOption.feedback` | one or two sentences per option ("Tepat. …" or "Kurang tepat. …"), separate from `why` (the note for the lecturer) |
| Read again | `Question.materialRef`, `materialWeek` | the exact `##` heading of the reading (or the glossary term) where the idea is explained; the writer picks from the list it is given (`refsPrompt`), the server snaps it to a real heading (`matchRef`) or drops it |
| Stand-alone stems | rule 10, check `refs` (fix) | no "berdasarkan video", "menurut bacaan", "seperti di aplikasi", author names, "dkk." or item titles |
| Short stems, plain options | rules 11 and 12, checks `stem_length`, `longest`, `nuance` | 45 words (easy) or 90 (scenario); the right answer is the longest option in at most 40% of one-answer questions; a careful-sounding option is not the right answer alone in more than 30% |
| Length hint | `lengthHint`, `autoRefine` | a question flagged by `longest` or `length` goes to the automatic rewrite pass with its real option lengths and a band to write in (the longest at most 1.4 times the shortest), and, when the right option is the longest, the ask to make one wrong option as long (QA 2026-12-07: with the general rule only, 5 of 6 right answers stayed the longest) |
| Reviewer | `reviewQuestions` | also answers "could a student pick the right answer from the wording alone?"; a "yes" becomes a note on the question |
| Export | `quizKeyMd` | the lecturer's `quiz-answer-key.md` lists per question the key, the explanation, each option's feedback and "Baca lagi: <heading>", ready to paste into an LMS; the student copy has no answers |

Re-writing one question, adding one or improving the flagged ones keeps the correct answer of the other questions where it was.

## Final assessment rules (brief 05)

`server/final.ts` writes the student brief (`SHAPE`), `server/marking.ts` writes and tests the marking, `shared/marking.ts` holds the pure parts and checks. What changed after the November pilot:

| What | Where | Rule |
|---|---|---|
| One main part | `FINAL_DEFAULTS`, course creation, `finalSetChecks` (`final_points`, `final_count`) | a new course has no final part selected; the outline cannot be planned until one is picked; one selected part carries all `finalPct` points; two at most is normal; `STANDARD_PLAN` says so |
| Answer fields | `SHAPE`, `parseFields`, check `answer_fields` | every sub-question ends with its own labelled field ("**Jawaban 1a** (10 poin · ≈ 80–120 kata): …"); the marking has one part per field |
| One place, one file | check `one_place`, `FinalBranch.fileHandIn` | answers are written on the web; Word, PDF and "unggah" are flagged unless the lecturer chose a file hand-in, and then one file per milestone |
| Light case study | check `case_size` | case of at most 250 words with one small table, 2–3 questions, at most 2 sub-questions each, open book; `timeAllowed` and check `time_fits` (sub-question minutes add up to the time allowed) |
| Stand-alone | check `refs` | no question points back at a video, reading or app |
| Marking is data | `GradingPart` (`writeGrading`, `cleanGrading`, `partProblems`, check `grading_spec`) | per field: 2+ ideas each with 4+ accepted wordings, number forms (3+, with a tolerance, each reading as the same value: `numberProblems`), part credit, what earns nothing, full / partial / weak sample answers, a feedback sentence per idea |
| Guides come from the data | `renderGuide`, `renderMarkingGuide`, export `<part>-marking-guide.md` | the lecturer guide and the marking guide are rendered from the spec, so they cannot disagree; the guide for any AI grader says "mark by meaning, not words, accept equivalent number forms"; the export leak scan stops accepted wordings, sample answers and the marking guide from reaching the student package |
| Test the marking | `testMarking`, `bandOk`, check `marking_test` (fix) | six test answers per field (paraphrase, synonyms and another number format, another order, partly correct, key-word list, off-topic) written and then marked blind with the spec only (temperature 0); correct variants must reach 80%, the key-word list at most 30%, off-topic 0, partly correct in between; a spec edited after its test must be tested again (`specHash`) |

Technical evidence only (TECHNICALLY_TESTED / HUMAN_REVIEW_PENDING): the test shows the spec scores by meaning for these test answers; a lecturer still reads the marking and approves the part.

## Video narration, subtitles and loudness (brief 03)

**Bold terms and charts in the reading (QA 2026-12-07).** After the glossary is written, the reading keeps bold only on terms this glossary or an earlier week explains (`boldOnlyGlossary` in `shared/outline.ts`; only asterisks go), so `glossary_sync` holds. A bar chart with a value below zero cannot be drawn from zero, so `cleanVisual` turns it into a table with the same labels and values, and the picture prompt asks for money going out as a positive "Cash out" bar.

**The writing language and the course plan (QA 2026-12-07).** Every AI role now gets the language line, also the writers that get the full style rules: "Write every text students see in English (…), even when the SOURCES are in Indonesian" (or the same for Bahasa Indonesia). The course plan is never offered as a reference: `writeItem` lists only the other files as titles a reference list may hold, and `planRefsOut` (`shared/reading.ts`) takes any citation of the plan out of the student part. A reference list left empty shows the lecturer's chosen books and articles as "Bacaan lanjutan pilihan dosen" (titles only, because they were not read), or "Tidak ada rujukan khusus untuk bacaan ini."

The storyboard prompt (`makeStoryboard` in `server/video.ts`) carries `NARRATION_EN` from `shared/narration.ts`: easy English for IELTS 6–7 listeners (everyday words, no idioms, 8 to 18 words a sentence, numbers as digits, course terms kept and explained, examples introduced as a real case with its source or, when the sources have none, told as a short everyday story without "Imagine …", never called fictional). It also gets the job of the video, the purpose sentence of the first slide, and the reading it must bridge from, with the distinctive numbers of the reading's own examples (`caseNumbers`) and the rule that the video's example is a different one, with other people and other numbers (QA 2026-12-07: a video retold the reading's opening case in other words, which the five-word overlap check could not see). The prompt also lists the names of the reading's example (places and businesses written with a capital, `caseNames`) and asks for another kind of business in another place. The storyboard check `same_case` flags a video that uses two of the reading's distinctive numbers, or one of its numbers with one of its names (`sameCase`; QA 2026-12-07: a second run told the reading's "online shop in Bandung, Rp80 juta" again with only one shared number). The storyboard NUMBERS rule now separates facts from imagined situations: statistics and facts come only from the SOURCES, while a practice situation (an everyday story; until 2026-12-07 it opened with "Imagine…") may use simple round numbers of its own. Before, "use only numbers that appear in the SOURCES" left the writer no numbers but the reading's. The `numbers` check still lists such numbers for the lecturer and says when they belong to the imagined situation. The model returns narration as `{en, id}` sentence pairs, so each Indonesian subtitle line belongs to one English sentence. The translator also writes one to ten as words and larger numbers, money and percentages as digits (`SUBTITLES_ID`; Netflix Indonesian style). Deterministic code, not the model, then times the cues from the real audio with reading time added (word times from whisper.cpp on this computer, else the pauses; `shared/subtitles.ts`, details in `VIDEO_STUDIO.md` §14), applies the Indonesian number forms, breaks lines (2 × 50 characters, at most 17 characters a second, 1.2 to 10 s a cue, long sentences cut at commas or linking words) and normalises loudness (`shared/audio.ts`, two-pass loudnorm to −16 LUFS).

## Pre-publish checks and packaging (brief 08)

No AI step changes. `server/qc.ts` `runQc(doc)` collects every check of briefs 01 to 07 and the new rows of `server/qc_rules.ts` (`rendered_clean`, `images_load`, `title_match`, `other_module`, `source_module`, `regulation_year`, `chart_sanity`, `no_screenshots`, `invented_label`, `self_citation`, `course_language`, `marking_leak`; rules in `shared/qc.ts`). `course_language` (fix) flags a page whose common words are mostly of the other language (QA 2026-12-07: an English course wrote week 1 in Indonesian). `marking_leak` (fix) flags a page that shows the marking guide heading, or 12 words or more of a sample answer or of the lecturer's note on it; the accepted wordings of a concept are the course's own terms and do not count (the export used to stop on 9 pages that only taught those terms). The export stops on the same rule and names the files. `self_citation` does not count an admitted file's real name ("Modul 6 - Build Your Own P&L (Latihan).xlsx"). `other_module` flags a page that shares over 5% of its 8-word runs with another course's item, or one copied stretch of 20 words or more (QA 2026-12-07: a copied sentence in a long page stayed under 5%); a title that belongs to this course's own plan document is left to `self_citation`. The other courses' word runs are built once per run, so the whole check takes under a second for a course next to Module 6. "Fix this" rows block the packages; "Look at this" rows are ticked "Looked at" by the lecturer with name and time (`doc.qcAck`). The student package is self-contained HTML rendered with the same Markdown renderer as the preview (`shared/mdrender.ts`, `server/render.ts`). Each role's allowed file types are in `server/allowlist.ts` and checked before a zip is kept. `qc-report.md` and `qc-report.json` go into the production package as technical evidence only, never as an academic, PITCheck or release approval. Laws and statistics are listed for the lecturer to confirm; the app does not look anything up on the web.

## Real cases: files, then the web, then an everyday story (2026-12-07)

The user did not like made-up cases and asked the app to search the web for real ones first. Where a case comes from, in order:

1. **The lecturer's files.** `server/cases.ts` finds named organisations in the admitted references and checks every quote and number word for word.
2. **The web.** `server/websearch.ts` and `server/webcases.ts` handle this step:
   - **Which service.** Set by `RACIKILMU_WEBSEARCH`. The default is `tavily`, which is free for 1,000 searches a month (`TAVILY_API_KEY`). The others are `exa`, `perplexity` (through `OPENROUTER_KEY`, paid per search), `searxng` and `off`.
   - **The search.** One AI text call (`caseIdeas`) first names up to 3 well-known published cases for the topic, Indonesian first. A video's own suggestions are used instead when it has them. The names are only search words: no fact, number or source is taken from the AI. The search then runs up to 4 queries: one per named case, then one Indonesian topic search. On the first live run (7 December), a topic search alone found mostly how-to pages with made-up examples (6 of 8 pages); with named cases it found news and reports about WeWork, GoTo and Garuda Indonesia.
   - **The list.** Social media, pages behind a login and the search service's own directory pages are dropped. Readable pages that name a searched case come first and show "Names: …"; pages without readable text come last. HTML entities are turned into characters, so quotes can be checked word for word. Results are cached for 30 days and counted each month (`RACIKILMU_WEBSEARCH_MONTHLY`).
   - **The lecturer's choice.** The pages are only listed. The lecturer ticks the ones to use (`POST /web-sources`), and these become references W01…, with their text, link and the day they were read. From then on they go through the same word-for-word check as a file. Nothing from the web reaches students without that tick. This is how the product rule "only admitted inputs" holds.
   - **Where to search.** The panel appears in the case picker of a video (`CasePicker`) and in the week sidebar of step 5 (`Content`).
3. **A practice situation.** This is a short everyday story: a person with an everyday Indonesian name, a small business, what happened, and the numbers. Its rules:
   - it is not opened with "Bayangkan…" or "Imagine…", and it is never labelled "fiktif", "fictional", "hypothetical" or "simulasi";
   - it never names a real company or brand, never cites a source, and never states a fact about the real world that the sources do not give;
   - an invented business is introduced once as a stand-in name ("sebuah kedai kopi, sebut saja Kopi Senja, …"; in English narration "let's call it …"), never as a "PT … Tbk" name, so nobody takes it for a registered company. Without the "fiktif" label this is what keeps the story honest;
   - the lecturer notes say that it is a practice situation.
   - **What the check proves.** The word-for-word check shows that a ticked page says something, not that it is right. On the first live run, a journal page gave Garuda's US$2.8 billion negative equity as "sekitar Rp 40 miliar" (it should be about Rp 40 triliun). The lecturer still reads the facts.

   The rule is the same in every writer: `server/pipeline.ts`, `shared/style.ts`, `shared/reading.ts`, `shared/activities.ts`, `shared/narration.ts`, `server/final.ts`, `server/video.ts`, and the tip of the `invented_label` check (`server/qc_rules.ts`).

### Made-up examples are fixed while the module is built (2026-12-08)

The Module 6 training copy showed how far the writing rules alone get. Students would read about 93 "fiktif"-type labels and 14 "Bayangkan" openers across 33 items, 7 quiz questions and 4 final parts. Even with the labels removed, names like "PT Kopi Nusantara adalah perusahaan …" read like registered companies. That copy stays as it was: it is training material. The lessons are now in the system, so the next module never needs a clean-up afterwards:

| Where | What happens | Code |
|---|---|---|
| Outline (G1) | The outline prompts say a case is named by what it is, never "fiktif". Item and week titles lose a label when they are built. The outline check "No case is called made up" is a fix row for titles, questions, descriptions and outcomes, because the writers copy those words. | `server/pipeline.ts` `NO_LABEL`, `cleanTitle`, `outlineChecks` |
| Writing an item | After the polish, these sentences go back to the editor with how to retell them, like the other language leftovers: a label word, a "Bayangkan …"/"Imagine …" story opener, and a company name that no reference names and no "sebut saja" introduces. A worked-reasoning "Misalkan …" is left alone. | `shared/style.ts` `styleLeftovers` |
| Last pass | Any such sentence that is left is retold once more, sentence by sentence, in one text call (only when one is left). An answer replaces its sentence only if it passes every guard. If not, the sentence stays and the final check lists it. | `server/retell.ts`, `shared/style.ts` `retellProblem` |
| Headings and tables | A label in a heading, a table head or on a line of its own ("## Skenario (contoh fiktif)", "**Contoh fiktif:**") is removed. No other word changes. The lecturer notes may still say a case is made up. | `shared/qc.ts` `unlabelHeadings` |
| Quizzes | A question whose stem, options, feedback or explanation calls its example made up is part of the automatic rewrite pass. | `server/quiz.ts` `madeUpFlag`, `autoRefine` |
| Final parts | Headings are cleaned and left sentences retold, as for items. | `server/final.ts` |
| Final check | Three rows. `invented_label` (fix) covers the wider word list: fiktif, fiktifnya, hipotetis, rekaan, fictional, fictitious, hypothetical, made-up. `story_opener` (look at this) covers a story opened with "Bayangkan". `stand_in` (look at this) covers a company name none of the references (files and ticked web pages) gives. | `server/qc_rules.ts` |
| Hidden record | A sentence with "sebut saja …"/"let's call it …" counts as an imagined example in the item's `examples` record and the QC report. Before this, only "Bayangkan" openings were recorded, and those are no longer written. | `shared/qc.ts` `exampleProvenance` |

The retell guards are the ones the Module 6 rewrite needed:
- every number stays exactly as written, with the same bold marks, table bars and list or heading start;
- no label or opener is left;
- "sebut saja" appears once and is followed by a name;
- every name of the sentence stays and no new name is added;
- the reader is still called "Anda";
- the length stays about the same.

A live test on in-memory copies of three Module 6 texts retold 3 of 4 sentences in both runs, with names and numbers kept. For example: "**Contoh.** Sebuah startup kedai kopi, sebut saja Kopi Nusantara, memiliki satu gerai …". The first version of the prompt had swapped a business's name for the prompt's own example and added "di bidang SaaS". The name guards and a neutral example from another trade ("Maju Tani … pupuk") stop that now.

A read-only dry run over the Module 6 copy (no AI) shows what the system would now handle while writing:
- 80 sentences sent back to the editor;
- 13 heading, table or label lines cleaned;
- all 7 labelled quiz questions rewritten;
- the "…Startup Fiktif" item title cleaned;
- 3 invented "PT" names (PT Kopi Senja, PT Inovasi Cerah, PT Logistik Cepat Nusantara) flagged as reading like registered companies.
