// Emberworks Foundry — part factories. Each part is a bundle of engine points
// and constraints plus metadata the engine and renderer read.
// A part: { id, type, pts:[pointIdx], cons:[conIdx], meta:{...}, w,h, angle }
import { GROUND_Y } from './config.js';

let NEXT_ID = 1;

// Tag every point/constraint with its part id, so the engine can tell a
// part's own edges apart from other parts' edges in collisions.
function tag(e, part) {
  for (const i of part.pts) if (e.points[i]) e.points[i].owner = part.id;
  for (const i of part.cons) if (e.cons[i]) e.cons[i].owner = part.id;
  return part;
}

function base(e, type, pts, cons, meta = {}) {
  return tag(e, { id: NEXT_ID++, type, pts, cons, meta, dead: false, flame: null });
}

function boxPoints(e, cx, cy, w, h, angle = 0, pr = 5) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const hw = w / 2, hh = h / 2;
  const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  const idx = corners.map(([lx, ly]) => e.addPoint(
    cx + lx * c - ly * s, cy + lx * s + ly * c, { r: pr, mass: 1.2 }));
  const ci = [];
  for (let i = 0; i < 4; i++) ci.push(e.addConstraint(idx[i], idx[(i + 1) % 4]));
  ci.push(e.addConstraint(idx[0], idx[2])); // cross braces keep it rigid
  ci.push(e.addConstraint(idx[1], idx[3]));
  return { idx, ci };
}

export function makeBox(e, x, y, w = 46, h = 46, angle = 0, kind = 'crate', pr = 5) {
  const { idx, ci } = boxPoints(e, x, y, w, h, angle, pr);
  const p = base(e, 'box', idx, ci, { kind });
  p.w = w; p.h = h; p.angle = angle;
  return p;
}

export function makePlank(e, x1, y1, x2, y2, breakable = true) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.min(6, Math.round(len / 34)));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(e.addPoint(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, { r: 4, mass: 0.9 }));
  }
  const ci = [];
  for (let i = 0; i < n; i++) {
    ci.push(e.addConstraint(pts[i], pts[i + 1], { breakable, breakAt: 1.45 }));
  }
  ci.push(e.addConstraint(pts[0], pts[n], { stiff: 0.9 })); // spine
  const p = base(e, 'plank', pts, ci, { breakable });
  p.len = len;
  return p;
}

export function makeBall(e, x, y, r = 18) {
  // A heavy wrecking ball (mass 8, ~6x a brick corner): it carries enough
  // momentum to knock bricks and crack mortar on a hard hit, where a
  // light ball just bounced off. See Engine's point-vs-rod impact snap.
  const i = e.addPoint(x, y, { r, mass: 8 });
  return base(e, 'ball', [i], [], { r });
}

export function makeWheel(e, x, y, r = 22, drive = 0) {
  const axle = e.addPoint(x, y, { r: 5, mass: 1.6 });
  const rim = [];
  const N = 8;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    rim.push(e.addPoint(x + Math.cos(a) * r, y + Math.sin(a) * r, { r: 5, mass: 0.7 }));
  }
  const ci = [];
  for (let k = 0; k < N; k++) {
    ci.push(e.addConstraint(axle, rim[k]));
    ci.push(e.addConstraint(rim[k], rim[(k + 1) % N]));
  }
  const p = base(e, 'wheel', [axle, ...rim], ci, { drive, r });
  p.r = r;
  return p;
}

export function makeRope(e, x1, y1, x2, y2, anchorStart = null, anchorEnd = null) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(3, Math.min(14, Math.round(len / 16)));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(e.addPoint(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, { r: 3, mass: 0.35, metal: false }));
  }
  const ci = [];
  for (let i = 0; i < n; i++) ci.push(e.addConstraint(pts[i], pts[i + 1], { stiff: 1, breakable: true, breakAt: 1.6 }));
  const p = base(e, 'rope', pts, ci, { slack: len });
  // tie each end to the nearest point of the part under that end, if any
  for (const [end, anchor] of [[0, anchorStart], [n, anchorEnd]]) {
    if (!anchor) continue;
    const tail = pts[end];
    let best = -1, bd = 1e9;
    for (const i of anchor.pts) {
      const q = e.points[i];
      if (!q || q.dead) continue;
      const d = Math.hypot(q.x - e.points[tail].x, q.y - e.points[tail].y);
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0) p.cons.push(e.addConstraint(tail, best, { stiff: 1 }));
  }
  tag(e, p);
  return p;
}

