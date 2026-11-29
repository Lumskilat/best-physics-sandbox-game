// Emberworks Foundry — Verlet physics engine, written from scratch.
// Points carry position + previous position; constraints hold them together.
// Fixed timestep, a few relaxation passes, circle-vs-segment collision.
import { W, GROUND_Y, GRAVITY, ITERATIONS } from './config.js';

export class Engine {
  constructor() {
    this.points = [];      // {x,y,ox,oy,r,pinned,metal,dead,mass}
    this.cons = [];        // {a,b,rest,stiff,breakable,breakAt,broken,dead,kind}
    this.segments = [];    // static {x1,y1,x2,y2,fric} — floor pieces, gorge walls
    this.events = [];      // {type:'break'|'impact'|'explode', x,y, mag}
    this.gravity = GRAVITY;
    this.wind = 0;         // px/s^2 sideways, toggled by the player
    this.gaps = [];        // floor holes: {x0, x1} where the floor is missing
    this.slowmo = false;
    this.time = 0;
    this.onBreak = null;   // (con) => void — sparks + snap sound
    this.onImpact = null;  // (x, y, mag) => void — dust + thud
  }

  addPoint(x, y, o = {}) {
    const p = {
      x, y, ox: x, oy: y,
      r: o.r ?? 6, pinned: !!o.pinned, metal: o.metal !== false,
      mass: o.mass ?? 1, dead: false, ghost: !!o.ghost,
    };
    this.points.push(p);
    return this.points.length - 1;
  }

  addConstraint(a, b, o = {}) {
    const pa = this.points[a], pb = this.points[b];
    const rest = o.rest ?? Math.hypot(pb.x - pa.x, pb.y - pa.y);
    const c = {
      a, b, rest, stiff: o.stiff ?? 1,
      breakable: !!o.breakable, breakAt: o.breakAt ?? 1.35,
      broken: false, dead: false, kind: o.kind ?? 'rod',
    };
    this.cons.push(c);
    return this.cons.length - 1;
  }

  addSegment(x1, y1, x2, y2, fric = 0.4) {
    this.segments.push({ x1, y1, x2, y2, fric });
  }

  // Move a point as if dragged: used by the grab tool.
  dragPoint(i, x, y) {
    const p = this.points[i];
    if (!p || p.dead) return;
    p.x = x; p.y = y; p.ox = x; p.oy = y;
  }

  step(dt) {
    this.time += dt;
    const g = this.gravity * dt * dt;
    const w = this.wind * dt * dt;
    for (const p of this.points) {
      if (p.dead || p.pinned) continue;
      const vx = (p.x - p.ox) * 0.995;
      const vy = (p.y - p.oy) * 0.995;
      p.ox = p.x; p.oy = p.y;
      p.x += vx + w;
      p.y += vy + g; // gravity is an acceleration: same for every point
    }
    this.applyForces(dt);
    for (let it = 0; it < ITERATIONS; it++) this.relax();
    this.collide();
  }

  // Per-part forces: rockets thrust, balloons lift, magnets pull, wheels drive.
  // parts: array of part objects with meta.flags the engine reads.
  applyForces(dt) {
    for (const part of this.parts || []) {
      if (part.dead) continue;
      const m = part.meta || {};
      if (m.thrust && part.pts.length >= 2) {
        // thrust along the part's axis, nose-ward (nose point minus tail)
        const a = this.points[part.pts[0]], b = this.points[part.pts[1]];
        if (!a || !b || a.dead || b.dead) continue;
        let dx = a.x - b.x, dy = a.y - b.y;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len; dy /= len;
        const f = m.thrust * dt * dt;
        for (const i of part.pts) {
          const p = this.points[i];
          if (!p || p.dead || p.pinned) continue;
          p.x += dx * f; p.y += dy * f;
        }
        part.flame = { x: b.x, y: b.y, dx, dy };
      } else {
        part.flame = null;
      }
      if (m.lift && part.pts.length) {
        const p = this.points[part.pts[0]];
        if (p && !p.dead && !p.pinned) p.y -= m.lift * dt * dt;
      }
      if (m.magnet && part.pts.length) {
        const c = this.points[part.pts[0]];
        if (!c || c.dead) continue;
        for (const p of this.points) {
          if (p.dead || p.pinned || !p.metal || p === c) continue;
          const dx = c.x - p.x, dy = c.y - p.y;
          const d2 = dx * dx + dy * dy;
          const R = m.magnet;
          if (d2 < R * R && d2 > 64) {
            const d = Math.sqrt(d2);
            const f = (1 - d / R) * 2600 * dt * dt;
            p.x += (dx / d) * f; p.y += (dy / d) * f;
          }
        }
      }
      if (m.drive && part.pts.length >= 2) {
        // wheel: spin rim points around the axle — but only while the wheel
        // touches the ground, or a spinning wheel would fling the cart.
        const axle = this.points[part.pts[0]];
        if (!axle || axle.dead) continue;
        if (axle.y < GROUND_Y - (m.r || 20) - 14) continue;
        const w = m.drive * dt;
        for (let k = 1; k < part.pts.length; k++) {
          const p = this.points[part.pts[k]];
          if (!p || p.dead) continue;
          const dx = p.x - axle.x, dy = p.y - axle.y;
          const r = Math.hypot(dx, dy) || 1;
          const tx = -dy / r, ty = dx / r;
          p.x += tx * w * r * 0.03; p.y += ty * w * r * 0.03;
        }
      }
    }
  }

