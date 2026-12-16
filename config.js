const PET_CONFIG = {
  activeAfter: new Date("2026-12-31T23:59:59"),
  storageKey: "pet_12wk_worlds_v1",
  maxResidentsPerYear: 4,
  carePenaltyPerNeed: 0.1,
  lowCareThreshold: 35,

  xpByDifficulty: {
    Easy: 5,
    Medium: 10,
    Hard: 15,
  },

  worlds: {
    domestic: {
      label: "Domestic",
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
      skyTop: "#f4f6ea",
      floorTop: "#c8d6a8",
      floorBottom: "#b3c48e",
      foodIcon: "🍞",
      waterIcon: "🪣",
      ballIcon: "🏐",
      roster: [
        { id: "villager-f", name: "Clara (F)", emoji: "🧑🏽‍🌾", sex: "F" },
        { id: "villager-m", name: "Rowan (M)", emoji: "🧑🏻", sex: "M" },
        { id: "villager-baby", name: "Sprout", emoji: "👶", sex: "F" },
      ],
    },
    fantasy: {
      label: "Fantasy",
      skyTop: "#efe9fa",
      floorTop: "#cfc3e6",
      floorBottom: "#baa9db",
      foodIcon: " berries",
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