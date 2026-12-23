import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { notes } from '../scripts/notes';
import { COMMIT, NOTES_URL, VERSION } from '../src/version';

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

describe('version', () => {
  it('is the one in package.json, in three parts', () => {
    expect(VERSION).toBe(JSON.parse(read('package.json')).version);
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(NOTES_URL.endsWith(`/v${VERSION}`)).toBe(true);
    // Without Git, for example in a downloaded archive, there is no commit to name.
    expect(COMMIT).toMatch(existsSync(new URL('../.git', import.meta.url)) ? /^[0-9a-f]{7,}$/ : /^$/);
  });

  // The release on GitHub is made from this text, after the site is already live.
  it('has an entry in CHANGELOG.md', () => {
    expect(notes(read('CHANGELOG.md'), VERSION)).toBeTruthy();
  });
});

describe('release notes', () => {
  const log = '# What is new\n\nIntro.\n\n## 1.10.0\n\n- Ten\n\n### More\n\n- Eleven\n\n## 1.1.0\n\n- One\n\n## 1.0.0\n';
  it('are the section of that version alone', () => {
    expect(notes(log, '1.10.0')).toBe('- Ten\n\n### More\n\n- Eleven');
    expect(notes(log, '1.1.0')).toBe('- One');
  });
  it('are missing for an unknown version and an empty section', () => {
    expect(notes(log, '1.1')).toBeNull();
    expect(notes(log, '2.0.0')).toBeNull();
    expect(notes(log, '1.0.0')).toBeNull();
    expect(notes('## 1.0.0', '1.0.0')).toBeNull();
  });
});
