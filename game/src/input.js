// Emberworks Foundry — mouse + keyboard input: tools, placement, dragging,
// rotation (R), scaling (wheel), grid snap, erasing.
import { GRID, GROUND_Y, TOOLS } from './config.js';
import * as P from './parts.js';

const DRAG_TOOLS = new Set(['plank', 'rope', 'spring']);
const CLICK_TOOLS = new Set(['box', 'ball', 'wheel', 'rocket', 'balloon', 'bomb', 'magnet', 'pin']);

export class Input {
  constructor(canvas, world, sfx) {
    this.cv = canvas;
    this.world = world;
    this.sfx = sfx;
    this.tool = 'box';
    this.angle = 0;      // placement rotation for planks/rockets
    this.scale = 1;      // placement size multiplier (wheel)
    this.mouse = { x: 640, y: 300 };
    this.down = null;    // {x, y, mode, part, pointIdx}
    this.ghost = null;   // {kind, x0, y0, x1, y1} for the render pass
    this.onTool = null;  // (toolId) => void — UI refresh
    this.onPlace = null; // () => void — challenge counters

    canvas.addEventListener('pointerdown', (e) => this.pointerDown(e));
    canvas.addEventListener('pointermove', (e) => this.pointerMove(e));
    canvas.addEventListener('pointerup', (e) => this.pointerUp(e));
    canvas.addEventListener('pointerleave', () => { this.down = null; this.ghost = null; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.scale = Math.max(0.6, Math.min(1.8, this.scale * (e.deltaY < 0 ? 1.1 : 0.9)));
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.keyDown(e));
  }

  pos(e) {
    const r = this.cv.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (this.cv.width / r.width),
      y: (e.clientY - r.top) * (this.cv.height / r.height),
    };
  }

  snap(p, free) {
    if (free) return p;
    return { x: Math.round(p.x / GRID) * GRID, y: Math.round(p.y / GRID) * GRID };
  }

  nearestPoint(x, y, maxD = 26) {
    let best = null, bd = maxD;
    for (const part of this.world.parts) {
      if (part.dead) continue;
      for (const i of part.pts) {
        const q = this.world.engine.points[i];
        if (!q || q.dead) continue;
        const d = Math.hypot(q.x - x, q.y - y);
        if (d < bd) { bd = d; best = { part, pointIdx: i }; }
      }
    }
    return best;
  }

  nearestPart(x, y, maxD = 30) {
    const hit = this.nearestPoint(x, y, maxD);
    return hit ? hit.part : null;
  }

  setTool(id) {
    if (!TOOLS.some((t) => t.id === id)) return;
    this.tool = id;
    this.down = null;
    this.ghost = null;
    if (this.onTool) this.onTool(id);
    if (this.sfx) this.sfx.play('click', 0.5);
  }

  keyDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const t = TOOLS.find((t) => t.key === e.key.toLowerCase());
    if (t) { this.setTool(t.id); return; }
    if (e.key === 'r' || e.key === 'R') this.angle += Math.PI / 12;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      const hit = this.nearestPart(this.mouse.x, this.mouse.y, 40);
      if (hit) this.world.removePart(hit);
    }
  }

  pointerDown(e) {
    const p = this.snap(this.pos(e), e.shiftKey);
    this.mouse = p;
    this.sfx.ensure();
    if (e.button === 2) { // right-click deletes
      const hit = this.nearestPart(p.x, p.y, 34);
      if (hit) { this.world.removePart(hit); if (this.sfx) this.sfx.play('pop', 0.6); }
      return;
    }
    if (this.tool === 'eraser') {
      const hit = this.nearestPart(p.x, p.y, 34);
      if (hit) { this.world.removePart(hit); if (this.sfx) this.sfx.play('pop', 0.6); }
      return;
    }
    if (this.tool === 'grab') {
      const hit = this.nearestPoint(p.x, p.y, 30);
      if (hit) this.down = { x: p.x, y: p.y, mode: 'drag', ...hit };
      return;
    }
    if (DRAG_TOOLS.has(this.tool)) {
      this.down = { x: p.x, y: p.y, mode: 'shape' };
      this.ghost = { kind: this.tool, x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      return;
    }
    if (CLICK_TOOLS.has(this.tool)) {
      // dragging an existing part takes precedence over placing on top of it
      const hit = this.nearestPoint(p.x, p.y, 20);
      if (hit && this.tool !== 'pin') {
        this.down = { x: p.x, y: p.y, mode: 'drag', ...hit };
        return;
      }
      this.down = { x: p.x, y: p.y, mode: 'place' };
    }
  }

  pointerMove(e) {
    const p = this.snap(this.pos(e), e.shiftKey);
    this.mouse = p;
    if (!this.down) return;
    if (this.down.mode === 'drag') {
      this.world.engine.dragPoint(this.down.pointIdx, p.x, Math.min(p.y, GROUND_Y - 6));
    } else if (this.down.mode === 'shape') {
      this.ghost = { kind: this.tool, x0: this.down.x, y0: this.down.y, x1: p.x, y1: p.y };
    }
  }

  pointerUp(e) {
    const p = this.snap(this.pos(e), e.shiftKey);
    if (!this.down) return;
    const d = this.down;
    this.down = null;
    if (d.mode === 'place') {
      this.place(this.tool, p);
    } else if (d.mode === 'shape') {
      const len = Math.hypot(p.x - d.x, p.y - d.y);
      if (len < 24) { this.ghost = null; return; }
      this.placeShape(this.tool, d.x, d.y, p.x, p.y);
    }
    this.ghost = null;
  }

  // Challenge part limits: furnace 5, bridge 12, gap/free unlimited.
  canPlace() {
    const info = this.world.challengeInfo();
    if (!info || !info.maxParts) return true;
    return this.world.placed < info.maxParts;
  }

  place(tool, p) {
    if (!this.canPlace()) {
      if (this.sfx) this.sfx.play('snap', 0.5);
      return;
    }
    const e = this.world.engine;
    const s = this.scale;
    let part = null;
    switch (tool) {
      case 'box': part = P.makeBox(e, p.x, p.y, 46 * s, 46 * s, this.angle); break;
      case 'ball': part = P.makeBall(e, p.x, p.y, 18 * s); break;
      case 'wheel': part = P.makeWheel(e, p.x, p.y, 22 * s, 260); break;
      case 'rocket': part = P.makeRocket(e, p.x, p.y, this.angle); break;
      case 'balloon': part = P.makeBalloon(e, p.x, p.y); break;
      case 'bomb': part = P.makeBomb(e, p.x, p.y); break;
      case 'magnet': part = P.makeMagnet(e, p.x, p.y); break;
      case 'pin': {
        const hit = this.nearestPoint(p.x, p.y, 30);
        if (hit) {
          // pin an existing point in place
          this.world.engine.points[hit.pointIdx].pinned = true;
          this.world.addPart(P.makePin(e, p.x, p.y));
        } else {
          part = P.makePin(e, p.x, p.y);
        }
        break;
      }
    }
    if (part) {
      this.world.addPart(part);
      this.world.placed++;
      if (this.onPlace) this.onPlace();
      if (this.sfx) this.sfx.play('pop', 0.5);
    }
  }

  placeShape(tool, x0, y0, x1, y1) {
    if (!this.canPlace()) return;
    const e = this.world.engine;
    let part = null;
    if (tool === 'plank') part = P.makePlank(e, x0, y0, x1, y1);
    else if (tool === 'rope') {
      const nearStart = this.nearestPart(x0, y0, 40);
      const nearEnd = this.nearestPart(x1, y1, 40);
      part = P.makeRope(e, x0, y0, x1, y1, nearStart, nearEnd);
    } else if (tool === 'spring') part = P.makeSpring(e, x0, y0, x1, y1);
    if (part) {
      this.world.addPart(part);
      this.world.placed++;
      if (this.onPlace) this.onPlace();
      if (this.sfx) this.sfx.play('pop', 0.5);
    }
  }
}
