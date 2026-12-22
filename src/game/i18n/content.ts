import type { LibraryCategory } from '../content/library';
import type { ChapterId } from '../session';
import { BUILDING_DEFS, PROFESSION_META, RESOURCE_LABEL, type BuildingType } from '../sim/defs';
import type { MachineState, Profession } from '../sim/types';
import type { ResourceKind } from '../../script/ast';
import { translatePlaceToArabic } from '../../script';
import { ageToneKey, getAgeBand, getLocale, hasTranslation, t, tAge } from './index';

export function missionAct(missionId: string, fallback: string): string {
  return t(`mission.${missionId}.act`, undefined, fallback);
}

export function missionTitle(missionId: string, fallback: string): string {
  return t(`mission.${missionId}.title`, undefined, fallback);
}

export function missionPitch(missionId: string, fallback: string): string {
  return tAge(`mission.${missionId}.pitch`, undefined, fallback);
}

export function missionBriefProblem(missionId: string, fallback: string): string {
  return tAge(`mission.${missionId}.brief.problem`, undefined, fallback);
}

export function missionBriefGoal(missionId: string, fallback: string): string {
  return tAge(`mission.${missionId}.brief.goal`, undefined, fallback);
}

export function missionBriefLearn(missionId: string, fallback: string): string {
  return tAge(`mission.${missionId}.brief.learn`, undefined, fallback);
}

export function missionIntroText(missionId: string, index: number, fallback: string): string {
  return tAge(`mission.${missionId}.intro.${index}`, undefined, fallback);
}

export function missionOutroText(missionId: string, index: number, fallback: string): string {
  return tAge(`mission.${missionId}.outro.${index}`, undefined, fallback);
}

export function objectiveText(objectiveId: string, fallback: string): string {
  return tAge(`mission.obj.${objectiveId}.text`, undefined, fallback);
}

export function objectiveHowTo(objectiveId: string, fallback: string): string {
  if (!fallback) return '';
  const howToKey = `mission.obj.${objectiveId}.howTo`;
  const band = getAgeBand();
  if (band && hasTranslation(ageToneKey(howToKey, band))) {
    return tAge(howToKey, undefined, fallback, band);
  }
  if (hasTranslation(howToKey)) return t(howToKey, undefined, fallback);
  return tAge(`mission.obj.${objectiveId}.hint.0`, undefined, fallback, band);
}

export function objectiveHint(objectiveId: string, index: number, fallback: string): string {
  return tAge(`mission.obj.${objectiveId}.hint.${index}`, undefined, fallback);
}

export function objectiveActionLabel(objectiveId: string, fallback: string): string {
  return t(`mission.obj.${objectiveId}.actionLabel`, undefined, fallback);
}

export function requestTitle(requestId: string, fallback: string): string {
  return tAge(`request.${requestId}.title`, undefined, fallback);
}

export function requestText(requestId: string, fallback: string): string {
  return tAge(`request.${requestId}.text`, undefined, fallback);
}

export function requestReward(requestId: string, fallback: string): string {
  return t(`request.${requestId}.reward`, undefined, fallback);
}

export function libraryCategoryLabel(category: LibraryCategory, fallback: string): string {
  return t(`library.category.${category}`, undefined, fallback);
}

export function libraryTitle(entryId: string, fallback: string): string {
  return t(`library.${entryId}.title`, undefined, fallback);
}

export function librarySummary(entryId: string, fallback: string): string {
  return t(`library.${entryId}.summary`, undefined, fallback);
}

export function libraryWhen(entryId: string, fallback: string): string {
  return t(`library.${entryId}.when`, undefined, fallback);
}

export function librarySource(entryId: string, fallback: string): string {
  return t(`library.${entryId}.source`, undefined, fallback);
}

export function libraryBody(entryId: string, index: number, fallback: string): string {
  return t(`library.${entryId}.body.${index}`, undefined, fallback);
}

export function libraryExampleLabel(entryId: string, index: number, fallback: string): string {
  return t(`library.${entryId}.ex.${index}`, undefined, fallback);
}

export function libraryMistake(entryId: string, index: number, fallback: string): string {
  return t(`library.${entryId}.mistake.${index}`, undefined, fallback);
}

