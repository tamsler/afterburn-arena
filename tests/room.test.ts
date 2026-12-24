import { describe, expect, it } from 'vitest';
import { ORIGINAL } from '../src/looks';
import { MAX_MESSAGE, readMessage, type Choices, type Update } from '../src/lan/messages';
import { Room } from '../src/lan/room';
import { Bots } from '../src/bots/bots';
import { DT } from '../src/sim/constants';
import { createMatch, stepMatch } from '../src/sim/match';
import { neutralInput, type ControlInput } from '../src/sim/types';

const choices = (p: Partial<Choices> = {}): Choices => ({ look: ORIGINAL, minutes: 1, size: 'standard', ...p });
const controls = (p: Partial<ControlInput> = {}, presses = 0, held = false) => {
  const { jump: _, ...input } = { ...neutralInput(), ...p };
  return { input, presses, held };
};
const full = (blue = choices(), orange = choices()) => {
  const room = new Room(() => 7);
  room.join('blue-page', blue);
  room.join('orange-page', orange);
  return room;
};
/** Let time pass in steps like those of the server, and look at every update as a page would get it. */
function pass(room: Room, seconds: number, each: (u: Update) => boolean | void = () => {}): Update {
  let last!: Update;
  for (let t = 0; t < seconds; t += DT / 2) {
    const u = room.advance(DT / 2);
    if (!u) continue;
    last = JSON.parse(JSON.stringify(u)) as Update;
    if (each(last)) break;
  }
  return last;
}

describe('messages', () => {
  const join = { type: 'join', build: '1', id: 'abcdefgh', choices: choices() };
  const drive = { type: 'controls', ...controls({ throttle: 1 }, 3, true) };
  it('are read when they are valid', () => {
    expect(readMessage(JSON.stringify(join))).toEqual(join);
    expect(readMessage(JSON.stringify(drive))).toEqual(drive);
  });
  it('lose everything that is not part of them', () => {
    expect(readMessage(JSON.stringify({ ...drive, input: { ...drive.input, boostLeft: 100 }, team: 1 }))).toEqual(drive);
  });
  it.each<[string, unknown]>([
    ['nothing', null], ['a list', []], ['an unknown type', { type: 'score' }],
    ['too much throttle', { ...drive, input: { ...drive.input, throttle: 1.01 } }],
    ['a number as text', { ...drive, input: { ...drive.input, steer: '1' } }],
    ['a missing axis', { ...drive, input: { ...drive.input, roll: undefined } }],
    ['no controls', { ...drive, input: null }],
    ['a button that is not one', { ...drive, input: { ...drive.input, boost: 1 } }],
    ['part of a press', { ...drive, presses: 0.5 }], ['fewer presses than none', { ...drive, presses: -1 }],
    ['an endless number of presses', JSON.stringify(drive).replace('"presses":3', '"presses":1e999')],
    ['an unknown length', { ...join, choices: choices({ minutes: 1000 }) }],
    ['an unknown size', { ...join, choices: { ...choices(), size: 'constructor' } }],
    ['an unknown paint', { ...join, choices: choices({ look: { ...ORIGINAL, paint: 'gold' as never } }) }],
    ['no choices', { ...join, choices: undefined }], ['an id with markup', { ...join, id: '<b>abcdefgh' }],
  ])('are refused with %s', (_, message) => {
    expect(readMessage(typeof message === 'string' ? message : JSON.stringify(message))).toBeNull();
  });
  it('are refused when damaged or too large', () => {
    expect(readMessage('{"type":"controls"')).toBeNull();
    expect(readMessage(JSON.stringify({ ...drive, more: 'x'.repeat(MAX_MESSAGE) }))).toBeNull();
  });
});

it.each(['standard', 'large'] as const)('a match goes on identically from a state sent as JSON (%s)', (size) => {
  let sent = createMatch({ seed: 9, duration: 30, size });
  const kept = structuredClone(sent);
  const bots = new Bots(kept.cars.map((c) => ({ id: c.id, difficulty: 'ace' as const })), 9);
  const inputs = kept.cars.map(() => neutralInput());
  for (let i = 0; i < 120 * 40; i++) {
    bots.update(kept, inputs);
    stepMatch(kept, inputs);
    stepMatch(sent, inputs);
    if (i % 2) sent = JSON.parse(JSON.stringify(sent));
  }
  // JSON has no negative zero, which makes no difference to anything that is worked out from it.
  expect(sent).toEqual(JSON.parse(JSON.stringify(kept)));
});

