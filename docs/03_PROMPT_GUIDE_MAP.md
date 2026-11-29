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
| Week board → *Propose outline* | `PROPOSE_OUTLINE` | `02_COURSE_STRUCTURE_8_WEEK_DESIGN.md` | course | turn the design into weeks and items; per item: outcomes, competency mapping, Bloom level, brief concept | week manifests + item `.md/.json` scaffolds | OpenRouter | review 2.1 |
| Review → *Run checks* | `GROUND_CHECK` | `02_1_REVIEWER_REFERENCE_GROUND_CHECK.md` | course | resolve citations; run structure checks (outcomes present, citation present, Bloom fit, workload, coverage, week 8 has no new learning) | 2.1 report + audit JSON | local checks + OpenRouter | **G1** |
| Edit after approval | `CHANGE_IMPACT` | `07_REVIEW_UPDATE_COURSE_DESIGN.md` | scope | list every built artifact the edit invalidates and draft successor work orders | invalidation list | local + OpenRouter | G1 again |

The six structure checks on the Review page are already deterministic in the prototype
(`runChecks()` in `src/pages/course/design/Review.tsx`).

## 3. Feature 2: content builder (one week per run)

| UI action | Guide(s) | Unit | AI is asked to | Output |
|---|---|---|---|---|
| *Generate week N* | `04_CONTENT_GENERATION_LEARNING_ITEMS.md` | week | write the reading, glossary, guided activity, poll and forum for week N's scaffolded items, citing admitted sources with locators | `items/*_final.md`, `html/*_final.html` |
| automatic, then *Approve week N* | `04_1_CONTENT_REVIEW_REFINEMENT.md` | week | run the 4.1 gates (internal codes, currency notation, KaTeX, Mermaid, framework fidelity, links, glossary) and return findings plus a refined successor | 4.1 report + `process_4_1_week_NN_audit_evidence.json` |
| Section ✦ *Ask copilot* / ↻ *Regenerate section* | copilot contract (§6) with P4 as governing guide | section | improve or check one section only | `CopilotSuggestion` |

The first approved week is the **G2 sample**: it fixes tone, depth and format before weeks 2–7 run.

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
