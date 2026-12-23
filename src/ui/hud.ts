import type { MatchState } from '../sim/types';
import type { Vec3 } from '../sim/math';
import type { Frame } from '../replay/frame';
import type { Action, Bindings, Device } from '../input/bindings';
import type { Training } from '../practice/training';

/** What is being played, which decides what is shown. */
export type Kind = 'match' | 'free' | 'training';

type Project = (p: Vec3) => { x: number; y: number; front: boolean; distance: number };

const ARC = 2 * Math.PI * 52 * 0.75;

const html = /* html */ `
  <div class="score">
    <div class="team blue"><span data-id="blue">0</span></div>
    <div class="clock" data-id="clock">5:00</div>
    <div class="team orange"><span data-id="orange">0</span></div>
  </div>
  <div class="drill">
    <div class="line"><b data-id="pack"></b><span data-id="shot"></span><b class="time" data-id="time"></b></div>
    <p data-id="drillNote"></p>
  </div>
  <div class="tags" data-id="tags"></div>
  <div class="arrow" data-id="arrow"><svg viewBox="0 0 40 40"><path d="M20 3 L34 32 L20 25 L6 32 Z"/></svg></div>
  <div class="gauge" data-id="gauge">
    <svg viewBox="0 0 130 130">
      <circle class="track" cx="65" cy="65" r="52" pathLength="100" />
      <circle class="fill" data-id="arc" cx="65" cy="65" r="52" />
    </svg>
    <div class="amount" data-id="boost">33</div>
    <div class="label" data-id="speed">Boost</div>
  </div>
  <div class="cam" data-id="cam"></div>
  <div class="prompts"><kbd data-id="key1"></kbd><span data-id="does1"></span><kbd data-id="key2"></kbd><span data-id="does2"></span></div>
  <div class="feed" data-id="feed" aria-live="polite"></div>
  <div class="call" data-id="call" aria-live="assertive"><div data-id="title"></div><p data-id="sub"></p></div>
  <div class="count" data-id="count"></div>
  <div class="respawn" data-id="respawn"></div>
  <div class="replay" data-id="replay"><b>Replay</b><span data-id="replayText"></span><i data-id="skip"></i></div>
`;

