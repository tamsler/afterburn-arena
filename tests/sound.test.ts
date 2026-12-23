import { describe, expect, it } from 'vitest';
import {
  clockTicks, crowdReaction, crowdThreat, cuesFor, enginePitch, Limits, MAX_SHOTS, place, slowLength, slowPitch,
} from '../src/audio/mix';
import { SHOWS, Show, type Step } from '../src/audio/shows';
import { ARENAS, type ArenaId } from '../src/arenas';
import { FEET, FLASHES, LAPS, SHOW, SWEEP, WHIP, WORD_END } from '../src/shows';
import { Bots } from '../src/bots/bots';
import { takeFrame } from '../src/replay/frame';
import { v3 } from '../src/sim/math';
import { createMatch, stepMatch } from '../src/sim/match';
import { neutralInput, type SimEvent } from '../src/sim/types';
import { input, playing } from './helpers';

describe('placing sounds', () => {
  // Looking along +Z, right is -X.
  const ear = { pos: v3(0, 1, 0), look: v3(0, 1, 1), up: v3(0, 1, 0) };

  it('puts them on the side where they happen', () => {
    expect(place(v3(-10, 1, 5), ear).pan).toBeGreaterThan(0.5);
    expect(place(v3(10, 1, 5), ear).pan).toBeLessThan(-0.5);
    expect(place(v3(0, 1, 20), ear).pan).toBeCloseTo(0);
    const turned = { ...ear, look: v3(0, 1, -1) };
    expect(place(v3(-10, 1, 5), turned).pan).toBeLessThan(-0.5);
  });

  it('makes them quieter with distance, without a jump close by', () => {
    const at = (z: number) => place(v3(0, 1, z), ear).gain;
    expect(at(3)).toBe(1);
    expect(at(20)).toBeLessThan(0.5);
    expect(at(90)).toBeLessThan(0.08);
    for (let z = 1; z < 100; z++) expect(at(z + 1)).toBeLessThanOrEqual(at(z));
    expect(Math.abs(place(v3(-0.1, 1, 0), ear).pan)).toBeLessThan(0.05);
  });
});

describe('engine and slow motion', () => {
  it('raises the engine with speed and throttle', () => {
    for (let v = 0; v < 23; v++) expect(enginePitch(v + 1, 0)).toBeGreaterThan(enginePitch(v, 0));
    expect(enginePitch(5, 1)).toBeGreaterThan(enginePitch(5, 0));
    expect(enginePitch(23, 1) / enginePitch(0, 0)).toBeGreaterThan(2);
  });

  it('lowers and stretches sounds when game time slows', () => {
    expect(slowPitch(1)).toBe(1);
    expect(slowLength(1)).toBe(1);
    expect(slowPitch(0.28)).toBeLessThan(0.6);
    expect(slowLength(0.28)).toBeGreaterThan(2);
  });
});

describe('boost', () => {
  it('stops in what the sound sees when the tank runs dry, though the key is still held', () => {
    const m = playing();
    m.cars[0].boost = 10;
    const held = m.cars.map((_, i) => input({ boost: i === 0 }));
    stepMatch(m, held);
    expect(takeFrame(m, 0).cars[0].boosting).toBe(true);
    for (let i = 0; i < 120 && m.cars[0].boost > 0; i++) stepMatch(m, held);
    stepMatch(m, held);
    expect(m.cars[0].boost).toBe(0);
    expect(takeFrame(m, 0).cars[0].boosting).toBe(false);
  });
});

describe('crowd', () => {
  const ball = (z: number, vz: number, active = true) => crowdThreat({ ball: { pos: v3(0, 1, z), vel: v3(0, 0, vz), rot: { x: 0, y: 0, z: 0, w: 1 }, active }, size: 'standard' });

  it('is moved by a ball near a goal, most of all when it is flying in', () => {
    expect(ball(0, 0)).toBeLessThan(0.05);
    expect(ball(38, 0)).toBeGreaterThan(ball(20, 0));
    expect(ball(38, 25)).toBeGreaterThan(0.8);
    expect(ball(38, -25)).toBeLessThan(0.4);
    expect(ball(-38, -25)).toBeCloseTo(ball(38, 25));
    expect(ball(50, 25, false)).toBe(0);
  });

  it('reacts most to goals, then to saves', () => {
    const pos = v3();
    const goal = crowdReaction({ type: 'goal', pos, info: { team: 0, scorer: 0, ownGoal: false, speed: 20 } });
    expect(goal).toBeGreaterThan(crowdReaction({ type: 'save', car: 0 }));
    expect(crowdReaction({ type: 'save', car: 0 })).toBeGreaterThan(0);
    expect(crowdReaction({ type: 'jump', car: 0, second: false, pos, normal: pos })).toBe(0);
  });
});

