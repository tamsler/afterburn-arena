import { surface, type Field } from './arena';
import { BOOST, CAR, DT, GRAVITY, SUPERSONIC } from './constants';
import {
  add, addTo, clamp, clone, cross, damp, dot, len, norm, onPlane, qAxisAngle, qIdentity, qIntegrate, qInvRotate,
  qLook, qMul, qRotate, scale, smoothstep, v3, type Quat, type Vec3,
} from './math';
import type { CarState, ControlInput, SimEvent, Team } from './types';

export const forwardOf = (c: { rot: Quat }): Vec3 => qRotate(c.rot, { x: 0, y: 0, z: 1 });
export const upOf = (c: { rot: Quat }): Vec3 => qRotate(c.rot, { x: 0, y: 1, z: 0 });
/** Local -X is right, because +X is left when looking along +Z with +Y up. */
export const rightOf = (c: { rot: Quat }): Vec3 => qRotate(c.rot, { x: -1, y: 0, z: 0 });

/** Height of the center of mass for a car standing still on the floor. */
export const REST_HEIGHT = CAR.rayLength - GRAVITY / (4 * CAR.spring);

export function createCar(id: number, team: Team): CarState {
  return {
    id, team,
    pos: v3(0, REST_HEIGHT, 0), vel: v3(), rot: qIdentity(), spin: v3(),
    boost: BOOST.kickoff, boosting: false, supersonic: false, supersonicGrace: 0,
    wheels: [REST_HEIGHT, REST_HEIGHT, REST_HEIGHT, REST_HEIGHT],
    wheelContacts: 4, grounded: true, airTime: 0, groundNormal: v3(0, 1, 0),
    bodyContact: 0, bodyNormal: v3(0, 1, 0),
    jumpHeld: false, jumpHold: 0, jumpDetach: 0, hasJumped: false, hasSecond: true, secondWindow: 0,
    dodge: 0, dodgeAxis: v3(1, 0, 0), dodgePitch: 0,
    dodgeTurn: 0, dodgeLeft: 0, dodgeEnd: qIdentity(), settling: false, staleInput: { pitch: 0, yaw: 0, roll: 0 },
    recover: 0, recoverAxis: v3(0, 0, 1),
    sliding: false, steer: 0, throttle: 0,
    demolished: false, respawn: 0, hitCooldown: 0, bumpCooldown: 0,
  };
}

/** Put a car down at rest, facing `heading` (0 looks along +Z). */
export function placeCar(c: CarState, x: number, z: number, heading: number, boost: number): void {
  const fresh = createCar(c.id, c.team);
  fresh.pos = v3(x, REST_HEIGHT, z);
  fresh.rot = qLook(v3(Math.sin(heading), 0, Math.cos(heading)), v3(0, 1, 0));
  fresh.boost = boost;
  // A button held through a kickoff must be released before it counts as a new press.
  fresh.jumpHeld = c.jumpHeld;
  Object.assign(c, fresh);
}