export function makeSpring(e, x1, y1, x2, y2) {
  const a = e.addPoint(x1, y1, { r: 5, mass: 0.8 });
  const b = e.addPoint(x2, y2, { r: 5, mass: 0.8 });
  const c = e.addConstraint(a, b, { stiff: 0.12, kind: 'spring' });
  return base(e, 'spring', [a, b], [c], { rest: Math.hypot(x2 - x1, y2 - y1) });
}

export function makeRocket(e, x, y, angle = 0) {
  // nose point first, tail second — the engine thrusts nose-ward
  const c = Math.cos(angle), s = Math.sin(angle);
  const nose = e.addPoint(x + 26 * c, y + 26 * s, { r: 6, mass: 1 });
  const tail = e.addPoint(x - 26 * c, y - 26 * s, { r: 6, mass: 1 });
  const side1 = e.addPoint(x + 10 * s, y - 10 * c, { r: 5, mass: 0.8 });
  const side2 = e.addPoint(x - 10 * s, y + 10 * c, { r: 5, mass: 0.8 });
  const ci = [
    e.addConstraint(nose, tail), e.addConstraint(nose, side1),
    e.addConstraint(nose, side2), e.addConstraint(tail, side1),
    e.addConstraint(tail, side2), e.addConstraint(side1, side2),
  ];
  const p = base(e, 'rocket', [nose, tail, side1, side2], ci, { thrust: 16000 });
  p.angle = angle;
  return p;
}

export function makeBalloon(e, x, y) {
  const i = e.addPoint(x, y, { r: 14, mass: 0.25, metal: false });
  return base(e, 'balloon', [i], [], { lift: 1900, r: 26 });
}

export function makeBomb(e, x, y) {
  const i = e.addPoint(x, y, { r: 13, mass: 1.1 });
  const p = base(e, 'bomb', [i], [], { fuse: 3.2 });
  p.r = 13;
  return p;
}

/** Strap a rocket onto a body part (its tail and lower side tied to the
 *  body's top edge) so it pushes the body instead of sliding off it. */
export function strapRocket(e, rocket, body) {
  e.addConstraint(rocket.pts[1], body.pts[1], { stiff: 1 });
  e.addConstraint(rocket.pts[3], body.pts[0], { stiff: 1 });
}

export function makeMagnet(e, x, y) {
  const i = e.addPoint(x, y, { r: 16, pinned: true, metal: false });
  const p = base(e, 'magnet', [i], [], { magnet: 260 });
  p.r = 16;
  return p;
}

export function makePin(e, x, y) {
  const i = e.addPoint(x, y, { r: 5, pinned: true, metal: false });
  return base(e, 'pin', [i], [], {});
}

// A cart: box body + two driven wheels, kept as three parts so each can
// be deleted or driven on its own. World adds body + both wheels.
// v2 geometry (proven: crosses a single 400px plank in 7.35s): the body
// rides on top of the axles on two crossed bottom-corner ties, wheels
// r=17 at +-24. The body is an inverted pendulum on the axle line and its
// own drive tips it ~90 deg on a multi-plank deck, where it catches on
// the joints. (A v3 slung/pivot redesign fixed the truss but jacked the
// rear wheel off the ground on a sagging plank, regressing the single
// plank; crossed slack roll-limiter ropes were also tried and made the
// flat-ground drive worse — extra body-to-axle ties transmit the drive
// torque to the body. Both are reverted; the bridge gap is still open.)
// The small corner radius (2, not the usual 5) keeps the body's corners
// from catching on the bridge deck's pinned ends.
export function makeCart(e, x, y) {
  const body = makeBox(e, x, y - 40, 74, 30, 0, 'cart', 2);
  const w1 = makeWheel(e, x - 24, y - 2, 17, 260);
  const w2 = makeWheel(e, x + 24, y - 2, 17, 260);
  // Two crossed bottom-corner ties to the axles (v2).
  body.cons.push(e.addConstraint(body.pts[2], w1.pts[0], { stiff: 0.9 }));
  body.cons.push(e.addConstraint(body.pts[3], w2.pts[0], { stiff: 0.9 }));
  body.meta.isCart = true;
  body.meta.wheelIds = [w1.id, w2.id];
  tag(e, body);
  body.type = 'cart';
  return { body, wheels: [w1, w2] };
}

