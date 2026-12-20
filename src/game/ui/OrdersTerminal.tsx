import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import type { Diagnostic } from '../../script';
import { editorPath, ordersTask, respond, type Mode, type Offer } from '../learningPath';
import { assistantEnabled } from '../assistant/assistantBridge';
import { play } from '../audio/sfx';
import { notifyProactiveRun } from '../assistant/proactiveHooks';
import { AssistantChatBody } from './AssistantPanel';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { createRebootEditor, syncAssistantLineHighlight } from './editor/rebootEditor';
import { Icon } from './Icons';
import { OrdersGuidedEditor } from './OrdersGuidedEditor';
import {
  incompleteOrders,
  ordersCanShow,
  ordersGoal,
  ordersHints,
  ordersInstructions,
  visibleOrdersEditor,
} from './ordersProgram';
import './pilot.css';

const OrdersBlockWorkspace = lazy(() => import('./OrdersBlockWorkspace'));

function ordersOfferPrompt(offer: Offer): string {
  if (offer.direction === 'down') {
    if (offer.label === 'Blocks')
      return 'Want to snap Nadia’s orders together with Blocks? Your script stays safe and you can switch back anytime.';
    if (offer.label === 'Preview')
      return 'Want to use Blocks with live code preview? Your script stays safe and you can switch back anytime.';
    return 'Want to try Guided choices for this step? Your script stays safe and you can switch back anytime.';
  }
  if (offer.label === 'Preview') return 'Nice work! Want to see the live code behind your order blocks?';
  if (offer.label === 'Guided') return 'You are handling these orders smoothly! Want to try Guided choices?';
  return 'Ready to write Nadia’s orders directly in Code?';
}

/**
 * Chapter 11 (Delegation): adaptive OrdersTerminal for Nadia.
 * Orders return at once and she works while the code goes on, so results arrive later in
 * "when nadia returns:".
 */
