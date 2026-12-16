const GOAL_PRESETS = PET_CONFIG.goalPresets;

function createInitialState() {
  return {
    year: 2027,
    quarter: "Q1",
    adoptedQuarters: ["Q1"],
    quarterXp: 0,
    dailyLog: {},
    weeks: [],
    foodLevel: 80,
    waterLevel: 80,
    pets: [
      {
        id: PET_CONFIG.starterPet.id,
        name: PET_CONFIG.starterPet.name,
        emoji: PET_CONFIG.starterPet.emoji,
        x: 110,
        y: 152,
        vx: 1.15,
        vy: 0,
        targetX: 190,
        hunger: 25,
        thirst: 25,
        strikes: 0,
        isGhost: false,
        state: "WALKING",
        actionTimer: 0,
        bobPhase: 0,
      },
    ],
  };
}

let game = JSON.parse(localStorage.getItem(PET_CONFIG.storageKey) || "null") || createInitialState();

function saveGame() {
  localStorage.setItem(PET_CONFIG.storageKey, JSON.stringify(game));
}

function isUnlocked() {
  const bypass = document.getElementById("override-date-lock")?.checked;
  return Boolean(bypass) || new Date() > PET_CONFIG.activeAfter;
}

function dailyXpFromPercent(pct) {
  if (pct === 100) return 3;
  if (pct >= 60) return 1;
  if (pct === 0) return -1;
  return 0;
}

function getDailyStats() {
  const vals = Object.values(game.dailyLog || {});
  const totalDailyXp = vals.reduce((sum, p) => sum + dailyXpFromPercent(p), 0);
  const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  return { totalDailyXp, avg };
}

function recalculateXp() {
  const weeklyXp = (game.weeks || []).reduce((sum, wk) => {
    const wkSum = (wk.completed || []).reduce((s, g) => s + (PET_CONFIG.xpByDifficulty[g.difficulty] || 0), 0);
    return sum + wkSum;
  }, 0);
  const { totalDailyXp } = getDailyStats();
  game.quarterXp = Math.max(0, weeklyXp + totalDailyXp);
}

// Staggered strikes across active pets so multiple pets don't all turn into ghosts on the same week
function applyWeeklyResult(weekNumber, completedGoals) {
  const existingIdx = game.weeks.findIndex((w) => w.weekNumber === weekNumber);
  const entry = { weekNumber, completed: completedGoals };
  if (existingIdx >= 0) game.weeks[existingIdx] = entry;
  else game.weeks.push(entry);

  const hasMedOrHard = completedGoals.some((g) => g.difficulty === "Medium" || g.difficulty === "Hard");
  const activePets = game.pets.filter((p) => !p.isGhost);

  if (hasMedOrHard) {
    activePets.forEach((p) => { p.strikes = 0; });
  } else if (completedGoals.length === 0 && activePets.length > 0) {
    if (activePets.length === 1) {
      activePets[0].strikes += 1.5;
    } else {
      activePets[0].strikes += 1.5;
      activePets[1].strikes += 0.5;
    }
  } else if (completedGoals.length > 0 && activePets.length > 0) {
    activePets[0].strikes += 1.0;
  }

  game.pets.forEach((p) => {
    if (!p.isGhost && p.strikes >= 3) {
      p.isGhost = true;
      p.state = "GHOST";
    }
  });

  recalculateXp();
  saveGame();
  renderCarousel();
}

const canvas = document.getElementById("room");
const ctx = canvas.getContext("2d");

const foodBowl = { x: 52, y: 165, label: "🍖" };
const waterBowl = { x: 102, y: 165, label: "💧" };
const ball = { x: 250, y: 158, vx: 0, vy: 0, radius: 11, dragged: false };

let draggedPet = null;

function getCanvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
  const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
  return {
    x: ((clientX - rect.left) / rect.width) * canvas.width,
    y: ((clientY - rect.top) / rect.height) * canvas.height,
  };
}

