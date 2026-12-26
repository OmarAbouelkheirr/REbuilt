import { BLOCK_COLOURS as colours } from '../../../style/uiTheme';
import * as B from 'blockly/core';
import * as ar from 'blockly/msg/ar';
import * as en from 'blockly/msg/en';
import { useEffect, useRef, useState } from 'react';
import { IDENT_RE, translateNameToArabic, translatePlaceToArabic } from '../../../script';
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
import type { Machine, Program } from '../../sim/types';
import { useGame } from '../../store';
import {
  constructionSites,
  defineLabel,
  isErrorTask,
  isSiteName,
  isFunctionTask,
  isListTask,
  parts,
  places,
  readProgram,
  splitParams,
  toolbox,
  writeProgram,
} from './blockProgram';
import { localizeScriptError } from './scriptErrorI18n';
import '../styles/blockWorkspace.css';

const EN_MSG = Object.fromEntries(
  Object.entries(en).filter((item): item is [string, string] => typeof item[1] === 'string'),
);
const AR_MSG = Object.fromEntries(
  Object.entries(ar).filter((item): item is [string, string] => typeof item[1] === 'string'),
);

function applyBlocklyLocale(locale: Locale) {
  B.setLocale(locale === 'ar-EG' ? AR_MSG : EN_MSG);
}

const dropdown = (options: string[][]) => ({ type: 'field_dropdown', name: 'VALUE', options });
const text = (name: string, value: string) => ({ type: 'field_input', name, text: value, spellcheck: false });
const placeLabel = (p: string, codeLang: CodeLanguage = 'en') =>
  codeLang === 'ar' ? translatePlaceToArabic(p) : p === 'hub' ? 'Hub' : p;

/** Pure-Arabic block labels (dropping English parentheticals) when Arabic code mode is on. */
// A bracket alone in its own label has no Arabic beside it, so the marks tell the browser to mirror it.
const AR_CODE_BLOCK_LABELS: Record<string, string> = {
  whenRun: 'عند التشغيل',
  define: 'دالة %1 \u200F(\u200F %2 \u200F)\u200F',
  drive: 'روح %1',
  drivePrefix: 'روح',
  collect: 'شيل مواد',
  drop: 'نزّل الكل',
  repeat: 'كرّر %1 مرات',
  forever: 'كرّر على طول',
  check: 'لو المركز مليان',
  else: 'غير كده',
  stop: 'اقف',
  wait: 'استنى 2 ثانية',
  set: 'خلّي المشاوير تبقى %1',
  count: 'زوّد المشاوير بـ 1',
  say: 'قول %1',
  call: 'نفّذ %1 \u200F(\u200F %2 \u200F)\u200F',
  let: 'خلّي %1 يبقى ناتج %2',
  ret: 'رجّع %1',
  list: 'خلّي %1 تبقى قائمة \u200F[\u200F %2 \u200F]\u200F',
  each: 'لكل %1 في %2',
  try: 'جرّب',
  onError: 'لو حصلت مشكلة',
};

/** Construction sites that exist right now ("solar 2 site"), refreshed when the workspace opens. */
let liveSites: string[] = [];
let registeredCartKey: string | null = null;

