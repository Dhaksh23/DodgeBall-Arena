// DodgeBall Arena - Complete 2D HTML5 Canvas Game

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const scoreEl = document.getElementById('scoreValue');
const waveEl = document.getElementById('waveValue');
const timerEl = document.getElementById('timerValue');
const ballsEl = document.getElementById('ballsValue');
const enemiesEl = document.getElementById('enemiesValue');
const bestEl = document.getElementById('bestValue');
const livesEl = document.getElementById('livesDisplay');
const dashBarEl = document.getElementById('dashBar');
const muteBtn = document.getElementById('muteBtn');
const volumeSlider = document.getElementById('volumeSlider');

const startOverlay = document.getElementById('startOverlay');
const pauseOverlay = document.getElementById('pauseOverlay');
const victoryOverlay = document.getElementById('victoryOverlay');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const victoryScoreEl = document.getElementById('victoryScore');
const victoryWaveEl = document.getElementById('victoryWave');
const finalScoreEl = document.getElementById('finalScore');
const finalWaveEl = document.getElementById('finalWave');

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('resumeBtn').addEventListener('click', togglePause);
document.getElementById('restartPauseBtn').addEventListener('click', startGame);
document.getElementById('nextLevelBtn').addEventListener('click', nextLevel);
document.getElementById('replayVictoryBtn').addEventListener('click', startGame);
document.getElementById('restartBtn').addEventListener('click', startGame);

// Audio Synthesizer & Background Music (Web Audio API)
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
let masterGain = null;
let masterVolume = 0.6;
let isMuted = false;
let musicInterval = null;
let musicStep = 0;

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new AudioCtx();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = isMuted ? 0 : masterVolume;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function updateAudioGain() {
  if (masterGain && audioCtx) {
    masterGain.gain.setValueAtTime(isMuted ? 0 : masterVolume, audioCtx.currentTime);
  }
}

muteBtn.addEventListener('click', () => {
  isMuted = !isMuted;
  muteBtn.textContent = isMuted ? '🔇' : '🔊';
  updateAudioGain();
});

volumeSlider.addEventListener('input', (e) => {
  masterVolume = Number(e.target.value) / 100;
  if (masterVolume > 0 && isMuted) {
    isMuted = false;
    muteBtn.textContent = '🔊';
  }
  updateAudioGain();
});

function startMusic() {
  if (musicInterval) return;
  const bassNotes = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
  musicInterval = setInterval(() => {
    if (gameState !== 'playing' || isMuted) return;
    ensureAudio();
    const now = audioCtx.currentTime;
    const freq = bassNotes[musicStep % bassNotes.length];
    musicStep++;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }, 240);
}

function playSound(type) {
  if (isMuted) return;
  ensureAudio();

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(masterGain);

  const now = audioCtx.currentTime;
  if (type === 'throw') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
    osc.start(now);
    osc.stop(now + 0.12);
  } else if (type === 'hit') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.22);
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.22);
    osc.start(now);
    osc.stop(now + 0.22);
  } else if (type === 'pickup') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.08);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
    osc.start(now);
    osc.stop(now + 0.08);
  } else if (type === 'dash') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.1);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
    osc.start(now);
    osc.stop(now + 0.1);
  } else if (type === 'wave') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(330, now);
    osc.frequency.setValueAtTime(440, now + 0.08);
    osc.frequency.setValueAtTime(660, now + 0.16);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
    osc.start(now);
    osc.stop(now + 0.35);
  }
}

// Game State
const ARENA = {
  width: canvas.width,
  height: canvas.height,
  padding: 24,
};

let gameState = 'start'; // 'start', 'playing', 'paused', 'gameover'
let score = 0;
let wave = 1;
let elapsedTime = 0;
let bestScore = Number(localStorage.getItem('dodgeball_best') || 0);
bestEl.textContent = bestScore;

let lastTime = 0;
let shakeTime = 0;
let shakeIntensity = 0;

// Input State
const keys = {};
const mouse = { x: ARENA.width / 2, y: ARENA.height / 2, down: false };

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if ((k === 'p' || k === 'escape') && (gameState === 'playing' || gameState === 'paused')) {
    togglePause();
  }
  if (k === ' ' && gameState === 'playing') {
    e.preventDefault();
    playerThrow();
  }
  if (k === 'shift' && gameState === 'playing') {
    e.preventDefault();
    triggerDash();
  }
  if (k === 'e' && gameState === 'playing') {
    e.preventDefault();
    triggerCatch();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});

window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
});

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  mouse.x = (e.clientX - rect.left) * scaleX;
  mouse.y = (e.clientY - rect.top) * scaleY;
});

canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0 && gameState === 'playing') {
    playerThrow();
  }
});

// Entities
let player;
let enemies = [];
let balls = [];
let particles = [];
let floatingTexts = [];
let barriers = [];
let rotators = [];
let dangerZones = [];
let dangerSpawnTimer = 4;
let crossfireTimer = 6.5;
let waveBannerTimer = 0;
let tutorialProgress = { moved: false, thrown: false, dodged: false, caught: false };

