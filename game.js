'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - azul pálido
  '#ffb74d', // L - orange
];

// Paleta para fondo claro (más oscura para mantener el contraste)
const COLORS_LIGHT = [
  null,
  '#00acc1', // I
  '#f9a825', // O
  '#8e24aa', // T
  '#43a047', // S
  '#e53935', // Z
  '#1e88e5', // J
  '#fb8c00', // L
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

// ==== Skins ====
const SKIN_KEY = 'tetris-skin';
const skinSelect = document.getElementById('skin-select');

function roundedRectPath(context, x, y, w, h, r) {
  context.beginPath();
  if (context.roundRect) { context.roundRect(x, y, w, h, r); return; }
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

// Cada skin: paletas (null = COLORS/COLORS_LIGHT), fondo y grid por tema (bg null = el de CSS) y dibujo de bloque.
const SKINS = {
  retro: {
    name: 'Retro',
    palette: { dark: null, light: null },
    bg: { dark: null, light: null },
    grid: { dark: null, light: null },
    drawBlock(context, px, py, color, size) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },
  neon: {
    name: 'Neón',
    palette: {
      dark: [null, '#00f0ff', '#ffee00', '#d500f9', '#39ff14', '#ff1744', '#448aff', '#ff9100'],
      light: [null, '#00f0ff', '#ffee00', '#d500f9', '#39ff14', '#ff1744', '#448aff', '#ff9100'],
    },
    bg: { dark: '#000000', light: '#000000' },
    grid: { dark: '#1a1a22', light: '#1a1a22' },
    drawBlock(context, px, py, color, size) {
      context.shadowColor = color;
      context.shadowBlur = 12;
      context.fillStyle = color;
      const a = context.globalAlpha;
      context.globalAlpha = a * 0.35;
      context.fillRect(px + 3, py + 3, size - 6, size - 6);
      context.globalAlpha = a < 1 ? Math.min(1, a * 3) : 1; // el fantasma sigue visible
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.strokeRect(px + 3, py + 3, size - 6, size - 6);
      context.shadowBlur = 0;
      context.shadowColor = 'transparent';
    },
  },
  pastel: {
    name: 'Pastel',
    palette: {
      dark: [null, '#a8e6ef', '#ffe9a8', '#d7b8f0', '#b8e6c1', '#f5b5b5', '#b5d3f5', '#ffd1a1'],
      light: [null, '#7fd0dc', '#f7d774', '#c39be0', '#8fd19e', '#f09a9a', '#8fb8ec', '#f5b074'],
    },
    bg: { dark: '#2b2638', light: '#fff7fb' },
    grid: { dark: '#383248', light: '#f1e4ee' },
    drawBlock(context, px, py, color, size) {
      roundedRectPath(context, px + 1.5, py + 1.5, size - 3, size - 3, 7);
      context.fillStyle = color;
      context.fill();
      roundedRectPath(context, px + 6, py + 4, size - 12, 4, 2);
      context.fillStyle = 'rgba(255,255,255,0.45)';
      context.fill();
    },
  },
  pixel: {
    name: 'Pixel art',
    palette: {
      dark: [null, '#29b6f6', '#fdd835', '#ab47bc', '#66bb6a', '#ef5350', '#5c6bc0', '#ff7043'],
      light: [null, '#0288d1', '#f9a825', '#8e24aa', '#388e3c', '#d32f2f', '#3949ab', '#e64a19'],
    },
    bg: { dark: '#14141c', light: '#e9e4d4' },
    grid: { dark: '#20202c', light: '#d6d0bc' },
    drawBlock(context, px, py, color, size) {
      const p = Math.max(1, Math.floor(size / 10)); // píxel de 3x3 con bloque de 30
      const n = Math.floor(size / p);
      context.fillStyle = color;
      context.fillRect(px, py, n * p, n * p);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          let shade = null;
          if (i === 0 || j === 0) shade = 'rgba(255,255,255,0.45)';
          else if (i === n - 1 || j === n - 1) shade = 'rgba(0,0,0,0.45)';
          else if ((i + j) % 2 === 0 && i > 1 && j > 1 && i < n - 2 && j < n - 2) shade = 'rgba(255,255,255,0.15)';
          if (shade) {
            context.fillStyle = shade;
            context.fillRect(px + i * p, py + j * p, p, p);
          }
        }
      }
    },
  },
};

