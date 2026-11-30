# QA report 7: worked examples with real cases and living scenes (2026-11-30)

**What changed (round 8).** Worked examples now:
- start from a **real case** found in the lecturer's own references, with every quote checked word for word;
- are drawn in the new **"Living 3D scene"** look, benchmarked on the Module 10/11 case simulations;
- never say "fictional".

See `.claude/skills/case-sim/SKILL.md` for how it works.

**How it was tested:**
- **No AI:** sample beats rendered with `scripts/casekit-preview.ts`, including every prop group and motion in `scripts/fixtures/casekit-sample.json`.
- **Live, two rounds:** on a **copy** of the Cybersecurity course (`5a7b206faf`), video V6A "Konsep Dasar Serangan Adversarial pada Model AI". The focus was "how real organisations tested their AI applications against adversarial attacks before launch".
- **Spend:** 4 AI text calls, US$0.0108 in total. The real course data was not changed.

## Live round 1: problems found

| # | Problem | Cause | Fix |
|---|---|---|---|
| 1 | The "cases" were an IMDA guideline and a list of recommendations | The definition of a case was too loose | A case is now a **named organisation and something that happened, with a result**. A guideline, standard or law by itself is dropped (`kind: guidance`) |
| 2 | The Assurance Pilot report (Changi, red-teaming) was never read | The video title is Indonesian and the report English, so no topic words matched. One risk guideline also took 4 of the 9 slots | 40% of the slots now go to the most case-like passages (names, numbers, "tested/deployed/launched…"). At most 2 passages per file |
| 3 | The same document was read twice | A PDF and its text extract, and one PDF under two file names | Same title, or the same words and pages, count once; the copy with page numbers wins |
| 4 | Source shown as `large-language-model-starter-kit-IMDA, part 4` | The file name was used | The document's printed title, only if it is really printed in the passage; else a readable file name. Page numbers come from the PDF |
| 5 | Evidence card showed "1 key risks" five times | The AI used 1 as a stand-in for categories | A chart made only of values ≤ 1 is dropped. With a real case, every value must be in a checked quote, also counting thousands, millions and billions |
| 6 | Ledger rows "1", "3" (counts the AI made up) | Numbers under 10 are not checked by the plan check | Ledger values must be in the checked quotes. "five" counts as 5. With fewer than 2 rows left, the ledger becomes "one fact, one source" from the checked facts |
| 7 | The camera stayed zoomed in and cut the world off | A move-in without an end time | It now ends by itself (30% of the beat later); at most 2 per scene, never overlapping |
| 8 | Sparse scenes: 7 props in one thin line, few motions | Layout and prompt | More than 5 props are laid in two lines, staggered. The prompt asks for 6-10 motions, at least 2 labels and 1 flow |

## Live round 2: result

- **Case found:** Synapxe's HealthHub chatbot, tested by AIDX Tech with benchmarking and adversarial red teaming.
  - Facts: 500 benchmark cases, 700 adversarial prompts, 14 red-teaming methods, multi-turn escalation.
  - Source: *Starter Kit for Testing LLM-Based Applications for Safety and Reliability*, p. 72.
  - **All 6 facts passed the word-for-word check.**
- **Second case:** Fourtitude and AIDX tested chatbots for sensitive topics in Singapore, Malaysia and Indonesia (p. 89).
- **Worked example:** 5 beats (evidence → what happens → the tempting mistake → ledger → your turn), 44-53 spoken words each.
- **Checks:** no "fictional" wording; every number found in the files; no codes.

**Fixed after round 2 (seen in the stills):**
- Missing beat titles: each now gets a default title.
- A long unit ("test cases") pushed beside the big number overflowed: units of more than 3 letters are left out, and numbers shrink to fit.
- The page fell off a long source name: the page is now always shown.
- A ✗ stamp floated over shattered pieces: the stamp now comes before the break and leaves with it.
- Camera move-ins went too close: they are softer now, especially beside the evidence card.

**Stills (session scratchpad):** `casebench/live/prev4/sheet.jpg` (live), `casebench/prev11` (sample).

## Open

- **The AI's "add one of these" suggestions come from its general knowledge and can be wrong**: one in round 2 was doubtful. The screens now say so and ask the lecturer to check them. No numbers are ever taken from them.
- **Courses whose references are only web links** (Module 6 has the books as links only) can't have a real case until an article or chapter is uploaded. The example becomes "Imagine…" and the plan check says what to add.
- **Scenes can't be edited by hand yet**: the lecturer changes the words, or removes the worked example and adds it again.
- **Not tested here:** the full video make (voice and render) of a scene worked example. The pages are captured on every frame because they move continuously, so making a video takes longer than with flat slides.
