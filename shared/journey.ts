/** The eight guided steps and their status, computed from the course document only. */
import { liveVideoKeys } from './outline.ts';
import type { CourseDoc } from './course.ts';

export type StepId = 'sources' | 'blueprint' | 'outline' | 'approve' | 'content' | 'video' | 'assess' | 'deliver';
export type StepState = 'done' | 'action' | 'progress' | 'todo' | 'locked';
export interface StepInfo { state: StepState; note: string; progress: number; blockedBy?: string }

export interface StepText {
  id: StepId; n: number; phase: 'Plan the course' | 'Build the materials' | 'Finish'; title: string; path: string;
  helper: string; helperRole: string; what: string; how: string[]; doneWhen: string;
}

export const STEPS: StepText[] = [
  { id: 'sources', n: 1, phase: 'Plan the course', title: 'Add your references', path: 'sources', helper: 'Maestro', helperRole: 'project coordinator',
    what: 'Add your course files (or a whole folder), check what the assistant found, then approve the list it may use.',
    how: ['The assistant reads every file you added. Nothing else is opened.', 'Web links (for example Google Drive) are listed as "File needed". They are never downloaded; press "Add files" and add the file itself if you want it used.', 'Read the open issues and decide if any must be fixed first.', 'Press "Approve this list". From now on the assistant quotes only these files.'],
    doneWhen: 'You approved the reference list.' },
  { id: 'blueprint', n: 2, phase: 'Plan the course', title: 'Check the course blueprint', path: 'blueprint', helper: 'Arsitek', helperRole: 'course designer',
    what: 'The assistant drafts the learning outcomes and competency areas from your curriculum document. Check them and answer the open choices.',
    how: ['Press "Draft the blueprint". It takes about a minute.', 'Click any text to change it, or use the sparkle button to ask the assistant about one part.', 'Open each competency area to see its parts, their weights and the weeks that teach them.', 'Read the learning outcomes (CLO and CPMK).', 'Where your document and the standard plan disagree, pick one option.'],
    doneWhen: 'The blueprint exists and every choice has an answer.' },
  { id: 'outline', n: 3, phase: 'Plan the course', title: 'Arrange the weeks', path: 'outline', helper: 'Arsitek', helperRole: 'course designer',
    what: 'The assistant plans every week and its learning items. Rearrange them and edit what each item teaches.',
    how: ['Press "Plan the weeks". The assistant plans one week at a time, so it takes 1 to 2 minutes. It recommends the items each week needs, so weeks differ.', 'Each column is one week; each card is one item. Click a week title to see why it has these items, its competencies and its references. Drag a card by its handle to move it.', 'Click a card to edit its title, what it must cover, its outcomes and sources.', 'Use the sparkle buttons to ask the assistant for a suggestion. Nothing changes until you apply it.'],
    doneWhen: 'The weeks look right to you. Then approve them in step 4.' },
  { id: 'approve', n: 4, phase: 'Plan the course', title: 'Approve the outline', path: 'approve', helper: 'Maestro', helperRole: 'project coordinator',
    what: 'Run the checks and approve this version of the outline. Steps 5 to 7 build only from the approved version.',
    how: ['Look at the checks. Anything marked "Fix this" (red) must be fixed first; yellow ones are suggestions.', 'Tick "I have looked through the weeks and the checks", then press "Approve the outline".', 'If you change the outline later, approve it again.'],
    doneWhen: 'The outline is approved and has no unapproved changes.' },
  { id: 'content', n: 5, phase: 'Build the materials', title: 'Write the weekly materials', path: 'content', helper: 'Pustaka', helperRole: 'materials writer',
    what: 'The assistant writes readings, glossaries, activities, polls and forums one week at a time. Read and approve each week.',
    how: ['Start with week 1 and press "Write week 1". It becomes the example for the other weeks, so weeks 2 to 7 open after you approve it.', 'Each week is checked automatically and reviewed by a second AI pass. Read the results on "Quality check".', 'Read each item, then approve the week or ask for a new draft.'],
    doneWhen: 'All teaching weeks are approved.' },
  { id: 'video', n: 6, phase: 'Build the materials', title: 'Make the videos', path: 'videos', helper: 'Sinema', helperRole: 'video producer',
    what: 'Set up each video first: its look, presenter, voice and worked example, with what each step costs. The AI then plans it and you check every scene on the canvas. Voice and pictures are paid and are made only after you approve the plan.',
    how: ['Open a video. Choose the slides, presenter, voice, a worked example (motion graphics, 3D world, block world or whiteboard) and when the video should be made. The cost of each step is shown.', 'Press "Plan the video". The scenes, the worked example and the slides are made (text calls only) and open on the canvas.', 'Check the scenes on the canvas: play them (with a free computer voice), edit anything, use the recommendations you like, then approve the plan.', 'Press "Make the video", or let it start by itself if you chose that. The voice, the Indonesian subtitles and the video are made. Watch it and approve it, or change a scene and make it again.'],
    doneWhen: 'Every video you need is approved.' },
  { id: 'assess', n: 7, phase: 'Build the materials', title: 'Build quizzes and the final assessment', path: 'assessment', helper: 'Asesor', helperRole: 'assessment designer',
    what: 'Create a quiz for each week from its approved materials, then choose and create the final assessment.',
    how: ['Pick a week and press "Write the quiz". It needs that week’s materials first.', 'Read the questions; the correct answers are marked. Approve the quiz.', 'On "Final assessment", choose the parts and their points (they must add up to the final weight), then create them.', 'Read each part with its rubric and approve it, or press "Create again".'],
    doneWhen: 'All weekly quizzes and every final-assessment part are approved.' },
  { id: 'deliver', n: 8, phase: 'Finish', title: 'Package and deliver', path: 'deliver', helper: 'Perakit', helperRole: 'packager',
    what: 'Download the student, lecturer and production packages, then send the course for quality review.',
    how: ['Press "Prepare the packages". Student files never contain answer keys or lecturer notes.', 'Download and check them.', 'When every step is done, send the course for quality review.'],
    doneWhen: 'The course is sent for quality review.' },
];