export function OrdersTerminal({ world }: { world: GameWorld }) {
  // Another code window takes over the same spot: Nadia's orders step aside.
  const open = useGame((s) => s.ordersOpen && !s.terminalMachineId && !s.terminalBuildingId);
  useGame((s) => s.version);
  const assistantLine = useGame((s) => s.assistantHighlightLine);
  const assistantOpen = useGame((s) => s.assistantOpen);
  const director = useGame((s) => s.director);
  const profile = useGame((s) => s.profile);

  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [diag, setDiag] = useState<Diagnostic | null>(null);
  const [runMsg, setRunMsg] = useState<string | null>(null);
  const [hintStep, setHintStep] = useState<{ task: string; count: number }>({ task: '', count: 0 });
  const [choice, choose] = useState<{ key: string; mode: Mode; world: GameWorld } | null>(null);

  const objectiveId = director?.view(world).objectives.find((o) => o.current)?.id;
  const task = ordersTask(director?.mission?.id, objectiveId);
  const path = director?.s.learningPath;
  const route = task && path ? editorPath(profile, task, path) : null;
  const structured = !!task && ordersCanShow(world.ordersSource);
  const key = [task ?? 'free', profile.age_band, profile.experience].join('/');

  const unlocked: Mode[] = route ? route.available.filter((m) => m !== 'Cards') : ['Code'];
  const choices: Mode[] = structured ? unlocked : ['Code'];
  const preview = !task || !route || route.preview;
  const wanted: Mode =
    task && route
      ? choice?.key === key && choice.world === world
        ? choice.mode
        : route.start === 'Cards'
          ? 'Blocks'
          : route.start
      : 'Code';
  const mode: Mode = !structured ? 'Code' : choices.includes(wanted) ? wanted : (choices[0] ?? 'Code');
  const codeActive = mode === 'Code' && !assistantOpen;

  useEffect(() => {
    if (!open || !task) return;
    visibleOrdersEditor.set(world, { task, mode });
    return () => {
      visibleOrdersEditor.delete(world);
    };
  }, [open, world, task, mode]);

  useEffect(() => {
    if (!open || !codeActive || !host.current) return;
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
  }, [open, world, codeActive]);

  // Structured editors own their draft. Map clicks should never rewrite it.
  useEffect(() => {
    if (!open || codeActive) return;
    const insert = (text: string) => {
      useGame.getState().toast(`Site: ${text}. Choose it in an explore step.`, 'info');
    };
    useGame.setState({ editorInsert: insert });
    return () => {
      useGame.setState({ editorInsert: null });
    };
  }, [open, world, codeActive]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    if (!assistantLine || !assistantLine.orders) return syncAssistantLineHighlight(v, null, null);
    return syncAssistantLineHighlight(v, assistantLine.line, assistantLine.ts);
  }, [assistantLine, open, world, codeActive]);

  if (!open) return null;

  const nadia = world.scout();
  const trip = world.scoutTrip;
  const site = trip ? world.explorationSites.find((p) => p.id === trip.siteId) : undefined;
  const rtErr = world.ordersRuntime?.error;

  const close = () => {
    useGame.setState({ ordersOpen: false });
    play('click');
  };

  const selectMode = (m: Mode) => {
    if (!choices.includes(m)) return;
    choose({ world, key, mode: m });
    useGame.setState({ assistantOpen: false });
    setDiag(null);
    setRunMsg(null);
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
      setDiag(null);
      setRunMsg('Orders sent. Nadia follows them now.');
      play('order');
    }
    useGame.getState().bump();
  };

  const rawOffer = route?.offer;
  const offer =
    rawOffer && (rawOffer.mode === 'Code' || (rawOffer.mode !== 'Cards' && structured))
      ? rawOffer
      : undefined;
  const canReopen = Boolean(!offer && route?.canReopen);

  const answer = (action: 'accept' | 'later' | 'reopen') => {
    if (!task || !path) return;
    if (action === 'reopen') {
      if (!canReopen) return;
      respond(path, profile, task, 'reopen');
    } else {
      if (!offer) return;
      respond(path, profile, task, action);
      if (action === 'accept') choose({ world, key, mode: offer.mode });
    }
    useGame.getState().bump();
    play('click');
  };

  const hintList = task ? ordersHints(task) : [];
  const revealedHints = task && hintStep.task === task ? hintStep.count : 0;
  const revealNextHint = () => {
    if (!task || revealedHints >= hintList.length) return;
    setHintStep({ task, count: revealedHints + 1 });
    director?.notePilotHelp(revealedHints === 0 ? 'concept' : revealedHints === 1 ? 'name' : 'solution');
    useGame.getState().bump();
    play('click');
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

      {task && !assistantOpen && (
        <div className="pilot-coach">
          <strong>{ordersGoal(task, mode)}</strong> {ordersInstructions[mode]}
          {hintList.length > 0 && revealedHints < hintList.length && (
            <button type="button" onClick={revealNextHint}>
              {revealedHints === 0 ? 'Hint' : `Next hint (${revealedHints}/${hintList.length})`}
            </button>
          )}
          {revealedHints > 0 && (
            <p className="orders-hint-text" role="status">
              {hintList[revealedHints - 1]}
            </p>
          )}
          {offer ? (
            <div className="pilot-invite" role="group" aria-label="HUB suggestion">
              <strong>HUB{profile.name ? '  /  ' + profile.name : ''}</strong>
              {ordersOfferPrompt(offer)}
              <div>
                <button type="button" onClick={() => answer('accept')}>
                  Try it
                </button>
                <button type="button" onClick={() => answer('later')}>
                  Maybe later
                </button>
              </div>
            </div>
          ) : canReopen ? (
            <button type="button" onClick={() => answer('reopen')}>
              Review HUB suggestion
            </button>
          ) : null}
          {task && !structured && <small> This script needs Code. Your work is preserved.</small>}
        </div>
      )}

      {(choices.length > 1 || showHubTab) && (
        <div className={task ? 'mode-tabs pilot-tabs' : 'mode-tabs'} role="tablist" aria-label="IDE view">
          {choices.map((m) => (
            <button
              type="button"
              role="tab"
              key={m}
              aria-selected={!assistantOpen && mode === m}
              title={ordersInstructions[m]}
              className={!assistantOpen && mode === m ? 'on' : ''}
              onClick={() => selectMode(m)}
            >
              {m === 'Code' && !task ? (
                <>
                  <Icon name="text" size={18} /> Code
                </>
              ) : (
                m
              )}
            </button>
          ))}
          {showHubTab && (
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
          )}
        </div>
      )}

      {assistantOpen && showHubTab ? (
        <AssistantChatBody world={world} embedded />
      ) : (
        <>
          <div className="term-coach" aria-live="polite">
            {!task && (
              <>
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
                  <b>Why?</b> An order returns at once and Nadia works on her own. Her answer comes later, so
                  code that needs it goes under “when nadia returns:”.
                </p>
              </>
            )}
            <div className="orders-facts">
              <span>
                <b>nadia.found</b> = “{world.scoutFound}”
              </span>
              <span>
                Places:{' '}
                {world.explorationSites.map((p) => `"${p.code}"${p.discovered ? ' ✓' : ''}`).join(' · ')}
              </span>
              {codeActive && (
                <span className="orders-tip">Tip: click a glowing marker on the map to type its name.</span>
              )}
            </div>
          </div>

          {mode === 'Blocks' && task ? (
            <Suspense fallback={<div className="pilot-work">Loading blocks…</div>}>
              <OrdersBlockWorkspace
                world={world}
                task={task}
                preview={preview}
                onSourceChange={() => {
                  setDiag(null);
                  setRunMsg(null);
                }}
              />
            </Suspense>
          ) : mode === 'Guided' && task ? (
            <OrdersGuidedEditor
              world={world}
              task={task}
              preview={preview}
              onSourceChange={() => {
                setDiag(null);
                setRunMsg(null);
              }}
            />
          ) : (
            <div className="term-code">
              <div className="term-editor" ref={host} />
            </div>
          )}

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
              <span className="ts-ok">
                {runMsg ??
                  (mode === 'Code' ? 'Write orders, then press Run.' : 'Build orders, then press Run.')}
              </span>
            )}
            {world.ordersSaid.length > 0 && (
              <div className="orders-said">
                {world.ordersSaid.slice(-3).map((t, i) => (
                  <div key={i}>🗣️ {t}</div>
                ))}
              </div>
            )}
          </div>

          <div className="term-controls">
            <button
              className="kit kit-teal"
              onClick={run}
              disabled={!nadia || (mode !== 'Code' && incompleteOrders(world.ordersSource))}
            >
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

/** Non-spoiler next-step context for Nadia's status card. */
function ordersTip(world: GameWorld): string {
  const f = world.flags;
  if (!f.has('nadia_trip_done'))
    return 'Tell me a place from the list to scout, then press Run orders. Your script keeps going while I walk.';
  if (!f.has('nadia_brought'))
    return 'I saw scrap out there, but my hands were empty. Tell me what to bring before I leave.';
  if (!f.has('nadia_when_returns'))
    return 'Right after an order runs, I am still on my way. Use "when nadia returns:" to hear my report after I get back.';
  if (!f.has('mechanic_unlocked')) return 'Someone is stuck at the old garage. Send me out to check on them.';
  if (!f.has('scout_vehicle'))
    return 'The far valley is too far to walk. Build a Garage and the Scout Truck, and I will drive.';
  if (!f.has('discovered_poi-far-valley'))
    return 'I have the Scout Truck now. Send me out to the far valley with your usual orders.';
  return 'The whole valley is mapped. Send me again any time to bring back more.';
}
