const GOAL_PRESETS = PET_CONFIG.goalPresets;
let selectedGrave = null;
let inspectedResidentId = null;
let pendingRenameId = null;
let editingFamilyResidentId = null;
let petModeActive = false;
let babyToastTimer = null;
let lastPenaltySnapshot = null;
let relPairCursor = 0;

const DEFAULT_WORLD_ROSTERS = {
  domestic: [
    { id: "puppy-f", speciesId: "puppy", baseName: "Puppy", emoji: "🐶", sex: "F", stage: 3 },
    { id: "kitten-m", speciesId: "kitten", baseName: "Kitten", emoji: "🐱", sex: "M", stage: 3 },
    { id: "bunny-f", speciesId: "bunny", baseName: "Bunny", emoji: "🐰", sex: "F", stage: 3 },
  ],
  aquarium: [
    { id: "fish-f", speciesId: "fish", baseName: "Fish", emoji: "🐠", sex: "F", stage: 3 },
    { id: "turtle-m", speciesId: "turtle", baseName: "Turtle", emoji: "🐢", sex: "M", stage: 3 },
    { id: "octopus-f", speciesId: "octopus", baseName: "Octopus", emoji: "🐙", sex: "F", stage: 3 },
  ],
  village: [
    { id: "villager-f", speciesId: "human", baseName: "Villager", emoji: "🧑🏽", babyEmoji: "👶🏽", sex: "F", stage: 3 },
    { id: "villager-m", speciesId: "human", baseName: "Villager", emoji: "👨🏽", babyEmoji: "👶🏽", sex: "M", stage: 3 },
  ],
  fantasy: [
    { id: "dragon-f", speciesId: "dragon", baseName: "Dragon", emoji: "🐉", sex: "F", stage: 3 },
    { id: "unicorn-m", speciesId: "unicorn", baseName: "Unicorn", emoji: "🦄", sex: "M", stage: 3 },
    { id: "phoenix-f", speciesId: "phoenix", baseName: "Phoenix", emoji: "🐦‍🔥", sex: "F", stage: 3 },
  ],
};

function getRosterForWorld(worldKey) {
  const worldsCfg = PET_CONFIG?.worlds || {};
  const wCfg = worldsCfg[worldKey] || worldsCfg.domestic || {};
  if (Array.isArray(wCfg.roster) && wCfg.roster.length > 0) {
    return wCfg.roster;
  }
  return DEFAULT_WORLD_ROSTERS[worldKey] || DEFAULT_WORLD_ROSTERS.domestic;
}

(PET_CONFIG.legacyKeys || []).forEach((k) => localStorage.removeItem(k));

function byId(id) {
  return document.getElementById(id);
}

function roundXp(val) {
  return Math.round(Math.max(0, val) * 10) / 10;
}

