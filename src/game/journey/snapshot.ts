/**
 * Read-only My Journey snapshot loader, economy snapshot, and evidence-based analytics.
 * Pure TypeScript: no React, no Three.js, no localStorage writes, no AI calls.
 */
import { normalizeProfile, type LearnerProfile } from '../assistant/profile';
import { pageOpen } from '../content/library';
import { CampaignDirector, LESSON_PROGRAMS, MISSIONS } from '../content/missions';
import {
  CART1_SHUFFLED,
  createCampaignWorld,
  MERIDIAN_SUPPLY_ROUTE,
  PROLOGUE_HAULER_CODE,
} from '../content/scenario';
import {
  WORK_ORDER_TEMPLATES,
  type WorkOrderTemplate,
} from '../content/workOrders';
import {
  OBJECTIVE_SPECS,
  type Concept,
  type HelpClass,
  type LearningPath,
} from '../learningPath';
import {
  ERROR_CATEGORIES,
  type ErrorCategory,
  type LearningJournal,
} from '../report/learningJournal';
import { BALANCE, BUILDING_DEFS, type BuildingType } from '../sim/defs';
import type { EntityRef, Program, Stock } from '../sim/types';
import type { GameWorld, SaveData } from '../sim/world';
import { buildTerrainOracle } from '../terrain';

export const JOURNEY_SAVE_KEY = 'reboot-save-v2-slot-1';

export interface StorageReader {
  getItem(key: string): string | null;
}

export interface RawEvidenceEntry {
  runs?: number;
  errors?: number;
  helped?: boolean;
  helpClass?: string;
  reused?: boolean;
  completed?: boolean;
}

export interface JourneySnapshotReady {
  status: 'ready';
  savedAt: number;
  rawLabel: string;
  saveVersion: number;
  world: GameWorld;
  director: CampaignDirector;
  rawEvidence: Record<string, RawEvidenceEntry>;
  machineWasRunning: Record<string, boolean>;
  savedProfile: LearnerProfile | null;
  hasFogData: boolean;
}

export type JourneySnapshot =
  | { status: 'empty' }
  | { status: 'corrupted'; reason: string }
  | JourneySnapshotReady;

const VALID_HELP_CLASSES = new Set<HelpClass>(['none', 'clarify', 'concept', 'name', 'solution']);

function normalizeCode(source: string): string {
  return source.replace(/\r\n/g, '\n').trim();
}

const STARTER_AND_PROLOGUE_SOURCES = new Set<string>([
  normalizeCode(PROLOGUE_HAULER_CODE),
  normalizeCode(CART1_SHUFFLED),
  normalizeCode(MERIDIAN_SUPPLY_ROUTE),
  ...Object.values(LESSON_PROGRAMS).map(normalizeCode),
]);

function hasExecutableLine(source: string): boolean {
  return source
    .split('\n')
    .some((line) => {
      const trimmed = line.trim();
      return trimmed.length > 0 && !trimmed.startsWith('#');
    });
}

/** True when a program/source looks player-authored (not empty, not a template, not prologue/starter). */
export function isPlayerAuthoredProgram(program: Program): boolean {
  if (program.isTemplate || program.readOnly) return false;
  return isPlayerAuthoredSource(program.source);
}

export function isPlayerAuthoredSource(source: string | undefined): boolean {
  if (!source) return false;
  const norm = normalizeCode(source);
  if (!norm || !hasExecutableLine(norm)) return false;
  if (STARTER_AND_PROLOGUE_SOURCES.has(norm)) return false;
  return true;
}

function defaultStorage(): StorageReader | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // storage unavailable
  }
  return null;
}

function extractRawEvidence(directorRaw: unknown): Record<string, RawEvidenceEntry> {
  if (!directorRaw || typeof directorRaw !== 'object') return {};
  const lp = (directorRaw as { learningPath?: unknown }).learningPath;
  if (!lp || typeof lp !== 'object') return {};
  const ev = (lp as { evidence?: unknown }).evidence;
  if (!ev || typeof ev !== 'object') return {};
  const out: Record<string, RawEvidenceEntry> = {};
  for (const [id, row] of Object.entries(ev as Record<string, unknown>)) {
    if (row && typeof row === 'object') {
      out[id] = { ...(row as RawEvidenceEntry) };
    }
  }
  return out;
}

