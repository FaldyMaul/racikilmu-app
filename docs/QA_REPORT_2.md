# QA report 2: Module 6 after refinement 1

**Date:** 29 Nov 2026 · **Course:** Startup Finance Intelligence (MODUL-06), id `4c1cde5967`
**Tester role:** dummy lecturer in headless Chrome (1440×900) + reads of the saved course file
**Compared with:** `QA_REPORT_1.md`

## 1. What was re-run after refinement 1

| Action | Result |
|---|---|
| Scan the references again | 25 entries; SUMBER index files now “Link lists (not quoted)”; answer key **Lecturer only**; empty folder “M6 - Unit Economics Playground” reported; readable titles (“M6 - Financing Decision Notebook: README”) |
| Repair the outline (new `/repair` step, recorded as an outline change) | “Video A/B:” prefixes gone; interactive apps kept only in week 2 (P&L workbook) and week 7 (NPV/IRR notebook); activities 240 min max; week 8 in Indonesian; only citeable sources referenced |
| Approve outline version 2 | Approved; 62 items |
| Rewrite weeks 1–7 | All checks pass; reading lists cite only the curriculum document and the actual app files; no “Mahasiswa harus dapat” |
| Rewrite one item (new **Rewrite** button) | Week 7 reading was 734 words → 957 words, checks pass |
| Quizzes 1–7 | Exactly 10 questions each, keys spread A–D, approved |
| Final parts recreated one by one (new **Create again**) | Each part now has 3 outcomes; week-8 items take them over |
| Video scope | Course set to “Week 1 only (sample)”: step 6 reads “0 of 2 approved (week 1) · 2 wait for you” |
| Cost so far | 131 model calls, US$0.24 in total; images and voice unchanged (17 + 17) |

**Click-through:** 57 of 58 checks passed, no console errors, no sideways scrolling. The assistant button no longer overlaps the Next button (measured, not eyeballed).

## 2. Status of QA-1 findings

| # | Status | Note |
|---|---|---|
| B1 link files cited | Fixed | role “Link list”, never cited; the writer is told the books inside were not read |
| B2 answer key cited | Fixed | “Lecturer only”, excluded from writing and from source pickers |
| B3 generic titles | Fixed | folder name added |
| B4 app every week | Fixed | the planner chooses an app per week or none; repaired course keeps weeks 2 and 7 |
| B5 600-minute activities | Fixed | item ranges enforced; unused time is shown as independent study |
| B6 week 8 English, no outcomes | Fixed | Indonesian titles; outcomes and competencies come from the final parts |
| B7 “Video A:” prefix | Fixed | |
| B8 12 questions | Fixed | always 10 |
| B9 assistant in English | Fixed | answers in the question's language |
| B10 rule copied | Fixed | prompt + automatic check |
| B11 narration speed | Fixed | 115 words/min |
| U1 button covers Next | Fixed | |
| U2 “0 of 14 videos” | Fixed | per-course “which videos now” setting |
| U3 step 7 hides final | Fixed | “Quizzes 7 of 7 · final 0 of 4 parts approved” |
| U4 final cards | Fixed | status at top, “Create again” per part, no false “missing parts” |
| U5 green check walls | Fixed | passed checks fold into one line |
| U6 double title | Fixed | |
| U7 chat label run-on | Fixed | |
| U8 raw words | Fixed | “Key idea”, “Easy” … |
| U9 quiz week list | Fixed | same week strip as step 5 |
| U10 short description box | Fixed | |

Similar errors found while fixing (fixed in the same round):

- **Week approval ignored “Fix this” checks** (quizzes already blocked it). Weeks now recompute checks on approval and refuse while a “Fix” remains; a **Check again** button was added.
- The new “ends properly” check flagged items that end with a reference list. It now only flags a last line of running prose.
- The new “copied rule” check flagged a correct statement of the regulation itself. It now looks only for leaked writer instructions.
- Storyboard prompt: slide titles followed the Indonesian video title while bullets were English. All slide text is now English (applies to new storyboards).

## 3. New findings (pass 2)

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| R1 | High | Link-list files disappeared from the References page: the page groups files by kind and the new kind was not in its list, so they were hidden, not just uncited. | click-through check failed | Group order includes link lists; unknown kinds fall into “Other”. |
| R2 | Medium | Assistant on the materials page says it has no data on reading time, although the outline says 180 min. The page's context (“week 1 materials”) is not passed to the assistant. | chat reply | Week, quiz and final pages pass the week's items, minutes, outcomes and checks. |
| R3 | Medium | Step 7 “To finish” says “the final assessment is created”, but the step needs the parts **approved**. | footer text | Text says approved. |
| R4 | Medium | Changing final parts or points after the outline is approved changes week 8 without recording an outline change. | week-8 items vs. approval snapshot | Part or point changes are recorded and need re-approval; filling in outcomes after generation is not an outline change. |
| R5 | Low | With the assistant open, the week strip and the item strip cut off weeks 7–8 with no scroll cue. | screenshot | Strips scroll horizontally with a fade edge. |
| R6 | Low | Week-8 main competency is the first area of each part (C1.1 for three parts). | course file | Main competency = the first area the part assesses that is not already the main one of another part. |

Open decisions for the lecturer (not defects):

- Each week uses ~600 of its 1,020-minute budget. The rest shows as independent study. Either keep that, or lower the weekly budget in the course setup.
- V1A and V1B were made before the storyboard language fix: their slide titles are Indonesian on English slides. Redo the storyboard and slides only if you want them consistent (about 17 new images).
- Both week-1 videos and all four final parts still wait for your approval; the course cannot be sent for quality review until they are approved. Approval is not inferred by the tool.

## 4. Refinement 2: what changed and how it was verified

| # | Status | What was done |
|---|---|---|
| R1 | Fixed | References page shows every kind; link lists appear as their own group; unknown kinds fall into “Other” |
| R2 | Fixed | Materials, quiz and final pages give the assistant that week's items, minutes, checks and quiz. Re-test: “Berapa lama mahasiswa membaca bacaan pekan ini?” → “180 menit … ditambah 30 menit untuk glosarium” (in Indonesian) |
| R3 | Fixed | Step 7 “To finish”: “All weekly quizzes and every final-assessment part are approved”; how-to adds the approve step |
| R4 | Fixed | Switching a part or changing points after approval is recorded as an outline change (“Final assessment: Capstone project set to 10 points”) and needs re-approval |
| R5 | Fixed | Week strip and item strip scroll with a fade edge |
| R6 | Fixed | Week-8 main competencies are now distinct (C1.1, C1.2, C1.3, C2.1) |

Similar error found while fixing R4: **Undo** restored week 8 but left the final part at the old points (part 10, week 8 15). Undo now restores the parts from week 8 too. Re-tested: change → undo → part and week 8 both 15.

The R4 test left one recorded change (capstone 10 → 15, back to its earlier value). It was approved as outline **version 3** as part of the test run.

**Final verification:** full build passes (web + server typecheck, production bundle); click-through 58 of 58 checks, no console errors; packages prepared (student 54 files, lecturer 44, production 3). A scan of the student zip found no lecturer notes (“Catatan untuk dosen”), no answer keys and no reference to the answer workbook.

## 5. Still open

- Lecturer decisions listed in section 3 (study-time budget, optional redo of the week-1 video slides).
- Approvals that only the lecturer can give: V1A, V1B and the four final-assessment parts. Until then step 8 cannot send the course for quality review.
- Not covered by this QA: accessibility audit with a screen reader, a phone-width layout pass, and an academic review of the generated content. Automatic checks are technical evidence only.
