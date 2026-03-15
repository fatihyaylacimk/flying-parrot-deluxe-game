const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const coinsEl = document.getElementById("coins");
const levelEl = document.getElementById("level");
const livesEl = document.getElementById("lives");
const bestEl = document.getElementById("best");
const weatherEl = document.getElementById("weather");
const bossEl = document.getElementById("boss");

const menu = document.getElementById("menu");
const menuTitle = document.getElementById("menuTitle");
const menuText = document.getElementById("menuText");

const W = canvas.width;
const H = canvas.height;
const GROUND_H = 78;

// =========================
// GAME STATE
// =========================
let gameStarted = false;
let gameOver = false;
let paused = false;
let frame = 0;

let score = 0;
let coins = 0;
let level = 1;
let lives = 3;
let best = Number(localStorage.getItem("parrotBestScore") || 0);

// başlangıç kolay
let gravity = 0.28;
let flapPower = -7.4;
let pipeSpeed = 2.0;
let spawnRate = 150;

let invincibleFrames = 0;
let shakeFrames = 0;
let shakePower = 0;

// weather
let weatherType = "Clear";
let weatherTimer = 0;
const weatherPool = ["Clear", "Rain", "Snow", "Fog"];

// boss
let bossActive = false;
let bossTimer = 0;

// parallax
let cloudOffset = 0;
let mountainOffset = 0;
let grassOffset = 0;

// =========================
// AUDIO
// =========================
let audioCtx = null;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

function tone(type, f1, f2, d, v = 0.05) {
  if (!audioCtx) return;

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(f1, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2), audioCtx.currentTime + d);

  gain.gain.setValueAtTime(v, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + d);

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start();
  osc.stop(audioCtx.currentTime + d);
}

function playFlapSound() {
  tone("square", 560, 260, 0.08, 0.05);
}

function playCoinSound() {
  tone("triangle", 600, 1200, 0.10, 0.05);
}

function playHitSound() {
  tone("sawtooth", 220, 90, 0.18, 0.07);
}

function playPointSound() {
  tone("triangle", 700, 1000, 0.08, 0.05);
}

function playBossSound() {
  tone("sawtooth", 180, 70, 0.25, 0.08);
}

// =========================
// OBJECTS
// =========================
const bird = {
  x: 190,
  y: 220,
  w: 42,
  h: 30,
  vy: 0,
  rot: 0,
  frameIndex: 0,
  frameTick: 0
};

const pipes = [];
const coinList = [];
const particles = [];
const popups = [];
const weatherParticles = [];

// =========================
// UI
// =========================
function updateHud() {
  scoreEl.textContent = `Score: ${score}`;
  coinsEl.textContent = `Coins: ${coins}`;
  levelEl.textContent = `Level: ${level}`;
  livesEl.textContent = `Lives: ${lives}`;
  bestEl.textContent = `Best: ${best}`;
  weatherEl.textContent = `Weather: ${weatherType}`;
  bossEl.textContent = `Boss: ${bossActive ? "On" : "Off"}`;
}

function showMenu(title, text) {
  menuTitle.innerHTML = title;
  menuText.innerHTML = text;
  menu.classList.remove("hidden");
}

function hideMenu() {
  menu.classList.add("hidden");
}

// =========================
// RESET / START / END
// =========================
function resetGame() {
  gameStarted = false;
  gameOver = false;
  paused = false;
  frame = 0;

  score = 0;
  coins = 0;
  level = 1;
  lives = 3;
  best = Number(localStorage.getItem("parrotBestScore") || 0);

  gravity = 0.28;
  flapPower = -7.4;
  pipeSpeed = 2.0;
  spawnRate = 150;

  invincibleFrames = 0;
  shakeFrames = 0;
  shakePower = 0;

  weatherType = "Clear";
  weatherTimer = 0;

  bossActive = false;
  bossTimer = 0;

  cloudOffset = 0;
  mountainOffset = 0;
  grassOffset = 0;

  bird.y = 220;
  bird.vy = 0;
  bird.rot = 0;
  bird.frameIndex = 0;
  bird.frameTick = 0;

  pipes.length = 0;
  coinList.length = 0;
  particles.length = 0;
  popups.length = 0;
  weatherParticles.length = 0;

  updateHud();

  showMenu(
    "Flying Parrot Deluxe",
    "Press ENTER to Start<br>SPACE = Fly<br>P = Pause<br>R = Restart"
  );
}