function isValidSaveFile(parsed: unknown): parsed is {
  savedAt: number;
  label: string;
  data: SaveData;
  profile?: LearnerProfile;
} {
  if (!parsed || typeof parsed !== 'object') return false;
  const obj = parsed as Record<string, unknown>;
  if (!obj.data || typeof obj.data !== 'object') return false;
  const data = obj.data as Record<string, unknown>;
  if (!Array.isArray(data.buildings) || !Array.isArray(data.machines) || !Array.isArray(data.nodes)) {
    return false;
  }
  if (!data.hero || typeof data.hero !== 'object') return false;
  return true;
}

/**
 * Loads a frozen, read-only copy of the last local save without writing to storage,
 * starting machines, or ticking the simulation.
 */
export function loadJourneySaveSnapshot(reader?: StorageReader | null): JourneySnapshot {
  const store = reader === undefined ? defaultStorage() : reader;
  if (!store) return { status: 'empty' };

  let raw: string | null;
  try {
    raw = store.getItem(JOURNEY_SAVE_KEY);
  } catch {
    return { status: 'corrupted', reason: 'storage_unreadable' };
  }
  if (!raw) return { status: 'empty' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: 'corrupted', reason: 'invalid_json' };
  }

  if (!isValidSaveFile(parsed)) {
    return { status: 'corrupted', reason: 'invalid_schema' };
  }

  try {
    const data = parsed.data;
    const rawEvidence = extractRawEvidence(data.director);
    const machineWasRunning: Record<string, boolean> = {};
    for (const m of data.machines) {
      machineWasRunning[m.id] = Boolean(m.wasRunning);
    }

    // Clone SaveData with wasRunning=false so world.restore() never starts machine runtimes.
    const frozenData: SaveData = {
      ...data,
      machines: data.machines.map((m) => ({ ...m, wasRunning: false })),
    };

    const world = createCampaignWorld(buildTerrainOracle());
    const director = new CampaignDirector();
    world.director = director;
    world.restore(frozenData);

    // Guarantee frozen read-only world state with zero queued events or live dialogue.
    world.paused = true;
    world.events = [];
    world.dialogue = [];

    const hasFogData = Boolean(data.fog);
    if (!hasFogData || world.fog.every((cell) => cell === 255)) {
      // Saves made before the first tick still have an entirely opaque fog grid.
      // Seed only the initial visible areas in the preview, preserving explored saves.
      world.revealAt(-4, 4, 96);
      for (const b of world.buildings) world.revealAt(b.x, b.z, 28);
      for (const n of world.nodes) world.revealAt(n.x, n.z, 22);
      for (const m of world.machines) world.revealAt(m.x, m.z, 18);
      world.revealAt(world.hero.x, world.hero.z, 26);
      for (const poi of world.explorationSites) {
        if (poi.discovered) world.revealAt(poi.x, poi.z, 36);
      }
    }

    return {
      status: 'ready',
      savedAt: typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0,
      rawLabel: typeof parsed.label === 'string' ? parsed.label : '',
      saveVersion: data.version ?? 1,
      world,
      director,
      rawEvidence,
      machineWasRunning,
      savedProfile: parsed.profile ? normalizeProfile(parsed.profile) : null,
      hasFogData,
    };
  } catch {
    return { status: 'corrupted', reason: 'restore_failed' };
  }
}

// ───────────────────────────── Player Projects & Filtering ─────────────────────────────

export type JourneyFilter = 'all' | 'buildings' | 'machines' | 'projects';

export interface JourneyProjectItem {
  id: string;
  kind: 'building' | 'machine' | 'orders';
  buildingType?: BuildingType;
  ref: EntityRef | null;
  title: string;
  subtitle: string;
  programName: string;
  source: string;
  draftSource?: string;
  statusNote?: string;
}