function createPlayer() {
  return {
    x: ARENA.width * 0.25,
    y: ARENA.height / 2,
    vx: 0,
    vy: 0,
    radius: 18,
    speed: 280,
    lives: 3,
    maxLives: 3,
    hasBall: true,
    invulnTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashCooldownMax: 1.6,
    throwCooldown: 0,
    throwCooldownMax: 0.45,
    catchTimer: 0,
    catchWindow: 0.28,
    catchCooldown: 0,
    catchCooldownMax: 0.75,
    catchFlashTimer: 0,
    damageFlashTimer: 0,
    throwAnimTimer: 0,
    celebrateTimer: 0,
    animTime: 0,
    dashVx: 0,
    dashVy: 0,
    color: '#38bdf8',
  };
}

function createEnemy(x, y, speedMult) {
  const roll = Math.random();
  const pattern = roll < 0.5 ? 'normal' : roll < 0.8 ? 'sniper' : 'spread';
  const colorMap = { normal: '#f43f5e', sniper: '#a855f7', spread: '#f97316' };
  return {
    x,
    y,
    radius: 18,
    speed: (125 + Math.random() * 35) * speedMult,
    pattern,
    hasBall: Math.random() < 0.65,
    aimTimer: pattern === 'sniper' ? 1.4 + Math.random() * 1.2 : 0.8 + Math.random() * 1.2,
    aimDuration: pattern === 'sniper' ? 0.95 : Math.max(0.45, 0.9 - wave * 0.04),
    isAiming: false,
    strafeDir: Math.random() < 0.5 ? 1 : -1,
    strafeTimer: 1 + Math.random() * 1.5,
    color: colorMap[pattern],
  };
}

function createBall(x, y, vx, vy, owner) {
  return {
    x,
    y,
    vx,
    vy,
    radius: 10,
    owner, // 'player', 'enemy', or 'neutral'
    bounces: 0,
    maxBounces: 3,
    trail: [],
  };
}

function spawnParticles(x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 200;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 2 + Math.random() * 4,
      life: 0.35 + Math.random() * 0.3,
      maxLife: 0.65,
      color,
    });
  }
}

function spawnFloatingText(x, y, text, color = '#facc15') {
  floatingTexts.push({ x, y, text, color, life: 0.75, maxLife: 0.75 });
}

function triggerShake(intensity, duration) {
  shakeIntensity = intensity;
  shakeTime = duration;
}

