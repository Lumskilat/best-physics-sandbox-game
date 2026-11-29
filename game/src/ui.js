// Emberworks Foundry — DOM UI: toolbar, HUD top bar, challenge panel,
// help overlay, win banner. The canvas does the game; this does the chrome.
import { TOOLS } from './config.js';
import { MODES, starsFor } from './world.js';

export function buildUI(game) {
  const $ = (id) => document.getElementById(id);
  const ui = {
    toolButtons: {},
    cache: {},
    setText(id, v) {
      if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; }
    },
  };

  // toolbar
  const bar = $('toolbar');
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = t.id;
    b.title = `${t.name} (${t.key.toUpperCase()})`;
    b.innerHTML = `<span class="ic">${iconFor(t.id)}</span><span class="nm">${t.name}</span><span class="ky">${t.key.toUpperCase()}</span>`;
    b.addEventListener('click', () => game.setTool(t.id));
    bar.appendChild(b);
    ui.toolButtons[t.id] = b;
  }
  ui.setTool = (id) => {
    for (const [k, b] of Object.entries(ui.toolButtons)) b.classList.toggle('active', k === id);
  };

  // mode buttons
  const modes = [
    [MODES.FREE, 'Free Play'],
    [MODES.FURNACE, 'Topple the Furnace'],
    [MODES.GAP, 'Gap Runner'],
    [MODES.BRIDGE, 'Bridge the Gorge'],
  ];
  const modeRow = $('modes');
  for (const [id, label] of modes) {
    const b = document.createElement('button');
    b.className = 'mode';
    b.dataset.mode = id;
    b.textContent = label;
    b.addEventListener('click', () => game.setMode(id));
    modeRow.appendChild(b);
  }
  ui.setMode = (id) => {
    for (const b of modeRow.children) b.classList.toggle('active', b.dataset.mode === id);
    const info = game.world.challengeInfo();
    const panel = $('challenge');
    if (info) {
      panel.style.display = 'block';
      ui.setText('ch-title', info.title);
      ui.setText('ch-goal', info.goal);
      ui.setText('ch-stars', '★'.repeat(starsFor(id)) + '☆'.repeat(3 - starsFor(id)));
    } else {
      panel.style.display = 'none';
    }
  };

  // top-bar buttons
  const bind = (id, fn) => $(id).addEventListener('click', fn);
  bind('btn-pause', () => game.togglePause());
  bind('btn-slow', () => game.toggleSlowmo());
  bind('btn-gravity', () => game.toggleGravity());
  bind('btn-wind', () => game.toggleWind());
  bind('btn-sound', () => game.toggleMute());
  bind('btn-reset', () => game.reset());
  bind('btn-help', () => ui.showHelp(true));
  bind('btn-close-help', () => ui.showHelp(false));
  bind('btn-ch-reset', () => game.reset());
  bind('btn-again', () => { $('win').style.display = 'none'; game.reset(); });
  bind('btn-next', () => {
    $('win').style.display = 'none';
    const order = [MODES.FURNACE, MODES.GAP, MODES.BRIDGE];
    const next = order[(order.indexOf(game.world.mode) + 1) % order.length];
    game.setMode(next);
  });

  ui.showHelp = (show) => { $('help').style.display = show ? 'flex' : 'none'; };

  ui.showWin = (stars, score) => {
    ui.setText('win-stars', '★'.repeat(stars) + '☆'.repeat(3 - stars));
    ui.setText('win-score', `Score: ${score}`);
    $('win').style.display = 'flex';
  };

  ui.update = () => {
    const w = game.world;
    ui.setText('hud-score', `Score ${w.score}`);
    ui.setText('hud-parts', w.challengeInfo() ? `Parts ${w.placed}/${w.challengeInfo().maxParts}` : `Parts ${w.parts.length}`);
    ui.setText('btn-pause', game.paused ? '▶ Play' : '⏸ Pause');
    ui.setText('btn-slow', game.slowmo ? '⏱ Slow-mo: ON' : '⏱ Slow-mo');
    ui.setText('btn-gravity', game.gravityOn ? '🌍 Gravity: ON' : '🌍 Gravity: OFF');
    ui.setText('btn-wind', game.windOn ? '🌬 Wind: ON' : '🌬 Wind: OFF');
    ui.setText('btn-sound', game.sfx.muted ? '🔇 Muted' : '🔊 Sound');
    if (w.won && $('win').style.display !== 'flex') {
      const stars = Math.max(1, 3 - Math.floor(w.placed / 3));
      ui.showWin(stars, w.score);
    }
  };

  return ui;
}

function iconFor(id) {
  const m = {
    box: '▣', plank: '▬', ball: '●', wheel: '◎', rope: '〰',
    spring: '∿', rocket: '🚀', balloon: '🎈', bomb: '💣',
    magnet: '🧲', pin: '📍', grab: '✋', eraser: '⌫',
  };
  return m[id] || '•';
}