/** Collects player-authored code items, excluding templates, read-only legacy scripts, and starter code. */
export function collectPlayerProjects(world: GameWorld): JourneyProjectItem[] {
  const items: JourneyProjectItem[] = [];

  for (const b of world.buildings) {
    const hasApplied = isPlayerAuthoredSource(b.codeSource);
    const hasDraft = isPlayerAuthoredSource(b.codeDraft);
    if (!hasApplied && !hasDraft) continue;
    const applied = b.codeSource?.trim() ?? '';
    const draft = b.codeDraft?.trim() ?? '';
    items.push({
      id: `building:${b.id}`,
      kind: 'building',
      buildingType: b.type,
      ref: { kind: 'building', id: b.id },
      title: b.name,
      subtitle: BUILDING_DEFS[b.type].label,
      programName: `${b.name}`,
      source: applied,
      draftSource: draft && draft !== applied ? b.codeDraft : undefined,
      statusNote: b.codeStatus,
    });
  }

  for (const m of world.machines) {
    if (!m.programId) continue;
    const prog = world.program(m.programId);
    if (!prog || !isPlayerAuthoredProgram(prog)) continue;
    items.push({
      id: `machine:${m.id}`,
      kind: 'machine',
      ref: { kind: 'machine', id: m.id },
      title: m.name,
      subtitle: prog.name,
      programName: prog.name,
      source: prog.source,
    });
  }

  if (isPlayerAuthoredSource(world.ordersSource)) {
    const nadia = world.scout();
    items.push({
      id: 'orders:nadia',
      kind: 'orders',
      ref: nadia ? { kind: 'settler', id: nadia.id } : null,
      title: nadia?.name ?? 'Nadia',
      subtitle: 'Orders',
      programName: 'Nadia Orders',
      source: world.ordersSource,
    });
  }

  return items;
}

export function isBuildingProject(world: GameWorld, buildingId: string): boolean {
  const b = world.building(buildingId);
  if (!b) return false;
  return isPlayerAuthoredSource(b.codeSource) || isPlayerAuthoredSource(b.codeDraft);
}

export function isMachineProject(world: GameWorld, machineId: string): boolean {
  const m = world.machine(machineId);
  if (!m?.programId) return false;
  const p = world.program(m.programId);
  return Boolean(p && isPlayerAuthoredProgram(p));
}

// ───────────────────────────── Snapshot Economy ─────────────────────────────

export interface StorageBuildingSnapshot {
  id: string;
  name: string;
  type: BuildingType;
  used: number;
  capacity: number;
  stock: Stock;
}

export interface JourneyEconomySnapshot {
  storage: {
    materials: number;
    supplies: number;
    repairKits: number;
    used: number;
    capacity: number;
    pct: number;
    buildings: StorageBuildingSnapshot[];
  };
  /** Strictly separated from building storage: raw deposits on the map. */
  rawNodes: {
    materials: number;
    supplies: number;
    nodeCount: number;
  };
  /** Strictly separated from building storage: cargo currently loaded on machines. */
  machineCargo: {
    materials: number;
    supplies: number;
    repairKits: number;
    total: number;
  };
  population: {
    settlers: number;
    workers: number;
    residents: number;
    housingCapacity: number;
    housingPct: number;
  };
  /** Computed using the exact same rules as world.updatePower(0) without ticking simulation. */
  power: {
    produced: number;
    demand: number;
    pct: number;
    shortfall: boolean;
    isDay: boolean;
    clockHours: number;
    batteryStored: number;
    batteryCap: number;
    batteryPct: number;
    hasBattery: boolean;
  };
  /**
   * Water demand is exact from the save. Full water output includes a worker bonus
   * that depends on live settler tasks (not persisted in SaveData), so worker bonus is deferred.
   */
  water: {
    demand: number;
    operationalPumps: number;
    poweredPumps: number;
    basePumpCapacity: number;
    workerBonusDeferred: boolean;
  };
}

