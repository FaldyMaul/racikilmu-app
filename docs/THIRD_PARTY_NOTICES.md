# Third-party notices

Content from other projects that is copied into this repository or ported into the app. Each entry names the
source, the version and the licence. Add an entry whenever content is copied or ported (pilot-feedback README,
rule 14).

## Agent skills in `.claude/skills/` (used by Claude Code sessions, not by the running app)

| Folder | Source | Version | Licence |
|---|---|---|---|
| `humanizer/` | [blader/humanizer](https://github.com/blader/humanizer) | commit `a32f24407364` (SKILL.md v4.0.0, 19 Nov 2026) | MIT, Copyright (c) 2025 Siqi Chen; full text in the folder |
| `verification-before-completion/`, `systematic-debugging/`, `test-driven-development/` | [obra/superpowers](https://github.com/obra/superpowers) `skills/` | commit `22f0b463e7a5` (3 Nov 2026) | MIT, Copyright (c) 2025 Jesse Vincent; full text in each folder |

The folders are copied unchanged; each has a `SOURCE.md` with the exact URL.

## Ported into the app

| Where in the app | Source | Licence |
|---|---|---|
| `shared/style.ts`: writing rules (`STYLE_ID`, `STYLE_EN`), pattern lists and checks, the four editing steps of the polish pass (`server/pipeline.ts` `polishItem`) (brief 01 §3.5) | [blader/humanizer](https://github.com/blader/humanizer) commit `a32f24407364` (patterns 1, 2, 6, 8, 12, 19, 22 and the working steps); [nothinx/naskah-id](https://github.com/nothinx/naskah-id) commit `e18d574c6b93` `references/pola-ai.md` (AI-01 to AI-19, calques, the "weak alone" rule); [RamaAditya49/tutur](https://github.com/RamaAditya49/tutur) commit `d8252ea22dea` `skills/tutur-humanizer/references/pattern-bank.md` (openers, vague importance, bureaucratic padding, calques) | MIT (each); full texts below |
| `shared/wordlists/ngsl.txt` and `nawl.txt` (brief 03 §3.1; downloaded 2026-12-08 after the user's OK): the common-word lists of the `narration_level` check | [New General Service List 1.2](https://www.newgeneralservicelist.com/new-general-service-list) (`NGSL_12_lemmatized_for_teaching.csv`) and [New Academic Word List 1.2](https://www.newgeneralservicelist.com/new-academic-word-list) (`NAWL_12_lemmatized_for_teaching.csv`), by Charles Browne, Brent Culligan and Joseph Phillips. Changed: each headword and its forms split into one lower-case word per line, with a source header | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); the two changed files are shared under the same licence |

The ported content is rewritten for this app (rules for the model in English with Indonesian examples written for
this course's teaching register, and regular expressions); no file is copied whole. The examples in `STYLE_ID` are
new, not taken from the sources. The sources say these patterns are signs, not proof, that a text is machine-made;
the app uses them so students can follow the text, not to hide that it is AI-assisted.

## Licence texts of the ported sources

### blader/humanizer

```
MIT License

Copyright (c) 2025 Siqi Chen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### nothinx/naskah-id (commit e18d574c6b93f407c5339abe03d52d2cfac75992)

```
MIT License

Copyright (c) 2026 nothinx

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

Pengecualian: isi folder contoh/korpus/ dilisensikan CC BY-SA 4.0 (lihat contoh/korpus/LICENSE).
```

### RamaAditya49/tutur (commit d8252ea22deacb76eacebde53f1cc36339a90865)

```
MIT License

Copyright (c) 2026 Rama Aditya

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