function startGame() {
  if (gameStarted || gameOver) return;

  initAudio();
  gameStarted = true;
  paused = false;
  hideMenu();
}

function endGame() {
  gameOver = true;
  gameStarted = false;
  paused = false;

  if (score > best) {
    best = score;
    localStorage.setItem("parrotBestScore", best);
  }

  updateHud();

  showMenu(
    "Game Over",
    `Final Score: ${score}<br>Coins: ${coins}<br>Press R to Restart`
  );
}

function togglePause() {
  if (!gameStarted || gameOver) return;

  paused = !paused;

  if (paused) {
    showMenu("Paused", "Press P to Continue");
  } else {
    hideMenu();
  }
}

// =========================
// INPUT
// =========================
function flap() {
  if (gameOver || paused) return;

  if (!gameStarted) {
    startGame();
  }

  bird.vy = flapPower;
  playFlapSound();
}

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();

  if (e.key === "Enter") {
    startGame();
  }

  if (e.code === "Space" || e.code === "ArrowUp") {
    e.preventDefault();
    flap();
  }

  if (key === "p") {
    togglePause();
  }

  if (key === "r") {
    resetGame();
  }
});

canvas.addEventListener("click", () => {
  if (gameOver) return;
  flap();
});

// =========================
// LEVEL / DIFFICULTY
// =========================
function updateDifficulty() {
  level = Math.floor(score / 10) + 1;

  if (level < 3) {
    gravity = 0.28;
    pipeSpeed = 2.0;
    spawnRate = 150;
  } else if (level < 6) {
    gravity = 0.31;
    pipeSpeed = 2.25;
    spawnRate = 135;
  } else {
    gravity = 0.34 + (level - 6) * 0.015;
    pipeSpeed = 2.6 + (level - 6) * 0.16;
    spawnRate = Math.max(85, 120 - (level - 6) * 4);
  }

  if (score > 0 && score % 15 === 0 && !bossActive) {
    bossActive = true;
    bossTimer = 420;
    playBossSound();
    spawnPopup(W / 2 - 40, 90, "BOSS!", "#ef4444");
  }

  updateHud();
}

// =========================
// SPAWN
// =========================
function spawnPipe() {
  let gap;

  if (level < 3) gap = 200;
  else if (level < 6) gap = 180;
  else gap = bossActive ? 125 : 155;

  const minTop = 70;
  const maxTop = 240;
  const topH = Math.floor(Math.random() * (maxTop - minTop + 1)) + minTop;

  pipes.push({
    x: W + 30,
    w: bossActive ? 90 : 74,
    topH: topH,
    bottomY: topH + gap,
    passed: false
  });

  coinList.push({
    x: W + 68,
    y: topH + gap / 2,
    r: 10,
    collected: false
  });
}