export function buildJourneyEconomy(world: GameWorld): JourneyEconomySnapshot {
  const storageBuildings: StorageBuildingSnapshot[] = [];
  let materials = 0;
  let supplies = 0;
  let repairKits = 0;
  let capacity = 0;

  for (const b of world.buildings) {
    const cap = b.state === 'operational' ? BUILDING_DEFS[b.type].storage : 0;
    if (cap <= 0) continue;
    const used = b.stock.materials + b.stock.supplies + b.stock.repairKits;
    materials += b.stock.materials;
    supplies += b.stock.supplies;
    repairKits += b.stock.repairKits;
    capacity += cap;
    storageBuildings.push({
      id: b.id,
      name: b.name,
      type: b.type,
      used,
      capacity: cap,
      stock: { ...b.stock },
    });
  }

  const used = materials + supplies + repairKits;
  const pct = capacity > 0 ? Math.min(100, Math.round((used / capacity) * 100)) : 0;

  let rawMaterials = 0;
  let rawSupplies = 0;
  for (const n of world.nodes) {
    if (n.kind === 'materials') rawMaterials += Math.floor(n.amount);
    else if (n.kind === 'supplies') rawSupplies += Math.floor(n.amount);
  }

  const cargo: Stock = { materials: 0, supplies: 0, repairKits: 0 };
  for (const m of world.machines) {
    if (m.cargo > 0 && m.cargoKind) {
      cargo[m.cargoKind] += m.cargo;
    }
  }
  const cargoTotal = cargo.materials + cargo.supplies + cargo.repairKits;

  const settlers = world.settlers.length;
  const workers = world.settlers.filter((s) => s.canWork).length;
  const residents = settlers - workers;
  const housingCapacity = world.housingCapacity();
  const housingPct =
    housingCapacity > 0 ? Math.min(100, Math.round((settlers / housingCapacity) * 100)) : 0;

  const clockHours = world.clockHours;
  const isDay = clockHours >= BALANCE.solarDayStartHour && clockHours < BALANCE.solarDayEndHour;
  const pwrProduced = Math.round(world.power.produced);
  const pwrDemand = Math.round(world.power.demand);
  const pwrPct = pwrProduced > 0 ? Math.min(100, Math.round((pwrDemand / pwrProduced) * 100)) : pwrDemand > 0 ? 100 : 0;
  const batteryCap = Math.round(world.power.batteryCap);
  const batteryStored = Math.round(world.power.batteryStored);
  const batteryPct = batteryCap > 0 ? Math.min(100, Math.round((batteryStored / batteryCap) * 100)) : 0;

  const operationalFarms = world.buildings.filter((b) => b.type === 'farm' && b.state === 'operational').length;
  const operationalPumps = world.buildings.filter((b) => b.type === 'water' && b.state === 'operational');
  const poweredPumps = operationalPumps.filter((b) => b.powered).length;
  const waterDemand = settlers * BALANCE.waterDemandPerSettler + operationalFarms * BALANCE.waterDemandPerFarm;

  return {
    storage: {
      materials,
      supplies,
      repairKits,
      used,
      capacity,
      pct,
      buildings: storageBuildings,
    },
    rawNodes: {
      materials: rawMaterials,
      supplies: rawSupplies,
      nodeCount: world.nodes.length,
    },
    machineCargo: {
      ...cargo,
      total: cargoTotal,
    },
    population: {
      settlers,
      workers,
      residents,
      housingCapacity,
      housingPct,
    },
    power: {
      produced: pwrProduced,
      demand: pwrDemand,
      pct: pwrPct,
      shortfall: pwrDemand > pwrProduced,
      isDay,
      clockHours,
      batteryStored,
      batteryCap,
      batteryPct,
      hasBattery: batteryCap > 0,
    },
    water: {
      demand: waterDemand,
      operationalPumps: operationalPumps.length,
      poweredPumps,
      basePumpCapacity: poweredPumps * BALANCE.waterPumpBaseCapacity,
      workerBonusDeferred: poweredPumps > 0,
    },
  };
}

// ───────────────────────────── Evidence-Based Analytics & Parent Summary ─────────────────────────────

export interface JourneyChapterProgress {
  id: string;
  number: string;
  title: string;
  status: 'completed' | 'current' | 'upcoming';
  doneObjectives: number;
  totalObjectives: number;
  mandatoryRequestId: string | null;
  mandatoryRequestStatus: 'completed' | 'solved-preview' | 'none';
}

