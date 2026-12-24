import { FIELDS } from './arena';
import { ballInGoal, ballIsDown, createBall, predictBall, stepBall } from './ball';
import { createCar, limitCar, placeCar, updateCar } from './car';
import { BOOST, DEMO, DT, MATCH } from './constants';
import { carArena, carBall, carCar } from './contacts';
import { addTo, clone, dist, norm, sub, v3 } from './math';
import { createPads } from './pads';
import { nextRandom } from './rng';
import { SIZES } from './sizes';
import {
  attackDir, neutralInput, other, type CarState, type ControlInput, type MatchConfig, type MatchState,
  type SimEvent, type Team,
} from './types';

/** Kickoff spots for blue as [x, z], as far from the ball in every size of arena. Orange uses the same spots turned by 180 degrees. */
const KICKOFFS: [number, number][] = [[-19, -26], [19, -26], [-3.5, -38], [3.5, -38], [0, -44]];

export function createMatch(config: Partial<MatchConfig> = {}): MatchState {
  const full: MatchConfig = { teamSize: 1, duration: MATCH.duration, replays: false, seed: 1, size: 'standard', practice: false, unlimitedBoost: false, ...config };
  const cars: CarState[] = [];
  for (const team of (full.practice ? [0] : [0, 1]) as Team[]) {
    for (let i = 0; i < full.teamSize; i++) cars.push(createCar(cars.length, team));
  }
  const m: MatchState = {
    config: full, tick: 0, rng: full.seed | 0, phase: 'countdown', timer: MATCH.countdown,
    clock: full.duration, overtime: false, score: [0, 0], cars, ball: createBall(), pads: createPads(full.size),
    stats: cars.map(() => ({ goals: 0, shots: 0, saves: 0, demos: 0 })),
    lastTouch: [null, null], lastTouchTeam: null, duel: false, threat: null, shooter: null, lastGoal: null, winner: null,
  };
  setKickoff(m);
  if (full.practice) { m.phase = 'play'; m.timer = 0; m.duel = false; }
  return m;
}

function setKickoff(m: MatchState): void {
  m.ball = createBall();
  for (const p of m.pads) p.cooldown = 0;
  m.lastTouch = [null, null];
  m.lastTouchTeam = null;
  m.duel = true;
  m.threat = null;
  m.shooter = null;
  const spots = KICKOFFS.map((spot) => ({ spot, key: nextRandom(m) })).sort((a, b) => a.key - b.key);
  const used = [0, 0];
  for (const c of m.cars) {
    const [x, z] = spots[used[c.team]++].spot;
    const side = attackDir(c.team);
    placeCar(c, x * side, z * side, Math.atan2(-x * side, -z * side), BOOST.kickoff);
  }
}

function startCountdown(m: MatchState, events: SimEvent[]): void {
  setKickoff(m);
  m.phase = 'countdown';
  m.timer = MATCH.countdown;
  events.push({ type: 'kickoff' });
}

function finish(m: MatchState, events: SimEvent[]): void {
  m.phase = 'over';
  m.winner = m.score[0] > m.score[1] ? 0 : 1;
  events.push({ type: 'over', winner: m.winner });
}

/** Regulation has ended: the leader wins, or a tie goes to overtime. */
function endRegulation(m: MatchState, events: SimEvent[]): void {
  if (m.score[0] !== m.score[1]) { finish(m, events); return; }
  m.overtime = true;
  m.clock = 0;
  m.phase = 'overtime';
  m.timer = MATCH.overtimeIntro;
  events.push({ type: 'overtime' });
}

function afterGoal(m: MatchState, events: SimEvent[]): void {
  if (m.overtime) finish(m, events);
  else if (m.clock <= 0) endRegulation(m, events);
  else startCountdown(m, events);
}

/** Leave the replay phase. Whoever shows the replay calls this when it ends or is skipped. */
export function endReplay(m: MatchState): SimEvent[] {
  const events: SimEvent[] = [];
  if (m.phase === 'replay') afterGoal(m, events);
  return events;
}