export function libraryMoreTitle(entryId: string, fallback: string): string {
  return t(`library.${entryId}.more.title`, undefined, fallback);
}

export function libraryMoreBody(entryId: string, index: number, fallback: string): string {
  return t(`library.${entryId}.more.body.${index}`, undefined, fallback);
}

export function libraryMoreExampleLabel(entryId: string, index: number, fallback: string): string {
  return t(`library.${entryId}.more.ex.${index}`, undefined, fallback);
}

export function campBuildingIfStopped(type: BuildingType, fallback: string): string {
  return t(`campPage.${type}.ifStopped`, undefined, fallback);
}

export function secondExampleLabel(entryId: string, fallback: string): string {
  return t(`codeExplainer.second.${entryId}.label`, undefined, fallback);
}

export function buildOnFromLabel(entryId: string, fallback: string): string {
  return t(`codeExplainer.buildOn.${entryId}.fromLabel`, undefined, fallback);
}

export function buildOnTip(entryId: string, fallback: string): string {
  return t(`codeExplainer.buildOn.${entryId}.tip`, undefined, fallback);
}

export function buildOnWatchOut(entryId: string, fallback: string): string {
  return t(`codeExplainer.buildOn.${entryId}.watchOut`, undefined, fallback);
}

export function chapterPresetLabel(id: ChapterId, fallback: string): string {
  return t(`chapterPreset.${id}.label`, undefined, fallback);
}

export function chapterPresetDesc(id: ChapterId, fallback: string): string {
  return t(`chapterPreset.${id}.desc`, undefined, fallback);
}

export function resourceLabel(kind: ResourceKind): string {
  return t(`resource.${kind}`, undefined, RESOURCE_LABEL[kind]);
}

export function buildingTypeLabel(type: BuildingType): string {
  return t(`building.${type}.label`, undefined, BUILDING_DEFS[type].label);
}

export function buildingIoInputs(type: BuildingType): string {
  return t(`building.${type}.io.inputs`, undefined, BUILDING_DEFS[type].io.inputs);
}

export function buildingIoProcess(type: BuildingType): string {
  return t(`building.${type}.io.process`, undefined, BUILDING_DEFS[type].io.process);
}

export function buildingIoOutputs(type: BuildingType): string {
  return t(`building.${type}.io.outputs`, undefined, BUILDING_DEFS[type].io.outputs);
}

export function buildingIoRouteTo(type: BuildingType): string {
  return t(`building.${type}.io.routeTo`, undefined, BUILDING_DEFS[type].io.routeTo);
}

export function professionLabel(p: Profession): string {
  return t(`profession.${p}.label`, undefined, PROFESSION_META[p].label);
}

export function professionRoleDesc(p: Profession): string {
  return t(`profession.${p}.roleDesc`, undefined, PROFESSION_META[p].roleDesc);
}

export function machineStateLower(state: MachineState): string {
  if (getLocale() === 'en') return state;
  return t(`sim.machineState.${state}`, undefined, state);
}

const DEFAULT_MACHINE_NAMES_AR: Record<string, string> = {
  Hauler: 'الناقلة',
  'Cart-1': 'العربة 1',
  'Cart-2': 'العربة 2',
};

const DEFAULT_PROGRAM_NAMES_AR: Record<string, string> = {
  'Cart-1 program': 'برنامج العربة 1',
  'Cart-2 program': 'برنامج العربة 2',
  'Hub route': 'مسار المركز',
  'MERIDIAN route R-7': 'مسار MERIDIAN R-7',
};

const SETTLER_NAMES_AR: Record<string, string> = {
  Ilyas: 'إلياس',
  June: 'جون',
  Sami: 'سامي',
  Noor: 'نور',
  Petra: 'بترا',
  Odin: 'أودين',
  Lena: 'لينا',
  Karim: 'كريم',
  Hana: 'هنا',
  Bo: 'بو',
  Yara: 'يارا',
  Felix: 'فيليكس',
  Amira: 'أميرة',
  Tomas: 'توماس',
  Nadia: 'نادية',
  Jules: 'جولز',
};