// =========================
// HIT / COLLISION
// =========================
function rectHit(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function hitBird() {
  if (invincibleFrames > 0 || gameOver) return;

  lives--;
  invincibleFrames = 80;
  bird.vy = -4;
  shakeFrames = 10;
  shakePower = 5;

  playHitSound();
  spawnParticles(bird.x + bird.w / 2, bird.y + bird.h / 2, "#ef4444", 16, 4);
  updateHud();

  if (lives <= 0) {
    endGame();
  }
}

function checkPipeCollision() {
  if (!gameStarted || paused || invincibleFrames > 0) return;

  const birdBox = {
    x: bird.x + 6,
    y: bird.y + 5,
    w: bird.w - 12,
    h: bird.h - 10
  };

  for (const p of pipes) {
    const topRect = {
      x: p.x,
      y: 0,
      w: p.w,
      h: p.topH
    };

    const bottomRect = {
      x: p.x,
      y: p.bottomY,
      w: p.w,
      h: H - GROUND_H - p.bottomY
    };

    if (rectHit(birdBox, topRect) || rectHit(birdBox, bottomRect)) {
      hitBird();
      break;
    }
  }
}

// =========================
// COINS
// =========================
function updateCoins() {
  if (!gameStarted || paused) return;

  for (let i = coinList.length - 1; i >= 0; i--) {
    const c = coinList[i];
    c.x -= pipeSpeed;

    const birdBox = {
      x: bird.x + 6,
      y: bird.y + 5,
      w: bird.w - 12,
      h: bird.h - 10
    };

    const coinBox = {
      x: c.x - c.r,
      y: c.y - c.r,
      w: c.r * 2,
      h: c.r * 2
    };

    if (!c.collected && rectHit(birdBox, coinBox)) {
      c.collected = true;
      coins++;
      playCoinSound();
      spawnParticles(c.x, c.y, "#facc15", 14, 4);
      spawnPopup(c.x - 10, c.y, "+1 Coin", "#facc15");
      updateHud();
    }

    if (c.collected || c.x < -30) {
      coinList.splice(i, 1);
    }
  }
}

// =========================
// PARTICLES / POPUPS
// =========================
function spawnParticles(x, y, color, count = 12, force = 4) {
  for (let i = 0; i < count; i++) {
    particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * force,
      vy: (Math.random() - 0.5) * force,
      life: 28 + Math.random() * 8,
      color,
      size: 2 + Math.random() * 2
    });
  }
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];

    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.05;
    p.life--;

    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / 36);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function spawnPopup(x, y, text, color) {
  popups.push({
    x,
    y,
    text,
    color,
    life: 40
  });
}

function updatePopups() {
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.y -= 0.45;
    p.life--;

    if (p.life <= 0) {
      popups.splice(i, 1);
    }
  }
}

function drawPopups() {
  ctx.font = "20px Arial";

  for (const p of popups) {
    ctx.globalAlpha = Math.max(0, p.life / 40);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }

  ctx.globalAlpha = 1;
}

// =========================
// WEATHER
// =========================
function updateWeather() {
  if (!gameStarted || paused) return;

  weatherTimer++;

  if (weatherTimer > 900) {
    weatherTimer = 0;
    weatherType = weatherPool[Math.floor(Math.random() * weatherPool.length)];
    updateHud();
  }

  if (weatherType === "Rain" && frame % 3 === 0) {
    weatherParticles.push({
      x: Math.random() * W,
      y: -10,
      vy: 8,
      type: "Rain"
    });
  }

  if (weatherType === "Snow" && frame % 6 === 0) {
    weatherParticles.push({
      x: Math.random() * W,
      y: -10,
      vy: 2,
      type: "Snow"
    });
  }

  for (let i = weatherParticles.length - 1; i >= 0; i--) {
    const p = weatherParticles[i];
    p.y += p.vy;

    if (p.y > H) {
      weatherParticles.splice(i, 1);
    }
  }
}

