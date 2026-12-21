/**
 * Types and column-mapping utilities for the pure REBOOT Script Arabic translator.
 * Pure TypeScript: no React or Three.js (enforced by ESLint).
 */

export interface ColumnSpan {
  enFrom: number;
  enTo: number;
  arFrom: number;
  arTo: number;
}

export interface LineMapping {
  /** 1-based line number (identical in English and Arabic). */
  line: number;
  enText: string;
  arText: string;
  spans: ColumnSpan[];
}

export interface TranslationResult {
  text: string;
  lines: LineMapping[];
}

/** Maps a single English 0-based column on a line to the corresponding Arabic 0-based column. */
export function mapEnColToAr(mapping: LineMapping, col: number, side: 'start' | 'end' = 'start'): number {
  const { spans, arText } = mapping;
  if (spans.length === 0) return Math.min(col, arText.length);
  for (const s of spans) {
    if (side === 'start') {
      if (col >= s.enFrom && col < s.enTo) {
        if (s.enTo - s.enFrom === s.arTo - s.arFrom) return s.arFrom + (col - s.enFrom);
        return s.arFrom;
      }
      if (col < s.enFrom) return s.arFrom;
    } else {
      if (col > s.enFrom && col <= s.enTo) {
        if (s.enTo - s.enFrom === s.arTo - s.arFrom) return s.arFrom + (col - s.enFrom);
        return s.arTo;
      }
      if (col <= s.enFrom) return s.arFrom;
    }
  }
  const last = spans[spans.length - 1];
  return Math.min(arText.length, last.arTo + Math.max(0, col - last.enTo));
}

/** Maps an English 0-based column range [from, to) on a line to an Arabic range [arFrom, arTo). */
export function mapEnRangeToAr(mapping: LineMapping, from: number, to: number): { from: number; to: number } {
  const { spans, arText } = mapping;
  if (spans.length === 0) {
    const f = Math.max(0, Math.min(from, arText.length));
    const t = Math.max(f, Math.min(to, arText.length));
    return { from: f, to: t };
  }
  const overlapping = spans.filter((s) => s.enTo > from && s.enFrom < to);
  if (overlapping.length > 0) {
    const first = overlapping[0];
    const last = overlapping[overlapping.length - 1];
    const arFrom =
      from > first.enFrom && first.enTo - first.enFrom === first.arTo - first.arFrom
        ? first.arFrom + (from - first.enFrom)
        : first.arFrom;
    const arTo =
      to < last.enTo && last.enTo - last.enFrom === last.arTo - last.arFrom
        ? last.arFrom + (to - last.enFrom)
        : last.arTo;
    return { from: arFrom, to: Math.max(arFrom, arTo) };
  }
  const arFrom = mapEnColToAr(mapping, from, 'start');
  const arTo = to <= from ? arFrom : Math.max(arFrom, mapEnColToAr(mapping, to, 'end'));
  return { from: arFrom, to: arTo };
}

/** Maps a single Arabic 0-based column on a line to the corresponding English 0-based column. */
export function mapArColToEn(mapping: LineMapping, col: number, side: 'start' | 'end' = 'start'): number {
  const { spans, enText } = mapping;
  if (spans.length === 0) return Math.min(col, enText.length);
  for (const s of spans) {
    if (side === 'start') {
      if (col >= s.arFrom && col < s.arTo) {
        if (s.enTo - s.enFrom === s.arTo - s.arFrom) return s.enFrom + (col - s.arFrom);
        return s.enFrom;
      }
      if (col < s.arFrom) return s.enFrom;
    } else {
      if (col > s.arFrom && col <= s.arTo) {
        if (s.enTo - s.enFrom === s.arTo - s.arFrom) return s.enFrom + (col - s.arFrom);
        return s.enTo;
      }
      if (col <= s.arFrom) return s.enFrom;
    }
  }
  const last = spans[spans.length - 1];
  return Math.min(enText.length, last.enTo + Math.max(0, col - last.arTo));
}

/** Maps an Arabic 0-based column range [from, to) on a line to an English range [enFrom, enTo). */
export function mapArRangeToEn(mapping: LineMapping, from: number, to: number): { from: number; to: number } {
  const { spans, enText } = mapping;
  if (spans.length === 0) {
    const f = Math.max(0, Math.min(from, enText.length));
    const t = Math.max(f, Math.min(to, enText.length));
    return { from: f, to: t };
  }
  const overlapping = spans.filter((s) => s.arTo > from && s.arFrom < to);
  if (overlapping.length > 0) {
    const first = overlapping[0];
    const last = overlapping[overlapping.length - 1];
    const enFrom =
      from > first.arFrom && first.enTo - first.enFrom === first.arTo - first.arFrom
        ? first.enFrom + (from - first.arFrom)
        : first.enFrom;
    const enTo =
      to < last.arTo && last.enTo - last.enFrom === last.arTo - last.arFrom
        ? last.enFrom + (to - last.arFrom)
        : last.enTo;
    return { from: enFrom, to: Math.max(enFrom, enTo) };
  }
  const enFrom = mapArColToEn(mapping, from, 'start');
  const enTo = to <= from ? enFrom : Math.max(enFrom, mapArColToEn(mapping, to, 'end'));
  return { from: enFrom, to: enTo };
}
