import { localizeScriptError } from '../editors/scriptErrorI18n';
import { useState, useSyncExternalStore } from 'react';
import { getAssistantBridge } from '../../assistant/assistantBridge';
import {
  AGE_BAND_OPTIONS,
  EXPERIENCE_OPTIONS,
  MAX_PLAYER_NAME_LENGTH,
  type AgeBand,
  type Experience,
} from '../../assistant/profile';
import {
  LOCALE_OPTIONS,
  displayCode,
  displayPlace,
  t,
  tp,
  useCodeLanguage,
  useLocale,
  type CodeLanguage,
  type Locale,
} from '../../i18n';
import {
  buildingIoInputs,
  buildingIoOutputs,
  buildingIoProcess,
  buildingIoRouteTo,
  buildingTypeLabel,
  buildOnFromLabel,
  buildOnTip,
  buildOnWatchOut,
  campBuildingIfStopped,
  chapterPresetDesc,
  chapterPresetLabel,
  displayMachineName,
  formatDimensions,
  libraryBody,
  libraryExampleLabel,
  libraryMistake,
  libraryMoreBody,
  libraryMoreExampleLabel,
  libraryMoreTitle,
  librarySource,
  librarySummary,
  libraryTitle,
  libraryWhen,
  machineStateLower,
  professionLabel,
  professionRoleDesc,
  secondExampleLabel,
  translateSimText,
} from '../../i18n/content';
import { play, setVolume } from '../../audio/sfx';
import { BUILDING_IF_STOPPED, campPageId, campPageType } from '../../content/campPages';
import {
  allPages,
  libraryEntry,
  pageOpen,
  type LibraryCategory,
  type LibraryEntry,
} from '../../content/library';
import {
  deleteVaultScript,
  duplicateVaultScript,
  loadVault,
  renameVaultScript,
  saveToVault,
  togglePinVaultScript,
  type ScriptScope,
  type VaultScript,
} from '../../content/scriptVault';
import { CHAPTER_PRESETS, jumpToChapter, loadGame, quitToTitle, saveGame, saveInfo } from '../../session';
import { reportAudienceForAge, reportLabelsForAudience } from '../../report/arabicContent';
import {
  clearJournalOnNewGameEnabled,
  clearLearningJournal,
  setClearJournalOnNewGame,
} from '../../report/learningJournal';
import { BUILDING_DEFS, BUILDING_PROFESSION, type BuildingType } from '../../sim/defs';
import type { Profession } from '../../sim/types';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { isBuildingUnlocked } from '../../commandBar';
import { focusOn, openCode, openLibrary } from '../actions';
import { describeBuilding } from '../terminals/buildingInfo';
import { BuildingThumbnail, ModelThumb } from '../terminals/BuildingThumbnail';
import { BUILD_ON_EXAMPLES, explainCodeLine, SECOND_EXAMPLES, type BuildOnExample } from '../editors/codeExplainer';
import { ConceptDiagram } from '../concepts/ConceptDiagram';
import { BUILDING_ICON, PROFESSION_ICON } from '../iconMaps';
import { RecipeStrip } from './RecipeStrip';
import { Icon, type IconName } from '../Icons';
import { ProgramReplay } from './Replay';
import type { GraphicsQualityPreset } from '../../../style/graphicsPresets';

function PanelFrame({
  title,
  icon,
  children,
  wide,
  onClose,
}: {
  title: string;
  icon?: IconName;
  children: React.ReactNode;
  wide?: boolean;
  onClose?: () => void;
}) {
  const close = onClose ?? (() => useGame.setState({ panel: null, buildHighlight: null }));
  return (
    <section className={`sheet card ${wide ? 'sheet-wide' : ''}`} role="dialog" aria-label={title}>
      <header className="sheet-head">
        {icon && <Icon name={icon} size={34} />}
        <h2>{title}</h2>
        <button
          className="kit-sq kit-rust"
          onClick={close}
          aria-label={t('common.close', undefined, 'Close')}
          title={t('panel.closeEsc', undefined, 'Close (Esc)')}
        >
          <Icon name="close" size={18} />
        </button>
      </header>
      <div className="sheet-body">{children}</div>
    </section>
  );
}

// ───────────────────────────── Camp Shop (Buildings & People) ─────────────────────────────

type ShopMainTab = 'buildings' | 'people';
type BuildCategory = 'all' | 'power' | 'survival' | 'industry';

function buildCategory(t: BuildingType): Exclude<BuildCategory, 'all'> {
  if (t === 'solar' || t === 'substation' || t === 'lamp') return 'power';
  if (t === 'water' || t === 'farm' || t === 'shelter') return 'survival';
  return 'industry';
}

const UNLOCK_HINT: Partial<Record<BuildingType, string>> = {
  water: 'Unlocks after Cart-1 delivers to the Hub in Chapter 2',
  farm: 'Build a Water Pump first',
  warehouse: 'Build a Hydro Farm first',
  shelter: 'Build a Warehouse first',
  solar: 'Build a Shelter first',
  workshop: 'Build a Solar Array first',
  comms: 'Unlocks in Chapter 8 (Radio Tower)',
  garage: 'Find Mechanic Jules in Chapter 9',
};

const ROLE_ORDER = ['worker', 'engineer', 'farmer', 'scout', 'mechanic'] as const;

const ROLE_DUTIES: Record<Profession, readonly string[]> = {
  worker: ['Hauls cargo', 'Gathers scrap', 'Stocks sites'],
  engineer: ['Builds sites', 'Workshop crafts', 'Repairs'],
  farmer: ['Hydro Farm', 'Water Pump', 'Keeps camp fed'],
  scout: ['Explores fog', 'Finds beacons', 'Daylight trips'],
  mechanic: ['Vehicle Garage', 'Buggy upgrades', 'Scout Truck'],
};

const ROLE_THUMB: Record<Profession, `role_${Profession}`> = {
  worker: 'role_worker',
  engineer: 'role_engineer',
  farmer: 'role_farmer',
  scout: 'role_scout',
  mechanic: 'role_mechanic',
};

