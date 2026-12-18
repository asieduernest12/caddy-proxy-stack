#!/usr/bin/env node
/**
 * Regenerates the committed `.env.version` stamp from version.txt + git.
 *
 * TAG_* are canonical; APP_* (Laravel/Spring) and VITE_* (Vite) are aliases so
 * one stamp works for every app in the stack. Node built-ins only.
 *
 *   node scripts/write-env-version.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const FALLBACK_VERSION = '0.0.0-dev';
export const UNKNOWN_HASH = 'unknown';
export const ENV_VERSION_FILE = '.env.version';

/** The version in version.txt, or a stable fallback when it is missing/empty. */
export function readVersion(rootDir) {
  const file = join(rootDir, 'version.txt');
  if (!existsSync(file)) return FALLBACK_VERSION;
  return readFileSync(file, 'utf8').trim() || FALLBACK_VERSION;
}

/** One git value, or '' when git or the repository is unavailable. */
export function gitValue(rootDir, args) {
  try {
    return execFileSync('git', args, {
      cwd: rootDir,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    return '';
  }
}

/** The exact `.env.version` body for one stamp. */
export function buildEnvVersion({ version, hash, time }) {
  return [
    '#TAG_INFO',
    `TAG_HASH=${hash}`,
    `TAG_VERSION=${version}`,
    `TAG_TIME=${time}`,
    '',
    '',
    'APP_VERSION=$TAG_VERSION',
    'APP_TAG_HASH=$TAG_HASH',
    'APP_TAG_TIME=$TAG_TIME',
    'VITE_APP_VERSION=$TAG_VERSION',
    'VITE_TAG_HASH=$TAG_HASH',
    'VITE_TAG_TIME=$TAG_TIME',
    '',
  ].join('\n');
}

/** Builds the stamp; `git` and `now` are injectable so the fallbacks are testable. */
export function generateEnvVersion({ rootDir, now = new Date(), git = gitValue }) {
  const hash = git(rootDir, ['rev-parse', '--short', 'HEAD']) || UNKNOWN_HASH;
  const time = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  return buildEnvVersion({ version: readVersion(rootDir), hash, time });
}

/** Writes `.env.version` at the root and returns its content. */
export function writeEnvVersion({ rootDir, ...options }) {
  const content = generateEnvVersion({ rootDir, ...options });
  writeFileSync(join(rootDir, ENV_VERSION_FILE), content);
  return content;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(writeEnvVersion({ rootDir: process.cwd() }));
}
