import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import type { Diagnostic } from '../../../script';
import { displayInlineCode, displayPlace, displayQuotedText, t, useCodeLanguage, useLocale } from '../../i18n';
import {
  editorPath,
  ordersTask,
  respond,
  syncAutoPromotion,
  type AutoPromotion,
  type Mode,
  type Offer,
} from '../../learningPath';
import { assistantEnabled } from '../../assistant/assistantBridge';
import { play } from '../../audio/sfx';
import { notifyProactiveRun } from '../../assistant/proactiveHooks';
import { AssistantChatBody } from '../panels/AssistantPanel';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { createRebootEditor, insertEditorSnippet, syncAssistantLineHighlight } from '../editors/rebootEditor';
import { Icon } from '../Icons';
import { OrdersGuidedEditor } from '../editors/OrdersGuidedEditor';
import {
  incompleteOrders,
  ordersCanShow,
  ordersGoal,
  ordersHints,
  ordersInstruction,
  visibleOrdersEditor,
} from '../editors/ordersProgram';
import { modeLabel } from '../editors/pilot';
import { localizeScriptError } from '../editors/scriptErrorI18n';
import '../styles/pilot.css';
import '../styles/editorWindow.css';

const OrdersBlockWorkspace = lazy(() => import('../editors/OrdersBlockWorkspace'));

function ordersPromotedNotice(promoted: AutoPromotion, choices: readonly Mode[]): string {
  if (promoted.label === 'Preview') {
    return t(
      'term.promoted.preview',
      undefined,
      '🎉 Level up! Live code preview is now unlocked alongside your blocks!',
    );
  }
  const prev = promoted.previousMode && choices.includes(promoted.previousMode) ? promoted.previousMode : null;
  if (prev) {
    return t(
      'term.promoted.withFallback',
      { mode: modeLabel(promoted.mode), prev: modeLabel(prev) },
      `🎉 Level up! You unlocked ${promoted.mode} — and you can switch back to ${prev} anytime above.`,
    );
  }
  return t(
    'term.promoted.noFallback',
    { mode: modeLabel(promoted.mode) },
    `🎉 Level up! You unlocked ${promoted.mode}!`,
  );
}

function ordersOfferPrompt(offer: Offer): string {
  if (offer.direction === 'down') {
    if (offer.label === 'Blocks')
      return t(
        'orders.offer.down.Blocks',
        undefined,
        'Want to snap Nadia’s orders together with Blocks? Your script stays safe and you can switch back anytime.',
      );
    if (offer.label === 'Preview')
      return t(
        'orders.offer.down.Preview',
        undefined,
        'Want to use Blocks with live code preview? Your script stays safe and you can switch back anytime.',
      );
    return t(
      'orders.offer.down.Guided',
      undefined,
      'Want to try Guided choices for this step? Your script stays safe and you can switch back anytime.',
    );
  }
  if (offer.label === 'Preview')
    return t(
      'orders.offer.up.Preview',
      undefined,
      'Nice work! Want to see the live code behind your order blocks?',
    );
  if (offer.label === 'Guided')
    return t(
      'orders.offer.up.Guided',
      undefined,
      'You are handling these orders smoothly! Want to try Guided choices?',
    );
  return t('orders.offer.up.Code', undefined, 'Ready to write Nadia’s orders directly in Code?');
}

/**
 * Chapter 9 (Delegation): adaptive OrdersTerminal for Nadia.
 * Orders return at once and she works while the code goes on, so results arrive later in
 * "when nadia returns:".
 */
