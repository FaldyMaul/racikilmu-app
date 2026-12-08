# Common-word lists for the `narration_level` check

Installed on 8 December 2026, after the user's OK (pilot-feedback brief 03 §3.1):

- `ngsl.txt`: New General Service List 1.2 (Browne, Culligan, Phillips), from `NGSL_12_lemmatized_for_teaching.csv` at
  https://www.newgeneralservicelist.com/new-general-service-list , CC BY-SA 4.0. 8,507 words (headwords and their forms).
- `nawl.txt`: New Academic Word List 1.2 (Browne, Culligan, Phillips), from `NAWL_12_lemmatized_for_teaching.csv` at
  https://www.newgeneralservicelist.com/new-academic-word-list , CC BY-SA 4.0. 2,374 words.

Changed from the source: each line `headword,form,form…` is split into one lower-case word per line, and a header
names the source and licence. These two files are shared under CC BY-SA 4.0 like the originals; the notice is in
`docs/THIRD_PARTY_NOTICES.md`. With them, `narration_level` also checks that at most 3% of the narration's words are
outside the lists and the course term list, and lists those words for the lecturer.