function onPointerDown(evt) {
  const pos = getCanvasPos(evt);
  if (Math.hypot(pos.x - ball.x, pos.y - ball.y) <= ball.radius + 8) {
    ball.dragged = true;
    ball.vx = 0;
    ball.vy = 0;
    return;
  }
  for (let i = game.pets.length - 1; i >= 0; i--) {
    const p = game.pets[i];
    if (Math.hypot(pos.x - p.x, pos.y - (p.y - 10)) <= 24) {
      draggedPet = p;
      p.state = "DRAGGED";
      p.vy = 0;
      return;
    }
  }
}

function onPointerMove(evt) {
  if (!draggedPet && !ball.dragged) return;
  evt.preventDefault();
  const pos = getCanvasPos(evt);
  if (ball.dragged) {
    ball.x = Math.max(16, Math.min(canvas.width - 16, pos.x));
    ball.y = Math.max(24, Math.min(168, pos.y));
  } else if (draggedPet) {
    draggedPet.x = Math.max(22, Math.min(canvas.width - 22, pos.x));
    draggedPet.y = Math.max(30, Math.min(165, pos.y));
  }
}

function onPointerUp() {
  if (ball.dragged) {
    ball.dragged = false;
    ball.vx = (Math.random() > 0.5 ? 1 : -1) * 3.5;
    ball.vy = -4;
  }
  if (draggedPet) {
    draggedPet.state = draggedPet.isGhost ? "GHOST" : "WALKING";
    draggedPet.vy = -2.2;
    draggedPet = null;
  }
}

canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
window.addEventListener("pointerup", onPointerUp);

function stepSimulation() {
  if (!ball.dragged) {
    ball.vy += 0.35;
    ball.x += ball.vx;
    ball.y += ball.vy;
    ball.vx *= 0.985;

    if (ball.y > 164) {
      ball.y = 164;
      if (Math.abs(ball.vy) > 1.2) ball.vy = -ball.vy * 0.62;
      else ball.vy = 0;
    }
    if (ball.x < 16 || ball.x > canvas.width - 16) {
      ball.vx *= -0.75;
      ball.x = Math.max(16, Math.min(canvas.width - 16, ball.x));
    }
  }

  for (const p of game.pets) {
    p.bobPhase += 0.14;
    if (p === draggedPet) continue;

    if (p.y < 152 || p.vy !== 0) {
      p.vy += 0.3;
      p.y += p.vy;
      if (p.y >= 152) {
        p.y = 152;
        p.vy = 0;
      }
    }

    if (p.isGhost) {
      p.x += p.vx * 0.65;
      if (p.x < 24 || p.x > canvas.width - 24) p.vx *= -1;
      continue;
    }

    p.hunger = Math.min(100, p.hunger + 0.012);
    p.thirst = Math.min(100, p.thirst + 0.012);

    if (p.actionTimer > 0) {
      p.actionTimer--;
      if (p.actionTimer === 0) p.state = "WALKING";
      continue;
    }

    if (p.hunger > 55 && game.foodLevel > 0) {
      p.state = "SEEK_FOOD";
      p.targetX = foodBowl.x;
    } else if (p.thirst > 55 && game.waterLevel > 0) {
      p.state = "SEEK_WATER";
      p.targetX = waterBowl.x;
    } else if (Math.abs(ball.x - p.x) < 65 && ball.y > 130) {
      p.state = "SEEK_BALL";
      p.targetX = ball.x;
    } else if (p.state !== "WALKING") {
      p.state = "WALKING";
      p.targetX = 40 + Math.random() * (canvas.width - 80);
    }

    const dx = p.targetX - p.x;
    if (Math.abs(dx) > 4) {
      p.vx = Math.sign(dx) * 1.15;
      p.x += p.vx;
    } else if (p.state === "SEEK_FOOD" && game.foodLevel > 0) {
      p.state = "EATING";
      p.actionTimer = 55;
      p.hunger = Math.max(0, p.hunger - 45);
      game.foodLevel = Math.max(0, game.foodLevel - 25);
    } else if (p.state === "SEEK_WATER" && game.waterLevel > 0) {
      p.state = "DRINKING";
      p.actionTimer = 55;
      p.thirst = Math.max(0, p.thirst - 45);
      game.waterLevel = Math.max(0, game.waterLevel - 25);
    } else if (p.state === "SEEK_BALL") {
      p.state = "PLAYING";
      p.actionTimer = 35;
      ball.vx = (p.vx >= 0 ? 1 : -1) * 4.2;
      ball.vy = -3.8;
    } else {
      p.targetX = 35 + Math.random() * (canvas.width - 70);
    }
  }
}