function startGame() {
  score = 0;
  wave = 1;
  elapsedTime = 0;
  player = createPlayer();
  enemies = [];
  balls = [];
  particles = [];
  floatingTexts = [];
  barriers = [];
  rotators = [];
  dangerZones = [];
  dangerSpawnTimer = 4;
  crossfireTimer = 6.5;
  tutorialProgress = { moved: false, thrown: false, dodged: false, caught: false };
  spawnWave(wave);
  updateHUD();

  startOverlay.classList.remove('active');
  pauseOverlay.classList.remove('active');
  victoryOverlay.classList.remove('active');
  gameOverOverlay.classList.remove('active');
  gameState = 'playing';
  startMusic();
  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function togglePause() {
  if (gameState === 'playing') {
    gameState = 'paused';
    pauseOverlay.classList.add('active');
  } else if (gameState === 'paused') {
    gameState = 'playing';
    pauseOverlay.classList.remove('active');
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
  }
}

function nextLevel() {
  wave += 1;
  victoryOverlay.classList.remove('active');
  spawnWave(wave);
  updateHUD();
  gameState = 'playing';
  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function gameOver() {
  gameState = 'gameover';
  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem('dodgeball_best', String(bestScore));
    bestEl.textContent = bestScore;
  }
  finalScoreEl.textContent = score;
  finalWaveEl.textContent = wave;
  gameOverOverlay.classList.add('active');
}

function spawnWave(waveNum) {
  enemies = [];
  if (waveNum === 1) {
    // Level 1 Tutorial: 1 slow, predictable enemy
    const tutorialEnemy = createEnemy(ARENA.width * 0.76, ARENA.height / 2, 0.55);
    tutorialEnemy.pattern = 'normal';
    tutorialEnemy.color = '#f43f5e';
    tutorialEnemy.aimDuration = 1.25;
    tutorialEnemy.aimTimer = 2.2;
    enemies.push(tutorialEnemy);
  } else if (waveNum === 2) {
    // Level 2: Multiple intelligent enemies with faster throws & mixed attack patterns
    const level2Patterns = ['normal', 'sniper', 'spread', 'normal'];
    const colorMap = { normal: '#f43f5e', sniper: '#a855f7', spread: '#f97316' };
    for (let i = 0; i < level2Patterns.length; i++) {
      const x = ARENA.width * 0.64 + Math.random() * (ARENA.width * 0.28);
      const y = ARENA.padding + 50 + (i / (level2Patterns.length - 1)) * (ARENA.height - ARENA.padding * 2 - 100);
      const e = createEnemy(x, y, 1.18);
      e.pattern = level2Patterns[i];
      e.color = colorMap[e.pattern];
      e.hasBall = true;
      e.aimTimer = 0.6 + Math.random() * 1.1; // unpredictable staggered throws
      enemies.push(e);
    }
  } else {
    const count = Math.min(2 + waveNum, 9);
    const speedMult = 1 + (waveNum - 1) * 0.08;

    for (let i = 0; i < count; i++) {
      const x = ARENA.width * 0.62 + Math.random() * (ARENA.width * 0.3);
      const y = ARENA.padding + 40 + Math.random() * (ARENA.height - ARENA.padding * 2 - 80);
      enemies.push(createEnemy(x, y, speedMult));
    }
  }

  // Spawn a couple of neutral balls in the center
  const neutralCount = Math.max(2, 4 - balls.filter((b) => b.owner === 'neutral').length);
  for (let i = 0; i < neutralCount; i++) {
    const bx = ARENA.width * 0.45 + Math.random() * (ARENA.width * 0.1);
    const by = ARENA.padding + 50 + Math.random() * (ARENA.height - ARENA.padding * 2 - 100);
    balls.push(createBall(bx, by, 0, 0, 'neutral'));
  }

  // Spawn arena hazards on Level 2+
  barriers = [];
  rotators = [];
  dangerZones = [];
  if (waveNum >= 2) {
    barriers.push({
      x: ARENA.width * 0.48,
      y: ARENA.height * 0.3,
      w: 14,
      h: 90,
      vy: 110,
    });
    rotators.push({
      x: ARENA.width * 0.5,
      y: ARENA.height * 0.5,
      length: 90,
      angle: 0,
      speed: 1.4 + waveNum * 0.15,
    });
  }

  waveBannerTimer = 1.6;
  playSound('wave');
}

function triggerDash() {
  if (player.dashCooldown > 0 || player.dashTimer > 0) return;

  let dx = 0;
  let dy = 0;
  if (keys['w'] || keys['arrowup']) dy -= 1;
  if (keys['s'] || keys['arrowdown']) dy += 1;
  if (keys['a'] || keys['arrowleft']) dx -= 1;
  if (keys['d'] || keys['arrowright']) dx += 1;

  if (dx === 0 && dy === 0) {
    const angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    dx = Math.cos(angle);
    dy = Math.sin(angle);
  } else {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
  }

  player.dashVx = dx * 720;
  player.dashVy = dy * 720;
  player.dashTimer = 0.16;
  player.dashCooldown = player.dashCooldownMax;
  player.invulnTimer = Math.max(player.invulnTimer, 0.22);
  tutorialProgress.dodged = true;
  spawnParticles(player.x, player.y, '#38bdf8', 10);
  playSound('dash');

  // Reward close-call dodge if an enemy ball is nearby
  for (const b of balls) {
    if (b.owner === 'enemy' && !b.dodged && Math.hypot(b.x - player.x, b.y - player.y) < 130) {
      b.dodged = true;
      const pts = 50 * wave;
      score += pts;
      spawnFloatingText(player.x, player.y - 26, `DODGE! +${pts}`, '#38bdf8');
      break;
    }
  }
}

function triggerCatch() {
  if (player.hasBall || player.catchCooldown > 0 || player.catchTimer > 0) return;
  player.catchTimer = player.catchWindow;
  player.catchCooldown = player.catchCooldownMax;
}

function playerThrow() {
  if (!player.hasBall || player.throwCooldown > 0) return;
  const angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  const speed = 660;
  const bx = player.x + Math.cos(angle) * (player.radius + 12);
  const by = player.y + Math.sin(angle) * (player.radius + 12);
  balls.push(createBall(bx, by, Math.cos(angle) * speed, Math.sin(angle) * speed, 'player'));
  player.hasBall = false;
  player.throwCooldown = player.throwCooldownMax;
  player.throwAnimTimer = 0.18;
  tutorialProgress.thrown = true;
  playSound('throw');
}

let lastRenderedLives = -1;

function updateHUD() {
  scoreEl.textContent = score;
  waveEl.textContent = wave;
  bestEl.textContent = bestScore;

  const mins = String(Math.floor(elapsedTime / 60)).padStart(2, '0');
  const secs = String(Math.floor(elapsedTime % 60)).padStart(2, '0');
  timerEl.textContent = `${mins}:${secs}`;
  ballsEl.textContent = balls.length + (player.hasBall ? 1 : 0);
  enemiesEl.textContent = enemies.length;

  if (lastRenderedLives !== player.lives) {
    lastRenderedLives = player.lives;
    livesEl.innerHTML = '';
    for (let i = 0; i < player.maxLives; i++) {
      const heart = document.createElement('div');
      heart.className = 'heart' + (i >= player.lives ? ' lost' : '');
      livesEl.appendChild(heart);
    }
  }

  const dashPct = Math.max(0, 1 - player.dashCooldown / player.dashCooldownMax) * 100;
  dashBarEl.style.width = `${dashPct}%`;
}

function clampToArena(entity) {
  const minX = ARENA.padding + entity.radius;
  const maxX = ARENA.width - ARENA.padding - entity.radius;
  const minY = ARENA.padding + entity.radius;
  const maxY = ARENA.height - ARENA.padding - entity.radius;
  entity.x = Math.max(minX, Math.min(maxX, entity.x));
  entity.y = Math.max(minY, Math.min(maxY, entity.y));
}

function update(dt) {
  elapsedTime += dt;
  if (waveBannerTimer > 0) waveBannerTimer -= dt;
  if (shakeTime > 0) shakeTime -= dt;

  // Player timers
  if (player.invulnTimer > 0) player.invulnTimer -= dt;
  if (player.dashCooldown > 0) {
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  }
  if (player.throwCooldown > 0) {
    player.throwCooldown = Math.max(0, player.throwCooldown - dt);
  }
  if (player.catchTimer > 0) {
    player.catchTimer = Math.max(0, player.catchTimer - dt);
  }
  if (player.catchCooldown > 0) {
    player.catchCooldown = Math.max(0, player.catchCooldown - dt);
  }
  if (player.catchFlashTimer > 0) {
    player.catchFlashTimer = Math.max(0, player.catchFlashTimer - dt);
  }
  if (player.damageFlashTimer > 0) {
    player.damageFlashTimer = Math.max(0, player.damageFlashTimer - dt);
  }
  if (player.throwAnimTimer > 0) {
    player.throwAnimTimer = Math.max(0, player.throwAnimTimer - dt);
  }
  if (player.celebrateTimer > 0) {
    player.celebrateTimer = Math.max(0, player.celebrateTimer - dt);
  }
  player.animTime += dt;

  // Player movement
  if (player.dashTimer > 0) {
    player.dashTimer -= dt;
    player.x += player.dashVx * dt;
    player.y += player.dashVy * dt;
  } else {
    let dx = 0;
    let dy = 0;
    if (keys['w'] || keys['arrowup']) dy -= 1;
    if (keys['s'] || keys['arrowdown']) dy += 1;
    if (keys['a'] || keys['arrowleft']) dx -= 1;
    if (keys['d'] || keys['arrowright']) dx += 1;

    let targetVx = 0;
    let targetVy = 0;
    if (dx !== 0 || dy !== 0) {
      tutorialProgress.moved = true;
      const len = Math.hypot(dx, dy);
      targetVx = (dx / len) * player.speed;
      targetVy = (dy / len) * player.speed;
    }

    // Smooth, responsive velocity interpolation
    const accel = 18;
    const blend = Math.min(1, accel * dt);
    player.vx += (targetVx - player.vx) * blend;
    player.vy += (targetVy - player.vy) * blend;

    player.x += player.vx * dt;
    player.y += player.vy * dt;
  }
  clampToArena(player);

  // Enemies update
  for (const enemy of enemies) {
    enemy.strafeTimer -= dt;
    if (enemy.strafeTimer <= 0) {
      enemy.strafeDir *= -1;
      enemy.strafeTimer = 1 + Math.random() * 1.5;
    }

    const toPlayerX = player.x - enemy.x;
    const toPlayerY = player.y - enemy.y;
    const distToPlayer = Math.hypot(toPlayerX, toPlayerY) || 1;

    // Evade incoming player balls
    let evading = false;
    for (const b of balls) {
      if (b.owner === 'player') {
        const dxB = enemy.x - b.x;
        const dyB = enemy.y - b.y;
        const distB = Math.hypot(dxB, dyB);
        if (distB < 190 && distB > 1) {
          const bSpeed = Math.hypot(b.vx, b.vy) || 1;
          const dot = (dxB / distB) * (b.vx / bSpeed) + (dyB / distB) * (b.vy / bSpeed);
          if (dot > 0.7) {
            // Sidestep perpendicular to incoming ball
            const perpX = -b.vy / bSpeed;
            const perpY = b.vx / bSpeed;
            const side = (dxB * perpX + dyB * perpY) >= 0 ? 1 : -1;
            enemy.x += perpX * side * enemy.speed * 1.25 * dt;
            enemy.y += perpY * side * enemy.speed * 1.25 * dt;
            evading = true;
            break;
          }
        }
      }
    }

    if (!evading && !enemy.hasBall) {
      // Seek nearest neutral ball
      let nearest = null;
      let bestDist = Infinity;
      for (const b of balls) {
        if (b.owner === 'neutral') {
          const d = Math.hypot(b.x - enemy.x, b.y - enemy.y);
          if (d < bestDist) {
            bestDist = d;
            nearest = b;
          }
        }
      }
      if (nearest) {
        const ang = Math.atan2(nearest.y - enemy.y, nearest.x - enemy.x);
        enemy.x += Math.cos(ang) * enemy.speed * dt;
        enemy.y += Math.sin(ang) * enemy.speed * dt;
      } else {
        // Strafe
        enemy.y += enemy.strafeDir * enemy.speed * 0.7 * dt;
      }
    } else if (!evading && enemy.hasBall) {
      // Keep medium distance and strafe
      const desiredDist = 320;
      const moveRadial = distToPlayer > desiredDist ? 0.5 : -0.4;
      const nx = toPlayerX / distToPlayer;
      const ny = toPlayerY / distToPlayer;
      // Perpendicular strafe
      const sx = -ny * enemy.strafeDir;
      const sy = nx * enemy.strafeDir;

      enemy.x += (nx * moveRadial + sx * 0.8) * enemy.speed * dt;
      enemy.y += (ny * moveRadial + sy * 0.8) * enemy.speed * dt;

      // Aiming & throwing with predictive lead
      enemy.aimTimer -= dt;
      if (enemy.aimTimer <= enemy.aimDuration && !enemy.isAiming) {
        enemy.isAiming = true;
      }
      if (enemy.aimTimer <= 0) {
        const isTutorial = wave === 1;
        const baseSpeed = isTutorial ? 300 : Math.min(540, 380 + wave * 18);
        const speedMult = enemy.pattern === 'sniper' ? 1.3 : enemy.pattern === 'spread' ? 0.85 : 1;
        const ballSpeed = baseSpeed * speedMult;
        const leadScale = isTutorial ? 0 : enemy.pattern === 'sniper' ? 0.85 : 0.65;
        const leadTime = Math.min(0.5, (distToPlayer / ballSpeed) * leadScale);
        const targetX = player.x + (player.vx || 0) * leadTime;
        const targetY = player.y + (player.vy || 0) * leadTime;
        const baseAngle = Math.atan2(targetY - enemy.y, targetX - enemy.x);

        const offsets = enemy.pattern === 'spread' ? [-0.18, 0.18] : [0];
        for (const offset of offsets) {
          const angle = baseAngle + offset;
          const bx = enemy.x + Math.cos(angle) * (enemy.radius + 12);
          const by = enemy.y + Math.sin(angle) * (enemy.radius + 12);
          balls.push(createBall(bx, by, Math.cos(angle) * ballSpeed, Math.sin(angle) * ballSpeed, 'enemy'));
        }

        enemy.hasBall = false;
        enemy.isAiming = false;
        const baseCooldown = enemy.pattern === 'sniper' ? 1.8 : 1.1;
        enemy.aimTimer = Math.max(0.55, baseCooldown - wave * 0.06) + Math.random() * 0.9;
        playSound('throw');
      }
    }
    // Tactical separation from other enemies to avoid clumping
    for (const other of enemies) {
      if (other === enemy) continue;
      const dxE = enemy.x - other.x;
      const dyE = enemy.y - other.y;
      const distE = Math.hypot(dxE, dyE);
      if (distE > 0 && distE < 72) {
        const push = (72 - distE) / 72;
        enemy.x += (dxE / distE) * push * 90 * dt;
        enemy.y += (dyE / distE) * push * 90 * dt;
      }
    }

    clampToArena(enemy);
  }

  // Update moving barriers & rotating obstacles
  for (const bar of barriers) {
    bar.y += bar.vy * dt;
    if (bar.y < ARENA.padding + 20 || bar.y + bar.h > ARENA.height - ARENA.padding - 20) {
      bar.vy *= -1;
      bar.y = Math.max(ARENA.padding + 20, Math.min(ARENA.height - ARENA.padding - 20 - bar.h, bar.y));
    }
  }
  for (const rot of rotators) {
    rot.angle += rot.speed * dt;
  }

  // Coordinated simultaneous crossfire attacks (Level 2+)
  if (wave >= 2 && enemies.length >= 2) {
    crossfireTimer -= dt;
    if (crossfireTimer <= 0) {
      crossfireTimer = Math.max(4.5, 7.5 - wave * 0.3);
      for (const e of enemies) {
        if (e.hasBall) {
          e.aimTimer = Math.min(e.aimTimer, 0.7);
          e.isAiming = true;
        }
      }
      spawnFloatingText(ARENA.width / 2, ARENA.padding + 44, 'CROSSFIRE INCOMING!', '#f43f5e');
    }
  }

  // Update temporary danger zones (Level 2+)
  if (wave >= 2) {
    dangerSpawnTimer -= dt;
    if (dangerSpawnTimer <= 0) {
      dangerSpawnTimer = 4.5 + Math.random() * 2.5;
      dangerZones.push({
        x: ARENA.padding + 90 + Math.random() * (ARENA.width - ARENA.padding * 2 - 180),
        y: ARENA.padding + 80 + Math.random() * (ARENA.height - ARENA.padding * 2 - 160),
        radius: 56,
        warningTimer: 1.4,
        activeTimer: 2.4,
      });
    }
  }
  for (let i = dangerZones.length - 1; i >= 0; i--) {
    const dz = dangerZones[i];
    if (dz.warningTimer > 0) {
      dz.warningTimer -= dt;
    } else {
      dz.activeTimer -= dt;
      if (player.invulnTimer <= 0 && Math.hypot(player.x - dz.x, player.y - dz.y) < dz.radius + player.radius * 0.6) {
        player.lives -= 1;
        player.invulnTimer = 1.2;
        player.damageFlashTimer = 0.4;
        spawnParticles(player.x, player.y, '#f43f5e', 18);
        triggerShake(9, 0.22);
        playSound('hit');
        if (player.lives <= 0) {
          updateHUD();
          gameOver();
          return;
        }
      }
      if (dz.activeTimer <= 0) dangerZones.splice(i, 1);
    }
  }

  // Balls update
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    if (b.owner !== 'neutral') {
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 8) b.trail.shift();
    } else {
      b.trail = [];
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // Air drag & natural deceleration
    if (b.owner !== 'neutral') {
      const drag = Math.pow(0.82, dt);
      b.vx *= drag;
      b.vy *= drag;
      if (Math.hypot(b.vx, b.vy) < 85) {
        b.owner = 'neutral';
        b.vx = 0;
        b.vy = 0;
      }
    }

    // Wall collisions
    let bounced = false;
    if (b.x - b.radius < ARENA.padding) {
      b.x = ARENA.padding + b.radius;
      b.vx *= -0.85;
      bounced = true;
    } else if (b.x + b.radius > ARENA.width - ARENA.padding) {
      b.x = ARENA.width - ARENA.padding - b.radius;
      b.vx *= -0.85;
      bounced = true;
    }
    if (b.y - b.radius < ARENA.padding) {
      b.y = ARENA.padding + b.radius;
      b.vy *= -0.85;
      bounced = true;
    } else if (b.y + b.radius > ARENA.height - ARENA.padding) {
      b.y = ARENA.height - ARENA.padding - b.radius;
      b.vy *= -0.85;
      bounced = true;
    }

    if (bounced && b.owner !== 'neutral') {
      b.bounces++;
      spawnParticles(b.x, b.y, '#94a3b8', 5);
      if (b.bounces >= b.maxBounces) {
        b.owner = 'neutral';
        b.vx = 0;
        b.vy = 0;
      }
    }

    // Ball vs moving barriers
    for (const bar of barriers) {
      if (
        b.x + b.radius > bar.x &&
        b.x - b.radius < bar.x + bar.w &&
        b.y + b.radius > bar.y &&
        b.y - b.radius < bar.y + bar.h
      ) {
        b.vx *= -1;
        b.x += b.vx > 0 ? 6 : -6;
        spawnParticles(b.x, b.y, '#38bdf8', 5);
      }
    }

    // Ball vs rotating obstacles
    for (const rot of rotators) {
      const half = rot.length / 2;
      const cos = Math.cos(rot.angle);
      const sin = Math.sin(rot.angle);
      const dxR = b.x - rot.x;
      const dyR = b.y - rot.y;
      const localX = dxR * cos + dyR * sin;
      const localY = -dxR * sin + dyR * cos;
      if (Math.abs(localX) < half + b.radius && Math.abs(localY) < 7 + b.radius) {
        b.vx *= -0.95;
        b.vy *= -0.95;
        b.x += b.vx * dt * 2;
        b.y += b.vy * dt * 2;
        spawnParticles(b.x, b.y, '#facc15', 5);
      }
    }

    // Check pickup by player
    if (b.owner === 'neutral' && !player.hasBall) {
      const d = Math.hypot(b.x - player.x, b.y - player.y);
      if (d < player.radius + b.radius + 6) {
        player.hasBall = true;
        balls.splice(i, 1);
        playSound('pickup');
        continue;
      }
    }

    // Check pickup by enemy
    if (b.owner === 'neutral') {
      let picked = false;
      for (const enemy of enemies) {
        if (!enemy.hasBall && Math.hypot(b.x - enemy.x, b.y - enemy.y) < enemy.radius + b.radius + 4) {
          enemy.hasBall = true;
          balls.splice(i, 1);
          picked = true;
          break;
        }
      }
      if (picked) continue;
    }

    // Player ball hitting enemy
    if (b.owner === 'player') {
      let hitEnemy = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (Math.hypot(b.x - enemy.x, b.y - enemy.y) < enemy.radius + b.radius) {
          spawnParticles(enemy.x, enemy.y, '#f43f5e', 20);
          triggerShake(6, 0.15);
          playSound('hit');
          score += 100 * wave;
          spawnFloatingText(enemy.x, enemy.y - 20, `+${100 * wave}`, '#f8fafc');
          enemies.splice(j, 1);
          b.owner = 'neutral';
          b.vx = 0;
          b.vy = 0;
          hitEnemy = true;
          break;
        }
      }
      if (hitEnemy) continue;
    }

    // Enemy ball hitting or caught by player
    if (b.owner === 'enemy') {
      const distToPlayer = Math.hypot(b.x - player.x, b.y - player.y);
      if (player.catchTimer > 0 && !player.hasBall && distToPlayer < player.radius + b.radius + 14) {
        player.hasBall = true;
        player.catchTimer = 0;
        player.catchFlashTimer = 0.3;
        tutorialProgress.caught = true;
        player.invulnTimer = Math.max(player.invulnTimer, 0.25);
        score += 150 * wave;
        spawnParticles(player.x, player.y, '#facc15', 18);
        playSound('pickup');
        balls.splice(i, 1);
        continue;
      }
      if (player.invulnTimer <= 0 && distToPlayer < player.radius + b.radius) {
        player.lives -= 1;
        player.invulnTimer = 1.2;
        player.damageFlashTimer = 0.4;
        spawnParticles(player.x, player.y, '#38bdf8', 22);
        triggerShake(10, 0.25);
        playSound('hit');
        b.owner = 'neutral';
        b.vx = 0;
        b.vy = 0;
        if (player.lives <= 0) {
          updateHUD();
          gameOver();
          return;
        }
      }
    }
  }

  // Ball-to-ball elastic collisions
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i];
      const b = balls[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (dist > 0 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const dvx = a.vx - b.vx;
        const dvy = a.vy - b.vy;
        const relVel = dvx * nx + dvy * ny;
        if (relVel > 0) {
          const restitution = 0.85;
          const impulse = relVel * restitution;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
          spawnParticles((a.x + b.x) / 2, (a.y + b.y) / 2, '#94a3b8', 4);
        }
      }
    }
  }

  // Particles update
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  // Floating texts update
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.y -= 36 * dt;
    ft.life -= dt;
    if (ft.life <= 0) floatingTexts.splice(i, 1);
  }

  // Next wave check -> show Victory / Level Cleared screen
  if (enemies.length === 0) {
    const roundBonus = 250 * wave;
    score += roundBonus;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem('dodgeball_best', String(bestScore));
    }
    player.celebrateTimer = 1.0;
    spawnParticles(player.x, player.y, '#4ade80', 24);
    updateHUD();
    victoryScoreEl.textContent = score;
    victoryWaveEl.textContent = wave;
    gameState = 'victory';
    victoryOverlay.classList.add('active');
    return;
  }

  updateHUD();
}