function scoreGoal(m: MatchState, conceding: Team, events: SimEvent[]): void {
  const team = other(conceding);
  const scorer = m.lastTouch[team];
  const ownGoal = scorer === null && m.lastTouch[conceding] !== null;
  m.score[team]++;
  if (scorer !== null) {
    m.stats[scorer].goals++;
    if (m.shooter !== scorer) m.stats[scorer].shots++;
  }
  const v = m.ball.vel;
  m.lastGoal = { team, scorer, ownGoal, speed: Math.hypot(v.x, v.y, v.z) };
  const pos = clone(m.ball.pos);
  events.push({ type: 'goal', info: m.lastGoal, pos });
  m.ball.active = false;
  m.ball.vel = v3();
  m.ball.spin = v3();
  m.phase = 'goal';
  m.timer = MATCH.celebration;
  // Being thrown across the arena after every goal would get in the way of trying again.
  if (m.config.practice) return;
  for (const c of m.cars) {
    const d = dist(c.pos, pos);
    if (c.demolished || d > MATCH.goalBlastRadius) continue;
    const away = sub(c.pos, pos);
    away.y = Math.abs(away.y) + d * 0.35 + 0.5;
    const power = MATCH.goalBlastSpeed * (1 - d / MATCH.goalBlastRadius) + 3;
    addTo(c.vel, norm(away), power);
    addTo(c.spin, v3(nextRandom(m) - 0.5, nextRandom(m) - 0.5, nextRandom(m) - 0.5), 8);
    limitCar(c);
  }
}

/** The team whose goal the ball will soon be in if nobody touches it, if any. */
const headingSoon = (m: MatchState): Team | null => predictBall(m.ball, FIELDS[m.config.size], 2.5, 600).goal;

/** Work out whether a touch was a shot or a save by looking at where the ball now goes. */
function judgeTouch(m: MatchState, car: CarState, events: SimEvent[]): void {
  if (m.duel) return;
  const heading = headingSoon(m);
  if (m.threat === car.team && heading !== car.team && m.lastTouchTeam !== car.team) {
    m.stats[car.id].saves++;
    events.push({ type: 'save', car: car.id });
  }
  if (heading === other(car.team)) {
    if (m.threat !== heading || m.shooter !== car.id) {
      m.stats[car.id].shots++;
      events.push({ type: 'shot', car: car.id });
    }
    m.shooter = car.id;
  } else if (m.shooter !== null && m.cars[m.shooter].team === car.team) {
    // An opponent's touch may only deflect the shot, which then counts once even if it goes in.
    m.shooter = null;
  }
  m.threat = heading;
}

/** The ball gets away from the middle after a kickoff. If it is on its way into a goal, that is the first shot. */
function endDuel(m: MatchState, events: SimEvent[]): void {
  m.duel = false;
  m.threat = headingSoon(m);
  if (m.threat === null) return;
  m.shooter = m.lastTouch[other(m.threat)];
  if (m.shooter === null) return;
  m.stats[m.shooter].shots++;
  events.push({ type: 'shot', car: m.shooter });
}

function demolish(m: MatchState, id: number, by: number, events: SimEvent[]): void {
  const c = m.cars[id];
  if (c.demolished) return;
  c.demolished = true;
  c.respawn = DEMO.respawn;
  c.boosting = c.supersonic = c.sliding = false;
  m.stats[by].demos++;
  events.push({ type: 'demo', car: id, by, pos: clone(c.pos), vel: clone(c.vel) });
}

function respawn(m: MatchState, c: CarState, events: SimEvent[]): void {
  const spots = SIZES[m.config.size].respawns;
  const side = attackDir(c.team);
  const start = Math.floor(nextRandom(m) * spots.length);
  for (let i = 0; i < spots.length; i++) {
    const [x, z] = spots[(start + i) % spots.length];
    const p = v3(x * side, 0.3, z * side);
    const free = dist(p, m.ball.pos) > 3 && m.cars.every((o) => o === c || o.demolished || dist(p, o.pos) > 3);
    if (!free && i < spots.length - 1) continue;
    placeCar(c, p.x, p.z, side === 1 ? 0 : Math.PI, BOOST.kickoff);
    events.push({ type: 'respawn', car: c.id, pos: clone(c.pos) });
    return;
  }
}

