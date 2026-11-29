// Emberworks Foundry — the world: scenes, challenges, goals, stars, particles.
// Owns the engine, every part, explosions, and the win checks.
import { W, H, GROUND_Y, rng } from './config.js';
import { Engine } from './physics.js';
import * as P from './parts.js';

export const MODES = { FREE: 'free', FURNACE: 'furnace', GAP: 'gap', BRIDGE: 'bridge' };

const CHALLENGES = {
  furnace: {
    title: 'Topple the Furnace',
    goal: 'Knock the glowing tower down using at most 5 parts. Bombs work best — heavy balls can help push the rubble.',
    maxParts: 5,
  },
  gap: {
    title: 'Gap Runner',
    goal: 'Get the cart across the gap to the flag. Add rockets, planks or balloons — anything goes.',
    maxParts: 99,
  },
  bridge: {
    title: 'Bridge the Gorge',
    goal: 'Build a bridge the cart can drive across. Ropes and planks, pinned to both banks.',
    maxParts: 12,
  },
};

export function starsFor(mode) {
  try { return JSON.parse(localStorage.getItem('emberworks-stars') || '{}')[mode] || 0; } catch { return 0; }
}
export function saveStars(mode, n) {
  try {
    const all = JSON.parse(localStorage.getItem('emberworks-stars') || '{}');
    all[mode] = Math.max(all[mode] || 0, n);
    localStorage.setItem('emberworks-stars', JSON.stringify(all));
  } catch { /* storage unavailable */ }
}

export class World {
  constructor() {
    this.engine = new Engine();
    this.engine.parts = this.parts = [];
    this.particles = [];
    this.mode = MODES.FREE;
    this.placed = 0;          // parts placed this challenge
    this.score = 0;
    this.won = false;
    this.winAt = 0;
    this.shake = 0;
    this.hitstop = 0;
    this.time = 0;
    this.flagX = 0;
    this.gap = null;          // {x, w} when the ground has a gap
    this.towerTop = 0;
    this.seed = 1;
    this.sfx = null;
    this._rng = null;         // seeded RNG in shot mode; Math.random otherwise
    this._breakLog = [];      // {t, x, y} of recent mortar breaks (collapse watch)
    this._lastBurstAt = -10;  // world.time of the last collapse burst
    this.engine.onBreak = (c) => this.noteBreak(c);
    this.engine.onImpact = (x, y, mag) => {
      if (mag > 0.35) {
        this.dust(x, y, mag);
        if (this.sfx) this.sfx.play(mag > 0.7 ? 'clank' : 'thud', mag);
        if (mag > 0.75) this.hitstop = Math.max(this.hitstop, 2);
        // a really hard landing rumbles the camera a little
        if (mag > 0.75) this.shake = Math.max(this.shake, 5);
      }
    };
  }

  // Seeded randomness for shot mode: screenshots must re-render identically,
  // so particle scatter uses this instead of Math.random when set. Live play
  // never sets it and keeps Math.random. clear() deliberately does NOT reset
  // it — the shot scenes rebuild the world after it is set.
  setDeterministic(seed) { this._rng = rng(seed); }
  rnd() { return this._rng ? this._rng() : Math.random(); }

  // A constraint broke: log mortar breaks so a big collapse (many ties
  // snapping in a short window) can be recognised in step(). The snap sound
  // itself comes from the break-event drain in step().
  noteBreak(c) {
    if (!c || !c.kind || !c.kind.startsWith('mortar')) return;
    const pa = this.engine.points[c.a], pb = this.engine.points[c.b];
    if (!pa || !pb) return;
    this._breakLog.push({ t: this.time, x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 });
  }

  addPart(part) {
    this.parts.push(part);
    // Weld a plank's ends to the ends of planks already here: a deck built
    // from separate planks end-to-end is only as strong as its joints, and
    // an unwelded joint opens under the cart until the cart falls through
    // it. A weld is a pinned, unbreakable tie between two endpoints that
    // land within 8px of each other, so the deck behaves as one beam; the
    // planks themselves still break under a bomb (their segments are
    // breakable), so the weld does not make a bridge indestructible.
    if (part.type === 'plank' && part.pts.length >= 2) {
      const ends = [part.pts[0], part.pts[part.pts.length - 1]];
      for (const other of this.parts) {
        if (other === part || other.type !== 'plank' || other.pts.length < 2) continue;
        const oEnds = [other.pts[0], other.pts[other.pts.length - 1]];
        for (const a of ends) {
          for (const b of oEnds) {
            const pa = this.engine.points[a], pb = this.engine.points[b];
            if (!pa || !pb) continue;
            const d = Math.hypot(pa.x - pb.x, pa.y - pb.y);
            if (d > 8) continue;
            let welded = false;
            for (const c of this.engine.cons) {
              if (!c.dead && !c.broken && ((c.a === a && c.b === b) || (c.a === b && c.b === a))) { welded = true; break; }
            }
            if (!welded) {
              const ci = this.engine.addConstraint(a, b, { stiff: 1 });
              this.engine.cons[ci].owner = part.id;
              part.cons.push(ci);
            }
          }
        }
      }
    }
    return part;
  }

