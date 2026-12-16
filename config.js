const PET_CONFIG = {
  activeAfter: new Date("2026-12-31T23:59:59"),
  storageKey: "pet_12wk_worlds_v6",
  legacyKeys: [
    "pet_12wk_worlds_v1",
    "pet_12wk_worlds_v2",
    "pet_12wk_worlds_v3",
    "pet_12wk_worlds_v4",
    "pet_12wk_worlds_v5",
  ],
  maxResidentsPerYear: 4,
  carePenaltyPerNeed: 0.1,
  lowCareThreshold: 35,
  graveIcon: "🪦",

  quarters: ["Q1", "Q2", "Q3", "Q4"],

  quarterOrder: {
    Q1: 1,
    Q2: 2,
    Q3: 3,
    Q4: 4,
  },

  seasonalProps: {
    Q1: { season: "Winter", emoji: "🎄", x: 318, y: 128, size: 32 },
    Q2: { season: "Spring", emoji: "🌸", x: 322, y: 132, size: 24 },
    Q3: { season: "Summer", emoji: "☀️", x: 332, y: 34, size: 28 },
    Q4: { season: "Fall", emoji: "🎃", x: 324, y: 164, size: 24 },
  },

  xpByDifficulty: {
    Easy: 5,
    Medium: 10,
    Hard: 15,
  },

  worlds: {
    domestic: {
      label: "Domestic",
      icon: "🐾",
      skyTop: "#fbf6ee",
      floorTop: "#e2d2bc",
      floorBottom: "#d8c4a8",
      foodIcon: "🍖",
      waterIcon: "💧",
      ballIcon: "⚽",
      roster: [
        { id: "cat", name: "Cat", emoji: "🐈", sex: "F" },
        { id: "dog", name: "Dog", emoji: "🐕", sex: "M" },
        { id: "rabbit", name: "Rabbit", emoji: "🐇", sex: "F" },
      ],
    },
    aquarium: {
      label: "Aquarium",
      icon: "🐠",
      skyTop: "#dff2f8",
      floorTop: "#b8dce8",
      floorBottom: "#9bc7d6",
      foodIcon: "🦐",
      waterIcon: "🫧",
      ballIcon: "🔮",
      roster: [
        { id: "fish", name: "Fish", emoji: "🐠", sex: "F" },
        { id: "tropical", name: "Tropical", emoji: "🐡", sex: "M" },
        { id: "turtle", name: "Turtle", emoji: "🐢", sex: "F" },
      ],
    },
    village: {
      label: "Village",
      icon: "🏡",
      skyTop: "#f4f6ea",
      floorTop: "#c8d6a8",
      floorBottom: "#b3c48e",
      foodIcon: "🍞",
      waterIcon: "🪣",
      ballIcon: "🏐",
      roster: [
        { id: "villager-f", name: "Clara (F)", emoji: "🧍🏽‍♀️", sex: "F" },
        { id: "villager-m", name: "Rowan (M)", emoji: "🧍🏻", sex: "M" },
        { id: "villager-baby", name: "Sprout", emoji: "👶🏽", sex: "F" },
      ],
    },
    fantasy: {
      label: "Fantasy",
      icon: "✨",
      skyTop: "#efe9fa",
      floorTop: "#cfc3e6",
      floorBottom: "#baa9db",
      foodIcon: "🫐",
      waterIcon: "✨",
      ballIcon: "🔮",
      roster: [
        { id: "dragon", name: "Dragon", emoji: "🐉", sex: "M" },
        { id: "unicorn", name: "Unicorn", emoji: "🦄", sex: "F" },
        { id: "owl", name: "Owl", emoji: "🦉", sex: "F" },
      ],
    },
  },

  goalPresets: {
    none: [],
    easy: [{ difficulty: "Easy" }],
    medium: [{ difficulty: "Medium" }],
    hard: [{ difficulty: "Hard" }],
    hard_easy: [{ difficulty: "Hard" }, { difficulty: "Easy" }],
  },
};