/** Registers (or refreshes) Cart-1 Blockly blocks using the active locale & code language. */
export function registerCartBlocks(
  locale: Locale = getLocale(),
  codeLang: CodeLanguage = getEffectiveCodeLanguage(),
) {
  const regKey = `${locale}:${codeLang}`;
  if (registeredCartKey === regKey && B.Blocks.cart_run) return;
  registeredCartKey = regKey;
  applyBlocklyLocale(locale);
  const isArCode = codeLang === 'ar';
  const lbl = (key: string, fallback: string) =>
    isArCode && AR_CODE_BLOCK_LABELS[key] ? AR_CODE_BLOCK_LABELS[key] : t(`blocks.${key}`, undefined, fallback);
  delete B.Blocks.cart_run;
  delete B.Blocks.cart_define;
  for (const key of Object.keys(parts)) delete B.Blocks['cart_' + key];
  const definitions = Object.entries(parts).map(([key, [label, group]]) => {
    const args0 =
      key === 'drive'
        ? [dropdown(places.map((p) => [placeLabel(p, codeLang), p]))]
        : key === 'call'
          ? [text('NAME', isArCode ? 'هات_الخردة' : 'bring_scrap'), text('ARGS', '')]
          : key === 'let'
            ? [text('VAR', isArCode ? 'على_فين' : 'dest'), text('FN', isArCode ? 'اختار_المكان' : 'pick_dest')]
            : key === 'list'
              ? [
                  text('VAR', isArCode ? 'الأكوام' : 'piles'),
                  text('ITEMS', isArCode ? 'كومة الخردة، كومة الخردة الشرقية' : 'scrap pile, east scrap pile'),
                ]
              : key === 'each'
                ? [text('ITEM', isArCode ? 'كومة' : 'pile'), text('LIST', isArCode ? 'الأكوام' : 'piles')]
                : key === 'ret'
                  ? [dropdown(places.map((p) => [placeLabel(p, codeLang), p]))]
                  : key === 'say'
                    ? [
                        dropdown([
                          [isArCode ? 'المشاوير' : 'trips', 'trips'],
                          [isArCode ? 'المشوار خلص!' : 'Trip done!', '"Trip done!"'],
                          [isArCode ? 'بفوّت كومة فاضية' : 'Skipping empty pile', '"Skipping empty pile"'],
                        ]),
                      ]
                    : key === 'set' || key === 'repeat'
                      ? [
                          {
                            type: 'field_number',
                            name: 'VALUE',
                            value: key === 'set' ? 0 : 3,
                            min: 0,
                            max: key === 'set' ? 1 : 999,
                            precision: 1,
                          },
                        ]
                      : [];
    const body =
      key === 'repeat' || key === 'forever' || key === 'check' || key === 'each' || key === 'try'
        ? { message1: '%1', args1: [{ type: 'input_statement', name: 'BODY' }] }
        : {};
    const otherwise =
      key === 'check'
        ? {
            message2: lbl('else', 'else'),
            message3: '%1',
            args3: [{ type: 'input_statement', name: 'OTHER' }],
          }
        : key === 'try'
          ? {
              message2: lbl('onError', 'on error'),
              message3: '%1',
              args3: [{ type: 'input_statement', name: 'OTHER' }],
            }
          : {};
    return {
      type: 'cart_' + key,
      colour: colours[group],
      message0: lbl(key, label),
      args0,
      ...body,
      ...otherwise,
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
    };
  });
  B.common.defineBlocksWithJsonArray([
    {
      type: 'cart_run',
      message0: lbl('whenRun', 'When Run'),
      colour: colours.run,
      nextStatement: null,
      hat: 'cap',
    },
    {
      type: 'cart_define',
      message0: lbl('define', defineLabel[0]),
      args0: [text('NAME', isArCode ? 'هات_الخردة' : 'bring_scrap'), text('PARAMS', '')],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      colour: colours[defineLabel[1]],
      hat: 'cap',
      inputsInline: true,
    },
    ...definitions,
  ]);
  // Inside a function, "drive to" also offers the function's inputs (source, dest).
  const drivePrefix = lbl('drivePrefix', 'drive to');
  B.Blocks.cart_drive = {
    init(this: B.Block) {
      this.appendDummyInput()
        .appendField(drivePrefix)
        .appendField(
          new B.FieldDropdown(function (this: B.FieldDropdown) {
            const ws = this.getSourceBlock()?.workspace;
            const inputs = (ws?.getBlocksByType('cart_define', false) ?? []).flatMap((d) =>
              splitParams(d.getFieldValue('PARAMS')),
            );
            const loopVars = (ws?.getBlocksByType('cart_each', false) ?? [])
              .map((b) => String(b.getFieldValue('ITEM') ?? '').trim())
              .filter((v) => IDENT_RE.test(v));
            const current = this.getValue();
            const named = [...places, ...liveSites];
            return [...new Set([...named, ...inputs, ...loopVars, ...(current ? [current] : [])])].map((p) => [
              named.includes(p) || isSiteName(p)
                ? placeLabel(p, codeLang)
                : '(' + (isArCode ? translateNameToArabic(p) : p) + ')',
              p,
            ]);
          }),
          'VALUE',
        );
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(colours.motion);
      this.setInputsInline(true);
    },
  };
}