  removePart(part) {
    this.engine.killPart(part);
    this.parts = this.parts.filter((p) => p !== part);
    this.engine.parts = this.parts;
  }

  clear() {
    this.engine = new Engine();
    this.engine.parts = this.parts = [];
    this.particles = [];
    this.placed = 0;
    this.won = false;
    this.score = 0;
    this.shake = 0;
    this.hitstop = 0;
    this.gap = null;
    this.flagX = 0;
    this._breakLog = [];
    this._lastBurstAt = -10;
    this.engine.onBreak = (c) => this.noteBreak(c);
    this.engine.onImpact = (x, y, mag) => {
      if (mag > 0.35) {
        this.dust(x, y, mag);
        if (this.sfx) this.sfx.play(mag > 0.7 ? 'clank' : 'thud', mag);
        if (mag > 0.75) this.hitstop = Math.max(this.hitstop, 2);
        if (mag > 0.75) this.shake = Math.max(this.shake, 5);
      }
    };
  }

  // ---- scenes ------------------------------------------------------------
  loadDemo(seed = 7) {
    this.clear();
    this.mode = MODES.FREE;
    const r = rng(seed);
    // furnace tower on the right, glowing bricks
    for (const p of P.makeTower(this.engine, 1020, GROUND_Y, 6, 3)) this.addPart(p);
    // a cart that drives itself along the floor
    const { body, wheels } = P.makeCart(this.engine, 240, GROUND_Y);
    this.addPart(body); wheels.forEach((w) => this.addPart(w));
    // a rocket cart parked on a ramp of planks — shallow angle so it flies
    // across the yard (a steep rocket leaves the screen in under a second)
    const rk = P.makeRocket(this.engine, 430, GROUND_Y - 60, -0.35);
    this.addPart(rk);
    this.addPart(P.makePlank(this.engine, 420, GROUND_Y - 4, 560, GROUND_Y - 90));
    // a balloon drifting up, a rope swing from a pin (spawned low so it
    // is still in the cover shot's zoomed frame at capture)
    this.addPart(P.makeBalloon(this.engine, 700, 430));
    const pin = P.makePin(this.engine, 880, 120);
    this.addPart(pin);
    const rope = P.makeRope(this.engine, 880, 120, 880, 300);
    this.addPart(rope);
    this.addPart(P.makeBall(this.engine, 880, 330, 16));
    // scattered crates and balls for instant chaos
    for (let i = 0; i < 5; i++) {
      this.addPart(P.makeBox(this.engine, 150 + r() * 700, 200 + r() * 200, 40 + r() * 20, 40 + r() * 20, r() * 0.6, 'crate'));
    }
    this.towerTop = GROUND_Y - 6 * 26;
  }

  loadChallenge(mode) {
    this.clear();
    this.mode = mode;
    if (mode === MODES.FURNACE) {
      for (const p of P.makeTower(this.engine, 1000, GROUND_Y, 7, 3)) this.addPart(p);
      this.towerTop = GROUND_Y - 7 * 26;
      this.flagX = 1000;
    } else if (mode === MODES.GAP) {
      this.gap = { x: 540, w: 340 };
      this.engine.gaps = [{ x0: 540, x1: 880 }];
      P.addGapSegments(this.engine, 540, 340);
      const { body, wheels } = P.makeCart(this.engine, 300, GROUND_Y);
      this.addPart(body); wheels.forEach((w) => this.addPart(w));
      this.flagX = 1080;
    } else if (mode === MODES.BRIDGE) {
      this.gap = { x: 460, w: 400 };
      this.engine.gaps = [{ x0: 460, x1: 860 }];
      P.addGapSegments(this.engine, 460, 400);
      const { body, wheels } = P.makeCart(this.engine, 300, GROUND_Y);
      this.addPart(body); wheels.forEach((w) => this.addPart(w));
      this.addPart(P.makePin(this.engine, 460, GROUND_Y - 10));
      this.addPart(P.makePin(this.engine, 860, GROUND_Y - 10));
      this.flagX = 1080;
    }
  }

