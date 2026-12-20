import { BLOCK_COLOURS as colours } from '../../style/uiTheme';
import * as B from 'blockly/core';
import * as en from 'blockly/msg/en';
import { useEffect, useRef, useState } from 'react';
import type { Task } from '../learningPath';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import {
  ORDER_ITEMS,
  ORDER_SITES,
  orderParts,
  ordersToolbox,
  readOrdersProgram,
  whenReturnsLabel,
  writeOrdersProgram,
} from './ordersProgram';
import './blockWorkspace.css';

B.setLocale(
  Object.fromEntries(
    Object.entries(en).filter((item): item is [string, string] => typeof item[1] === 'string'),
  ),
);

const dropdown = (options: string[][]) => ({ type: 'field_dropdown', name: 'VALUE', options });
const text = (name: string, value: string) => ({
  type: 'field_input',
  name,
  text: value,
  spellcheck: false,
});

if (!B.Blocks.nadia_run) {
  const definitions = Object.entries(orderParts).map(([key, [label, group]]) => {
    const args0 =
      key === 'explore'
        ? [dropdown(ORDER_SITES.map((p) => [p, p]))]
        : key === 'bring'
          ? [dropdown(ORDER_ITEMS.map((i) => [i, i]))]
          : key === 'say'
            ? [text('VALUE', 'Checking camp')]
            : key === 'wait'
              ? [{ type: 'field_number', name: 'VALUE', value: 2, min: 0 }]
              : [];
    return {
      type: 'nadia_' + key,
      colour: colours[group],
      message0: label,
      args0,
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
    };
  });

  B.common.defineBlocksWithJsonArray([
    {
      type: 'nadia_run',
      message0: 'When Run',
      colour: colours.run,
      nextStatement: null,
      hat: 'cap',
    },
    {
      type: 'nadia_when_returns',
      message0: whenReturnsLabel[0],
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
  B.Blocks.nadia_bring = {
    ...baseBring,
    init(this: B.Block) {
      this.appendDummyInput()
        .appendField('tell nadia to bring')
        .appendField(
          new B.FieldDropdown(function (this: B.FieldDropdown) {
            const current = this.getValue();
            const vals = [...new Set([...ORDER_ITEMS, ...(current ? [current] : [])])];
            return vals.map((v) => [v, v]);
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
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<B.WorkspaceSvg | null>(null);
  const lineIds = useRef<string[]>([]);
  const [status, setStatus] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [show, setShow] = useState(!world.flags.has(INTRO_KEY));

  const rt = world.ordersRuntime;
  const active = rt?.error?.line ?? (rt && !rt.finished ? rt.currentLine : 0);

  useEffect(() => {
    const node = host.current!;
    const ws = B.inject(node, {
      renderer: 'zelos',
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
      if (saved?.source === world.ordersSource) {
        try {
          B.serialization.workspaces.load(saved.state, ws);
          root = ws.getTopBlocks(false).find((b) => b.type === 'nadia_run');
        } catch {
          // An older workspace may contain obsolete blocks. Recover the runnable script.
        }
      }
      if (!root) {
        ws.clear();
        const read = readOrdersProgram(world.ordersSource);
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
      const out = writeOrdersProgram(stack, events);
      lineIds.current = out.ids;

      const looseCount = ws.getTopBlocks(false).length - 1 - events.length;
      setStatus(
        out.missing
          ? 'Snap an order under When Run and fill any empty event or text slots before running.'
          : looseCount > 0
            ? 'Loose blocks stay here. Only blocks under When Run or when nadia returns will run.'
            : '',
      );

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
    // Rebuild workspace when switching tasks/worlds so the toolbox matches the active lesson.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, task]);

  useEffect(() => {
    handle.current?.highlightBlock(lineIds.current[active - 1] ?? null);
  }, [active, world.ordersSource]);

  const dismiss = () => {
    world.flags.add(INTRO_KEY);
    setShow(false);
  };

  return (
    <div className="cart-lab orders-lab">
      <div className="cart-tools">
        <button type="button" onClick={() => setShow(true)}>
          How to build
        </button>
        <button type="button" onClick={() => handle.current?.undo(false)}>
          Undo
        </button>
        <button type="button" onClick={() => handle.current?.undo(true)}>
          Redo
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => handle.current?.zoomCenter(-1)}>
          -
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => handle.current?.zoomCenter(1)}>
          +
        </button>
        <button type="button" onClick={() => handle.current?.zoomToFit()}>
          Fit
        </button>
      </div>
      <div className="cart-surface">
        <div className="cart-board" ref={host} aria-label="Nadia orders block workspace" />
        {show && !invalid && (
          <div className="cart-intro" role="dialog" aria-label="Meet Nadia's orders">
            <strong>HUB &nbsp; / &nbsp; Nadia’s Orders</strong>
            <p>
              {task === 'order-bring'
                ? 'Tell Nadia what to carry BEFORE you send her out to explore.'
                : task === 'order-when'
                  ? 'Nadia walks while your code keeps going. Snap a "when nadia returns" block and place a report block inside it.'
                  : task === 'far-valley'
                    ? 'Build the Garage and Scout Truck first, then send Nadia with your orders.'
                    : 'Build orders for Nadia by snapping blocks under When Run.'}
            </p>
            <ol>
              <li>Drag an order block from the left tray.</li>
              <li>
                Snap it under <b>When Run</b> (or inside <b>when nadia returns</b>).
              </li>
              <li>Click a block’s dropdown to pick a place or item. Use Undo to step back.</li>
            </ol>
            <button type="button" onClick={dismiss}>
              Got it
            </button>
          </div>
        )}
        {invalid && (
          <div className="cart-intro">
            This script cannot be shown as blocks. Switch to Code mode to keep editing. Your script is
            unchanged.
          </div>
        )}
      </div>
      {(status || rt?.error) && <div className="cart-notice">{status || rt?.error?.message}</div>}
      {preview && (
        <details className="code-peek" open>
          <summary>Live code</summary>
          <pre>
            {world.ordersSource.split('\n').map((s, i) => (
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
