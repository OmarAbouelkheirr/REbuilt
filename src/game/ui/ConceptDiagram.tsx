import { ModelThumb, type ThumbKind } from './BuildingThumbnail';

interface FlowNode {
  kind: ThumbKind;
  label: string;
  tag?: string;
  tagTone?: 'amber' | 'teal' | 'rust';
}

interface FlowStep {
  node: FlowNode;
  arrow?: string;
}

interface VisualFlowSpec {
  loopBadge?: string;
  steps: FlowStep[];
  branch?: {
    yesLabel: string;
    yesNode: FlowNode;
    noLabel: string;
    noNode: FlowNode;
  };
}

const FLOWS: Record<string, VisualFlowSpec> = {
  sequence: {
    steps: [
      { node: { kind: 'cart', label: 'Cart-1' }, arrow: 'go to' },
      { node: { kind: 'scrap', label: 'Scrap Pile', tag: 'pick up', tagTone: 'amber' }, arrow: 'go to' },
      { node: { kind: 'hub', label: 'Central Hub', tag: 'drop all', tagTone: 'teal' } },
    ],
  },
  commands: {
    steps: [
      { node: { kind: 'cart', label: 'Cart-1', tag: 'go to', tagTone: 'amber' }, arrow: '→' },
      { node: { kind: 'scrap', label: 'Scrap', tag: 'pick up 4', tagTone: 'amber' }, arrow: '→' },
      { node: { kind: 'warehouse', label: 'Warehouse', tag: 'drop all', tagTone: 'teal' } },
    ],
  },
  loops: {
    loopBadge: '↺ repeat 4 times',
    steps: [
      { node: { kind: 'cart', label: 'Cart-1' }, arrow: 'go to' },
      { node: { kind: 'scrap', label: 'Scrap Pile', tag: '+4', tagTone: 'amber' }, arrow: 'deliver' },
      { node: { kind: 'hub', label: 'Central Hub', tag: 'drop all', tagTone: 'teal' }, arrow: '↺' },
    ],
  },
  'infinite-loop': {
    loopBadge: '↺ repeat forever',
    steps: [
      { node: { kind: 'cart', label: 'Cart-1' }, arrow: 'go to' },
      { node: { kind: 'scrap', label: 'Scrap Pile' }, arrow: 'deliver' },
      { node: { kind: 'warehouse', label: 'Warehouse' }, arrow: '∞ ↺' },
    ],
  },
  variables: {
    steps: [
      { node: { kind: 'cart', label: 'Cart-1', tag: 'trips = 0', tagTone: 'amber' }, arrow: 'trip 1' },
      { node: { kind: 'scrap', label: 'Scrap Pile', tag: 'trips = 1', tagTone: 'amber' }, arrow: 'trip 2' },
      { node: { kind: 'hub', label: 'Central Hub', tag: 'trips = 2', tagTone: 'teal' } },
    ],
  },
  conditionals: {
    steps: [
      { node: { kind: 'cart', label: 'Cart-1' }, arrow: 'check' },
      { node: { kind: 'hub', label: 'Hub Full?', tag: 'if hub is full', tagTone: 'amber' } },
    ],
    branch: {
      yesLabel: 'YES →',
      yesNode: { kind: 'warehouse', label: 'Warehouse', tag: 'drop all', tagTone: 'teal' },
      noLabel: 'NO →',
      noNode: { kind: 'hub', label: 'Central Hub', tag: 'drop all', tagTone: 'amber' },
    },
  },
  functions: {
    loopBadge: 'haul() = 1 reusable trip',
    steps: [
      { node: { kind: 'cart', label: 'Cart-1', tag: 'haul()', tagTone: 'teal' }, arrow: '→' },
      { node: { kind: 'scrap', label: 'Scrap Pile' }, arrow: '→' },
      { node: { kind: 'hub', label: 'Central Hub' } },
    ],
  },
  parameters: {
    loopBadge: 'haul(pile, store)',
    steps: [
      { node: { kind: 'scrap', label: 'pile', tag: 'Input 1', tagTone: 'amber' }, arrow: '+' },
      { node: { kind: 'cart', label: 'Cart-1', tag: 'haul()', tagTone: 'teal' }, arrow: '→' },
      { node: { kind: 'warehouse', label: 'store', tag: 'Input 2', tagTone: 'teal' } },
    ],
  },
  'return-values': {
    steps: [
      { node: { kind: 'hub', label: 'Check Hub', tag: 'pick_store()', tagTone: 'amber' }, arrow: 'return' },
      { node: { kind: 'warehouse', label: '"warehouse"', tag: 'Answer', tagTone: 'teal' }, arrow: 'go to' },
      { node: { kind: 'cart', label: 'Cart-1', tag: 'delivers', tagTone: 'teal' } },
    ],
  },
  lists: {
    loopBadge: 'for each pile in [ ... ]',
    steps: [
      { node: { kind: 'cart', label: 'Cart-1' }, arrow: '1st' },
      { node: { kind: 'scrap', label: 'Scrap #1', tag: 'Item 1', tagTone: 'amber' }, arrow: '2nd' },
      { node: { kind: 'scrap', label: 'East Scrap', tag: 'Item 2', tagTone: 'amber' }, arrow: 'drop' },
      { node: { kind: 'hub', label: 'Central Hub' } },
    ],
  },
  errors: {
    steps: [
      { node: { kind: 'cart', label: 'Cart-1' }, arrow: 'try:' },
      { node: { kind: 'scrap', label: 'Empty Pile', tag: '✕ Error', tagTone: 'rust' } },
    ],
    branch: {
      yesLabel: 'on error: →',
      yesNode: { kind: 'scrap', label: 'Main Scrap', tag: 'Backup ✓', tagTone: 'teal' },
      noLabel: 'then →',
      noNode: { kind: 'hub', label: 'Central Hub', tag: 'No crash!', tagTone: 'amber' },
    },
  },
  messages: {
    steps: [
      { node: { kind: 'cart', label: 'Cart-1', tag: 'send "full"', tagTone: 'amber' }, arrow: '📡' },
      { node: { kind: 'comms', label: 'Comm Tower' }, arrow: '📡' },
      { node: { kind: 'cart', label: 'Cart-2', tag: 'when message', tagTone: 'teal' } },
    ],
  },
  'building-code': {
    steps: [
      { node: { kind: 'scrap', label: '2 Materials' }, arrow: '→' },
      { node: { kind: 'workshop', label: 'Workshop', tag: 'craft kit', tagTone: 'amber' }, arrow: '→' },
      { node: { kind: 'kit', label: 'Repair Kit', tag: 'Output', tagTone: 'teal' } },
    ],
  },
  dependency: {
    steps: [
      { node: { kind: 'generator', label: 'Generator', tag: '⚡ Power', tagTone: 'amber' }, arrow: '→' },
      { node: { kind: 'water', label: 'Water Pump', tag: '💧 Water', tagTone: 'teal' }, arrow: '→' },
      { node: { kind: 'farm', label: 'Hydro Farm', tag: '🌾 Food', tagTone: 'teal' } },
    ],
  },
  debugging: {
    steps: [
      { node: { kind: 'cart', label: 'Step 1 Line', tag: 'Step', tagTone: 'amber' }, arrow: '→' },
      { node: { kind: 'hub', label: 'Watch State', tag: 'Rewind', tagTone: 'teal' }, arrow: '→' },
      { node: { kind: 'warehouse', label: 'Log Console', tag: 'say "..."', tagTone: 'teal' } },
    ],
  },
};

