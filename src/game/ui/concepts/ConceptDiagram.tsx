import { t, useCodeLanguage, useLocale } from '../../i18n';
import { ModelThumb, type ThumbKind } from '../terminals/BuildingThumbnail';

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
  /** Shows a thick return arrow looping back from the last step to step 1. */
  loopReturnLabel?: string;
  steps: FlowStep[];
  branch?: {
    yesLabel: string;
    yesNode: FlowNode;
    noLabel: string;
    noNode: FlowNode;
    noTone?: 'amber' | 'rust';
  };
}

const FLOWS: Record<string, VisualFlowSpec> = {
  sequence: {
    steps: [
      { node: { kind: 'cart', label: 'Cart-1' }, arrow: 'go to' },
      { node: { kind: 'scrap', label: 'Scrap Pile', tag: 'pick up', tagTone: 'amber' }, arrow: 'deliver' },
      { node: { kind: 'hub', label: 'Central Hub', tag: 'drop all', tagTone: 'teal' } },
    ],
  },
  commands: {
    steps: [
      { node: { kind: 'cart', label: 'Cart-1', tag: 'go to', tagTone: 'amber' }, arrow: 'next' },
      { node: { kind: 'scrap', label: 'Scrap', tag: 'pick up 4', tagTone: 'amber' }, arrow: 'next' },
      { node: { kind: 'warehouse', label: 'Warehouse', tag: 'drop all', tagTone: 'teal' } },
    ],
  },
  loops: {
    loopBadge: 'LOOP · Repeat ×4',
    loopReturnLabel: '↺ Back to Step 1 · ×4',
    steps: [
      { node: { kind: 'cart', label: 'Cart-1' }, arrow: 'go to' },
      { node: { kind: 'scrap', label: 'Scrap Pile', tag: '+4', tagTone: 'amber' }, arrow: 'deliver' },
      { node: { kind: 'hub', label: 'Central Hub', tag: 'drop all', tagTone: 'teal' } },
    ],
  },
  'infinite-loop': {
    loopBadge: 'LOOP · Repeat Forever',
    loopReturnLabel: '↺ Back to Step 1 · ∞',
    steps: [
      { node: { kind: 'cart', label: 'Cart-1' }, arrow: 'go to' },
      { node: { kind: 'scrap', label: 'Scrap Pile' }, arrow: 'deliver' },
      { node: { kind: 'warehouse', label: 'Warehouse' } },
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
      yesLabel: 'YES',
      yesNode: { kind: 'warehouse', label: 'Warehouse', tag: 'drop all', tagTone: 'teal' },
      noLabel: 'NO',
      noNode: { kind: 'hub', label: 'Central Hub', tag: 'drop all', tagTone: 'amber' },
      noTone: 'amber',
    },
  },
  functions: {
    loopBadge: 'FUNCTION · haul() = 1 reusable trip',
    steps: [
      { node: { kind: 'cart', label: 'Cart-1', tag: 'haul()', tagTone: 'teal' }, arrow: 'go to' },
      { node: { kind: 'scrap', label: 'Scrap Pile' }, arrow: 'deliver' },
      { node: { kind: 'hub', label: 'Central Hub' } },
    ],
  },
  parameters: {
    loopBadge: 'PARAMETERS · haul(pile, store)',
    steps: [
      { node: { kind: 'scrap', label: 'pile', tag: 'Input 1', tagTone: 'amber' }, arrow: 'into' },
      { node: { kind: 'cart', label: 'Cart-1', tag: 'haul()', tagTone: 'teal' }, arrow: 'to' },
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
    loopBadge: 'LIST · for each pile in [ ... ]',
    loopReturnLabel: '↺ Next item in list',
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
      { node: { kind: 'scrap', label: 'Empty Pile', tag: 'Error!', tagTone: 'rust' } },
    ],
    branch: {
      yesLabel: 'ON ERROR',
      yesNode: { kind: 'scrap', label: 'Main Scrap', tag: 'Backup ✓', tagTone: 'teal' },
      noLabel: 'SAFE',
      noNode: { kind: 'hub', label: 'Central Hub', tag: 'No crash!', tagTone: 'amber' },
      noTone: 'amber',
    },
  },
  messages: {
    steps: [
      { node: { kind: 'cart', label: 'Cart-1', tag: 'send "full"', tagTone: 'amber' }, arrow: 'signal' },
      { node: { kind: 'comms', label: 'Comm Tower' }, arrow: 'relay' },
      { node: { kind: 'cart', label: 'Cart-2', tag: 'when message', tagTone: 'teal' } },
    ],
  },
  delegation: {
    steps: [
      { node: { kind: 'hub', label: 'Your orders', tag: 'nadia.explore', tagTone: 'amber' }, arrow: 'she walks' },
      { node: { kind: 'role_scout', label: 'Nadia', tag: 'You keep going', tagTone: 'teal' }, arrow: 'later' },
      { node: { kind: 'scrap', label: 'Rail Yard', tag: 'when nadia returns', tagTone: 'teal' } },
    ],
  },
  'building-code': {
    steps: [
      { node: { kind: 'scrap', label: '2 Materials' }, arrow: 'input' },
      { node: { kind: 'workshop', label: 'Workshop', tag: 'craft kit', tagTone: 'amber' }, arrow: 'output' },
      { node: { kind: 'kit', label: 'Repair Kit', tag: 'Ready', tagTone: 'teal' } },
    ],
  },
  dependency: {
    steps: [
      { node: { kind: 'generator', label: 'Generator', tag: 'Power', tagTone: 'amber' }, arrow: 'powers' },
      { node: { kind: 'water', label: 'Water Pump', tag: 'Water', tagTone: 'teal' }, arrow: 'feeds' },
      { node: { kind: 'farm', label: 'Hydro Farm', tag: 'Food', tagTone: 'teal' } },
    ],
  },
  debugging: {
    steps: [
      { node: { kind: 'cart', label: 'Step 1 Line', tag: 'Step', tagTone: 'amber' }, arrow: 'check' },
      { node: { kind: 'hub', label: 'Watch State', tag: 'Rewind', tagTone: 'teal' }, arrow: 'read' },
      { node: { kind: 'warehouse', label: 'Log Console', tag: 'say "..."', tagTone: 'teal' } },
    ],
  },
};

