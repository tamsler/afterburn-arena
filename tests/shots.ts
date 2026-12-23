import { expect, it } from 'vitest';
import { Bots } from '../src/bots/bots';
import { practiceMatch } from '../src/practice/practice';
import { PACKS, type PackId, type Shot } from '../src/practice/shots';
import { setUpShot, Training } from '../src/practice/training';
import { FIELDS, surface } from '../src/sim/arena';
import { BALL } from '../src/sim/constants';
import { dist } from '../src/sim/math';
import { stepMatch } from '../src/sim/match';
import { neutralInput } from '../src/sim/types';

/** Whose goal the ball ends up in when nobody touches it, and after how many seconds. */
function untouched(shot: Shot): { scoredBy: number | null; at: number } {
  const m = practiceMatch('standard');
  setUpShot(m, shot);
  for (let i = 1; i <= 120 * (shot.limit + 3); i++) {
    for (const e of stepMatch(m, [neutralInput()])) if (e.type === 'goal') return { scoredBy: e.info.team, at: i / 120 };
  }
  return { scoredBy: null, at: Infinity };
}

/** Let an Ace bot have one try. Without `jumps` it has to stay on its wheels. */
function aceMakes(id: PackId, index: number, seed: number, jumps = true): boolean {
  const t = new Training(id);
  while (t.index < index) t.secondary();
  const bots = new Bots([{ id: 0, difficulty: 'ace' }], seed);
  const inputs = [neutralInput()];
  let first = true;
  for (let i = 0; i < 120 * 20; i++) {
    bots.update(t.match, inputs);
    if (!jumps) inputs[0].jump = false;
    for (const e of t.step(inputs[0])) {
      if (e.type === 'hit' && first) { first = false; if (t.pack.kind === 'aerial') expect(t.match.cars[0].grounded).toBe(false); }
      if (e.type === 'made') return true;
      if (e.type === 'missed') return false;
    }
  }
  return false;
}

/** Each pack has its own test file, so that they run side by side. */
export function checkPack(id: PackId): void {
  const pack = PACKS[id];
  it('has 8 shots with different names', () => {
    expect(new Set(pack.shots.map((s) => s.name)).size).toBe(8);
  });
  it.each(pack.shots.map((s, i) => [s.name, i] as const))('%s is fair and possible', (_, i) => {
    const shot = pack.shots[i];
    const m = practiceMatch('standard');
    setUpShot(m, shot);
    const room = (p: { x: number; y: number; z: number }) => FIELDS.standard.sample(p.x, p.y, p.z, surface()).d;
    expect(room(m.ball.pos)).toBeGreaterThan(BALL.radius - 0.01);
    expect(room(m.cars[0].pos)).toBeGreaterThan(0.2);
    expect(dist(m.ball.pos, m.cars[0].pos)).toBeGreaterThan(5);

    const alone = untouched(shot);
    if (pack.kind === 'save') {
      expect(alone.scoredBy).toBe(1);
      expect(alone.at).toBeLessThan(shot.limit);
    } else {
      expect(alone.scoredBy).toBeNull();
    }
    let made = 0;
    for (let seed = 1; seed <= 10; seed++) if (aceMakes(id, i, seed)) made++;
    expect(made).toBeGreaterThanOrEqual(5);
    if (pack.kind === 'aerial') for (let seed = 1; seed <= 5; seed++) expect(aceMakes(id, i, seed, false)).toBe(false);
  });
}