registerCartBlocks();
type Props = { world: GameWorld; program: Program; machine: Machine; task: Task; preview: boolean };
const introKey = 'cart_block_intro';
// Keep the wrap operation undoable as one drag, including the previous stack.
function wrap(ws: B.WorkspaceSvg | null, task: Task) {
  if (!ws) return;
  if (isFunctionTask(task)) return wrapInFunction(ws);
  if (isListTask(task)) return wrapInList(ws);
  if (isErrorTask(task)) return wrapInTry(ws);
  const run = ws.getTopBlocks(false).find((b) => b.type === 'cart_run');
  const loop = task !== 'conditions';
  const first = loop ? run?.getNextBlock() : run?.getDescendants(false).find((b) => b.type === 'cart_drop');
  const parent = first?.previousConnection?.targetConnection;
  if (!parent || !first) return;
  B.Events.setGroup(true);
  try {
    const wrapper = ws.newBlock(loop ? 'cart_repeat' : 'cart_check');
    wrapper.initSvg();
    wrapper.render();
    const after = loop ? null : first.getNextBlock();
    after?.previousConnection?.disconnect();
    first.previousConnection?.disconnect();
    parent.connect(wrapper.previousConnection!);
    wrapper.getInput(loop ? 'BODY' : 'OTHER')!.connection!.connect(first.previousConnection!);
    if (after) wrapper.nextConnection!.connect(after.previousConnection!);
  } finally {
    B.Events.setGroup(false);
  }
}
// Phase 3.2: adds new blocks beside the program, unconnected. The player moves the steps in
// and snaps them under When Run, so no lesson is solved by one button press.
function addLoose(ws: B.WorkspaceSvg, types: string[]): B.BlockSvg[] {
  const run = ws.getTopBlocks(false).find((b) => b.type === 'cart_run');
  const at = run?.getRelativeToSurfaceXY() ?? new B.utils.Coordinate(0, 0);
  const width = run ? run.getHeightWidth().width : 160;
  const made: B.BlockSvg[] = [];
  let y = at.y + 20;
  B.Events.setGroup(true);
  try {
    for (const type of types) {
      const block = ws.newBlock(type);
      block.initSvg();
      block.render();
      const prev = made[made.length - 1];
      if (prev?.nextConnection && block.previousConnection) prev.nextConnection.connect(block.previousConnection);
      else {
        block.moveTo(new B.utils.Coordinate(at.x + width + 60, y));
        // Leave room under an empty frame so the steps can be dropped inside it.
        y += block.getHeightWidth().height + 70;
      }
      made.push(block);
    }
    made[0]?.select();
  } finally {
    B.Events.setGroup(false);
  }
  return made;
}
// An empty "define bring_scrap" and a loose call: move the route inside, then snap the call under When Run.
function wrapInFunction(ws: B.WorkspaceSvg) {
  // The call goes on top: the define frame grows downward as the route moves in, so it never covers the call.
  addLoose(ws, ['cart_call', 'cart_define']);
}
// Wrap When Run's steps in "for each pile in piles:" under a piles list. The player still picks
// (pile) in "drive to": that choice is the lesson (Phase 3.2).
function wrapInList(ws: B.WorkspaceSvg) {
  const run = ws.getTopBlocks(false).find((b) => b.type === 'cart_run');
  const first = run?.getNextBlock();
  if (!run || !first) return;
  B.Events.setGroup(true);
  try {
    first.previousConnection?.disconnect();
    const list = ws.newBlock('cart_list');
    list.initSvg();
    list.render();
    const each = ws.newBlock('cart_each');
    each.initSvg();
    each.render();
    run.nextConnection!.connect(list.previousConnection!);
    list.nextConnection!.connect(each.previousConnection!);
    each.getInput('BODY')!.connection!.connect(first.previousConnection!);
  } finally {
    B.Events.setGroup(false);
  }
}
// Wrap the for-each body (or When Run stack) in "try / on error". "on error" stays empty and Run
// stays locked until the player chooses a backup step (F23, Phase 3.2).
function wrapInTry(ws: B.WorkspaceSvg) {
  const run = ws.getTopBlocks(false).find((b) => b.type === 'cart_run');
  if (!run) return;
  const each = run.getDescendants(false).find((b) => b.type === 'cart_each');
  const targetConn = each?.getInput('BODY')?.connection ?? run.nextConnection;
  const first = targetConn?.targetBlock();
  if (!targetConn || !first) return;
  B.Events.setGroup(true);
  try {
    first.previousConnection?.disconnect();
    const block = ws.newBlock('cart_try');
    block.initSvg();
    block.render();
    targetConn.connect(block.previousConnection!);
    block.getInput('BODY')!.connection!.connect(first.previousConnection!);
  } finally {
    B.Events.setGroup(false);
  }
}
const definedFunctions = (ws: B.Workspace) => ws.getTopBlocks(true).filter((b) => b.type === 'cart_define');
export default function BlockWorkspace({ world, program, machine, task, preview }: Props) {
  const locale = useLocale();
  const codeLang = useCodeLanguage();
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<B.WorkspaceSvg | null>(null);
  const lineIds = useRef<string[]>([]);
  const [statusKind, setStatusKind] = useState<'missing' | 'loose' | ''>('');
  const [invalid, setInvalid] = useState(false);
  const [canWrap, setCanWrap] = useState(false);
  const [show, setShow] = useState(!world.flags.has(introKey));
  const active =
    machine.runtime?.error?.line ??
    (machine.runtime && !machine.runtime.finished ? machine.runtime.currentLine : 0);
  useEffect(() => {
    const node = host.current!;
    liveSites = constructionSites(world);
    registerCartBlocks(locale, codeLang);
    const isArCode = codeLang === 'ar';
    const ws = B.inject(node, {
      renderer: 'zelos',
      rtl: isArCode,
      toolboxPosition: isArCode ? 'end' : 'start',
      toolbox: toolbox(task),
      sounds: false,
      media: import.meta.env.DEV ? '/node_modules/blockly/media/' : '/blockly-media/',
      grid: { spacing: 22, length: 2, colour: colours.grid, snap: false },
      zoom: {
        controls: false,
        wheel: false,
        startScale: 0.76,
        minScale: 0.42,
        maxScale: 1.15,
        scaleSpeed: 1.14,
      },
      move: { scrollbars: true, drag: true, wheel: true },
      trashcan: true,
      comments: false,
      collapse: false,
      disable: false,
      maxBlocks: 80,
    });
    handle.current = ws;
    let root: B.Block | undefined;
    const saved = program.blockDraft;
    try {
      if (!isArCode && saved && saved.source === program.source) {
        B.serialization.workspaces.load(saved.state, ws);
        root = ws.getTopBlocks(false).find((b) => b.type === 'cart_run');
      }
      if (!root) {
        ws.clear();
        const read = readProgram(program.source, codeLang);
        // Functions first, so "drive to (source)" finds its input when the call sites load.
        for (const def of read.defs) B.serialization.blocks.append(def, ws);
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
      const defs = definedFunctions(ws)
        .map((d) => B.serialization.blocks.save(d))
        .filter((d): d is NonNullable<typeof d> => !!d);
      const out = writeProgram(stack, defs, codeLang);
      lineIds.current = out.ids;
      setCanWrap(
        task === 'conditions'
          ? out.source.includes('drop all') && !out.source.includes('if hub')
          : isFunctionTask(task)
            ? !defs.length && !!root.getNextBlock()
            : isListTask(task)
              ? !out.source.includes('for each ') && !!root.getNextBlock()
              : isErrorTask(task)
                ? !out.source.includes('try:') && !!root.getNextBlock()
                : task !== 'order' && task !== 'variables' && !!out.source && !out.source.includes('repeat '),
      );

      setStatusKind(
        out.missing ? 'missing' : ws.getTopBlocks(false).length > 1 + defs.length ? 'loose' : '',
      );
      if (edit) {
        if (out.source !== program.source) {
          program.isTemplate = false;
          world.setProgramSource(program.id, out.source);
        }
        program.blockDraft = {
          source: program.source,
          incomplete: out.missing,
          state: B.serialization.workspaces.save(ws),
        };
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
  }, [program, world, task, locale, codeLang]);
  useEffect(() => {
    handle.current?.highlightBlock(lineIds.current[active - 1] ?? null);
  }, [active, program.source]);
  const dismiss = () => {
    world.flags.add(introKey);
    setShow(false);
  };
  const status =
    statusKind === 'missing'
      ? t('blocks.status.missing', undefined, 'Fill the empty slots before running.')
      : statusKind === 'loose'
        ? t(
            'blocks.status.loose',
            undefined,
            'Loose blocks stay here. Only the stack under When Run will run.',
          )
        : '';
  return (
    <div className="cart-lab">
      <div className="cart-tools">
        <button onClick={() => setShow(true)}>{t('blocks.howToBuild', undefined, 'How to build')}</button>
        {canWrap && (
          <button onClick={() => wrap(handle.current, task)}>
            {task === 'conditions'
              ? t('blocks.wrap.conditions', undefined, 'Wrap drop in If / Else')
              : isFunctionTask(task)
                ? t('blocks.wrap.function', undefined, 'Add a function block')
                : isListTask(task)
                  ? t('blocks.wrap.list', undefined, 'Loop over a list of piles')
                  : isErrorTask(task)
                    ? t('blocks.wrap.error', undefined, 'Wrap in try / on error')
                    : t('blocks.wrap.repeat', undefined, 'Wrap route in Repeat')}
          </button>
        )}
        <button onClick={() => handle.current?.undo(false)}>{t('blocks.undo', undefined, 'Undo')}</button>
        <button onClick={() => handle.current?.undo(true)}>{t('blocks.redo', undefined, 'Redo')}</button>
        <button
          aria-label={t('blocks.zoomOut', undefined, 'Zoom out')}
          onClick={() => handle.current?.zoomCenter(-1)}
        >
          -
        </button>
        <button
          aria-label={t('blocks.zoomIn', undefined, 'Zoom in')}
          onClick={() => handle.current?.zoomCenter(1)}
        >
          +
        </button>
        <button onClick={() => handle.current?.zoomToFit()}>{t('blocks.fit', undefined, 'Fit')}</button>
      </div>
      <div className="cart-surface">
        <div
          className="cart-board"
          ref={host}
          aria-label={t('blocks.boardAria', undefined, 'Cart block workspace')}
        />
        {show && !invalid && (
          <div className="cart-intro" role="dialog" aria-label={t('blocks.introAria', undefined, 'Meet your blocks')}>
            <strong>{t('blocks.introHeading', undefined, 'HUB \u00a0 / \u00a0 Meet your blocks')}</strong>
            <div className="cart-intro-body">
              <p>
              {task === 'variables'
                ? t(
                    'blocks.intro.variables',
                    undefined,
                    'Cards taught Cart-1 the route. Blocks let it count each trip.',
                  )
                : isFunctionTask(task)
                  ? t(
                      'blocks.intro.function',
                      undefined,
                      'A define block gives a job a name. Put the steps inside it, then use a "do" block under When Run to call it.',
                    )
                  : isListTask(task)
                    ? t(
                        'blocks.intro.list',
                        undefined,
                        'A list is a shopping list of places. Use "for each" to visit every place on the list with one loop.',
                      )
                    : isErrorTask(task)
                      ? t(
                          'blocks.intro.error',
                          undefined,
                          'Put risky steps inside "try". If a pile is empty, Cart-1 jumps to "on error" instead of stopping.',
                        )
                      : t('blocks.intro.default', undefined, 'Build a program by snapping the pieces together.')}
            </p>
            <ol>
              <li>{t('blocks.intro.step1', undefined, 'Drag a block from the left.')}</li>
              <li>
                {t('blocks.intro.step2Pre', undefined, 'Snap it under ')}
                <b>{t('blocks.whenRun', undefined, 'When Run')}</b>
                {t('blocks.intro.step2Mid', undefined, ' or inside a loop. Look for the matching outline.')}
              </li>
              <li>
                {t(
                  'blocks.intro.step3',
                  undefined,
                  'Drag it back to the tray to remove it. Use Undo to bring it back.',
                )}
              </li>
            </ol>
            </div>
            <button onClick={dismiss}>{t('learned.gotIt', undefined, 'Got it')}</button>
          </div>
        )}
        {invalid && (
          <div className="cart-intro">
            {t(
              'blocks.invalid',
              undefined,
              'This script cannot be shown as blocks. Choose another program or use the text editor if available. Your script is unchanged.',
            )}
          </div>
        )}
      </div>
      {(status || machine.runtime?.error) && (
        <div className="cart-notice">
          {status || (machine.runtime?.error ? localizeScriptError(machine.runtime.error.message) : '')}
        </div>
      )}
      {preview && (
        <details className="code-peek" open>
          <summary>{t('blocks.liveCode', undefined, 'Live code')}</summary>
          <pre>
            {displayCode(program.source, codeLang)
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
