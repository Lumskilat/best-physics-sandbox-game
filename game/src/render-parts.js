// Emberworks Foundry — part drawing: materials, shapes, flames, fuses.
// Called by render.js; pure drawing, no simulation.
import { COL } from './config.js';

  // ---- parts -------------------------------------------------------------
function pts(world, part) {
    return part.pts.map((i) => world.engine.points[i]).filter((p) => p && !p.dead);
  }

export function drawPart(ctx, world, part) {
    const ps = pts(world, part);
    if (!ps.length) return;
    switch (part.type) {
      case 'box': case 'cart': drawBox(ctx, ps, part); break;
      case 'plank': drawPlank(ctx, ps); break;
      case 'ball': drawBall(ctx, ps[0], part.meta.r, COL.ball); break;
      case 'wheel': drawWheel(ctx, ps, part); break;
      case 'rope': drawRope(ctx, ps); break;
      case 'spring': drawSpring(ctx, ps); break;
      case 'rocket': drawRocket(ctx, ps, part, world.time); break;
      case 'balloon': drawBalloon(ctx, ps[0], part); break;
      case 'bomb': drawBomb(ctx, ps[0], part, world.time); break;
      case 'magnet': drawMagnet(ctx, ps[0], part); break;
      case 'pin': drawPin(ctx, ps[0]); break;
    }
  }

function drawBox(ctx, ps, part) {
    const kind = part.meta.kind || 'crate';
    ctx.beginPath();
    ctx.moveTo(ps[0].x, ps[0].y);
    for (let i = 1; i < ps.length; i++) ctx.lineTo(ps[i].x, ps[i].y);
    ctx.closePath();
    if (kind === 'brick') {
      ctx.fillStyle = '#8a3b2e';
      ctx.fill();
      ctx.strokeStyle = COL.molten;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // glowing crack
      ctx.beginPath();
      ctx.moveTo(ps[0].x + 8, ps[0].y + 6);
      ctx.lineTo(ps[2].x - 8, ps[2].y - 4);
      ctx.stroke();
    } else if (kind === 'cart') {
      ctx.fillStyle = '#3f6d8e';
      ctx.fill();
      ctx.strokeStyle = '#24404f';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(ps[0].x + 6, ps[0].y + 4, 14, 8);
    } else {
      ctx.fillStyle = COL.wood;
      ctx.fill();
      ctx.strokeStyle = COL.woodDark;
      ctx.lineWidth = 2;
      ctx.stroke();
      // wood grain
      ctx.beginPath();
      ctx.moveTo((ps[0].x + ps[3].x) / 2, (ps[0].y + ps[3].y) / 2);
      ctx.lineTo((ps[1].x + ps[2].x) / 2, (ps[1].y + ps[2].y) / 2);
      ctx.stroke();
      // rivets
      ctx.fillStyle = COL.woodDark;
      for (const p of ps) { ctx.beginPath(); ctx.arc(p.x, p.y, 2, 0, Math.PI * 2); ctx.fill(); }
    }
  }

function drawPlank(ctx, ps) {
    ctx.strokeStyle = COL.wood;
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(ps[0].x, ps[0].y);
    for (let i = 1; i < ps.length; i++) ctx.lineTo(ps[i].x, ps[i].y);
    ctx.stroke();
    ctx.strokeStyle = COL.woodDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ps[0].x, ps[0].y);
    ctx.lineTo(ps[ps.length - 1].x, ps[ps.length - 1].y);
    ctx.stroke();
  }

function drawBall(ctx, p, r, color) {
    const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r);
    g.addColorStop(0, '#ffb347');
    g.addColorStop(1, color);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

function drawWheel(ctx, ps, part) {
    const c = ps[0];
    const r = part.meta.r || 20;
    ctx.fillStyle = COL.wheel;
    ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = COL.metal;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(c.x, c.y, r - 2, 0, Math.PI * 2); ctx.stroke();
    // spokes
    ctx.strokeStyle = COL.metalDark;
    ctx.lineWidth = 2;
    for (let k = 1; k < ps.length; k++) {
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(ps[k].x, ps[k].y); ctx.stroke();
    }
    ctx.fillStyle = COL.accent;
    ctx.beginPath(); ctx.arc(c.x, c.y, 4, 0, Math.PI * 2); ctx.fill();
  }