function drawWeather() {
  if (weatherType === "Fog") {
    ctx.fillStyle = "rgba(255,255,255,0.15)";
    ctx.fillRect(0, 0, W, H);
  }

  for (const p of weatherParticles) {
    if (p.type === "Rain") {
      ctx.fillStyle = "#dbeafe";
      ctx.fillRect(p.x, p.y, 2, 10);
    } else {
      ctx.fillStyle = "white";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// =========================
// UPDATES
// =========================
function updateBird() {
  if (!gameStarted || paused) return;

  bird.vy += gravity * 0.9;
  bird.vy *= 0.985;
  bird.y += bird.vy;

  bird.frameTick++;
  if (bird.frameTick >= 6) {
    bird.frameTick = 0;
    bird.frameIndex = (bird.frameIndex + 1) % 3;
  }

  if (bird.vy < 0) {
    bird.rot = -0.28;
  } else {
    bird.rot = Math.min(0.7, bird.rot + 0.04);
  }

  if (bird.y < 20) {
    bird.y = 20;
    bird.vy = 0;
  }

  if (bird.y + bird.h > H - GROUND_H) {
    bird.y = H - GROUND_H - bird.h;
    hitBird();
  }

  if (invincibleFrames > 0) {
    invincibleFrames--;
  }
}

function updatePipes() {
  if (!gameStarted || paused) return;

  if (frame % spawnRate === 0) {
    spawnPipe();
  }

  for (let i = pipes.length - 1; i >= 0; i--) {
    const p = pipes[i];
    p.x -= pipeSpeed;

    if (!p.passed && p.x + p.w < bird.x) {
      p.passed = true;
      score++;
      playPointSound();
      updateDifficulty();
      updateHud();
    }

    if (p.x + p.w < -50) {
      pipes.splice(i, 1);
    }
  }

  if (bossActive) {
    bossTimer--;
    if (bossTimer <= 0) {
      bossActive = false;
      updateHud();
    }
  }
}

// =========================
// DRAW
// =========================
function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#67e8f9");
  g.addColorStop(1, "#bae6fd");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawGround() {
  ctx.fillStyle = "#84cc16";
  ctx.fillRect(0, H - GROUND_H, W, GROUND_H);

  ctx.fillStyle = "#65a30d";
  for (let i = -32; i < W + 32; i += 32) {
    ctx.fillRect(i, H - GROUND_H, 14, GROUND_H);
  }
}

function drawBird() {
  ctx.save();

  ctx.translate(bird.x + bird.w / 2, bird.y + bird.h / 2);
  ctx.rotate(bird.rot);

  if (invincibleFrames > 0 && frame % 8 < 4) {
    ctx.globalAlpha = 0.45;
  }

  // 3-frame procedural bird
  let wingAngle;
  if (bird.frameIndex === 0) wingAngle = -1.0;
  else if (bird.frameIndex === 1) wingAngle = -0.55;
  else wingAngle = -0.15;

  // body
  ctx.fillStyle = "#22c55e";
  ctx.beginPath();
  ctx.ellipse(0, 0, 18, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // wing
  ctx.save();
  ctx.rotate(wingAngle);
  ctx.fillStyle = "#16a34a";
  ctx.beginPath();
  ctx.ellipse(-5, 0, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // head
  ctx.fillStyle = "#ef4444";
  ctx.beginPath();
  ctx.arc(14, -4, 7, 0, Math.PI * 2);
  ctx.fill();

  // beak
  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.moveTo(20, -4);
  ctx.lineTo(30, 0);
  ctx.lineTo(20, 4);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawPipes() {
  for (const p of pipes) {
    const colorMain = bossActive ? "#ef4444" : "#16a34a";
    const colorCap = bossActive ? "#b91c1c" : "#15803d";

    ctx.fillStyle = colorMain;
    ctx.fillRect(p.x, 0, p.w, p.topH);

    ctx.fillStyle = colorCap;
    ctx.fillRect(p.x - 6, p.topH - 18, p.w + 12, 18);

    ctx.fillStyle = colorMain;
    ctx.fillRect(p.x, p.bottomY, p.w, H - GROUND_H - p.bottomY);

    ctx.fillStyle = colorCap;
    ctx.fillRect(p.x - 6, p.bottomY, p.w + 12, 18);
  }
}

function drawCoins() {
  for (const c of coinList) {
    if (c.collected) continue;

    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function applyShake() {
  if (shakeFrames > 0) {
    shakeFrames--;
    const dx = (Math.random() - 0.5) * shakePower;
    const dy = (Math.random() - 0.5) * shakePower;
    ctx.translate(dx, dy);
  }
}

function draw() {
  ctx.save();
  applyShake();

  ctx.clearRect(0, 0, W, H);
  drawBackground();
  drawGround();
  drawPipes();
  drawCoins();
  drawBird();
  drawWeather();
  drawParticles();
  drawPopups();

  ctx.restore();
}

// =========================
// LOOP
// =========================
function loop() {
  frame++;

  updateBird();
  updatePipes();
  updateCoins();
  updateWeather();
  updateParticles();
  updatePopups();
  checkPipeCollision();

  draw();
  updateHud();

  requestAnimationFrame(loop);
}

resetGame();
loop();