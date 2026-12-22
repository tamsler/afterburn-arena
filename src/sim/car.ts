import { sampleArena, surface } from './arena';
import { BOOST, CAR, DT, GRAVITY, SUPERSONIC } from './constants';
import {
  add, addTo, clamp, clone, cross, damp, dot, len, norm, onPlane, qIdentity, qIntegrate, qInvRotate,
  qLook, qRotate, scale, smoothstep, v3, type Quat, type Vec3,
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
    dodge: 0, dodgeAxis: v3(1, 0, 0), dodgePitch: 0, recover: 0, recoverAxis: v3(0, 0, 1),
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

function suspension(c: CarState, up: Vec3): void {
  c.wheelContacts = 0;
  const normal = v3();
  const push: { arm: Vec3; imp: Vec3 }[] = [];
  for (let i = 0; i < 4; i++) {
    c.wheels[i] = CAR.rayLength;
    if (c.jumpDetach > 0) continue;
    const arm = qRotate(c.rot, WHEELS[i]);
    const from = add(c.pos, arm);
    // Walk down the ray by the distance to the nearest surface until it touches.
    let t = 0;
    let hit = false;
    for (let k = 0; k < 6; k++) {
      sampleArena(from.x - up.x * t, from.y - up.y * t, from.z - up.z * t, s);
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
  const stick = GRAVITY * CAR.stickForce * smoothstep(CAR.stickMinSpeed, CAR.stickFullSpeed, len(c.vel));
  addTo(c.vel, n, -stick * (1 - 0.75 * Math.max(0, n.y)) * DT);
}

function airControl(c: CarState, input: ControlInput): void {
  const local = qInvRotate(c.rot, c.spin);
  // In local axes: nose up is -X, yaw right is -Y, roll right is +Z.
  local.x += (-input.pitch * CAR.pitchAccel - local.x * CAR.pitchDamp * (1 - Math.abs(input.pitch))) * DT;
  local.y += (-input.yaw * CAR.yawAccel - local.y * CAR.yawDamp * (1 - Math.abs(input.yaw))) * DT;
  local.z += (input.roll * CAR.rollAccel - local.z * CAR.rollDamp) * DT;
  c.spin = qRotate(c.rot, local);
  addTo(c.vel, forwardOf(c), input.throttle * CAR.airThrottleAccel * DT);
}

function startDodge(c: CarState, fwdAmount: number, rightAmount: number, events: SimEvent[]): void {
  const l = Math.hypot(fwdAmount, rightAmount);
  const f = fwdAmount / l;
  const r = rightAmount / l;
  const flatFwd = norm(onPlane(forwardOf(c), v3(0, 1, 0)), onPlane(upOf(c), v3(0, 1, 0)));
  const flatRight = cross(flatFwd, v3(0, 1, 0));
  addTo(c.vel, flatFwd, f * CAR.dodgeSpeed);
  addTo(c.vel, flatRight, r * CAR.dodgeSpeed);
  c.dodge = CAR.dodgeTime;
  c.dodgePitch = f;
  // Forward flip turns about -right, a flip to the right turns about +forward.
  c.dodgeAxis = norm(add(scale(flatRight, -f), scale(flatFwd, r)));
  events.push({ type: 'dodge', car: c.id, pos: clone(c.pos) });
}

function jumping(c: CarState, input: ControlInput, up: Vec3, events: SimEvent[]): void {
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
  const side = Math.abs(input.yaw) >= Math.abs(input.roll) ? input.yaw : input.roll;
  if (Math.max(Math.abs(input.pitch), Math.abs(side)) > CAR.dodgeDeadzone) {
    startDodge(c, -input.pitch, side, events);
  } else {
    addTo(c.vel, up, CAR.jumpSpeed);
    events.push({ type: 'jump', car: c.id, second: true, pos: clone(c.pos), normal: up });
  }
}

/** Apply controls and gravity, then move the car. Contacts are resolved separately. */
export function updateCar(c: CarState, input: ControlInput, events: SimEvent[]): void {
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
  suspension(c, up);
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
    c.dodge = 0;
    c.recover = 0;
  } else {
    c.airTime += DT;
  }

  c.boosting = input.boost && c.boost > 0;
  c.sliding = input.slide && c.grounded;
  if (c.grounded) drive(c, input, c.boosting);

  jumping(c, input, up, events);

  if (!c.grounded) {
    if (c.dodge > 0) {
      const elapsed = CAR.dodgeTime - c.dodge;
      // Holding the stick against a flip cancels its pitch, as a way to stop it early.
      const cancel = clamp(input.pitch * Math.sign(c.dodgePitch), 0, 1) * Math.abs(c.dodgePitch);
      c.spin = scale(c.dodgeAxis, ((Math.PI * 2) / CAR.dodgeTime) * (1 - cancel));
      if (elapsed > CAR.dodgeFlatFrom && (c.vel.y < 0 || elapsed < 0.25)) {
        c.vel.y *= 1 - damp(CAR.dodgeFlatRate, DT);
      }
      c.dodge -= DT;
      if (c.dodge <= 0) { c.dodge = 0; c.spin = scale(c.spin, 0.2); }
    } else if (c.recover <= 0) {
      airControl(c, input);
    }
  }

  if (c.boosting) {
    c.boost = Math.max(0, c.boost - BOOST.drain * DT);
    const fwd = c.grounded ? norm(onPlane(forwardOf(c), c.groundNormal)) : forwardOf(c);
    addTo(c.vel, fwd, CAR.boostAccel * DT);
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
  const max = c.dodge > 0 || c.recover > 0 ? 12 : CAR.maxSpin;
  if (spin > max) c.spin = scale(c.spin, max / spin);
}
