const GOAL_PRESETS = PET_CONFIG.goalPresets;
let selectedGrave = null;

// Clear any legacy localStorage keys so old starter cats/states never bleed through
(PET_CONFIG.legacyKeys || []).forEach((k) => localStorage.removeItem(k));

function roundXp(val) {
  return Math.round(Math.max(0, val) * 10) / 10;
}

function makeResident(item, x, y, quarter) {
  return {
    id: `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: item.name,
    emoji: item.emoji,
    sex: item.sex || "F",
    adoptedQuarter: quarter,
    passedQuarter: null,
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
    isGrave: false,
    actionTimer: 0,
    bobPhase: 0,
    bubbleText: "",
    bubbleTimer: 0,
  };
}

function createInitialState(year = 2027) {
  return {
    year,
    quarter: "Q1",
    world: "domestic",
    worldByYear: {}, // Empty at start of each year so the World Pop-up opens first
    adoptedByWorldAndQuarter: {},
    quarterXp: 0,
    carePenaltyTotal: 0,
    dailyLog: {},
    weeks: [],
    foodLevel: 80,
    waterLevel: 80,
    ballOut: true,
    residentsByWorld: {
      domestic: [],
      aquarium: [],
      village: [],
      fantasy: [],
    },
    relationships: {},
  };
}

let game = JSON.parse(localStorage.getItem(PET_CONFIG.storageKey) || "null") || createInitialState();
if (!game.residentsByWorld) {
  game.residentsByWorld = { domestic: [], aquarium: [], village: [], fantasy: [] };
}
if (!game.worldByYear) game.worldByYear = {};
if (!game.adoptedByWorldAndQuarter) game.adoptedByWorldAndQuarter = {};
if (!game.relationships) game.relationships = {};

function getCurrentResidents() {
  if (!Array.isArray(game.residentsByWorld[game.world])) {
    game.residentsByWorld[game.world] = [];
  }
  return game.residentsByWorld[game.world];
}

function saveGame() {
  localStorage.setItem(PET_CONFIG.storageKey, JSON.stringify(game));
}

function isUnlocked() {
  const bypass = document.getElementById("override-date-lock")?.checked;
  return Boolean(bypass) || new Date() > PET_CONFIG.activeAfter;
}

function isFreeWorldSwitch() {
  return Boolean(document.getElementById("free-world-switch")?.checked);
}

function isFreeQuarterSwitch() {
  return Boolean(document.getElementById("free-quarter-switch")?.checked);
}

function needsYearWorldChoice() {
  return !game.worldByYear[String(game.year)];
}

function renderYearWorldModal() {
  const modal = document.getElementById("year-world-modal");
  const title = document.getElementById("year-modal-title");
  const choicesEl = document.getElementById("year-world-choices");

  if (!needsYearWorldChoice()) {
    modal.classList.remove("open");
    return;
  }

  title.textContent = `Welcome to ${game.year} — Choose Your World`;
  choicesEl.innerHTML = Object.entries(PET_CONFIG.worlds)
    .map(
      ([key, cfg]) => `
      <button type="button" class="world-choice-btn" onclick="selectYearWorld('${key}')">
        <span>${cfg.icon}</span>
        <strong>${cfg.label}</strong>
      </button>`
    )
    .join("");
  modal.classList.add("open");
}

window.selectYearWorld = function (worldKey) {
  if (!PET_CONFIG.worlds[worldKey]) return;
  game.world = worldKey;
  game.worldByYear[String(game.year)] = worldKey;
  saveGame();
  renderYearWorldModal();
  renderCarousel();
  renderAdoptPanel();
  document.getElementById("adopt-panel").classList.add("open");
};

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

function applyCareCheck() {
  let neglectedCount = 0;
  for (const r of getCurrentResidents()) {
    if (r.isGrave) continue;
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

function applyWeeklyResult(weekNumber, completedGoals) {
  const existingIdx = game.weeks.findIndex((w) => w.weekNumber === weekNumber);
  const entry = { weekNumber, completed: completedGoals };
  if (existingIdx >= 0) game.weeks[existingIdx] = entry;
  else game.weeks.push(entry);

  const hasMedOrHard = completedGoals.some((g) => g.difficulty === "Medium" || g.difficulty === "Hard");
  const residents = getCurrentResidents();
  const active = residents.filter((r) => !r.isGrave);

  if (hasMedOrHard) {
    active.forEach((r) => { r.strikes = 0; });
  } else if (completedGoals.length === 0 && active.length > 0) {
    active[0].strikes += 1.5;
    if (active.length > 1) active[1].strikes += 0.5;
  } else if (completedGoals.length > 0 && active.length > 0) {
    active[0].strikes += 1.0;
  }

  residents.forEach((r) => {
    if (!r.isGrave && r.strikes >= 3) {
      r.isGrave = true;
      r.passedQuarter = game.quarter;
      r.vx = 0;
      r.vy = 0;
      r.bubbleText = "";
      r.bubbleTimer = 0;
    }
  });

  recalculateXp();
  saveGame();
  renderCarousel();
}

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

function getRelationshipSummary(residents) {
  const alive = residents.filter((r) => !r.isGrave);
  if (alive.length < 2) return alive.length === 1 ? `${alive[0].name.split(" ")[0]} solo` : "No active residents";
  const scores = [];
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i];
      const b = alive[j];
      const val = getAffinity(a.id, b.id);
      const label = val >= 55 ? "Friends" : val <= 0 ? "Tiff" : "Neutral";
      scores.push(`${a.name.split(" ")[0]} & ${b.name.split(" ")[0]}: ${label} (${val})`);
    }
  }
  return scores.join(" • ");
}

function canActOnGrave(grave) {
  const passedRank = PET_CONFIG.quarterOrder[grave.passedQuarter] || 1;
  const currentRank = PET_CONFIG.quarterOrder[game.quarter] || 1;
  return currentRank > passedRank;
}

function getGraveTooltipText(grave) {
  const wLabel = (PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic).label;
  const statusNote = canActOnGrave(grave)
    ? "New quarter started — click grave to Revive or Clear/Replace"
    : "Remains still until next quarter starts";
  return `${PET_CONFIG.graveIcon} ${grave.name} (${grave.emoji})\nWorld: ${wLabel} • Passed: ${grave.passedQuarter || game.quarter}\nStrikes: ${grave.strikes} / 3.0\n${statusNote}`;
}

function openGravePanel(grave) {
  selectedGrave = grave;
  document.getElementById("adopt-panel").classList.remove("open");
  document.getElementById("test-panel").classList.remove("open");

  const unlockedAction = canActOnGrave(grave);
  document.getElementById("grave-panel-title").textContent = `${grave.name}'s Grave (${grave.passedQuarter || game.quarter})`;
  document.getElementById("grave-panel-detail").textContent = unlockedAction
    ? "A new quarter has begun. Revive this resident at 0 strikes, or clear/replace the grave."
    : "This grave stays until the start of the next quarter (advance quarter in Test Box to act).";

  document.getElementById("revive-grave-btn").disabled = !unlockedAction;
  document.getElementById("replace-grave-btn").disabled = !unlockedAction;
  document.getElementById("grave-panel").classList.add("open");
}

function closeGravePanel() {
  selectedGrave = null;
  document.getElementById("grave-panel").classList.remove("open");
}

const canvas = document.getElementById("room");
const ctx = canvas.getContext("2d");
const tooltipEl = document.getElementById("grave-tooltip");

const foodBowl = { x: 48, y: 165 };
const waterBowl = { x: 96, y: 165 };
const ball = { x: 235, y: 158, vx: 0, vy: 0, radius: 10, dragged: false };

let draggedResident = null;

function setBubble(r, text, frames = 55) {
  if (r.isGrave) return;
  r.bubbleText = text;
  r.bubbleTimer = frames;
}

function petResident(r) {
  if (r.isGrave) return;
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

function findResidentAt(pos) {
  const residents = getCurrentResidents();
  for (let i = residents.length - 1; i >= 0; i--) {
    const r = residents[i];
    if (Math.hypot(pos.x - r.x, pos.y - (r.y - 10)) <= 24) {
      return r;
    }
  }
  return null;
}

function onPointerDown(evt) {
  if (needsYearWorldChoice()) return;
  const pos = getCanvasPos(evt);
  const residents = getCurrentResidents();

  if (residents.length === 0) {
    document.getElementById("adopt-toggle-btn").click();
    return;
  }

  if (game.ballOut && Math.hypot(pos.x - ball.x, pos.y - ball.y) <= ball.radius + 8) {
    ball.dragged = true;
    ball.vx = 0;
    ball.vy = 0;
    return;
  }

  const hit = findResidentAt(pos);
  if (hit) {
    if (hit.isGrave) {
      openGravePanel(hit);
      return;
    }
    draggedResident = hit;
    hit.vy = 0;
    petResident(hit);
    saveGame();
  }
}

function onPointerMove(evt) {
  const pos = getCanvasPos(evt);

  if (!evt.touches) {
    const hovered = findResidentAt(pos);
    if (hovered && hovered.isGrave) {
      tooltipEl.textContent = getGraveTooltipText(hovered);
      tooltipEl.style.display = "block";
      tooltipEl.style.left = `${Math.min(200, Math.max(8, pos.x - 30))}px`;
      tooltipEl.style.top = `${Math.max(8, pos.y - 68)}px`;
    } else {
      tooltipEl.style.display = "none";
    }
  }

  if (!draggedResident && !ball.dragged) return;
  evt.preventDefault();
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
canvas.addEventListener("pointerleave", () => {
  tooltipEl.style.display = "none";
});
window.addEventListener("pointerup", onPointerUp);

function stepSimulation() {
  if (needsYearWorldChoice()) return;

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

  const residents = getCurrentResidents();
  for (let i = 0; i < residents.length; i++) {
    const r = residents[i];
    if (r.isGrave) continue;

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

    r.hunger = Math.max(0, r.hunger - 0.01);
    r.water = Math.max(0, r.water - 0.01);
    r.play = Math.max(0, r.play - 0.008);
    r.affection = Math.max(0, r.affection - 0.007);

    if (Math.random() < 0.004) {
      for (let j = i + 1; j < residents.length; j++) {
        const other = residents[j];
        if (!other.isGrave && Math.abs(r.x - other.x) < 34) {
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
    } else if (Math.abs(r.x - foodBowl.x) < 12 && r.hunger < 45 && game.foodLevel > 0) {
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

function drawRoom() {
  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const prop = PET_CONFIG.seasonalProps[game.quarter] || PET_CONFIG.seasonalProps.Q1;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, wCfg.skyTop);
  grad.addColorStop(0.72, wCfg.skyTop);
  grad.addColorStop(0.72, wCfg.floorTop);
  grad.addColorStop(1, wCfg.floorBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.font = `${prop.size}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(prop.emoji, prop.x, prop.y);

  ctx.font = "19px sans-serif";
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

  const residents = getCurrentResidents();
  if (residents.length === 0) {
    ctx.font = "12px sans-serif";
    ctx.fillStyle = "#5c524b";
    ctx.fillText(`Empty ${wCfg.label} room — click + Adopt to pick your first resident`, canvas.width / 2, 100);
    return;
  }

  for (const r of residents) {
    if (r.isGrave) {
      ctx.font = "28px sans-serif";
      ctx.fillText(PET_CONFIG.graveIcon, r.x, r.y);
      continue;
    }

    const bounce = r === draggedResident ? -6 : Math.abs(Math.sin(r.bobPhase)) * -3.5;

    ctx.save();
    ctx.translate(r.x, r.y + bounce);
    if (r.vx < -0.05) ctx.scale(-1, 1);

    ctx.font = "30px sans-serif";
    ctx.fillText(r.emoji, 0, 0);
    ctx.restore();

    if (r.bubbleText) {
      ctx.font = "12px sans-serif";
      ctx.fillStyle = "#2c2623";
      ctx.fillText(r.bubbleText, r.x, r.y - 32);
    }
  }
}

let slideIdx = 0;

function getSlides() {
  const { avg } = getDailyStats();
  const residents = getCurrentResidents();
  const graves = residents.filter((r) => r.isGrave).length;
  const maxStrikes = Math.max(0, ...residents.map((r) => r.strikes));
  const prop = PET_CONFIG.seasonalProps[game.quarter] || PET_CONFIG.seasonalProps.Q1;
  return [
    `✨ ${game.quarter} (${prop.season} ${prop.emoji}) XP: ${game.quarterXp}`,
    graves > 0
      ? `🪦 ${graves} Grave(s) (hover info • act next quarter)`
      : `💖 Strikes: ${maxStrikes} / 3.0 • ${getRelationshipSummary(residents)}`,
    avg !== null
      ? `☀️ Quarter Dailies: ${avg}% avg`
      : `☀️ Quarter Dailies: Not logged yet`,
  ];
}

function renderCarousel() {
  const slides = getSlides();
  const unlocked = isUnlocked();
  const residents = getCurrentResidents();
  const worldSelect = document.getElementById("world-select");
  const testQuarterSelect = document.getElementById("test-quarter");
  const lockedYearWorld = game.worldByYear[String(game.year)];

  document.getElementById("quarter-pill").textContent = `${game.year} • ${game.quarter}`;
  worldSelect.value = game.world;
  worldSelect.disabled = !isFreeWorldSwitch() && Boolean(lockedYearWorld);

  testQuarterSelect.value = game.quarter;
  testQuarterSelect.disabled = !isFreeQuarterSwitch();

  document.getElementById("xp-readout").textContent = unlocked
    ? `${game.quarterXp} Qtr XP`
    : "Locked (< 2027)";
  document.getElementById("pets-count").textContent =
    `Residents: ${residents.length} / ${PET_CONFIG.maxResidentsPerYear}`;
  document.getElementById("lock-status").textContent = unlocked
    ? (isFreeWorldSwitch() ? "World switch: Unlocked (Test)" : `Locked to ${game.year} world`)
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
  const residents = getCurrentResidents();
  const container = document.getElementById("adopt-choices");
  const villageBox = document.getElementById("village-quarter-box");
  const atCap = residents.length >= PET_CONFIG.maxResidentsPerYear;
  const qtrKey = `${game.year}|${game.world}|${game.quarter}`;
  const alreadyAdoptedThisQtr = Boolean(game.adoptedByWorldAndQuarter[qtrKey]);

  document.getElementById("adopt-panel-title").textContent =
    residents.length === 0
      ? `Pick Your First ${wCfg.label} Resident for ${game.quarter}`
      : game.world === "village"
        ? "Village Residents & Quarter End (Max 4/Year)"
        : `Adopt a New ${wCfg.label} Resident (Max 4/Year)`;

  if (atCap) {
    container.innerHTML = `<div class="full-span" style="text-align:center;">Max 4 residents reached in ${wCfg.label}.</div>`;
  } else if (alreadyAdoptedThisQtr) {
    container.innerHTML = `<div class="full-span" style="text-align:center;">Already adopted in ${game.quarter}. Advance to next quarter to adopt again.</div>`;
  } else {
    container.innerHTML = wCfg.roster
      .map(
        (item, idx) => `
        <div class="adopt-card">
          <span class="adopt-emoji">${item.emoji}</span>
          <div><strong>${item.name}</strong></div>
          <button type="button" style="margin-top:6px;" onclick="adoptResident(${idx})">Pick</button>
        </div>`
      )
      .join("");
  }

  const alive = residents.filter((r) => !r.isGrave);
  if (game.world === "village" && !atCap && alive.length === 2) {
    const [a, b] = alive;
    const isOppositeSex = a.sex !== b.sex;
    villageBox.innerHTML = isOppositeSex
      ? `<button type="button" class="primary" style="width:100%;" onclick="villageQuarterEnd('baby')">🍼 Quarter End: Opposite Sex → Try for Baby</button>`
      : `<button type="button" class="primary" style="width:100%;" onclick="villageQuarterEnd('adopt')">🏡 Quarter End: Same Sex → Adopt Again</button>`;
  } else {
    villageBox.innerHTML = "";
  }
}

window.adoptResident = function (rosterIndex) {
  if (needsYearWorldChoice()) return;
  const residents = getCurrentResidents();
  const qtrKey = `${game.year}|${game.world}|${game.quarter}`;
  if (residents.length >= PET_CONFIG.maxResidentsPerYear || game.adoptedByWorldAndQuarter[qtrKey]) return;

  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const chosen = wCfg.roster[rosterIndex] || wCfg.roster[0];
  residents.push(makeResident(chosen, 65 + residents.length * 52, 152, game.quarter));
  game.adoptedByWorldAndQuarter[qtrKey] = true;

  saveGame();
  renderAdoptPanel();
  renderCarousel();
  document.getElementById("adopt-panel").classList.remove("open");
};

window.villageQuarterEnd = function (mode) {
  const residents = getCurrentResidents();
  if (residents.length >= PET_CONFIG.maxResidentsPerYear) return;
  const alive = residents.filter((r) => !r.isGrave);
  const newItem =
    mode === "baby"
      ? { id: "baby", name: "Little One", emoji: "👶🏽", sex: "F" }
      : { id: "adopted-villager", name: "Neighbor", emoji: "🧍🏽‍♀️", sex: alive[0]?.sex || "F" };
  residents.push(makeResident(newItem, 80 + residents.length * 45, 152, game.quarter));
  saveGame();
  renderAdoptPanel();
  renderCarousel();
};

document.getElementById("revive-grave-btn").addEventListener("click", () => {
  if (!selectedGrave || !canActOnGrave(selectedGrave)) return;
  selectedGrave.isGrave = false;
  selectedGrave.passedQuarter = null;
  selectedGrave.strikes = 0;
  selectedGrave.hunger = 80;
  selectedGrave.water = 80;
  selectedGrave.play = 80;
  selectedGrave.affection = 80;
  selectedGrave.vx = 1.1;
  setBubble(selectedGrave, "✨", 60);
  closeGravePanel();
  saveGame();
  renderCarousel();
});

document.getElementById("replace-grave-btn").addEventListener("click", () => {
  if (!selectedGrave || !canActOnGrave(selectedGrave)) return;
  const residents = getCurrentResidents();
  const idx = residents.findIndex((r) => r.id === selectedGrave.id);
  if (idx >= 0) {
    residents.splice(idx, 1);
  }
  closeGravePanel();
  saveGame();
  renderAdoptPanel();
  renderCarousel();
  document.getElementById("adopt-panel").classList.add("open");
});

document.getElementById("close-grave-btn").addEventListener("click", closeGravePanel);

document.getElementById("world-select").addEventListener("change", (e) => {
  const nextWorld = e.target.value;
  const lockedWorld = game.worldByYear[String(game.year)];
  if (!isFreeWorldSwitch() && lockedWorld && lockedWorld !== nextWorld) {
    e.target.value = lockedWorld;
    return;
  }
  game.world = nextWorld;
  closeGravePanel();
  saveGame();
  renderAdoptPanel();
  renderCarousel();
});

document.getElementById("pet-btn").addEventListener("click", () => {
  getCurrentResidents().forEach((r) => {
    if (!r.isGrave) petResident(r);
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
  if (needsYearWorldChoice()) return;
  closeGravePanel();
  document.getElementById("test-panel").classList.remove("open");
  renderAdoptPanel();
  document.getElementById("adopt-panel").classList.toggle("open");
});

document.getElementById("test-toggle-btn").addEventListener("click", () => {
  closeGravePanel();
  document.getElementById("adopt-panel").classList.remove("open");
  document.getElementById("test-panel").classList.toggle("open");
});

document.getElementById("apply-test-btn").addEventListener("click", () => {
  const pct = Math.max(0, Math.min(100, Number(document.getElementById("test-daily-pct").value) || 0));
  const wkNum = Math.max(1, Math.min(12, Number(document.getElementById("test-week-num").value) || 1));
  const presetKey = document.getElementById("test-goal-preset").value;

  if (isFreeQuarterSwitch()) {
    game.quarter = document.getElementById("test-quarter").value;
  }

  const todayKey = new Date().toISOString().slice(0, 10);
  game.dailyLog[todayKey] = pct;

  applyWeeklyResult(wkNum, GOAL_PRESETS[presetKey] || []);
});

document.getElementById("care-check-btn").addEventListener("click", () => {
  applyCareCheck();
});

document.getElementById("next-quarter-btn").addEventListener("click", () => {
  closeGravePanel();
  const idx = PET_CONFIG.quarters.indexOf(game.quarter);
  if (idx < PET_CONFIG.quarters.length - 1) {
    game.quarter = PET_CONFIG.quarters[idx + 1];
    game.quarterXp = 0;
    game.carePenaltyTotal = 0;
    game.weeks = [];
    game.dailyLog = {};
  } else {
    // Moving past Q4 starts a new year with the World Pop-up
    game.year += 1;
    game.quarter = "Q1";
    game.quarterXp = 0;
    game.carePenaltyTotal = 0;
    game.weeks = [];
    game.dailyLog = {};
  }
  saveGame();
  renderYearWorldModal();
  renderAdoptPanel();
  renderCarousel();
});

document.getElementById("free-quarter-switch").addEventListener("change", () => {
  renderCarousel();
});

document.getElementById("free-world-switch").addEventListener("change", () => {
  if (!isFreeWorldSwitch() && game.worldByYear[String(game.year)]) {
    game.world = game.worldByYear[String(game.year)];
  }
  saveGame();
  renderAdoptPanel();
  renderCarousel();
});

document.getElementById("override-date-lock").addEventListener("change", renderCarousel);

document.getElementById("reset-save-btn").addEventListener("click", () => {
  closeGravePanel();
  document.getElementById("adopt-panel").classList.remove("open");
  game = createInitialState(2027);
  saveGame();
  renderYearWorldModal();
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

renderYearWorldModal();
renderCarousel();
renderAdoptPanel();