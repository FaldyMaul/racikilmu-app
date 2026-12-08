# RacikIlmu Studio: data model

Status: design v0.1 for the frontend prototype. The TypeScript contract lives in
[`src/domain/types.ts`](../src/domain/types.ts); this page explains how the pieces fit,
how they are stored, and how they map to the files you produce by hand today.

## 1. The rule everything follows

The **content graph is the source of truth**. Markdown, HTML, JSON, MP4 and QTI files
are *compiled views* of graph nodes (14_RACIKILMU_PRODUCT_ARCHITECTURE_V2.md §3). So:

- every node has a stable **content key** (`ITEM-1.2A`, `COMP-SSM-01`, `V1A`, `SHOT_002`) that never changes when you reorder or rename;
- every mutable thing is **versioned and hashed**; a retry or an edit creates a successor, never an overwrite;
- a human **decision binds to a hash**, not to a file name or to "continuing the chat".

## 2. Entity map

```mermaid
erDiagram
  WORKSPACE ||--o{ COURSE : owns
  COURSE ||--o{ RUN : "has runs"
  RUN ||--|| COURSE_RUN_PROFILE : "bound by"
  RUN ||--o{ INPUT_RECORD : lists
  RUN ||--o{ INPUT_SNAPSHOT : freezes
  INPUT_SNAPSHOT }o--o{ INPUT_RECORD : contains
  RUN ||--o{ GAP : reports
  RUN ||--o{ COURSE_DESIGN : "Process 1"
  COURSE_DESIGN ||--o{ COMPETENCY_DOMAIN : defines
  COMPETENCY_DOMAIN ||--o{ SUB_COMPETENCY : splits
  COURSE_DESIGN ||--o{ POLICY_CONFLICT : raises
  RUN ||--o{ OUTLINE_VERSION : "Process 2"
  OUTLINE_VERSION ||--o{ WEEK_PLAN : has
  WEEK_PLAN ||--o{ LEARNING_ITEM : has
  OUTLINE_VERSION ||--o{ GRAPH_EDGE : links
  LEARNING_ITEM ||--o{ CONTENT_ARTIFACT : "Feature 2"
  LEARNING_ITEM ||--o| VIDEO_CONCEPT : "Feature 3"
  VIDEO_CONCEPT ||--o{ STORYBOARD : versions
  STORYBOARD ||--o{ SHOT : has
  STORYBOARD ||--o| CASE_SIM_BLOCK : embeds
  LEARNING_ITEM ||--o| WEEKLY_QUIZ : "Feature 4"
  WEEKLY_QUIZ ||--o{ QUIZ_QUESTION : has
  RUN ||--o| FINAL_ASSESSMENT_PLAN : "Process 6"
  FINAL_ASSESSMENT_PLAN ||--o{ FINAL_BRANCH : selects
  CONTENT_ARTIFACT ||--o| REVIEW_REPORT : "4.1 / 5.1"
  RUN ||--o{ JOB : runs
  RUN ||--o{ DECISION_RECORD : "G0..G5"
  RUN ||--o{ EXPORT_PACKAGE : packages
  RUN ||--o{ COPILOT_MESSAGE : "scoped chat"
```