  challengeInfo() {
    return CHALLENGES[this.mode] || null;
  }

  // ---- per-frame ---------------------------------------------------------
  step(dt) {
    this.time += dt;
    // bombs: fuse counts down, then detonate
    for (const part of [...this.parts]) {
      if (part.type === 'bomb' && !part.dead) {
        part.meta.fuse -= dt;
        if (part.meta.fuse <= 0) this.explode(part);
      }
    }
    this.engine.step(dt);
    // Collapse watch: many mortar ties snapping inside half a second means
    // a structure is coming down, not a single joint popping. One burst per
    // collapse (0.5 s cooldown), scaled to how many ties went, centred on
    // where they broke. Cosmetic only — particles and shake never feed back
    // into the simulation.
    const recent = this._breakLog.filter((b) => this.time - b.t <= 0.5);
    this._breakLog = recent;
    if (recent.length >= 8 && this.time - this._lastBurstAt > 0.5) {
      let cx = 0, cy = 0;
      for (const b of recent) { cx += b.x; cy += b.y; }
      this.collapseBurst(cx / recent.length, cy / recent.length, recent.length);
      this._lastBurstAt = this.time;
      this._breakLog = [];
    }
    // parts that fell out of the world (into the gorge) are cleaned up
    for (const part of [...this.parts]) {
      if (part.dead || !part.pts.length) continue;
      let allBelow = true;
      for (const i of part.pts) {
        const p = this.engine.points[i];
        if (p && !p.dead && p.y < H + 200) { allBelow = false; break; }
      }
      if (allBelow) this.removePart(part);
    }
    // drain engine events into particles/sound
    for (const ev of this.engine.events) {
      if (ev.type === 'break') {
        this.sparks(ev.x, ev.y, 10);
        if (this.sfx) this.sfx.play('snap', 0.7);
      }
    }
    this.engine.events.length = 0;
    // particles
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vy += (pt.grav ?? 500) * dt;
      pt.vx *= 0.99;
      if (pt.ring) pt.size += 900 * dt; // shockwave ring expands as it fades
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    // rocket flames
    for (const part of this.parts) {
      if (part.flame) {
        const f = part.flame;
        for (let i = 0; i < 3; i++) {
          this.particles.push({
            x: f.x + (this.rnd() - 0.5) * 8, y: f.y + (this.rnd() - 0.5) * 8,
            vx: -f.dx * 160 + (this.rnd() - 0.5) * 60, vy: -f.dy * 160 + (this.rnd() - 0.5) * 60,
            life: 0.35 + this.rnd() * 0.25, size: 4 + this.rnd() * 5,
            color: this.rnd() < 0.5 ? '#ff9d00' : '#ffd166', grav: -200,
          });
        }
      }
    }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);
    if (this.hitstop > 0) this.hitstop--;
    this.checkWin();
  }

  // A structure just came down: dust that billows and hangs, bright embers
  // thrown clear, brick-coloured debris chunks arcing out, and a shockwave
  // ring — plus a shake proportional to the collapse, capped so the frame
  // stays readable. All counts scale with how many ties snapped.
  collapseBurst(cx, cy, count) {
    const n = Math.min(count, 40);
    const dustN = Math.min(26, 6 + Math.floor(n / 2));
    for (let i = 0; i < dustN; i++) {
      const a = this.rnd() * Math.PI * 2;
      const sp = 40 + this.rnd() * 160;
      this.particles.push({
        x: cx + (this.rnd() - 0.5) * 110, y: cy + (this.rnd() - 0.5) * 70,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5 - 50,
        life: 0.9 + this.rnd() * 0.8, size: 7 + this.rnd() * 8,
        color: ['#8a7f78', '#6b5d52', '#a08b74'][i % 3], grav: -40,
      });
    }
    const embN = Math.min(18, 4 + Math.floor(n / 3));
    for (let i = 0; i < embN; i++) {
      const a = this.rnd() * Math.PI * 2;
      const sp = 180 + this.rnd() * 320;
      this.particles.push({
        x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 100,
        life: 0.4 + this.rnd() * 0.5, size: 2 + this.rnd() * 3,
        color: ['#ff9d00', '#ffd166', '#ff5d3a'][i % 3], grav: 600,
      });
    }
    const chipN = Math.min(14, 3 + Math.floor(n / 5));
    for (let i = 0; i < chipN; i++) {
      const a = -Math.PI / 2 + (this.rnd() - 0.5) * Math.PI * 1.4;
      const sp = 120 + this.rnd() * 260;
      this.particles.push({
        x: cx + (this.rnd() - 0.5) * 60, y: cy + (this.rnd() - 0.5) * 40,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.6 + this.rnd() * 0.6, size: 4 + this.rnd() * 4,
        color: ['#8a3b2e', '#a9713d', '#5c4033'][i % 3], grav: 900,
      });
    }
    this.particles.push({ x: cx, y: cy, vx: 0, vy: 0, life: 0.5, size: 36, color: '#ffd166', grav: 0, ring: true });
    this.shake = Math.min(16, Math.max(this.shake, 5 + Math.min(7, n * 0.15)));
  }

  explode(part) {
    const pt = this.engine.points[part.pts[0]];
    if (!pt) return;
    const { x, y } = pt;
    this.removePart(part);
    this.shake = 14;
    this.hitstop = 3;
    if (this.sfx) this.sfx.play('boom', 1);
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.22, size: 120, color: '#ffe9a8', grav: 0, flash: true });
    for (let i = 0; i < 42; i++) {
      const a = this.rnd() * Math.PI * 2;
      const sp = 120 + this.rnd() * 420;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
        life: 0.5 + this.rnd() * 0.7, size: 2 + this.rnd() * 4,
        color: ['#ff9d00', '#ffd166', '#ff5d3a', '#8a7f78'][i % 4], grav: 500,
      });
    }
    // radial impulse on nearby points — strong enough to throw bricks
    // clear of the blast and shatter the tower's mortar, so a bomb at the
    // foot actually brings the wall down instead of just leaning it
    for (const p of this.engine.points) {
      if (p.dead || p.pinned) continue;
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d < 300 && d > 1) {
        const f = (1 - d / 300) * 72;
        p.x += (dx / d) * f; p.y += (dy / d) * f - 6;
      }
    }
  }

  sparks(x, y, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * Math.PI * 2;
      const sp = 60 + this.rnd() * 220;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.3 + this.rnd() * 0.4, size: 2 + this.rnd() * 2,
        color: '#ffd166', grav: 700,
      });
    }
  }

  dust(x, y, mag) {
    for (let i = 0; i < Math.round(4 + mag * 8); i++) {
      this.particles.push({
        x: x + (this.rnd() - 0.5) * 24, y: y - 4,
        vx: (this.rnd() - 0.5) * 90, vy: -20 - this.rnd() * 60,
        life: 0.4 + this.rnd() * 0.4, size: 3 + this.rnd() * 5,
        color: '#8a7f78', grav: -60,
      });
    }
  }

  burst(x, y, kind) {
    if (x !== null && this.sfx) this.sfx.play(kind, 0.6);
  }

  // ---- win checks --------------------------------------------------------
  towerHeight() {
    let top = GROUND_Y;
    for (const part of this.parts) {
      if (!part.meta.tower || part.dead) continue;
      for (const i of part.pts) {
        const p = this.engine.points[i];
        if (p && !p.dead) top = Math.min(top, p.y);
      }
    }
    return GROUND_Y - top;
  }

  cartX() {
    for (const part of this.parts) {
      if (part.meta.isCart && !part.dead) {
        // centre of the body, not one corner — a tumbling corner must not
        // trigger the win on its own
        let sx = 0, n = 0;
        for (const i of part.pts) {
          const p = this.engine.points[i];
          if (p && !p.dead) { sx += p.x; n++; }
        }
        return n ? sx / n : 0;
      }
    }
    return 0;
  }

  checkWin() {
    if (this.won || this.mode === MODES.FREE) return;
    let win = false;
    if (this.mode === MODES.FURNACE) {
      // The tower is down when it is flat (height under 80) — or when it
      // is destroyed: half its mortar snapped (80 of 160 ties) and it has
      // lost a third of its height. A blast can leave a tall heap of loose
      // bricks (height ~118) that is plainly no longer a standing wall, so
      // height alone is too brittle a detector for a chaotic pile.
      const h = this.towerHeight();
      let brokenMortar = 0;
      for (const c of this.engine.cons) {
        if (c.broken && c.kind && c.kind.startsWith('mortar')) brokenMortar++;
      }
      win = h < 80 || (brokenMortar >= 80 && h < 130);
    } else if (this.mode === MODES.GAP || this.mode === MODES.BRIDGE) {
      win = this.cartX() > this.flagX;
    }
    if (win) {
      this.won = true;
      this.winAt = this.time;
      const stars = Math.max(1, 3 - Math.floor(this.placed / 3));
      saveStars(this.mode, stars);
      this.score = stars * 100 + Math.max(0, 300 - Math.round(this.time) * 2);
      if (this.sfx) this.sfx.play('win', 1);
    }
  }
}
