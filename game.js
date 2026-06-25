/* ============================================================
   Крестики-нолики — Telegram Mini App
   Игрок = X (ходит первым), ИИ = O.
   ИИ на сложности «Непобедимый» использует minimax и не проигрывает.
   ============================================================ */

// ---------- Telegram SDK ----------
const tg = window.Telegram ? window.Telegram.WebApp : null;
if (tg) {
  tg.ready();
  tg.expand();
  // Цвет шапки под фон приложения
  try { tg.setHeaderColor(tg.themeParams.bg_color || '#0f1620'); } catch (e) {}
}

// Лёгкая обёртка над тактильной отдачей (вибрацией)
function haptic(type) {
  if (!tg || !tg.HapticFeedback) return;
  try {
    if (type === 'tap') tg.HapticFeedback.impactOccurred('light');
    else if (type === 'win') tg.HapticFeedback.notificationOccurred('success');
    else if (type === 'lose') tg.HapticFeedback.notificationOccurred('error');
    else if (type === 'draw') tg.HapticFeedback.notificationOccurred('warning');
  } catch (e) {}
}

// ---------- Состояние игры ----------
const HUMAN = 'X';
const AI = 'O';
const WIN_LINES = [
  [0,1,2],[3,4,5],[6,7,8], // ряды
  [0,3,6],[1,4,7],[2,5,8], // столбцы
  [0,4,8],[2,4,6]          // диагонали
];

let board = Array(9).fill('');
let gameOver = false;
let lock = false;            // блокировка кликов, пока ходит ИИ / идёт анимация
let difficulty = 'impossible';
const scores = { you: 0, draw: 0, ai: 0 };

// ---------- DOM ----------
const boardEl = document.getElementById('board');
const statusEl = document.getElementById('status');
const overlay = document.getElementById('overlay');
const overlayEmoji = document.getElementById('overlayEmoji');
const overlayText = document.getElementById('overlayText');

// SVG-разметка для крестика и нолика (рисуются с анимацией обводки)
const X_SVG = `
  <svg viewBox="0 0 100 100">
    <path class="stroke" style="--len:113" d="M22 22 L78 78" />
    <path class="stroke" style="--len:113" d="M78 22 L22 78" />
  </svg>`;
const O_SVG = `
  <svg viewBox="0 0 100 100">
    <circle class="stroke" style="--len:226" cx="50" cy="50" r="30" />
  </svg>`;

// ---------- Построение поля ----------
function buildBoard() {
  boardEl.innerHTML = '';
  for (let i = 0; i < 9; i++) {
    const cell = document.createElement('button');
    cell.className = 'cell';
    cell.dataset.index = i;
    cell.addEventListener('click', () => onCellClick(i));
    boardEl.appendChild(cell);
  }
}

function cellAt(i) { return boardEl.children[i]; }

// ---------- Обработка хода игрока ----------
function onCellClick(i) {
  if (gameOver || lock || board[i] !== '') return;
  makeMove(i, HUMAN);
  haptic('tap');

  const result = evaluateBoard();
  if (result) return finishGame(result);

  // Ход ИИ с небольшой «задумчивостью» для естественности
  lock = true;
  statusEl.textContent = 'ИИ думает…';
  setTimeout(() => {
    const move = chooseAiMove();
    if (move != null) makeMove(move, AI);
    const res2 = evaluateBoard();
    if (res2) return finishGame(res2);
    lock = false;
    statusEl.textContent = 'Твой ход';
  }, 420);
}

function makeMove(i, player) {
  board[i] = player;
  const cell = cellAt(i);
  cell.classList.add('filled', 'cell-appear', player === 'X' ? 'mark-x' : 'mark-o');
  cell.innerHTML = player === 'X' ? X_SVG : O_SVG;
}

