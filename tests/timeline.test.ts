import { describe, expect, it } from 'vitest';
import type { Update } from '../src/lan/messages';
import { DELAY, Timeline } from '../src/lan/timeline';
import { ORIGINAL } from '../src/looks';
import { DT, TICK_RATE } from '../src/sim/constants';
import { createMatch } from '../src/sim/match';
import { nextRandom } from '../src/sim/rng';
import type { MatchState, SimEvent } from '../src/sim/types';

type Playing = Update & { match: MatchState };
/** An update whose first car stands as many meters along as there were steps. */
const at = (step: number, { rate = 1, events = [] as SimEvent[], on = step, tick = step } = {}): Playing => {
  const match = createMatch();
  match.tick = tick;
  match.cars[0].pos.z = step / 10;
  return { type: 'update', step, rate, match, looks: [ORIGINAL, ORIGINAL], here: [true, true], paused: null, count: 0, again: [false, false], round: 1, events: events.map((event) => ({ step: on, event })) };
};
const go: SimEvent = { type: 'go' };
const FRAME = 1 / 60;
/** A timeline with a clock that only moves when a frame is drawn. */
const clocked = () => {
  const t = new Timeline();
  let now = 0;
  return { push: (u: Playing) => t.push(u, now), advance: (elapsed: number) => t.advance(now += elapsed) };
};

/**
 * Two computers: the server sends after every second step, and each update arrives in order but late by
 * `late()` seconds. Returns the moment drawn in each frame, in steps, and in which step each event was shown.
 */
function play(seconds: number, late: () => number, rateAt: (t: number) => number = () => 1) {
  const t = new Timeline();
  const frames: { step: number; blend: number; starved: boolean; server: number }[] = [];
  const shown: { step: number; at: number }[] = [];
  const mail: { at: number; update: Playing }[] = [];
  let server = 0;
  let sent = 0;
  let arrives = 0;
  let before = 1;
  for (let ms = 0; ms < seconds * 1000; ms++) {
    const now = ms / 1000;
    const rate = rateAt(now);
    server += rate * TICK_RATE / 1000;
    // As the room does it: at once when time slows down, and after each step as long as it does.
    const every = rate < 1 ? 1 : 2;
    while (sent + every <= server || rate < before) {
      const next = Math.min(sent + every, Math.floor(server));
      const events = next === sent || next % 10 ? [] : [go];
      sent = next;
      before = rate;
      arrives = Math.max(arrives, now + late());
      mail.push({ at: arrives, update: at(sent, { rate, events }) });
    }
    before = rate;
    while (mail.length && mail[0].at <= now) t.push(mail.shift()!.update, now);
    if (ms % 17 || t.empty) continue;
    const m = t.advance(now);
    const a = m.prev.time / DT;
    const b = m.next.time / DT;
    const step = a + (b - a) * m.blend;
    frames.push({ step, blend: m.blend, starved: a === b, server });
    for (const e of m.events) shown.push({ step: e.step, at: step });
  }
  return { frames, shown };
}

describe('the moment that is drawn', () => {
  const random = { rng: 5 };
  const slowed = (t: number) => (t > 2 && t < 2.75 ? 0.28 : 1);
  it.each<[string, () => number, (t: number) => number]>([
    ['on time', () => 0.002, () => 1],
    ['0 to 30 ms late', () => nextRandom(random) * 0.03, () => 1],
    ['0 to 30 ms late in slow motion', () => nextRandom(random) * 0.03, slowed],
  ])('moves on evenly with updates %s', (_, late, rateAt) => {
    const { frames, shown } = play(5, late, rateAt);
    const steady = frames.slice(30);
    expect(steady.filter((f) => f.starved)).toHaveLength(0);
    for (let i = 1; i < steady.length; i++) {
      const now = i * 0.017 + 30 * 0.017;
      // The rate changes a little earlier or later in the page than on the server.
      if (Math.abs(now - 2) < 0.1 || Math.abs(now - 2.75) < 0.1) continue;
      const even = 0.017 * TICK_RATE * rateAt(now);
      expect(steady[i].step - steady[i - 1].step).toBeGreaterThan(even * 0.6);
      expect(steady[i].step - steady[i - 1].step).toBeLessThan(even * 1.5);
    }
    // Every event is shown once, in the first frame that has reached its step.
    expect(new Set(shown.map((e) => e.step)).size).toBe(shown.length);
    for (const e of shown) { expect(e.at).toBeGreaterThanOrEqual(e.step - 1e-6); expect(e.at - e.step).toBeLessThan(3.2); }
    // And not further behind than it has to be.
    const behind = steady.map((f) => f.server - f.step);
    expect(Math.max(...behind)).toBeLessThan(DELAY + 5);
  });

  it('never runs backward, however uneven the network is', () => {
    const { frames } = play(8, () => (nextRandom(random) < 0.03 ? 0.2 : nextRandom(random) * 0.05));
    for (let i = 1; i < frames.length; i++) expect(frames[i].step).toBeGreaterThanOrEqual(frames[i - 1].step - 1e-6);
  });

  it('goes straight to the current one after a second without updates, and drops what was missed', () => {
    const t = clocked();
    for (let s = 2; s <= 60; s += 2) { t.push(at(s)); t.advance(FRAME); }
    for (let i = 0; i < 60; i++) t.advance(FRAME);
    // All that was held up arrives at once.
    for (let s = 62; s <= 180; s += 2) t.push(at(s, { events: [go] }));
    const m = t.advance(FRAME);
    expect(m).toMatchObject({ jumped: true, events: [] });
    expect(m.next.time / DT).toBeCloseTo(180);
  });

  it('is the current one when a hidden page is shown again, without old events', () => {
    const t = clocked();
    for (let s = 2; s <= 60; s += 2) { t.push(at(s)); t.advance(FRAME); }
    // Updates go on arriving while no frames are drawn.
    for (let s = 62; s <= 1260; s += 2) t.push(at(s, { events: [go] }));
    const m = t.advance(0.1);
    expect(m).toMatchObject({ jumped: true, events: [] });
    expect(m.next.time / DT).toBeCloseTo(1260);
    t.push(at(1262, { events: [go] }));
    let events = 0;
    for (let i = 0; i < 10; i++) { const n = t.advance(FRAME); events += n.events.length; expect(n.jumped).toBe(false); }
    expect(events).toBe(1);
  });

  it('is the last one while the match stands still, and goes on from there', () => {
    const t = clocked();
    for (let s = 2; s <= 60; s += 2) { t.push(at(s)); t.advance(FRAME); }
    t.push(at(61, { rate: 0, events: [go] }));
    let events = 0;
    for (let i = 0; i < 120; i++) { events += t.advance(FRAME).events.length; if (i % 60 === 30) t.push(at(61, { rate: 0 })); }
    expect(events).toBe(1);
    expect(t.advance(FRAME).next.time / DT).toBeCloseTo(61);
    const before = t.advance(FRAME);
    expect(before.jumped).toBe(false);
    for (let s = 62; s <= 90; s += 2) { t.push(at(s)); expect(t.advance(FRAME).jumped).toBe(false); }
    expect(t.advance(FRAME).next.time / DT).toBeGreaterThan(80);
  });

  it('does not show cars on their way to a kickoff', () => {
    const t = clocked();
    for (let s = 2; s <= 60; s += 2) { t.push(at(s, s === 52 ? { events: [{ type: 'kickoff' }], on: 51 } : {})); }
    t.push(at(62));
    for (let i = 0; i < 40; i++) {
      const m = t.advance(FRAME / 4);
      if (m.next.time / DT === 52) expect([0, 1]).toContain(m.blend);
    }
  });
});