const FEMALE_SETTLER_NAMES = new Set([
  'Mara',
  'Ruth',
  'Nadia',
  'June',
  'Noor',
  'Petra',
  'Lena',
  'Hana',
  'Yara',
  'Amira',
]);

/**
 * Localizes default machine names ("Hauler", "Cart-1", "Cart-2") for Arabic UI display
 * while preserving English, custom player names, code identifiers, and saved program names.
 */
export function displayMachineName(name: string): string {
  if (getLocale() === 'en') return name;
  return DEFAULT_MACHINE_NAMES_AR[name] ?? name;
}

/** Localizes default built-in program names in Arabic UI while keeping underlying save keys stable. */
export function displayProgramName(name: string): string {
  if (getLocale() === 'en') return name;
  return DEFAULT_PROGRAM_NAMES_AR[name] ?? name;
}

/** Localizes known valley newcomer & story settler names in Arabic UI while preserving English & custom names. */
export function displaySettlerName(name: string): string {
  if (getLocale() === 'en') return name;
  return SETTLER_NAMES_AR[name] ?? name;
}

/** Returns true when a settler should take feminine Arabic grammatical forms in UI status strings. */
export function isFeminineSettler(s: { name: string; role?: string; model?: string }): boolean {
  if (s.role === 'mara' || s.role === 'ruth') return true;
  if (FEMALE_SETTLER_NAMES.has(s.name)) return true;
  return Boolean(s.model && s.model.includes('female'));
}

/** Gender-aware Arabic translation for settler status strings (keeps English untouched). */
export function translateSettlerStatus(
  status: string,
  settler: { name: string; role?: string; model?: string },
): string {
  if (getLocale() === 'en' || !status) return status;
  if (!isFeminineSettler(settler)) return translateSimText(status);
  if (status === 'Settling in') return 'بتستقر في المخيم';
  if (status === 'Resident') return 'ساكنة';
  if (status === 'Resident (hungry)') return 'ساكنة (جعانة)';
  if (status === 'Arriving') return 'داخلة المخيم';
  if (status === 'Resting') return 'بترتاح';
  const waitMatch = status.match(/^Waiting \((worker|engineer|farmer|scout|mechanic)\)$/);
  if (waitMatch) return `مستنية (${professionLabel(waitMatch[1] as Profession)})`;
  const workMatch = status.match(/^Working at the (.+)$/);
  if (workMatch) return `شغالة في ${translateBuildingLabelText(workMatch[1])}`;
  return translateSimText(status);
}

const FEMININE_BUILDING_TYPES = new Set<BuildingType>(['water', 'farm', 'workshop', 'solar']);

/** Formats a repaired-entity toast with natural Arabic entity name and grammatical verb gender. */
export function formatRepairedToast(label: string): string {
  if (getLocale() === 'en') {
    return t('events.repaired', { label }, '{label} repaired');
  }
  const bType = BUILDING_LABEL_TO_TYPE.get(label);
  if (bType) {
    const localized = buildingTypeLabel(bType);
    return FEMININE_BUILDING_TYPES.has(bType)
      ? t('events.repairedFem', { label: localized }, '{label} repaired')
      : t('events.repaired', { label: localized }, '{label} repaired');
  }
  if (DEFAULT_MACHINE_NAMES_AR[label]) {
    return t('events.repairedFem', { label: DEFAULT_MACHINE_NAMES_AR[label] }, '{label} repaired');
  }
  return t('events.repaired', { label }, '{label} repaired');
}

/** Formats building footprint dimensions (e.g. "8×8m" in EN, "8 × 8 متر" with LTR numbers in AR). */
export function formatDimensions(w: number, d: number): string {
  if (getLocale() === 'en') return `${w}×${d}m`;
  return `\u2066${w} × ${d}\u2069 ${t('common.meters', undefined, 'm')}`;
}

function translateTargetName(target: string): string {
  const bType = BUILDING_LABEL_TO_TYPE.get(target);
  if (bType) return buildingTypeLabel(bType);
  if (DEFAULT_MACHINE_NAMES_AR[target]) return DEFAULT_MACHINE_NAMES_AR[target];
  const arPlace = translatePlaceToArabic(target);
  return arPlace !== target ? arPlace : target;
}

