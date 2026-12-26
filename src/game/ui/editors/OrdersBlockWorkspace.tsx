import { BLOCK_COLOURS as colours } from '../../../style/uiTheme';
import * as B from 'blockly/core';
import * as ar from 'blockly/msg/ar';
import * as en from 'blockly/msg/en';
import { useEffect, useRef, useState } from 'react';
import { translatePlaceToArabic, translateQuotedTextToArabic } from '../../../script';
import {
  displayCode,
  getEffectiveCodeLanguage,
  getLocale,
  t,
  useCodeLanguage,
  useLocale,
  type CodeLanguage,
  type Locale,
} from '../../i18n';
import type { Task } from '../../learningPath';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import {
  ORDER_ITEMS,
  ORDER_SITES,
  orderParts,
  ordersToolbox,
  readOrdersProgram,
  whenReturnsLabel,
  writeOrdersProgram,
} from './ordersProgram';
import { localizeScriptError } from './scriptErrorI18n';
import '../styles/blockWorkspace.css';

const EN_MSG = Object.fromEntries(
  Object.entries(en).filter((item): item is [string, string] => typeof item[1] === 'string'),
);
const AR_MSG = Object.fromEntries(
  Object.entries(ar).filter((item): item is [string, string] => typeof item[1] === 'string'),
);

const dropdown = (options: string[][]) => ({ type: 'field_dropdown', name: 'VALUE', options });
const text = (name: string, value: string) => ({
  type: 'field_input',
  name,
  text: value,
  spellcheck: false,
});

const ORDER_PART_KEYS: Record<keyof typeof orderParts, string> = {
  explore: 'ordersBlocks.explore',
  bring: 'ordersBlocks.bring',
  say_found: 'ordersBlocks.sayFound',
  say: 'ordersBlocks.say',
  wait: 'ordersBlocks.wait',
};

const AR_CODE_ORDER_LABELS: Record<string, string> = {
  whenRun: 'عند التشغيل',
  whenReturns: 'لما نادية ترجع',
  explore: 'ابعت نادية تستكشف %1',
  bring: 'قول لنادية تجيب %1',
  bringPrefix: 'قول لنادية تجيب',
  say_found: 'قول نادية لقت إيه',
  say: 'قول %1',
  wait: 'استنى %1 ثواني',
};

let registeredOrderKey: string | null = null;