| Entity | Type in `types.ts` | Produced by | Today's file |
|---|---|---|---|
| Course run profile | `CourseRunProfile` | New-course wizard, then G0 | `00_intake/course_run_profile.yaml` |
| Input record | `InputRecord` | Admission (Process PRE) | `00_intake/source_manifest.csv`, `asset_manifest.csv`, `dataset_manifest.csv` |
| Input snapshot | `InputSnapshot` | G0 | `00_intake/input_snapshot.json` |
| Gap | `Gap` | Admission | `00_intake/gap_register.csv` |
| Course design | `CourseDesign` + `Cpmk`, `CompetencyDomain`, `SubCompetency` | Process 1 (+1.1 review) | `course_design_parameters.json`, `competency_mapping_parameters.json`, `00_…SPECIFICATION.md`, `13_…DIAGNOSTIC_SPECIFICATION.md` |
| Policy conflict | `PolicyConflict` | Process 1 | `policy_conflicts[]` in `course_design_parameters.json` |
| Outline version | `OutlineVersion` | Process 2 (+2.1 review), then G1 | `02_content_graph/*.json` |
| Week plan | `WeekPlan` | Process 2 | `weeks/week_NN/00_week_NN_manifest.json` |
| Learning item | `LearningItem` | Process 2, edited on the week board | `weeks/week_NN/items/NN_item_X.Y_<type>.md` + `.json` |
| Content artifact | `ContentArtifact` | Process 4 (+4.1) | `items/*_final.md`, `html/*_final.html` |
| Core concept | `CoreConcept` (`Week.coreConcepts`), `Week.prerequisites` | Process 2 (brief 07), edited in the week window | (new) 2–3 per teaching week, ids K1–K3, with the English term the video says |
| Item role | `Item.job` (`ItemJob`), `Item.concepts`, `Item.position` (poll), `Item.followsPoll` (forum) | Process 2 (brief 07), edited in the item panel | (new) one job per item from a fixed list for its kind; older outlines read the usual job (`jobOf`) |
| Week overview | item type `week_overview` (key `N.0`) | Built from the outline, no AI (brief 07) | (new) `items/NN_item_N.0_week_overview.md` |
| Course start page | `CourseOverview` (`CourseDoc.courseOverview`) | 1 text call plus the approved outline (brief 07) | (new) `00-mulai-di-sini.md` in the student and lecturer exports |
| Reading load | `CourseProfile.maxWeekWords` | New course form, `PUT /max-week-words` | (new) default 2,800 student words per week; the `week_words` check uses it |
| Course term list | `CourseTerm` (`CourseDoc.terms`) | Approved glossaries, edited by the lecturer (brief 01) | (new) one term per concept: the word students read, the English term the video says, keep-in-English flag, meaning, first week |
| Polish record | `ContentItem.polish`, `ContentItem.draftHash` | Polish pass after writing, *Make the language simpler* (brief 01) | (new) kept or not, lost facts, draft word count |
| Web reference | `SourceDoc.web` (`WebSourceInfo`), ids W01… | A web page the lecturer ticked after a web search (`server/webcases.ts`, 2026-12-07) | (new) the page text in `courses/<id>/web/<site> - <title>.txt` (first lines: title, link, site, published date, the day it was read) and `sources/W01.txt`; an article for every writer; kept when the files are read again |
| Web search results | `CourseDoc.webFinds` (`WebFind`, `WebCandidate`), keys `video:V1A` / `week:2` | `POST /web-cases` (up to 4 searches, `server/websearch.ts`) | (new) pages listed for the lecturer with site, date, first lines and word count; `admitted` = the ids already saved as references |
| Example provenance | `ContentItem.examples` | Stamped by the pre-publish checks and the export (brief 08), no AI | (new) imagined situations: "Bayangkan …" openings and, since 2026-12-08, stand-in introductions ("sebut saja Kopi Senja", "let's call it …"), plus the number of cited sources; machine metadata in `course.json`, never shown to students |
| Pre-publish checks | `QcRow` (server), `CourseDoc.qcAck` | Deliver step (brief 08) | (new) one row per finding with the place to fix it; "Looked at" ticks with name and time; `qc-report.md`/`.json` in the production package |
| Plain-language findings | `ContentWeek.review.plain` (`PlainFinding`), `.terms` (`TermFinding`) | Second review (4.1) | (new) hard sentences with a simpler version; terms used before they are explained |
| Review report | `ReviewReport`, `ReviewFinding` | 1.1, 2.1, 4.1, 5.1, video QA | `*_REVIEW_REPORT.md`, `*_audit_evidence.json` |
| Video concept | `VideoConcept`, `AgentStepRun` | Process 3 | `storyboard_guides/INDEX_STORYBOARD_GUIDES.md`, `WXX_VYY/*.md` |
| Storyboard | `Storyboard`, `Shot`, `CaseSimBlock` | Video agents 2A, 1, 3, 4 | `storyboards/video_wNN_vX_storyboard_calibrated.json`, `case_sim/case_sim_storyboard.json` |
| Weekly quiz | `WeeklyQuiz`, `QuizQuestion` | Process 5 (+5.1) | `items/NN_item_X.3_interactive_quiz.json`, `_qti_package.xml` |
| Final plan | `FinalAssessmentPlan`, `FinalAssessmentBranch`, `RubricCriterion` | Process 6, 6.1–6.4 | `weeks/week_08/items/*` |
| Decision | `DecisionRecord` | Lecturer at a gate | `00_intake/lecturer_decisions.md`, `HANDOFF_RECORD.yaml` |
| Job | `Job` | Every AI or compiler run | (new) |
| Export | `ExportPackage` | Deliver | (new) three allowlisted packages (student, lecturer, production; `server/allowlist.ts`); the student package opens at `index.html` |
| Copilot message | `CopilotMessage`, `CopilotSuggestion` | Copilot panel | (new) |

