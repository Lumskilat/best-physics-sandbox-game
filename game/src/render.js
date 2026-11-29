// Emberworks Foundry — canvas rendering: dusk foundry backdrop, materials,
// particles, screen shake. Pure drawing; no simulation here.
import { W, H, GROUND_Y, COL } from './config.js';
import { drawPart } from './render-parts.js';

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this._sky = null;
    this._sun = null;
  }

  draw(world, mode) {
    const ctx = this.ctx;
    ctx.save();
    // screen shake — deterministic jitter from the clock, so the same frame
    // always renders the same offset (screenshots stay reproducible); in
    // live play the clock advances every frame so it still shakes.
    if (world.shake > 0.3) {
      const t = world.time;
      const jx = Math.sin(t * 127.1) * 0.6 + Math.sin(t * 311.7) * 0.4;
      const jy = Math.sin(t * 269.3 + 1.7) * 0.6 + Math.sin(t * 183.9 + 4.1) * 0.4;
      ctx.translate(jx * world.shake * 0.5, jy * world.shake * 0.5);
    }
    this.background(ctx, world.time);
    // Shot camera (set by shots.js for ?shot=...): reframe the world layer
    // so the subject lands mid-frame. The dusk backdrop stays screen-space.
    if (world.shotCam) {
      const { cx, cy, zoom } = world.shotCam;
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -cy);
    }
    this.ground(ctx);
    if (world.gap) this.drawGap(ctx, world.gap);
    if (world.flagX) this.drawFlag(ctx, world.flagX, world.won);
    for (const part of world.parts) {
      if (!part.dead) drawPart(ctx, world, part);
    }
    this.drawParticles(ctx, world.particles);
    ctx.restore();
  }

  background(ctx, t) {
    if (!this._sky) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, COL.skyTop);
      g.addColorStop(0.55, COL.skyMid);
      g.addColorStop(1, COL.skyLow);
      this._sky = g;
    }
    ctx.fillStyle = this._sky;
    ctx.fillRect(0, 0, W, H);
    // low sun + glow
    const sx = 980, sy = 470;
    const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 260);
    glow.addColorStop(0, 'rgba(255,179,71,0.85)');
    glow.addColorStop(1, 'rgba(255,179,71,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 260, sy - 260, 520, 520);
    ctx.fillStyle = COL.sun;
    ctx.beginPath(); ctx.arc(sx, sy, 46, 0, Math.PI * 2); ctx.fill();
    // furnace towers, silhouetted, with lit windows
    ctx.fillStyle = '#241631';
    const towers = [[60, 300, 90, 348], [170, 210, 70, 438], [1120, 260, 90, 388], [1220, 340, 60, 308]];
    for (const [x, y, w, h] of towers) {
      ctx.fillRect(x, y, w, h);
      ctx.fillRect(x + w * 0.2, y - 26, w * 0.6, 26);
      ctx.fillStyle = '#ff9d00';
      for (let wy = y + 30; wy < y + h - 20; wy += 44) {
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 2 + wy);
        ctx.fillRect(x + 10, wy, w - 20, 10);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#241631';
    }
    // drifting embers in the sky
    ctx.fillStyle = 'rgba(255,209,102,0.5)';
    for (let i = 0; i < 24; i++) {
      const ex = (i * 173 + t * 12) % W;
      const ey = (i * 97 + Math.sin(t + i) * 20 + 620) % 560;
      ctx.fillRect(ex, ey, 2, 2);
    }
  }

  ground(ctx) {
    ctx.fillStyle = COL.ground;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = COL.groundTop;
    ctx.fillRect(0, GROUND_Y, W, 10);
    // molten cracks — faint, jagged, low on the floor
    ctx.strokeStyle = COL.molten;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const cracks = [[120, 22], [300, 14], [520, 28], [760, 16], [980, 24], [1160, 18]];
    for (const [x, len] of cracks) {
      ctx.moveTo(x, GROUND_Y + 12);
      ctx.lineTo(x + 8, GROUND_Y + 12 + len * 0.6);
      ctx.lineTo(x + 16, GROUND_Y + 10 + len);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  drawGap(ctx, gap) {
    // the gorge: dark pit with glowing depths
    ctx.fillStyle = '#120a18';
    ctx.fillRect(gap.x, GROUND_Y, gap.w, H - GROUND_Y);
    const g = ctx.createLinearGradient(0, GROUND_Y, 0, H);
    g.addColorStop(0, 'rgba(255,157,0,0.5)');
    g.addColorStop(1, 'rgba(255,157,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(gap.x, GROUND_Y, gap.w, H - GROUND_Y);
  }

  drawFlag(ctx, x, won) {
    ctx.strokeStyle = '#f5e6c8';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, GROUND_Y); ctx.lineTo(x, GROUND_Y - 84); ctx.stroke();
    ctx.fillStyle = won ? '#7fd4c1' : '#ff5d73';
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y - 84); ctx.lineTo(x + 44, GROUND_Y - 70); ctx.lineTo(x, GROUND_Y - 56);
    ctx.closePath(); ctx.fill();
  }

  drawParticles(ctx, particles) {
    for (const pt of particles) {
      const a = Math.max(0, Math.min(1, pt.life * 2.2));
      if (pt.ring) {
        // shockwave ring: expanding stroked circle, fading as it grows
        ctx.globalAlpha = a;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        continue;
      }
      if (pt.flash) {
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * (1.6 - a), 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        continue;
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}
