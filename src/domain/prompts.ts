import type { AgentRole } from './pipeline';

export type StageId = 'design' | 'content' | 'video' | 'assessment' | 'deliver';

/**
 * Prompt-guide registry. The UI shows which guide a job or copilot request will
 * run; the backend loads the guide text by `file` and binds it to a typed graph
 * slice. Status mirrors the obsolescence audit in
 * projects/module-11/storyboard_guides/INDEX_STORYBOARD_GUIDES.md.
 * Full narrative reference: docs/03_PROMPT_GUIDE_MAP.md.
 */
export type PromptStatus = 'CURRENT' | 'PARTIAL' | 'OBSOLETE' | 'TO_AUTHOR';
export type Provider = 'OpenRouter LLM' | 'fal.ai image' | 'fal.ai speech' | 'fal.ai lip-sync' | 'Local render' | 'Local compiler';

export interface PromptGuide {
  id: string;
  process: string;
  file: string;
  title: string;
  stage: StageId;
  step: string;                 // where it appears in the UI
  agent: AgentRole | 'Reviewer';
  status: PromptStatus;
  statusNote?: string;
  asks: string;                 // what the AI is asked to do, in one sentence
  inputs: string[];
  outputs: string[];
  providers: Provider[];
  gateAfter?: string;
  runUnit: 'course' | 'week' | 'item' | 'video' | 'branch' | 'scope';
}

const G = 'guide/prompts/';
const SB = 'projects/<module>/storyboard_guides/';