## 3. Scope paths

A **scope path** addresses one node. The copilot uses it to bound what the model may read
and change; the UI uses it as a deep link (`src/domain/scope.ts`).

```text
course
design/sources
design/blueprint/domains/COMP-SSM
design/blueprint/subs/COMP-SSM-01
design/weeks/1
design/weeks/1/items/ITEM-1.2A
design/weeks/1/items/ITEM-1.2A/learningGoals/2
design/review
content/weeks/2
content/weeks/1/items/ITEM-1.1/sections/s-03
video
video/V1A
video/V1A/shots/SHOT_002
video/V1A/case-sim
assessment/quiz/1
assessment/quiz/1/questions/Q-1.3-04
assessment/final
deliver
```

Deep links in the prototype: `/c/MODUL-10/design/outline?item=ITEM-1.2A`,
`/c/MODUL-10/video/V1A?shot=SHOT_002`, `/c/MODUL-10/content?week=2`.

The backend resolves a scope path to a **typed graph slice**: the node, its parents up to the
week, its edges (`SUPPORTED_BY`, `ASSESSES`, …) and only the admitted sources those edges
reference. The model never receives the whole project.

## 4. State machines

**Content maturity** (`Maturity`, per artifact)

```text
PLANNED → SPEC_DRAFT → SPEC_VALIDATED → BUILT_CANDIDATE → TECHNICALLY_TESTED
        → HUMAN_REVIEWED → READY_FOR_PITCHECK → RELEASE_APPROVED
```

`HumanReviewState` runs beside it. A shot can be `TECHNICALLY_TESTED` while `HUMAN_REVIEW_PENDING`.

**Build state** (`ContentBuildState`, what the UI shows per week, quiz or item)

```text
NOT_STARTED → QUEUED → GENERATING → DRAFT → IN_REVIEW → APPROVED
                                         ↘ CHANGES_REQUESTED → (successor) GENERATING
```

**Job** (`JobState`): `QUEUED → RUNNING → SUCCEEDED | FAILED | CANCELLED | HUMAN_REQUIRED`;
a changed dependency marks old results `SUPERSEDED`.

**Gates** (`GateId`)

| Gate | Unlocks | Subject hash |
|---|---|---|
| G0 | Process 1 | `InputSnapshot.fingerprint` + profile hash |
| G1 | Features 2, 3, 4 | `OutlineVersion.hash` |
| G2 | Bulk generation after the sample week | week-pack manifest hash |
| T1 | G3 | candidate manifest hash |
| G3 | PITCheck handoff | frozen `pitcheck_review` export hash |
| G4 | G5 | findings disposition set |
| G5 | Release | release export hashes |

## 5. Change impact

When an approved outline is edited, the working copy becomes a draft successor.
`changedItemKeys()` in `src/store/studio.ts` compares each item with the approved version
(order inside a week is ignored, a week move counts). The backend version walks the graph:

1. collect changed nodes (field diff, moves, adds, removes);
2. follow `INTRODUCES / PRACTICES / ASSESSES / FEEDBACK_FOR / USES_* / INVALIDATES` edges downstream;
3. mark every built descendant as needing a successor (`CONTENT_ARTIFACT`, `STORYBOARD`, `WEEKLY_QUIZ`, `FINAL_BRANCH`);
4. show the list on **Review & approve** before G1 re-approval; nothing is regenerated until you approve.

## 6. Storage

Single-user local first, multi-user later (17_RACIKILMU_PRODUCT_IMPLEMENTATION_BLUEPRINT.md):

- **SQLite → PostgreSQL** for metadata: `runs, profile_versions, input_records, input_snapshots, graph_versions, graph_nodes, graph_edges, week_manifests, asset_adaptations, artifacts, artifact_parents, jobs, job_events, assertion_results, gate_results, decisions, export_manifests, pitcheck_findings, copilot_messages`.
- **Content-addressed blob store** keyed by SHA-256 for every byte (sources, renders, audio).
- **Project folder as a view.** The exporter writes the same layout you use now, so existing scripts and agents keep working:

```text
projects/module-NN/<date>_v1_course_design/
  00_intake/                       ← admission (G0)
  00_COURSE_DESIGN_SPECIFICATION.md, course_design_parameters.json, …   ← Process 1
  02_content_graph/                ← outline versions (G1)
  weeks/week_NN/00_week_NN_manifest.json
  weeks/week_NN/items/NN_item_X.Y_<type>.md|.json|_final.md   ← Process 2 → 4
  weeks/week_NN/storyboards/ …     ← video agents
  weeks/week_08/items/ …           ← Process 6.x
projects/module-NN/storyboard_guides/WXX_VYY/0N_AGENT_*.md     ← Process 3 work orders
```

## 7. API boundary (backend to build next)

Commands mirror the blueprint; each mutating call carries the expected parent hash and an
idempotency key.

| Method | Path | Command |
|---|---|---|
| POST | `/runs` | `create_run(profile)` |
| POST | `/runs/{id}/admission/preview` | `preview_admission(roots)` |
| POST | `/runs/{id}/admission/commit` | `commit_admission(records)` → G0 |
| POST | `/runs/{id}/design` | Process 1 job |
| POST | `/runs/{id}/outline` | `propose_outline` (Process 2) |
| PATCH | `/runs/{id}/outline/draft` | week-board edits (move, field edit, add, remove) |
| POST | `/runs/{id}/gates/{gate}/checks` | `run_gate` (e.g. 2.1 checks) |
| POST | `/runs/{id}/decisions` | `record_decision` (gate + subject hash) |
| POST | `/runs/{id}/weeks/{n}/content` | Process 4 → 4.1 for one week |
| POST | `/runs/{id}/videos/{vid}/steps/{step}` | one video agent step |
| POST | `/runs/{id}/weeks/{n}/quiz` | Process 5 → 5.1 |
| POST | `/runs/{id}/final/plan`, `/final/branches/{kind}` | Process 6, 6.x |
| POST | `/runs/{id}/copilot` | scoped suggestion (returns `CopilotSuggestion`, never applies it) |
| POST | `/runs/{id}/exports` | `build_exports` |
| GET | `/runs/{id}/jobs?since=` | job progress (SSE stream in the real app) |

Provider keys (OpenRouter, fal.ai) live only on the server. The browser never sees them.

## 8. How the prototype fixture is built

`scripts/extract_module_fixture.py` reads the Module 10 run (read-only) and writes
`src/mock/data/module10.json`, three `*_final.md` previews, 33 framework SVGs and eight
slide thumbnails. Re-run with `npm run fixture`. It is a UI snapshot, not an admission
snapshot, and must not be cited as evidence for a course run.

## 9. Marking of written final parts (brief 05)

`FinalBranch` (in `shared/course.ts`) gained, for a case study, a capstone project and an enrichment task that is written (not an auto-marked quiz, not an interview):

| Field | Meaning |
|---|---|
| `grading: GradingPart[]` | one part per labelled answer field ("Jawaban 1a") of the student brief: `ref`, `points`, `minutes`, `concepts` (`id` K1…, `meaning`, `accepted[]`, `points`, `required`, `week?`), `numbers` (`label`, `value`, `tolerance`, `unit?`, `acceptedForms[]`), `partialCredit`, `notCredit[]`, `examples` (answer, score, why), `feedback` (`conceptId`, `ifMissing`) |
| `markingTest: MarkingTest` | `at`, `hash` (`specHash` of the marking when it was tested), `rows` (`MarkingRow`: six test answers per field, each with `kind`, `answer`, `score`, `max`, `reason`, `ok`), `ok`, `error?` |
| `guideNotes` | the lecturer's own notes; the lecturer guide `guide` is rendered from `grading` plus these notes |
| `fileHandIn`, `timeAllowed` | the lecturer chose a file hand-in (one file per milestone); minutes the instructions allow |

The student package never contains `grading`, `markingTest` or `guide`; the lecturer package adds `<part>-marking-guide.md`. A new course starts with no final part selected (`selected: false` for all four kinds). Quiz questions gained `QuizOption.feedback`, `Question.materialRef`/`materialWeek` and `review.guessable` (brief 04).