export function journey(doc: CourseDoc): Record<StepId, StepInfo> {
  const teach = (doc.outline?.weeks ?? []).filter((w) => !w.finalWeek).map((w) => w.week);
  const approved = (fn: (w: number) => boolean) => teach.filter(fn).length;
  const srcOk = doc.decisions.some((d) => d.gate === 'sources');
  const design = doc.design;
  const openChoices = design?.choices.filter((c) => !c.decided).length ?? 0;
  const outlineApproved = !!doc.outline?.approved && !doc.outline.changes.length;
  const contentDone = approved((w) => doc.content[w]?.state === 'APPROVED');
  const contentWaiting = teach.some((w) => doc.content[w]?.state === 'IN_REVIEW');
  const quizDone = approved((w) => doc.quizzes[w]?.state === 'APPROVED');
  const finalSel = doc.final.branches.filter((b) => b.selected);
  const finalDone = finalSel.length > 0 && finalSel.every((b) => b.state === 'APPROVED');
  const vw = doc.profile.videoWeeks?.length ? doc.profile.videoWeeks : null;
  // only videos the outline plans count (a record kept for its work after a new outline does not block the step)
  const live = doc.outline ? liveVideoKeys(doc.outline.weeks) : null;
  const vids = doc.videos.filter((v) => (!vw || vw.includes(v.week)) && (!live || live.has(v.itemKey)));
  const videosDone = vids.filter((v) => v.steps.approve === 'DONE').length;
  const videosWaiting = vids.filter((v) => v.steps.check === 'WAITING' || v.steps.approve === 'WAITING').length;
  const vScope = vw ? ` (week${vw.length > 1 ? 's' : ''} ${vw.join(', ')})` : '';
  const finalApproved = finalSel.filter((b) => b.state === 'APPROVED').length;
  const finalMade = finalSel.filter((b) => b.markdown).length;
  const anyJob = (kind: string) => doc.jobs.some((j) => j.kind.startsWith(kind) && j.state === 'running');
  const sent = doc.decisions.some((d) => d.gate === 'review');
  const n = teach.length || 7;

  return {
    sources: srcOk ? { state: 'done', note: `${doc.sources.filter((s) => s.status === 'ready').length} files approved`, progress: 1 }
      : anyJob('scan') ? { state: 'progress', note: 'Reading your folders…', progress: 0.3 }
      : { state: 'action', note: doc.sources.length ? 'Waiting for your approval' : 'Add your folders', progress: 0.5 },
    blueprint: !srcOk ? { state: 'locked', note: 'Approve your references first', progress: 0, blockedBy: 'sources' }
      : anyJob('design') ? { state: 'progress', note: 'The assistant is drafting…', progress: 0.4 }
      : !design ? { state: 'action', note: 'Ready to draft', progress: 0 }
      : openChoices ? { state: 'action', note: `${openChoices} choice${openChoices > 1 ? 's' : ''} to make`, progress: 0.7 }
      : { state: 'done', note: `${design.competencies.length} competency areas`, progress: 1 },
    outline: !design || openChoices ? { state: 'locked', note: 'Finish the blueprint first', progress: 0, blockedBy: 'blueprint' }
      : anyJob('outline') ? { state: 'progress', note: 'The assistant is planning…', progress: 0.4 }
      : !doc.outline ? { state: 'action', note: 'Ready to plan', progress: 0 }
      : doc.outline.changes.length ? { state: 'progress', note: `${doc.outline.changes.length} change${doc.outline.changes.length > 1 ? 's' : ''} not approved`, progress: 0.8 }
      : { state: 'done', note: `${doc.outline.weeks.length} weeks, ${doc.outline.weeks.reduce((s, w) => s + w.items.length, 0)} items`, progress: 1 },
    approve: !doc.outline ? { state: 'locked', note: 'Plan the weeks first', progress: 0, blockedBy: 'outline' }
      : outlineApproved ? { state: 'done', note: `Version ${doc.outline.approved!.version} approved`, progress: 1 }
      : { state: 'action', note: doc.outline.approved ? 'Your changes need approval' : 'Waiting for your approval', progress: 0.5 },
    content: !doc.outline?.approved ? { state: 'locked', note: 'Approve the outline first', progress: 0, blockedBy: 'approve' }
      : contentDone === n ? { state: 'done', note: 'All weeks approved', progress: 1 }
      : { state: contentWaiting ? 'action' : 'progress', note: `${contentDone} of ${n} weeks approved${contentWaiting ? ' · one waits for you' : ''}`, progress: contentDone / n },
    video: !doc.outline?.approved ? { state: 'locked', note: 'Approve the outline first', progress: 0, blockedBy: 'approve' }
      : vids.length && videosDone === vids.length ? { state: 'done', note: `All ${vids.length} videos approved${vScope}`, progress: 1 }
      : { state: videosWaiting ? 'action' : 'progress', note: `${videosDone} of ${vids.length} approved${vScope}${videosWaiting ? ` · ${videosWaiting} wait for you` : ''}`, progress: vids.length ? videosDone / vids.length : 0 },
    assess: !doc.outline?.approved ? { state: 'locked', note: 'Approve the outline first', progress: 0, blockedBy: 'approve' }
      : quizDone === n && finalDone ? { state: 'done', note: 'Quizzes and final ready', progress: 1 }
      : { state: finalMade > finalApproved && quizDone === n ? 'action' : 'progress', note: `Quizzes ${quizDone} of ${n} · final ${finalMade < finalSel.length ? `${finalMade} of ${finalSel.length} parts created` : `${finalApproved} of ${finalSel.length} parts approved`}`, progress: (quizDone + finalApproved / Math.max(1, finalSel.length)) / (n + 1) },
    deliver: sent ? { state: 'done', note: 'Sent for quality review', progress: 1 }
      : !doc.outline?.approved ? { state: 'locked', note: 'Opens after the outline is approved', progress: 0, blockedBy: 'approve' }
      : { state: doc.exports ? 'progress' : 'todo', note: doc.exports ? 'Packages prepared' : 'Prepare packages any time', progress: doc.exports ? 0.5 : 0 },
  };
}

export function nextStep(doc: CourseDoc): StepText {
  const j = journey(doc);
  return STEPS.find((s) => j[s.id].state === 'action') ?? STEPS.find((s) => j[s.id].state === 'progress' || j[s.id].state === 'todo') ?? STEPS[STEPS.length - 1];
}