describe('clock', () => {
  it('ticks once for each of the last ten seconds', () => {
    let clock = 12;
    let ticks = 0;
    while (clock > 0) {
      const now = Math.max(0, clock - 1 / 60);
      if (clockTicks(clock, now)) ticks++;
      expect(clockTicks(now, now)).toBe(false);
      clock = now;
    }
    expect(ticks).toBe(10);
  });
});

describe('sounds for events', () => {
  it('gives every event that should be heard a sound, all through a bot match', () => {
    const silent = new Set(['kickoff', 'shot', 'save', 'replay']);
    const heard = new Set<string>();
    for (const seed of [3, 8]) {
      const m = createMatch({ teamSize: 2, duration: 45, seed });
      const bots = new Bots(m.cars.map((c) => ({ id: c.id, difficulty: 'ace' as const })), seed);
      const inputs = m.cars.map(() => neutralInput());
      const limits = new Limits<number>();
      for (let i = 0; i < 120 * 90 && m.phase !== 'over'; i++) {
        bots.update(m, inputs);
        for (const e of stepMatch(m, inputs)) {
          const cues = cuesFor(e, takeFrame(m, i / 120), true);
          // Rolling and settling touches are too gentle to hear.
          const faint = (e.type === 'bounce' && e.strength <= 2.5) || (e.type === 'land' && e.strength <= 1);
          expect(cues.length > 0, e.type).toBe(!silent.has(e.type) && !faint);
          for (const c of cues) {
            heard.add(c.name);
            expect(c.strength).toBeGreaterThanOrEqual(0);
            expect(c.strength).toBeLessThanOrEqual(1);
            if (limits.admit(`${c.name}:${c.car}`, c.strength, i / 120)) limits.add(i, c.strength, i / 120 + 2);
            expect(limits.count).toBeLessThanOrEqual(MAX_SHOTS);
          }
        }
      }
    }
    for (const name of ['hit', 'bounce', 'jump', 'dodge', 'land', 'bump', 'padSmall', 'padLarge', 'count', 'go', 'explosion', 'horn']) {
      expect([...heard]).toContain(name);
    }
  });

  it('tells turf from glass, and lets soil rain after an explosion at the ground', () => {
    const frame = takeFrame(playing(), 0);
    const names = (e: SimEvent, soil = 0, live = true) => cuesFor(e, frame, live, 0, soil).map((c) => c.name);
    const [floor, wall, curve] = [v3(0, 1, 0), v3(1, 0, 0), v3(0.5, 0.86, 0)];
    for (const [type, turf, glass] of [['bounce', 'bounce', 'bounceGlass'], ['land', 'land', 'landGlass']] as const) {
      const on = (normal: typeof floor, y = 0.3) => names({ type, car: 0, strength: 10, pos: v3(0, y, 0), normal });
      expect(on(floor)).toEqual([turf]);
      expect(on(wall)).toEqual([glass]);
      expect(on(curve)).toEqual([glass]);
      // The roof of a goal faces up as well.
      expect(on(floor, 6)).toEqual([glass]);
    }
    const demo: SimEvent = { type: 'demo', car: 1, by: 0, pos: v3(), vel: v3() };
    expect(names(demo)).toEqual(['demo']);
    expect(names(demo, 0.8)).toEqual(['demo', 'soil']);
    expect(cuesFor(demo, frame, true, 0, 0.8)[1].strength).toBe(0.8);
    const goal: SimEvent = { type: 'goal', info: { team: 0, scorer: 0, ownGoal: false, speed: 20 }, pos: v3() };
    expect(names(goal, 1)).toEqual(['explosion', 'soil', 'horn']);
    expect(names(goal, 1, false)).toEqual(['explosion', 'soil']);
  });

  it('leaves the sounds of the match itself out of replays', () => {
    const frame = takeFrame(playing(), 0);
    const names = (e: SimEvent, live: boolean) => cuesFor(e, frame, live).map((c) => c.name);
    const goal: SimEvent = { type: 'goal', pos: v3(), info: { team: 0, scorer: 0, ownGoal: false, speed: 20 } };
    expect(names(goal, true)).toEqual(['explosion', 'horn']);
    expect(names(goal, false)).toEqual(['explosion']);
    expect(names({ type: 'go' }, false)).toEqual([]);
    expect(names({ type: 'over', winner: 0 }, true)).toEqual(['win']);
    expect(names({ type: 'over', winner: 1 }, true)).toEqual(['loss']);
  });
});