export interface JourneySkillEvidence {
  id: string;
  libraryEntryId: string;
  conceptKeys: Concept[];
  teachChapter: string;
  saveChapters: string[];
  journalChapters: string[];
  completedObjectiveIds: string[];
  status: 'recorded' | 'reapplied' | 'not_yet';
  canReviewLibrary: boolean;
}

export interface JourneyAchievementEvidence {
  id: string;
  objectiveId: string;
  chapter: string;
  concept: Concept;
  helpClass: HelpClass | 'unclassified';
  runs: number;
  reused: boolean;
}

export interface JourneyErrorBar {
  category: ErrorCategory;
  count: number;
  isResourceBottleneck: boolean;
  reviewLibraryId: string;
  canReviewLibrary: boolean;
}

export interface JourneyHelpBucket {
  key: HelpClass;
  count: number;
  pct: number | null;
}

export interface JourneyHelpSummary {
  classifiedTotal: number;
  unclassifiedCount: number;
  showPercent: boolean;
  buckets: JourneyHelpBucket[];
  /** Device Learning Journal counters — explicitly separate from completed objective helpClass. */
  journalHubQuestions: number | null;
  journalManualHints: number | null;
}

export interface JourneySolvedRequest {
  id: string;
  chapter: string;
  mandatory: boolean;
  speaker: WorkOrderTemplate['speaker'];
  buildingType: BuildingType;
  concept: WorkOrderTemplate['concept'];
  status: 'solved-preview' | 'completed';
  promptAr: string;
  promptEn: string;
  realWorldAr: string;
  realWorldEn: string;
}

export interface JourneyEvidencePointer {
  id: string;
  kind: 'mission' | 'code' | 'concept' | 'request';
  labelKey: string;
  labelVars?: Record<string, string | number>;
  /** Distinguishes saved current code from previously recorded mission completion. */
  sourceTag: 'recorded_completion' | 'current_code' | 'library_concept' | 'solved_request';
  targetId: string;
  entityRef?: EntityRef | null;
}

export interface JourneyAnalytics {
  saveSource: {
    savedAt: number;
    saveVersion: number;
    freePlay: boolean;
    currentChapterNumber: string | null;
    completedChaptersCount: number;
    totalChapters: number;
    previewOnlyRequestsCount: number;
    completedRequestsCount: number;
  };
  journalSource: {
    hasData: boolean;
    firstPlayedAt: number;
    lastPlayedAt: number;
    totalPlaySeconds: number;
    olderThanSave: boolean;
  };
  chapters: JourneyChapterProgress[];
  skills: JourneySkillEvidence[];
  achievements: JourneyAchievementEvidence[];
  projects: JourneyProjectItem[];
  errorBars: JourneyErrorBar[];
  totalRecordedErrors: number;
  helpSummary: JourneyHelpSummary;
  solvedRequests: JourneySolvedRequest[];
  parentEvidencePointers: JourneyEvidencePointer[];
}

interface SkillCatalogRow {
  id: string;
  libraryEntryId: string;
  journalConcept: string;
  specConcepts: Concept[];
  teachChapter: string;
}

const JOURNEY_SKILLS: readonly SkillCatalogRow[] = [
  {
    id: 'sequence',
    libraryEntryId: 'sequence',
    journalConcept: 'sequence',
    specConcepts: ['sequence'],
    teachChapter: '2',
  },
  {
    id: 'loops',
    libraryEntryId: 'loops',
    journalConcept: 'loops',
    specConcepts: ['loop'],
    teachChapter: '3',
  },
  {
    id: 'variables',
    libraryEntryId: 'variables',
    journalConcept: 'variables',
    specConcepts: ['variable'],
    teachChapter: '3',
  },
  {
    id: 'conditionals',
    libraryEntryId: 'conditionals',
    journalConcept: 'conditionals',
    specConcepts: ['condition'],
    teachChapter: '3',
  },
  {
    id: 'building-code',
    libraryEntryId: 'building-code',
    journalConcept: 'building-code',
    specConcepts: [],
    teachChapter: '5',
  },
  {
    id: 'functions',
    libraryEntryId: 'functions',
    journalConcept: 'functions',
    specConcepts: ['function'],
    teachChapter: '5',
  },
  {
    id: 'lists',
    libraryEntryId: 'lists',
    journalConcept: 'lists',
    specConcepts: ['list'],
    teachChapter: '6',
  },
  {
    id: 'errors',
    libraryEntryId: 'errors',
    journalConcept: 'errors',
    specConcepts: ['error'],
    teachChapter: '7',
  },
  {
    id: 'encoding',
    libraryEntryId: 'encoding',
    journalConcept: 'encoding',
    specConcepts: ['encoding'],
    teachChapter: '8',
  },
  {
    id: 'delegation',
    libraryEntryId: 'delegation',
    journalConcept: 'delegation',
    specConcepts: ['delegation'],
    teachChapter: '9',
  },
];

