const GOAL_PRESETS = PET_CONFIG.goalPresets;

function roundXp(val) {
  return Math.round(Math.max(0, val) * 10) / 10;
}

function makeResident(item, x, y) {
  return {
    id: `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: item.name,
    emoji: item.emoji,
    sex: item.sex || "F",
    x,
    y,
    vx: 1.1,
    vy: 0,
    targetX: 180,
    hunger: 75,
    water: 75,
    play: 75,
    affection: 75,
    strikes: 0,
    isGhost: false,
    actionTimer: 0,
    bobPhase: 0,
    bubbleText: "",
    bubbleTimer: 0,
  };
}

function createInitialState() {
  const startItem = PET_CONFIG.worlds.domestic.roster[0];
  return {
    year: 2027,
    quarter: "Q1",
    world: "domestic",
    adoptedQuarters: ["Q1"],
    quarterXp: 0,
    carePenaltyTotal: 0,
    dailyLog: {},
    weeks: [],
    foodLevel: 80,
    waterLevel: 80,
    ballOut: true,
    residents: [makeResident(startItem, 110, 152)],
    // Pairwise affinity keyed by "idA|idB" -> number (-50 to +100)
    relationships: {},
  };
}

let game = JSON.parse(localStorage.getItem(PET_CONFIG.storageKey) || "null") || createInitialState();
if (!game.relationships) game.relationships = {};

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
  game.quarterXp = roundXp(weeklyXp + totalDailyXp - (game.carePenaltyTotal || 0));
}

// Evaluate low care needs and apply -0.1 XP per neglected need
function applyCareCheck() {
  let neglectedCount = 0;
  for (const r of game.residents) {
    if (r.isGhost) continue;
    for (const key of ["hunger", "water", "play", "affection"]) {
      if (r[key] < PET_CONFIG.lowCareThreshold) {
        neglectedCount++;
      }
    }
  }
  const deduction = roundXp(neglectedCount * PET_CONFIG.carePenaltyPerNeed);
  game.carePenaltyTotal = roundXp((game.carePenaltyTotal || 0) + deduction);
  recalculateXp();
  saveGame();
  renderCarousel();
  return deduction;
}

// Staggered strikes across active residents so they don't all turn into ghosts at once
function applyWeeklyResult(weekNumber, completedGoals) {
  const existingIdx = game.weeks.findIndex((w) => w.weekNumber === weekNumber);
  const entry = { weekNumber, completed: completedGoals };
  if (existingIdx >= 0) game.weeks[existingIdx] = entry;
  else game.weeks.push(entry);

  const hasMedOrHard = completedGoals.some((g) => g.difficulty === "Medium" || g.difficulty === "Hard");
  const active = game.residents.filter((r) => !r.isGhost);

  if (hasMedOrHard) {
    active.forEach((r) => { r.strikes = 0; });
  } else if (completedGoals.length === 0 && active.length > 0) {
    active[0].strikes += 1.5;
    if (active.length > 1) active[1].strikes += 0.5;
  } else if (completedGoals.length > 0 && active.length > 0) {
    active[0].strikes += 1.0;
  }

  game.residents.forEach((r) => {
    if (!r.isGhost && r.strikes >= 3) {
      r.isGhost = true;
      r.bubbleText = "👻";
      r.bubbleTimer = 80;
    }
  });

  recalculateXp();
  saveGame();
  renderCarousel();
}

// --- Relationships Between Residents ---
function pairKey(aId, bId) {
  return [aId, bId].sort().join("|");
}

function getAffinity(aId, bId) {
  const key = pairKey(aId, bId);
  return typeof game.relationships[key] === "number" ? game.relationships[key] : 20;
}

function adjustAffinity(aId, bId, delta) {
  const key = pairKey(aId, bId);
  const current = getAffinity(aId, bId);
  game.relationships[key] = Math.max(-50, Math.min(100, current + delta));
}

function getRelationshipSummary() {
  if (game.residents.length < 2) return "Single resident (add more to build bonds)";
  const scores = [];
  for (let i = 0; i < game.residents.length; i++) {
    for (let j = i + 1; j < game.residents.length; j++) {
      const a = game.residents[i];
      const b = game.residents[j];
      const val = getAffinity(a.id, b.id);
      const label = val >= 55 ? "Friends" : val <= 0 ? "Tiff" : "Neutral";
      scores.push(`${a.name.split(" ")[0]} & ${b.name.split(" ")[0]}: ${label} (${val})`);
    }
  }
  return scores.join(" • ");
}

// --- Canvas World ---
const canvas = document.getElementById("room");
const ctx = canvas.getContext("2d");

const foodBowl = { x: 48, y: 165 };
const waterBowl = { x: 96, y: 165 };
const ball = { x: 255, y: 158, vx: 0, vy: 0, radius: 10, dragged: false };

let draggedResident = null;

function setBubble(r, text, frames = 55) {
  r.bubbleText = text;
  r.bubbleTimer = frames;
}

function petResident(r) {
  r.affection = Math.min(100, r.affection + 20);
  r.play = Math.min(100, r.play + 5);
  r.actionTimer = 40;
  setBubble(r, "♥");
}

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

  if (game.ballOut && Math.hypot(pos.x - ball.x, pos.y - ball.y) <= ball.radius + 8) {
    ball.dragged = true;
    ball.vx = 0;
    ball.vy = 0;
    return;
  }

  for (let i = game.residents.length - 1; i >= 0; i--) {
    const r = game.residents[i];
    if (Math.hypot(pos.x - r.x, pos.y - (r.y - 10)) <= 24) {
      draggedResident = r;
      r.vy = 0;
      petResident(r);
      saveGame();
      return;
    }
  }
}

function onPointerMove(evt) {
  if (!draggedResident && !ball.dragged) return;
  evt.preventDefault();
  const pos = getCanvasPos(evt);
  if (ball.dragged) {
    ball.x = Math.max(16, Math.min(canvas.width - 16, pos.x));
    ball.y = Math.max(24, Math.min(168, pos.y));
  } else if (draggedResident) {
    draggedResident.x = Math.max(22, Math.min(canvas.width - 22, pos.x));
    draggedResident.y = Math.max(30, Math.min(165, pos.y));
  }
}

function onPointerUp() {
  if (ball.dragged) {
    ball.dragged = false;
    ball.vx = (Math.random() > 0.5 ? 1 : -1) * 3.5;
    ball.vy = -4;
  }
  if (draggedResident) {
    draggedResident.vy = -2.0;
    draggedResident = null;
  }
}

canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
window.addEventListener("pointerup", onPointerUp);

function stepSimulation() {
  if (game.ballOut && !ball.dragged) {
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

  for (let i = 0; i < game.residents.length; i++) {
    const r = game.residents[i];
    r.bobPhase += 0.14;
    if (r.bubbleTimer > 0) {
      r.bubbleTimer--;
      if (r.bubbleTimer === 0) r.bubbleText = "";
    }

    if (r === draggedResident) continue;

    if (r.y < 152 || r.vy !== 0) {
      r.vy += 0.3;
      r.y += r.vy;
      if (r.y >= 152) {
        r.y = 152;
        r.vy = 0;
      }
    }

    if (r.isGhost) {
      r.x += r.vx * 0.6;
      if (r.x < 24 || r.x > canvas.width - 24) r.vx *= -1;
      continue;
    }

    r.hunger = Math.max(0, r.hunger - 0.01);
    r.water = Math.max(0, r.water - 0.01);
    r.play = Math.max(0, r.play - 0.008);
    r.affection = Math.max(0, r.affection - 0.007);

    // Occasional social interaction between nearby residents
    if (Math.random() < 0.004) {
      for (let j = i + 1; j < game.residents.length; j++) {
        const other = game.residents[j];
        if (!other.isGhost && Math.abs(r.x - other.x) < 34) {
          const moodBoost = r.hunger > 40 && r.affection > 40 ? 6 : -4;
          adjustAffinity(r.id, other.id, moodBoost);
          setBubble(r, moodBoost > 0 ? "💬♥" : "💢");
          setBubble(other, moodBoost > 0 ? "💬♥" : "😒");
        }
      }
    }

    if (r.actionTimer > 0) {
      r.actionTimer--;
      continue;
    }

    if (r.hunger < 45 && game.foodLevel > 0) {
      r.targetX = foodBowl.x;
    } else if (r.water < 45 && game.waterLevel > 0) {
      r.targetX = waterBowl.x;
    } else if (game.ballOut && r.play < 65 && Math.abs(ball.x - r.x) < 80) {
      r.targetX = ball.x;
    }

    const dx = r.targetX - r.x;
    if (Math.abs(dx) > 4) {
      r.vx = Math.sign(dx) * 1.1;
      r.x += r.vx;
    } else {
      if (Math.abs(r.x - foodBowl.x) < 12 && r.hunger < 45 && game.foodLevel > 0) {
        r.hunger = Math.min(100, r.hunger + 40);
        game.foodLevel = Math.max(0, game.foodLevel - 20);
        r.actionTimer = 45;
        setBubble(r, "😋");
      } else if (Math.abs(r.x - waterBowl.x) < 12 && r.water < 45 && game.waterLevel > 0) {
        r.water = Math.min(100, r.water + 40);
        game.waterLevel = Math.max(0, game.waterLevel - 20);
        r.actionTimer = 45;
        setBubble(r, "💧");
      } else if (game.ballOut && Math.abs(r.x - ball.x) < 18 && r.play < 65) {
        r.play = Math.min(100, r.play + 25);
        ball.vx = (r.vx >= 0 ? 1 : -1) * 4;
        ball.vy = -3.5;
        r.actionTimer = 30;
        setBubble(r, "🎾");
      } else {
        r.targetX = 35 + Math.random() * (canvas.width - 70);
      }
    }
  }
}

function drawRoom() {
  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, wCfg.skyTop);
  grad.addColorStop(0.72, wCfg.skyTop);
  grad.addColorStop(0.72, wCfg.floorTop);
  grad.addColorStop(1, wCfg.floorBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.font = "19px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(wCfg.foodIcon.trim(), foodBowl.x, foodBowl.y);
  ctx.fillText(wCfg.waterIcon.trim(), waterBowl.x, waterBowl.y);

  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.fillRect(foodBowl.x - 14, foodBowl.y + 6, 28, 4);
  ctx.fillStyle = "#c97a4b";
  ctx.fillRect(foodBowl.x - 14, foodBowl.y + 6, (28 * game.foodLevel) / 100, 4);

  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.fillRect(waterBowl.x - 14, waterBowl.y + 6, 28, 4);
  ctx.fillStyle = "#4d90c9";
  ctx.fillRect(waterBowl.x - 14, waterBowl.y + 6, (28 * game.waterLevel) / 100, 4);

  if (game.ballOut) {
    ctx.font = "18px sans-serif";
    ctx.fillText(wCfg.ballIcon, ball.x, ball.y + 5);
  }

  for (const r of game.residents) {
    const bounce = r.isGhost
      ? Math.sin(r.bobPhase * 0.4) * 5
      : r === draggedResident
        ? -6
        : Math.abs(Math.sin(r.bobPhase)) * -3.5;

    ctx.save();
    ctx.translate(r.x, r.y + bounce);
    if (r.vx < -0.05) ctx.scale(-1, 1);
    if (r.isGhost) ctx.globalAlpha = 0.65;

    ctx.font = "30px sans-serif";
    ctx.fillText(r.isGhost ? "👻" : r.emoji, 0, 0);
    ctx.restore();

    if (r.bubbleText) {
      ctx.font = "12px sans-serif";
      ctx.fillStyle = "#2c2623";
      ctx.fillText(r.bubbleText, r.x, r.y - 32);
    }
  }
}

// --- Carousel & Panels ---
let slideIdx = 0;

function getSlides() {
  const { avg } = getDailyStats();
  const ghosts = game.residents.filter((r) => r.isGhost).length;
  const maxStrikes = Math.max(0, ...game.residents.map((r) => r.strikes));
  return [
    `✨ ${game.quarter} XP: ${game.quarterXp} (-${game.carePenaltyTotal || 0} care)`,
    ghosts > 0
      ? `👻 ${ghosts} Ghost (until next quarter)`
      : `💖 Strikes: ${maxStrikes} / 3.0 • ${getRelationshipSummary()}`,
    avg !== null
      ? `☀️ Quarter Dailies: ${avg}% avg`
      : `☀️ Quarter Dailies: Not logged yet`,
  ];
}

function renderCarousel() {
  const slides = getSlides();
  const unlocked = isUnlocked();

  document.getElementById("quarter-pill").textContent = `${game.year} • ${game.quarter}`;
  document.getElementById("world-select").value = game.world;
  document.getElementById("xp-readout").textContent = unlocked
    ? `${game.quarterXp} Qtr XP`
    : "Locked (< 2027)";
  document.getElementById("pets-count").textContent =
    `Residents: ${game.residents.length} / ${PET_CONFIG.maxResidentsPerYear}`;
  document.getElementById("lock-status").textContent = unlocked
    ? "Tracking active"
    : "Unlocks after Dec 31, 2026";
  document.getElementById("ball-toggle-btn").textContent = game.ballOut ? "⚽ Ball: Out" : "📦 Ball: Away";

  const displaySlides = unlocked ? slides : ["⏳ Activates after Dec 31, 2026"];
  slideIdx = slideIdx % displaySlides.length;
  document.getElementById("carousel-track").innerHTML = displaySlides
    .map((s) => `<div class="slide">${s}</div>`)
    .join("");
  document.getElementById("carousel-track").style.transform = `translateX(-${slideIdx * 100}%)`;
}

function renderAdoptPanel() {
  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const container = document.getElementById("adopt-choices");
  const villageBox = document.getElementById("village-quarter-box");
  const atCap = game.residents.length >= PET_CONFIG.maxResidentsPerYear;
  const alreadyAdoptedThisQtr = game.adoptedQuarters.includes(game.quarter);

  document.getElementById("adopt-panel-title").textContent =
    game.world === "village" ? "Village Residents & Quarter End (Max 4/Year)" : "Adopt a New Resident (Max 4/Year)";

  if (atCap) {
    container.innerHTML = `<div class="full-span" style="text-align:center;">Max 4 residents reached for the year.</div>`;
  } else if (alreadyAdoptedThisQtr) {
    container.innerHTML = `<div class="full-span" style="text-align:center;">Switch Quarter in Test Box to adopt for the next quarter.</div>`;
  } else {
    container.innerHTML = wCfg.roster
      .map(
        (item, idx) => `
        <div class="adopt-card">
          <span class="adopt-emoji">${item.emoji}</span>
          <div><strong>${item.name}</strong></div>
          <button type="button" style="margin-top:6px;" onclick="adoptResident(${idx})">Add</button>
        </div>`
      )
      .join("");
  }

  // Village quarter-end rule: 2 villagers -> opposite sex = try for baby, same sex = adopt again
  if (game.world === "village" && !atCap && game.residents.length === 2) {
    const [a, b] = game.residents;
    const isOppositeSex = a.sex !== b.sex;
    villageBox.innerHTML = isOppositeSex
      ? `<button type="button" class="primary" style="width:100%;" onclick="villageQuarterEnd('baby')">🍼 Quarter End: Opposite Sex → Try for Baby</button>`
      : `<button type="button" class="primary" style="width:100%;" onclick="villageQuarterEnd('adopt')">🏡 Quarter End: Same Sex → Adopt Again</button>`;
  } else {
    villageBox.innerHTML = "";
  }
}

window.adoptResident = function (rosterIndex) {
  if (game.residents.length >= PET_CONFIG.maxResidentsPerYear || game.adoptedQuarters.includes(game.quarter)) return;
  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const chosen = wCfg.roster[rosterIndex] || wCfg.roster[0];
  game.residents.push(makeResident(chosen, 65 + game.residents.length * 50, 152));
  game.adoptedQuarters.push(game.quarter);
  saveGame();
  renderAdoptPanel();
  renderCarousel();
  document.getElementById("adopt-panel").classList.remove("open");
};

window.villageQuarterEnd = function (mode) {
  if (game.residents.length >= PET_CONFIG.maxResidentsPerYear) return;
  const newItem =
    mode === "baby"
      ? { id: "baby", name: "Little One", emoji: "👶", sex: "F" }
      : { id: "adopted-villager", name: "Neighbor", emoji: "🧑🏼‍🌾", sex: game.residents[0].sex };
  game.residents.push(makeResident(newItem, 80 + game.residents.length * 45, 152));
  saveGame();
  renderAdoptPanel();
  renderCarousel();
};

document.getElementById("world-select").addEventListener("change", (e) => {
  game.world = e.target.value;
  saveGame();
  renderAdoptPanel();
  renderCarousel();
});

document.getElementById("pet-btn").addEventListener("click", () => {
  game.residents.forEach((r) => {
    if (!r.isGhost) petResident(r);
  });
  saveGame();
});

document.getElementById("feed-btn").addEventListener("click", () => {
  game.foodLevel = 100;
  saveGame();
});

document.getElementById("water-btn").addEventListener("click", () => {
  game.waterLevel = 100;
  saveGame();
});

document.getElementById("ball-toggle-btn").addEventListener("click", () => {
  game.ballOut = !game.ballOut;
  if (game.ballOut) {
    ball.x = 220;
    ball.y = 110;
    ball.vx = 3;
    ball.vy = -2;
  }
  saveGame();
  renderCarousel();
});

document.getElementById("adopt-toggle-btn").addEventListener("click", () => {
  document.getElementById("test-panel").classList.remove("open");
  renderAdoptPanel();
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

document.getElementById("care-check-btn").addEventListener("click", () => {
  applyCareCheck();
});

document.getElementById("override-date-lock").addEventListener("change", renderCarousel);

document.getElementById("reset-save-btn").addEventListener("click", () => {
  game = createInitialState();
  saveGame();
  renderAdoptPanel();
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
renderAdoptPanel();