function drawArena() {
  const p = ARENA.padding;
  const cw = ARENA.width - p * 2;
  const ch = ARENA.height - p * 2;
  const midX = ARENA.width / 2;
  const midY = ARENA.height / 2;

  // Outer stadium apron
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, ARENA.width, ARENA.height);

  // Court base with subtle radial spotlight
  const courtGrad = ctx.createRadialGradient(midX, midY, 40, midX, midY, cw * 0.65);
  courtGrad.addColorStop(0, '#162238');
  courtGrad.addColorStop(1, '#0c1322');
  ctx.fillStyle = courtGrad;
  ctx.fillRect(p, p, cw, ch);

  // Alternating court floor bands
  const bandCount = 10;
  const bandW = cw / bandCount;
  for (let i = 0; i < bandCount; i++) {
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
      ctx.fillRect(p + i * bandW, p, bandW, ch);
    }
  }

  // Player Zone (left) & Opponent Zone (right)
  ctx.fillStyle = 'rgba(56, 189, 248, 0.045)';
  ctx.fillRect(p, p, cw / 2, ch);
  ctx.fillStyle = 'rgba(244, 63, 94, 0.045)';
  ctx.fillRect(midX, p, cw / 2, ch);

  // Subtle tactical grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
  ctx.lineWidth = 1;
  const gridSize = 48;
  for (let x = p + gridSize; x < ARENA.width - p; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, p);
    ctx.lineTo(x, ARENA.height - p);
    ctx.stroke();
  }
  for (let y = p + gridSize; y < ARENA.height - p; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(p, y);
    ctx.lineTo(ARENA.width - p, y);
    ctx.stroke();
  }

  // Attack / Throw Zone lines (left & right)
  const leftAttackX = p + cw * 0.28;
  const rightAttackX = p + cw * 0.72;
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.14)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(leftAttackX, p);
  ctx.lineTo(leftAttackX, ARENA.height - p);
  ctx.moveTo(rightAttackX, p);
  ctx.lineTo(rightAttackX, ARENA.height - p);
  ctx.stroke();
  ctx.setLineDash([]);

  // End-zone goal arcs
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p, midY, 95, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(244, 63, 94, 0.28)';
  ctx.beginPath();
  ctx.arc(ARENA.width - p, midY, 95, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.stroke();

  // Center court line
  ctx.save();
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
  ctx.shadowColor = 'rgba(56, 189, 248, 0.5)';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(midX, p);
  ctx.lineTo(midX, ARENA.height - p);
  ctx.stroke();
  ctx.restore();

  // Center circle (outer & inner ring)
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(midX, midY, 72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(midX, midY, 44, 0, Math.PI * 2);
  ctx.stroke();

  // Center spot
  ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.beginPath();
  ctx.arc(midX, midY, 6, 0, Math.PI * 2);
  ctx.fill();

  // Zone labels on floor
  ctx.font = 'bold 12px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.fillText('HOME ZONE', p + cw * 0.14, p + 22);
  ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
  ctx.fillText('OPPONENT ZONE', p + cw * 0.86, p + 22);

  // Court boundary with neon arcade glow
  ctx.save();
  ctx.strokeStyle = '#38bdf8';
  ctx.shadowColor = 'rgba(56, 189, 248, 0.65)';
  ctx.shadowBlur = 12;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(p, p, cw, ch);
  ctx.restore();

  // Corner accent brackets
  const cornerLen = 18;
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 3;
  const corners = [
    [p, p, 1, 1],
    [ARENA.width - p, p, -1, 1],
    [p, ARENA.height - p, 1, -1],
    [ARENA.width - p, ARENA.height - p, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * cornerLen);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * cornerLen, cy);
    ctx.stroke();
  }
}