let skinName = 'retro';

function getSkin() { return SKINS[skinName]; }

function getSkinBg() { return getSkin().bg[theme === 'light' ? 'light' : 'dark']; }

// Sincroniza el fondo/borde CSS de los canvas con la skin activa
function applySkinStyles() {
  const root = document.documentElement;
  const bg = getSkinBg();
  const grid = getSkin().grid[theme === 'light' ? 'light' : 'dark'];
  if (bg) root.style.setProperty('--canvas-bg', bg); else root.style.removeProperty('--canvas-bg');
  if (grid) root.style.setProperty('--grid', grid); else root.style.removeProperty('--grid');
  root.setAttribute('data-skin', skinName);
}

function clearCanvas(context, cv) {
  const bg = getSkinBg();
  context.clearRect(0, 0, cv.width, cv.height);
  if (bg) {
    context.fillStyle = bg;
    context.fillRect(0, 0, cv.width, cv.height);
  }
}

function setSkin(name, save) {
  skinName = SKINS[name] ? name : 'retro';
  if (skinSelect) skinSelect.value = skinName;
  applySkinStyles();
  if (save) {
    try { localStorage.setItem(SKIN_KEY, skinName); } catch (_) { /* sin almacenamiento */ }
  }
  redraw();
}

const THEME_KEY = 'tetris-theme';
const themeToggle = document.getElementById('theme-toggle');
let theme = 'dark';

function getThemeColors() {
  const own = getSkin().palette[theme === 'light' ? 'light' : 'dark'];
  if (own) return own;
  return theme === 'light' ? COLORS_LIGHT : COLORS;
}

function redraw() {
  if (!board || !current || !next) return;
  draw();
  drawNext();
}

function setTheme(name, save) {
  theme = name === 'light' ? 'light' : 'dark';
  if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
  else document.documentElement.removeAttribute('data-theme');
  const isLight = theme === 'light';
  themeToggle.setAttribute('aria-pressed', String(isLight));
  themeToggle.setAttribute('aria-label', 'Tema claro');
  themeToggle.textContent = isLight ? 'Modo oscuro' : 'Modo claro';
  if (save) {
    try { localStorage.setItem(THEME_KEY, theme); } catch (_) { /* sin almacenamiento */ }
  }
  applySkinStyles();
  redraw();
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  context.save();
  context.globalAlpha = alpha ?? 1;
  getSkin().drawBlock(context, x * size, y * size, getThemeColors()[colorIndex], size);
  context.restore();
}

function drawGrid() {
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--grid').trim() || '#22222e';
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  clearCanvas(ctx, canvas);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, theme === 'light' ? 0.35 : 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  clearCanvas(nextCtx, nextCanvas);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'SELECT') { e.target.blur(); }
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

themeToggle.addEventListener('click', () => {
  setTheme(theme === 'light' ? 'dark' : 'light', true);
  themeToggle.blur(); // evita que Espacio (caída) active el botón
});

skinSelect.addEventListener('change', () => {
  setSkin(skinSelect.value, true);
  skinSelect.blur(); // evita que flechas/Espacio cambien la skin durante el juego
});

// Por defecto oscuro; solo se usa claro si el usuario lo eligió antes
let savedTheme = 'dark';
try { savedTheme = localStorage.getItem(THEME_KEY) || 'dark'; } catch (_) { /* ignorar */ }

let savedSkin = 'retro';
try { savedSkin = localStorage.getItem(SKIN_KEY) || 'retro'; } catch (_) { /* ignorar */ }

init();
setTheme(savedTheme, false);
setSkin(savedSkin, false);