const ERROR_TO_LIBRARY: Record<ErrorCategory, string> = {
  indentation: 'loops',
  syntax: 'text-code',
  unknown_place: 'commands',
  storage_full: 'storage-full',
  runtime: 'errors',
};

const HELP_CLASSES_ORDER: readonly HelpClass[] = ['none', 'clarify', 'concept', 'name', 'solution'];

function chapterOrderIndex(id: string): number {
  const idx = MISSIONS.findIndex((m) => m.id === id);
  return idx >= 0 ? idx : 99;
}

export function buildSolvedRequests(world: GameWorld): JourneySolvedRequest[] {
  const out: JourneySolvedRequest[] = [];
  for (const tpl of WORK_ORDER_TEMPLATES) {
    const completed = world.workOrders.isCompleted(tpl.id);
    const solved = world.workOrders.isSolved(tpl.id);
    if (!completed && !solved) continue;
    out.push({
      id: tpl.id,
      chapter: tpl.chapter,
      mandatory: tpl.mandatory,
      speaker: tpl.speaker,
      buildingType: tpl.building,
      concept: tpl.concept,
      status: completed ? 'completed' : 'solved-preview',
      promptAr: tpl.fallback.adult.ar,
      promptEn: tpl.fallback.adult.en,
      realWorldAr: tpl.realWorld.ar,
      realWorldEn: tpl.realWorld.en,
    });
  }
  return out;
}

/**
 * Pure analytics builder combining read-only save data and device journal
 * while keeping both sources explicitly separated and never making network/AI calls.
 */