const BUILDING_LABEL_TO_TYPE = new Map<string, BuildingType>(
  (Object.keys(BUILDING_DEFS) as BuildingType[]).map((type) => [BUILDING_DEFS[type].label, type]),
);

function translateBuildingLabelText(label: string): string {
  const bType = BUILDING_LABEL_TO_TYPE.get(label);
  return bType ? buildingTypeLabel(bType) : label;
}

const SIM_EXACT_KEYS: Record<string, string> = {
  Ready: 'sim.status.ready',
  Walking: 'sim.status.walking',
  'Driving Scout SUV': 'sim.status.drivingSuv',
  'Driving Scout Buggy': 'sim.status.drivingSuv',
  'Driving Scout 4×4': 'sim.status.drivingSuv',
  'Heading to Scout SUV': 'sim.status.headingToSuv',
  'Heading to Scout Buggy': 'sim.status.headingToSuv',
  'Carrying salvage': 'sim.status.carryingSalvage',
  'Waiting for Materials': 'sim.status.waitingMaterials',
  Arriving: 'sim.status.arriving',
  'Settling in': 'sim.status.settlingIn',
  Resting: 'sim.status.resting',
  Resident: 'sim.status.resident',
  'Resident (hungry)': 'sim.status.residentHungry',
  'No room to store it': 'sim.status.noRoom',
  'Hauling Food from Farm': 'sim.status.haulingFoodFromFarm',
  'Hauling Repair Kit': 'sim.status.haulingRepairKit',
  'Carrying Materials to site': 'sim.status.carryingMaterialsToSite',
  'Carrying Materials to Workshop': 'sim.status.carryingMaterialsToWorkshop',
  'Fetching Materials': 'sim.status.fetchingMaterials',
  'Site needs Materials': 'sim.status.siteNeedsMaterials',
  'Back at camp': 'sim.status.backAtCamp',
  'Heading home': 'sim.status.headingHome',
  'Stopped: Food ran out!': 'sim.skip.foodRanOut',
  "Can't find a way there.": 'sim.blocked.noPath',
  'Your hands are full. Deliver what you carry first.': 'sim.blocked.handsFull',
  'You are carrying as much as you can.': 'sim.blocked.maxCarry',
  'Building not found.': 'sim.place.notFound',
  'Core valley landmarks cannot be renamed.': 'sim.place.cannotRenameLandmark',
  'Name must be at least 2 letters/numbers.': 'sim.place.nameTooShort',
  'Keep building names under 24 characters.': 'sim.place.nameTooLong',
  'The ground here is too steep, on a road, or blocked by terrain.': 'sim.place.badGround',
  'Fixed valley landmarks cannot be moved.': 'sim.place.cannotMoveLandmark',
  'No orders: the Workshop makes nothing. Add "craft repair kit".': 'sim.bcode.workshopNoOrders',
};