// ---------- Проверка результата ----------
// Возвращает {winner, line} | {draw:true} | null (игра продолжается)
function evaluateBoard() {
  for (const line of WIN_LINES) {
    const [a,b,c] = line;
    if (board[a] && board[a] === board[b] && board[b] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every(v => v !== '')) return { draw: true };
  return null;
}

// ---------- Завершение игры + анимации ----------
function finishGame(result) {
  gameOver = true;
  lock = true;

  if (result.draw) {
    statusEl.textContent = 'Ничья!';
    scores.draw++;
    haptic('draw');
    showOverlay('🤝', 'Ничья!', 700);
  } else if (result.winner === HUMAN) {
    statusEl.textContent = 'Ты победил! 🎉';
    scores.you++;
    highlightLine(result.line, 'win');
    haptic('win');
    confettiBurst();
    showOverlay('🏆', 'Победа!', 600);
  } else {
    statusEl.textContent = 'ИИ победил';
    scores.ai++;
    highlightLine(result.line, 'lose');
    haptic('lose');
    boardEl.classList.add('shake');
    setTimeout(() => boardEl.classList.remove('shake'), 600);
    showOverlay('🤖', 'ИИ победил', 700);
  }
  updateScores();
}

function highlightLine(line, type) {
  line.forEach(i => cellAt(i).classList.add(type));
}

function updateScores() {
  const map = { you: 'scoreYou', draw: 'scoreDraw', ai: 'scoreAi' };
  for (const k in map) {
    const el = document.getElementById(map[k]);
    el.textContent = scores[k];
    el.classList.add('bump');
    setTimeout(() => el.classList.remove('bump'), 250);
  }
}

function showOverlay(emoji, text, delay) {
  setTimeout(() => {
    overlayEmoji.textContent = emoji;
    overlayText.textContent = text;
    overlay.classList.add('show');
    overlay.setAttribute('aria-hidden', 'false');
  }, delay);
}

function hideOverlay() {
  overlay.classList.remove('show');
  overlay.setAttribute('aria-hidden', 'true');
}

// ---------- Новая игра ----------
function resetGame() {
  board = Array(9).fill('');
  gameOver = false;
  lock = false;
  hideOverlay();
  buildBoard();
  statusEl.textContent = 'Твой ход — ты играешь крестиками';
}

// ============================================================
//  ИИ
// ============================================================
function chooseAiMove() {
  const empty = board.map((v, i) => v === '' ? i : null).filter(v => v !== null);
  if (empty.length === 0) return null;

  if (difficulty === 'easy') {
    // Случайный ход — легко обыграть
    return empty[Math.floor(Math.random() * empty.length)];
  }
  if (difficulty === 'medium') {
    // 65% — оптимально, 35% — случайно: иногда ошибается
    if (Math.random() < 0.65) return bestMove();
    return empty[Math.floor(Math.random() * empty.length)];
  }
  // impossible — всегда оптимально
  return bestMove();
}

// Лучший ход для ИИ через minimax с alpha-beta отсечением
function bestMove() {
  let best = -Infinity, move = null;
  for (let i = 0; i < 9; i++) {
    if (board[i] === '') {
      board[i] = AI;
      const score = minimax(board, 0, false, -Infinity, Infinity);
      board[i] = '';
      if (score > best) { best = score; move = i; }
    }
  }
  return move;
}

function minimax(b, depth, isMaximizing, alpha, beta) {
  const result = evaluateBoard();
  if (result) {
    if (result.draw) return 0;
    // Чем быстрее победа / чем позже поражение — тем лучше.
    if (result.winner === AI) return 10 - depth;
    return depth - 10;
  }

  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (b[i] === '') {
        b[i] = AI;
        best = Math.max(best, minimax(b, depth + 1, false, alpha, beta));
        b[i] = '';
        alpha = Math.max(alpha, best);
        if (beta <= alpha) break;
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (b[i] === '') {
        b[i] = HUMAN;
        best = Math.min(best, minimax(b, depth + 1, true, alpha, beta));
        b[i] = '';
        beta = Math.min(beta, best);
        if (beta <= alpha) break;
      }
    }
    return best;
  }
}

// ============================================================
//  Конфетти (анимация победы) — без внешних библиотек
// ============================================================
const canvas = document.getElementById('fx');
const ctx = canvas.getContext('2d');
let particles = [];
let rafId = null;

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function confettiBurst() {
  const colors = ['#ff5a7a', '#38d6c4', '#ffd84d', '#3aa0ff', '#b06bff'];
  for (let i = 0; i < 120; i++) {
    particles.push({
      x: canvas.width / 2,
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 12,
      vy: Math.random() * -12 - 4,
      size: Math.random() * 7 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      life: 1
    });
  }
  if (!rafId) animateConfetti();
}

function animateConfetti() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles.forEach(p => {
    p.vy += 0.35;            // гравитация
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vr;
    p.life -= 0.008;
    ctx.save();
    ctx.globalAlpha = Math.max(p.life, 0);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
    ctx.restore();
  });
  particles = particles.filter(p => p.life > 0 && p.y < canvas.height + 30);
  if (particles.length > 0) {
    rafId = requestAnimationFrame(animateConfetti);
  } else {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    rafId = null;
  }
}

// ============================================================
//  Слушатели интерфейса
// ============================================================
document.getElementById('difficulty').addEventListener('click', (e) => {
  const btn = e.target.closest('.diff-btn');
  if (!btn) return;
  difficulty = btn.dataset.level;
  document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('is-active'));
  btn.classList.add('is-active');
  haptic('tap');
  resetGame();
});

document.getElementById('restart').addEventListener('click', () => { haptic('tap'); resetGame(); });
document.getElementById('overlayBtn').addEventListener('click', () => { haptic('tap'); resetGame(); });

// Старт
buildBoard();
