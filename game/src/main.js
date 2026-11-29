// Emberworks Foundry — game loop and wiring. Fixed timestep (1/60s),
// hit-stop, slow-motion, screenshot mode (?shot=… stops after N steps).
import { DT, W, H, GROUND_Y, COL } from './config.js';
import { World, MODES } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { buildUI } from './ui.js';
import { setupShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;

const world = new World();
const sfx = new Sfx();
world.sfx = sfx;
const renderer = new Renderer(canvas);
const input = new Input(canvas, world, sfx);

const game = {
  world, sfx, input,
  paused: false,
  slowmo: false,
  gravityOn: true,
  windOn: false,
  setTool(id) { input.setTool(id); ui.setTool(id); },
  setMode(mode) {
    if (mode === MODES.FREE) world.loadDemo(7);
    else world.loadChallenge(mode);
    ui.setMode(mode);
    document.getElementById('win').style.display = 'none';
    if (sfx) sfx.play('click', 0.6);
  },
  reset() {
    if (world.mode === MODES.FREE) world.loadDemo(7);
    else world.loadChallenge(world.mode);
    document.getElementById('win').style.display = 'none';
  },
  togglePause() { this.paused = !this.paused; },
  toggleSlowmo() {
    this.slowmo = !this.slowmo;
    world.engine.slowmo = this.slowmo;
  },
  toggleGravity() {
    this.gravityOn = !this.gravityOn;
    world.engine.gravity = this.gravityOn ? 1500 : 0;
  },
  toggleWind() {
    this.windOn = !this.windOn;
    world.engine.wind = this.windOn ? 320 : 0;
  },
  toggleMute() { sfx.muted = !sfx.muted; if (!sfx.muted) sfx.play('click', 0.6); },
};

const ui = buildUI(game);
input.onTool = (id) => ui.setTool(id);
input.onPlace = () => ui.update();

// keyboard shortcuts handled outside the canvas
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'Space') { e.preventDefault(); game.togglePause(); }
  if (e.key === 'm' || e.key === 'M') game.toggleMute();
});

// ---- screenshot mode -----------------------------------------------------
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
let shotFrames = 0;
if (shotName) {
  const seed = parseInt(params.get('seed') || '1', 10) || 1;
  world.loadDemo(seed); // replaced by the shot's own scene below
  // seeded particle/shake randomness: the same shot re-renders identically
  world.setDeterministic(seed);
  shotFrames = setupShot(world, shotName, seed);
  document.getElementById('help').style.display = 'none';
  // a win banner would cover the scene in a screenshot — never show it here
  ui.showWin = () => {};
  ui.setMode(world.mode);
} else {
  world.loadDemo(7);
  ui.setMode(MODES.FREE);
  if (!localStorage.getItem('emberworks-seen-help')) {
    ui.showHelp(true);
    localStorage.setItem('emberworks-seen-help', '1');
  }
}
ui.setTool('box');

// ---- main loop -----------------------------------------------------------
let last = performance.now();
let acc = 0;
let shotDone = false;

function drawGhost(ctx) {
  const g = input.ghost;
  if (!g) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,179,71,0.9)';
  ctx.lineWidth = g.kind === 'plank' ? 9 : 3;
  ctx.lineCap = 'round';
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(g.x0, g.y0);
  ctx.lineTo(g.x1, g.y1);
  ctx.stroke();
  ctx.restore();
  // placement cursor
  const ctx2 = ctx;
  ctx2.save();
  ctx2.strokeStyle = 'rgba(245,230,200,0.8)';
  ctx2.lineWidth = 1.5;
  ctx2.beginPath();
  ctx2.arc(input.mouse.x, input.mouse.y, 10 * input.scale, 0, Math.PI * 2);
  ctx2.stroke();
  ctx2.restore();
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (shotName && !shotDone) {
    // deterministic: run the fixed shot steps, then freeze on a stable frame
    for (let i = 0; i < shotFrames; i++) world.step(DT);
    shotDone = true;
    window.__shotReady = true;
    document.title = `shot:${shotName}`;
  } else if (!shotName) {
    if (!game.paused && world.hitstop <= 0) {
      acc += elapsed * (game.slowmo ? 0.25 : 1);
      let n = 0;
      while (acc >= DT && n < 5) { world.step(DT); acc -= DT; n++; }
      if (n === 5) acc = 0;
    } else if (world.hitstop > 0) {
      world.hitstop--;
    }
  }
  renderer.draw(world);
  if (!shotName) drawGhost(renderer.ctx);
  ui.update();
}

requestAnimationFrame(frame);