describe('the show after a goal', () => {
  /** What begins when, for a show drawn at 60 frames per second of real time. */
  const heard = (arena: ArenaId, rate: number, seconds = 12) => {
    const show = new Show();
    show.start(arena);
    const out: (Step & { real: number })[] = [];
    for (let i = 1; i <= seconds * 60; i++) for (const s of show.advance(rate / 60)) out.push({ ...s, real: i / 60 });
    return out;
  };

  it('plays each step once, in order and in game time', () => {
    for (const arena of Object.keys(ARENAS) as ArenaId[]) {
      for (const rate of [1, 0.4]) {
        const steps = heard(arena, rate);
        expect(steps.length).toBeGreaterThan(2);
        expect(steps.map(({ real: _, ...s }) => s)).toEqual(SHOWS[arena]);
        for (const s of steps) {
          expect(s.real * rate).toBeGreaterThanOrEqual(s.at - 1e-9);
          expect(s.real * rate).toBeLessThan(s.at + rate / 60 + 1e-9);
        }
      }
    }
  });

  it('goes by the times of what is drawn', () => {
    const at = (arena: ArenaId, name: string) => SHOWS[arena].filter((s) => s.name === name).map((s) => s.at);
    // The gate is brightest at each full run of the light, and the word lights up at each full flash.
    at('neon', 'surge').forEach((t, i) => expect(t * LAPS).toBeCloseTo(i));
    for (const [i, t] of at('daylight', 'flash').entries()) { expect(t * FLASHES).toBeCloseTo(i + 1); expect(t).toBeLessThan(WORD_END); }
    expect(at('daylight', 'flap')[0]).toBe(WHIP);
    // The last tone comes when the light meets in the middle of the crown.
    const chimes = at('aurora', 'chime');
    expect(chimes.at(-1)).toBeCloseTo(SWEEP);
    expect(chimes).toContain(SWEEP * FEET);
    for (const steps of Object.values(SHOWS)) for (const s of steps) { expect(s.at).toBeLessThan(SHOW); expect(s.strength).toBeGreaterThan(0); expect(s.strength).toBeLessThanOrEqual(1); }
  });

  it('waits while no time passes, and is dropped when it is stopped', () => {
    const show = new Show();
    show.start('dunes');
    expect(show.advance(0.2).map((s) => s.name)).toEqual(['climb']);
    for (let i = 0; i < 100; i++) expect(show.advance(0)).toEqual([]);
    expect(show.advance(0.8).map((s) => s.name)).toEqual(['fire']);
    show.stop();
    expect(show.advance(10)).toEqual([]);
    // A second goal starts from the beginning.
    show.start('dunes');
    expect(show.advance(0.1).map((s) => s.name)).toEqual(['climb']);
  });
});

describe('limits', () => {
  it('drops quick repeats and gives way to louder sounds when full', () => {
    const l = new Limits<string>();
    expect(l.admit('hit:0', 0.5, 0)).toEqual([]);
    l.add('first', 0.5, 5);
    expect(l.admit('hit:0', 0.5, 0.02)).toBeNull();
    expect(l.admit('hit:1', 0.5, 0.02)).toEqual([]);
    for (let i = l.count; i < MAX_SHOTS; i++) l.add(`s${i}`, 0.6, 5);
    expect(l.admit('quiet', 0.4, 1)).toBeNull();
    expect(l.admit('loud', 0.9, 1)).toEqual(['first']);
    expect(l.count).toBe(MAX_SHOTS - 1);
    expect(l.admit('later', 0.1, 6)).toEqual([]);
    expect(l.count).toBe(0);
  });
  it('can end only some sounds', () => {
    const l = new Limits<string>();
    for (const name of ['click', 'horn', 'hit']) l.add(name, 0.5, 5);
    expect(l.clear((name) => name !== 'click')).toEqual(['horn', 'hit']);
    expect(l.count).toBe(1);
    expect(l.clear()).toEqual(['click']);
  });
});
