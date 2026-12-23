/**
 * Prints what CHANGELOG.md says about a version, for its release on GitHub:
 *
 *   node scripts/notes.ts 1.0.0
 */
import { readFileSync } from 'node:fs';

/** The text below the heading of a version, or null if the version has none. */
export function notes(changelog: string, version: string): string | null {
  const sections = changelog.split(/^## /m).slice(1);
  const found = sections.find((s) => s.split('\n', 1)[0].trim() === version);
  return found?.split('\n').slice(1).join('\n').trim() || null;
}

if (import.meta.main) {
  const text = notes(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'), process.argv[2]);
  if (!text) {
    console.error(`CHANGELOG.md has no entry for ${process.argv[2]}.`);
    process.exit(1);
  }
  console.log(text);
}