function draw() {
  ctx.save();
  if (shakeTime > 0) {
    const sx = (Math.random() - 0.5) * shakeIntensity * 2;
    const sy = (Math.random() - 0.5) * shakeIntensity * 2;
    ctx.translate(sx, sy);
  }

  drawArena();

  // Draw temporary danger zones
  for (const dz of dangerZones) {
    if (dz.warningTimer > 0) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(dz.x, dz.y, dz.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(dz.x, dz.y, dz.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Draw moving barriers
  for (const bar of barriers) {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
    ctx.strokeRect(bar.x, bar.y, bar.w, bar.h);
  }

  // Draw rotating obstacles
  for (const rot of rotators) {
    ctx.save();
    ctx.translate(rot.x, rot.y);
    ctx.rotate(rot.angle);
    ctx.fillStyle = '#facc15';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 10;
    ctx.fillRect(-rot.length / 2, -5, rot.length, 10);
    ctx.restore();
  }

  // Aiming line for player when holding a ball
  if (player.hasBall) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(mouse.x, mouse.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Draw balls
  for (const b of balls) {
    const color =
      b.owner === 'player' ? '#38bdf8' : b.owner === 'enemy' ? '#f43f5e' : '#facc15';

    // Trail
    for (let i = 0; i < b.trail.length; i++) {
      const t = b.trail[i];
      const alpha = ((i + 1) / b.trail.length) * 0.45;
      ctx.fillStyle = b.owner === 'player' ? `rgba(56,189,248,${alpha})` : `rgba(244,63,94,${alpha})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, b.radius * ((i + 1) / b.trail.length), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Draw enemies
  for (const enemy of enemies) {
    if (enemy.isAiming) {
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(enemy.x, enemy.y);
      ctx.lineTo(player.x, player.y);
      ctx.stroke();
    }

    ctx.fillStyle = enemy.color;
    ctx.shadowColor = enemy.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Held ball indicator
    if (enemy.hasBall) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(enemy.x - 12, enemy.y - 12, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw player with smooth procedural sprite animations
  const blink = player.invulnTimer > 0 && Math.floor(player.invulnTimer * 16) % 2 === 0;
  if (!blink) {
    const speedMag = Math.hypot(player.vx || 0, player.vy || 0);
    const isMoving = speedMag > 25;
    let scaleX = 1;
    let scaleY = 1;
    let offsetY = 0;

    if (player.celebrateTimer > 0) {
      // Celebrating: joyful bounce
      offsetY = -Math.abs(Math.sin(player.animTime * 14)) * 10;
      scaleX = 1 + Math.sin(player.animTime * 14) * 0.08;
      scaleY = 1 - Math.sin(player.animTime * 14) * 0.08;
    } else if (player.dashTimer > 0) {
      // Dodging: sleek dash stretch
      scaleX = 1.25;
      scaleY = 0.8;
    } else if (player.throwAnimTimer > 0) {
      // Throwing: forward lunge squash/stretch
      scaleX = 1.18;
      scaleY = 0.86;
    } else if (player.damageFlashTimer > 0) {
      // Getting hit: recoil squash
      scaleX = 0.85;
      scaleY = 1.15;
    } else if (isMoving) {
      // Running: subtle rhythmic stride bob
      const bob = Math.sin(player.animTime * 16);
      scaleX = 1 + bob * 0.06;
      scaleY = 1 - bob * 0.06;
      offsetY = Math.abs(bob) * -2.5;
    }

    ctx.save();
    ctx.translate(player.x, player.y + offsetY);
    ctx.scale(scaleX, scaleY);

    ctx.fillStyle = player.damageFlashTimer > 0 ? '#f43f5e' : player.color;
    ctx.shadowColor = player.color;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // Catch window animation ring
    if (player.catchTimer > 0) {
      const progress = 1 - player.catchTimer / player.catchWindow;
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.85 - progress * 0.4})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.radius + 8 + progress * 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Successful catch flash & popup
    if (player.catchFlashTimer > 0) {
      ctx.strokeStyle = `rgba(56, 189, 248, ${player.catchFlashTimer / 0.3})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.radius + 16, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(250, 204, 21, ${player.catchFlashTimer / 0.3})`;
      ctx.font = 'bold 16px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CATCH!', player.x, player.y - player.radius - 14);
    }

    if (player.hasBall) {
      const angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(
        player.x + Math.cos(angle) * (player.radius + 6),
        player.y + Math.sin(angle) * (player.radius + 6),
        7,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  // Draw particles
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Draw floating score texts
  ctx.font = 'bold 16px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  for (const ft of floatingTexts) {
    ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;

  // Wave banner
  if (waveBannerTimer > 0) {
    ctx.fillStyle = `rgba(248, 250, 252, ${Math.min(1, waveBannerTimer)})`;
    ctx.font = 'bold 36px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(wave === 1 ? 'LEVEL 1: TUTORIAL' : `LEVEL ${wave}`, ARENA.width / 2, ARENA.height / 2 - 90);
  }

  // Interactive tutorial control hints on Level 1 (disappear as each action is mastered)
  if (wave === 1) {
    let hint = '';
    if (!tutorialProgress.moved) {
      hint = 'TUTORIAL: Move with WASD or Arrow Keys';
    } else if (!tutorialProgress.thrown) {
      hint = 'TUTORIAL: Aim with Mouse & Press SPACE (or Click) to Throw';
    } else if (!tutorialProgress.dodged) {
      hint = 'TUTORIAL: Press SHIFT to Dash & Dodge';
    } else if (!tutorialProgress.caught) {
      hint = 'TUTORIAL: Press E right before impact to CATCH an enemy ball!';
    }

    if (hint) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(ARENA.width / 2 - 260, ARENA.height - 62, 520, 30);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ARENA.width / 2 - 260, ARENA.height - 62, 520, 30);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 14px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(hint, ARENA.width / 2, ARENA.height - 42);
    }
  }

  // Damage feedback vignette & popup
  if (player.damageFlashTimer > 0) {
    const alpha = (player.damageFlashTimer / 0.4) * 0.35;
    ctx.fillStyle = `rgba(244, 63, 94, ${alpha})`;
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);

    ctx.fillStyle = `rgba(244, 63, 94, ${player.damageFlashTimer / 0.4})`;
    ctx.font = 'bold 18px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('-1 LIFE', player.x, player.y - player.radius - 16);
  }

  ctx.restore();
}

function gameLoop(timestamp) {
  if (gameState !== 'playing') return;
  const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
  lastTime = timestamp;

  update(dt);
  draw();

  if (gameState === 'playing') {
    requestAnimationFrame(gameLoop);
  }
}

// Initial background render
drawArena();
