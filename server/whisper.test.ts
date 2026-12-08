import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findWhisper, heardWords } from './whisper.ts';

test('word timing is off when asked, in low-memory mode, or when whisper.cpp is not there', () => {
  assert.equal(findWhisper({ RACIKILMU_WHISPER: '0' }), null);
  assert.equal(findWhisper({ RACIKILMU_LOW_MEMORY: '1' }), null);
  assert.equal(findWhisper({ RACIKILMU_WHISPER_DIR: join(tmpdir(), 'no-whisper-here') }), null);
});

const tool = findWhisper({});
test('whisper.cpp hears the words of a clip and when each starts', { skip: !tool || process.platform !== 'win32' ? 'whisper.cpp or the Windows voice is not available' : false }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rk-whisper-test-'));
  try {
    const wav = join(dir, 'said.wav');
    execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile('${wav}'); $s.Speak('The company started with cash. After one month the money was gone.'); $s.Dispose()`]);
    assert.ok(existsSync(wav));
    const words = await heardWords(wav, tool!);
    const at = (w: string) => words.find((x) => x.text.toLowerCase().replace(/[^a-z]/g, '') === w)?.a;
    assert.ok(at('company') !== undefined && at('after') !== undefined, JSON.stringify(words));
    assert.ok(at('after')! > at('company')! + 0.8, 'the second sentence is heard later');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
