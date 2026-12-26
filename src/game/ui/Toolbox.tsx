import { useState } from 'react';
import { play } from '../audio/sfx';
import { pageOpen } from '../content/library';
import { TOOL_GROUP_LABEL, TOOLBOX, type ToolGroup, type ToolItem } from '../content/toolbox';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { openLibrary } from './actions';
import { Icon } from './Icons';

/** Is this word available to the player yet? Free play opens everything. */
function toolUnlocked(world: GameWorld, item: ToolItem): boolean {
  if (!item.unlock) return true;
  return world.library.has(item.unlock) || useGame.getState().director?.s.phase === 'free';
}

/**
 * Everything the player can write, beside the code: click a line to insert it, "?" for its
 * Library page. Locked words stay visible so the player can see what's still to find.
 */
export function Toolbox({
  world,
  context,
  onInsert,
}: {
  world: GameWorld;
  context: 'machine' | 'building';
  onInsert: ((code: string) => void) | null;
}) {
  useGame((s) => s.version);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const groups: ToolGroup[] =
    context === 'building' ? ['building', 'checks', 'words'] : ['commands', 'checks', 'words'];
  const q = query.trim().toLowerCase();
  const items = TOOLBOX.filter(
    (t) => groups.includes(t.group) && (!q || `${t.label} ${t.meaning}`.toLowerCase().includes(q)),
  );
  const found = TOOLBOX.filter((t) => groups.includes(t.group) && toolUnlocked(world, t)).length;
  const total = TOOLBOX.filter((t) => groups.includes(t.group)).length;
  const places = world.placeNames().filter((p) => !p.startsWith('central'));
  const close = () => {
    useGame.setState({ toolboxOpen: false });
    play('click');
  };

  return (
    <aside className={`toolbox card${collapsed ? ' is-collapsed' : ''}`} aria-label="Code toolbox">
      <header className="tbx-head">
        <Icon name="text" size={22} />
        <div>
          <strong>Toolbox</strong>
          <small>
            {found} of {total} found · click a line to add it
          </small>
        </div>
        <button
          type="button"
          className="kit-sq kit-cream tbx-collapse"
          onClick={() => {
            setCollapsed((c) => !c);
            play('click');
          }}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand toolbox' : 'Collapse toolbox'}
          title={collapsed ? 'Expand toolbox' : 'Collapse toolbox'}
        >
          <Icon name={collapsed ? 'up' : 'down'} size={16} />
        </button>
        <button className="kit-sq kit-cream" onClick={close} aria-label="Close toolbox" title="Close">
          <Icon name="close" size={16} />
        </button>
      </header>
      <input
        className="tbx-search"
        placeholder="Search: loop, full, list…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search the toolbox"
      />
      <div className="tbx-body">
        {groups.map((g) => {
          const list = items.filter((t) => t.group === g);
          if (list.length === 0) return null;
          return (
            <section key={g} className="tbx-group">
              <h4>{TOOL_GROUP_LABEL[g]}</h4>
              {list.map((t) => {
                const open = toolUnlocked(world, t);
                return (
                  <div key={t.id} className={`tbx-item ${open ? '' : 'is-locked'}`}>
                    <button
                      className="tbx-code"
                      disabled={!open || !onInsert}
                      onClick={() => {
                        onInsert?.(t.code);
                        play('click');
                      }}
                      title={open ? 'Add to the code' : 'Not found yet'}
                    >
                      {open ? t.label : '🔒 ' + t.label}
                    </button>
                    <p>
                      {open ? t.meaning : 'Not found yet. Keep playing to discover it.'}
                      {open && t.page && pageOpen(world, t.page) && (
                        <button
                          className="tbx-more"
                          onClick={() => {
                            openLibrary(t.page, true);
                            play('click');
                          }}
                        >
                          Learn more
                        </button>
                      )}
                    </p>
                  </div>
                );
              })}
            </section>
          );
        })}
        {!q && (
          <section className="tbx-group">
            <h4>Places you can name</h4>
            <div className="tbx-places">
              {places.map((p) => (
                <button
                  key={p}
                  className="tbx-place"
                  disabled={!onInsert}
                  onClick={() => {
                    onInsert?.(p);
                    play('click');
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
            <p className="tbx-tip">
              Tip: while the code is open, click a building in the world to add its name.
            </p>
          </section>
        )}
      </div>
    </aside>
  );
}