function drawRoom() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#cdb89b";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 140);
  ctx.lineTo(canvas.width, 140);
  ctx.stroke();

  ctx.font = "20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(foodBowl.label, foodBowl.x, foodBowl.y);
  ctx.fillText(waterBowl.label, waterBowl.x, waterBowl.y);

  ctx.fillStyle = "#b59d82";
  ctx.fillRect(foodBowl.x - 14, foodBowl.y + 6, 28, 4);
  ctx.fillStyle = "#c97a4b";
  ctx.fillRect(foodBowl.x - 14, foodBowl.y + 6, (28 * game.foodLevel) / 100, 4);

  ctx.fillStyle = "#b59d82";
  ctx.fillRect(waterBowl.x - 14, waterBowl.y + 6, 28, 4);
  ctx.fillStyle = "#4d90c9";
  ctx.fillRect(waterBowl.x - 14, waterBowl.y + 6, (28 * game.waterLevel) / 100, 4);

  ctx.fillStyle = "#e06a4e";
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();

  for (const p of game.pets) {
    const bounce = p.isGhost
      ? Math.sin(p.bobPhase * 0.4) * 5
      : p === draggedPet
        ? -6
        : Math.abs(Math.sin(p.bobPhase)) * -4;

    ctx.save();
    ctx.translate(p.x, p.y + bounce);
    if (p.vx < -0.05) ctx.scale(-1, 1);
    if (p.isGhost) ctx.globalAlpha = 0.65;

    ctx.font = "30px sans-serif";
    ctx.fillText(p.isGhost ? "👻" : p.emoji, 0, 0);
    ctx.restore();
  }
}

let slideIdx = 0;
function getSlides() {
  const { avg } = getDailyStats();
  const ghosts = game.pets.filter((p) => p.isGhost).length;
  const maxStrikes = Math.max(0, ...game.pets.map((p) => p.strikes));
  return [
    `✨ ${game.quarter} XP: ${game.quarterXp} • ${game.pets.length} Pet(s)`,
    ghosts > 0
      ? `👻 ${ghosts} Ghost (until next quarter adoption)`
      : `💖 Max Strikes: ${maxStrikes} / 3.0`,
    avg !== null
      ? `☀️ Quarter Dailies: ${avg}% avg`
      : `☀️ Quarter Dailies: Not logged yet`,
  ];
}

function renderCarousel() {
  const slides = getSlides();
  const unlocked = isUnlocked();

  document.getElementById("quarter-pill").textContent = `${game.year} • ${game.quarter}`;
  document.getElementById("xp-readout").textContent = unlocked
    ? `${game.quarterXp} Qtr XP`
    : "Locked (< Jan 1, 2027)";
  document.getElementById("pets-count").textContent = `Pets: ${game.pets.length} / ${PET_CONFIG.maxPetsPerYear}`;
  document.getElementById("lock-status").textContent = unlocked
    ? "Tracking active"
    : "Unlocks after Dec 31, 2026";

  const displaySlides = unlocked
    ? slides
    : ["⏳ Activates after Dec 31, 2026"];

  slideIdx = slideIdx % displaySlides.length;
  document.getElementById("carousel-track").innerHTML = displaySlides
    .map((s) => `<div class="slide">${s}</div>`)
    .join("");
  document.getElementById("carousel-track").style.transform = `translateX(-${slideIdx * 100}%)`;
}

