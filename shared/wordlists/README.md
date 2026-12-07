# Common-word lists for the `narration_level` check

Not installed yet. The check needs two plain-text files here, one word per line (lower case):

- `ngsl.txt`: New General Service List (Browne, Culligan, Phillips), https://www.newgeneralservicelist.com/ , CC BY-SA 4.0
- `nawl.txt`: New Academic Word List (Browne, Culligan, Phillips), https://www.newgeneralservicelist.com/new-academic-word-list , CC BY-SA 4.0

Until they are here, the check still looks at sentence length, the hard-word table and idioms, and says that the
vocabulary share was not checked. Downloading them needs the user's OK (pilot-feedback brief 03 §3.1). When they are
added, put their licence notice and source URL in `docs/THIRD_PARTY_NOTICES.md`.