function updatePads(m: MatchState, events: SimEvent[]): void {
  m.pads.forEach((p, i) => {
    if (p.cooldown > 0) { p.cooldown = Math.max(0, p.cooldown - DT); return; }
    const kind = p.large ? BOOST.large : BOOST.small;
    for (const c of m.cars) {
      if (c.demolished || c.boost >= BOOST.max || c.pos.y > BOOST.pickupHeight) continue;
      if ((c.pos.x - p.x) ** 2 + (c.pos.z - p.z) ** 2 > kind.radius ** 2) continue;
      c.boost = Math.min(BOOST.max, c.boost + kind.amount);
      p.cooldown = kind.respawn;
      events.push({ type: 'pad', car: c.id, pad: i, large: p.large });
      break;
    }
  });
}

const IDLE = neutralInput();

function simulate(m: MatchState, inputs: ControlInput[], events: SimEvent[]): void {
  const field = FIELDS[m.config.size];
  for (const c of m.cars) {
    if (c.demolished) {
      c.respawn -= DT;
      if (c.respawn <= 0) respawn(m, c, events);
      continue;
    }
    updateCar(c, inputs[c.id] ?? IDLE, field, events);
    if (m.config.unlimitedBoost) c.boost = BOOST.max;
    carArena(c, field);
  }
  for (let i = 0; i < m.cars.length; i++) {
    for (let j = i + 1; j < m.cars.length; j++) {
      const a = m.cars[i];
      const b = m.cars[j];
      if (a.demolished || b.demolished) continue;
      for (const d of carCar(a, b, events)) demolish(m, d.car, d.by, events);
    }
  }
  updatePads(m, events);

  if (!m.ball.active) return;
  const contact = stepBall(m.ball, field);
  if (contact && contact.strength > 1.5) {
    events.push({ type: 'bounce', strength: contact.strength, pos: contact.pos, normal: contact.normal });
  }
  if (m.duel && Math.hypot(m.ball.pos.x, m.ball.pos.z) > MATCH.kickoffRadius) endDuel(m, events);
  for (const c of m.cars) {
    if (c.demolished || !carBall(c, m.ball, events)) continue;
    judgeTouch(m, c, events);
    m.lastTouch[c.team] = c.id;
    m.lastTouchTeam = c.team;
  }

  const conceding = ballInGoal(m.ball, field);
  if (m.phase !== 'play') return;
  if (conceding !== null) { scoreGoal(m, conceding, events); return; }
  if (m.config.practice) return;
  if (m.overtime) { m.clock += DT; return; }
  m.clock = Math.max(0, m.clock - DT);
  if (m.clock <= 0 && ballIsDown(m.ball)) endRegulation(m, events);
}

/** Advance the match by one fixed step. `inputs` is indexed by car id. */
export function stepMatch(m: MatchState, inputs: ControlInput[]): SimEvent[] {
  const events: SimEvent[] = [];
  m.tick++;
  switch (m.phase) {
    case 'countdown': {
      const before = Math.ceil(m.timer - 1e-9);
      if (m.timer === MATCH.countdown) events.push({ type: 'count', n: MATCH.countdown });
      m.timer -= DT;
      // Remember held buttons so that a held jump does not fire when play begins.
      for (const c of m.cars) c.jumpHeld = inputs[c.id]?.jump ?? false;
      const now = Math.ceil(m.timer - 1e-9);
      if (now <= 0) { m.phase = 'play'; events.push({ type: 'go' }); }
      else if (now < before) events.push({ type: 'count', n: now });
      break;
    }
    case 'play':
      simulate(m, inputs, events);
      break;
    case 'goal':
      simulate(m, inputs, events);
      if (m.config.practice) break;
      m.timer -= DT;
      if (m.timer <= 0) {
        if (m.config.replays && !m.overtime) { m.phase = 'replay'; events.push({ type: 'replay' }); }
        else afterGoal(m, events);
      }
      break;
    case 'overtime':
      m.timer -= DT;
      if (m.timer <= 0) startCountdown(m, events);
      break;
    case 'replay':
    case 'over':
      break;
  }
  return events;
}