/** Translates simulation-produced status/reason strings at render time while leaving sim English untouched. */
export function translateSimText(text: string): string {
  if (getLocale() === 'en' || !text) return text;
  const exactKey = SIM_EXACT_KEYS[text];
  if (exactKey) return t(exactKey, undefined, text);

  let m: RegExpMatchArray | null;
  if ((m = text.match(/^Going to (.+)$/))) {
    return t('sim.status.goingTo', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^Delivering to (.+)$/))) {
    return t('sim.status.deliveringTo', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^Fixing the (.+)$/))) {
    return t('sim.status.fixing', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^Building (.+) \(hungry · slow\)$/))) {
    return t('sim.status.buildingHungry', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^Building the (.+)$/)) || (m = text.match(/^Building (.+)$/))) {
    return t('sim.status.building', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^Helping build (.+)$/))) {
    return t('sim.status.helpingBuild', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^Going to build the (.+)$/))) {
    return t('sim.status.goingToBuild', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^Repairing (.+)$/))) {
    return t('sim.status.repairing', { target: displayMachineName(m[1]) }, text);
  }
  if ((m = text.match(/^Chasing (.+)$/))) {
    return t('sim.status.chasing', { target: displayMachineName(m[1]) }, text);
  }
  if ((m = text.match(/^Carrying to (.+)$/))) {
    return t('sim.status.carryingTo', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^Carrying Materials to the (.+) site$/))) {
    return t('sim.status.carryingMaterialsToBuildingSite', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^Carrying (materials|supplies|repairKits) to the (.+)$/))) {
    return t(
      'sim.status.carryingResourceTo',
      { resource: resourceLabel(m[1] as ResourceKind), target: translateTargetName(m[2]) },
      text,
    );
  }
  if ((m = text.match(/^Hauling (materials|supplies|repairKits) to (.+)$/))) {
    return t(
      'sim.status.haulingResourceTo',
      { resource: resourceLabel(m[1] as ResourceKind), target: translateTargetName(m[2]) },
      text,
    );
  }
  if ((m = text.match(/^Working at the (.+)$/))) {
    return t('sim.status.workingAt', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^Waiting for power at the (.+)$/))) {
    return t('sim.status.waitingPowerAt', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^Gathering (.+)$/))) {
    return t('sim.status.gathering', { target: m[1] }, text);
  }
  if ((m = text.match(/^Salvaging at the (.+)$/))) {
    return t('sim.status.salvagingAt', { target: m[1] }, text);
  }
  if ((m = text.match(/^Waiting \((worker|engineer|farmer|scout|mechanic)\)$/))) {
    return t('sim.status.waitingProf', { prof: professionLabel(m[1] as Profession) }, text);
  }
  if ((m = text.match(/^Exploring: (.+) \(driving\)$/))) {
    return t('sim.status.exploringDriving', { site: m[1] }, text);
  }
  if ((m = text.match(/^Exploring: (.+)$/))) {
    return t('sim.status.exploring', { site: m[1] }, text);
  }
  if ((m = text.match(/^Searching the (.+)$/))) {
    return t('sim.status.searching', { site: m[1] }, text);
  }
  if ((m = text.match(/^The (.+) is empty\.$/))) {
    return t('sim.blocked.pileEmpty', { target: m[1] }, text);
  }
  if ((m = text.match(/^(.+) can't take that\.$/))) {
    return t('sim.blocked.cantTake', { target: translateBuildingLabelText(m[1]) }, text);
  }
  if ((m = text.match(/^(.+) needs (\d+) Repair Kit\. A Workshop makes them\.$/))) {
    return t('sim.blocked.needsRepairKit', { name: m[1], count: m[2] }, text);
  }
  if ((m = text.match(/^(.+) needs (\d+) Materials to repair\. Gather some from a scrap pile\.$/))) {
    return t('sim.blocked.needsRepairMat', { name: m[1], count: m[2] }, text);
  }
  if ((m = text.match(/^Carry (\d+) Materials from the scrap pile to the (.+) first\.$/))) {
    return t('sim.blocked.carryFirst', { count: m[1], target: translateBuildingLabelText(m[2]) }, text);
  }
  if ((m = text.match(/^Fixing the (.+) takes (\d+) Materials\. Gather some from a scrap pile\.$/))) {
    return t('sim.blocked.fixTakesMat', { target: translateBuildingLabelText(m[1]), count: m[2] }, text);
  }
  if ((m = text.match(/^Too close to (.+)\.$/))) {
    return t('sim.place.tooClose', { target: translateTargetName(m[1]) }, text);
  }
  if ((m = text.match(/^(.+) is in the way\.$/))) {
    return t('sim.place.inTheWay', { target: translateTargetName(m[1]) }, text);
  }
  if ((m = text.match(/^Another building is already named "(.+)"\.$/))) {
    return t('sim.place.duplicateName', { name: m[1] }, text);
  }
  if ((m = text.match(/^Stopped: (.+) left the camp\.$/))) {
    return t('sim.skip.settlerLeft', { name: m[1] }, text);
  }
  if ((m = text.match(/^Fix (\d+) error\(s\) first\.$/))) {
    return t('sim.bcode.fixErrors', { count: m[1] }, text);
  }
  if ((m = text.match(/^Line (\d+): (.+)$/))) {
    return t('orders.lineError', { line: m[1], msg: m[2] }, text);
  }
  return text;
}