function FlowItem({ node }: { node: FlowNode }) {
  return (
    <div className="vf-item">
      <div className="vf-model">
        <ModelThumb kind={node.kind} label={node.label} />
      </div>
      <span className="vf-label">{node.label}</span>
      {node.tag && <span className={`vf-tag is-${node.tagTone ?? 'amber'}`}>{node.tag}</span>}
    </div>
  );
}

/**
 * Pure visual 3D model sequence diagram — zero cards, zero text walls.
 * Shows real 3D game models connected by bold directional arrows so players grasp the flow at a glance.
 */
export function ConceptDiagram({ id }: { id: string }) {
  const flow = FLOWS[id];
  if (!flow) return null;

  return (
    <div className={`vf-strip ${flow.loopBadge ? 'is-loop' : ''}`} aria-label={`Visual 3D flow for ${id}`}>
      {flow.loopBadge && <div className="vf-loop-pill">{flow.loopBadge}</div>}
      <div className="vf-row">
        {flow.steps.map((s, i) => (
          <div key={`${s.node.label}-${i}`} className="vf-seg">
            <FlowItem node={s.node} />
            {s.arrow && (
              <div className="vf-arrow-col" aria-hidden>
                {s.arrow !== '→' && <span className="vf-arrow-txt">{s.arrow}</span>}
                <span className="vf-arrow-line">━━▶</span>
              </div>
            )}
          </div>
        ))}
        {flow.branch && (
          <div className="vf-branch">
            <div className="vf-branch-row">
              <span className="vf-branch-lbl is-teal">{flow.branch.yesLabel}</span>
              <FlowItem node={flow.branch.yesNode} />
            </div>
            <div className="vf-branch-row">
              <span className="vf-branch-lbl is-amber">{flow.branch.noLabel}</span>
              <FlowItem node={flow.branch.noNode} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