function renderAdoptChoices() {
  const container = document.getElementById("adopt-choices");
  const canAdoptMore = game.pets.length < PET_CONFIG.maxPetsPerYear;
  const alreadyAdoptedThisQtr = game.adoptedQuarters.includes(game.quarter);

  if (!canAdoptMore) {
    container.innerHTML = `<div class="full-span" style="text-align:center;">Max 4 pets reached for the year.</div>`;
    return;
  }
  if (alreadyAdoptedThisQtr) {
    container.innerHTML = `<div class="full-span" style="text-align:center;">Switch Quarter in Test Box to adopt for the next quarter.</div>`;
    return;
  }

  const picks = PET_CONFIG.adoptionRoster.slice(0, 3);
  container.innerHTML = picks
    .map(
      (item) => `
      <div class="adopt-card">
        <span class="adopt-emoji">${item.emoji}</span>
        <div><strong>${item.name}</strong></div>
        <button type="button" style="margin-top:6px;" onclick="adoptPet('${item.id}')">Adopt</button>
      </div>`
    )
    .join("");
}

window.adoptPet = function (id) {
  if (game.pets.length >= PET_CONFIG.maxPetsPerYear || game.adoptedQuarters.includes(game.quarter)) return;
  const chosen = PET_CONFIG.adoptionRoster.find((r) => r.id === id) || PET_CONFIG.adoptionRoster[0];
  game.pets.push({
    id: `pet-${Date.now()}`,
    name: chosen.name,
    emoji: chosen.emoji,
    x: 60 + game.pets.length * 55,
    y: 152,
    vx: 1.1,
    vy: 0,
    targetX: 200,
    hunger: 30,
    thirst: 30,
    strikes: 0,
    isGhost: false,
    state: "WALKING",
    actionTimer: 0,
    bobPhase: 0,
  });
  game.adoptedQuarters.push(game.quarter);
  saveGame();
  renderAdoptChoices();
  renderCarousel();
  document.getElementById("adopt-panel").classList.remove("open");
};

document.getElementById("feed-btn").addEventListener("click", () => {
  game.foodLevel = 100;
  saveGame();
});

document.getElementById("water-btn").addEventListener("click", () => {
  game.waterLevel = 100;
  saveGame();
});

document.getElementById("ball-btn").addEventListener("click", () => {
  ball.x = 180;
  ball.y = 95;
  ball.vx = (Math.random() > 0.5 ? 1 : -1) * 4.5;
  ball.vy = -3;
});

document.getElementById("adopt-toggle-btn").addEventListener("click", () => {
  document.getElementById("test-panel").classList.remove("open");
  renderAdoptChoices();
  document.getElementById("adopt-panel").classList.toggle("open");
});

document.getElementById("test-toggle-btn").addEventListener("click", () => {
  document.getElementById("adopt-panel").classList.remove("open");
  document.getElementById("test-panel").classList.toggle("open");
});

document.getElementById("apply-test-btn").addEventListener("click", () => {
  const pct = Math.max(0, Math.min(100, Number(document.getElementById("test-daily-pct").value) || 0));
  const wkNum = Math.max(1, Math.min(12, Number(document.getElementById("test-week-num").value) || 1));
  const presetKey = document.getElementById("test-goal-preset").value;
  const qtr = document.getElementById("test-quarter").value;

  game.quarter = qtr;
  const todayKey = new Date().toISOString().slice(0, 10);
  game.dailyLog[todayKey] = pct;

  applyWeeklyResult(wkNum, GOAL_PRESETS[presetKey] || []);
});

document.getElementById("override-date-lock").addEventListener("change", renderCarousel);

document.getElementById("reset-save-btn").addEventListener("click", () => {
  game = createInitialState();
  saveGame();
  renderAdoptChoices();
  renderCarousel();
});

document.getElementById("prev-slide").addEventListener("click", () => {
  const total = isUnlocked() ? 3 : 1;
  slideIdx = (slideIdx - 1 + total) % total;
  renderCarousel();
});

document.getElementById("next-slide").addEventListener("click", () => {
  const total = isUnlocked() ? 3 : 1;
  slideIdx = (slideIdx + 1) % total;
  renderCarousel();
});

setInterval(() => {
  if (isUnlocked()) {
    stepSimulation();
  }
  drawRoom();
}, 30);

renderCarousel();
renderAdoptChoices();