  relax() {
    for (const c of this.cons) {
      if (c.dead || c.broken) continue;
      const a = this.points[c.a], b = this.points[c.b];
      if (!a || !b || a.dead || b.dead) continue;
      let dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      if (c.breakable && dist / c.rest > c.breakAt) {
        c.broken = true;
        this.events.push({ type: 'break', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, mag: 1 });
        if (this.onBreak) this.onBreak(c);
        continue;
      }
      const diff = ((dist - c.rest) / dist) * c.stiff;
      const wa = a.pinned ? 0 : 1, wb = b.pinned ? 0 : 1;
      const sum = wa + wb;
      if (!sum) continue;
      const fa = (wa / sum) * diff, fb = (wb / sum) * diff;
      a.x += dx * fa; a.y += dy * fa;
      b.x -= dx * fb; b.y -= dy * fb;
    }
  }

  collide() {
    for (const p of this.points) {
      if (p.dead || p.pinned) continue;
      // walls — reflect with a little restitution, or a fast body gets
      // crushed against the wall and flips around
      if (p.x < p.r) { p.ox = p.r + (p.x - p.ox) * 0.3; p.x = p.r; }
      if (p.x > W - p.r) { p.ox = W - p.r + (p.x - p.ox) * 0.3; p.x = W - p.r; }
      // floor — but not where the ground has a gap (gorge / chasm)
      const overGap = this.gaps.some((gp) => p.x > gp.x0 && p.x < gp.x1);
      if (!overGap && p.y > GROUND_Y - p.r) {
        const impact = Math.abs(p.y - p.oy);
        if (impact > 9 && this.onImpact) this.onImpact(p.x, GROUND_Y, Math.min(1, impact / 26));
        p.oy = GROUND_Y - p.r + (p.y - p.oy) * 0.2; // small bounce
        p.y = GROUND_Y - p.r;
        p.ox = p.x - (p.x - p.ox) * 0.55; // ground friction
      }
      // static segments (gorge edges, platforms)
      for (const s of this.segments) {
        const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
        let nx = p.x - cx, ny = p.y - cy;
        const d = Math.hypot(nx, ny);
        if (d < p.r && d > 0.0001) {
          nx /= d; ny /= d;
          p.x = cx + nx * p.r; p.y = cy + ny * p.r;
          // friction along the segment
          const vx = p.x - p.ox, vy = p.y - p.oy;
          const along = vx * dx / Math.sqrt(len2) + vy * dy / Math.sqrt(len2);
          p.ox = p.x - (vx - (dx / Math.sqrt(len2)) * along * s.fric * 0.4);
          p.oy = p.y - (vy - (dy / Math.sqrt(len2)) * along * s.fric * 0.4);
        }
      }
    }
    // point-vs-point: stacked boxes and piles need this, or parts pass
    // through each other. Pairs already joined by a constraint are skipped.
    const linked = new Set();
    for (const c of this.cons) {
      if (c.dead || c.broken) continue;
      linked.add(c.a < c.b ? `${c.a}:${c.b}` : `${c.b}:${c.a}`);
    }
    const n = this.points.length;
    for (let i = 0; i < n; i++) {
      const a = this.points[i];
      if (a.dead) continue;
      for (let j = i + 1; j < n; j++) {
        if (linked.has(`${i}:${j}`)) continue;
        const b = this.points[j];
        if (b.dead) continue;
        const rr = a.r + b.r;
        const dx0 = b.x - a.x, dy0 = b.y - a.y;
        const d2 = dx0 * dx0 + dy0 * dy0;
        if (d2 >= rr * rr) continue;
        // Coincident points (d ~ 0) have no normal: separate vertically.
        const d = Math.sqrt(d2);
        const nx = d > 0.0001 ? dx0 / d : 0;
        const ny = d > 0.0001 ? dy0 / d : -1;
        const overlap = rr - d;
        const wa = a.pinned ? 0 : 1, wb = b.pinned ? 0 : 1;
        const sum = wa + wb;
        if (!sum) continue;
        // velocities before the push, to strip the approaching part after
        const vax = a.x - a.ox, vay = a.y - a.oy;
        const vbx = b.x - b.ox, vby = b.y - b.oy;
        const pax = -nx * overlap * (wa / sum), pay = -ny * overlap * (wa / sum);
        const pbx = nx * overlap * (wb / sum), pby = ny * overlap * (wb / sum);
        a.x += pax; a.y += pay;
        b.x += pbx; b.y += pby;
        // Move the previous positions along too: the push is a position
        // correction, not a velocity, or the contact injects energy.
        a.ox += pax; a.oy += pay;
        b.ox += pbx; b.oy += pby;
        // Strip the velocity that was driving the points into each other,
        // or a resting stack accumulates speed and starts jittering.
        // Also damp the relative sliding velocity (friction): without it,
        // stacked bricks walk sideways off each other.
        const rvn = (vbx - vax) * nx + (vby - vay) * ny;
        const tx = -ny, ty = nx;
        const rvt = (vbx - vax) * tx + (vby - vay) * ty;
        if (rvn < 0) {
          // approaching: slow a along -n and b along +n until they stop
          // closing on each other
          const c = -rvn;
          a.ox += nx * c * (wa / sum); a.oy += ny * c * (wa / sum);
          b.ox -= nx * c * (wb / sum); b.oy -= ny * c * (wb / sum);
        }
        // A hard hit from a heavy ball on a brick corner cracks the mortar
        // at that corner — the corner-point equivalent of the rod impact
        // snap below. A ball flung at the tower's flank usually grazes a
        // corner first, and point-vs-point strips its speed before the rod
        // is ever reached, so without this the flank hit does nothing.
        // Threshold 3 px/step (180 px/s): well above a resting contact
        // (~0.4 px/step of gravity) but low enough that a modest fling
        // cracks the wall instead of bouncing off it.
        if (rvn < -3) {
          if (this.isBallPoint(a) && !this.isBallPoint(b)) this.snapMortarAt(j, 2);
          else if (this.isBallPoint(b) && !this.isBallPoint(a)) this.snapMortarAt(i, 2);
        }
        if (rvt !== 0) {
          const f = rvt * 0.25;
          a.ox -= tx * f * (wa / sum); a.oy -= ty * f * (wa / sum);
          b.ox += tx * f * (wb / sum); b.oy += ty * f * (wb / sum);
        }
      }
    }
    // point-vs-rod: a point resting on another part's edge (a box on a box,
    // a wheel on a plank bridge) needs the edge as a surface, not just the
    // edge's endpoints. Same-part pairs are skipped (owner tags). Note: parts
    // joined by a constraint (mortar joints, a wheel bolted to a cart) are
    // NOT skipped — skipping them removed all contact between tower bricks.
    for (let pi = 0; pi < n; pi++) {
      const p = this.points[pi];
      if (p.dead || p.pinned) continue;
      for (const c of this.cons) {
        if (c.dead || c.broken) continue;
        if (c.owner !== undefined && c.owner === p.owner) continue;
        const a = this.points[c.a], b = this.points[c.b];
        if (!a || !b || a.dead || b.dead) continue;
        if (c.a === pi || c.b === pi) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = a.x + dx * t, cy = a.y + dy * t;
        let nx = p.x - cx, ny = p.y - cy;
        const d = Math.hypot(nx, ny);
        if (d >= p.r) continue;
        if (d > 0.0001) { nx /= d; ny /= d; }
        else { nx = 0; ny = -1; } // exactly on the rod: push up
        const vx = p.x - p.ox, vy = p.y - p.oy;
        const pushX = cx + nx * p.r - p.x;
        const pushY = cy + ny * p.r - p.y;
        // Newton's third law: the rod takes part of the push, so a heavy
        // ball dropped on a brick edge actually knocks the brick. Before,
        // only the point moved and an impact on an edge did nothing at all
        // — balls bounced off the tower without breaking a single tie.
        // Split the push by mass (point vs the rod's two endpoints); pinned
        // endpoints take none. Both sides move as a position correction,
        // not a velocity, like the point's push above.
        const mP = p.mass ?? 1;
        const mA = a.pinned ? 0 : (a.mass ?? 1);
        const mB = b.pinned ? 0 : (b.mass ?? 1);
        const mR = mA + mB;
        const rodShare = mR > 0 ? mP / (mP + mR) : 0;
        const ptShare = 1 - rodShare;
        p.x += pushX * ptShare; p.y += pushY * ptShare;
        p.ox += pushX * ptShare; p.oy += pushY * ptShare;
        if (rodShare > 0) {
          const rx = -pushX * rodShare, ry = -pushY * rodShare;
          if (mA > 0) { a.x += rx; a.y += ry; a.ox += rx; a.oy += ry; }
          if (mB > 0) { b.x += rx; b.y += ry; b.ox += rx; b.oy += ry; }
        }
        // Strip the velocity into the surface (inelastic contact) and keep
        // 60% of the tangential velocity (friction along the rod).
        // On a real impact (|vn| above a resting-contact threshold), the
        // rod takes momentum too — an elastic normal response by mass — so
        // a fast ball knocks the brick instead of just stopping dead. The
        // point keeps part of its normal velocity and the rod's endpoints
        // gain the rest; at resting speeds (|vn| small) nothing is
        // transferred, so a standing tower is not pumped with energy.
        const vn = vx * nx + vy * ny;
        const tx = -ny, ty = nx;
        const vt = vx * tx + vy * ty;
        let vnP = vn < 0 ? 0 : vn;
        if (vn < -2 && mR > 0) {
          const vax = a.x - a.ox, vay = a.y - a.oy;
          const vbx = b.x - b.ox, vby = b.y - b.oy;
          const v2 = ((vax + vbx) / 2) * nx + ((vay + vby) / 2) * ny;
          const e = 0.5;
          vnP = (mP * vn + mR * v2 + mR * e * (v2 - vn)) / (mP + mR);
          const vnR = (mP * vn + mR * v2 + mP * e * (vn - v2)) / (mP + mR);
          const dvn = vnR - v2;
          if (mA > 0) { a.ox = a.x - (vax + dvn * nx); a.oy = a.y - (vay + dvn * ny); }
          if (mB > 0) { b.ox = b.x - (vbx + dvn * nx); b.oy = b.y - (vby + dvn * ny); }
        }
        p.ox = p.x - (vnP * nx + vt * tx * 0.6);
        p.oy = p.y - (vnP * ny + vt * ty * 0.6);
        // A hard hit from a heavy ball cracks the mortar holding the struck
        // brick. The tower is a triangulated truss: a 14 px/step drop
        // stretches its ties at most ~1.1x, so stretch alone can never
        // break them and a ball just bounces off. The impact itself has to
        // snap the ties at the hit brick. Only balls do this — brick-on-
        // brick blast debris must not shatter the wall on its own — and
        // only mortar ties snap, so planks, ropes and carts are untouched.
        if (vn < -3 && this.isBallPoint(p)) this.snapMortar(c.a, c.b, 2);
      }
    }
  }

