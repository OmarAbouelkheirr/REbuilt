import { useState, useSyncExternalStore } from 'react';
import { getAssistantBridge } from '../assistant/assistantBridge';
import {
  AGE_BAND_OPTIONS,
  EXPERIENCE_OPTIONS,
  MAX_PLAYER_NAME_LENGTH,
  type AgeBand,
  type Experience,
} from '../assistant/profile';
import { play, setVolume } from '../audio/sfx';
import { BUILDING_IF_STOPPED, campPageId, campPageType } from '../content/campPages';
import {
  allPages,
  libraryEntry,
  pageOpen,
  type LibraryCategory,
  type LibraryEntry,
} from '../content/library';
import {
  deleteVaultScript,
  duplicateVaultScript,
  loadVault,
  renameVaultScript,
  saveToVault,
  togglePinVaultScript,
  type ScriptScope,
  type VaultScript,
} from '../content/scriptVault';
import { CHAPTER_PRESETS, jumpToChapter, loadGame, quitToTitle, saveGame, saveInfo } from '../session';
import { reportAudienceForAge, reportLabelsForAudience } from '../report/arabicContent';
import {
  clearJournalOnNewGameEnabled,
  clearLearningJournal,
  setClearJournalOnNewGame,
} from '../report/learningJournal';
import { BUILDING_DEFS, BUILDING_PROFESSION, PROFESSION_META, type BuildingType } from '../sim/defs';
import type { Profession } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { isBuildingUnlocked } from '../commandBar';
import { focusOn, openCode, openLibrary } from './actions';
import { describeBuilding } from './buildingInfo';
import { BuildingThumbnail, ModelThumb } from './BuildingThumbnail';
import { BUILD_ON_EXAMPLES, explainCodeLine, SECOND_EXAMPLES, type BuildOnExample } from './codeExplainer';
import { ConceptDiagram } from './ConceptDiagram';
import { BUILDING_ICON, PROFESSION_ICON } from './iconMaps';
import { RecipeStrip } from './RecipeStrip';
import { Icon, type IconName } from './Icons';
import { ProgramReplay } from './Replay';
import type { GraphicsQualityPreset } from '../../style/graphicsPresets';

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
        <button className="kit-sq kit-rust" onClick={close} aria-label="Close" title="Close (Esc)">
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
      const hint = UNLOCK_HINT[type] ?? 'Keep progressing through the campaign to unlock.';
      useGame.getState().toast(`${BUILDING_DEFS[type].label} is locked — ${hint}`, 'info');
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

  return (
    <PanelFrame title="Camp Shop" icon="shop" wide>
      {/* Primary 2-tab switcher: Buildings | People */}
      <div className="bstore-main-tabs" role="tablist" aria-label="Camp Shop sections">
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
          <span>Buildings</span>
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
          <span>People</span>
          <small>{ROLE_ORDER.length}</small>
        </button>
        <span className="bstore-stock">
          <Icon name="materials" size={18} /> <b>{materials}</b> Materials available
        </span>
      </div>

      {tab === 'people' ? (
        <div className="bstore-roles-grid">
          {ROLE_ORDER.map((role) => {
            const meta = PROFESSION_META[role];
            const count = world.settlers.filter((s) => s.profession === role).length;
            const roleUnlocked =
              freePlay ||
              (role !== 'scout' && role !== 'mechanic') ||
              (role === 'scout' && world.flags.has('scout_unlocked')) ||
              (role === 'mechanic' && world.flags.has('mechanic_unlocked'));
            const how =
              role === 'scout'
                ? 'Unlock: Decode Night Radio in Chapter 8'
                : role === 'mechanic'
                  ? 'Unlock: Discover Jules at Old Roadside Garage (Ch 9)'
                  : 'Arrives via Shelters & Radio signals';
            return (
              <div key={role} className={`bstore-role-card ${!roleUnlocked ? 'is-locked' : ''}`}>
                <div className="bstore-role-stage">
                  {roleUnlocked ? (
                    <span className="bstore-count">×{count}</span>
                  ) : (
                    <span className="bstore-lock-badge">Locked</span>
                  )}
                  <ModelThumb kind={ROLE_THUMB[role]} label={meta.label} className="bstore-role-img" />
                </div>
                <div className="bstore-role-body">
                  <div className="bstore-role-head">
                    <span className="bstore-role-ico">
                      <Icon name={PROFESSION_ICON[role]} size={20} />
                    </span>
                    <div>
                      <b>{meta.label}</b>
                      <small>{roleUnlocked ? `${count} in camp` : 'Locked role'}</small>
                    </div>
                  </div>
                  <p className="bstore-role-desc">{meta.roleDesc}</p>
                  <div className="bstore-chips">
                    {ROLE_DUTIES[role].map((duty) => (
                      <span key={duty} className="bstore-chip">
                        {duty}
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
            <div className="bstore-cats" role="tablist" aria-label="Building categories">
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
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="bstore-grid">
            {types.map((t) => {
              const d = BUILDING_DEFS[t];
              const locked = !isUnlocked(t);
              const short = !locked && materials < d.cost;
              const isFlipped = Boolean(flipped[t]);
              const builtCount = world.buildings.filter(
                (b) => b.type === t && b.state === 'operational',
              ).length;
              const reqProf = BUILDING_PROFESSION[t];
              const docPage = campPageId(t);
              return (
                <div
                  key={t}
                  className={`bstore-flip ${isFlipped ? 'is-flipped' : ''} ${highlight === t ? 'is-coached' : ''} ${short ? 'is-short' : ''} ${locked ? 'is-locked' : ''}`}
                >
                  <div className="bstore-flip-inner">
                    {/* FRONT FACE: 3D rendered model + key stats + ! flip button */}
                    <div
                      className="bstore-face bstore-front"
                      role="button"
                      tabIndex={0}
                      onClick={() => choose(t)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          choose(t);
                        }
                      }}
                    >
                      <button
                        type="button"
                        className="bstore-info-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFlip(t);
                        }}
                        title="Details"
                        aria-label={`Details for ${d.label}`}
                      >
                        i
                      </button>
                      {locked ? (
                        <span className="bstore-lock-badge">Locked</span>
                      ) : (
                        builtCount > 0 && <span className="bstore-count">×{builtCount}</span>
                      )}
                      <div className="bstore-thumb-wrap">
                        <ModelThumb kind={t} label={d.label} className="bstore-img" />
                      </div>
                      <div className="bstore-front-info">
                        <div className="bstore-title-row">
                          <b>{d.label}</b>
                          <span className={`cost ${short ? 'is-short' : ''}`}>
                            <Icon name="materials" size={14} /> {d.cost}
                          </span>
                        </div>
                        {locked ? (
                          <div className="bstore-lock-hint">{UNLOCK_HINT[t] ?? 'Locked blueprint'}</div>
                        ) : (
                          <div className="bstore-io-box">
                            <span className="bstore-io-in">
                              <small>IN</small> {d.io.inputs || 'None'}
                            </span>
                            <span className="bstore-io-arrow">→</span>
                            <span className="bstore-io-out">
                              <small>OUT</small> {d.io.outputs}
                            </span>
                          </div>
                        )}
                        <div className="bstore-chips">
                          {d.powerKw !== 0 && (
                            <span className={`bstore-chip ${d.powerKw < 0 ? 'is-good' : ''}`}>
                              ⚡ {d.powerKw < 0 ? `+${-d.powerKw} kW` : `${d.powerKw} kW`}
                            </span>
                          )}
                          {d.storage > 0 && <span className="bstore-chip is-good">+{d.storage} Cap</span>}
                          {d.housing > 0 && <span className="bstore-chip is-good">+{d.housing} Beds</span>}
                          {reqProf && (
                            <span className="bstore-chip">
                              <Icon name={PROFESSION_ICON[reqProf]} size={13} />{' '}
                              {PROFESSION_META[reqProf].label}
                            </span>
                          )}
                          {d.programmable && <span className="bstore-chip is-code">&lt;/&gt; Code</span>}
                          <span className="bstore-chip is-dim">
                            {d.padW}×{d.padD}m
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* BACK FACE: Full Docs-style specs, I/O, footprint, If it stops & Build/Docs actions */}
                    <div className="bstore-face bstore-back">
                      <div className="bstore-back-head">
                        <b>{d.label}</b>
                        <button
                          type="button"
                          className="bstore-info-btn is-back"
                          onClick={() => toggleFlip(t)}
                          title="Back to preview"
                          aria-label={`Back to ${d.label} preview`}
                        >
                          ↩
                        </button>
                      </div>
                      <p className="bstore-back-desc">{d.io.process}</p>
                      <div className="bstore-back-specs">
                        <div>
                          <span>Inputs</span>
                          <b>{d.io.inputs || 'None'}</b>
                        </div>
                        <div>
                          <span>Output</span>
                          <b>{d.io.outputs}</b>
                        </div>
                        <div>
                          <span>Routes to</span>
                          <b>{d.io.routeTo}</b>
                        </div>
                        <div>
                          <span>Size / Power</span>
                          <b>
                            {d.padW}×{d.padD}m · {d.powerKw < 0 ? `+${-d.powerKw} kW` : `${d.powerKw} kW`}
                          </b>
                        </div>
                      </div>
                      {BUILDING_IF_STOPPED[t] && (
                        <p className="bstore-back-warn">
                          <b>If it stops:</b> {BUILDING_IF_STOPPED[t]}
                        </p>
                      )}
                      <div className="bstore-back-actions">
                        <button
                          type="button"
                          className={`kit kit-sm ${locked || short ? 'kit-cream' : 'kit-amber'}`}
                          disabled={locked}
                          onClick={() => choose(t)}
                        >
                          {locked ? 'Locked' : `Build (${d.cost} Mat)`}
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
                            Docs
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
            Click any unlocked building to place it · Click <b>i</b> on any card to flip it for full specs.
          </p>
        </>
      )}
    </PanelFrame>
  );
}

// ───────────────────────────── Code Repository (P panel) ─────────────────────────────

const PROGRAMMABLE_BUILDINGS: BuildingType[] = ['workshop', 'farm', 'water'];

export function ProgramsPanel({ world }: { world: GameWorld }) {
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
      useGame.getState().toast(`Assigned "${script.name}" to ${world.machine(id)?.name ?? id}`, 'good');
      useGame.getState().bump();
      play('click');
    } else if (kind === 'building') {
      const b = world.building(id);
      if (b) {
        b.codeDraft = script.source;
        const res = world.runBuildingCode(b.id, script.source);
        useGame
          .getState()
          .toast(res.ok ? `Assigned "${script.name}" to ${b.name}` : res.status, res.ok ? 'good' : 'warn');
        useGame.getState().bump();
        play(res.ok ? 'click' : 'error');
      }
    }
  };

  const createNewScript = () => {
    const scope: ScriptScope = filter === 'building' ? 'building' : 'machine';
    const created = saveToVault({
      name: `New ${scope} script`,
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

  return (
    <PanelFrame title="Code Repository" icon="programs" wide>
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
          Saved Scripts <small>{loadVault().length}</small>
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
          Active Devices <small>{world.machines.length + programmableBuildings.length}</small>
        </button>
      </div>

      {tab === 'scripts' ? (
        <div className="repo-body">
          <div className="repo-toolbar">
            <div className="repo-filters" role="group" aria-label="Filter scripts">
              {(['all', 'machine', 'building'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`kit kit-sm ${filter === f ? 'kit-amber' : 'kit-cream'}`}
                  onClick={() => setFilter(f)}
                >
                  {f === 'all' ? 'All' : f === 'machine' ? 'Machines' : 'Buildings'}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="repo-search"
              placeholder="Search scripts..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search saved scripts"
            />
            <button type="button" className="kit kit-teal kit-sm" onClick={createNewScript}>
              + New
            </button>
          </div>

          {scripts.length === 0 ? (
            <p className="repo-empty">
              No saved scripts yet. Click <b>Save</b> in any terminal or <b>+ New</b> above to store scripts
              across chapters.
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
                          OK
                        </button>
                      </form>
                    ) : (
                      <div className="grow">
                        <b>
                          {s.pinned ? '★ ' : ''}
                          {s.name}
                        </b>
                        <small>
                          {s.scope === 'building' ? 'Building' : 'Machine'} ·{' '}
                          {new Date(s.updatedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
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
                      title={s.pinned ? 'Unpin' : 'Pin'}
                    >
                      {s.pinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      className="kit kit-cream kit-sm"
                      onClick={() => {
                        setRenamingId(s.id);
                        setRenameText(s.name);
                      }}
                    >
                      Rename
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
                      Duplicate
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
                      Delete
                    </button>
                  </div>
                  <pre className="repo-preview">{s.source.split('\n').slice(0, 4).join('\n')}</pre>
                  <div className="repo-assign">
                    <label>
                      <span>Assign to:</span>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          assignScriptTo(s, e.target.value);
                          e.target.value = '';
                        }}
                      >
                        <option value="" disabled>
                          Choose device…
                        </option>
                        {s.scope === 'machine' &&
                          world.machines
                            .filter((m) => m.state !== 'broken' && m.state !== 'malfunction')
                            .map((m) => (
                              <option key={m.id} value={`machine:${m.id}`}>
                                {m.name}
                              </option>
                            ))}
                        {s.scope === 'building' &&
                          programmableBuildings.map((b) => (
                            <option key={b.id} value={`building:${b.id}`}>
                              {b.name}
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
                  <b>{m.name}</b>
                  <small>
                    Machine · {p ? p.name : 'No program'} · {m.state}
                    {m.stats.trips > 0 ? ` · ${m.stats.delivered} delivered` : ''}
                  </small>
                </div>
                <button
                  className="kit kit-cream kit-sm"
                  onClick={() => focusOn(world, { kind: 'machine', id: m.id })}
                >
                  Find
                </button>
                {m.state !== 'broken' && m.state !== 'malfunction' && (
                  <button
                    className="kit kit-cream kit-sm"
                    onClick={() => {
                      useGame.setState({ panel: null });
                      openCode(world, m.id);
                    }}
                  >
                    Code
                  </button>
                )}
              </li>
            );
          })}
          {programmableBuildings.map((b) => (
            <li key={b.id} className="list-row">
              <span className={`state-dot sd-${b.powered ? 'running' : 'idle'}`} />
              <div className="grow">
                <b>{b.name}</b>
                <small>
                  Building · {b.codeSource ? 'Custom script' : 'Default'} ·{' '}
                  {b.codeStatus ?? (b.powered ? 'Online' : 'No power')}
                </small>
              </div>
              <button
                className="kit kit-cream kit-sm"
                onClick={() => focusOn(world, { kind: 'building', id: b.id })}
              >
                Find
              </button>
              <button
                className="kit kit-cream kit-sm"
                onClick={() => {
                  useGame.setState({
                    panel: null,
                    selection: { kind: 'building', id: b.id },
                    terminalBuildingId: b.id,
                    terminalMachineId: null,
                  });
                  play('click');
                }}
              >
                Code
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
    <PanelFrame title="Library" icon="library" wide>
      <div className="manual-tabs" role="tablist">
        {(Object.keys(TAB_CATS) as ManualTab[]).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? 'on' : ''}
            onClick={() => {
              setTab(t);
              play('click');
            }}
          >
            {TAB_LABEL[t]}
            <small>{open.filter((e) => TAB_CATS[t].includes(e.category)).length}</small>
          </button>
        ))}
      </div>
      <div className="library">
        <nav className="lib-index" aria-label="Pages">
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
                {e.title}
              </button>
            );
          })}
          {lockedInTab > 0 && <p className="muted lib-locked">{lockedInTab} more to find.</p>}
        </nav>
        {shown ? (
          <ManualPage world={world} entry={shown} insert={insert} key={shown.id} />
        ) : (
          <p className="muted">Nothing here yet. Keep playing: the valley will teach you.</p>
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
  const bt = campPageType(entry.id);
  const def = bt ? BUILDING_DEFS[bt] : null;
  const built = bt ? world.buildings.filter((b) => b.type === bt && b.state === 'operational') : [];
  const stopped = bt ? built.filter((b) => describeBuilding(world, b).why).length : 0;
  const hasMore = entry.more && world.flags.has(entry.more.unlockFlag);

  if (bt && def) {
    return (
      <article className="lib-entry lib-bld-page">
        <div className="lib-bld-hero">
          <BuildingThumbnail type={bt} label={def.label} />
          <div className="lib-bld-meta">
            <div className="lib-bld-title-row">
              <h3>{entry.title}</h3>
              <span className="lib-camp-badge">
                In camp: <b>{built.length}</b>
                {stopped > 0 && <em> · {stopped} stopped</em>}
              </span>
            </div>
            <p className="lib-summary">{entry.summary}</p>
            <div className="lib-stats">
              {def.cost > 0 && (
                <span className="lib-stat">
                  <Icon name="materials" size={14} /> {def.cost} Materials
                </span>
              )}
              {def.powerKw !== 0 && (
                <span className={`lib-stat ${def.powerKw < 0 ? 'is-good' : ''}`}>
                  <Icon name="power" size={14} />{' '}
                  {def.powerKw < 0 ? `+${-def.powerKw} kW` : `${def.powerKw} kW`}
                </span>
              )}
              {def.storage > 0 && (
                <span className="lib-stat is-good">
                  <Icon name="storage" size={14} /> +{def.storage} Storage
                </span>
              )}
              {def.housing > 0 && (
                <span className="lib-stat is-good">
                  <Icon name={BUILDING_ICON.shelter ?? 'build'} size={14} /> +{def.housing} Beds
                </span>
              )}
              {def.jobs > 0 && (
                <span className="lib-stat">
                  <Icon name="people" size={14} /> {def.jobs} {def.jobs === 1 ? 'Worker' : 'Workers'}
                </span>
              )}
              <span className="lib-stat">
                {def.padW}×{def.padD}m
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
                Show on Map
              </button>
            )}
          </div>
        </div>

        <div className="lib-flow-box">
          <div className="lib-flow-head">
            <span>How it works</span>
            <small>Routes to: {def.io.routeTo}</small>
          </div>
          <RecipeStrip type={bt} size="md" showTag={false} />
        </div>

        <div className="lib-callouts">
          {entry.when && (
            <div className="lib-callout is-when">
              <b>When to build</b>
              <p>{entry.when}</p>
            </div>
          )}
          <div className="lib-callout is-warn">
            <b>If it stops</b>
            <p>{BUILDING_IF_STOPPED[bt]}</p>
          </div>
        </div>

        {entry.examples.map((ex) => (
          <Example key={ex.label} label={ex.label} code={ex.code} insert={insert} />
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
      <h3>{entry.title}</h3>
      <p className="lib-summary">{entry.summary}</p>
      {entry.when && (
        <p className="lib-when">
          <b>Build one:</b> {entry.when}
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
              <span>1</span> Full Code
            </div>
          )}
          <Example label={primaryExample.label} code={primaryExample.code} insert={insert} />
        </section>
      )}

      {/* Optional 2. Adding to Previous Code (Before → After) — right at the top */}
      {buildOn && isCodeDoc && (
        <section className="doc-sec">
          <div className="doc-sec-head">
            <span>2</span> Adding to Previous Code
          </div>
          <BuildOnDiff guide={buildOn} insert={insert} />
        </section>
      )}

      {/* 2 or 3. Sequential Game Visual Walkthrough */}
      {isCodeDoc && (
        <section className="doc-sec">
          <div className="doc-sec-head">
            <span>{2 + offset}</span> Step-by-Step in the Valley
          </div>
          <ConceptDiagram id={entry.id} />
        </section>
      )}

      {/* 3 or 4. Piece-by-Piece Code Breakdown */}
      {primaryExample && isCodeDoc && (
        <section className="doc-sec">
          <div className="doc-sec-head">
            <span>{3 + offset}</span> Code Breakdown (Line by Line)
          </div>
          <CodeBreakdown code={primaryExample.code} label={primaryExample.label} />
        </section>
      )}

      {/* 4 or 5. Second Practical Example */}
      {secondaryExamples.length > 0 && (
        <section className="doc-sec">
          {isCodeDoc && (
            <div className="doc-sec-head">
              <span>{4 + offset}</span> Another Example
            </div>
          )}
          {secondaryExamples.map((ex) => (
            <Example key={ex.label} label={ex.label} code={ex.code} insert={insert} />
          ))}
        </section>
      )}

      {entry.mistakes && (
        <div className="lib-mistakes">
          <b>Watch out</b>
          <ul>
            {entry.mistakes.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {(entry.body.length > 0 || hasMore) && (
        <details className="lib-details">
          <summary>Read more</summary>
          {entry.body.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {hasMore && entry.more && (
            <div className="lib-more">
              <h4>More: {entry.more.title}</h4>
              {entry.more.body.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
              {entry.more.examples.map((ex) => (
                <Example key={ex.label} label={ex.label} code={ex.code} insert={insert} />
              ))}
            </div>
          )}
        </details>
      )}
      <small className="lib-source">Found: {entry.source}</small>
    </article>
  );
}

function BuildOnDiff({
  guide,
  insert,
}: {
  guide: BuildOnExample;
  insert: ((t: string) => void) | null;
}) {
  const [copied, setCopied] = useState(false);
  const afterCode = guide.after.map((l) => l.code).join('\n');
  const copyAfter = () => {
    void navigator.clipboard?.writeText(afterCode).catch(() => undefined);
    setCopied(true);
    play('click');
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="doc-buildon">
      <div className="doc-buildon-title">{guide.fromLabel}</div>
      <div className="doc-buildon-col">
        <div className="doc-buildon-col-head is-after">
          <span>
            Full upgraded code <em className="doc-diff-legend">(+ green = added)</em>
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
                Insert
              </button>
            )}
            <button type="button" className="doc-diff-btn" onClick={copyAfter}>
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </span>
        </div>
        <pre className="doc-buildon-code">
          {guide.after.map((line, i) => (
            <span key={i} className={`doc-diff-line ${line.added ? 'is-added' : ''}`}>
              <span className="doc-diff-mark" aria-hidden>
                {line.added ? '+' : ' '}
              </span>
              <span>{line.code || ' '}</span>
            </span>
          ))}
        </pre>
      </div>
      <p className="doc-buildon-tip">
        <b>Where it goes:</b> {guide.tip}
      </p>
      {guide.watchOut && (
        <p className="doc-buildon-warn">
          <b>Watch out:</b> {guide.watchOut}
        </p>
      )}
    </div>
  );
}

function CodeBreakdown({ code, label }: { code: string; label: string }) {
  return (
    <ol className="ex-lines" aria-label={`Line-by-line breakdown of ${label}`}>
      {code.split('\n').map((raw, idx) => {
        const leadingSpaces = raw.match(/^\s*/)?.[0].length ?? 0;
        const depth = Math.min(2, Math.floor(leadingSpaces / 4));
        const trimmed = raw.trim();
        if (!trimmed) return null;
        return (
          <li key={idx} className={`ex-row is-d${depth}`}>
            <span className="ex-ln">{idx + 1}</span>
            <div className="ex-content">
              <code className="ex-code">{trimmed}</code>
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
            Use it
          </button>
        ) : (
          <button
            className="kit kit-cream kit-sm"
            onClick={() => {
              void navigator.clipboard?.writeText(code);
              useGame.getState().toast('Example copied. Open a machine’s code to paste it.', 'info');
            }}
          >
            Copy
          </button>
        )}
      </figcaption>
      <pre>{code}</pre>
    </figure>
  );
}

// ───────────────────────────── Settings ─────────────────────────────

export function SettingsPanel({ onClose }: { onClose?: () => void }) {
  const settings = useGame((s) => s.settings);
  const update = useGame((s) => s.updateSettings);
  const profile = useGame((s) => s.profile);
  const updateProfile = useGame((s) => s.updateProfile);
  const [nameDraft, setNameDraft] = useState(profile.name ?? '');
  const [journalCleared, setJournalCleared] = useState(false);
  const [clearOnNew, setClearOnNew] = useState(() => clearJournalOnNewGameEnabled());
  const bridge = getAssistantBridge();
  const assistant = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot, bridge.getSnapshot);

  const commitProfile = (patch: Partial<typeof profile>) => {
    updateProfile(patch);
    getAssistantBridge().sendHello();
  };
  return (
    <PanelFrame title="Settings" icon="gear" onClose={onClose}>
      <div className="form">
        <label className="field">
          <span>Text size</span>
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
          <span>Volume</span>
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
          <span>HUB speaks aloud (text stays on screen)</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            data-testid="settings-hub-chat-voice"
            checked={settings.hubChatVoice}
            disabled={!settings.hubVoice}
            onChange={(e) => update({ hubChatVoice: e.target.checked })}
          />
          <span>HUB also reads replies to typed questions</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            data-testid="settings-hub-mic"
            checked={settings.hubMic}
            onChange={(e) => update({ hubMic: e.target.checked })}
          />
          <span>Talk to HUB with the microphone</span>
        </label>
        <label className="field">
          <span>Graphics</span>
          <select
            value={settings.quality}
            onChange={(e) => update({ quality: e.target.value as GraphicsQualityPreset })}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.reducedMotion}
            onChange={(e) => update({ reducedMotion: e.target.checked })}
          />
          <span>Reduce motion (fewer particles, no camera swoops)</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.leftDragPan}
            onChange={(e) => update({ leftDragPan: e.target.checked })}
          />
          <span>Left-drag to pan camera</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.edgeScroll}
            onChange={(e) => update({ edgeScroll: e.target.checked })}
          />
          <span>Move the camera at screen edges</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.dyslexicFont}
            onChange={(e) => update({ dyslexicFont: e.target.checked })}
          />
          <span>Easier-to-read text (wider spacing)</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={Boolean(settings.briefConceptCards)}
            onChange={(e) => update({ briefConceptCards: e.target.checked })}
          />
          <span>Brief concept cards (faster for coders)</span>
        </label>
        <div className="profile-section" data-testid="settings-profile">
          <h4>Player Profile (HUB Assistant)</h4>
          <label className="field">
            <span>Hero name</span>
            <input
              type="text"
              dir="auto"
              maxLength={MAX_PLAYER_NAME_LENGTH}
              placeholder="You"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => commitProfile({ name: nameDraft })}
            />
          </label>
          <label className="field">
            <span>Age group</span>
            <select
              value={profile.age_band ?? ''}
              onChange={(e) =>
                commitProfile({
                  age_band: (e.target.value || null) as AgeBand | null,
                })
              }
            >
              <option value="">Skipped</option>
              {AGE_BAND_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Coding level</span>
            <select
              value={profile.experience ?? ''}
              onChange={(e) =>
                commitProfile({
                  experience: (e.target.value || null) as Experience | null,
                })
              }
            >
              <option value="">Skipped</option>
              {EXPERIENCE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <p className="muted profile-memory-note">
            HUB remembers a short summary of how you play across sessions, so it can pick up your pace next
            time. This is not a transcript of your chat or your code.
          </p>
          <button
            type="button"
            className="kit kit-cream"
            data-testid="settings-forget-memory"
            disabled={assistant.status !== 'connected'}
            title={
              assistant.status === 'connected'
                ? 'Erase the summary HUB saved about how you play'
                : 'Assistant is offline'
            }
            onClick={() => bridge.forgetMe()}
          >
            Clear Assistant Memory
          </button>
          {assistant.memoryClearedAt !== null && (
            <p className="profile-memory-cleared" role="status" data-testid="settings-memory-cleared">
              Assistant memory cleared.
            </p>
          )}
          <button
            type="button"
            className="kit kit-cream"
            onClick={() => useGame.setState({ panel: 'parent-report' })}
          >
            {reportLabelsForAudience(reportAudienceForAge(profile.age_band)).buttonEn}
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
            <span>Clear the learning journal when starting a new game</span>
          </label>
          <button
            type="button"
            className="kit kit-cream"
            onClick={() => {
              clearLearningJournal();
              setJournalCleared(true);
            }}
          >
            Clear learning journal
          </button>
          {journalCleared && <p className="profile-memory-cleared">Learning journal cleared on this device.</p>}
        </div>
      </div>
      <details className="keys">
        <summary>Controls</summary>
        <dl>
          <dt>Right-click</dt>
          <dd>Walk / work with something</dd>
          <dt>Left-click</dt>
          <dd>Select</dd>
          <dt>Left-drag / Middle-drag / WASD</dt>
          <dd>Move camera</dd>
          <dt>Wheel · + / - · Z / X · 0</dt>
          <dd>Zoom · reset zoom</dd>
          <dt>Shift+drag / Q / E</dt>
          <dd>Rotate camera</dd>
          <dt>Space · 1 2 3</dt>
          <dd>Pause · speed</dd>
          <dt>B P L I K</dt>
          <dd>Camp Shop · Machines · Library · Report · Logs</dd>
          <dt>V · Shift · G · N · X</dt>
          <dd>Scout Buggy · boost · scan · lights · horn</dd>
          <dt>C · F · H · ?</dt>
          <dd>Open code · find yourself · hint · Ask HUB</dd>
        </dl>
      </details>
    </PanelFrame>
  );
}

// ───────────────────────────── Chapter Selector (Testing) ─────────────────────────────

export function ChapterSelectPanel({ onClose }: { onClose: () => void }) {
  return (
    <PanelFrame title="Chapter select" icon="star" onClose={onClose}>
      <p className="muted" style={{ margin: '0 0 0.65rem' }}>
        Start any chapter with its camp, machines and concepts already set up. Your current save is not
        touched until the new run saves.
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
            <b>{c.label}</b>
            <small>{c.desc}</small>
          </button>
        ))}
      </div>
    </PanelFrame>
  );
}

// ───────────────────────────── Pause menu ─────────────────────────────

export function PauseMenu() {
  const [sub, setSub] = useState<'menu' | 'settings' | 'chapters'>('menu');
  const profile = useGame((s) => s.profile);
  const reportLabels = reportLabelsForAudience(reportAudienceForAge(profile.age_band));
  const info = saveInfo();
  if (sub === 'settings') return <SettingsPanel onClose={() => setSub('menu')} />;
  if (sub === 'chapters') return <ChapterSelectPanel onClose={() => setSub('menu')} />;
  return (
    <div className="modal-scrim">
      <section className="pause card" role="dialog" aria-label="Paused">
        <h2>Paused</h2>
        <button className="kit kit-amber kit-wide" onClick={() => useGame.setState({ panel: null })}>
          Resume
        </button>
        <button className="kit kit-teal kit-wide" onClick={() => setSub('chapters')}>
          Chapter select
        </button>
        <button className="kit kit-cream kit-wide" onClick={() => saveGame()}>
          Save game
        </button>
        <button
          className="kit kit-cream kit-wide"
          disabled={!info}
          onClick={() => loadGame()}
          title={info ? `${info.label}` : 'No save yet'}
        >
          Load last save
        </button>
        <button className="kit kit-cream kit-wide" onClick={() => setSub('settings')}>
          Settings
        </button>
        <button
          type="button"
          className="kit kit-teal kit-wide"
          data-testid="open-parent-report"
          onClick={() => useGame.setState({ panel: 'parent-report' })}
        >
          {reportLabels.buttonEn}
        </button>
        <button
          className="kit kit-rust kit-wide"
          onClick={() => {
            saveGame(true);
            quitToTitle();
          }}
        >
          Save and quit to title
        </button>
        {info && (
          <small className="muted">
            Last save: {info.label} · {new Date(info.savedAt).toLocaleString()}
          </small>
        )}
      </section>
    </div>
  );
}