export function BuildMenu({ world }: { world: GameWorld }) {
  useLocale();
  useGame((s) => s.version);
  const [tab, setTab] = useState<ShopMainTab>('buildings');
  const [cat, setCat] = useState<BuildCategory>('all');
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const freePlay = useGame((s) => s.director?.s.phase === 'free');
  const materials = world.totalStock('materials');
  const allBuildable = (Object.keys(BUILDING_DEFS) as BuildingType[]).filter(
    (t) => BUILDING_DEFS[t].buildable,
  );
  const isUnlocked = (t: BuildingType) => isBuildingUnlocked(world, t, freePlay);
  // Sort unlocked buildings first, locked buildings clearly visible right after
  const sortedAll = [...allBuildable].sort((a, b) => Number(isUnlocked(b)) - Number(isUnlocked(a)));
  const types = cat === 'all' ? sortedAll : sortedAll.filter((t) => buildCategory(t) === cat);
  const highlight = useGame((s) => s.buildHighlight);
  const choose = (type: BuildingType) => {
    if (!isUnlocked(type)) {
      const hintFallback = UNLOCK_HINT[type] ?? 'Keep progressing through the campaign to unlock.';
      const hint = UNLOCK_HINT[type]
        ? t(`buildMenu.unlockHint.${type}`, undefined, hintFallback)
        : t('buildMenu.lockedFallback', undefined, hintFallback);
      useGame.getState().toast(
        t('buildMenu.lockedToast', { label: buildingTypeLabel(type), hint }, '{label} is locked — {hint}'),
        'info',
      );
      play('error');
      return;
    }
    useGame.setState({ placing: { type, rot: 0 }, panel: null, selection: null, buildHighlight: null });
    play('click');
  };
  const toggleFlip = (t: BuildingType) => {
    setFlipped((prev) => ({ ...prev, [t]: !prev[t] }));
    play('click');
  };
  const matAvailParts = t(
    'buildMenu.materialsAvail',
    { count: '__COUNT__' },
    '{count} Materials available',
  ).split('__COUNT__');
  const tipParts = t(
    'buildMenu.tip',
    { icon: '__ICON__' },
    'Click any unlocked building to place it · Click {icon} on any card to flip it for full specs.',
  ).split('__ICON__');

  return (
    <PanelFrame title={t('buildMenu.title', undefined, 'Camp Shop')} icon="shop" wide>
      {/* Primary 2-tab switcher: Buildings | People */}
      <div
        className="bstore-main-tabs"
        role="tablist"
        aria-label={t('buildMenu.sectionsAria', undefined, 'Camp Shop sections')}
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'buildings'}
          className={`bstore-main-tab ${tab === 'buildings' ? 'is-active' : ''}`}
          onClick={() => {
            setTab('buildings');
            play('click');
          }}
        >
          <Icon name="build" size={20} />
          <span>{t('buildMenu.buildings', undefined, 'Buildings')}</span>
          <small>{allBuildable.length}</small>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'people'}
          className={`bstore-main-tab ${tab === 'people' ? 'is-active' : ''}`}
          onClick={() => {
            setTab('people');
            play('click');
          }}
        >
          <Icon name="people" size={20} />
          <span>{t('buildMenu.people', undefined, 'People')}</span>
          <small>{ROLE_ORDER.length}</small>
        </button>
        <span className="bstore-stock">
          <Icon name="materials" size={18} /> {matAvailParts[0]}
          <b>{materials}</b>
          {matAvailParts[1]}
        </span>
      </div>

      {tab === 'people' ? (
        <div className="bstore-roles-grid">
          {ROLE_ORDER.map((role) => {
            const pLabel = professionLabel(role);
            const count = world.settlers.filter((s) => s.profession === role).length;
            const roleUnlocked =
              freePlay ||
              (role !== 'scout' && role !== 'mechanic') ||
              (role === 'scout' && world.flags.has('scout_unlocked')) ||
              (role === 'mechanic' && world.flags.has('mechanic_unlocked'));
            const how =
              role === 'scout'
                ? t('buildMenu.roleHow.scout', undefined, 'Unlock: Decode Night Radio in Chapter 8')
                : role === 'mechanic'
                  ? t(
                      'buildMenu.roleHow.mechanic',
                      undefined,
                      'Unlock: Discover Jules at Old Roadside Garage (Ch 9)',
                    )
                  : t('buildMenu.roleHow.default', undefined, 'Arrives via Shelters & Radio signals');
            return (
              <div key={role} className={`bstore-role-card ${!roleUnlocked ? 'is-locked' : ''}`}>
                <div className="bstore-role-stage">
                  {roleUnlocked ? (
                    <span className="bstore-count">×{count}</span>
                  ) : (
                    <span className="bstore-lock-badge">{t('buildMenu.locked', undefined, 'Locked')}</span>
                  )}
                  <ModelThumb kind={ROLE_THUMB[role]} label={pLabel} className="bstore-role-img" />
                </div>
                <div className="bstore-role-body">
                  <div className="bstore-role-head">
                    <span className="bstore-role-ico">
                      <Icon name={PROFESSION_ICON[role]} size={20} />
                    </span>
                    <div>
                      <b>{pLabel}</b>
                      <small>
                        {roleUnlocked
                          ? t('buildMenu.inCamp', { count }, '{count} in camp')
                          : t('buildMenu.lockedRole', undefined, 'Locked role')}
                      </small>
                    </div>
                  </div>
                  <p className="bstore-role-desc">{professionRoleDesc(role)}</p>
                  <div className="bstore-chips">
                    {ROLE_DUTIES[role].map((duty, i) => (
                      <span key={duty} className="bstore-chip">
                        {t(`profession.${role}.duty${i + 1}`, undefined, duty)}
                      </span>
                    ))}
                  </div>
                  <div className="bstore-role-how">{how}</div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <div className="bstore-bar">
            <div
              className="bstore-cats"
              role="tablist"
              aria-label={t('buildMenu.catAria', undefined, 'Building categories')}
            >
              {(
                [
                  ['all', 'All Buildings'],
                  ['survival', 'Food, Water & Shelter'],
                  ['power', 'Power & Lights'],
                  ['industry', 'Storage & Tech'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={cat === id}
                  className={`kit kit-sm ${cat === id ? 'kit-amber' : 'kit-cream'}`}
                  onClick={() => {
                    setCat(id);
                    play('click');
                  }}
                >
                  {t(`buildMenu.cat.${id}`, undefined, label)}
                </button>
              ))}
            </div>
          </div>
          <div className="bstore-grid">
            {types.map((bt) => {
              const d = BUILDING_DEFS[bt];
              const bLabel = buildingTypeLabel(bt);
              const locked = !isUnlocked(bt);
              const short = !locked && materials < d.cost;
              const isFlipped = Boolean(flipped[bt]);
              const builtCount = world.buildings.filter(
                (b) => b.type === bt && b.state === 'operational',
              ).length;
              const reqProf = BUILDING_PROFESSION[bt];
              const docPage = campPageId(bt);
              return (
                <div
                  key={bt}
                  className={`bstore-flip ${isFlipped ? 'is-flipped' : ''} ${highlight === bt ? 'is-coached' : ''} ${short ? 'is-short' : ''} ${locked ? 'is-locked' : ''}`}
                >
                  <div className="bstore-flip-inner">
                    {/* FRONT FACE: 3D rendered model + key stats + ! flip button */}
                    <div
                      className="bstore-face bstore-front"
                      role="button"
                      tabIndex={0}
                      onClick={() => choose(bt)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          choose(bt);
                        }
                      }}
                    >
                      <button
                        type="button"
                        className="bstore-info-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFlip(bt);
                        }}
                        title={t('buildMenu.inspectTitle', undefined, 'Details')}
                        aria-label={t('buildMenu.inspectAria', { label: bLabel }, 'Details for {label}')}
                      >
                        i
                      </button>
                      {locked ? (
                        <span className="bstore-lock-badge">{t('buildMenu.locked', undefined, 'Locked')}</span>
                      ) : (
                        builtCount > 0 && <span className="bstore-count">×{builtCount}</span>
                      )}
                      <div className="bstore-thumb-wrap">
                        <ModelThumb kind={bt} label={bLabel} className="bstore-img" />
                      </div>
                      <div className="bstore-front-info">
                        <div className="bstore-title-row">
                          <b>{bLabel}</b>
                          <span className={`cost ${short ? 'is-short' : ''}`}>
                            <Icon name="materials" size={14} /> {d.cost}
                          </span>
                        </div>
                        {locked ? (
                          <div className="bstore-lock-hint">
                            {UNLOCK_HINT[bt]
                              ? t(`buildMenu.unlockHint.${bt}`, undefined, UNLOCK_HINT[bt])
                              : t('buildMenu.lockedBlueprint', undefined, 'Locked blueprint')}
                          </div>
                        ) : (
                          <div className="bstore-io-box">
                            <span className="bstore-io-in">
                              <small>{t('buildMenu.in', undefined, 'IN')}</small>{' '}
                              {d.io.inputs ? buildingIoInputs(bt) : t('buildMenu.none', undefined, 'None')}
                            </span>
                            <span className="bstore-io-arrow">→</span>
                            <span className="bstore-io-out">
                              <small>{t('buildMenu.out', undefined, 'OUT')}</small> {buildingIoOutputs(bt)}
                            </span>
                          </div>
                        )}
                        <div className="bstore-chips">
                          {d.powerKw !== 0 && (
                            <span className={`bstore-chip ${d.powerKw < 0 ? 'is-good' : ''}`}>
                              ⚡ <span dir="ltr">{d.powerKw < 0 ? `+${-d.powerKw} kW` : `${d.powerKw} kW`}</span>
                            </span>
                          )}
                          {d.storage > 0 && (
                            <span className="bstore-chip is-good">
                              {t('buildMenu.cap', { n: d.storage }, '+{n} Cap')}
                            </span>
                          )}
                          {d.housing > 0 && (
                            <span className="bstore-chip is-good">
                              {t('buildMenu.beds', { n: d.housing }, '+{n} Beds')}
                            </span>
                          )}
                          {reqProf && (
                            <span className="bstore-chip">
                              <Icon name={PROFESSION_ICON[reqProf]} size={13} /> {professionLabel(reqProf)}
                            </span>
                          )}
                          {d.programmable && (
                            <span className="bstore-chip is-code">
                              {t('buildMenu.codeChip', undefined, '</> Code')}
                            </span>
                          )}
                          <span className="bstore-chip is-dim">
                            {formatDimensions(d.padW, d.padD)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* BACK FACE: Full Docs-style specs, I/O, footprint, If it stops & Build/Docs actions */}
                    <div className="bstore-face bstore-back">
                      <div className="bstore-back-head">
                        <b>{bLabel}</b>
                        <button
                          type="button"
                          className="bstore-info-btn is-back"
                          onClick={() => toggleFlip(bt)}
                          title={t('buildMenu.backPreview', undefined, 'Back to preview')}
                          aria-label={t('buildMenu.backPreviewAria', { label: bLabel }, 'Back to {label} preview')}
                        >
                          ↩
                        </button>
                      </div>
                      <p className="bstore-back-desc">{buildingIoProcess(bt)}</p>
                      <div className="bstore-back-specs">
                        <div>
                          <span>{t('buildMenu.inputs', undefined, 'Inputs')}</span>
                          <b>{d.io.inputs ? buildingIoInputs(bt) : t('buildMenu.none', undefined, 'None')}</b>
                        </div>
                        <div>
                          <span>{t('buildMenu.output', undefined, 'Output')}</span>
                          <b>{buildingIoOutputs(bt)}</b>
                        </div>
                        <div>
                          <span>{t('buildMenu.routesTo', undefined, 'Routes to')}</span>
                          <b>{buildingIoRouteTo(bt)}</b>
                        </div>
                        <div>
                          <span>{t('buildMenu.sizePower', undefined, 'Size / Power')}</span>
                          <b>
                            {formatDimensions(d.padW, d.padD)} ·{' '}
                            <span dir="ltr">{d.powerKw < 0 ? `+${-d.powerKw} kW` : `${d.powerKw} kW`}</span>
                          </b>
                        </div>
                      </div>
                      {BUILDING_IF_STOPPED[bt] && (
                        <p className="bstore-back-warn">
                          <b>{t('buildMenu.ifStops', undefined, 'If it stops:')}</b>{' '}
                          {campBuildingIfStopped(bt, BUILDING_IF_STOPPED[bt])}
                        </p>
                      )}
                      <div className="bstore-back-actions">
                        <button
                          type="button"
                          className={`kit kit-sm ${locked || short ? 'kit-cream' : 'kit-amber'}`}
                          disabled={locked}
                          onClick={() => choose(bt)}
                        >
                          {locked
                            ? t('buildMenu.locked', undefined, 'Locked')
                            : t('buildMenu.buildCost', { cost: d.cost }, 'Build ({cost} Mat)')}
                        </button>
                        {docPage && (
                          <button
                            type="button"
                            className="kit kit-cream kit-sm"
                            onClick={() => {
                              openLibrary(docPage, true);
                              play('click');
                            }}
                          >
                            {t('buildMenu.docs', undefined, 'Docs')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="tip">
            {tipParts[0]}
            <b>i</b>
            {tipParts[1]}
          </p>
        </>
      )}
    </PanelFrame>
  );
}

// ───────────────────────────── Code Repository (P panel) ─────────────────────────────

const PROGRAMMABLE_BUILDINGS: BuildingType[] = ['workshop', 'farm', 'water'];

export function ProgramsPanel({ world }: { world: GameWorld }) {
  const locale = useLocale();
  const codeLang = useCodeLanguage();
  useGame((s) => s.version);
  const [tab, setTab] = useState<'scripts' | 'devices'>('devices');
  const [filter, setFilter] = useState<'all' | ScriptScope>('all');
  const [query, setQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [vaultVersion, setVaultVersion] = useState(0);

  void vaultVersion;
  const scripts = loadVault().filter((s) => {
    if (filter !== 'all' && s.scope !== filter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return s.name.toLowerCase().includes(q) || s.source.toLowerCase().includes(q);
    }
    return true;
  });

  const programmableBuildings = world.buildings.filter(
    (b) => b.state === 'operational' && PROGRAMMABLE_BUILDINGS.includes(b.type),
  );

  const assignScriptTo = (script: VaultScript, targetKey: string) => {
    if (!targetKey) return;
    const [kind, id] = targetKey.split(':');
    if (kind === 'machine') {
      const p = world.addProgram(script.name, script.source, [id], false, {
        scope: 'machine',
        isTemplate: false,
      });
      world.assignProgram(id, p.id);
      useGame.getState().toast(
        t(
          'programs.assignedToast',
          { name: script.name, target: world.machine(id) ? displayMachineName(world.machine(id)!.name) : id },
          'Assigned "{name}" to {target}',
        ),
        'good',
      );
      useGame.getState().bump();
      play('click');
    } else if (kind === 'building') {
      const b = world.building(id);
      if (b) {
        b.codeDraft = script.source;
        const res = world.runBuildingCode(b.id, script.source);
        useGame.getState().toast(
          res.ok
            ? t('programs.assignedToast', { name: script.name, target: b.name }, 'Assigned "{name}" to {target}')
            : translateSimText(res.status),
          res.ok ? 'good' : 'warn',
        );
        useGame.getState().bump();
        play(res.ok ? 'click' : 'error');
      }
    }
  };

  const createNewScript = () => {
    const scope: ScriptScope = filter === 'building' ? 'building' : 'machine';
    const created = saveToVault({
      name: t(
        'programs.newScriptName',
        { scope: locale === 'en' ? scope : t(`programs.scope.${scope}`, undefined, scope) },
        'New {scope} script',
      ),
      source:
        scope === 'building'
          ? 'craft repair kit\n'
          : 'go to scrap pile\npick up materials\ngo to hub\ndrop all\n',
      scope,
    });
    setVaultVersion((v) => v + 1);
    setRenamingId(created.id);
    setRenameText(created.name);
    play('click');
  };

  const emptyVaultParts = t(
    'programs.emptyVault',
    { save: '__SAVE__', newBtn: '__NEW__' },
    'No saved scripts yet. Click {save} in any terminal or {newBtn} above to store scripts across chapters.',
  ).split(/(__SAVE__|__NEW__)/);

  return (
    <PanelFrame title={t('programs.title', undefined, 'Code Repository')} icon="programs" wide>
      <div className="manual-tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'scripts'}
          className={tab === 'scripts' ? 'on' : ''}
          onClick={() => {
            setTab('scripts');
            play('click');
          }}
        >
          {t('programs.savedScripts', undefined, 'Saved Scripts')} <small>{loadVault().length}</small>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'devices'}
          className={tab === 'devices' ? 'on' : ''}
          onClick={() => {
            setTab('devices');
            play('click');
          }}
        >
          {t('programs.activeDevices', undefined, 'Active Devices')}{' '}
          <small>{world.machines.length + programmableBuildings.length}</small>
        </button>
      </div>

      {tab === 'scripts' ? (
        <div className="repo-body">
          <div className="repo-toolbar">
            <div
              className="repo-filters"
              role="group"
              aria-label={t('programs.filterAria', undefined, 'Filter scripts')}
            >
              {(['all', 'machine', 'building'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`kit kit-sm ${filter === f ? 'kit-amber' : 'kit-cream'}`}
                  onClick={() => setFilter(f)}
                >
                  {f === 'all'
                    ? t('programs.filter.all', undefined, 'All')
                    : f === 'machine'
                      ? t('programs.filter.machine', undefined, 'Machines')
                      : t('programs.filter.building', undefined, 'Buildings')}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="repo-search"
              placeholder={t('programs.searchPlaceholder', undefined, 'Search scripts...')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t('programs.searchAria', undefined, 'Search saved scripts')}
            />
            <button type="button" className="kit kit-teal kit-sm" onClick={createNewScript}>
              {t('programs.newBtn', undefined, '+ New')}
            </button>
          </div>

          {scripts.length === 0 ? (
            <p className="repo-empty">
              {emptyVaultParts.map((part, i) =>
                part === '__SAVE__' ? (
                  <b key={i}>{t('common.save', undefined, 'Save')}</b>
                ) : part === '__NEW__' ? (
                  <b key={i}>{t('programs.newBtn', undefined, '+ New')}</b>
                ) : (
                  part
                ),
              )}
            </p>
          ) : (
            <ul className="list repo-list">
              {scripts.map((s) => (
                <li key={s.id} className="repo-item">
                  <div className="repo-item-head">
                    {renamingId === s.id ? (
                      <form
                        className="repo-rename"
                        onSubmit={(e) => {
                          e.preventDefault();
                          renameVaultScript(s.id, renameText);
                          setRenamingId(null);
                          setVaultVersion((v) => v + 1);
                        }}
                      >
                        <input
                          type="text"
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          autoFocus
                        />
                        <button type="submit" className="kit kit-teal kit-sm">
                          {t('programs.ok', undefined, 'OK')}
                        </button>
                      </form>
                    ) : (
                      <div className="grow">
                        <b>
                          {s.pinned ? '★ ' : ''}
                          {s.name}
                        </b>
                        <small>
                          {s.scope === 'building'
                            ? t('programs.scope.building', undefined, 'Building')
                            : t('programs.scope.machine', undefined, 'Machine')}{' '}
                          ·{' '}
                          {new Date(s.updatedAt).toLocaleTimeString(
                            locale === 'ar-EG' ? 'ar-EG-u-nu-latn' : 'en-US',
                            {
                              hour: '2-digit',
                              minute: '2-digit',
                            },
                          )}
                        </small>
                      </div>
                    )}
                    <button
                      type="button"
                      className="kit kit-cream kit-sm"
                      onClick={() => {
                        togglePinVaultScript(s.id);
                        setVaultVersion((v) => v + 1);
                      }}
                      title={
                        s.pinned ? t('programs.unpin', undefined, 'Unpin') : t('programs.pin', undefined, 'Pin')
                      }
                    >
                      {s.pinned ? t('programs.unpin', undefined, 'Unpin') : t('programs.pin', undefined, 'Pin')}
                    </button>
                    <button
                      type="button"
                      className="kit kit-cream kit-sm"
                      onClick={() => {
                        setRenamingId(s.id);
                        setRenameText(s.name);
                      }}
                    >
                      {t('programs.rename', undefined, 'Rename')}
                    </button>
                    <button
                      type="button"
                      className="kit kit-cream kit-sm"
                      onClick={() => {
                        duplicateVaultScript(s.id);
                        setVaultVersion((v) => v + 1);
                        play('click');
                      }}
                    >
                      {t('programs.duplicate', undefined, 'Duplicate')}
                    </button>
                    <button
                      type="button"
                      className="kit kit-rust kit-sm"
                      onClick={() => {
                        deleteVaultScript(s.id);
                        setVaultVersion((v) => v + 1);
                        play('click');
                      }}
                    >
                      {t('programs.delete', undefined, 'Delete')}
                    </button>
                  </div>
                  <pre className="repo-preview">
                    {displayCode(s.source, codeLang).split('\n').slice(0, 4).join('\n')}
                  </pre>
                  <div className="repo-assign">
                    <label>
                      <span>{t('programs.assignTo', undefined, 'Assign to:')}</span>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          assignScriptTo(s, e.target.value);
                          e.target.value = '';
                        }}
                      >
                        <option value="" disabled>
                          {t('programs.chooseDevice', undefined, 'Choose device…')}
                        </option>
                        {s.scope === 'machine' &&
                          world.machines
                            .filter((m) => m.state !== 'broken' && m.state !== 'malfunction')
                            .map((m) => (
                              <option key={m.id} value={`machine:${m.id}`}>
                                {displayMachineName(m.name)}
                              </option>
                            ))}
                        {s.scope === 'building' &&
                          programmableBuildings.map((b) => (
                            <option key={b.id} value={`building:${b.id}`}>
                              {displayPlace(b.name, codeLang)}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <ul className="list">
          {world.machines.map((m) => {
            const p = m.programId ? world.program(m.programId) : undefined;
            return (
              <li key={m.id} className="list-row">
                <span className={`state-dot sd-${m.state}`} />
                <div className="grow">
                  <b>{displayMachineName(m.name)}</b>
                  <small>
                    {t('programs.scope.machine', undefined, 'Machine')} ·{' '}
                    {p ? p.name : t('programs.noProgram', undefined, 'No program')} ·{' '}
                    {machineStateLower(m.state)}
                    {m.stats.trips > 0
                      ? ` · ${t('programs.delivered', { count: m.stats.delivered }, '{count} delivered')}`
                      : ''}
                  </small>
                </div>
                <button
                  className="kit kit-cream kit-sm"
                  onClick={() => focusOn(world, { kind: 'machine', id: m.id })}
                >
                  {t('programs.find', undefined, 'Find')}
                </button>
                {m.state !== 'broken' && m.state !== 'malfunction' && (
                  <button
                    className="kit kit-cream kit-sm"
                    onClick={() => {
                      useGame.setState({ panel: null });
                      openCode(world, m.id);
                    }}
                  >
                    {t('programs.code', undefined, 'Code')}
                  </button>
                )}
              </li>
            );
          })}
          {programmableBuildings.map((b) => (
            <li key={b.id} className="list-row">
              <span className={`state-dot sd-${b.powered ? 'running' : 'idle'}`} />
              <div className="grow">
                <b>{displayPlace(b.name, codeLang)}</b>
                <small>
                  {t('programs.scope.building', undefined, 'Building')} ·{' '}
                  {b.codeSource
                    ? t('programs.customScript', undefined, 'Custom script')
                    : t('programs.defaultScript', undefined, 'Default')}{' '}
                  ·{' '}
                  {b.codeStatus
                    ? localizeScriptError(translateSimText(b.codeStatus))
                    : b.powered
                      ? t('programs.online', undefined, 'Online')
                      : t('programs.noPower', undefined, 'No power')}
                </small>
              </div>
              <button
                className="kit kit-cream kit-sm"
                onClick={() => focusOn(world, { kind: 'building', id: b.id })}
              >
                {t('programs.find', undefined, 'Find')}
              </button>
              <button
                className="kit kit-cream kit-sm"
                onClick={() => {
                  useGame.setState({
                    panel: null,
                    selection: { kind: 'building', id: b.id },
                    terminalBuildingId: b.id,
                    ordersOpen: false,
                    terminalMachineId: null,
                  });
                  play('click');
                }}
              >
                {t('programs.code', undefined, 'Code')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </PanelFrame>
  );
}

// ───────────────────────────── Library ─────────────────────────────

type ManualTab = 'camp' | 'code' | 'finds';
const TAB_CATS: Record<ManualTab, LibraryCategory[]> = {
  camp: ['guide'],
  code: ['concept', 'commands'],
  finds: ['insight', 'blueprint'],
};
const TAB_LABEL: Record<ManualTab, string> = { camp: 'Camp', code: 'Code', finds: 'Finds' };
const tabOf = (cat: LibraryCategory): ManualTab =>
  (Object.keys(TAB_CATS) as ManualTab[]).find((t) => TAB_CATS[t].includes(cat)) ?? 'code';

export function LibraryPanel({ world }: { world: GameWorld }) {
  useLocale();
  const selected = useGame((s) => s.libraryEntry);
  const insert = useGame((s) => s.editorInsert);
  const pages = allPages();
  const open = pages.filter((e) => pageOpen(world, e.id));
  const entry = (selected && pageOpen(world, selected) ? libraryEntry(selected) : undefined) ?? open[0];
  const [tab, setTab] = useState<ManualTab>(entry ? tabOf(entry.category) : 'camp');
  const inTab = open.filter((e) => TAB_CATS[tab].includes(e.category));
  const lockedInTab = pages.filter((e) => TAB_CATS[tab].includes(e.category)).length - inTab.length;
  const shown = entry && TAB_CATS[tab].includes(entry.category) ? entry : inTab[0];
  const pick = (id: string) => {
    useGame.setState({ libraryEntry: id });
    play('click');
  };
  return (
    <PanelFrame title={t('libraryPanel.title', undefined, 'Library')} icon="library" wide>
      <div className="manual-tabs" role="tablist">
        {(Object.keys(TAB_CATS) as ManualTab[]).map((mt) => (
          <button
            key={mt}
            role="tab"
            aria-selected={tab === mt}
            className={tab === mt ? 'on' : ''}
            onClick={() => {
              setTab(mt);
              play('click');
            }}
          >
            {t(`libraryPanel.tab.${mt}`, undefined, TAB_LABEL[mt])}
            <small>{open.filter((e) => TAB_CATS[mt].includes(e.category)).length}</small>
          </button>
        ))}
      </div>
      <div className="library">
        <nav className="lib-index" aria-label={t('libraryPanel.pagesAria', undefined, 'Pages')}>
          {inTab.map((e) => {
            const bt = campPageType(e.id);
            return (
              <button
                key={e.id}
                className={`lib-item lib-${e.category} ${shown?.id === e.id ? 'on' : ''}`}
                onClick={() => pick(e.id)}
              >
                {bt ? (
                  <Icon name={BUILDING_ICON[bt] ?? 'build'} size={18} />
                ) : (
                  e.replay && <Icon name="replay" size={18} />
                )}
                {libraryTitle(e.id, e.title)}
              </button>
            );
          })}
          {lockedInTab > 0 && (
            <p className="muted lib-locked">
              {t('libraryPanel.moreToFind', { count: lockedInTab }, '{count} more to find.')}
            </p>
          )}
        </nav>
        {shown ? (
          <ManualPage world={world} entry={shown} insert={insert} key={shown.id} />
        ) : (
          <p className="muted">
            {t('libraryPanel.empty', undefined, 'Nothing here yet. Keep playing: the valley will teach you.')}
          </p>
        )}
      </div>
    </PanelFrame>
  );
}

/** One page: the one-line point first, then something to try, then details on demand. */
function ManualPage({
  world,
  entry,
  insert,
}: {
  world: GameWorld;
  entry: LibraryEntry;
  insert: ((t: string) => void) | null;
}) {
  useLocale();
  const bt = campPageType(entry.id);
  const def = bt ? BUILDING_DEFS[bt] : null;
  const built = bt ? world.buildings.filter((b) => b.type === bt && b.state === 'operational') : [];
  const stopped = bt ? built.filter((b) => describeBuilding(world, b).why).length : 0;
  const hasMore = entry.more && world.flags.has(entry.more.unlockFlag);

  if (bt && def) {
    return (
      <article className="lib-entry lib-bld-page">
        <div className="lib-bld-hero">
          <BuildingThumbnail type={bt} label={buildingTypeLabel(bt)} />
          <div className="lib-bld-meta">
            <div className="lib-bld-title-row">
              <h3>{libraryTitle(entry.id, entry.title)}</h3>
              <span className="lib-camp-badge">
                {t('libraryPanel.inCamp', undefined, 'In camp:')} <b>{built.length}</b>
                {stopped > 0 && (
                  <em>{t('libraryPanel.stoppedCount', { count: stopped }, ' · {count} stopped')}</em>
                )}
              </span>
            </div>
            <p className="lib-summary">{librarySummary(entry.id, entry.summary)}</p>
            <div className="lib-stats">
              {def.cost > 0 && (
                <span className="lib-stat">
                  <Icon name="materials" size={14} />{' '}
                  {t('libraryPanel.materials', { count: def.cost }, '{count} Materials')}
                </span>
              )}
              {def.powerKw !== 0 && (
                <span className={`lib-stat ${def.powerKw < 0 ? 'is-good' : ''}`}>
                  <Icon name="power" size={14} />{' '}
                  <span dir="ltr">{def.powerKw < 0 ? `+${-def.powerKw} kW` : `${def.powerKw} kW`}</span>
                </span>
              )}
              {def.storage > 0 && (
                <span className="lib-stat is-good">
                  <Icon name="storage" size={14} />{' '}
                  {t('libraryPanel.storage', { count: def.storage }, '+{count} Storage')}
                </span>
              )}
              {def.housing > 0 && (
                <span className="lib-stat is-good">
                  <Icon name={BUILDING_ICON.shelter ?? 'build'} size={14} />{' '}
                  {t('libraryPanel.beds', { count: def.housing }, '+{count} Beds')}
                </span>
              )}
              {def.jobs > 0 && (
                <span className="lib-stat">
                  <Icon name="people" size={14} /> {tp('libraryPanel.workers', def.jobs)}
                </span>
              )}
              <span className="lib-stat">
                {formatDimensions(def.padW, def.padD)}
              </span>
            </div>
            {built[0] && (
              <button
                className="kit kit-cream kit-sm lib-show-btn"
                onClick={() => {
                  useGame.setState({ panel: null, selection: { kind: 'building', id: built[0].id } });
                  focusOn(world, { kind: 'building', id: built[0].id });
                  play('click');
                }}
              >
                {t('hud.showOnMap', undefined, 'Show on Map')}
              </button>
            )}
          </div>
        </div>

        <div className="lib-flow-box">
          <div className="lib-flow-head">
            <span>{t('libraryPanel.howItWorks', undefined, 'How it works')}</span>
            <small>{t('libraryPanel.routesTo', { target: buildingIoRouteTo(bt) }, 'Routes to: {target}')}</small>
          </div>
          <RecipeStrip type={bt} size="md" showTag={false} />
        </div>

        <div className="lib-callouts">
          {entry.when && (
            <div className="lib-callout is-when">
              <b>{t('libraryPanel.whenToBuild', undefined, 'When to build')}</b>
              <p>{libraryWhen(entry.id, entry.when)}</p>
            </div>
          )}
          <div className="lib-callout is-warn">
            <b>{t('libraryPanel.ifItStops', undefined, 'If it stops')}</b>
            <p>{campBuildingIfStopped(bt, BUILDING_IF_STOPPED[bt])}</p>
          </div>
        </div>

        {entry.examples.map((ex, i) => (
          <Example key={ex.label} label={libraryExampleLabel(entry.id, i, ex.label)} code={ex.code} insert={insert} />
        ))}
      </article>
    );
  }

  const primaryExample = entry.examples[0] ?? null;
  const buildOn = BUILD_ON_EXAMPLES[entry.id] ?? null;
  const secondaryExamples =
    entry.examples.length > 1
      ? entry.examples.slice(1)
      : SECOND_EXAMPLES[entry.id]
        ? [SECOND_EXAMPLES[entry.id]]
        : [];
  const isCodeDoc = entry.category === 'concept' || entry.category === 'commands';
  const offset = buildOn ? 1 : 0;

  return (
    <article className="lib-entry">
      <h3>{libraryTitle(entry.id, entry.title)}</h3>
      <p className="lib-summary">{librarySummary(entry.id, entry.summary)}</p>
      {entry.when && (
        <p className="lib-when">
          <b>{t('libraryPanel.buildOne', undefined, 'Build one:')}</b> {libraryWhen(entry.id, entry.when)}
        </p>
      )}
      {entry.replay && (
        <ProgramReplay world={world} code={entry.replay.code} machine={entry.replay.machine} />
      )}

      {/* 1. Full Code First */}
      {primaryExample && (
        <section className="doc-sec">
          {isCodeDoc && (
            <div className="doc-sec-head">
              <span>1</span> {t('libraryPanel.fullCode', undefined, 'Full Code')}
            </div>
          )}
          <Example
            label={libraryExampleLabel(entry.id, 0, primaryExample.label)}
            code={primaryExample.code}
            insert={insert}
          />
        </section>
      )}

      {/* Optional 2. Adding to Previous Code (Before → After) — right at the top */}
      {buildOn && isCodeDoc && (
        <section className="doc-sec">
          <div className="doc-sec-head">
            <span>2</span> {t('libraryPanel.addingPrev', undefined, 'Adding to Previous Code')}
          </div>
          <BuildOnDiff entryId={entry.id} guide={buildOn} insert={insert} />
        </section>
      )}

      {/* 2 or 3. Sequential Game Visual Walkthrough */}
      {isCodeDoc && (
        <section className="doc-sec">
          <div className="doc-sec-head">
            <span>{2 + offset}</span> {t('libraryPanel.stepByStep', undefined, 'Step-by-Step in the Valley')}
          </div>
          <ConceptDiagram id={entry.id} />
        </section>
      )}

      {/* 3 or 4. Piece-by-Piece Code Breakdown */}
      {primaryExample && isCodeDoc && (
        <section className="doc-sec">
          <div className="doc-sec-head">
            <span>{3 + offset}</span> {t('libraryPanel.codeBreakdown', undefined, 'Code Breakdown (Line by Line)')}
          </div>
          <CodeBreakdown
            code={primaryExample.code}
            label={libraryExampleLabel(entry.id, 0, primaryExample.label)}
          />
        </section>
      )}

      {/* 4 or 5. Second Practical Example */}
      {secondaryExamples.length > 0 && (
        <section className="doc-sec">
          {isCodeDoc && (
            <div className="doc-sec-head">
              <span>{4 + offset}</span> {t('libraryPanel.anotherExample', undefined, 'Another Example')}
            </div>
          )}
          {secondaryExamples.map((ex, i) => (
            <Example
              key={ex.label}
              label={
                entry.examples.length > 1
                  ? libraryExampleLabel(entry.id, i + 1, ex.label)
                  : secondExampleLabel(entry.id, ex.label)
              }
              code={ex.code}
              insert={insert}
            />
          ))}
        </section>
      )}

      {entry.mistakes && (
        <div className="lib-mistakes">
          <b>{t('libraryPanel.watchOut', undefined, 'Watch out')}</b>
          <ul>
            {entry.mistakes.map((m, i) => (
              <li key={m}>{libraryMistake(entry.id, i, m)}</li>
            ))}
          </ul>
        </div>
      )}
      {(entry.body.length > 0 || hasMore) && (
        <details className="lib-details">
          <summary>{t('libraryPanel.readMore', undefined, 'Read more')}</summary>
          {entry.body.map((p, i) => (
            <p key={i}>{libraryBody(entry.id, i, p)}</p>
          ))}
          {hasMore && entry.more && (
            <div className="lib-more">
              <h4>
                {t(
                  'libraryPanel.moreTitle',
                  { title: libraryMoreTitle(entry.id, entry.more.title) },
                  'More: {title}',
                )}
              </h4>
              {entry.more.body.map((p, i) => (
                <p key={i}>{libraryMoreBody(entry.id, i, p)}</p>
              ))}
              {entry.more.examples.map((ex, i) => (
                <Example
                  key={ex.label}
                  label={libraryMoreExampleLabel(entry.id, i, ex.label)}
                  code={ex.code}
                  insert={insert}
                />
              ))}
            </div>
          )}
        </details>
      )}
      <small className="lib-source">
        {t('libraryPanel.found', { source: librarySource(entry.id, entry.source) }, 'Found: {source}')}
      </small>
    </article>
  );
}

function BuildOnDiff({
  entryId,
  guide,
  insert,
}: {
  entryId: string;
  guide: BuildOnExample;
  insert: ((t: string) => void) | null;
}) {
  useLocale();
  const codeLang = useCodeLanguage();
  const [copied, setCopied] = useState(false);
  const afterCode = guide.after.map((l) => l.code).join('\n');
  const displayAfterLines = displayCode(afterCode, codeLang).split('\n');
  const copyAfter = () => {
    void navigator.clipboard?.writeText(displayCode(afterCode, codeLang)).catch(() => undefined);
    setCopied(true);
    play('click');
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="doc-buildon">
      <div className="doc-buildon-title">{buildOnFromLabel(entryId, guide.fromLabel)}</div>
      <div className="doc-buildon-col">
        <div className="doc-buildon-col-head is-after">
          <span>
            {t('libraryPanel.fullUpgradedCode', undefined, 'Full upgraded code')}{' '}
            <em className="doc-diff-legend">{t('libraryPanel.addedLegend', undefined, '(+ green = added)')}</em>
          </span>
          <span className="doc-buildon-actions">
            {insert && (
              <button
                type="button"
                className="doc-diff-btn"
                onClick={() => {
                  insert(afterCode);
                  play('click');
                }}
              >
                {t('libraryPanel.insert', undefined, 'Insert')}
              </button>
            )}
            <button type="button" className="doc-diff-btn" onClick={copyAfter}>
              {copied ? t('libraryPanel.copied', undefined, 'Copied!') : t('libraryPanel.copy', undefined, 'Copy')}
            </button>
          </span>
        </div>
        <pre className="doc-buildon-code">
          {guide.after.map((line, i) => (
            <span key={i} className={`doc-diff-line ${line.added ? 'is-added' : ''}`}>
              <span className="doc-diff-mark" aria-hidden>
                {line.added ? '+' : ' '}
              </span>
              <span>{displayAfterLines[i] || ' '}</span>
            </span>
          ))}
        </pre>
      </div>
      <p className="doc-buildon-tip">
        <b>{t('libraryPanel.whereItGoes', undefined, 'Where it goes:')}</b> {buildOnTip(entryId, guide.tip)}
      </p>
      {guide.watchOut && (
        <p className="doc-buildon-warn">
          <b>{t('libraryPanel.watchOutColon', undefined, 'Watch out:')}</b> {buildOnWatchOut(entryId, guide.watchOut)}
        </p>
      )}
    </div>
  );
}

function CodeBreakdown({ code, label }: { code: string; label: string }) {
  useLocale();
  const codeLang = useCodeLanguage();
  const displayLines = displayCode(code, codeLang).split('\n');
  return (
    <ol
      className="ex-lines"
      aria-label={t('libraryPanel.breakdownAria', { label }, 'Line-by-line breakdown of {label}')}
    >
      {code.split('\n').map((raw, idx) => {
        const leadingSpaces = raw.match(/^\s*/)?.[0].length ?? 0;
        const depth = Math.min(2, Math.floor(leadingSpaces / 4));
        const trimmed = raw.trim();
        if (!trimmed) return null;
        return (
          <li key={idx} className={`ex-row is-d${depth}`}>
            <span className="ex-ln">{idx + 1}</span>
            <div className="ex-content">
              <code className="ex-code">{(displayLines[idx] ?? raw).trim()}</code>
              <span className="ex-arrow" aria-hidden>
                →
              </span>
              <span className="ex-note">{explainCodeLine(raw)}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Example({
  label,
  code,
  insert,
}: {
  label: string;
  code: string;
  insert: ((t: string) => void) | null;
}) {
  useLocale();
  const codeLang = useCodeLanguage();
  const shownCode = displayCode(code, codeLang);
  return (
    <figure className="example">
      <figcaption>
        {label}
        {insert ? (
          <button
            className="kit kit-teal kit-sm"
            onClick={() => {
              insert(`${code}\n`);
              play('click');
            }}
          >
            {t('libraryPanel.useIt', undefined, 'Use it')}
          </button>
        ) : (
          <button
            className="kit kit-cream kit-sm"
            onClick={() => {
              void navigator.clipboard?.writeText(shownCode);
              useGame.getState().toast(
                t(
                  'libraryPanel.exampleCopied',
                  undefined,
                  'Example copied. Open a machine’s code to paste it.',
                ),
                'info',
              );
            }}
          >
            {t('libraryPanel.copy', undefined, 'Copy')}
          </button>
        )}
      </figcaption>
      <pre>{shownCode}</pre>
    </figure>
  );
}

// ───────────────────────────── Settings ─────────────────────────────

export function SettingsPanel({ onClose }: { onClose?: () => void }) {
  const locale = useLocale();
  const settings = useGame((s) => s.settings);
  const update = useGame((s) => s.updateSettings);
  const profile = useGame((s) => s.profile);
  const updateProfile = useGame((s) => s.updateProfile);
  const [nameDraft, setNameDraft] = useState(profile.name ?? '');
  const [journalCleared, setJournalCleared] = useState(false);
  const [clearOnNew, setClearOnNew] = useState(() => clearJournalOnNewGameEnabled());
  const bridge = getAssistantBridge();
  const assistant = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot, bridge.getSnapshot);
  const reportLabels = reportLabelsForAudience(reportAudienceForAge(profile.age_band));

  const commitProfile = (patch: Partial<typeof profile>) => {
    updateProfile(patch);
    getAssistantBridge().sendHello();
  };
  return (
    <PanelFrame title={t('settings.title', undefined, 'Settings')} icon="gear" onClose={onClose}>
      <div className="form">
        <label className="field">
          <span>{t('settings.language', undefined, 'Language / اللغة')}</span>
          <select value={settings.locale} onChange={(e) => update({ locale: e.target.value as Locale })}>
            {LOCALE_OPTIONS.map((o) => (
              <option key={o.code} value={o.code}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {locale === 'ar-EG' && (
          <label className="field">
            <span>{t('settings.codeLanguage', undefined, 'Coding language')}</span>
            <select
              value={settings.codeLanguage}
              onChange={(e) => update({ codeLanguage: e.target.value as CodeLanguage })}
            >
              <option value="ar">{t('settings.codeLanguage.ar', undefined, 'عربي')}</option>
              <option value="en">{t('settings.codeLanguage.en', undefined, 'English (إنجليزي)')}</option>
            </select>
          </label>
        )}
        <label className="field">
          <span>{t('settings.textSize', undefined, 'Text size')}</span>
          <input
            type="range"
            min={0.85}
            max={1.4}
            step={0.05}
            value={settings.textScale}
            onChange={(e) => update({ textScale: Number(e.target.value) })}
          />
          <em>{Math.round(settings.textScale * 100)}%</em>
        </label>
        <label className="field">
          <span>{t('settings.volume', undefined, 'Volume')}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              update({ volume: v });
              setVolume(v);
            }}
          />
          <em>{Math.round(settings.volume * 100)}%</em>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            data-testid="settings-hub-voice"
            checked={settings.hubVoice}
            onChange={(e) => update({ hubVoice: e.target.checked })}
          />
          <span>{t('settings.hubVoice', undefined, 'HUB speaks aloud (text stays on screen)')}</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            data-testid="settings-hub-chat-voice"
            checked={settings.hubChatVoice}
            disabled={!settings.hubVoice}
            onChange={(e) => update({ hubChatVoice: e.target.checked })}
          />
          <span>{t('settings.hubChatVoice', undefined, 'HUB also reads replies to typed questions')}</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            data-testid="settings-hub-mic"
            checked={settings.hubMic}
            onChange={(e) => update({ hubMic: e.target.checked })}
          />
          <span>{t('settings.hubMic', undefined, 'Talk to HUB with the microphone')}</span>
        </label>
        <label className="field">
          <span>{t('settings.graphics', undefined, 'Graphics')}</span>
          <select
            value={settings.quality}
            onChange={(e) => update({ quality: e.target.value as GraphicsQualityPreset })}
          >
            <option value="low">{t('settings.quality.low', undefined, 'Low')}</option>
            <option value="medium">{t('settings.quality.medium', undefined, 'Medium')}</option>
            <option value="high">{t('settings.quality.high', undefined, 'High')}</option>
          </select>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.reducedMotion}
            onChange={(e) => update({ reducedMotion: e.target.checked })}
          />
          <span>{t('settings.reducedMotion', undefined, 'Reduce motion (fewer particles, no camera swoops)')}</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.leftDragPan}
            onChange={(e) => update({ leftDragPan: e.target.checked })}
          />
          <span>{t('settings.leftDragPan', undefined, 'Left-drag to pan camera')}</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.edgeScroll}
            onChange={(e) => update({ edgeScroll: e.target.checked })}
          />
          <span>{t('settings.edgeScroll', undefined, 'Move the camera at screen edges')}</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.dyslexicFont}
            onChange={(e) => update({ dyslexicFont: e.target.checked })}
          />
          <span>{t('settings.dyslexicFont', undefined, 'Easier-to-read text (wider spacing)')}</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={Boolean(settings.briefConceptCards)}
            onChange={(e) => update({ briefConceptCards: e.target.checked })}
          />
          <span>{t('settings.briefConceptCards', undefined, 'Brief concept cards (faster for coders)')}</span>
        </label>
        <div className="profile-section" data-testid="settings-profile">
          <h4>{t('settings.profileTitle', undefined, 'Player Profile (HUB Assistant)')}</h4>
          <label className="field">
            <span>{t('settings.heroName', undefined, 'Hero name')}</span>
            <input
              type="text"
              dir="auto"
              maxLength={MAX_PLAYER_NAME_LENGTH}
              placeholder={t('settings.heroPlaceholder', undefined, 'You')}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => commitProfile({ name: nameDraft })}
            />
          </label>
          <label className="field">
            <span>{t('settings.ageGroup', undefined, 'Age group')}</span>
            <select
              value={profile.age_band ?? ''}
              onChange={(e) =>
                commitProfile({
                  age_band: (e.target.value || null) as AgeBand | null,
                })
              }
            >
              <option value="">{t('common.skipped', undefined, 'Skipped')}</option>
              {AGE_BAND_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(`profile.age.${o.value}`, undefined, o.label)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t('settings.codingLevel', undefined, 'Coding level')}</span>
            <select
              value={profile.experience ?? ''}
              onChange={(e) =>
                commitProfile({
                  experience: (e.target.value || null) as Experience | null,
                })
              }
            >
              <option value="">{t('common.skipped', undefined, 'Skipped')}</option>
              {EXPERIENCE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(`profile.exp.${o.value}`, undefined, o.label)}
                </option>
              ))}
            </select>
          </label>
          <p className="muted profile-memory-note">
            {t(
              'settings.memoryNote',
              undefined,
              'HUB remembers a short summary of how you play across sessions, so it can pick up your pace next time. This is not a transcript of your chat or your code.',
            )}
          </p>
          <button
            type="button"
            className="kit kit-cream"
            data-testid="settings-forget-memory"
            disabled={assistant.status !== 'connected'}
            title={
              assistant.status === 'connected'
                ? t('settings.clearMemoryHint', undefined, 'Erase the summary HUB saved about how you play')
                : t('settings.assistantOffline', undefined, 'Assistant is offline')
            }
            onClick={() => bridge.forgetMe()}
          >
            {t('settings.clearMemory', undefined, 'Clear Assistant Memory')}
          </button>
          {assistant.memoryClearedAt !== null && (
            <p className="profile-memory-cleared" role="status" data-testid="settings-memory-cleared">
              {t('settings.memoryCleared', undefined, 'Assistant memory cleared.')}
            </p>
          )}
          <button
            type="button"
            className="kit kit-cream"
            onClick={() => useGame.setState({ panel: 'parent-report' })}
          >
            {locale === 'ar-EG' ? reportLabels.buttonAr : reportLabels.buttonEn}
          </button>
          <label className="toggle">
            <input
              type="checkbox"
              checked={clearOnNew}
              onChange={(e) => {
                setClearOnNew(e.target.checked);
                setClearJournalOnNewGame(e.target.checked);
              }}
            />
            <span>{t('settings.clearJournalOnNew', undefined, 'Clear the learning journal when starting a new game')}</span>
          </label>
          <button
            type="button"
            className="kit kit-cream"
            onClick={() => {
              clearLearningJournal();
              setJournalCleared(true);
            }}
          >
            {t('settings.clearJournal', undefined, 'Clear learning journal')}
          </button>
          {journalCleared && (
            <p className="profile-memory-cleared">
              {t('settings.journalCleared', undefined, 'Learning journal cleared on this device.')}
            </p>
          )}
        </div>
      </div>
      <details className="keys">
        <summary>{t('settings.controls', undefined, 'Controls')}</summary>
        <dl>
          <dt>{t('settings.ctrl.rightClick.k', undefined, 'Right-click')}</dt>
          <dd>{t('settings.ctrl.rightClick.v', undefined, 'Walk / work with something')}</dd>
          <dt>{t('settings.ctrl.leftClick.k', undefined, 'Left-click')}</dt>
          <dd>{t('settings.ctrl.leftClick.v', undefined, 'Select')}</dd>
          <dt>{t('settings.ctrl.pan.k', undefined, 'Left-drag / Middle-drag / WASD')}</dt>
          <dd>{t('settings.ctrl.pan.v', undefined, 'Move camera')}</dd>
          <dt>{t('settings.ctrl.zoom.k', undefined, 'Wheel · + / - · Z / X · 0')}</dt>
          <dd>{t('settings.ctrl.zoom.v', undefined, 'Zoom · reset zoom')}</dd>
          <dt>{t('settings.ctrl.rotate.k', undefined, 'Shift+drag / Q / E')}</dt>
          <dd>{t('settings.ctrl.rotate.v', undefined, 'Rotate camera')}</dd>
          <dt>{t('settings.ctrl.speed.k', undefined, 'Space · 1 2 3')}</dt>
          <dd>{t('settings.ctrl.speed.v', undefined, 'Pause · speed')}</dd>
          <dt>{t('settings.ctrl.panels.k', undefined, 'B P L I K')}</dt>
          <dd>{t('settings.ctrl.panels.v', undefined, 'Camp Shop · Machines · Library · Report · Logs')}</dd>
          <dt>{t('settings.ctrl.buggy.k', undefined, 'V · Shift · G · N · X')}</dt>
          <dd>{t('settings.ctrl.buggy.v', undefined, 'Scout Buggy · boost · scan · lights · horn')}</dd>
          <dt>{t('settings.ctrl.help.k', undefined, 'C · F · H · ?')}</dt>
          <dd>{t('settings.ctrl.help.v', undefined, 'Open code · find yourself · hint · Ask HUB')}</dd>
        </dl>
      </details>
    </PanelFrame>
  );
}

// ───────────────────────────── Chapter Selector (Testing) ─────────────────────────────

export function ChapterSelectPanel({ onClose }: { onClose: () => void }) {
  useLocale();
  return (
    <PanelFrame title={t('chapters.title', undefined, 'Chapter select')} icon="star" onClose={onClose}>
      <p className="muted" style={{ margin: '0 0 0.65rem' }}>
        {t(
          'chapters.intro',
          undefined,
          'Start any chapter with its camp, machines and concepts already set up. Your current save is not touched until the new run saves.',
        )}
      </p>
      <div className="chapter-grid">
        {CHAPTER_PRESETS.map((c) => (
          <button
            key={c.id}
            className="chapter-btn"
            onClick={() => {
              play('boot');
              jumpToChapter(c.id);
            }}
          >
            <b>{chapterPresetLabel(c.id, c.label)}</b>
            <small>{chapterPresetDesc(c.id, c.desc)}</small>
          </button>
        ))}
      </div>
    </PanelFrame>
  );
}

// ───────────────────────────── Pause menu ─────────────────────────────

export function PauseMenu() {
  const locale = useLocale();
  const [sub, setSub] = useState<'menu' | 'settings' | 'chapters'>('menu');
  const profile = useGame((s) => s.profile);
  const reportLabels = reportLabelsForAudience(reportAudienceForAge(profile.age_band));
  const info = saveInfo();
  if (sub === 'settings') return <SettingsPanel onClose={() => setSub('menu')} />;
  if (sub === 'chapters') return <ChapterSelectPanel onClose={() => setSub('menu')} />;
  return (
    <div className="modal-scrim">
      <section className="pause card" role="dialog" aria-label={t('pause.title', undefined, 'Paused')}>
        <h2>{t('pause.title', undefined, 'Paused')}</h2>
        <button className="kit kit-amber kit-wide" onClick={() => useGame.setState({ panel: null })}>
          {t('pause.resume', undefined, 'Resume')}
        </button>
        <button className="kit kit-teal kit-wide" onClick={() => setSub('chapters')}>
          {t('pause.chapterSelect', undefined, 'Chapter select')}
        </button>
        <button className="kit kit-cream kit-wide" onClick={() => saveGame()}>
          {t('pause.save', undefined, 'Save game')}
        </button>
        <button
          className="kit kit-cream kit-wide"
          disabled={!info}
          onClick={() => loadGame()}
          title={info ? `${info.label}` : t('pause.noSave', undefined, 'No save yet')}
        >
          {t('pause.load', undefined, 'Load last save')}
        </button>
        <button className="kit kit-cream kit-wide" onClick={() => setSub('settings')}>
          {t('pause.settings', undefined, 'Settings')}
        </button>
        <button
          type="button"
          className="kit kit-teal kit-wide"
          data-testid="open-parent-report"
          onClick={() => useGame.setState({ panel: 'parent-report' })}
        >
          {locale === 'ar-EG' ? reportLabels.buttonAr : reportLabels.buttonEn}
        </button>
        <button
          className="kit kit-rust kit-wide"
          onClick={() => {
            saveGame(true);
            quitToTitle();
          }}
        >
          {t('pause.saveAndQuit', undefined, 'Save and quit to title')}
        </button>
        {info && (
          <small className="muted">
            {t(
              'pause.lastSave',
              { label: info.label, date: new Date(info.savedAt).toLocaleString(locale === 'ar-EG' ? 'ar-EG-u-nu-latn' : 'en-US') },
              'Last save: {label} · {date}',
            )}
          </small>
        )}
      </section>
    </div>
  );
}
