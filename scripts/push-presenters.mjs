#!/usr/bin/env node
/**
 * Copy the studio files that are not in the code repository from this computer into the hosted copy's PRIVATE
 * storage bucket, so the hosted app can use them:
 *   - the prepared presenter clips (Prof. Arman, Hermawan Kartajaya; no lip-sync)  → library/presenters/
 *   - the built-in logos (ITS, MB ITS, PSPI-KP ITS, MarkPlus, partner strips) and the closing logo clip → library/assets/
 *
 * The clips show real people and the logos are other organisations' marks: they are never put in the code
 * repository, the container image or public/. They go only to the private bucket, from where the hosted server
 * copies them at start (server/storage.ts).
 *
 * Usage:  node scripts/push-presenters.mjs <path-to-a-file-with-the-bucket-keys>
 * The file holds lines like RACIKILMU_S3_BUCKET=..., RACIKILMU_S3_ENDPOINT=..., RACIKILMU_S3_ACCESS_KEY_ID=...,
 * RACIKILMU_S3_SECRET_ACCESS_KEY=... (a key with write access). Keep that file outside the repository.
 * The files are made by the local app first: run `npm run dev`, open a video in the studio once, and wait until
 * the presenters show (a few minutes the first time).
 */
import { readFileSync, readdirSync, statSync, createReadStream, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S3Client, ListObjectsV2Command, PutObjectCommand } from '@aws-sdk/client-s3';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2];
if (!file || !existsSync(file)) { console.error('Give the path of the file with the bucket keys: node scripts/push-presenters.mjs <file>'); process.exit(1); }
const env = {};
for (const line of readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) { const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/); if (m) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); }
const BUCKET = env.RACIKILMU_S3_BUCKET; const KEY = env.RACIKILMU_S3_ACCESS_KEY_ID; const SECRET = env.RACIKILMU_S3_SECRET_ACCESS_KEY;
const ENDPOINT = env.RACIKILMU_S3_ENDPOINT || undefined; const PREFIX = (env.RACIKILMU_S3_PREFIX || 'racikilmu/').replace(/^\/+/, '');
if (!BUCKET || !KEY || !SECRET) { console.error('The file needs RACIKILMU_S3_BUCKET, RACIKILMU_S3_ACCESS_KEY_ID and RACIKILMU_S3_SECRET_ACCESS_KEY.'); process.exit(1); }
const hide = (s) => String(s).split(KEY).join('***').split(SECRET).join('***');

const LIB = join(env.RACIKILMU_DATA || join(APP, 'server-data'), 'library');
const groups = [
  // only the prepared clips of the current recipe: <presenter>_<pose>_v2_loop.mp4, .png and .webm
  { what: 'presenter clip', sub: 'presenters', keep: /^(arman|hermawan)_[a-z_]+_v\d+(_loop\.mp4|\.png|\.webm)$/ },
  // web-sized logos made by the app (<id>.png) and the closing logo clip (outro.mp4); same rule as server/storage.ts
  { what: 'logo or closing clip', sub: 'assets', keep: /^([a-z0-9_]+\.png|outro\.mp4)$/ },
];
const todo = [];
for (const g of groups) {
  const dir = join(LIB, g.sub);
  const names = existsSync(dir) ? readdirSync(dir).filter((n) => g.keep.test(n)) : [];
  if (!names.length) console.log(`No ${g.what} files in ${dir}: start the local app and open a video in the studio once, so it prepares them.`);
  for (const n of names) todo.push({ abs: join(dir, n), rel: `library/${g.sub}/${n}` });
}
if (!todo.length) { console.error('Nothing to send.'); process.exit(1); }

const s3 = new S3Client({ region: env.RACIKILMU_S3_REGION || 'auto', endpoint: ENDPOINT, forcePathStyle: Boolean(ENDPOINT), credentials: { accessKeyId: KEY, secretAccessKey: SECRET }, requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' });
try {
  const have = new Map(); let token;
  do { const r = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: `${PREFIX}library/`, ContinuationToken: token })); for (const o of r.Contents ?? []) have.set(o.Key, o.Size); token = r.IsTruncated ? r.NextContinuationToken : undefined; } while (token);
  let sent = 0, kept = 0, bytes = 0;
  for (const { abs, rel } of todo) {
    const size = statSync(abs).size; const key = `${PREFIX}${rel}`;
    if (have.get(key) === size) { kept++; continue; }
    await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: createReadStream(abs), ContentLength: size }));
    sent++; bytes += size; console.log(`sent ${rel} (${(size / 1048576).toFixed(1)} MB)`);
  }
  console.log(`Done: ${sent} file(s) sent (${(bytes / 1048576).toFixed(1)} MB), ${kept} already in the bucket. The hosted app picks them up at its next start.`);
} catch (e) { console.error(`Could not reach the bucket: ${hide(e.message)}`); process.exit(1); }