describe('a room', () => {
  it('waits for the second player, and has no place for a third', () => {
    const room = new Room(() => 1);
    expect(room.join('blue-page', choices())).toBe(0);
    expect(pass(room, 3)).toMatchObject({ match: null, rate: 0, step: 0, here: [true, false] });
    expect(room.join('orange-page', choices())).toBe(1);
    const before = pass(room, 0.5);
    expect(before.match!.phase).toBe('countdown');
    expect(room.join('third-page', choices())).toBeNull();
    expect(pass(room, 0.1).step).toBeGreaterThan(before.step);
  });

  it('takes length and size from Blue, and each look from its player', () => {
    const blue = choices({ minutes: 3, size: 'large', look: { ...ORIGINAL, paint: 'teal' } });
    const orange = choices({ minutes: 10, look: { ...ORIGINAL, body: 'quill', paint: 'cobalt' } });
    const u = pass(full(blue, orange), 0.1);
    expect(u.match!.config).toMatchObject({ duration: 180, size: 'large', teamSize: 1, replays: false });
    // Cobalt would look like a car of the other team.
    expect(u.looks).toEqual([blue.look, { ...ORIGINAL, body: 'quill' }]);
  });

  it('plays from kickoff to result, and sends every event once and in order', () => {
    const room = full();
    const bots = new Bots([0, 1].map((id) => ({ id, difficulty: 'ace' as const })), 3);
    const inputs = [neutralInput(), neutralInput()];
    const presses = [0, 0];
    const was = [false, false];
    const seen: string[] = [];
    let step = 0;
    let slowest = 1;
    const end = pass(room, 900, (u) => {
      expect(u.step - step).toBeGreaterThanOrEqual(0);
      for (const e of u.events) { expect(e.step).toBeGreaterThan(step); expect(e.step).toBeLessThanOrEqual(u.step); seen.push(e.event.type); }
      step = u.step;
      if (u.match!.phase === 'goal') slowest = Math.min(slowest, u.rate);
      bots.update(u.match!, inputs);
      inputs.forEach(({ jump, ...input }, i) => {
        if (jump && !was[i]) presses[i]++;
        was[i] = jump;
        room.controls(i as 0 | 1, { input, presses: presses[i], held: jump });
      });
      return u.match!.phase === 'over';
    });
    expect(end.match!.phase).toBe('over');
    expect(end.rate).toBe(0);
    const goals = end.match!.score[0] + end.match!.score[1];
    expect(goals).toBeGreaterThan(0);
    expect(seen.filter((t) => t === 'goal')).toHaveLength(goals);
    expect(seen.filter((t) => t === 'over')).toHaveLength(1);
    expect(seen).not.toContain('replay');
    expect(slowest).toBeCloseTo(0.28);
    // Nothing moves after the result, but the pages still hear from the server.
    let more = 0;
    expect(pass(room, 3.5, () => { more++; }).step).toBe(end.step);
    expect(more).toBe(3);
  });

  it.each([0, 1] as const)('makes a tap of jump one jump, however short it was (seat %i)', (seat) => {
    const room = full();
    pass(room, 3.5);
    room.controls(seat, controls({}, 1, false));
    // The same count again is not another press.
    room.controls(seat, controls({}, 1, false));
    const jumps: number[] = [];
    pass(room, 1, (u) => { for (const { event } of u.events) if (event.type === 'jump') jumps.push(event.car); });
    expect(jumps).toEqual([seat]);
  });

  it('treats both seats alike', () => {
    const room = full();
    for (const seat of [0, 1] as const) room.controls(seat, controls({ throttle: 1, boost: true }));
    const { cars } = pass(room, 3.6).match!;
    expect(cars[0].vel.z).toBeGreaterThan(5);
    expect(cars[1].pos.x).toBeCloseTo(-cars[0].pos.x, 6);
    expect(cars[1].pos.z).toBeCloseTo(-cars[0].pos.z, 6);
  });
});
