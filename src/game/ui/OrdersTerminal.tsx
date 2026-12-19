import { useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import type { Diagnostic } from '../../script';
import { assistantEnabled } from '../assistant/assistantBridge';
import { play } from '../audio/sfx';
import { notifyProactiveRun } from '../assistant/proactiveHooks';
import { AssistantChatBody } from './AssistantPanel';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { createRebootEditor, syncAssistantLineHighlight } from './editor/rebootEditor';
import { Icon } from './Icons';

/**
 * Chapter 11 (Delegation): the code Nadia follows. Orders return at once and she works while the code
 * goes on, so results arrive later in "when nadia returns:".
 */
export function OrdersTerminal({ world }: { world: GameWorld }) {
  // Another code window takes over the same spot: Nadia's orders step aside.
  const open = useGame((s) => s.ordersOpen && !s.terminalMachineId && !s.terminalBuildingId);
  useGame((s) => s.version);
  const assistantLine = useGame((s) => s.assistantHighlightLine);
  const assistantOpen = useGame((s) => s.assistantOpen);
  const host = useRef<HTMLDivElement>(null);
  const [diag, setDiag] = useState<Diagnostic | null>(null);
  const [runMsg, setRunMsg] = useState<string | null>(null);
  const view = useRef<EditorView | null>(null);

  useEffect(() => {
    if (!open || !host.current) return;
    const analyze = (src: string) => world.setOrders(src);
    const v = createRebootEditor(host.current, {
      doc: world.ordersSource,
      readOnly: false,
      onChange: (src) => {
        const errs = analyze(src).filter((d) => d.severity === 'error');
        setDiag(errs[0] ?? null);
        setRunMsg(null);
      },
      analyze,
      completions: () => ({
        commands: ['nadia.explore("rail yard")', 'nadia.bring("scrap")', 'say nadia.found', 'wait 2'],
        keywords: ['when nadia returns:', 'if ', 'else:'],
        conditions: ['nadia.found = "scrap":', 'is_night:', 'is_day:'],
        places: world.explorationSites.map((p) => p.code),
      }),
    });
    view.current = v;
    // Clicking a site beacon on the map types its name here.
    const insert = (text: string) => {
      const sel = v.state.selection.main;
      v.dispatch({
        changes: { from: sel.from, to: sel.to, insert: text },
        selection: { anchor: sel.from + text.length },
      });
      v.focus();
    };
    useGame.setState({ editorInsert: insert });
    return () => {
      v.destroy();
      view.current = null;
      useGame.setState({ editorInsert: null });
    };
  }, [open, world, assistantOpen]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    if (!assistantLine || !assistantLine.orders) return syncAssistantLineHighlight(v, null, null);
    return syncAssistantLineHighlight(v, assistantLine.line, assistantLine.ts);
  }, [assistantLine, open, world]);

  if (!open) return null;
  const nadia = world.scout();
  const trip = world.scoutTrip;
  const site = trip ? world.explorationSites.find((p) => p.id === trip.siteId) : undefined;
  const rtErr = world.ordersRuntime?.error;

  const close = () => {
    useGame.setState({ ordersOpen: false });
    play('click');
  };
  const run = () => {
    const res = world.runOrders();
    notifyProactiveRun(world, "Nadia's orders", world.ordersSource, res.diagnostics);
    if (!res.ok) {
      const e = res.diagnostics.find((d) => d.severity === 'error');
      setDiag(e ?? null);
      setRunMsg(null);
      play('error');
    } else {
      setRunMsg('Orders sent. Nadia follows them now.');
      play('order');
    }
    useGame.getState().bump();
  };

  const showHubTab = assistantEnabled();

  return (
    <aside className="terminal" aria-label="Nadia's orders">
      <div className="term-head">
        <div className="term-head-top">
          <span className="term-title">
            <Icon name="target" size={24} />
            <div>
              <strong>Orders for Nadia</strong>
              <small>
                🔦 Scout ·{' '}
                {!nadia
                  ? 'not in camp yet'
                  : trip && site
                    ? `${trip.phase === 'back' ? 'coming home from' : 'out at'} ${site.name}${world.scoutVehicle ? ' (driving)' : ' (on foot)'}`
                    : 'at camp'}
              </small>
            </div>
          </span>
          <button className="kit-sq kit-rust" onClick={close} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>
      </div>

      {showHubTab && (
        <div className="mode-tabs" role="tablist" aria-label="IDE view">
          <button
            type="button"
            role="tab"
            aria-selected={!assistantOpen}
            className={!assistantOpen ? 'on' : ''}
            onClick={() => {
              useGame.setState({ assistantOpen: false });
              play('click');
            }}
          >
            <Icon name="text" size={18} /> Code
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={assistantOpen}
            className={assistantOpen ? 'on' : ''}
            onClick={() => {
              useGame.setState({ assistantOpen: true });
              play('click');
            }}
          >
            <Icon name="hub" size={18} /> Ask HUB
          </button>
        </div>
      )}

      {assistantOpen && showHubTab ? (
        <AssistantChatBody world={world} embedded />
      ) : (
        <>
      <div className="term-coach" aria-live="polite">
        <div className="coach-head-row">
          <small className="coach-badge">Delegation</small>
        </div>
        <div className="coach-quote">
          <span className="coach-avatar">🔦</span>
          <p>
            <b>Nadia:</b> “{ordersTip(world)}”
          </p>
        </div>
        <p className="orders-why">
          <b>Why?</b> An order returns at once and Nadia works on her own. Her answer comes later, so code
          that needs it goes under “when nadia returns:”.
        </p>
        <div className="orders-facts">
          <span>
            <b>nadia.found</b> = “{world.scoutFound}”
          </span>
          <span>
            Places: {world.explorationSites.map((p) => `"${p.code}"${p.discovered ? ' ✓' : ''}`).join(' · ')}
          </span>
          <span className="orders-tip">Tip: click a glowing marker on the map to type its name.</span>
        </div>
      </div>

      <div className="term-code">
        <div className="term-editor" ref={host} />
        <div className="term-status">
          {diag ? (
            <div className="term-err-box">
              Line {diag.line}: {diag.message}
            </div>
          ) : rtErr ? (
            <div className="term-err-box">
              Stopped on line {rtErr.line}: {rtErr.message}
            </div>
          ) : (
            <span className="ts-ok">{runMsg ?? 'Write orders, then press Run.'}</span>
          )}
          {world.ordersSaid.length > 0 && (
            <div className="orders-said">
              {world.ordersSaid.slice(-3).map((t, i) => (
                <div key={i}>🗣️ {t}</div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="term-controls">
        <button className="kit kit-teal" onClick={run} disabled={!nadia}>
          Run orders
        </button>
        <button className="kit kit-cream" onClick={close}>
          Close
        </button>
      </div>
        </>
      )}
    </aside>
  );
}

/** The next small step of Chapter 11: one new piece of code at a time. */
function ordersTip(world: GameWorld): string {
  const f = world.flags;
  if (!f.has('nadia_trip_done'))
    return 'Tell me where to look: nadia.explore("rail yard"). Press Run and I set off. Your code does not wait for me.';
  if (!f.has('nadia_brought'))
    return 'I saw scrap but my hands were empty. Before explore, add nadia.bring("scrap").';
  if (!f.has('nadia_when_returns'))
    return 'Add say nadia.found after explore and run it: it says "nothing", because I am still walking! Put it under "when nadia returns:" so it runs when I am back.';
  if (!f.has('mechanic_unlocked'))
    return 'Someone is stuck at the old garage. Send me: nadia.explore("garage").';
  if (!f.has('scout_vehicle'))
    return 'The far valley is too far to walk. Build a Garage, then the Scout Truck, and I will drive.';
  if (!f.has('discovered_poi-far-valley'))
    return 'Same code, new place: nadia.explore("far valley"). I drive now, so it works.';
  return 'The whole valley is mapped. Send me again any time to bring back more.';
}
