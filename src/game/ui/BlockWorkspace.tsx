import { BLOCK_COLOURS as colours } from '../../style/uiTheme';
import * as B from 'blockly/core';
import * as en from 'blockly/msg/en';
import { useEffect, useRef, useState } from 'react';
import type { Task } from '../learningPath';
import type { GameWorld } from '../sim/world';
import type { Machine, Program } from '../sim/types';
import { useGame } from '../store';
import {
  defineLabel,
  isErrorTask,
  isFunctionTask,
  isListTask,
  parts,
  places,
  readProgram,
  splitParams,
  toolbox,
  writeProgram,
} from './blockProgram';
import './blockWorkspace.css';

B.setLocale(
  Object.fromEntries(
    Object.entries(en).filter((item): item is [string, string] => typeof item[1] === 'string'),
  ),
);
const dropdown = (options: string[][]) => ({ type: 'field_dropdown', name: 'VALUE', options });
const text = (name: string, value: string) => ({ type: 'field_input', name, text: value, spellcheck: false });
const placeLabel = (p: string) => (p === 'hub' ? 'Hub' : p);
const definitions = Object.entries(parts).map(([key, [label, group]]) => {
  const args0 =
    key === 'drive'
      ? [dropdown(places.map((p) => [placeLabel(p), p]))]
      : key === 'call'
        ? [text('NAME', 'bring_scrap'), text('ARGS', '')]
        : key === 'let'
          ? [text('VAR', 'dest'), text('FN', 'pick_dest')]
          : key === 'list'
            ? [text('VAR', 'piles'), text('ITEMS', 'scrap pile, east scrap pile')]
            : key === 'each'
              ? [text('ITEM', 'pile'), text('LIST', 'piles')]
              : key === 'ret'
                ? [dropdown(places.map((p) => [placeLabel(p), p]))]
                : key === 'say'
                  ? [
                      dropdown([
                        ['trips', 'trips'],
                        ['Trip done!', '"Trip done!"'],
                        ['Skipping empty pile', '"Skipping empty pile"'],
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
      ? { message2: 'else', message3: '%1', args3: [{ type: 'input_statement', name: 'OTHER' }] }
      : key === 'try'
        ? { message2: 'on error', message3: '%1', args3: [{ type: 'input_statement', name: 'OTHER' }] }
        : {};
  return {
    type: 'cart_' + key,
    colour: colours[group],
    message0: label,
    args0,
    ...body,
    ...otherwise,
    previousStatement: null,
    nextStatement: null,
    inputsInline: true,
  };
});
if (!B.Blocks.cart_run) {
  B.common.defineBlocksWithJsonArray([
    { type: 'cart_run', message0: 'When Run', colour: colours.run, nextStatement: null, hat: 'cap' },
    {
      type: 'cart_define',
      message0: defineLabel[0],
      args0: [text('NAME', 'bring_scrap'), text('PARAMS', '')],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      colour: colours[defineLabel[1]],
      hat: 'cap',
      inputsInline: true,
    },
    ...definitions,
  ]);
  // Inside a function, "drive to" also offers the function's inputs (source, dest).
  B.Blocks.cart_drive = {
    init(this: B.Block) {
      this.appendDummyInput()
        .appendField('drive to')
        .appendField(
          new B.FieldDropdown(function (this: B.FieldDropdown) {
            const ws = this.getSourceBlock()?.workspace;
            const inputs = (ws?.getBlocksByType('cart_define', false) ?? []).flatMap((d) =>
              splitParams(d.getFieldValue('PARAMS')),
            );
            const loopVars = (ws?.getBlocksByType('cart_each', false) ?? [])
              .map((b) => String(b.getFieldValue('ITEM') ?? '').trim())
              .filter((v) => /^[A-Za-z_]\w*$/.test(v));
            const current = this.getValue();
            return [...new Set([...places, ...inputs, ...loopVars, ...(current ? [current] : [])])].map(
              (p) => [places.includes(p) ? placeLabel(p) : '(' + p + ')', p],
            );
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
// Move the When Run stack into a new "define bring_scrap" block and call it from When Run.
function wrapInFunction(ws: B.WorkspaceSvg) {
  const run = ws.getTopBlocks(false).find((b) => b.type === 'cart_run');
  const first = run?.getNextBlock();
  if (!run || !first) return;
  B.Events.setGroup(true);
  try {
    first.previousConnection?.disconnect();
    const def = ws.newBlock('cart_define');
    def.initSvg();
    def.render();
    def.moveBy(240, 20);
    def.getInput('BODY')!.connection!.connect(first.previousConnection!);
    const call = ws.newBlock('cart_call');
    call.initSvg();
    call.render();
    run.nextConnection!.connect(call.previousConnection!);
  } finally {
    B.Events.setGroup(false);
  }
}
// Put a piles list above When Run's steps and wrap those steps in "for each pile in piles:".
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
// Wrap the for-each body (or When Run stack) in "try / on error", leaving "on error" for the player to fill.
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
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<B.WorkspaceSvg | null>(null);
  const lineIds = useRef<string[]>([]);
  const [status, setStatus] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [canWrap, setCanWrap] = useState(false);
  const [show, setShow] = useState(!world.flags.has(introKey));
  const active =
    machine.runtime?.error?.line ??
    (machine.runtime && !machine.runtime.finished ? machine.runtime.currentLine : 0);
  useEffect(() => {
    const node = host.current!;
    const ws = B.inject(node, {
      renderer: 'zelos',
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
      if (saved && saved.source === program.source) {
        B.serialization.workspaces.load(saved.state, ws);
        root = ws.getTopBlocks(false).find((b) => b.type === 'cart_run');
      }
      if (!root) {
        ws.clear();
        const read = readProgram(program.source);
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
      const out = writeProgram(stack, defs);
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

      setStatus(
        out.missing
          ? 'Fill the empty slots before running.'
          : ws.getTopBlocks(false).length > 1 + defs.length
            ? 'Loose blocks stay here. Only the stack under When Run will run.'
            : '',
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
  }, [program, world, task]);
  useEffect(() => {
    handle.current?.highlightBlock(lineIds.current[active - 1] ?? null);
  }, [active, program.source]);
  const dismiss = () => {
    world.flags.add(introKey);
    setShow(false);
  };
  return (
    <div className="cart-lab">
      <div className="cart-tools">
        <button onClick={() => setShow(true)}>How to build</button>
        {canWrap && (
          <button onClick={() => wrap(handle.current, task)}>
            {task === 'conditions'
              ? 'Wrap drop in If / Else'
              : isFunctionTask(task)
                ? 'Turn route into a function'
                : isListTask(task)
                  ? 'Loop over a list of piles'
                  : isErrorTask(task)
                    ? 'Wrap in try / on error'
                    : 'Wrap route in Repeat'}
          </button>
        )}
        <button onClick={() => handle.current?.undo(false)}>Undo</button>
        <button onClick={() => handle.current?.undo(true)}>Redo</button>
        <button aria-label="Zoom out" onClick={() => handle.current?.zoomCenter(-1)}>
          -
        </button>
        <button aria-label="Zoom in" onClick={() => handle.current?.zoomCenter(1)}>
          +
        </button>
        <button onClick={() => handle.current?.zoomToFit()}>Fit</button>
      </div>
      <div className="cart-surface">
        <div className="cart-board" ref={host} aria-label="Cart block workspace" />
        {show && !invalid && (
          <div className="cart-intro" role="dialog" aria-label="Meet your blocks">
            <strong>HUB &nbsp; / &nbsp; Meet your blocks</strong>
            <p>
              {task === 'variables'
                ? 'Cards taught Cart-1 the route. Blocks let it count each trip.'
                : isFunctionTask(task)
                  ? 'A define block gives a job a name. Put the steps inside it, then use a "do" block under When Run to call it.'
                  : isListTask(task)
                    ? 'A list is a shopping list of places. Use "for each" to visit every place on the list with one loop.'
                    : isErrorTask(task)
                      ? 'Put risky steps inside "try". If a pile is empty, Cart-1 jumps to "on error" instead of stopping.'
                      : 'Build a program by snapping the pieces together.'}
            </p>
            <ol>
              <li>Drag a block from the left.</li>
              <li>
                Snap it under <b>When Run</b> or inside a loop. Look for the matching outline.
              </li>
              <li>Drag it back to the tray to remove it. Use Undo to bring it back.</li>
            </ol>
            <button onClick={dismiss}>Got it</button>
          </div>
        )}
        {invalid && (
          <div className="cart-intro">
            This script cannot be shown as blocks. Choose another program or use the text editor if available.
            Your script is unchanged.
          </div>
        )}
      </div>
      {(status || machine.runtime?.error) && (
        <div className="cart-notice">{status || machine.runtime?.error?.message}</div>
      )}
      {preview && (
        <details className="code-peek" open>
          <summary>Live code</summary>
          <pre>
            {program.source.split('\n').map((s, i) => (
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
