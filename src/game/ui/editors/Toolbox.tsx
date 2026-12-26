import { useState } from 'react';
import { play } from '../../audio/sfx';
import { pageOpen } from '../../content/library';
import { TOOL_GROUP_LABEL, TOOLBOX, type ToolGroup, type ToolItem } from '../../content/toolbox';
import { displayInlineCode, displayPlace, useCodeLanguage, useI18n } from '../../i18n';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { openLibrary } from '../actions';
import { Icon } from '../Icons';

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
  const { t: tr } = useI18n();
  const codeLang = useCodeLanguage();
  useGame((s) => s.version);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const groups: ToolGroup[] =
    context === 'building' ? ['building', 'checks', 'words'] : ['commands', 'checks', 'words'];
  const q = query.trim().toLowerCase();
  const items = TOOLBOX.filter((t) => {
    if (!groups.includes(t.group)) return false;
    if (!q) return true;
    const meaning = tr(`toolbox.item.${t.id}.meaning`, undefined, t.meaning);
    const labelDisp = displayInlineCode(t.label, codeLang);
    return `${t.label} ${labelDisp} ${t.meaning} ${meaning}`.toLowerCase().includes(q);
  });
  const found = TOOLBOX.filter((t) => groups.includes(t.group) && toolUnlocked(world, t)).length;
  const total = TOOLBOX.filter((t) => groups.includes(t.group)).length;
  const places = world.placeNames().filter((p) => !p.startsWith('central') && p !== 'construction site');
  const close = () => {
    useGame.setState({ toolboxOpen: false });
    play('click');
  };

  return (
    <aside className={`toolbox card${collapsed ? ' is-collapsed' : ''}`} aria-label={tr('toolbox.aria')}>
      <header className="tbx-head">
        <Icon name="text" size={22} />
        <div>
          <strong>{tr('toolbox.title')}</strong>
          <small>{tr('toolbox.subtitle', { found, total })}</small>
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
        <button className="kit-sq kit-cream" onClick={close} aria-label={tr('toolbox.closeAria')} title={tr('common.close')}>
          <Icon name="close" size={16} />
        </button>
      </header>
      <input
        className="tbx-search"
        placeholder={tr('toolbox.searchPlaceholder')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={tr('toolbox.searchAria')}
      />
      <div className="tbx-body">
        {groups.map((g) => {
          const list = items.filter((t) => t.group === g);
          if (list.length === 0) return null;
          return (
            <section key={g} className="tbx-group">
              <h4>{tr(`toolbox.group.${g}`, undefined, TOOL_GROUP_LABEL[g])}</h4>
              {list.map((t) => {
                const open = toolUnlocked(world, t);
                const meaning = tr(`toolbox.item.${t.id}.meaning`, undefined, t.meaning);
                return (
                  <div key={t.id} className={`tbx-item ${open ? '' : 'is-locked'}`}>
                    <button
                      className="tbx-code"
                      disabled={!open || !onInsert}
                      onClick={() => {
                        onInsert?.(t.code);
                        play('click');
                      }}
                      title={open ? tr('toolbox.addTitle') : tr('toolbox.notFoundTitle')}
                    >
                      {open ? displayInlineCode(t.label, codeLang) : '🔒 ' + displayInlineCode(t.label, codeLang)}
                    </button>
                    <p>
                      {open ? meaning : tr('toolbox.notFoundDesc')}
                      {open && t.page && pageOpen(world, t.page) && (
                        <button
                          className="tbx-more"
                          onClick={() => {
                            openLibrary(t.page, true);
                            play('click');
                          }}
                        >
                          {tr('toolbox.learnMore')}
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
            <h4>{tr('toolbox.placesTitle')}</h4>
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
                  {displayPlace(p, codeLang)}
                </button>
              ))}
            </div>
            <p className="tbx-tip">{tr('toolbox.placesTip')}</p>
          </section>
        )}
      </div>
    </aside>
  );
}
