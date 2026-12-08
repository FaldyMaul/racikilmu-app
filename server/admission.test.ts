/** Step 1 reference categories (8 December 2026, before Module 12): a category the lecturer chose survives reading a local
 * folder again, and internal "_" folders (old versions, developer files) are left out and listed. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CourseDoc } from '../shared/course.ts';
import { citeable } from '../shared/course.ts';
import { hintKey, internalFolder, scanSources, setCategory } from './admission.ts';
import { courseDir } from './store.ts';

const TEXT = 'Prediksi menjadi murah, pertimbangan tetap milik pemilik usaha. '.repeat(30);

function refs(): string {
  const root = mkdtempSync(join(tmpdir(), 'refs-'));
  mkdirSync(join(root, '01 - Referensi', 'Regulasi'), { recursive: true });
  writeFileSync(join(root, '01 - Referensi', 'Regulasi', 'SE Menkominfo 9 2023.txt'), TEXT);
  mkdirSync(join(root, '01 - Referensi', 'Core Books'), { recursive: true });
  writeFileSync(join(root, '01 - Referensi', 'Core Books', 'Prediction Machines.txt'), TEXT);
  mkdirSync(join(root, '04 - Interaktif', 'M12 - Kanvas AI', 'wireframe', '_arsip'), { recursive: true });
  writeFileSync(join(root, '04 - Interaktif', 'M12 - Kanvas AI', 'wireframe', 'index.html'), `<html><body><button>Mulai</button>${TEXT}</body></html>`);
  writeFileSync(join(root, '04 - Interaktif', 'M12 - Kanvas AI', 'about.md'), `# About\n${TEXT}`);
  writeFileSync(join(root, '04 - Interaktif', 'M12 - Kanvas AI', 'wireframe', '_arsip', 'Kanvas AI - v1.html'), `<html><body><button>Lama</button>${TEXT}</body></html>`);
  mkdirSync(join(root, '04 - Interaktif', '_referensi-bersama'), { recursive: true });
  writeFileSync(join(root, '04 - Interaktif', '_referensi-bersama', 'm11-package.json'), '{"name":"m11"}');
  return root;
}

test('a category chosen for a file in a local folder is kept when the folder is read again', async () => {
  const root = refs();
  const doc = { id: 'scratch-admission-test-1', title: 'T', roots: [root], sources: [], gaps: [] } as unknown as CourseDoc;
  await scanSources(doc);
  const reg = doc.sources.find((s) => s.title === 'SE Menkominfo 9 2023')!;
  assert.equal(reg.role, 'book', 'the guess from the folder name');
  setCategory(doc, reg.id, 'article');
  const key = hintKey(doc, root, join('01 - Referensi', 'Regulasi', 'SE Menkominfo 9 2023.txt'));
  assert.equal(doc.roleHints?.[key], 'article');
  assert.ok(!key.includes('\\'), 'stored with "/"');
  await scanSources(doc);
  const again = doc.sources.find((s) => s.title === 'SE Menkominfo 9 2023')!;
  assert.equal(again.role, 'article', 'the lecturer\'s choice, not the guess');
  assert.equal(again.roleSet, true);
  // an answer key stays lecturer-only after reading again, and is never citeable
  const book = doc.sources.find((s) => s.title === 'Prediction Machines')!;
  setCategory(doc, book.id, 'answer_key');
  await scanSources(doc);
  const key2 = doc.sources.find((s) => s.title === 'Prediction Machines')!;
  assert.equal(key2.lecturerOnly, true);
  assert.equal(key2.role, 'notes');
  assert.equal(citeable(key2), false);
  rmSync(courseDir(doc.id), { recursive: true, force: true }); rmSync(root, { recursive: true, force: true });
});

test('uploaded files keep their category under the path inside the uploads, as before', () => {
  const doc = { uploadRoot: 'D:/data/courses/x/references' } as Pick<CourseDoc, 'uploadRoot'>;
  assert.equal(hintKey(doc, 'D:/data/courses/x/references', 'Buku\\a.pdf'), 'Buku/a.pdf');
  assert.equal(hintKey(doc, 'D:\\refs', 'Buku\\a.pdf'), 'D:/refs/Buku/a.pdf');
});

test('folders starting with "_" (old versions, developer files) are left out and listed', async () => {
  assert.ok(internalFolder('_arsip') && internalFolder('_referensi-bersama') && internalFolder('_to_delete'));
  assert.ok(!internalFolder('wireframe') && !internalFolder('__pycache__'));
  const root = refs();
  const doc = { id: 'scratch-admission-test-2', title: 'T', roots: [root], sources: [], gaps: [] } as unknown as CourseDoc;
  await scanSources(doc);
  const titles = doc.sources.map((s) => s.title);
  assert.ok(titles.some((t) => t.endsWith('index')), `the approved wireframe is read: ${titles.join(', ')}`);
  assert.equal(doc.sources.find((s) => s.title.endsWith('index'))!.role, 'app', 'an app\'s index.html is the app, not notes');
  assert.equal(doc.sources.find((s) => s.title.endsWith('about'))!.role, 'notes', 'an app\'s about.md stays notes');
  assert.ok(!titles.some((t) => /v1|m11-package/.test(t)), `old versions and developer files are not read: ${titles.join(', ')}`);
  const left = doc.gaps.filter((g) => g.title.startsWith('Folder left out:')).map((g) => g.title).sort();
  assert.deepEqual(left, ['Folder left out: _arsip', 'Folder left out: _referensi-bersama']);
  rmSync(courseDir(doc.id), { recursive: true, force: true }); rmSync(root, { recursive: true, force: true });
});