export const PROMPT_GUIDES: PromptGuide[] = [
  {
    id: 'P0', process: 'PRE', file: G + '00_PREPIPELINE_ADMISSION_AND_CONTROL.md', title: 'Admission and run control',
    stage: 'design', step: 'Sources', agent: 'Maestro', status: 'CURRENT', runUnit: 'course',
    asks: 'Inventory the declared roots, classify every file by role, hash it, and list gaps and policy conflicts without reading anything outside the roots.',
    inputs: ['Allowed roots', 'Run brief', 'Course run profile draft'],
    outputs: ['course_intake.md', 'source_manifest.csv', 'asset_manifest.csv', 'dataset_manifest.csv', 'gap_register.csv', 'input_snapshot.json'],
    providers: ['Local compiler', 'OpenRouter LLM'], gateAfter: 'G0',
  },
  {
    id: 'P0-O', process: 'PRE', file: G + '00_NEW_CHAT_ORIENTATION.md', title: 'Agent orientation',
    stage: 'design', step: 'Every run (system preamble)', agent: 'Maestro', status: 'CURRENT', runUnit: 'scope',
    asks: 'Load the base prompt, contracts and active profile before acting; refuse to infer approval.',
    inputs: ['AGENTS.md reading order'], outputs: ['Preflight note'], providers: ['OpenRouter LLM'],
  },
  {
    id: 'P1', process: '1', file: G + '01_COURSE_DESIGN_COMPETENCY_MAPPING.md', title: 'Course design and competency mapping',
    stage: 'design', step: 'Blueprint', agent: 'Arsitek', status: 'CURRENT', runUnit: 'course',
    asks: 'From admitted sources only, write CLOs, CPMKs, 4–6 competency domains with sub-competencies and weights, workload, assessment and media architecture.',
    inputs: ['input_snapshot.json', 'course_run_profile.yaml', 'Curriculum brief (DOCX)', 'Framework Fidelity Pack'],
    outputs: ['00_COURSE_DESIGN_SPECIFICATION.md', 'course_design_parameters.json', '13_COMPETENCY_MAPPING_AND_DIAGNOSTIC_SPECIFICATION.md', 'competency_mapping_parameters.json'],
    providers: ['OpenRouter LLM'],
  },
  {
    id: 'P1.1', process: '1.1', file: G + '01_1_REVIEWER_REFERENCE_GROUND_CHECK.md', title: 'Design reviewer: reference ground check',
    stage: 'design', step: 'Blueprint › Review', agent: 'Reviewer', status: 'CURRENT', runUnit: 'course',
    asks: 'Check every claim, locator and weight in the course design against the admitted bytes; report findings instead of silently fixing them.',
    inputs: ['Process 1 outputs', 'Admitted source bytes'], outputs: ['01_1_REVIEW_AND_REFERENCE_GROUND_CHECK_REPORT.md', 'process_1_1_audit_evidence.json'],
    providers: ['OpenRouter LLM', 'Local compiler'],
  },
  {
    id: 'P2', process: '2', file: G + '02_COURSE_STRUCTURE_8_WEEK_DESIGN.md', title: 'Eight-week structure and item scaffold',
    stage: 'design', step: 'Week board', agent: 'Arsitek', status: 'CURRENT', runUnit: 'course',
    asks: 'Turn the approved design into weeks and learning items: for each item, the outcomes, competency mapping, Bloom level and a brief concept of what it must cover.',
    inputs: ['course_design_parameters.json', 'competency_mapping_parameters.json'],
    outputs: ['weeks/week_XX/00_week_XX_manifest.json', 'weeks/week_XX/items/NN_item_X.Y_<type>.md + .json'],
    providers: ['OpenRouter LLM', 'Local compiler'],
  },
  {
    id: 'P2.1', process: '2.1', file: G + '02_1_REVIEWER_REFERENCE_GROUND_CHECK.md', title: 'Structure reviewer: reference ground check',
    stage: 'design', step: 'Review & approve', agent: 'Reviewer', status: 'CURRENT', runUnit: 'course',
    asks: 'Verify week and item scaffolds against the design, sources and workload policy; list findings for the lecturer.',
    inputs: ['Process 2 outputs'], outputs: ['02_1_REVIEW_AND_REFERENCE_GROUND_CHECK_REPORT.md', 'process_2_1_audit_evidence.json'],
    providers: ['OpenRouter LLM', 'Local compiler'], gateAfter: 'G1',
  },
  {
    id: 'P7', process: '7', file: G + '07_REVIEW_UPDATE_COURSE_DESIGN.md', title: 'Change propagation after edits',
    stage: 'design', step: 'Edits after G1', agent: 'Maestro', status: 'CURRENT', runUnit: 'scope',
    asks: 'Given a changed node, list every dependent artifact that is now invalid and propose successor versions.',
    inputs: ['Outline diff', 'Graph edges'], outputs: ['Invalidation list', 'Successor work orders'], providers: ['Local compiler', 'OpenRouter LLM'],
  },
  {
    id: 'P4', process: '4', file: G + '04_CONTENT_GENERATION_LEARNING_ITEMS.md', title: 'Learning-item content generation',
    stage: 'content', step: 'Generate week', agent: 'Pustaka', status: 'CURRENT', runUnit: 'week',
    asks: 'For one week only, write the full reading, glossary, guided activity, poll and forum content for each scaffolded item, citing admitted sources with locators.',
    inputs: ['Approved outline slice for week N', 'Item .md scaffolds', 'Admitted sources for week N'],
    outputs: ['items/*_final.md', 'html/*_final.html'], providers: ['OpenRouter LLM'],
  },
  {
    id: 'P4.1', process: '4.1', file: G + '04_1_CONTENT_REVIEW_REFINEMENT.md', title: 'Content review and refinement',
    stage: 'content', step: 'Review week', agent: 'Reviewer', status: 'CURRENT', runUnit: 'week',
    asks: 'Run the quality gates (internal codes, currency notation, KaTeX, Mermaid, framework fidelity, links, glossary) and return findings plus a refined successor.',
    inputs: ['Week N *_final.md'], outputs: ['01_PROCESS_4_1_CONTENT_REVIEW_REPORT.md', 'process_4_1_week_NN_audit_evidence.json'],
    providers: ['OpenRouter LLM', 'Local compiler'], gateAfter: 'G2 (first week only)',
  },
  {
    id: 'P3', process: '3', file: G + '03_CONTENT_GENERATION_VIDEO.md', title: 'Video concept plan (all videos)',
    stage: 'video', step: 'Video concepts', agent: 'Sinema', status: 'PARTIAL',
    statusNote: 'Lines 1–84 valid. Module 06 tooling appendix (NotebookLM, F5-TTS, 720p) is obsolete.', runUnit: 'course',
    asks: 'Plan every week\'s videos: pairing model, duration, case-sim share, framework assets and per-video agent guides.',
    inputs: ['Approved outline', 'Media policy', 'Framework Fidelity Pack'], outputs: ['storyboard_guides/INDEX_STORYBOARD_GUIDES.md', 'storyboard_guides/WXX_VYY/*.md'],
    providers: ['OpenRouter LLM'],
  },
  {
    id: 'P3-V2', process: '3', file: G + '03_CONTENT_GENERATION_VIDEO_V2_CASE_STUDY_AND_SIMULATION.md', title: 'Case-study and simulation principles',
    stage: 'video', step: 'Video concepts', agent: 'Sinema', status: 'PARTIAL',
    statusNote: 'Principles valid (evidence zoom-in, zero-avatar simulations). Diffusion-video tooling superseded by code-first motion.', runUnit: 'course',
    asks: 'Apply evidence-first choreography and decoupled endings to each case simulation.', inputs: ['Video concept plan'], outputs: ['Case-sim requirements'], providers: ['OpenRouter LLM'],
  },
  {
    id: 'P3.1-V3', process: '3.1', file: G + '03_1_V3_STORYBOARD_HTML_AND_MOTION_EXPLAINER_ARCHITECT.md', title: 'Code-first storyboard architecture',
    stage: 'video', step: 'Video concepts', agent: 'Sinema', status: 'CURRENT', runUnit: 'course',
    asks: 'Define shots as deterministic HTML/CSS slides and Hyperframes, Three.js or Remotion motion explainers.', inputs: ['Video concept plan'], outputs: ['Storyboard architecture rules'], providers: ['OpenRouter LLM'],
  },
  {
    id: 'P3.1-CON', process: '3.1', file: G + '03_1_STORYBOARD_CONCEPTOR.md', title: 'Storyboard conceptor (legacy)',
    stage: 'video', step: 'Not used', agent: 'Sinema', status: 'OBSOLETE',
    statusNote: 'Written for the diffusion-video era. Superseded by per-video agent 1 + highlight steps.', runUnit: 'video',
    asks: 'Legacy.', inputs: [], outputs: [], providers: ['OpenRouter LLM'],
  },
  {
    id: 'V-2A', process: 'Video agent 2A', file: SB + 'WXX_VYY/02A_AGENT_CASE_SIM_STORYBOARD.md', title: 'Case-sim mini-storyboard',
    stage: 'video', step: 'Step 1 · Case sim storyboard', agent: 'Sinema', status: 'CURRENT', runUnit: 'video',
    asks: 'Write the standalone case simulation: scenes, beats, narration and the number registry, anchored in admitted evidence.',
    inputs: ['Video concept', 'Real case anchor catalog', '00_MASTER_CASE_SIM_VIDEO_SETUP_AND_PROMPT_REFINEMENT_GUIDE.md (G1–G12)'],
    outputs: ['case_sim/case_sim_storyboard.json', 'number_registry.json'], providers: ['OpenRouter LLM'],
  },
  {
    id: 'V-2B', process: 'Video agent 2B', file: SB + 'WXX_VYY/02_AGENT_CASE_STUDY_AND_SIMULATION_MOTION.md', title: 'Case-sim motion build (HITL)',
    stage: 'video', step: 'Step 2 · Case sim motion', agent: 'Bengkel', status: 'CURRENT', runUnit: 'video',
    asks: 'Build the case simulation as Hyperframes/Three.js/Remotion HTML, then render to MP4 after the lecturer checks it in the browser.',
    inputs: ['case_sim_storyboard.json', '00_HYPERFRAMES_HITL_AND_POST_RENDER_QA_REFINEMENT_GUIDE.md'], outputs: ['case_sim/index.html', 'case_sim/out/*.mp4'],
    providers: ['OpenRouter LLM', 'Local render'],
  },
  {
    id: 'V-1', process: 'Video agent 1', file: SB + 'WXX_VYY/01_AGENT_STORYBOARD_AND_TIMELINE_SPLITTER.md', title: 'Lecture storyboard and timeline',
    stage: 'video', step: 'Step 3 · Lecture storyboard', agent: 'Sinema', status: 'CURRENT', runUnit: 'video',
    asks: 'Write the full lecture storyboard around the case-sim block: shots, teaching job, layout mode, narration, highlight steps and timing.',
    inputs: ['Item scaffold', 'Case-sim block', 'Visual design profile'], outputs: ['storyboards/video_wNN_vX_storyboard.json + .md'], providers: ['OpenRouter LLM'],
  },
  {
    id: 'V-QA', process: 'Video step 1.5', file: SB + '00_GENERAL_STORYBOARD_AND_NARRATION_REVIEWER_QA_GUIDE.md', title: 'Storyboard and narration QA (13 gates)',
    stage: 'video', step: 'Step 3 › QA', agent: 'Reviewer', status: 'CURRENT', runUnit: 'video',
    asks: 'Check similarity, alignment, asset use, model type and case relevance; return findings before any media is generated.',
    inputs: ['Storyboard JSON'], outputs: ['VIDEO_WNN_VX_QA_REVIEW_CERTIFICATION.md'], providers: ['OpenRouter LLM'],
  },
  {
    id: 'V-3', process: 'Video agent 3', file: SB + 'WXX_VYY/03_AGENT_FAL_IMAGE_AND_SLIDE_HIGHLIGHTS.md', title: 'Slides and highlight steps',
    stage: 'video', step: 'Step 4 · Slides', agent: 'Sinema', status: 'CURRENT', runUnit: 'video',
    asks: 'Generate each lecturer slide image and calibrate highlight rings to the spoken clauses.',
    inputs: ['Storyboard JSON', 'tokens.css'], outputs: ['images/shot_NNN.png', 'card_calibration.json'], providers: ['fal.ai image', 'Local compiler'],
  },
  {
    id: 'V-4', process: 'Video agent 4', file: SB + 'WXX_VYY/04_AGENT_SPEECH_TTS_AND_PINGPONG_AVATAR.md', title: 'Speech and avatar',
    stage: 'video', step: 'Step 5 · Voice & avatar', agent: 'Sinema', status: 'CURRENT', runUnit: 'video',
    asks: 'Synthesize narration per shot, measure timing, and lip-sync the presenter loop in batches.',
    inputs: ['Narration per shot', 'Voice id', 'Presenter loop'], outputs: ['speech/*.wav', 'avatar/batch_*.mp4', 'speech_calibration.json'],
    providers: ['fal.ai speech', 'fal.ai lip-sync', 'Local render'],
  },
  {
    id: 'V-5', process: 'Video agent 5', file: SB + 'WXX_VYY/05_AGENT_MASTER_SEQUENCE_COMBINER.md', title: 'Master sequence and subtitles',
    stage: 'video', step: 'Step 6 · Master render', agent: 'Perakit', status: 'CURRENT', runUnit: 'video',
    asks: 'Combine slides, case sim, avatar, audio and subtitles into the master MP4, then run post-render QA.',
    inputs: ['All shot assets', '00_MASTER_VIDEO_SETUP_QA_REPORT_AND_REFINEMENT_GUIDE.md'], outputs: ['output_final/*_master.mp4', '*.vtt', '*.srt', 'transcript.txt'],
    providers: ['Local render'],
  },
  {
    id: 'P5', process: '5', file: G + '05_WEEKLY_QUIZ_GENERATION.md', title: 'Weekly quiz generation',
    stage: 'assessment', step: 'Weekly quizzes', agent: 'Asesor', status: 'CURRENT', runUnit: 'week',
    asks: 'Write one week\'s auto-gradable quiz with a fixed difficulty mix, balanced answer keys and option-agnostic explanations mapped to sub-competencies.',
    inputs: ['Week N outline slice', 'Week N final content'], outputs: ['NN_item_X.Y_interactive_quiz.json + .md', 'QTI package (.xml)'],
    providers: ['OpenRouter LLM', 'Local compiler'],
  },
  {
    id: 'P5.1', process: '5.1', file: G + '05_1_QUIZ_REVIEW_ANSWER_REFINEMENT.md', title: 'Quiz review and answer refinement',
    stage: 'assessment', step: 'Weekly quizzes › Review', agent: 'Reviewer', status: 'CURRENT', runUnit: 'week',
    asks: 'Check keys, distractor quality, key distribution and coverage; return findings and a refined successor.',
    inputs: ['Quiz JSON'], outputs: ['16_PROCESS_5_1_QUIZ_REVIEW_REPORT.md'], providers: ['OpenRouter LLM', 'Local compiler'],
  },
  {
    id: 'P6', process: '6', file: G + '06_FINAL_ASSESSMENT_CONCEPTOR.md', title: 'Final assessment conceptor',
    stage: 'assessment', step: 'Final assessment › Plan', agent: 'Asesor', status: 'CURRENT', runUnit: 'course',
    asks: 'Decide which final branches are selected, with purpose, weight, coverage and work orders; do not generate unselected branches.',
    inputs: ['Approved outline', 'Assessment policy'], outputs: ['Final-assessment architecture', 'Branch decision matrix', 'Work orders 6.1–6.4'],
    providers: ['OpenRouter LLM'],
  },
  { id: 'P6.1', process: '6.1', file: G + '06_1_ENRICHMENT_ASSESSMENT_GENERATION.md', title: 'Enrichment assessment', stage: 'assessment', step: 'Final assessment › Build', agent: 'Asesor', status: 'CURRENT', runUnit: 'branch', asks: 'Generate the selected enrichment assessment and rubric.', inputs: ['Work order 6.1'], outputs: ['week_08/items/*enrichment*'], providers: ['OpenRouter LLM'] },
  { id: 'P6.2', process: '6.2', file: G + '06_2_SPOKEN_INTERVIEW_GENERATION.md', title: 'Spoken interview', stage: 'assessment', step: 'Final assessment › Build', agent: 'Asesor', status: 'CURRENT', runUnit: 'branch', asks: 'Generate interview prompts, probes, consent text and rubric.', inputs: ['Work order 6.2'], outputs: ['week_08/items/*spoken_interview*'], providers: ['OpenRouter LLM'] },
  { id: 'P6.3', process: '6.3', file: G + '06_3_CASE_STUDY_GENERATION.md', title: 'Case study', stage: 'assessment', step: 'Final assessment › Build', agent: 'Asesor', status: 'CURRENT', runUnit: 'branch', asks: 'Generate the case, questions, diagrams, answer guide and rubric.', inputs: ['Work order 6.3'], outputs: ['week_08/items/*case_study*'], providers: ['OpenRouter LLM', 'Local compiler'] },
  { id: 'P6.4', process: '6.4', file: G + '06_4_CAPSTONE_PROJECT_GENERATION.md', title: 'Capstone project', stage: 'assessment', step: 'Final assessment › Build', agent: 'Asesor', status: 'CURRENT', runUnit: 'branch', asks: 'Generate the capstone brief, milestones, templates and rubric.', inputs: ['Work order 6.4'], outputs: ['week_08/items/*capstone*'], providers: ['OpenRouter LLM'] },
  {
    id: 'P8', process: '8', file: G + '08_GITHUB_DEPLOYMENT_CHECKPOINT.md', title: 'Checkpoint manifest',
    stage: 'deliver', step: 'After every process', agent: 'Perakit', status: 'CURRENT', runUnit: 'course',
    asks: 'Prepare a local checkpoint manifest; commit, push or publish only with explicit authorization.', inputs: ['Changed artifacts'], outputs: ['Checkpoint manifest'], providers: ['Local compiler'],
  },
  {
    id: 'CP', process: 'Copilot', file: 'racikilmu-app/server/pipeline.ts (assistantReply)', title: 'Scoped edit suggestion (assistant)',
    stage: 'design', step: 'Assistant panel, every step', agent: 'Maestro', status: 'CURRENT',
    statusNote: 'Runs in the app today through fal openrouter/router.', runUnit: 'scope',
    asks: 'Given one scope path and its graph slice, propose a replacement value with rationale and citations; never apply it.',
    inputs: ['Scope path', 'Graph slice', 'Governing guide for the stage'], outputs: ['CopilotSuggestion (JSON)'], providers: ['OpenRouter LLM'],
  },
];

export const promptById = (id: string) => PROMPT_GUIDES.find((p) => p.id === id);
export const fileName = (path: string) => path.split('/').pop() ?? path;