export function OrdersTerminal({ world }: { world: GameWorld }) {
  useLocale();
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
  const promoted = route?.promoted;
  const [dismissedPromo, setDismissedPromo] = useState<string | null>(null);
  const structured = !!task && ordersCanShow(world.ordersSource);
  const key = [task ?? 'free', profile.age_band, profile.experience].join('/');
  const promoKey = promoted ? `${key}/${promoted.level}` : null;

  useEffect(() => {
    if (!open || !task || !path || !promoted) return;
    if (syncAutoPromotion(path, profile, task)) {
      useGame.getState().bump();
    }
  }, [open, task, path, profile, promoted]);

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

  const codeLang = useCodeLanguage();
  useEffect(() => {
    if (!open || !codeActive || !host.current) return;
    const analyze = (src: string) => world.setOrders(src);
    const v = createRebootEditor(host.current, {
      doc: world.ordersSource,
      readOnly: false,
      codeLanguage: codeLang,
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
      insertEditorSnippet(v, text);
    };
    useGame.setState({ editorInsert: insert });
    return () => {
      v.destroy();
      view.current = null;
      useGame.setState({ editorInsert: null });
    };
  }, [open, world, codeActive, codeLang]);

  // Structured editors own their draft. Map clicks should never rewrite it.
  useEffect(() => {
    if (!open || codeActive) return;
    const insert = (text: string) => {
      useGame
        .getState()
        .toast(t('orders.siteToast', { text }, `Site: ${text}. Choose it in an explore step.`), 'info');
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
      setRunMsg(t('orders.sentMsg', undefined, 'Orders sent. Nadia follows them now.'));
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

  const hintList = task ? ordersHints(task, mode) : [];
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
    <aside className="terminal orders-terminal editor-window" aria-label={t('orders.aria', undefined, "Nadia's orders")}>
      <div className="term-head">
        <div className="term-head-top">
          <span className="term-title">
            <Icon name="target" size={24} />
            <div>
              <strong>{t('orders.title', undefined, 'Orders for Nadia')}</strong>
              <small>
                {t('orders.scout', undefined, '🔦 Scout · ')}
                {!nadia
                  ? t('orders.notInCamp', undefined, 'not in camp yet')
                  : trip && site
                    ? `${
                        trip.phase === 'back'
                          ? t('orders.comingHome', { site: site.name }, `coming home from ${site.name}`)
                          : t('orders.outAt', { site: site.name }, `out at ${site.name}`)
                      }${
                        world.scoutVehicle
                          ? t('orders.driving', undefined, ' (driving)')
                          : t('orders.onFoot', undefined, ' (on foot)')
                      }`
                    : t('orders.atCamp', undefined, 'at camp')}
              </small>
            </div>
          </span>
          <button
            className="kit-sq kit-rust"
            onClick={close}
            aria-label={t('common.close', undefined, 'Close')}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      </div>

      {task && !assistantOpen && (
        <div className="pilot-coach">
          <strong>{ordersGoal(task, mode)}</strong> {ordersInstruction(mode)}
          {hintList.length > 0 && revealedHints < hintList.length && (
            <button type="button" onClick={revealNextHint}>
              {revealedHints === 0
                ? t('term.hintBtn', undefined, 'Hint')
                : t(
                    'orders.nextHint',
                    { used: revealedHints, total: hintList.length },
                    `Next hint (${revealedHints}/${hintList.length})`,
                  )}
            </button>
          )}
          {revealedHints > 0 && (
            <p className="orders-hint-text" role="status">
              {hintList[revealedHints - 1]}
            </p>
          )}
          {promoted && dismissedPromo !== promoKey && (
            <div
              className="pilot-invite"
              role="status"
              aria-label={t('term.promoted.aria', undefined, 'Editor level up')}
            >
              <strong>HUB{profile.name ? '  /  ' + profile.name : ''}</strong>
              {ordersPromotedNotice(promoted, choices)}
              <div>
                <button type="button" onClick={() => setDismissedPromo(promoKey)}>
                  {t('learned.gotIt', undefined, 'Got it')}
                </button>
              </div>
            </div>
          )}
          {offer ? (
            <div
              className="pilot-invite"
              role="group"
              aria-label={t('term.hubSuggestionAria', undefined, 'HUB suggestion')}
            >
              <strong>HUB{profile.name ? '  /  ' + profile.name : ''}</strong>
              {ordersOfferPrompt(offer)}
              <div>
                <button type="button" onClick={() => answer('accept')}>
                  {t('term.tryIt', undefined, 'Try it')}
                </button>
                <button type="button" onClick={() => answer('later')}>
                  {t('term.maybeLater', undefined, 'Maybe later')}
                </button>
              </div>
            </div>
          ) : canReopen ? (
            <button type="button" onClick={() => answer('reopen')}>
              {t('term.reviewSuggestion', undefined, 'Review HUB suggestion')}
            </button>
          ) : null}
          {task && !structured && (
            <small>{t('term.needsCodeNote', undefined, ' This script needs Code. Your work is preserved.')}</small>
          )}
        </div>
      )}

      {(choices.length > 1 || showHubTab) && (
        <div
          className={task ? 'mode-tabs pilot-tabs' : 'mode-tabs'}
          role="tablist"
          aria-label={t('term.ideViewAria', undefined, 'IDE view')}
        >
          {choices.map((m) => (
            <button
              type="button"
              role="tab"
              key={m}
              aria-selected={!assistantOpen && mode === m}
              title={ordersInstruction(m)}
              className={!assistantOpen && mode === m ? 'on' : ''}
              onClick={() => selectMode(m)}
            >
              {m === 'Code' && !task ? (
                <>
                  <Icon name="text" size={18} /> {t('term.tabCode', undefined, 'Code')}
                </>
              ) : (
                modeLabel(m)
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
              <Icon name="hub" size={18} /> {t('term.tabAskHub', undefined, 'Ask HUB')}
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
                  <small className="coach-badge">{t('orders.badge', undefined, 'Delegation')}</small>
                </div>
                <div className="coach-quote">
                  <span className="coach-avatar">🔦</span>
                  <p>
                    <b>{t('cast.nadia.name', undefined, 'Nadia')}:</b> “{ordersTip(world)}”
                  </p>
                </div>
                <p className="orders-why">
                  <b>{t('orders.whyTitle', undefined, 'Why?')}</b>{' '}
                  {t(
                    'orders.whyBody',
                    undefined,
                    'An order returns at once and Nadia works on her own. Her answer comes later, so code that needs it goes under “when nadia returns:”.',
                  )}
                </p>
              </>
            )}
            <div className="orders-facts">
              <span>
                <b>{displayInlineCode('nadia.found', codeLang)}</b> = “{displayQuotedText(world.scoutFound, false, codeLang)}”
              </span>
              <span>
                {t('orders.places', undefined, 'Places:')}{' '}
                {world.explorationSites.map((p) => `"${displayPlace(p.code, codeLang)}"${p.discovered ? ' ✓' : ''}`).join(' · ')}
              </span>
              {codeActive && (
                <span className="orders-tip">
                  {t('orders.tip', undefined, 'Tip: click a glowing marker on the map to type its name.')}
                </span>
              )}
            </div>
          </div>

          {mode === 'Blocks' && task ? (
            <Suspense
              fallback={<div className="pilot-work">{t('orders.loadingBlocks', undefined, 'Loading blocks…')}</div>}
            >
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
                {t(
                  'orders.lineError',
                  { line: diag.line, msg: localizeScriptError(diag.message) },
                  `Line ${diag.line}: ${diag.message}`,
                )}
              </div>
            ) : rtErr ? (
              <div className="term-err-box">
                {t(
                  'term.stoppedOnLine',
                  { line: rtErr.line, msg: localizeScriptError(rtErr.message) },
                  `Stopped on line ${rtErr.line}: ${rtErr.message}`,
                )}
              </div>
            ) : (
              <span className="ts-ok">
                {runMsg ??
                  (mode === 'Code'
                    ? t('orders.defaultMsg', undefined, 'Write orders, then press Run.')
                    : t('orders.buildDefaultMsg', undefined, 'Build orders, then press Run.'))}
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
              {t('orders.runBtn', undefined, 'Run orders')}
            </button>
            <button className="kit kit-cream" onClick={close}>
              {t('common.close', undefined, 'Close')}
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
    return t(
      'orders.v2.tip.1',
      undefined,
      'Tell me a place from the list to scout, then press Run orders. Your script keeps going while I walk.',
    );
  if (!f.has('nadia_brought'))
    return t(
      'orders.v2.tip.2',
      undefined,
      'I saw scrap out there, but my hands were empty. Tell me what to bring before I leave.',
    );
  if (!f.has('nadia_when_returns'))
    return t(
      'orders.v2.tip.3',
      undefined,
      'Right after an order runs, I am still on my way. Use "when nadia returns:" to hear my report after I get back.',
    );
  if (!f.has('mechanic_unlocked'))
    return t('orders.v2.tip.4', undefined, 'Someone is stuck at the old garage. Send me out to check on them.');
  if (!f.has('scout_vehicle'))
    return t(
      'orders.v2.tip.5',
      undefined,
      'The far valley is too far to walk. Build a Garage and the Scout Truck, and I will drive.',
    );
  if (!f.has('discovered_poi-far-valley'))
    return t(
      'orders.v2.tip.6',
      undefined,
      'I have the Scout Truck now. Send me out to the far valley with your usual orders.',
    );
  return t('orders.tip.done', undefined, 'The whole valley is mapped. Send me again any time to bring back more.');
}