/** Registers (or refreshes) Nadia orders Blockly blocks using the active locale & code language. */
export function registerOrderBlocks(
  locale: Locale = getLocale(),
  codeLang: CodeLanguage = getEffectiveCodeLanguage(),
) {
  const regKey = `${locale}:${codeLang}`;
  if (registeredOrderKey === regKey && B.Blocks.nadia_run) return;
  registeredOrderKey = regKey;
  B.setLocale(locale === 'ar-EG' ? AR_MSG : EN_MSG);
  const isArCode = codeLang === 'ar';
  const lbl = (arKey: string, i18nKey: string, fallback: string) =>
    isArCode && AR_CODE_ORDER_LABELS[arKey] ? AR_CODE_ORDER_LABELS[arKey] : t(i18nKey, undefined, fallback);
  delete B.Blocks.nadia_run;
  delete B.Blocks.nadia_when_returns;
  for (const key of Object.keys(orderParts)) delete B.Blocks['nadia_' + key];
  const definitions = Object.entries(orderParts).map(([key, [label, group]]) => {
    const args0 =
      key === 'explore'
        ? [dropdown(ORDER_SITES.map((p) => [isArCode ? translatePlaceToArabic(p) : p, p]))]
        : key === 'bring'
          ? [dropdown(ORDER_ITEMS.map((i) => [isArCode ? translateQuotedTextToArabic(i, false) : i, i]))]
          : key === 'say'
            ? [text('VALUE', isArCode ? 'بافحص المخيم' : 'Checking camp')]
            : key === 'wait'
              ? [{ type: 'field_number', name: 'VALUE', value: 2, min: 0 }]
              : [];
    return {
      type: 'nadia_' + key,
      colour: colours[group],
      message0: lbl(key, ORDER_PART_KEYS[key as keyof typeof orderParts], label),
      args0,
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
    };
  });

  B.common.defineBlocksWithJsonArray([
    {
      type: 'nadia_run',
      message0: lbl('whenRun', 'blocks.whenRun', 'When Run'),
      colour: colours.run,
      nextStatement: null,
      hat: 'cap',
    },
    {
      type: 'nadia_when_returns',
      message0: lbl('whenReturns', 'ordersBlocks.whenReturns', whenReturnsLabel[0]),
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      colour: colours[whenReturnsLabel[1]],
      hat: 'cap',
      inputsInline: true,
    },
    ...definitions,
  ]);

  const say = B.Blocks.nadia_say;
  B.Blocks.nadia_say = {
    init(this: B.Block) {
      say.init.call(this);
      this.getField('VALUE')!.setValidator((value: string) => (/["\r\n]/.test(value) ? null : value));
    },
  };

  // Keep custom/typed values (like "materials" or "supplies") intact if present in existing source.
  const baseBring = B.Blocks.nadia_bring;
  const bringPrefix = lbl('bringPrefix', 'ordersBlocks.bringPrefix', 'tell nadia to bring');
  B.Blocks.nadia_bring = {
    ...baseBring,
    init(this: B.Block) {
      this.appendDummyInput()
        .appendField(bringPrefix)
        .appendField(
          new B.FieldDropdown(function (this: B.FieldDropdown) {
            const current = this.getValue();
            const vals = [...new Set([...ORDER_ITEMS, ...(current ? [current] : [])])];
            return vals.map((v) => [isArCode ? translateQuotedTextToArabic(v, false) : v, v]);
          }),
          'VALUE',
        );
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(colours.cargo);
      this.setInputsInline(true);
    },
  };
}

registerOrderBlocks();

type Props = {
  world: GameWorld;
  task: Task;
  preview: boolean;
  onSourceChange?: (source: string) => void;
};

const INTRO_KEY = 'nadia_block_intro';

const returnEvents = (ws: B.Workspace) =>
  ws.getTopBlocks(true).filter((b) => b.type === 'nadia_when_returns');

export default function OrdersBlockWorkspace({ world, task, preview, onSourceChange }: Props) {
  const locale = useLocale();
  const codeLang = useCodeLanguage();
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<B.WorkspaceSvg | null>(null);
  const lineIds = useRef<string[]>([]);
  const [statusKind, setStatusKind] = useState<'missing' | 'loose' | ''>('');
  const [invalid, setInvalid] = useState(false);
  const [show, setShow] = useState(!world.flags.has(INTRO_KEY));

  const rt = world.ordersRuntime;
  const active = rt?.error?.line ?? (rt && !rt.finished ? rt.currentLine : 0);

  useEffect(() => {
    const node = host.current!;
    registerOrderBlocks(locale, codeLang);
    const isArCode = codeLang === 'ar';
    const ws = B.inject(node, {
      renderer: 'zelos',
      rtl: isArCode,
      toolboxPosition: isArCode ? 'end' : 'start',
      toolbox: ordersToolbox(task),
      sounds: false,
      media: import.meta.env.DEV ? '/node_modules/blockly/media/' : '/blockly-media/',
      grid: { spacing: 22, length: 2, colour: colours.grid, snap: false },
      zoom: {
        controls: false,
        wheel: false,
        startScale: 0.78,
        minScale: 0.42,
        maxScale: 1.15,
        scaleSpeed: 1.14,
      },
      move: { scrollbars: true, drag: true, wheel: true },
      trashcan: true,
      comments: false,
      collapse: false,
      disable: false,
      maxBlocks: 50,
    });
    handle.current = ws;

    let root: B.Block | undefined;
    try {
      const saved = world.ordersBlockDraft;
      if (!isArCode && saved?.source === world.ordersSource) {
        try {
          B.serialization.workspaces.load(saved.state, ws);
          root = ws.getTopBlocks(false).find((b) => b.type === 'nadia_run');
        } catch {
          // An older workspace may contain obsolete blocks. Recover the runnable script.
        }
      }
      if (!root) {
        ws.clear();
        const read = readOrdersProgram(world.ordersSource, codeLang);
        for (const ev of read.events) B.serialization.blocks.append(ev, ws);
        root = B.serialization.blocks.append(read.root, ws);
      }
      root.setDeletable(false);
      root.setMovable(false);
      ws.clearUndo();
    } catch {
      queueMicrotask(() => {
        if (handle.current === ws) setInvalid(true);
      });
    }

    const sync = (edit: boolean) => {
      if (!root || root.isDisposed() || ws.isDragging()) return;
      const stack = B.serialization.blocks.save(root);
      if (!stack) return;
      const events = returnEvents(ws)
        .map((ev) => B.serialization.blocks.save(ev))
        .filter((ev): ev is NonNullable<typeof ev> => !!ev);
      const out = writeOrdersProgram(stack, events, codeLang);
      lineIds.current = out.ids;

      const looseCount = ws.getTopBlocks(false).length - 1 - events.length;
      setStatusKind(out.missing ? 'missing' : looseCount > 0 ? 'loose' : '');

      if (edit) {
        if (out.source !== world.ordersSource) {
          world.setOrders(out.source);
          onSourceChange?.(out.source);
        }
        world.ordersBlockDraft = { source: world.ordersSource, state: B.serialization.workspaces.save(ws) };
        useGame.getState().bump();
      }
    };

    queueMicrotask(() => {
      if (handle.current === ws) sync(false);
    });

    const update = (e: B.Events.Abstract) => {
      if (e.recordUndo || e.type === B.Events.BLOCK_DRAG) sync(true);
    };
    ws.addChangeListener(update);
    const resize = new ResizeObserver(() => B.svgResize(ws));
    resize.observe(node);

    return () => {
      resize.disconnect();
      ws.removeChangeListener(update);
      handle.current = null;
      ws.dispose();
    };
    // Rebuild workspace when switching tasks/worlds/locales so toolbox and labels match.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, task, locale, codeLang]);

  useEffect(() => {
    handle.current?.highlightBlock(lineIds.current[active - 1] ?? null);
  }, [active, world.ordersSource]);

  const dismiss = () => {
    world.flags.add(INTRO_KEY);
    setShow(false);
  };

  const status =
    statusKind === 'missing'
      ? t(
          'ordersBlocks.status.missing',
          undefined,
          'Snap an order under When Run and fill any empty event or text slots before running.',
        )
      : statusKind === 'loose'
        ? t(
            'ordersBlocks.status.loose',
            undefined,
            'Loose blocks stay here. Only blocks under When Run or when nadia returns will run.',
          )
        : '';

  return (
    <div className="cart-lab orders-lab">
      <div className="cart-tools">
        <button type="button" onClick={() => setShow(true)}>
          {t('blocks.howToBuild', undefined, 'How to build')}
        </button>
        <button type="button" onClick={() => handle.current?.undo(false)}>
          {t('blocks.undo', undefined, 'Undo')}
        </button>
        <button type="button" onClick={() => handle.current?.undo(true)}>
          {t('blocks.redo', undefined, 'Redo')}
        </button>
        <button
          type="button"
          aria-label={t('blocks.zoomOut', undefined, 'Zoom out')}
          onClick={() => handle.current?.zoomCenter(-1)}
        >
          -
        </button>
        <button
          type="button"
          aria-label={t('blocks.zoomIn', undefined, 'Zoom in')}
          onClick={() => handle.current?.zoomCenter(1)}
        >
          +
        </button>
        <button type="button" onClick={() => handle.current?.zoomToFit()}>
          {t('blocks.fit', undefined, 'Fit')}
        </button>
      </div>
      <div className="cart-surface">
        <div
          className="cart-board"
          ref={host}
          aria-label={t('ordersBlocks.boardAria', undefined, 'Nadia orders block workspace')}
        />
        {show && !invalid && (
          <div
            className="cart-intro"
            role="dialog"
            aria-label={t('ordersBlocks.introAria', undefined, "Meet Nadia's orders")}
          >
            <strong>{t('ordersBlocks.introHeading', undefined, 'HUB \u00a0 / \u00a0 Nadia’s Orders')}</strong>
            <div className="cart-intro-body">
              <p>
              {task === 'order-bring'
                ? t(
                    'ordersBlocks.intro.bring',
                    undefined,
                    'Tell Nadia what to carry BEFORE you send her out to explore.',
                  )
                : task === 'order-when'
                  ? t(
                      'ordersBlocks.intro.when',
                      undefined,
                      'Nadia walks while your code keeps going. Snap a "when nadia returns" block and place a report block inside it.',
                    )
                  : task === 'far-valley'
                    ? t(
                        'ordersBlocks.intro.farValley',
                        undefined,
                        'Build the Garage and Scout Truck first, then send Nadia with your orders.',
                      )
                    : t(
                        'ordersBlocks.intro.default',
                        undefined,
                        'Build orders for Nadia by snapping blocks under When Run.',
                      )}
            </p>
            <ol>
              <li>{t('ordersBlocks.intro.step1', undefined, 'Drag an order block from the left tray.')}</li>
              <li>
                {t('ordersBlocks.intro.step2Pre', undefined, 'Snap it under ')}
                <b>{t('blocks.whenRun', undefined, 'When Run')}</b>
                {t('ordersBlocks.intro.step2Mid', undefined, ' (or inside ')}
                <b>{t('ordersBlocks.whenReturns', undefined, 'when nadia returns')}</b>
                {t('ordersBlocks.intro.step2Post', undefined, ').')}
              </li>
              <li>
                {t(
                  'ordersBlocks.intro.step3',
                  undefined,
                  'Click a block’s dropdown to pick a place or item. Use Undo to step back.',
                )}
              </li>
            </ol>
            </div>
            <button type="button" onClick={dismiss}>
              {t('learned.gotIt', undefined, 'Got it')}
            </button>
          </div>
        )}
        {invalid && (
          <div className="cart-intro">
            {t(
              'ordersBlocks.invalid',
              undefined,
              'This script cannot be shown as blocks. Switch to Code mode to keep editing. Your script is unchanged.',
            )}
          </div>
        )}
      </div>
      {(status || rt?.error) && (
        <div className="cart-notice">{status || (rt?.error ? localizeScriptError(rt.error.message) : '')}</div>
      )}
      {preview && (
        <details className="code-peek" open>
          <summary>{t('blocks.liveCode', undefined, 'Live code')}</summary>
          <pre>
            {displayCode(world.ordersSource, codeLang)
              .split('\n')
              .map((s, i) => (
                <span key={i} className={active === i + 1 ? 'is-on' : ''}>
                  {s}
                  {'\n'}
                </span>
              ))}
          </pre>
        </details>
      )}
    </div>
  );
}