function ThickArrow({ label }: { label?: string }) {
  return (
    <div className="vf-arrow-col" aria-hidden>
      {label && <span className="vf-arrow-txt">{label}</span>}
      <svg className="vf-arrow-svg" viewBox="0 0 48 20" width="44" height="18">
        <path d="M2 10 H36" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M31 3 L45 10 L31 17 Z" fill="currentColor" />
      </svg>
    </div>
  );
}

function FlowItem({ node, stepNum }: { node: FlowNode; stepNum?: number }) {
  const label = t(`diag.lbl.${node.label}`, undefined, node.label);
  const tag = node.tag ? t(`diag.tag.${node.tag}`, undefined, node.tag) : undefined;
  return (
    <div className="vf-item">
      <div className="vf-model">
        {stepNum !== undefined && <span className="vf-step-num">{stepNum}</span>}
        <ModelThumb kind={node.kind} label={label} />
      </div>
      <span className="vf-label">{label}</span>
      {tag && <span className={`vf-tag is-${node.tagTone ?? 'amber'}`}>{tag}</span>}
    </div>
  );
}

/**
 * Pure visual 3D model sequence diagram used by both ConceptCard and the Docs Library.
 * Shows larger 3D game models, numbered steps, thick directional arrows, a prominent loop-back arrow,
 * and clear YES/NO branch forks so players grasp the core structure at a glance.
 */
export function ConceptDiagram({ id }: { id: string }) {
  useLocale();
  useCodeLanguage();
  const flow = FLOWS[id];
  if (!flow) return null;

  const branchBase = flow.steps.length;
  const loopBadge = flow.loopBadge ? t(`diag.loopBadge.${id}`, undefined, flow.loopBadge) : undefined;
  const loopReturnLabel = flow.loopReturnLabel
    ? t(`diag.loopReturn.${id}`, undefined, flow.loopReturnLabel)
    : undefined;

  return (
    <div
      className={`vf-strip ${loopReturnLabel ? 'is-loop' : ''} ${flow.branch ? 'is-branch' : ''}`}
      aria-label={t('diag.aria', { id }, `Visual 3D flow for ${id}`)}
    >
      {loopBadge && <div className="vf-loop-pill">{loopBadge}</div>}
      <div className="vf-row">
        {flow.steps.map((s, i) => (
          <div key={`${s.node.label}-${i}`} className="vf-seg">
            <FlowItem node={s.node} stepNum={i + 1} />
            {s.arrow && <ThickArrow label={t(`diag.arrow.${s.arrow}`, undefined, s.arrow)} />}
          </div>
        ))}
        {flow.branch && (
          <div className="vf-branch">
            <svg className="vf-fork-svg" viewBox="0 0 28 160" width="26" height="150" aria-hidden>
              <path
                d="M2 80 H14 V38 H26"
                fill="none"
                stroke="var(--ui-teal-dark)"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M2 80 H14 V122 H26"
                fill="none"
                stroke="var(--ui-amber-dark)"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div className="vf-branch-lanes">
              <div className="vf-branch-row is-yes">
                <span className="vf-branch-lbl is-teal">
                  {t(`diag.branch.${flow.branch.yesLabel}`, undefined, flow.branch.yesLabel)}
                </span>
                <FlowItem node={flow.branch.yesNode} stepNum={branchBase + 1} />
              </div>
              <div className="vf-branch-row is-no">
                <span className={`vf-branch-lbl is-${flow.branch.noTone ?? 'amber'}`}>
                  {t(`diag.branch.${flow.branch.noLabel}`, undefined, flow.branch.noLabel)}
                </span>
                <FlowItem node={flow.branch.noNode} stepNum={branchBase + 2} />
              </div>
            </div>
          </div>
        )}
      </div>
      {loopReturnLabel && (
        <div className="vf-loop-return" aria-hidden>
          <svg className="vf-loop-svg" viewBox="0 0 420 34" preserveAspectRatio="none">
            <path
              d="M396 2 V18 Q396 26 388 26 H34 Q26 26 26 18 V9"
              fill="none"
              stroke="var(--ui-amber-dark)"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path d="M18 13 L26 2 L34 13 Z" fill="var(--ui-amber-dark)" />
          </svg>
          <span className="vf-loop-return-pill">{loopReturnLabel}</span>
        </div>
      )}
    </div>
  );
}