function drawRope(ctx, ps) {
    ctx.strokeStyle = COL.rope;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ps[0].x, ps[0].y);
    for (let i = 1; i < ps.length; i++) ctx.lineTo(ps[i].x, ps[i].y);
    ctx.stroke();
  }

function drawSpring(ctx, ps) {
    const [a, b] = ps;
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    ctx.strokeStyle = COL.spring;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    const coils = 6;
    for (let i = 1; i < coils; i++) {
      const t = i / coils;
      const off = (i % 2 ? 9 : -9);
      ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

function drawRocket(ctx, ps, part, t) {
    const [nose, tail, s1, s2] = ps;
    ctx.beginPath();
    ctx.moveTo(nose.x, nose.y);
    ctx.lineTo(s1.x, s1.y);
    ctx.lineTo(tail.x, tail.y);
    ctx.lineTo(s2.x, s2.y);
    ctx.closePath();
    ctx.fillStyle = COL.rocket;
    ctx.fill();
    ctx.strokeStyle = COL.metalDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // nose cone + window
    ctx.fillStyle = '#e03131';
    ctx.beginPath(); ctx.arc(nose.x, nose.y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7fd4c1';
    const mx = (nose.x + tail.x) / 2, my = (nose.y + tail.y) / 2;
    ctx.beginPath(); ctx.arc(mx, my, 4, 0, Math.PI * 2); ctx.fill();
    // flame — flickers with the clock, so a frozen frame still renders
    // the same length (no Math.random in drawing: screenshots must repeat)
    if (part.flame) {
      const f = part.flame;
      const len = 26 + (Math.sin((t || 0) * 31 + tail.x * 0.13) * 0.5 + 0.5) * 18;
      const g = ctx.createLinearGradient(tail.x, tail.y, tail.x - f.dx * len, tail.y - f.dy * len);
      g.addColorStop(0, '#ffd166');
      g.addColorStop(1, 'rgba(255,93,58,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      ctx.lineTo(tail.x - f.dx * len + f.dy * 8, tail.y - f.dy * len - f.dx * 8);
      ctx.lineTo(tail.x - f.dx * len - f.dy * 8, tail.y - f.dy * len + f.dx * 8);
      ctx.closePath();
      ctx.fill();
    }
  }

function drawBalloon(ctx, p, part) {
    const r = part.meta.r || 26;
    // string down to wherever it is tied (just below the balloon here)
    ctx.strokeStyle = COL.rope;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(p.x, p.y + r * 0.8); ctx.lineTo(p.x, p.y + r * 1.6); ctx.stroke();
    const g = ctx.createRadialGradient(p.x - 8, p.y - 10, 4, p.x, p.y, r);
    g.addColorStop(0, '#ff8fa3');
    g.addColorStop(1, COL.balloon);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.85, r, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(p.x - 8, p.y - 10, 5, 8, -0.4, 0, Math.PI * 2); ctx.fill();
  }

function drawBomb(ctx, p, part, t) {
    ctx.fillStyle = COL.bomb;
    ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#555';
    ctx.lineWidth = 2;
    ctx.stroke();
    // fuse + spark, blinking faster as the fuse runs out
    const fuse = part.meta.fuse ?? 3;
    ctx.strokeStyle = '#d8c49a';
    ctx.beginPath(); ctx.moveTo(p.x + 6, p.y - 11); ctx.lineTo(p.x + 12, p.y - 18); ctx.stroke();
    if (Math.sin(t * (20 - fuse * 4)) > 0) {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(p.x + 12, p.y - 18, 3 + (Math.sin(t * 47) * 0.5 + 0.5) * 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fuse.toFixed(1), p.x, p.y + 4);
  }

function drawMagnet(ctx, p, part) {
    const r = part.meta.r || 16;
    ctx.strokeStyle = COL.magnetR;
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, Math.PI, 0); ctx.stroke();
    ctx.strokeStyle = COL.magnetB;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI); ctx.stroke();
    // field hint
    ctx.strokeStyle = 'rgba(127,212,193,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, 42, 0, Math.PI * 2); ctx.stroke();
  }

function drawPin(ctx, p) {
    ctx.fillStyle = COL.accent;
    ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7d4f27';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.stroke();
  }