// A furnace tower: three rigid columns of glowing bricks standing side by
// side. Each column is tied together vertically (breakable only under a
// real blast), so the wall stands until it is hit — a loose Verlet stack
// slowly slides apart under its own weight, and no amount of contact
// friction fixed that. A bomb at the base topples the columns like dominoes.
export function makeTower(e, x, baseY, rows = 6, cols = 3) {
  const parts = [];
  const bw = 52, bh = 26;
  const grid = [];
  for (let r = 0; r < rows; r++) {
    grid[r] = [];
    for (let c = 0; c < cols; c++) {
      // Small corner radii (2, not the usual 5): tower bricks spawn with
      // only 2-3px between neighbours, so radius-5 corners would start
      // overlapping by 7-8px and the first step would kick the whole wall
      // hard enough to snap mortar. Radius 2 leaves a 1-2px nudge instead.
      const p = makeBox(e, x + (c - 1) * bw, baseY - bh / 2 - r * (bh + 1), bw - 2, bh - 2, 0, 'brick', 2);
      p.meta.tower = true;
      grid[r][c] = p;
      parts.push(p);
    }
  }
  // vertical ties within each column, all four corners: hold the column
  // rigid while it settles, snap when a blast stretches them ~1.5x. Tying
  // only the bottom corners let each brick pivot and the column fold.
  for (let c = 0; c < cols; c++) {
    for (let r = 1; r < rows; r++) {
      const up = grid[r][c], dn = grid[r - 1][c];
      for (let k = 0; k < 4; k++) {
        const j = e.addConstraint(up.pts[k], dn.pts[k], { stiff: 1, breakable: true, breakAt: 1.5, kind: 'mortar-v' });
        e.cons[j].owner = parts[0].id;
      }
    }
  }
  // Horizontal ties between neighbouring columns at every row: without
  // them the columns lean independently and the whole tower slowly topples
  // sideways. Generous break ratio (rest is only 2px).
  for (let r = 0; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      const left = grid[r][c - 1], right = grid[r][c];
      for (let k = 0; k < 4; k++) {
        const j = e.addConstraint(left.pts[k], right.pts[k], { stiff: 1, breakable: true, breakAt: 1.5, kind: 'mortar-h' });
        e.cons[j].owner = parts[0].id;
      }
    }
  }
  // Diagonal cross-ties across every row and column interface. Edge ties
  // alone leave the wall a shear mechanism: a row can slide sideways past
  // the one below while barely stretching any tie, so the tower slowly
  // leans and folds under its own weight — it won the challenge by itself
  // in ~6 s. One diagonal per interface triangulates the cell (a triangle
  // cannot shear), so the wall stands rigid; the direction alternates so
  // the truss has no preferred lean. A single diagonal also keeps the
  // mortar from being too redundant: an X would survive a blast as a rigid
  // slab, while one diagonal per cell lets a blast open local hinges and
  // the wall come apart. They snap under a blast like the other ties.
  for (let c = 0; c < cols; c++) {
    for (let r = 1; r < rows; r++) {
      const up = grid[r][c], dn = grid[r - 1][c];
      const [a, b] = (r + c) % 2 === 0 ? [3, 1] : [2, 0];
      const j = e.addConstraint(up.pts[a], dn.pts[b], { stiff: 1, breakable: true, breakAt: 1.4, kind: 'mortar-d' });
      e.cons[j].owner = parts[0].id;
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      const left = grid[r][c - 1], right = grid[r][c];
      const [a, b] = (r + c) % 2 === 0 ? [1, 3] : [2, 0];
      const j = e.addConstraint(left.pts[a], right.pts[b], { stiff: 1, breakable: true, breakAt: 1.4, kind: 'mortar-d' });
      e.cons[j].owner = parts[0].id;
    }
  }
  // The bottom row is mortared to the foundry floor: all of its points are
  // pinned, so the columns cannot slide or tip at the base. A blast above
  // the base still snaps the ties and brings the tower down.
  for (let c = 0; c < cols; c++) {
    for (const i of [0, 1, 2, 3]) e.points[grid[0][c].pts[i]].pinned = true;
  }
  return parts;
}

// Ground helpers used by challenges (gorge / gap edges).
export function addGapSegments(e, gapX, gapW) {
  e.addSegment(0, GROUND_Y, gapX, GROUND_Y);
  e.addSegment(gapX + gapW, GROUND_Y, 1280, GROUND_Y);
}
