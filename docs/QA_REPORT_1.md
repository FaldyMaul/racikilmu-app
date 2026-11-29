# QA report 1: Module 6 end to end (first pass)

**Date:** 29 Nov 2026 · **Course:** Startup Finance Intelligence (MODUL-06), id `4c1cde5967`
**Tester role:** dummy lecturer clicking through the app in headless Chrome at 1440×900, plus direct reads of the saved course file
**Build:** local backend (`server/`, Node 25) + Vite web app; LLM `deepseek/deepseek-v4.1-flash` via fal `openrouter/router`; images `openai/gpt-image-2.5/flare/text-to-image`; voice `fal-ai/minimax/speech-2.8-turbo`; avatar (LatentSync) switched off

## 1. What was run

| Step | Result |
|---|---|
| 1 References | Scanned the Module 6 folder: 13 readable files, 11 web links kept as “file needed” (never downloaded), 1 unreadable .xlsx (spreadsheet with app), 12 issues listed |
| 2 Blueprint | 6 competency areas, course and subject outcomes, 3 choices decided, accuracy rules |
| 3–4 Outline | 8 weeks, 67 items, approved as version 1 (one Bloom-level “check”, no blocking fixes) |
| 5 Materials | Weeks 1–7 written, checked, reviewed by the assistant and approved |
| 6 Videos | Week 1 only (as requested): V1A 4:29 and V1B 4:07, 1920×1080, English voice, Indonesian subtitles (.vtt/.srt); both waiting for final approval |
| 7 Assessment | 7 weekly quizzes approved; 4 final-assessment parts created (capstone 15, interview 5, case 5, enrichment 5 = 30) |
| 8 Deliver | Not finished: blocked by video approval and final-assessment approval, which is correct |
| Cost | 73 model calls, about US$0.14 for text; 17 slide images; 17 voice clips |

**Click-through:** 40 of 40 interaction checks passed (every step page, pop-ups, sheet tabs, coverage cells, video playback with subtitle track, slide editor, quiz explanation, deliver links, unknown-URL fallback, assistant answer). No console errors or exceptions. No page scrolls sideways.

## 2. Findings

Severity: **High** = wrong or misleading result / blocks a user · **Medium** = confusing or noisy · **Low** = polish.

### Content and data (backend)

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| B1 | High | Reading lists cite **“SUMBER (Google Drive)”** and name books that were never read (*Financial Intelligence*, Damodaran, *Venture Deals*). The SUMBER files are link indexes, not books. | 1.1 reference list; source S02 cited by 34 items | Index files that are mainly links become role “Link list”, not citeable. Only readable files may be cited. |
| B2 | High | Answer-key workbook **“(Kunci)”** is offered as a source and cited by 6 student items. | S17 cited 6× | Files named Kunci/Jawaban/Answer/Solution are “Lecturer only”: never cited in student text, not in the student package. |
| B3 | Medium | Generic file titles “about”, “README”, “Petunjuk” repeated, impossible to tell apart. | S15, S19–S21, S24 | Use the parent folder name, e.g. “Unit Economics Playground: README”. |
| B4 | Medium | Interactive-app item is added to **every** week 1–7 (the P&L app in weeks 2, 5, 6 where it does not fit). | outline app items | App item only when the week matches an app's topic; LLM chooses, empty is allowed. |
| B5 | Medium | Guided activities get all remaining time: **500–650 minutes** each. | weeks 1–7 | Cap activities at 240 min; leftover is reported as unused study time, not stuffed into one item. |
| B6 | Medium | Week 8 items are in English, all mapped to competency C1.1 with no outcomes. | outline week 8 | Labels in course language; competency and outcomes taken from the generated final parts. |
| B7 | Medium | Video titles start with redundant “Video A: / Video B:”. | V1A, V1B | Strip the prefix in the outline. |
| B8 | Medium | Some quizzes have 12 questions instead of 10. | weeks 2, 3, 5 | Keep exactly the requested number (10). |
| B9 | Medium | Assistant answered in English to an Indonesian question in an Indonesian course. | assistant log | Answer in the language of the question (default: course language). |
| B10 | Low | Sentence “Mahasiswa harus dapat …” (an accuracy-rule phrasing) copied into the student reading. | 1.1 | Prompt: rules are instructions, never quoted; content check flags it. |
| B11 | Low | Narration estimate uses 105 words/min; measured speech is ~117. | V1A 524 words / 4:29 | Use 115. |

### Screens and flow (frontend)

| # | Sev | Finding | Where | Fix |
|---|---|---|---|---|
| U1 | High | The floating **“Ask the assistant”** button covers the **Next** button in the step footer on every page. | all steps | Footer leaves room for the button; button moves up when the footer is visible. |
| U2 | High | Video step says **“0 of 14 approved”** although only week 1 is being made: the course can never look finished, and Step 8 stays blocked. | rail, overview, deliver | Course setting “Make videos for: all weeks / week 1 only (sample)”. Progress counts only the chosen weeks. |
| U3 | High | Step 7 reads “7 of 7 quizzes approved” but is not done: the real blocker (4 final parts not approved) is invisible. | rail, deliver | Note says “7 of 7 quizzes · final: 0 of 4 parts approved”. |
| U4 | Medium | Final assessment: status chip spills out of each card; “Create the missing parts” shows even when nothing is missing. | step 7 final | Status chip at the top of the card; button reads “Create again” when all exist. |
| U5 | Medium | Long lists of green “OK” checks take a full screen (quiz, materials) and push the real content down. | step 5, step 7 | Passed checks fold into one line of icons (“5 passed”); only problems are shown open. |
| U6 | Medium | Reading title shown twice (page title plus the same heading inside the text). | step 5 | Hide the first heading when it repeats the title. |
| U7 | Medium | Assistant chat: the context label runs into the question (“Week 1 materialsApa inti…”). | assistant | Show the context as a small tag above the message. |
| U8 | Low | Slide type shows raw machine words (“title”, “concept”). Question difficulty “easy/medium/hard” in lower case. | studio, quiz | “Title slide”, “Key idea”, … ; “Easy”, “Medium”, “Hard”. |
| U9 | Low | Weekly quiz weeks are a tall vertical list; materials use a horizontal week strip. Inconsistent. | step 7 | Same week strip as step 5. |
| U10 | Low | Item description box in the outline editor is too short for the text it holds. | step 3 sheet | Taller box. |

### What works well

- The step guide is clear: every page names its step, has “How this step works”, and a footer with Back/Next and what “done” means.
- Locks and gates are enforced by the server, not just hidden in the UI (week 2+ needs week 1 approved; quiz needs materials; points must add up).
- Links never get fetched; they show as “File needed” with an explanation.
- References are grouped by kind with icons; issues sit behind one tile instead of a long table.
- Video studio: one page shows the 6-step track, the player with subtitles, the action you need to take, and editable slides.
- Student package refuses to build if answer keys or lecturer notes leak (checked at export).

## 3. Plan for refinement 1

Fix B1–B11 and U1–U10, then look for the same class of error elsewhere (other places with machine words, other footers/overlays, other “progress” notes, other places citing link files), re-run the affected generation cheaply (outline items for week 8 and the reference lists are rebuilt without regenerating everything), and run the click-through again for QA report 2.