export function buildJourneyAnalytics(
  snapshot: JourneySnapshotReady,
  journal: LearningJournal,
): JourneyAnalytics {
  const { world, director, rawEvidence, savedAt, saveVersion } = snapshot;
  const freePlay = director.s.phase === 'free';
  const currentIdx = freePlay ? MISSIONS.length : Math.max(0, director.s.missionIndex);

  const chapters: JourneyChapterProgress[] = MISSIONS.map((m, idx) => {
    const status: JourneyChapterProgress['status'] =
      freePlay || idx < currentIdx ? 'completed' : idx === currentIdx ? 'current' : 'upcoming';
    const doneObjectives =
      status === 'completed'
        ? m.objectives.length
        : status === 'current'
          ? m.objectives.filter((o) => director.s.done.includes(o.id)).length
          : 0;
    const mandatoryReq = m.objectives.find((o) => o.id.startsWith('request-'));
    const reqId = mandatoryReq ? mandatoryReq.id.slice('request-'.length) : null;
    const reqStatus: JourneyChapterProgress['mandatoryRequestStatus'] =
      reqId && world.workOrders.isCompleted(reqId)
        ? 'completed'
        : reqId && world.workOrders.isSolved(reqId)
          ? 'solved-preview'
          : 'none';
    return {
      id: m.id,
      number: m.number,
      title: m.title,
      status,
      doneObjectives,
      totalObjectives: m.objectives.length,
      mandatoryRequestId: reqId,
      mandatoryRequestStatus: reqStatus,
    };
  });

  const completedChaptersCount = chapters.filter((c) => c.status === 'completed').length;
  const currentChapterNumber = freePlay ? null : (MISSIONS[currentIdx]?.number ?? null);

  const solvedRequests = buildSolvedRequests(world);
  const completedRequestsCount = solvedRequests.filter((r) => r.status === 'completed').length;
  const previewOnlyRequestsCount = solvedRequests.filter((r) => r.status === 'solved-preview').length;

  const lp: LearningPath = director.s.learningPath;

  // Build skills evidence strictly distinguishing Save evidence vs Device Journal usage.
  const skills: JourneySkillEvidence[] = JOURNEY_SKILLS.map((def) => {
    const saveChaptersSet = new Set<string>();
    const completedObjIds: string[] = [];

    for (const spec of OBJECTIVE_SPECS) {
      if (!def.specConcepts.includes(spec.concept)) continue;
      const ev = lp.evidence[spec.id];
      if (ev?.completed && ev.runs > 0) {
        completedObjIds.push(spec.id);
        saveChaptersSet.add(spec.chapter);
      }
    }
    // Chapter selection seeds flags without a player attempt. Only use recorded evidence.
    const journalUsage = journal.conceptUsage[def.journalConcept];
    const journalChapters = (journalUsage?.usedInChapters ?? []).filter((ch) =>
      MISSIONS.some((m) => m.id === ch),
    );

    const saveChapters = [...saveChaptersSet].sort((a, b) => chapterOrderIndex(a) - chapterOrderIndex(b));
    const teachIdx = chapterOrderIndex(def.teachChapter);
    const hasLaterChapter =
      saveChapters.some((ch) => chapterOrderIndex(ch) > teachIdx) ||
      journalChapters.some((ch) => chapterOrderIndex(ch) > teachIdx);

    const hasAnyEvidence = saveChapters.length > 0 || journalChapters.length > 0 || completedObjIds.length > 0;

    return {
      id: def.id,
      libraryEntryId: def.libraryEntryId,
      conceptKeys: def.specConcepts,
      teachChapter: def.teachChapter,
      saveChapters,
      journalChapters,
      completedObjectiveIds: completedObjIds,
      status: !hasAnyEvidence ? 'not_yet' : hasLaterChapter ? 'reapplied' : 'recorded',
      canReviewLibrary: pageOpen(world, def.libraryEntryId),
    };
  });

  // Help summary & completed programming achievements from Save's learningPath.evidence
  const counts: Record<HelpClass, number> = {
    none: 0,
    clarify: 0,
    concept: 0,
    name: 0,
    solution: 0,
  };
  let classifiedTotal = 0;
  let unclassifiedCount = 0;
  const achievements: JourneyAchievementEvidence[] = [];

  for (const spec of OBJECTIVE_SPECS) {
    const ev = lp.evidence[spec.id];
    if (!ev?.completed || ev.runs <= 0) continue;
    const rawRow = rawEvidence[spec.id];
    const rawCls = rawRow?.helpClass;
    const isClassified = typeof rawCls === 'string' && VALID_HELP_CLASSES.has(rawCls as HelpClass);
    if (isClassified) {
      const cls = rawCls as HelpClass;
      counts[cls] += 1;
      classifiedTotal += 1;
      achievements.push({
        id: `ach:${spec.id}`,
        objectiveId: spec.id,
        chapter: spec.chapter,
        concept: spec.concept,
        helpClass: cls,
        runs: ev.runs,
        reused: Boolean(ev.reused),
      });
    } else {
      unclassifiedCount += 1;
      achievements.push({
        id: `ach:${spec.id}`,
        objectiveId: spec.id,
        chapter: spec.chapter,
        concept: spec.concept,
        helpClass: 'unclassified',
        runs: ev.runs,
        reused: Boolean(ev.reused),
      });
    }
  }

  const showPercent = classifiedTotal >= 3;
  const buckets: JourneyHelpBucket[] = HELP_CLASSES_ORDER.map((key) => ({
    key,
    count: counts[key],
    pct: showPercent ? Math.round((counts[key] / classifiedTotal) * 100) : null,
  }));

  // Device Learning Journal metadata & separate counters
  const journalChaptersList = Object.values(journal.chapters);
  const totalRecordedErrors = ERROR_CATEGORIES.reduce(
    (sum, cat) => sum + (journal.errorStats.byCategory[cat] ?? 0),
    0,
  );
  const hasJournalData =
    journal.firstPlayedAt > 0 ||
    journal.totalPlaySeconds > 0 ||
    journalChaptersList.length > 0 ||
    totalRecordedErrors > 0;

  const journalHubQuestions = hasJournalData
    ? journalChaptersList.reduce((sum, ch) => sum + ch.assistantQuestions, 0)
    : null;
  const journalManualHints = hasJournalData
    ? journalChaptersList.reduce((sum, ch) => sum + ch.hintsUsed, 0)
    : null;

  const olderThanSave = Boolean(
    hasJournalData &&
      savedAt > 0 &&
      journal.firstPlayedAt > 0 &&
      journal.firstPlayedAt < savedAt - 60_000,
  );

  const errorBars: JourneyErrorBar[] = ERROR_CATEGORIES.map((category) => {
    const reviewLibraryId = ERROR_TO_LIBRARY[category];
    return {
      category,
      count: journal.errorStats.byCategory[category] ?? 0,
      isResourceBottleneck: category === 'storage_full',
      reviewLibraryId,
      canReviewLibrary: pageOpen(world, reviewLibraryId),
    };
  })
    .filter((bar) => bar.count > 0)
    .sort((a, b) => b.count - a.count);

  const projects = collectPlayerProjects(world);

  // Build Parent Summary evidence pointers ("View Evidence")
  const parentEvidencePointers: JourneyEvidencePointer[] = [];

  if (achievements.length > 0) {
    const latest = achievements[achievements.length - 1];
    parentEvidencePointers.push({
      id: `ptr-mission-${latest.objectiveId}`,
      kind: 'mission',
      labelKey: 'journey.parent.ptrMission',
      labelVars: { chapter: latest.chapter },
      sourceTag: 'recorded_completion',
      targetId: latest.objectiveId,
    });
  }

  if (projects.length > 0) {
    const firstProj = projects[0];
    parentEvidencePointers.push({
      id: `ptr-code-${firstProj.id}`,
      kind: 'code',
      labelKey: 'journey.parent.ptrCode',
      labelVars: { name: firstProj.title },
      sourceTag: 'current_code',
      targetId: firstProj.id,
      entityRef: firstProj.ref,
    });
  }

  const reviewableSkill =
    skills.find((s) => s.status === 'reapplied' && s.canReviewLibrary) ??
    skills.find((s) => s.status === 'recorded' && s.canReviewLibrary);
  if (reviewableSkill) {
    parentEvidencePointers.push({
      id: `ptr-concept-${reviewableSkill.id}`,
      kind: 'concept',
      labelKey: 'journey.parent.ptrConcept',
      sourceTag: 'library_concept',
      targetId: reviewableSkill.libraryEntryId,
    });
  }

  if (solvedRequests.length > 0) {
    const req = solvedRequests[solvedRequests.length - 1];
    parentEvidencePointers.push({
      id: `ptr-req-${req.id}`,
      kind: 'request',
      labelKey: 'journey.parent.ptrRequest',
      labelVars: { chapter: req.chapter },
      sourceTag: 'solved_request',
      targetId: req.id,
    });
  }

  return {
    saveSource: {
      savedAt,
      saveVersion,
      freePlay,
      currentChapterNumber,
      completedChaptersCount,
      totalChapters: MISSIONS.length,
      previewOnlyRequestsCount,
      completedRequestsCount,
    },
    journalSource: {
      hasData: hasJournalData,
      firstPlayedAt: journal.firstPlayedAt,
      lastPlayedAt: journal.lastPlayedAt,
      totalPlaySeconds: journal.totalPlaySeconds,
      olderThanSave,
    },
    chapters,
    skills,
    achievements,
    projects,
    errorBars,
    totalRecordedErrors,
    helpSummary: {
      classifiedTotal,
      unclassifiedCount,
      showPercent,
      buckets,
      journalHubQuestions,
      journalManualHints,
    },
    solvedRequests,
    parentEvidencePointers,
  };
}