/** Linear lookup in a list of [x, y] pairs. */
export function curve(points: readonly (readonly [number, number])[], x: number): number {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (x <= x1) {
      const [x0, y0] = points[i - 1];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return points[points.length - 1][1];
}

/** Change in angular velocity from an impulse (per unit mass) at `arm` from the center of mass. */
export function spinFromImpulse(rot: Quat, arm: Vec3, impulse: Vec3): Vec3 {
  const l = qInvRotate(rot, cross(arm, impulse));
  return qRotate(rot, { x: l.x / CAR.inertia.x, y: l.y / CAR.inertia.y, z: l.z / CAR.inertia.z });
}

export const velocityAt = (c: CarState, arm: Vec3): Vec3 => add(c.vel, cross(c.spin, arm));

/** Resistance of the car to being pushed along `n` at `arm`, per unit mass. */
export const inverseMassAt = (c: CarState, arm: Vec3, n: Vec3): number =>
  1 + dot(cross(spinFromImpulse(c.rot, arm, n), arm), n);

export function pushCar(c: CarState, arm: Vec3, impulse: Vec3): void {
  addTo(c.vel, impulse);
  addTo(c.spin, spinFromImpulse(c.rot, arm, impulse));
}

const WHEELS: Vec3[] = [
  v3(CAR.wheelX, 0, CAR.wheelZ), v3(-CAR.wheelX, 0, CAR.wheelZ),
  v3(CAR.wheelX, 0, -CAR.wheelZ), v3(-CAR.wheelX, 0, -CAR.wheelZ),
];
const s = surface();

function suspension(c: CarState, up: Vec3, field: Field): void {
  c.wheelContacts = 0;
  const normal = v3();
  const push: { arm: Vec3; imp: Vec3 }[] = [];
  for (let i = 0; i < 4; i++) {
    c.wheels[i] = CAR.rayLength;
    // Wheels only reach for the ground once a flip has nearly come round.
    if (c.jumpDetach > 0 || (c.dodge > 0 && c.dodgeLeft > 0.9)) continue;
    const arm = qRotate(c.rot, WHEELS[i]);
    const from = add(c.pos, arm);
    // Walk down the ray by the distance to the nearest surface until it touches.
    let t = 0;
    let hit = false;
    for (let k = 0; k < 6; k++) {
      field.sample(from.x - up.x * t, from.y - up.y * t, from.z - up.z * t, s);
      if (s.d < 0.004) { hit = true; break; }
      t += s.d;
      if (t >= CAR.rayLength) break;
    }
    if (!hit || t >= CAR.rayLength) continue;
    const n = v3(s.nx, s.ny, s.nz);
    if (dot(n, up) < 0.35) continue;
    c.wheels[i] = t;
    c.wheelContacts++;
    addTo(normal, n);
    const contactArm = add(arm, scale(up, -t));
    const vn = dot(velocityAt(c, contactArm), n);
    const force = CAR.spring * (CAR.rayLength - t) - CAR.damper * vn;
    if (force > 0) push.push({ arm: contactArm, imp: scale(n, force * DT) });
  }
  for (const p of push) pushCar(c, p.arm, p.imp);
  if (c.wheelContacts > 0) c.groundNormal = norm(normal);
}

function drive(c: CarState, input: ControlInput, boosting: boolean): void {
  const n = c.groundNormal;
  const fwd = norm(onPlane(forwardOf(c), n));
  const right = cross(fwd, n);
  const vf = dot(c.vel, fwd);
  const vr = dot(c.vel, right);
  const throttle = boosting ? 1 : input.throttle;
  const speed = Math.abs(vf);

  let accel = 0;
  if (Math.abs(throttle) < 0.02) {
    accel = -Math.sign(vf) * Math.min(CAR.coastDecel, speed / DT);
  } else if (throttle * vf < -0.05) {
    accel = Math.sign(throttle) * Math.min(CAR.brakeAccel, speed / DT + CAR.throttleAccel);
  } else if (speed < CAR.cruiseSpeed * Math.abs(throttle)) {
    const k = speed / CAR.cruiseSpeed;
    accel = throttle * (CAR.throttleAccel + (CAR.throttleAccelAtCruise - CAR.throttleAccel) * k);
  }
  addTo(c.vel, fwd, accel * DT);

  // Sideways grip.
  const grip = c.sliding ? CAR.slideGrip : CAR.grip;
  addTo(c.vel, right, -vr * damp(grip, DT));

  // Turning. Yaw to the right is a negative rotation about the surface normal.
  const target = -c.steer * curve(CAR.turn, speed) * vf * (c.sliding ? CAR.slideTurnScale : 1);
  const yaw = dot(c.spin, n);
  addTo(c.spin, n, (target - yaw) * damp(c.sliding ? CAR.slideTurnResponse : CAR.turnResponse, DT));

  // Moving cars are pressed onto the surface so that walls and ceiling can be driven.
  const going = len(c.vel);
  const hold = smoothstep(CAR.stickMinSpeed, CAR.stickFullSpeed, going);
  const floor = Math.max(0, n.y);
  const stick = CAR.stickForce * hold * (1 - 0.75 * floor) + CAR.stickFast * smoothstep(CAR.stickFullSpeed, CAR.maxSpeed, going) * (1 - floor);
  addTo(c.vel, n, -GRAVITY * stick * DT);
  // Speed also keeps them from sinking sideways down a wall. Driving up it still costs speed.
  if (!c.sliding) addTo(c.vel, right, GRAVITY * right.y * hold * DT);
}

/**
 * Pitch asked for in the air. On a keyboard one key can be both the throttle and "nose down". When it is
 * still held from driving on the floor it only means throttle, until it is let go and pressed again.
 */
function airPitch(c: CarState, input: ControlInput): number {
  const way = Math.sign(c.staleInput.pitch);
  const now = input.pitch * way;
  // Keys ease in, so a key pressed just before the jump is still growing. Only a falling value is a release.
  if (!input.throttlePitch && now < Math.abs(c.staleInput.pitch) && now < 0.15) c.staleInput.pitch = 0;
  const ignored = c.staleInput.pitch !== 0 && now > 0 && (way < 0 || input.throttlePitch !== 0);
  return ignored ? 0 : input.pitch;
}

function airControl(c: CarState, input: ControlInput): void {
  const pitch = airPitch(c, input);
  const local = qInvRotate(c.rot, c.spin);
  // In local axes: nose up is -X, yaw right is -Y, roll right is +Z.
  local.x += (-pitch * CAR.pitchAccel - local.x * CAR.pitchDamp * (1 - Math.abs(pitch))) * DT;
  local.y += (-input.yaw * CAR.yawAccel - local.y * CAR.yawDamp * (1 - Math.abs(input.yaw))) * DT;
  local.z += (input.roll * CAR.rollAccel - local.z * CAR.rollDamp) * DT;
  c.spin = qRotate(c.rot, local);
  addTo(c.vel, forwardOf(c), input.throttle * CAR.airThrottleAccel * DT);
}

/**
 * Boost in the air swings the flight path left or right toward the nose without costing speed, so that the car
 * goes where it points. Climbing and falling are left to boost and gravity.
 */
function steerFlight(c: CarState): void {
  const nose = forwardOf(c);
  const speed = Math.hypot(c.vel.x, c.vel.z);
  if (speed < 0.5) return;
  // Strongest across the path, and nothing for a nose that points straight back, which brakes.
  const a = ((nose.x * c.vel.z - nose.z * c.vel.x) / speed) * CAR.airSteer * DT;
  const { x, z } = c.vel;
  c.vel.x = x * Math.cos(a) + z * Math.sin(a);
  c.vel.z = z * Math.cos(a) - x * Math.sin(a);
}

/** Rotation, as a world-space axis times angle, that takes `from` to `to` the short way. */
function turnBetween(from: Quat, to: Quat): Vec3 {
  const q = qMul(to, { x: -from.x, y: -from.y, z: -from.z, w: from.w });
  const half = Math.hypot(q.x, q.y, q.z);
  if (half < 1e-6) return v3();
  const angle = 2 * Math.atan2(half, Math.abs(q.w));
  return scale(v3(q.x, q.y, q.z), ((q.w < 0 ? -1 : 1) * angle) / half);
}

/** Share of a dodge's turn done after a share `u` of its time. It starts fast and eases out. */
const dodgeProgress = (u: number): number => 1.25 * u - 0.25 * u ** 4;

/** Which way the player pushes to the side. On a gamepad the same stick is yaw, or roll while powerslide is held. */
const sideways = (input: ControlInput): number => (Math.abs(input.yaw) >= Math.abs(input.roll) ? input.yaw : input.roll);

/** A direction held since a dodge began is part of it. It steers again once let go, reversed, or pushed much further. */
function freshYaw(c: CarState, input: ControlInput): number {
  const old = c.staleInput.yaw;
  const now = sideways(input);
  if (Math.abs(now) < 0.15 || now * old < 0 || (Math.abs(old) < CAR.dodgeDeadzone && Math.abs(now) > 0.75)) c.staleInput.yaw = 0;
  return c.staleInput.yaw === 0 ? input.yaw : 0;
}

/** Turn through the dodge, correcting tilt on the way so that it ends level. */
function dodging(c: CarState, input: ControlInput, field: Field): void {
  // A flip from just above the ground first rises a moment, so there is more than dodgeTime to go.
  const done = (left: number): number => clamp(1 - left / CAR.dodgeTime, 0, 1);
  const u = done(c.dodge);
  const next = done(c.dodge - DT);
  // Holding the stick against a flip cancels its pitch, as a way to stop it early.
  const cancel = clamp(input.pitch * Math.sign(c.dodgePitch), 0, 1) * Math.abs(c.dodgePitch);
  const step = c.dodgeTurn * (dodgeProgress(next) - dodgeProgress(u)) * (1 - cancel);
  const planned = qMul(qAxisAngle(c.dodgeAxis, -c.dodgeLeft), c.dodgeEnd);
  c.spin = scale(turnBetween(c.rot, planned), CAR.levelRate);
  addTo(c.spin, c.dodgeAxis, step / DT);
  c.dodgeLeft -= step;

  if (u * CAR.dodgeTime > CAR.dodgeFlatFrom && (c.vel.y < 0 || u * CAR.dodgeTime < 0.25)) {
    c.vel.y *= 1 - damp(CAR.dodgeFlatRate, DT);
  }
  // Stay high enough to finish turning over.
  if (c.vel.y < 0 && c.dodgeLeft > 0.9 && field.sample(c.pos.x, c.pos.y, c.pos.z, s).d < CAR.dodgeClearance) {
    c.vel.y *= 1 - damp(CAR.dodgeHoverRate, DT);
  }
  // A direction pressed only now steers as soon as the flip is over.
  freshYaw(c, input);
  c.dodge -= DT;
  if (c.dodge <= 0) {
    c.dodge = 0;
    c.settling = true;
    c.staleInput = { pitch: input.pitch, yaw: c.staleInput.yaw, roll: input.roll };
  }
}

/** Normal of the surface the car will fall onto within a second, or straight up. */
function landingNormal(c: CarState, field: Field): Vec3 {
  for (let t = 0; t <= 1; t += 0.08) {
    field.sample(c.pos.x + c.vel.x * t, c.pos.y + (c.vel.y - (GRAVITY * t) / 2) * t, c.pos.z + c.vel.z * t, s);
    if (s.d < CAR.rayLength) return v3(s.nx, s.ny, s.nz);
  }
  return v3(0, 1, 0);
}

/**
 * Hold the car level after a dodge so that it lands on its wheels. The keys that started a flip
 * are usually still held, since W is also the throttle, and would otherwise keep it turning.
 * Returns false once the player has taken over.
 */
function settle(c: CarState, input: ControlInput, field: Field): boolean {
  const fresh = (axis: 'pitch' | 'roll'): number => {
    const old = c.staleInput[axis];
    const against = input[axis] * old < 0;
    // The throttle key may still be held while another key pitches the other way.
    const held = axis === 'pitch' && input.throttlePitch !== 0;
    if (!held && (Math.abs(input[axis]) < 0.15 || against)) c.staleInput[axis] = 0;
    return c.staleInput[axis] === 0 || against ? input[axis] : 0;
  };
  const pitch = fresh('pitch');
  const yaw = freshYaw(c, input);
  const roll = fresh('roll');
  const high = field.sample(c.pos.x, c.pos.y, c.pos.z, s).d > CAR.settleHeight;
  // Close to the ground only a boosted climb takes over. Anything else would spoil the landing.
  if ((high && Math.max(Math.abs(pitch), Math.abs(roll)) > 0.3) || (c.boosting && pitch > 0.3)) {
    c.settling = false;
    return false;
  }
  const n = landingNormal(c, field);
  const level = qLook(onPlane(forwardOf(c), n), n);
  const turn = -dot(c.spin, n);
  c.spin = scale(turnBetween(c.rot, level), CAR.levelRate);
  addTo(c.spin, n, -(turn + (yaw * CAR.yawAccel - turn * CAR.yawDamp * (1 - Math.abs(yaw))) * DT));
  return true;
}

function startDodge(c: CarState, fwdAmount: number, rightAmount: number, field: Field, events: SimEvent[]): void {
  const l = Math.hypot(fwdAmount, rightAmount);
  const f = fwdAmount / l;
  const r = rightAmount / l;
  const nose = forwardOf(c);
  // With the nose near vertical, the roof or belly shows the heading. It stays right past vertical.
  const facing = Math.abs(nose.y) > 0.7 ? scale(upOf(c), -Math.sign(nose.y)) : nose;
  let flatFwd = norm(onPlane(facing, v3(0, 1, 0)), v3(0, 0, 1));
  // Upside down, the nose may point back along the flight path. A forward flip still goes forward.
  if (upOf(c).y < 0 && Math.abs(nose.y) <= 0.7 && dot(flatFwd, c.vel) < -2) flatFwd = scale(flatFwd, -1);
  const flatRight = cross(flatFwd, v3(0, 1, 0));
  addTo(c.vel, flatFwd, f * CAR.dodgeSpeed);
  addTo(c.vel, flatRight, r * CAR.dodgeSpeed);
  c.dodge = CAR.dodgeTime;
  c.dodgePitch = f;
  // Forward flip turns about -right, a flip to the right turns about +forward.
  c.dodgeAxis = norm(add(scale(flatRight, -f), scale(flatFwd, r)));
  // Any tilt the car already has counts toward the flip, so it turns less or more than once round.
  c.dodgeEnd = qLook(flatFwd, v3(0, 1, 0));
  const q = qMul(c.dodgeEnd, { x: -c.rot.x, y: -c.rot.y, z: -c.rot.z, w: c.rot.w });
  let tilt = 2 * Math.atan2(dot(v3(q.x, q.y, q.z), c.dodgeAxis), q.w);
  if (tilt > Math.PI) tilt -= Math.PI * 2;
  if (tilt < -Math.PI) tilt += Math.PI * 2;
  c.dodgeTurn = Math.PI * 2 + tilt;
  if (c.dodgeTurn > 7.6) c.dodgeTurn -= Math.PI * 2;
  c.dodgeLeft = c.dodgeTurn;
  c.settling = false;
  // Too low to turn over: hop just enough to clear the ground.
  const height = field.sample(c.pos.x, c.pos.y, c.pos.z, s).d;
  const low = CAR.dodgeClearance - height;
  if (low > 0) c.vel.y = Math.max(c.vel.y, CAR.dodgeHop * Math.min(1, low * 2));
  // The turn starts fast, so right above the ground a corner would hit it before the hop has lifted the car.
  c.dodge += Math.max(0, CAR.dodgeTurnHeight - height) / CAR.dodgeHop;
  events.push({ type: 'dodge', car: c.id, pos: clone(c.pos) });
}

function jumping(c: CarState, input: ControlInput, up: Vec3, field: Field, events: SimEvent[]): void {
  const pressed = input.jump && !c.jumpHeld;
  c.jumpHeld = input.jump;

  if (c.jumpHold > 0) {
    if (input.jump) addTo(c.vel, up, CAR.jumpHoldAccel * DT);
    c.jumpHold = input.jump ? c.jumpHold - DT : 0;
  }
  if (c.hasJumped && c.secondWindow > 0) {
    c.secondWindow -= DT;
    if (c.secondWindow <= 0) c.hasSecond = false;
  }
  if (!pressed) return;

  if (c.grounded) {
    addTo(c.vel, up, CAR.jumpSpeed);
    c.jumpHold = CAR.jumpHoldTime;
    c.jumpDetach = CAR.jumpDetach;
    c.hasJumped = true;
    c.hasSecond = true;
    c.secondWindow = CAR.secondJumpWindow;
    c.grounded = false;
    c.wheelContacts = 0;
    events.push({ type: 'jump', car: c.id, second: false, pos: clone(c.pos), normal: up });
    return;
  }
  if (c.bodyContact > 0 && dot(up, c.bodyNormal) < 0.6 && c.recover <= 0) {
    // On its roof or side: hop up and roll back onto the wheels.
    const n = c.bodyNormal;
    const axis = cross(up, n);
    c.recoverAxis = len(axis) > 0.2 ? norm(axis) : forwardOf(c);
    const angle = Math.acos(clamp(dot(up, n), -1, 1));
    c.recover = CAR.recoverTime;
    c.spin = scale(c.recoverAxis, angle / CAR.recoverTime);
    addTo(c.vel, n, CAR.recoverSpeed - Math.min(0, dot(c.vel, n)));
    c.bodyContact = 0;
    events.push({ type: 'jump', car: c.id, second: false, pos: clone(c.pos), normal: n });
    return;
  }
  if (!c.hasSecond) return;
  c.hasSecond = false;
  c.secondWindow = 0;
  c.jumpHold = 0;
  const side = sideways(input);
  if (Math.max(Math.abs(input.pitch), Math.abs(side)) > CAR.dodgeDeadzone) {
    startDodge(c, -input.pitch, side, field, events);
    c.staleInput.yaw = side;
  } else {
    addTo(c.vel, up, CAR.jumpSpeed);
    events.push({ type: 'jump', car: c.id, second: true, pos: clone(c.pos), normal: up });
  }
}

/** Apply controls and gravity, then move the car. Contacts are resolved separately. */
export function updateCar(c: CarState, input: ControlInput, field: Field, events: SimEvent[]): void {
  const up = upOf(c);
  const wasAirborne = !c.grounded && c.airTime > 0.12;
  const fallSpeed = c.vel;

  c.hitCooldown = Math.max(0, c.hitCooldown - DT);
  c.bumpCooldown = Math.max(0, c.bumpCooldown - DT);
  c.jumpDetach = Math.max(0, c.jumpDetach - DT);
  c.bodyContact = Math.max(0, c.bodyContact - DT);
  c.recover = Math.max(0, c.recover - DT);
  c.throttle = input.throttle;
  c.steer += (input.steer - c.steer) * damp(26, DT);

  const landingSpeed = clone(fallSpeed);
  suspension(c, up, field);
  c.grounded = c.wheelContacts >= 3;
  if (c.grounded) {
    if (wasAirborne) {
      const strength = Math.max(0, -dot(landingSpeed, c.groundNormal));
      events.push({ type: 'land', car: c.id, strength, pos: clone(c.pos), normal: clone(c.groundNormal) });
    }
    c.airTime = 0;
    c.hasJumped = false;
    c.hasSecond = true;
    c.secondWindow = 0;
    if (c.dodge > 0 || c.settling) {
      // Touching down stops what is left of a flip, so the car cannot tip over its wheels.
      c.spin = scale(c.groundNormal, dot(c.spin, c.groundNormal));
      c.settling = false;
    }
    c.dodge = 0;
    c.recover = 0;
    const driving = c.groundNormal.y > 0.7 && input.throttle > 0;
    c.staleInput = { pitch: driving ? input.throttlePitch : 0, yaw: 0, roll: 0 };
  } else {
    c.airTime += DT;
  }

  c.boosting = input.boost && c.boost > 0;
  c.sliding = input.slide && c.grounded;
  if (c.grounded) drive(c, input, c.boosting);

  jumping(c, input, up, field, events);

  if (!c.grounded) {
    if (c.dodge > 0) {
      dodging(c, input, field);
    } else if (c.recover <= 0 && !(c.settling && settle(c, input, field))) {
      airControl(c, input);
    }
  }

  if (c.boosting) {
    c.boost = Math.max(0, c.boost - BOOST.drain * DT);
    const fwd = c.grounded ? norm(onPlane(forwardOf(c), c.groundNormal)) : forwardOf(c);
    addTo(c.vel, fwd, CAR.boostAccel * DT);
    if (!c.grounded && c.dodge <= 0 && c.recover <= 0) steerFlight(c);
  }

  c.vel.y -= GRAVITY * DT;
  limitCar(c);
  addTo(c.pos, c.vel, DT);
  c.rot = qIntegrate(c.rot, c.spin, DT);

  const speed = len(c.vel);
  if (speed >= SUPERSONIC.enter) { c.supersonic = true; c.supersonicGrace = SUPERSONIC.grace; }
  else if (c.supersonic) {
    c.supersonicGrace -= DT;
    if (speed < SUPERSONIC.stay || c.supersonicGrace <= 0) c.supersonic = false;
  }
}

export function limitCar(c: CarState): void {
  const speed = len(c.vel);
  if (speed > CAR.maxSpeed) c.vel = scale(c.vel, CAR.maxSpeed / speed);
  const spin = len(c.spin);
  const max = c.dodge > 0 ? CAR.dodgeMaxSpin : c.recover > 0 || c.settling ? 12 : CAR.maxSpin;
  if (spin > max) c.spin = scale(c.spin, max / spin);
}