export const clockText = (seconds: number, up = false): string => {
  const s = up ? Math.floor(seconds) : Math.ceil(seconds - 1e-6);
  return `${up ? '+' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** The in-match display. Elements are only written when their value changes. */
export class Hud {
  private readonly el: Record<string, HTMLElement> = {};
  private readonly seen = new Map<string, string>();
  private tags: { el: HTMLElement; id: number }[] = [];
  private callTimer = 0;
  private device: Device = 'keyboard';

  constructor(private readonly root: HTMLElement, private readonly bindings: Bindings) {
    root.innerHTML = html;
    root.querySelectorAll<HTMLElement>('[data-id]').forEach((e) => { this.el[e.dataset.id!] = e; });
    this.el.arc.style.strokeDasharray = `${ARC} 999`;
  }

  show(visible: boolean): void { this.root.hidden = !visible; }

  private text(id: string, value: string): void {
    if (this.seen.get(id) === value) return;
    this.seen.set(id, value);
    this.el[id].textContent = value;
  }

  private toggle(id: string, name: string, on: boolean): void {
    const key = `${id}.${name}`;
    if (this.seen.get(key) === String(on)) return;
    this.seen.set(key, String(on));
    this.el[id].classList.toggle(name, on);
  }

  start(m: MatchState, names: string[], player: number, kind: Kind): void {
    this.root.dataset.kind = kind;
    this.text('does1', kind === 'training' ? 'Restart' : 'Reset');
    this.text('does2', kind === 'training' ? 'Skip' : 'Bring the ball');
    this.el.tags.replaceChildren();
    this.tags = m.cars.filter((c) => c.id !== player).map((c) => {
      const el = document.createElement('div');
      el.className = `tag ${c.team === 0 ? 'blue' : 'orange'}`;
      el.textContent = names[c.id];
      this.el.tags.append(el);
      return { el, id: c.id };
    });
    this.el.feed.replaceChildren();
    this.hideCall();
    this.count('');
    this.replay(null);
  }

  setDevice(device: Device): void { this.device = device; }

  private name(a: Action): string { return this.bindings.label(this.device, a); }

  update(m: MatchState, frame: Frame, player: number, project: Project, ballCam: boolean, dt: number): void {
    this.text('blue', String(m.score[0]));
    this.text('orange', String(m.score[1]));
    this.text('clock', clockText(m.clock, m.overtime));
    this.toggle('clock', 'urgent', !m.overtime && m.clock <= 10 && m.phase === 'play');
    this.toggle('clock', 'over', m.overtime);

    const me = frame.cars[player];
    const boost = Math.round(me.boost);
    this.text('boost', String(boost));
    const offset = String(Math.round((1 - me.boost / 100) * ARC));
    if (this.seen.get('arc') !== offset) { this.seen.set('arc', offset); this.el.arc.style.strokeDashoffset = offset; }
    this.toggle('gauge', 'empty', boost === 0);
    this.toggle('gauge', 'active', me.boosting);
    this.toggle('gauge', 'super', me.supersonic);
    this.text('speed', me.supersonic ? 'Supersonic' : 'Boost');
    this.text('key1', this.name('primary'));
    this.text('key2', this.name('secondary'));
    this.text('cam', `${this.name('camera')}  ${ballCam ? 'Ball cam' : 'Car cam'}`);

    const waiting = m.cars[player].demolished && m.phase === 'play';
    this.text('respawn', waiting ? `Demolished. Back in ${Math.max(1, Math.ceil(m.cars[player].respawn))}` : '');

    for (const t of this.tags) {
      const c = frame.cars[t.id];
      const p = project({ x: c.pos.x, y: c.pos.y + 0.95, z: c.pos.z });
      const on = p.front && !c.demolished && p.distance < 85;
      t.el.style.opacity = on ? String(Math.max(0.35, 1 - p.distance / 110)) : '0';
      if (on) t.el.style.transform = `translate(-50%, -100%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
    this.pointToBall(frame, project);

    if (this.callTimer > 0) { this.callTimer -= dt; if (this.callTimer <= 0) this.hideCall(); }
  }

  /** Where the player is in a training pack. */
  drill(t: Training): void {
    const total = t.pack.shots.length;
    this.text('pack', t.pack.name);
    this.text('shot', `Shot ${Math.min(t.index + 1, total)} of ${total}: ${t.shot.name}`);
    this.text('time', t.time > 0 ? t.time.toFixed(1) : '0.0');
    this.toggle('time', 'urgent', t.state === 'running' && t.time < 2);
    this.text('drillNote', `${t.score} made on the first try${t.state === 'waiting' ? '. Starts when you move.' : ''}`);
  }

  /** Put an arrow at the edge of the screen when the ball is out of view. */
  private pointToBall(frame: Frame, project: Project): void {
    const p = project(frame.ball.pos);
    const w = window.innerWidth;
    const h = window.innerHeight;
    const outside = !p.front || p.x < 0 || p.x > w || p.y < 0 || p.y > h;
    const on = frame.ball.active && outside;
    this.toggle('arrow', 'on', on);
    if (!on) return;
    let dx = p.x - w / 2;
    let dy = p.y - h / 2;
    if (!p.front) { dx = -dx; dy = Math.abs(dy) + h * 0.2; }
    // Leave more room at the top, where the score is.
    const k = Math.min((w / 2 - 60) / Math.max(Math.abs(dx), 1), (h / 2 - (dy < 0 ? 125 : 70)) / Math.max(Math.abs(dy), 1));
    this.el.arrow.style.transform = `translate(${(w / 2 + dx * k).toFixed(1)}px, ${(h / 2 + dy * k).toFixed(1)}px) translate(-50%, -50%) rotate(${Math.atan2(dx, -dy).toFixed(3)}rad)`;
  }

  /** A large message in the middle of the screen. */
  call(title: string, sub = '', color = '', seconds = 2.2): void {
    this.el.title.textContent = title;
    this.el.sub.textContent = sub;
    this.el.call.style.setProperty('--c', color || '#dfe9ff');
    this.el.call.classList.remove('on');
    void this.el.call.offsetWidth; // restart the entrance animation
    this.el.call.classList.add('on');
    this.callTimer = seconds;
  }

  hideCall(): void { this.el.call.classList.remove('on'); this.callTimer = 0; }

  count(text: string): void {
    this.el.count.textContent = text;
    this.el.count.classList.remove('on');
    if (!text) return;
    void this.el.count.offsetWidth;
    this.el.count.classList.add('on');
  }

  /** A short line in the event feed. */
  note(text: string, team: 0 | 1 | null): void {
    const line = document.createElement('div');
    line.className = team === null ? 'plain' : team === 0 ? 'blue' : 'orange';
    line.textContent = text;
    this.el.feed.append(line);
    while (this.el.feed.children.length > 4) this.el.feed.firstElementChild!.remove();
    setTimeout(() => line.remove(), 4200);
  }

  replay(text: string | null): void {
    this.root.classList.toggle('replaying', text !== null);
    this.text('replayText', text ?? '');
    this.skipHint();
  }

  /** The control or the device can change during a replay. */
  skipHint(): void { this.text('skip', `${this.name('jump')} to skip`); }
}
