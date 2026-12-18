import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  FALLBACK_VERSION,
  UNKNOWN_HASH,
  buildEnvVersion,
  generateEnvVersion,
  gitValue,
  readVersion,
} from './write-env-version.mjs';

const root = () => mkdtempSync(join(tmpdir(), 'env-version-'));

test('reads version.txt', () => {
  const dir = root();
  writeFileSync(join(dir, 'version.txt'), '1.2.3-4\n');
  assert.equal(readVersion(dir), '1.2.3-4');
});

test('falls back when version.txt is missing or empty', () => {
  const dir = root();
  assert.equal(readVersion(dir), FALLBACK_VERSION);
  writeFileSync(join(dir, 'version.txt'), '  \n');
  assert.equal(readVersion(dir), FALLBACK_VERSION);
});

test('gitValue returns empty outside a repository', () => {
  assert.equal(gitValue(root(), ['rev-parse', '--short', 'HEAD']), '');
});

test('stamp has canonical and alias keys', () => {
  const body = buildEnvVersion({
    version: '1.2.3',
    hash: 'abc1234',
    time: '2026-01-02T03:04:05Z',
  });
  assert.match(body, /^#TAG_INFO/);
  assert.match(body, /^TAG_HASH=abc1234$/m);
  assert.match(body, /^TAG_VERSION=1\.2\.3$/m);
  assert.match(body, /^APP_VERSION=\$TAG_VERSION$/m);
  assert.match(body, /^VITE_APP_VERSION=\$TAG_VERSION$/m);
});

test('generate falls back without git metadata', () => {
  const dir = root();
  writeFileSync(join(dir, 'version.txt'), '9.9.9\n');
  const body = generateEnvVersion({
    rootDir: dir,
    git: () => '',
    now: new Date('2026-01-02T03:04:05.678Z'),
  });
  assert.match(body, new RegExp(`^TAG_HASH=${UNKNOWN_HASH}$`, 'm'));
  assert.match(body, /^TAG_VERSION=9\.9\.9$/m);
  assert.match(body, /^TAG_TIME=2026-01-02T03:04:05Z$/m);
});
