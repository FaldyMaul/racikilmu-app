/** The common-word lists for `narration_level` (shared/wordlists/*.txt, one word per line); empty until they are installed. */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

let cache: Set<string> | null = null;
export function commonWords(): Set<string> {
  if (cache) return cache;
  const out = new Set<string>();
  for (const f of ['ngsl.txt', 'nawl.txt']) {
    const file = fileURLToPath(new URL(`../shared/wordlists/${f}`, import.meta.url));
    if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) { const w = line.trim().toLowerCase(); if (w && !w.startsWith('#')) out.add(w); }
  }
  // function words and numbers every speaker uses (the lists leave most of them out)
  for (const w of 'a an the and or but so if of to in on at by for with from as is are was were be been am do does did have has had will would can could may might must shall should not no yes this that these those it its he she they we you i me my your our their there here what which who how when where why than then also very more most much many some any all each every one two three four five six seven eight nine ten hundred thousand million billion percent rupiah zero eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday'.split(' ')) if (out.size) out.add(w);
  return (cache = out);
}