function randomInt(min, max) {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

function pickRandom(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return "";
  return arr[randomInt(0, arr.length - 1)];
}

function showAutoToast(message) {
  const toast = byId("baby-toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("open");
  if (babyToastTimer) clearTimeout(babyToastTimer);
  babyToastTimer = setTimeout(() => {
    toast.classList.remove("open");
  }, 8500);
}

function emitResidentProfileNotice(r) {
  if (!r || r.isGrave) return;
  const stageMeta = getStageMeta(r.stage ?? 3);
  const lowestEntry = [
    ["hungry", r.hunger],
    ["thirsty", r.water],
    ["restless", r.play],
    ["craving attention", r.affection],
  ].sort((a, b) => a[1] - b[1])[0];

  const feeling =
    getAverageNeed(r) >= 75
      ? pickRandom(["feeling content and settled", "in a bright, easygoing mood", "cozy and relaxed"])
      : lowestEntry[1] < 45
      ? `feeling ${lowestEntry[0]}`
      : "taking things one moment at a time";

  const likes = pickRandom([
    "chasing warm sunbeams",
    "quiet corners and soft routines",
    "little surprises and company",
    "wandering at their own pace",
  ]);

  const identityLine = isDependentBabyHuman(r)
    ? `${r.name} is a little one (${stageMeta.label}, born ${r.bornQuarter || game.quarter}) — ${feeling}, drawn to ${likes}.`
    : `${r.name} (${stageMeta.label}, born ${r.bornQuarter || game.quarter}) is ${feeling} and likes ${likes}.`;

  showAutoToast(`${getDisplayEmoji(r)} ${identityLine}`);
}

function emitAutomatedActivityNotice(kind, residents = [], extra = {}) {
  const alive = (residents || []).filter((r) => !r.isGrave);
  const first = extra.actor || pickRandom(alive);
  const second =
    extra.target ||
    pickRandom(alive.filter((r) => first && r.id !== first.id)) ||
    first;

  const placesByWorld = {
    domestic: ["near the rug", "by the sunny window", "beside the bowls", "in the cozy corner"],
    aquarium: ["by the coral drift", "near the current", "by the pebbles", "in the quiet shade"],
    village: ["by the square", "near the garden path", "by the cottage", "on the stroll"],
    fantasy: ["under the starlight", "by the glowing moss", "near the crystal perch", "in the mist"],
  };
  const itemsByWorld = {
    domestic: ["a stray sock", "a shiny button", "a treat crumb", "a soft yarn tail"],
    aquarium: ["a bubble ring", "a smooth shell", "a stray flake", "a sunlit ripple"],
    village: ["a warm roll", "a wildflower", "a note scrap", "a wooden token"],
    fantasy: ["a star-petal", "a spark ember", "a moon-dew drop", "a rune pebble"],
  };

  const place = pickRandom(placesByWorld[game.world] || placesByWorld.domestic);
  const item = pickRandom(itemsByWorld[game.world] || itemsByWorld.domestic);
  const aName = first?.name || "Someone";
  const bName = second?.name || "someone else";

  const templatesByKind = {
    baby_born: [
      `🍼 ${aName} & ${bName} welcomed ${extra.babyName || "a little one"} ${place}!`,
      `✨ Surprise arrival ${place}: ${extra.babyName || "a baby"} joined ${aName} & ${bName}.`,
      `🌸 ${extra.babyName || "A tiny newcomer"} arrived ${place} with ${aName} and ${bName}.`,
    ],
    baby_miss: [
      `💭 ${aName} & ${bName} spent the afternoon ${place} hoping for a baby, no luck yet.`,
      `🌿 Quiet day ${place} for ${aName} & ${bName} — maybe next quarter.`,
    ],
    bond_warm: [
      `💬 ${aName} shared ${item} with ${bName} ${place}.`,
      `✨ ${aName} and ${bName} traded a quick nod ${place}.`,
    ],
    bond_tense: [
      `⚡ ${aName} & ${bName} had a minor spat over ${item} ${place}.`,
      `😒 ${aName} gave ${bName} the side-eye ${place}.`,
    ],
    forage: [
      `🎁 ${aName} found ${item} ${place} and brought a good mood to ${bName}.`,
      `✨ ${aName} spotted ${item} ${place} — spirits are up!`,
    ],
    idle_perk: [
      `🍃 ${aName} is dozing peacefully ${place}.`,
      `🐾 ${aName} wandered over to inspect ${item} ${place}.`,
      `🌤️ ${aName} took a slow stretch ${place}.`,
    ],
  };

  const pool = templatesByKind[kind] || templatesByKind.idle_perk;
  showAutoToast(pickRandom(pool));
}

function formatSimDateParts(isoStr) {
  const parts = String(isoStr || "2027-01-01").split("-").map(Number);
  const dt = new Date(Date.UTC(parts[0] || 2027, (parts[1] || 1) - 1, parts[2] || 1));
  const label = dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  return { iso: dt.toISOString().slice(0, 10), label };
}

function addDaysToIso(isoStr, days) {
  const parts = String(isoStr || "2027-01-01").split("-").map(Number);
  const dt = new Date(Date.UTC(parts[0] || 2027, (parts[1] || 1) - 1, (parts[2] || 1) + days));
  return dt.toISOString().slice(0, 10);
}

function getActiveDateKey() {
  return game.simDate || new Date().toISOString().slice(0, 10);
}

function getStageMeta(stage) {
  const idx = Math.max(0, Math.min(PET_CONFIG.growthStages.length - 1, Number(stage) || 0));
  return PET_CONFIG.growthStages[idx];
}

function getDisplayEmoji(r) {
  if (r.isGrave) return PET_CONFIG.graveIcon;
  const stageIdx = Math.max(0, Math.min(3, Number(r.stage ?? 3)));
  if (Array.isArray(r.stageEmojis) && r.stageEmojis[stageIdx]) {
    return r.stageEmojis[stageIdx];
  }
  if (stageIdx === 0 && r.babyEmoji) return r.babyEmoji;
  return r.emoji;
}

function isDependentBabyHuman(r) {
  return !r.isGrave && r.speciesId === "human" && (r.stage ?? 3) === 0;
}

function getAverageNeed(r) {
  return (r.hunger + r.water + r.play + r.affection) / 4;
}

function formatNumberedName(list, baseName, sex, isBaby = false) {
  const prefix = isBaby ? "Baby" : baseName;
  const count = (list || []).filter((item) =>
    isBaby ? item.speciesId === "human" && (item.stage ?? 3) === 0 : item.baseName === baseName
  ).length + 1;
  return `${prefix} #${count} (${sex})`;
}

function makeResident(item, x, y, year, quarter, parentIds = [], customName = null) {
  const initialStage = typeof item.stage === "number" ? item.stage : 3;
  const startVal = PET_CONFIG.startingNeedValue ?? 85;
  return {
    id: `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    speciesId: item.speciesId || item.id,
    baseName: item.baseName || item.name || "Resident",
    name: customName || item.name || `${item.baseName || "Resident"} (${item.sex || "F"})`,
    emoji: item.emoji,
    babyEmoji: item.babyEmoji || item.emoji,
    stageEmojis: item.stageEmojis || null,
    sex: item.sex || "F",
    stage: initialStage,
    parentIds,
    bornYear: year,
    bornQuarter: quarter,
    adoptedQuarter: quarter,
    passedQuarter: null,
    x,
    y,
    vx: 1.1,
    vy: 0,
    targetX: 180,
    hunger: startVal,
    water: startVal,
    play: startVal,
    affection: startVal,
    dirt: 0,
    poopDayKey: null,
    poopsToday: 0,
    ballCooldown: 0,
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
    simDate: `${year}-01-01`,
    world: "domestic",
    worldByYear: {},
    adoptedByYearWorldQuarter: {},
    tryBabyUnlockedByWorld: {},
    tryBabyUsedByWorldQuarter: {},
    giftUsageByDate: {},
    quarterXp: 0,
    carePenaltyTotal: 0,
    dailyLog: {},
    weeks: [],
    foodLevel: 80,
    waterLevel: 80,
    ballOut: true,
    poopsByWorld: {
      domestic: [],
      aquarium: [],
      village: [],
      fantasy: [],
    },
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
if (!game.poopsByWorld) {
  game.poopsByWorld = { domestic: [], aquarium: [], village: [], fantasy: [] };
}
if (!game.simDate) {
  game.simDate = `${game.year || 2027}-01-01`;
}
if (!game.worldByYear) game.worldByYear = {};
if (!game.adoptedByYearWorldQuarter) game.adoptedByYearWorldQuarter = {};
if (!game.tryBabyUnlockedByWorld) game.tryBabyUnlockedByWorld = {};
if (!game.tryBabyUsedByWorldQuarter) game.tryBabyUsedByWorldQuarter = {};
if (!game.giftUsageByDate) game.giftUsageByDate = {};
if (!game.relationships) game.relationships = {};

function getCurrentResidents() {
  if (!Array.isArray(game.residentsByWorld[game.world])) {
    game.residentsByWorld[game.world] = [];
  }
  return game.residentsByWorld[game.world];
}

function getCurrentPoops() {
  if (!Array.isArray(game.poopsByWorld[game.world])) {
    game.poopsByWorld[game.world] = [];
  }
  return game.poopsByWorld[game.world];
}

function saveGame() {
  localStorage.setItem(PET_CONFIG.storageKey, JSON.stringify(game));
}

function capturePenaltySnapshot() {
  const list = getCurrentResidents();
  lastPenaltySnapshot = {
    world: game.world,
    carePenaltyTotal: game.carePenaltyTotal || 0,
    quarterXp: game.quarterXp || 0,
    weeks: JSON.parse(JSON.stringify(game.weeks || [])),
    residents: list.map((r) => ({
      id: r.id,
      strikes: r.strikes,
      isGrave: r.isGrave,
      passedQuarter: r.passedQuarter,
    })),
  };
}

window.undoLastPenaltyOrStrike = function () {
  if (!lastPenaltySnapshot) return;
  game.carePenaltyTotal = lastPenaltySnapshot.carePenaltyTotal;
  game.weeks = lastPenaltySnapshot.weeks;
  const list = game.residentsByWorld[lastPenaltySnapshot.world] || [];
  lastPenaltySnapshot.residents.forEach((snap) => {
    const r = list.find((item) => item.id === snap.id);
    if (r) {
      r.strikes = snap.strikes;
      r.isGrave = snap.isGrave;
      r.passedQuarter = snap.passedQuarter;
    }
  });
  recalculateXp();
  lastPenaltySnapshot = null;
  saveGame();
  renderNeedsStrip();
  renderFamilyPanel();
  renderCarousel();
};

function renderDateDisplays() {
  const { iso, label } = formatSimDateParts(getActiveDateKey());
  if (byId("date-readout")) byId("date-readout").textContent = label;
  const testEl = byId("test-date-readout");
  if (testEl) {
    const wk = Math.max(1, Math.min(12, Number(byId("test-week-num")?.value) || 1));
    testEl.textContent = `Sim Date: ${label} (${iso}) • ${game.year} ${game.quarter} • Week ${wk}`;
  }
}

function canSpawnDailyPoop(r) {
  const today = getActiveDateKey();
  if (r.poopDayKey !== today) {
    r.poopDayKey = today;
    r.poopsToday = 0;
  }
  const dailyCap = (r.id.charCodeAt(0) % 2) + 1;
  return (r.poopsToday || 0) < dailyCap;
}

function advanceSimulatedDay(days = 1) {
  game.simDate = addDaysToIso(getActiveDateKey(), days);
  const residents = getCurrentResidents();
  residents.forEach((r, idx) => {
    if (r.isGrave) return;
    r.hunger = Math.max(0, r.hunger - 14 * days);
    r.water = Math.max(0, r.water - 14 * days);
    r.play = Math.max(0, r.play - 12 * days);
    r.affection = Math.max(0, r.affection - 10 * days);
    r.dirt = Math.min(100, (r.dirt || 0) + 25 * days);
    r.poopDayKey = getActiveDateKey();
    r.poopsToday = 0;
    if (!isDependentBabyHuman(r) && (idx + Number(game.simDate.slice(-2))) % 2 === 0 && canSpawnDailyPoop(r)) {
      spawnPoopFor(r);
      setBubble(r, PET_CONFIG.poopIcon, 50);
    }
  });
  game.foodLevel = Math.max(0, game.foodLevel - 20 * days);
  game.waterLevel = Math.max(0, game.waterLevel - 20 * days);
  if (residents.some((r) => !r.isGrave) && Math.random() < 0.65) {
    emitAutomatedActivityNotice("idle_perk", residents);
  }
  saveGame();
  renderDateDisplays();
  renderNeedsStrip();
  renderGiftButton();
  renderCarousel();
}

function isUnlocked() {
  const bypass = byId("override-date-lock")?.checked;
  return Boolean(bypass) || new Date() > PET_CONFIG.activeAfter;
}

function isFreeWorldSwitch() {
  return Boolean(byId("free-world-switch")?.checked);
}

function isFreeQuarterSwitch() {
  return Boolean(byId("free-quarter-switch")?.checked);
}

function needsYearWorldChoice() {
  return !game.worldByYear[String(game.year)];
}

function hideAllPanels() {
  closeGravePanel();
  byId("adopt-panel")?.classList.remove("open");
  byId("family-panel")?.classList.remove("open");
  byId("test-panel")?.classList.remove("open");
}

function hasZeroStrikesInWorld(list) {
  return (list || []).every((r) => (r.strikes || 0) === 0);
}

function isDoingReallyWell(list) {
  const { avg } = getDailyStats();
  return avg !== null && avg >= 80 && hasZeroStrikesInWorld(list);
}

function pairKey(aId, bId) {
  return [aId, bId].sort().join("|");
}

function ensureRelationEntry(aId, bId) {
  const key = pairKey(aId, bId);
  if (!game.relationships[key] || typeof game.relationships[key] !== "object") {
    const oldVal = typeof game.relationships[key] === "number" ? game.relationships[key] : 20;
    game.relationships[key] = {
      score: oldVal,
      predisposition: randomInt(-25, 25),
    };
  }
  return game.relationships[key];
}

function getAffinity(aId, bId) {
  return ensureRelationEntry(aId, bId).score;
}

function getPredisposition(aId, bId) {
  return ensureRelationEntry(aId, bId).predisposition;
}

function adjustAffinity(aId, bId, delta) {
  const entry = ensureRelationEntry(aId, bId);
  const chemFactor = 1 + (entry.predisposition || 0) / 80;
  const adjustedDelta = delta > 0 ? delta * chemFactor : delta / Math.max(0.5, chemFactor);
  entry.score = Math.max(-50, Math.min(100, Math.round(entry.score + adjustedDelta)));
  return entry.score;
}

function findOppositeSexSameSpeciesPair(residents) {
  const alive = residents.filter((r) => !r.isGrave && (r.stage ?? 3) >= 1);
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i];
      const b = alive[j];
      if (a.sex !== b.sex && a.speciesId === b.speciesId) {
        return [a, b];
      }
    }
  }
  return null;
}

function shouldAutoBabyForPair(pair, list) {
  if (!pair || list.length >= PET_CONFIG.maxResidentsPerYear) return false;
  const [a, b] = pair;
  if (a.isGrave || b.isGrave) return false;
  const { avg } = getDailyStats();
  const affinity = getAffinity(a.id, b.id);
  const bothWellCared = getAverageNeed(a) >= 75 && getAverageNeed(b) >= 75;

  const highPerfTrigger = avg !== null && avg >= 80 && hasZeroStrikesInWorld(list);
  const strongBondTrigger =
    avg !== null &&
    avg >= 75 &&
    hasZeroStrikesInWorld(list) &&
    affinity >= 60 &&
    bothWellCared;

  return highPerfTrigger || strongBondTrigger;
}

function findSafeSpotAvoidingBowls(preferredX) {
  let x = Math.max(132, Math.min(325, preferredX));
  if (Math.abs(x - foodBowl.x) < 34) x = 136;
  if (Math.abs(x - waterBowl.x) < 34) x = 144;
  return { x, y: 152 };
}

function createBabyInList(list, parentA, parentB, year, quarter) {
  if (!list || list.length >= PET_CONFIG.maxResidentsPerYear || !parentA || !parentB) return false;
  const sex = Math.random() > 0.5 ? "F" : "M";
  const babyName = formatNumberedName(list, parentA.baseName || parentA.name, sex, true);
  const babyTemplate = {
    id: `${parentA.speciesId}-baby`,
    speciesId: parentA.speciesId,
    baseName: parentA.baseName || parentA.name,
    name: babyName,
    emoji: parentA.emoji,
    babyEmoji: parentA.babyEmoji || parentA.emoji,
    stageEmojis: parentA.stageEmojis || null,
    sex,
    stage: 0,
  };
  const spot = findSafeSpotAvoidingBowls(parentA.x + 24);
  const created = makeResident(
    babyTemplate,
    spot.x,
    spot.y,
    year,
    quarter,
    [parentA.id, parentB.id],
    babyName
  );
  list.push(created);
  inspectedResidentId = created.id;
  pendingRenameId = created.id;
  setBubble(created, "👶🍼", 65);
  emitAutomatedActivityNotice("baby_born", list, {
    actor: parentA,
    target: parentB,
    babyName,
  });
  return true;
}

function getTryBabyStateForWorld(worldKey = game.world) {
  const list = Array.isArray(game.residentsByWorld[worldKey]) ? game.residentsByWorld[worldKey] : [];
  const cap = PET_CONFIG?.maxResidentsPerYear || 4;
  const pair = findOppositeSexSameSpeciesPair(list);
  const unlockedNextQtr = Boolean(game.tryBabyUnlockedByWorld?.[worldKey]);
  const qtrKey = `${game.year}|${worldKey}|${game.quarter}`;
  const usedThisQtr = Boolean(game.tryBabyUsedByWorldQuarter?.[qtrKey]);
  const canTryNow = Boolean(pair && list.length < cap && unlockedNextQtr && !usedThisQtr);
  return { pair, unlockedNextQtr, usedThisQtr, canTryNow };
}

function renderAdoptTryBabySection() {
  const box = byId("try-baby-box");
  if (!box) return;
  const { pair, unlockedNextQtr, usedThisQtr, canTryNow } = getTryBabyStateForWorld(game.world);
  if (!pair || (!unlockedNextQtr && !usedThisQtr)) {
    box.innerHTML = "";
    return;
  }
  const [a, b] = pair;
  box.innerHTML = `
    <div class="tree-card" style="cursor:default; margin-bottom:0;">
      <div class="tree-top">
        <div><strong>🍼 ${a.name} &amp; ${b.name}</strong></div>
        <button type="button" class="primary" ${canTryNow ? "" : "disabled"} onclick="tryForBabyThisQuarter()">
          ${usedThisQtr ? "Tried This Qtr" : "Try for Baby"}
        </button>
      </div>
      <div class="tree-meta">
        ${usedThisQtr ? "Attempt used for this quarter." : "Unlocked for this quarter since last quarter had no auto-baby."}
      </div>
    </div>`;
}

window.tryForBabyThisQuarter = function () {
  const { pair, canTryNow } = getTryBabyStateForWorld(game.world);
  if (!canTryNow || !pair) {
    renderAdoptTryBabySection();
    return;
  }

  const list = getCurrentResidents();
  const [a, b] = pair;
  const qtrKey = `${game.year}|${game.world}|${game.quarter}`;
  game.tryBabyUsedByWorldQuarter[qtrKey] = true;
  game.tryBabyUnlockedByWorld[game.world] = false;

  const affinity = getAffinity(a.id, b.id);
  const chem = getPredisposition(a.id, b.id);
  const careOk = getAverageNeed(a) >= 55 && getAverageNeed(b) >= 55;
  const rawChance = (affinity >= 55 && careOk ? 0.8 : careOk ? 0.6 : 0.38) + chem / 150;
  const chance = Math.max(0.15, Math.min(0.92, rawChance));

  if (Math.random() <= chance && createBabyInList(list, a, b, game.year, game.quarter)) {
    adjustAffinity(a.id, b.id, 10);
    setBubble(a, "🍼♥", 65);
    setBubble(b, "🍼♥", 65);
  } else {
    setBubble(a, "🍼💭", 55);
    setBubble(b, "🍼💭", 55);
    emitAutomatedActivityNotice("baby_miss", list, { actor: a, target: b });
  }

  saveGame();
  renderNeedsStrip();
  renderFamilyPanel();
  renderAdoptPanel();
  renderCarousel();
};

function processQuarterGrowthAndBabies() {
  Object.entries(game.residentsByWorld).forEach(([worldKey, list]) => {
    if (!Array.isArray(list)) return;
    const boost = isDoingReallyWell(list) ? 2 : 1;

    list.forEach((r) => {
      if (!r.isGrave) {
        const currentStage = Number(r.stage ?? 3);
        if (currentStage < 3) {
          r.stage = Math.min(3, currentStage + boost);
          setBubble(r, r.stage === 3 ? "🎓" : "🌱", 55);
        }
      }
    });

    const pair = findOppositeSexSameSpeciesPair(list);
    if (shouldAutoBabyForPair(pair, list)) {
      const [a, b] = pair;
      if (createBabyInList(list, a, b, game.year, game.quarter)) {
        game.tryBabyUnlockedByWorld[worldKey] = false;
        setBubble(a, "🍼♥", 65);
        setBubble(b, "🍼♥", 65);
      }
    } else if (pair && list.length < (PET_CONFIG?.maxResidentsPerYear || 4)) {
      game.tryBabyUnlockedByWorld[worldKey] = true;
    } else {
      game.tryBabyUnlockedByWorld[worldKey] = false;
    }
  });
}

function renderYearWorldModal() {
  const modal = byId("year-world-modal");
  const title = byId("year-modal-title");
  const choicesEl = byId("year-world-choices");
  if (!modal || !title || !choicesEl) return;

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
  inspectedResidentId = null;
  pendingRenameId = null;
  editingFamilyResidentId = null;
  relPairCursor = 0;
  saveGame();
  renderYearWorldModal();
  renderDateDisplays();
  renderNeedsStrip();
  renderCarousel();
  renderAdoptPanel();
  renderFamilyPanel();
  byId("adopt-panel")?.classList.add("open");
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

function getResidentAgeRank(r, list) {
  const qRank = PET_CONFIG.quarterOrder?.[r.bornQuarter] || 1;
  const idxInList = Math.max(0, (list || []).findIndex((item) => item.id === r.id));
  const stageBonus = Number(r.stage ?? 3) === 0 ? 1000 : 0;
  return (r.bornYear || 2027) * 100 + qRank * 10 + stageBonus + idxInList * 0.01;
}

function distributeStrikesWeighted(active, totalDelta) {
  if (!Array.isArray(active) || active.length === 0 || totalDelta <= 0) return;

  const list = getCurrentResidents();
  const ordered = [...active].sort(
    (a, b) => getResidentAgeRank(a, list) - getResidentAgeRank(b, list)
  );

  const baseWeights =
    ordered.length === 1
      ? [1]
      : ordered.length === 2
      ? [0.6, 0.4]
      : [0.5, 0.3, 0.2];

  const rawWeights = ordered.map((_, i) =>
    i < baseWeights.length ? baseWeights[i] : 0.1
  );
  const weightSum = rawWeights.reduce((sum, w) => sum + w, 0);

  ordered.forEach((r, i) => {
    const share = (totalDelta * rawWeights[i]) / weightSum;
    const roundedShare = Math.round(share * 100) / 100;
    r.strikes = Math.min(3, Math.round(((r.strikes || 0) + roundedShare) * 100) / 100);
  });
}

function applyCareCheck() {
  capturePenaltySnapshot();
  const alive = getCurrentResidents().filter((r) => !r.isGrave);
  let neglectedCount = 0;

  alive.forEach((r) => {
    let personalNeglected = 0;
    for (const key of ["hunger", "water", "play", "affection"]) {
      if (r[key] < PET_CONFIG.lowCareThreshold) {
        neglectedCount++;
        personalNeglected++;
      }
    }
    if (personalNeglected > 0) {
      distributeStrikesWeighted([r], 0.25 * personalNeglected);
      if (r.strikes >= 3) {
        turnResidentIntoGrave(r);
      }
    }
  });

  const deduction = roundXp(neglectedCount * PET_CONFIG.carePenaltyPerNeed);
  game.carePenaltyTotal = roundXp((game.carePenaltyTotal || 0) + deduction);
  recalculateXp();
  saveGame();
  renderNeedsStrip();
  renderFamilyPanel();
  renderCarousel();
  return deduction;
}

function turnResidentIntoGrave(r) {
  if (r.isGrave) return;
  r.isGrave = true;
  r.passedQuarter = game.quarter;
  r.vx = 0;
  r.vy = 0;
  r.bubbleText = "";
  r.bubbleTimer = 0;
  const safe = findSafeSpotAvoidingBowls(r.x);
  r.x = safe.x;
  r.y = 152;

  const others = getCurrentResidents().filter((other) => other.id !== r.id && !other.isGrave);
  others.forEach((other, idx) => {
    const aff = getAffinity(other.id, r.id);
    const offset = (idx % 2 === 0 ? 1 : -1) * (24 + idx * 12);
    other.targetX = Math.max(130, Math.min(325, r.x + offset));
    if (aff >= 35) {
      setBubble(other, "😢", 75);
    } else if (aff <= 0) {
      setBubble(other, "😄", 75);
    }
  });
}

function applyWeeklyResult(weekNumber, completedGoals) {
  capturePenaltySnapshot();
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
    distributeStrikesWeighted(active, 1.5);
  } else if (completedGoals.length > 0 && active.length > 0) {
    distributeStrikesWeighted(active, 1.0);
  }

  residents.forEach((r) => {
    if (!r.isGrave && r.strikes >= 3) {
      turnResidentIntoGrave(r);
    }
  });

  recalculateXp();
  saveGame();
  renderNeedsStrip();
  renderCarousel();
  renderFamilyPanel();
}

function getPairEntries(residents) {
  const alive = residents.filter((r) => !r.isGrave);
  const pairs = [];
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i];
      const b = alive[j];
      const val = getAffinity(a.id, b.id);
      const chem = getPredisposition(a.id, b.id);
      const label = val >= 55 ? "Friends" : val <= 0 ? "Tiff" : "Neutral";
      const chemTag = chem >= 10 ? " (+chem)" : chem <= -10 ? " (-chem)" : "";
      pairs.push({
        a,
        b,
        val,
        label,
        text: `${a.name} & ${b.name}: ${label} (${val})${chemTag}`,
      });
    }
  }
  return pairs;
}

window.cycleRelationshipSpotlight = function (evt = null) {
  if (evt) evt.stopPropagation();
  const pairs = getPairEntries(getCurrentResidents());
  if (pairs.length > 0) {
    relPairCursor = (relPairCursor + 1) % pairs.length;
    renderCarousel();
  }
};

function getRelationshipSlideHtml(residents) {
  const alive = residents.filter((r) => !r.isGrave);
  if (alive.length < 2) {
    return `<div class="slide-center">💬 ${alive.length === 1 ? `${alive[0].name} solo` : "No active residents"}</div>`;
  }
  const pairs = getPairEntries(alive);
  const friends = pairs.filter((p) => p.label === "Friends").length;
  const tiffs = pairs.filter((p) => p.label === "Tiff").length;
  const neutral = pairs.length - friends - tiffs;
  const spotlight = pairs[relPairCursor % pairs.length];
  const cycleBtn =
    pairs.length > 1
      ? `<button type="button" class="mini-cycle-btn" onclick="cycleRelationshipSpotlight(event)">Next (${(relPairCursor % pairs.length) + 1}/${pairs.length})</button>`
      : "";

  return `
    <div class="rel-slide-box">
      <div class="rel-summary">💬 ${friends} Friends • ${neutral} Neutral • ${tiffs} Tiff</div>
      <div>${spotlight.text}</div>
      ${cycleBtn}
    </div>`;
}

function getDailyGiftAllowance() {
  const pct = game.dailyLog?.[getActiveDateKey()];
  const cfg = PET_CONFIG.giftAllowanceByDaily || {
    perfect: 3,
    good: 2,
    partial: 1,
    base: 1,
  };
  if (pct === 100) return cfg.perfect;
  if (typeof pct === "number" && pct >= 60) return cfg.good;
  if (typeof pct === "number" && pct >= 1) return cfg.partial;
  return cfg.base;
}

function getGiftsUsedToday() {
  return game.giftUsageByDate?.[getActiveDateKey()] || 0;
}

function renderGiftButton() {
  const btn = byId("gift-btn");
  if (!btn) return;
  const allowance = getDailyGiftAllowance();
  const used = getGiftsUsedToday();
  const remaining = Math.max(0, allowance - used);
  const hasAlive = getCurrentResidents().some((r) => !r.isGrave);
  btn.textContent = `🎁 Gift (${remaining}/${allowance})`;
  btn.disabled = remaining <= 0 || !hasAlive;
}

function pushNiceInteraction() {
  const residents = getCurrentResidents().filter((r) => !r.isGrave);
  if (residents.length === 0) return;

  const dateKey = getActiveDateKey();
  const allowance = getDailyGiftAllowance();
  const used = getGiftsUsedToday();
  if (used >= allowance) {
    renderGiftButton();
    return;
  }
  game.giftUsageByDate[dateKey] = used + 1;

  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const gifts = wCfg.forageGifts || ["🎁", "🍖"];
  const giver =
    residents.find((r) => r.id === inspectedResidentId && !isDependentBabyHuman(r)) ||
    residents.find((r) => !isDependentBabyHuman(r)) ||
    residents[0];
  const receiver = residents.find((r) => r.id !== giver.id) || giver;
  const token = gifts[Math.floor(Math.random() * gifts.length)];

  if (token === "🍖" || token === "🦐" || token === "🍞" || token === "🫐") {
    game.foodLevel = Math.min(100, game.foodLevel + 20);
  }

  giver.play = Math.min(100, giver.play + 10);
  giver.affection = Math.min(100, giver.affection + 12);
  receiver.affection = Math.min(100, receiver.affection + 18);
  receiver.hunger = Math.min(100, receiver.hunger + 10);

  if (receiver.id !== giver.id) {
    adjustAffinity(giver.id, receiver.id, 12);
    setBubble(giver, `${token}→${receiver.name.split(" ")[0]}`, 60);
    setBubble(receiver, isDependentBabyHuman(receiver) ? `${token}👶♥` : `${token}♥`, 60);
  } else {
    setBubble(giver, `${token}✨`, 60);
  }

  emitAutomatedActivityNotice("forage", residents, { actor: giver, target: receiver });
  inspectedResidentId = giver.id;
  saveGame();
  renderNeedsStrip(giver);
  renderGiftButton();
  renderCarousel();
}

function canActOnGrave(grave) {
  const passedRank = PET_CONFIG.quarterOrder[grave.passedQuarter] || 1;
  const currentRank = PET_CONFIG.quarterOrder[game.quarter] || 1;
  return currentRank > passedRank;
}

function getGraveTooltipText(grave) {
  const nextStep = canActOnGrave(grave)
    ? "Click to Revive or Replace"
    : "Until next quarter";
  return `🪦 ${grave.name} • Passed ${grave.passedQuarter || game.quarter}\n${nextStep}`;
}

function getResidentTooltipText(r) {
  const stageMeta = getStageMeta(r.stage ?? 3);
  return `${r.name} • ${stageMeta.label} • ${r.bornQuarter || game.quarter}`;
}

function updatePetButtonLabel() {
  const btn = byId("pet-btn");
  if (!btn) return;
  btn.textContent = petModeActive ? "🖐️ Pet: ON" : "🖐️ Pet: OFF";
  btn.classList.toggle("primary", petModeActive);
}

function getSelectedOrFirstResident() {
  const residents = getCurrentResidents().filter((r) => !r.isGrave);
  return residents.find((r) => r.id === inspectedResidentId) || residents[0] || null;
}

window.selectResidentFromStack = function (residentId) {
  inspectedResidentId = residentId;
  const target = getCurrentResidents().find((r) => r.id === residentId && !r.isGrave);
  if (target) {
    emitResidentProfileNotice(target);
  }
  renderNeedsStrip();
};

function syncPendingRenameRow() {
  const row = byId("rename-row");
  const input = byId("rename-input");
  if (!row || !input) return;

  const target = pendingRenameId
    ? getCurrentResidents().find((r) => r.id === pendingRenameId && !r.isGrave)
    : null;

  if (!target) {
    pendingRenameId = null;
    row.classList.remove("open");
    input.value = "";
    return;
  }

  row.classList.add("open");
  if (document.activeElement !== input) {
    input.value = target.name;
  }
}

function renderNeedsStrip() {
  const stack = byId("status-stack");
  if (!stack) return;
  const residents = getCurrentResidents().filter((r) => !r.isGrave);
  const activeSelected = getSelectedOrFirstResident();

  if (residents.length === 0) {
    stack.innerHTML = `<div class="status-empty">Hover or tap a living resident to see needs</div>`;
    syncPendingRenameRow();
    return;
  }

  stack.innerHTML = residents
    .map((r) => {
      const isSelected = activeSelected && r.id === activeSelected.id;
      const stageMeta = getStageMeta(r.stage ?? 3);
      const roleTag = isDependentBabyHuman(r) ? " • Baby" : "";
      const cleanPct = Math.max(0, Math.round(100 - (r.dirt || 0)));
      const roundedStrikes = Math.round((r.strikes || 0) * 100) / 100;
      return `<div class="status-line ${isSelected ? "selected" : ""}" onclick="selectResidentFromStack('${r.id}')">${getDisplayEmoji(r)} <strong>${r.name}</strong> (${stageMeta.label}${roleTag}): 🍖 ${Math.round(r.hunger)}% • 💧 ${Math.round(r.water)}% • ⚽ ${Math.round(r.play)}% • ♥ ${Math.round(r.affection)}% • 🧼 ${cleanPct}% • ⚠️ ${roundedStrikes}/3</div>`;
    })
    .join("");

  syncPendingRenameRow();
}

function openGravePanel(grave) {
  hideAllPanels();
  selectedGrave = grave;

  const unlockedAction = canActOnGrave(grave);
  if (byId("grave-panel-title")) {
    byId("grave-panel-title").textContent = `${grave.name}'s Grave (${grave.passedQuarter || game.quarter})`;
  }
  if (byId("grave-panel-detail")) {
    byId("grave-panel-detail").textContent = unlockedAction
      ? `Now in ${game.quarter}: Revive at 0 strikes, or Clear / Replace.`
      : `Stays until the next quarter starts (currently ${game.quarter}).`;
  }

  if (byId("revive-grave-btn")) byId("revive-grave-btn").disabled = !unlockedAction;
  if (byId("replace-grave-btn")) byId("replace-grave-btn").disabled = !unlockedAction;
  byId("grave-panel")?.classList.add("open");
}

function closeGravePanel() {
  selectedGrave = null;
  byId("grave-panel")?.classList.remove("open");
}

window.startFamilyRename = function (residentId, evt = null) {
  if (evt) evt.stopPropagation();
  editingFamilyResidentId = editingFamilyResidentId === residentId ? null : residentId;
  inspectedResidentId = residentId;
  renderFamilyPanel();
  renderNeedsStrip();
};

window.saveFamilyRename = function (residentId, evt = null) {
  if (evt) evt.stopPropagation();
  const input = byId(`family-rename-input-${residentId}`);
  const target = getCurrentResidents().find((r) => r.id === residentId);
  if (!input || !target) return;
  const nextName = input.value.trim();
  if (!nextName) return;
  target.name = nextName;
  editingFamilyResidentId = null;
  saveGame();
  renderNeedsStrip();
  renderFamilyPanel();
  renderCarousel();
};

function renderFamilyPanel() {
  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const residents = getCurrentResidents();
  const listEl = byId("family-tree-list");
  if (!listEl) return;

  if (byId("family-panel-title")) {
    byId("family-panel-title").textContent =
      wCfg.isHumanWorld
        ? "Village Human Family Tree (Tap a resident to rename)"
        : `${wCfg.label} Family & Growth Log (Tap a resident to rename)`;
  }

  if (residents.length === 0) {
    listEl.innerHTML = `<p class="panel-note">No residents in ${wCfg.label} yet.</p>`;
    return;
  }

  const byIdMap = Object.fromEntries(residents.map((r) => [r.id, r]));
  listEl.innerHTML = residents
    .map((r) => {
      const stageMeta = getStageMeta(r.stage ?? 3);
      const parents = (r.parentIds || [])
        .map((pid) => byIdMap[pid]?.name || "Founder")
        .join(" + ");
      const children = residents
        .filter((c) => (c.parentIds || []).includes(r.id))
        .map((c) => c.name);

      const renameEditor =
        editingFamilyResidentId === r.id
          ? `
          <div class="tree-rename-box" onclick="event.stopPropagation()">
            <input type="text" id="family-rename-input-${r.id}" maxlength="24" value="${r.name.replace(/"/g, "&quot;")}" />
            <button type="button" class="primary" onclick="saveFamilyRename('${r.id}', event)">Save</button>
          </div>`
          : "";

      return `
        <div class="tree-card" onclick="startFamilyRename('${r.id}', event)">
          <div class="tree-top">
            <div><strong>${getDisplayEmoji(r)} ${r.name}</strong> • ${stageMeta.label} (${r.sex}) ${r.isGrave ? "• 🪦 Grave" : ""}</div>
            <button type="button" onclick="startFamilyRename('${r.id}', event)">Rename</button>
          </div>
          <div class="tree-meta">
            Born: ${r.bornYear || 2027} ${r.bornQuarter || "Q1"}
            ${parents ? ` • Parents: ${parents}` : ""}
            ${children.length ? ` • Kids: ${children.join(", ")}` : ""}
          </div>
          ${renameEditor}
        </div>`;
    })
    .join("");
}

const canvas = byId("room");
const ctx = canvas?.getContext("2d");
const tooltipEl = byId("grave-tooltip");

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

function applyBallPlayToNearbyResidents(maxDist = 52) {
  if (!game.ballOut) return;
  const residents = getCurrentResidents().filter(
    (r) => !r.isGrave && !isDependentBabyHuman(r) && (r.ballCooldown || 0) <= 0
  );
  residents.forEach((r) => {
    const dist = Math.hypot(ball.x - r.x, ball.y - (r.y - 8));
    if (dist <= maxDist) {
      r.play = Math.min(100, r.play + 20);
      r.ballCooldown = 35;
      inspectedResidentId = r.id;
      setBubble(r, "🎾", 45);
    }
  });
}

function triggerBallBounce() {
  if (!game.ballOut) return;
  ball.vx = (Math.random() > 0.5 ? 1 : -1) * 3.8;
  ball.vy = -4.5;
  applyBallPlayToNearbyResidents(52);
}

function spawnPoopFor(r) {
  const poops = getCurrentPoops();
  if (poops.length >= 6 || !canSpawnDailyPoop(r)) return;
  r.poopsToday = (r.poopsToday || 0) + 1;
  poops.push({
    id: `poop-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    x: Math.max(128, Math.min(338, r.x + (Math.random() > 0.5 ? 12 : -12))),
    y: 166,
  });
}

function washResidentsAndCleanRoom() {
  const poops = getCurrentPoops();
  poops.length = 0;

  const alive = getCurrentResidents().filter((r) => !r.isGrave);
  alive.forEach((r) => {
    r.dirt = 0;
    r.affection = Math.min(100, r.affection + 5);
    setBubble(r, "🚿", 55);
  });
  saveGame();
  renderNeedsStrip();
}

function handleDroppedResidentInteractions(r) {
  if (!r || r.isGrave) return;

  if (!isDependentBabyHuman(r)) {
    if (Math.hypot(r.x - foodBowl.x, r.y - foodBowl.y) <= 54 && game.foodLevel > 0) {
      r.hunger = Math.min(100, r.hunger + 35);
      game.foodLevel = Math.max(0, game.foodLevel - 20);
      r.actionTimer = 45;
      setBubble(r, "😋", 50);
    } else if (Math.hypot(r.x - waterBowl.x, r.y - waterBowl.y) <= 54 && game.waterLevel > 0) {
      r.water = Math.min(100, r.water + 35);
      game.waterLevel = Math.max(0, game.waterLevel - 20);
      r.actionTimer = 45;
      setBubble(r, "💧", 50);
    } else if (game.ballOut && Math.hypot(r.x - ball.x, r.y - ball.y) <= 52) {
      r.play = Math.min(100, r.play + 20);
      r.ballCooldown = 35;
      ball.vx = (r.vx >= 0 ? 1 : -1) * 3.8;
      ball.vy = -4.2;
      setBubble(r, "🎾", 45);
    }
  }

  const others = getCurrentResidents().filter((other) => other.id !== r.id && !other.isGrave);
  for (const other of others) {
    if (Math.hypot(r.x - other.x, r.y - other.y) <= 44) {
      if (isDependentBabyHuman(r)) {
        r.affection = Math.min(100, r.affection + 15);
        other.affection = Math.min(100, other.affection + 10);
        setBubble(r, "👶🍼", 50);
        setBubble(other, "🤗♥", 50);
      } else if (isDependentBabyHuman(other)) {
        other.hunger = Math.min(100, other.hunger + 20);
        other.affection = Math.min(100, other.affection + 15);
        setBubble(r, "🍼🤗", 50);
        setBubble(other, "👶😋", 50);
      } else {
        const moodBoost = r.hunger > 40 && r.affection > 40 ? 8 : -5;
        adjustAffinity(r.id, other.id, moodBoost);
        setBubble(r, moodBoost > 0 ? "💬♥" : "💢", 50);
        setBubble(other, moodBoost > 0 ? "💬♥" : "😒", 50);
        if (Math.random() < 0.45) {
          emitAutomatedActivityNotice(moodBoost > 0 ? "bond_warm" : "bond_tense", [r, other], {
            actor: r,
            target: other,
          });
        }
      }
      break;
    }
  }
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

function findSingleClosestResidentAt(pos) {
  const residents = getCurrentResidents();
  let best = null;
  let bestDist = 24;
  for (let i = residents.length - 1; i >= 0; i--) {
    const r = residents[i];
    const d = Math.hypot(pos.x - r.x, pos.y - (r.y - 10));
    if (d <= bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

function onPointerDown(evt) {
  if (!canvas || needsYearWorldChoice()) return;
  const pos = getCanvasPos(evt);
  const residents = getCurrentResidents();

  if (residents.length === 0) {
    byId("adopt-toggle-btn")?.click();
    return;
  }

  if (game.ballOut && Math.hypot(pos.x - ball.x, pos.y - ball.y) <= ball.radius + 14) {
    ball.dragged = true;
    ball.vx = 0;
    ball.vy = 0;
    triggerBallBounce();
    renderNeedsStrip();
    saveGame();
    return;
  }

  const hit = findSingleClosestResidentAt(pos);
  if (hit) {
    if (hit.isGrave) {
      openGravePanel(hit);
      return;
    }
    inspectedResidentId = hit.id;
    draggedResident = hit;
    hit.vy = 0;
    if (petModeActive) {
      petResident(hit);
    }
    renderNeedsStrip();
    saveGame();
  }
}

function onPointerMove(evt) {
  if (!canvas) return;
  const pos = getCanvasPos(evt);
  const hovered = findSingleClosestResidentAt(pos);

  if (!evt.touches && tooltipEl) {
    if (hovered) {
      tooltipEl.textContent = hovered.isGrave
        ? getGraveTooltipText(hovered)
        : getResidentTooltipText(hovered);
      tooltipEl.style.display = "block";
      tooltipEl.style.left = `${Math.min(185, Math.max(8, pos.x - 24))}px`;
      tooltipEl.style.top = `${Math.max(8, pos.y - 62)}px`;
    } else {
      tooltipEl.style.display = "none";
    }
  }

  if (!draggedResident && !ball.dragged) return;
  evt.preventDefault();
  if (ball.dragged) {
    ball.x = Math.max(16, Math.min(canvas.width - 16, pos.x));
    ball.y = Math.max(24, Math.min(168, pos.y));
    applyBallPlayToNearbyResidents(36);
  } else if (draggedResident) {
    draggedResident.x = Math.max(22, Math.min(canvas.width - 22, pos.x));
    draggedResident.y = Math.max(30, Math.min(165, pos.y));
    if (petModeActive && Math.random() < 0.14) {
      petResident(draggedResident);
      renderNeedsStrip();
    }
  }
}

function onPointerUp() {
  if (ball.dragged) {
    ball.dragged = false;
    triggerBallBounce();
    renderNeedsStrip();
    saveGame();
  }
  if (draggedResident) {
    const dropped = draggedResident;
    dropped.vy = -2.0;
    draggedResident = null;
    handleDroppedResidentInteractions(dropped);
    renderNeedsStrip();
    renderCarousel();
    saveGame();
  }
}

canvas?.addEventListener("pointerdown", onPointerDown);
canvas?.addEventListener("pointermove", onPointerMove);
canvas?.addEventListener("pointerleave", () => {
  if (tooltipEl) tooltipEl.style.display = "none";
});
window.addEventListener("pointerup", onPointerUp);

function stepSimulation() {
  if (!canvas || needsYearWorldChoice()) return;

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

    if (Math.hypot(ball.vx, ball.vy) > 0.6) {
      applyBallPlayToNearbyResidents(36);
    }
  }

  const residents = getCurrentResidents();
  const caregivers = residents.filter((item) => !item.isGrave && !isDependentBabyHuman(item));

  for (let i = 0; i < residents.length; i++) {
    const r = residents[i];
    if (r.isGrave) continue;

    r.bobPhase += 0.14;
    if ((r.ballCooldown || 0) > 0) r.ballCooldown--;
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

    r.hunger = Math.max(0, r.hunger - 0.0012);
    r.water = Math.max(0, r.water - 0.0012);
    r.play = Math.max(0, r.play - 0.001);
    r.affection = Math.max(0, r.affection - 0.001);
    r.dirt = Math.min(100, (r.dirt || 0) + 0.0012);

    if (Math.random() < 0.00015 && !isDependentBabyHuman(r) && canSpawnDailyPoop(r)) {
      spawnPoopFor(r);
      setBubble(r, PET_CONFIG.poopIcon, 45);
    }

    if (isDependentBabyHuman(r)) {
      const guardian =
        caregivers.find((c) => (r.parentIds || []).includes(c.id)) || caregivers[0];
      if (guardian) {
        r.targetX = Math.max(128, Math.min(canvas.width - 26, guardian.x + 18));
        const dx = r.targetX - r.x;
        if (Math.abs(dx) > 5) {
          r.vx = Math.sign(dx) * 0.65;
          r.x += r.vx;
        }
        if (game.foodLevel > 0 && r.hunger < 65 && Math.random() < 0.01) {
          r.hunger = Math.min(100, r.hunger + 25);
          r.water = Math.min(100, r.water + 20);
          r.affection = Math.min(100, r.affection + 15);
          game.foodLevel = Math.max(0, game.foodLevel - 10);
          setBubble(r, "🍼😋");
          setBubble(guardian, "🤱♥");
        } else if (!r.bubbleText && Math.random() < 0.004) {
          setBubble(r, r.hunger < 45 ? "🍼?" : "😴✨", 45);
        }
      } else if (!r.bubbleText && Math.random() < 0.004) {
        setBubble(r, "👶💤", 45);
      }
      continue;
    }

    if (Math.random() < 0.0035) {
      for (let j = i + 1; j < residents.length; j++) {
        const other = residents[j];
        if (!other.isGrave && Math.abs(r.x - other.x) < 34) {
          const chem = getPredisposition(r.id, other.id);
          const moodBoost = r.hunger > 40 && r.affection > 40 && chem >= -12 ? 6 : -5;
          adjustAffinity(r.id, other.id, moodBoost);
          setBubble(r, moodBoost > 0 ? "💬♥" : "💢");
          setBubble(other, moodBoost > 0 ? "💬♥" : "😒");
          if (Math.random() < 0.25) {
            emitAutomatedActivityNotice(moodBoost > 0 ? "bond_warm" : "bond_tense", [r, other], {
              actor: r,
              target: other,
            });
          }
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
    } else if (game.ballOut && Math.abs(r.x - ball.x) < 24 && r.play < 65 && (r.ballCooldown || 0) <= 0) {
      r.play = Math.min(100, r.play + 20);
      r.ballCooldown = 35;
      ball.vx = (r.vx >= 0 ? 1 : -1) * 4;
      ball.vy = -3.5;
      r.actionTimer = 30;
      setBubble(r, "🎾");
    } else {
      r.targetX = 128 + Math.random() * (canvas.width - 160);
    }
  }
}

function drawRoom() {
  if (!canvas || !ctx) return;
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

  const poops = getCurrentPoops();
  if (poops.length > 0) {
    ctx.font = "14px sans-serif";
    poops.forEach((p) => {
      ctx.fillText(PET_CONFIG.poopIcon, p.x, p.y);
    });
  }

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

    const stageMeta = getStageMeta(r.stage ?? 3);
    const bounce = r === draggedResident ? -6 : Math.abs(Math.sin(r.bobPhase)) * -3.5;
    const fontSize = Math.round(30 * stageMeta.scale);

    ctx.save();
    ctx.translate(r.x, r.y + bounce);
    if (r.vx < -0.05) ctx.scale(-1, 1);

    ctx.font = `${fontSize}px sans-serif`;
    ctx.fillText(getDisplayEmoji(r), 0, 0);
    ctx.restore();

    if (r.bubbleText) {
      ctx.font = "12px sans-serif";
      ctx.fillStyle = "#2c2623";
      ctx.fillText(r.bubbleText, r.x, r.y - 32);
    }
  }
}

let slideIdx = 0;

function getSlideHtmlList() {
  const { avg } = getDailyStats();
  const residents = getCurrentResidents();
  const graves = residents.filter((r) => r.isGrave).length;
  const maxStrikes = Math.max(0, ...residents.map((r) => Math.round((r.strikes || 0) * 100) / 100));
  const prop = PET_CONFIG.seasonalProps[game.quarter] || PET_CONFIG.seasonalProps.Q1;

  return [
    `<div class="slide-center">✨ ${game.quarter} (${prop.season} ${prop.emoji}) XP: ${game.quarterXp}</div>`,
    `<div class="slide-center">${
      graves > 0
        ? `⚠️ Max Strikes: ${maxStrikes}/3.0 • 🪦 ${graves} Grave(s)`
        : `⚠️ Max Strikes: ${maxStrikes} / 3.0`
    }</div>`,
    getRelationshipSlideHtml(residents),
    `<div class="slide-center">${
      avg !== null
        ? `☀️ Quarter Dailies: ${avg}% avg`
        : `☀️ Quarter Dailies: Not logged yet`
    }</div>`,
  ];
}

function renderCarousel() {
  const slideHtmlList = getSlideHtmlList();
  const unlocked = isUnlocked();
  const residents = getCurrentResidents();
  const worldSelect = byId("world-select");
  const testQuarterSelect = byId("test-quarter");
  const lockedYearWorld = game.worldByYear[String(game.year)];

  if (byId("quarter-pill")) byId("quarter-pill").textContent = `${game.year} • ${game.quarter}`;
  if (worldSelect) {
    worldSelect.value = game.world;
    worldSelect.disabled = !isFreeWorldSwitch() && Boolean(lockedYearWorld);
  }
  if (testQuarterSelect) {
    testQuarterSelect.value = game.quarter;
    testQuarterSelect.disabled = !isFreeQuarterSwitch();
  }
  if (byId("xp-readout")) {
    byId("xp-readout").textContent = unlocked ? `${game.quarterXp} Qtr XP` : "Locked (< 2027)";
  }
  if (byId("pets-count")) {
    byId("pets-count").textContent = `Residents: ${residents.length} / ${PET_CONFIG.maxResidentsPerYear}`;
  }
  if (byId("lock-status")) {
    byId("lock-status").textContent = unlocked
      ? (isFreeWorldSwitch() ? "World switch: Unlocked (Test)" : `Locked to ${game.year} world`)
      : "Unlocks after Dec 31, 2026";
  }
  if (byId("ball-toggle-btn")) {
    byId("ball-toggle-btn").textContent = game.ballOut ? "⚽ Ball: Out" : "📦 Ball: Away";
  }
  renderDateDisplays();
  renderGiftButton();

  const track = byId("carousel-track");
  if (!track) return;
  const displaySlides = unlocked ? slideHtmlList : [`<div class="slide-center">⏳ Activates after Dec 31, 2026</div>`];
  slideIdx = slideIdx % displaySlides.length;
  track.innerHTML = displaySlides.map((s) => `<div class="slide">${s}</div>`).join("");
  track.style.transform = `translateX(-${slideIdx * 100}%)`;
}

function renderAdoptPanel() {
  const wCfg = PET_CONFIG?.worlds?.[game.world] || PET_CONFIG?.worlds?.domestic || { label: "World" };
  const roster = getRosterForWorld(game.world);
  const residents = getCurrentResidents();
  const container = byId("adopt-choices");
  if (!container) return;

  const cap = PET_CONFIG?.maxResidentsPerYear || 4;
  const atCap = residents.length >= cap;
  const qtrKey = `${game.year}|${game.world}|${game.quarter}`;
  const alreadyAdoptedThisQtr = Boolean(game.adoptedByYearWorldQuarter?.[qtrKey]);

  if (byId("adopt-panel-title")) {
    byId("adopt-panel-title").textContent =
      residents.length === 0
        ? `Pick Your First ${wCfg.label} Resident for ${game.quarter}`
        : `Adopt for ${wCfg.label} (Max ${cap}/Year • Auto-Baby on Strong Quarter)`;
  }

  if (atCap) {
    container.innerHTML = `<div class="full-span" style="text-align:center;">Max ${cap} residents reached in ${wCfg.label}.</div>`;
  } else if (alreadyAdoptedThisQtr) {
    container.innerHTML = `<div class="full-span" style="text-align:center;">Already adopted in ${game.quarter}. Advance to next quarter to adopt again.</div>`;
  } else {
    container.innerHTML = roster
      .map((item, idx) => {
        const previewName = formatNumberedName(residents, item.baseName, item.sex, false);
        return `
        <div class="adopt-card">
          <span class="adopt-emoji">${item.emoji}</span>
          <div><strong>${previewName}</strong></div>
          <button type="button" style="margin-top:6px;" onclick="adoptResident(${idx})">Pick</button>
        </div>`;
      })
      .join("");
  }
  renderAdoptTryBabySection();
  renderGiftButton();
}

window.adoptResident = function (rosterIndex) {
  if (needsYearWorldChoice()) return;
  const residents = getCurrentResidents();
  const cap = PET_CONFIG?.maxResidentsPerYear || 4;
  const qtrKey = `${game.year}|${game.world}|${game.quarter}`;
  if (residents.length >= cap || game.adoptedByYearWorldQuarter?.[qtrKey]) return;

  const roster = getRosterForWorld(game.world);
  const chosen = roster[rosterIndex] || roster[0];
  const numberedName = formatNumberedName(residents, chosen.baseName, chosen.sex, false);
  const spot = findSafeSpotAvoidingBowls(132 + residents.length * 42);
  const created = makeResident(
    { ...chosen, name: numberedName },
    spot.x,
    spot.y,
    game.year,
    game.quarter,
    [],
    numberedName
  );
  residents.push(created);
  inspectedResidentId = created.id;
  pendingRenameId = created.id;
  game.adoptedByYearWorldQuarter[qtrKey] = true;

  saveGame();
  renderNeedsStrip();
  renderAdoptPanel();
  renderFamilyPanel();
  renderCarousel();
  byId("adopt-panel")?.classList.remove("open");
};

function applyPendingRenameFromInput() {
  const input = byId("rename-input");
  const target = pendingRenameId
    ? getCurrentResidents().find((r) => r.id === pendingRenameId && !r.isGrave)
    : getSelectedOrFirstResident();
  const nextName = input?.value.trim();

  if (target && nextName) {
    target.name = nextName;
    inspectedResidentId = target.id;
  }
  pendingRenameId = null;
  if (input) input.value = "";
  saveGame();
  syncPendingRenameRow();
  renderNeedsStrip();
  renderFamilyPanel();
  renderCarousel();
}

byId("rename-save-btn")?.addEventListener("click", applyPendingRenameFromInput);
byId("rename-input")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    applyPendingRenameFromInput();
  }
});

byId("revive-grave-btn")?.addEventListener("click", () => {
  if (!selectedGrave || !canActOnGrave(selectedGrave)) return;
  selectedGrave.isGrave = false;
  selectedGrave.passedQuarter = null;
  selectedGrave.strikes = 0;
  selectedGrave.hunger = PET_CONFIG.startingNeedValue ?? 85;
  selectedGrave.water = PET_CONFIG.startingNeedValue ?? 85;
  selectedGrave.play = PET_CONFIG.startingNeedValue ?? 85;
  selectedGrave.affection = PET_CONFIG.startingNeedValue ?? 85;
  selectedGrave.dirt = 0;
  selectedGrave.vx = 1.1;
  inspectedResidentId = selectedGrave.id;
  setBubble(selectedGrave, "✨", 60);
  closeGravePanel();
  saveGame();
  renderNeedsStrip();
  renderFamilyPanel();
  renderCarousel();
});

byId("replace-grave-btn")?.addEventListener("click", () => {
  if (!selectedGrave || !canActOnGrave(selectedGrave)) return;
  const residents = getCurrentResidents();
  const idx = residents.findIndex((r) => r.id === selectedGrave.id);
  if (idx >= 0) {
    residents.splice(idx, 1);
  }
  closeGravePanel();
  saveGame();
  renderNeedsStrip();
  renderAdoptPanel();
  renderFamilyPanel();
  renderCarousel();
  byId("adopt-panel")?.classList.add("open");
});

byId("close-grave-btn")?.addEventListener("click", closeGravePanel);

byId("world-select")?.addEventListener("change", (e) => {
  const nextWorld = e.target.value;
  const lockedWorld = game.worldByYear[String(game.year)];
  if (!isFreeWorldSwitch() && lockedWorld && lockedWorld !== nextWorld) {
    e.target.value = lockedWorld;
    return;
  }
  game.world = nextWorld;
  inspectedResidentId = null;
  editingFamilyResidentId = null;
  relPairCursor = 0;
  hideAllPanels();
  saveGame();
  renderNeedsStrip();
  renderAdoptPanel();
  renderFamilyPanel();
  renderCarousel();
});

byId("pet-btn")?.addEventListener("click", () => {
  petModeActive = !petModeActive;
  updatePetButtonLabel();
  if (petModeActive) {
    getCurrentResidents().forEach((r) => {
      if (!r.isGrave) petResident(r);
    });
    saveGame();
    renderNeedsStrip();
  }
});

byId("gift-btn")?.addEventListener("click", () => {
  pushNiceInteraction();
});

byId("feed-btn")?.addEventListener("click", () => {
  game.foodLevel = 100;
  getCurrentResidents().forEach((r) => {
    if (!r.isGrave) {
      r.hunger = Math.min(100, r.hunger + 25);
      setBubble(r, "😋", 45);
    }
  });
  saveGame();
  renderNeedsStrip();
});

byId("water-btn")?.addEventListener("click", () => {
  game.waterLevel = 100;
  getCurrentResidents().forEach((r) => {
    if (!r.isGrave) {
      r.water = Math.min(100, r.water + 25);
      setBubble(r, "💧", 45);
    }
  });
  saveGame();
  renderNeedsStrip();
});

byId("wash-btn")?.addEventListener("click", () => {
  washResidentsAndCleanRoom();
});

byId("ball-toggle-btn")?.addEventListener("click", () => {
  game.ballOut = !game.ballOut;
  if (game.ballOut) {
    ball.x = 220;
    ball.y = 110;
    triggerBallBounce();
    renderNeedsStrip();
  }
  saveGame();
  renderCarousel();
});

byId("adopt-toggle-btn")?.addEventListener("click", () => {
  if (needsYearWorldChoice()) {
    renderYearWorldModal();
    return;
  }
  const panel = byId("adopt-panel");
  const isOpen = panel?.classList.contains("open");
  hideAllPanels();
  renderAdoptPanel();
  if (!isOpen) panel?.classList.add("open");
});

byId("family-toggle-btn")?.addEventListener("click", () => {
  const panel = byId("family-panel");
  const isOpen = panel?.classList.contains("open");
  hideAllPanels();
  renderFamilyPanel();
  if (!isOpen) panel?.classList.add("open");
});

byId("test-toggle-btn")?.addEventListener("click", () => {
  const panel = byId("test-panel");
  const isOpen = panel?.classList.contains("open");
  hideAllPanels();
  renderDateDisplays();
  if (!isOpen) panel?.classList.add("open");
});

byId("test-week-num")?.addEventListener("input", renderDateDisplays);

byId("apply-test-btn")?.addEventListener("click", () => {
  const pct = Math.max(0, Math.min(100, Number(byId("test-daily-pct")?.value) || 0));
  const wkNum = Math.max(1, Math.min(12, Number(byId("test-week-num")?.value) || 1));
  const presetKey = byId("test-goal-preset")?.value || "medium";

  if (isFreeQuarterSwitch() && byId("test-quarter")) {
    game.quarter = byId("test-quarter").value;
  }

  const dateKey = getActiveDateKey();
  game.dailyLog[dateKey] = pct;

  applyWeeklyResult(wkNum, GOAL_PRESETS[presetKey] || []);
  renderDateDisplays();
  renderGiftButton();
  if (selectedGrave) openGravePanel(selectedGrave);
});

byId("sim-day-btn")?.addEventListener("click", () => {
  advanceSimulatedDay(1);
});

byId("care-check-btn")?.addEventListener("click", () => {
  applyCareCheck();
});

byId("undo-penalty-btn")?.addEventListener("click", () => {
  undoLastPenaltyOrStrike();
});

byId("next-quarter-btn")?.addEventListener("click", () => {
  hideAllPanels();
  processQuarterGrowthAndBabies();

  const idx = PET_CONFIG.quarters.indexOf(game.quarter);
  if (idx < PET_CONFIG.quarters.length - 1) {
    game.quarter = PET_CONFIG.quarters[idx + 1];
  } else {
    game.year += 1;
    game.quarter = "Q1";
  }
  game.simDate = `${game.year}-01-01`;
  game.quarterXp = 0;
  game.carePenaltyTotal = 0;
  lastPenaltySnapshot = null;
  game.weeks = [];
  game.dailyLog = {};
  Object.values(game.residentsByWorld).forEach((list) => {
    if (Array.isArray(list)) {
      list.forEach((r) => {
        if (!r.isGrave) r.strikes = 0;
      });
    }
  });
  saveGame();
  renderYearWorldModal();
  renderDateDisplays();
  renderNeedsStrip();
  renderAdoptPanel();
  renderFamilyPanel();
  renderCarousel();
});

byId("free-quarter-switch")?.addEventListener("change", () => {
  renderCarousel();
  if (selectedGrave) openGravePanel(selectedGrave);
});

byId("free-world-switch")?.addEventListener("change", () => {
  if (!isFreeWorldSwitch() && game.worldByYear[String(game.year)]) {
    game.world = game.worldByYear[String(game.year)];
  }
  saveGame();
  renderNeedsStrip();
  renderAdoptPanel();
  renderCarousel();
});

byId("override-date-lock")?.addEventListener("change", renderCarousel);

byId("reset-save-btn")?.addEventListener("click", () => {
  hideAllPanels();
  inspectedResidentId = null;
  pendingRenameId = null;
  editingFamilyResidentId = null;
  lastPenaltySnapshot = null;
  relPairCursor = 0;
  petModeActive = false;
  updatePetButtonLabel();
  game = createInitialState(2027);
  saveGame();
  renderYearWorldModal();
  renderDateDisplays();
  renderNeedsStrip();
  renderAdoptPanel();
  renderFamilyPanel();
  renderCarousel();
});

byId("prev-slide")?.addEventListener("click", () => {
  const total = isUnlocked() ? 4 : 1;
  slideIdx = (slideIdx - 1 + total) % total;
  renderCarousel();
});

byId("next-slide")?.addEventListener("click", () => {
  const total = isUnlocked() ? 4 : 1;
  slideIdx = (slideIdx + 1) % total;
  renderCarousel();
});

setInterval(() => {
  if (isUnlocked()) {
    stepSimulation();
  }
  drawRoom();
}, 30);

updatePetButtonLabel();
renderYearWorldModal();
renderDateDisplays();
renderNeedsStrip();
renderCarousel();
renderAdoptPanel();
renderFamilyPanel();