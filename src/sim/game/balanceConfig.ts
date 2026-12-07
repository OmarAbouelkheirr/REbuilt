/**
 * Single source of truth for all gameplay pacing, harvesting, regrowth,
 * spawner cadences, and food survival balance constants (fixed 20 Hz ticks).
 */
export const BALANCE_CONFIG = {
  tickHz: 20,
  tickSeconds: 1 / 20,

  harvest: {
    // 20 ticks = 1.0 second. Workers are noticeably faster than the Hero.
    workerTicks: {
      cache: 36,
      tree: 44,
      rock: 52,
      scrapPile: 46,
      farm: 34,
    },
    heroTicks: {
      cache: 58,
      tree: 72,
      rock: 84,
      scrapPile: 74,
      farm: 52,
    },
    carryPerTrip: {
      scrap: 6,
      timber: 6,
      stone: 6,
      electronics: 3,
      food: 6,
    },
    treeYieldByScale: {
      largeThreshold: 1.38,
      largeTimber: 18,
      regularTimber: 12,
    },
    rockYieldByPart: {
      largeOutcrop: 30,
      mediumBoulder: 20,
      smallCluster: 12,
    },
    scrapPileYieldBySize: {
      small: { scrap: 14, electronicsChance: 0.12, electronicsAmount: 1 },
      medium: { scrap: 26, electronicsChance: 0.28, electronicsAmount: 2 },
      large: { scrap: 42, electronicsChance: 0.45, electronicsAmount: 3 },
    },
    chopHitPulseIntervalTicks: 14,
  },

  regrowth: {
    // Stage progression durations in ticks (base values modulated by region & seeded jitter)
    stumpToSaplingTicks: 26 * 20, // 26s
    saplingToYoungTicks: 32 * 20, // 32s
    youngToMatureTicks: 36 * 20, // 36s
    jitterFraction: 0.2,
    buildingClearanceRadius: 10, // Do not regrow right beside structures
    regionSpeedMultiplier: {
      'south-frontier': 1.45,
      'central-valley': 1.0,
      'old-city': 0.9,
      'industrial-basin': 0.8,
      'dry-gorge': 0.6,
      'north-plateau': 0.65,
      highlands: 0.75,
    },
  },

  spawners: {
    rock: {
      intervalTicks: 22 * 20, // Check every 22s
      spawnChancePerCheck: 0.65,
      maxGlobalActiveRocks: 210,
      minRockSpacing: 4.5,
      hubClearance: 18,
      buildingClearance: 7.5,
      regionWeights: {
        'industrial-basin': 4.0,
        'old-city': 2.6,
        'dry-gorge': 1.4,
        'north-plateau': 1.2,
        'south-frontier': 0.6,
        'central-valley': 0.4,
      },
    },
    scrapPile: {
      initialCountOldCity: 8,
      initialCountIndustrial: 8,
      intervalTicks: 28 * 20,
      spawnChancePerCheck: 0.6,
      maxGlobalActiveScrapPiles: 22,
      minSpacing: 7,
      hubClearance: 20,
      buildingClearance: 8,
      regionWeights: {
        'old-city': 3.2,
        'industrial-basin': 3.5,
      },
    },
  },

  food: {
    startingFood: 18,
    hubFoodCapacity: 40,
    granaryFoodCapacityBonus: 80,
    eatIntervalTicks: 10 * 20, // Every 10 seconds survivors eat
    foodPerPersonPerMeal: 1,
    farmGrowTicks: {
      plantedToGrowing: 16 * 20,
      growingToReady: 18 * 20,
    },
    farmReadyFoodYield: {
      base: 10,
      centralValleyBonus: 1.35,
      southFrontierBonus: 1.15,
      northPlateauPenalty: 0.7,
    },
    starvationGraceTicks: 30 * 20, // 30s hungry grace before a worker leaves (never kills!)
    minimumCrewCount: 1,
  },
} as const;
