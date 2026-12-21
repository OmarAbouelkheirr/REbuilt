/**
 * Pure presentation-only status formatters for My Journey.
 * Translates saved runtime status strings into polished Egyptian Arabic / English
 * without mutating saved world state.
 */
import { displayPlace, t, type Locale } from '../i18n';
import type { Building, Machine } from '../sim/types';

export function formatBuildingState(state: Building['state']): string {
  if (state === 'operational') {
    return t('journey.status.buildingOperational', undefined, 'Running');
  }
  if (state === 'construction') {
    return t('journey.status.buildingConstruction', undefined, 'Under construction');
  }
  return t('journey.status.buildingDamaged', undefined, 'Needs repair');
}

export function formatMachineState(state: Machine['state'], wasRunning: boolean): string {
  if (wasRunning || state === 'running') {
    return t('journey.status.machineRunning', undefined, 'Running at save');
  }
  if (state === 'error') {
    return t('journey.status.machineError', undefined, 'Stopped on error');
  }
  if (state === 'malfunction') {
    return t('journey.status.machineMalfunction', undefined, 'Needs troubleshooting');
  }
  if (state === 'broken') {
    return t('journey.status.machineBroken', undefined, 'Needs repair');
  }
  return t('journey.status.machineIdle', undefined, 'Idle at save');
}

/**
 * Formats building `codeStatus` for display without mutating the saved string.
 * Recognizes the canonical English status messages produced by `GameWorld.runBuildingCode`
 * and renders crisp Egyptian Arabic when `locale === 'ar-EG'`.
 */
export function formatBuildingCodeStatus(rawStatus: string, locale: Locale): string {
  const trimmed = rawStatus.trim();
  if (!trimmed) return '';
  if (locale !== 'ar-EG') return trimmed;

  if (trimmed === 'OK' || trimmed === 'Code active.') {
    return t('journey.status.codeActive', undefined, 'Code active');
  }
  if (trimmed === 'Request solved.') {
    return t('journey.status.requestSolved', undefined, 'Request solved');
  }
  if (trimmed === 'Building is not programmable.') {
    return t('journey.status.notProgrammable', undefined, 'Not programmable');
  }
  if (/^Nothing to run yet: only comments\./i.test(trimmed)) {
    return t('journey.status.onlyComments', undefined, 'Only comments — no runnable command yet');
  }
  if (/^No orders: the Workshop makes nothing\./i.test(trimmed)) {
    return t('journey.status.workshopNoOrders', undefined, 'No crafting orders yet');
  }

  const fixMatch = trimmed.match(/^Fix\s+(\d+)\s+error\(s\)\s+first\.$/i);
  if (fixMatch) {
    return t('journey.status.fixErrors', { count: Number(fixMatch[1]) }, 'Fix {count} error(s) first');
  }

  const lineErrMatch = trimmed.match(/^Line\s+(\d+):\s*(.+)$/i);
  if (lineErrMatch) {
    return t(
      'journey.status.lineError',
      { line: Number(lineErrMatch[1]), msg: lineErrMatch[2] },
      'Line {line}: {msg}',
    );
  }

  const runningMatch = trimmed.match(/^Running:\s*(.+?)\.?$/i);
  if (runningMatch) {
    const rawParts = runningMatch[1].split(/,\s*/);
    const translatedParts = rawParts.map((part) => {
      if (/^made\s+1\s+batch/i.test(part)) {
        return t(
          'journey.status.madeBatch',
          undefined,
          'Produced 1 batch (workers keep producing)',
        );
      }
      const coolMatch = part.match(/^next\s+batch\s+in\s+(\d+)\s*s$/i);
      if (coolMatch) {
        return t(
          'journey.status.nextBatchIn',
          { seconds: Number(coolMatch[1]) },
          'Next batch in {seconds}s',
        );
      }
      const routeMatch = part.match(/^routed\s+output\s*(?:→|->)\s*(.+)$/i);
      if (routeMatch) {
        return t(
          'journey.status.routedOutput',
          { target: displayPlace(routeMatch[1].trim()) },
          'Output routed to {target}',
        );
      }
      return part;
    });
    return t(
      'journey.status.runningSummary',
      { details: translatedParts.join(' · ') },
      'Running: {details}',
    );
  }

  return trimmed;
}
