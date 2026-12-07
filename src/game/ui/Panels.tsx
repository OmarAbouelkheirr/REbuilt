import { useState } from 'react';
import { play, setVolume } from '../audio/sfx';
import { CAST } from '../content/cast';
import { CATEGORY_LABEL, LIBRARY, libraryEntry, type LibraryCategory } from '../content/library';
import { loadGame, quitToTitle, saveGame, saveInfo } from '../session';
import { BUILDING_DEFS, type BuildingType } from '../sim/defs';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { focusOn, openCode } from './actions';
import { BUILDING_ICON } from './iconMaps';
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

// ───────────────────────────── Build menu ─────────────────────────────

export function BuildMenu({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  const freePlay = useGame((s) => s.director?.s.phase === 'free');
  const materials = world.totalStock('materials');
  const types = (Object.keys(BUILDING_DEFS) as BuildingType[]).filter((t) => {
    const d = BUILDING_DEFS[t];
    return (
      d.buildable &&
      (freePlay || !d.requires || world.flags.has(d.requires) || world.library.has(d.requires))
    );
  });
  const highlight = useGame((s) => s.buildHighlight);
  const choose = (type: BuildingType) => {
    useGame.setState({ placing: { type, rot: 0 }, panel: null, selection: null, buildHighlight: null });
    play('click');
  };
  return (
    <PanelFrame title="Build" icon="build">
      <div className="build-grid">
        {types.length === 0 && (
          <p className="muted" style={{ gridColumn: '1 / -1', margin: '0.5rem 0' }}>
            No blueprints unlocked yet — keep progressing through the current chapter to unlock your first building!
          </p>
        )}
        {types.map((t) => {
          const d = BUILDING_DEFS[t];
          const short = materials < d.cost;
          return (
            <button
              key={t}
              className={`build-card ${highlight === t ? 'is-coached' : ''} ${short ? 'is-short' : ''}`}
              onClick={() => choose(t)}
            >
              <span className="build-thumb">
                <Icon name={BUILDING_ICON[t] ?? 'build'} size={48} />
              </span>
              <b>{d.label}</b>
              <span className="build-tags">
                <span className={`cost ${short ? 'is-short' : ''}`}>
                  <Icon name="materials" size={16} /> {d.cost}
                </span>
                {d.powerKw > 0 && (
                  <span className="cost cost-power">
                    <Icon name="power" size={16} /> {d.powerKw}
                  </span>
                )}
                {d.powerKw < 0 && (
                  <span className="cost cost-power">
                    <Icon name="power" size={16} /> +{-d.powerKw}
                  </span>
                )}
              </span>
              {d.dependsOn && (
                <span className="cost cost-power" style={{ alignSelf: 'flex-start', whiteSpace: 'nowrap' }}>
                  Needs: {BUILDING_DEFS[d.dependsOn].label}
                </span>
              )}
              <p>{d.blurb}</p>
              <small className="build-io">
                <b>In:</b> {d.io.inputs} · <b>Out:</b> {d.io.outputs}
              </small>
            </button>
          );
        })}
      </div>
      <p className="tip">
        You have <b>{materials}</b> Materials. Click a card, then flat ground. <b>Tip:</b> Settlers carry 1
        Material at a time — program <b>Cart-1</b> to <code>go to &lt;building name&gt;</code> +{' '}
        <code>drop all</code> (4 per trip) so builders work nonstop!
      </p>
    </PanelFrame>
  );
}

// ───────────────────────────── Programs ─────────────────────────────

export function ProgramsPanel({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  return (
    <PanelFrame title="Machines" icon="programs">
      <ul className="list">
        {world.machines.map((m) => {
          const p = m.programId ? world.program(m.programId) : undefined;
          return (
            <li key={m.id} className="list-row">
              <span className={`state-dot sd-${m.state}`} />
              <div className="grow">
                <b>{m.name}</b>
                <small>
                  {p ? p.name : 'No program'} · {m.state}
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
      </ul>
    </PanelFrame>
  );
}

// ───────────────────────────── People ─────────────────────────────

export function RosterPanel({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  return (
    <PanelFrame title="People" icon="people">
      <ul className="list">
        {world.settlers.map((s) => (
          <li key={s.id} className="list-row">
            <span className="badge badge-sm" style={{ background: `var(--ui-${CAST[s.role].color})` }}>
              {s.name.slice(0, 1)}
            </span>
            <div className="grow">
              <b>{s.name}</b>
              <small>
                {s.job} · {Math.round(s.morale)}% morale{s.hungry ? ' · hungry' : ''}
                {!s.homeId ? ' · no home' : ''}
              </small>
            </div>
            <button
              className="kit kit-cream kit-sm"
              onClick={() => {
                useGame.setState({ selection: { kind: 'settler', id: s.id }, panel: null });
                focusOn(world, { kind: 'settler', id: s.id });
              }}
            >
              Find
            </button>
          </li>
        ))}
      </ul>
    </PanelFrame>
  );
}

// ───────────────────────────── Library ─────────────────────────────

export function LibraryPanel({ world }: { world: GameWorld }) {
  const selected = useGame((s) => s.libraryEntry);
  const insert = useGame((s) => s.editorInsert);
  const unlocked = LIBRARY.filter((e) => world.library.has(e.id));
  const entry = (selected && world.library.has(selected) ? libraryEntry(selected) : undefined) ?? unlocked[0];
  const locked = LIBRARY.length - unlocked.length;
  const groups = (Object.keys(CATEGORY_LABEL) as LibraryCategory[])
    .map((cat) => ({ cat, entries: unlocked.filter((e) => e.category === cat) }))
    .filter((g) => g.entries.length > 0);
  return (
    <PanelFrame title="Library" icon="library" wide>
      <div className="library">
        <nav className="lib-index" aria-label="Library entries">
          {groups.map((g) => (
            <div key={g.cat} className="lib-group">
              <small className="label">{CATEGORY_LABEL[g.cat]}</small>
              {g.entries.map((e) => (
                <button
                  key={e.id}
                  className={`lib-item lib-${e.category} ${entry?.id === e.id ? 'on' : ''}`}
                  onClick={() => {
                    useGame.setState({ libraryEntry: e.id });
                    play('click');
                  }}
                >
                  {e.replay && <Icon name="replay" size={18} />}
                  {e.title}
                </button>
              ))}
            </div>
          ))}
          {locked > 0 && <p className="muted lib-locked">{locked} more to find in the valley.</p>}
        </nav>
        {entry ? (
          <article className="lib-entry" key={entry.id}>
            <small className="lib-source">From: {entry.source}</small>
            <h3>{entry.title}</h3>
            <p className="lib-summary">{entry.summary}</p>
            {entry.replay && (
              <ProgramReplay world={world} code={entry.replay.code} machine={entry.replay.machine} />
            )}
            {entry.body.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {entry.examples.map((ex) => (
              <Example key={ex.label} label={ex.label} code={ex.code} insert={insert} />
            ))}
            {entry.mistakes && (
              <div className="lib-mistakes">
                <b>Common mix-ups</b>
                <ul>
                  {entry.mistakes.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
            {entry.more && world.flags.has(entry.more.unlockFlag) && (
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
          </article>
        ) : (
          <p className="muted">Nothing here yet. Machines and people in the valley will teach you.</p>
        )}
      </div>
    </PanelFrame>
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
      </div>
      <details className="keys">
        <summary>Controls</summary>
        <dl>
          <dt>Right-click</dt>
          <dd>Walk / work with something</dd>
          <dt>Left-click</dt>
          <dd>Select</dd>
          <dt>WASD, arrows, middle-drag</dt>
          <dd>Move camera</dd>
          <dt>Wheel · Q / E</dt>
          <dd>Zoom · rotate</dd>
          <dt>Space · 1 2 3</dt>
          <dd>Pause · speed</dd>
          <dt>B P L O</dt>
          <dd>Build · Programs · Library · People</dd>
          <dt>C · F · H</dt>
          <dd>Open code · find yourself · hint</dd>
        </dl>
      </details>
    </PanelFrame>
  );
}

// ───────────────────────────── Pause menu ─────────────────────────────

export function PauseMenu() {
  const [sub, setSub] = useState<'menu' | 'settings'>('menu');
  const info = saveInfo();
  if (sub === 'settings') return <SettingsPanel onClose={() => setSub('menu')} />;
  return (
    <div className="modal-scrim">
      <section className="pause card" role="dialog" aria-label="Paused">
        <h2>Paused</h2>
        <button className="kit kit-amber kit-wide" onClick={() => useGame.setState({ panel: null })}>
          Resume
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
