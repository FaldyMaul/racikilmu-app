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

## Ported into the app (to be filled in by the briefs that do it)

| Where in the app | Source | Licence |
|---|---|---|
| `shared/style.ts` pattern rules and checks (brief 01 §3.5) | blader/humanizer; [nothinx/naskah-id](https://github.com/nothinx/naskah-id) `references/pola-ai.md`; [RamaAditya49/tutur](https://github.com/RamaAditya49/tutur) `skills/tutur-humanizer/references/pattern-bank.md` | MIT (each) |
| `shared/wordlists/` (brief 03 §3.1, after the user's OK to download) | [New General Service List and New Academic Word List](https://www.newgeneralservicelist.com/) | CC BY-SA 4.0 |