  // Snap up to `max` breakable mortar ties attached to one point.
  snapMortarAt(idx, max = 2) {
    let n = 0;
    for (const c of this.cons) {
      if (n >= max) break;
      if (c.dead || c.broken || !c.breakable) continue;
      if (!c.kind || !c.kind.startsWith('mortar')) continue;
      if (c.a !== idx && c.b !== idx) continue;
      c.broken = true;
      n++;
      const pa = this.points[c.a], pb = this.points[c.b];
      this.events.push({ type: 'break', x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, mag: 1 });
      if (this.onBreak) this.onBreak(c);
    }
  }

  // Snap up to `maxPerEnd` breakable mortar ties attached to each of the
  // two endpoints of a struck rod. Fires the same break event as a stretch
  // break in relax(), so sparks and the snap sound play.
  snapMortar(aIdx, bIdx, maxPerEnd = 2) {
    this.snapMortarAt(aIdx, maxPerEnd);
    this.snapMortarAt(bIdx, maxPerEnd);
  }

  // True when the point belongs to a ball part (heavy wrecking ball).
  isBallPoint(p) {
    if (!this.parts) return false;
    const part = this.parts.find((pt) => pt.id === p.owner);
    return !!part && part.type === 'ball';
  }

  // Remove a part's points/constraints from the simulation.
  killPart(part) {
    part.dead = true;
    for (const i of part.pts) if (this.points[i]) this.points[i].dead = true;
    for (const i of part.cons) if (this.cons[i]) this.cons[i].dead = true;
  }
}
