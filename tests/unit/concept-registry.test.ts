import { describe, expect, it } from 'vitest';
import { libraryEntry } from '../../src/game/content/library';
import { CHAPTER_VISUALS, CONCEPT_PAGE, detectConceptLines } from '../../src/game/ui/concepts/ConceptCard';
import { LEARNED } from '../../src/game/ui/concepts/lessons';

/**
 * Concept registry: every learned concept card points at a real Library page that teaches
 * the same idea, and each chapter card links to a page that exists.
 */
describe('concept registry', () => {
  it('gives every learned concept a Library page that exists', () => {
    for (const key of Object.keys(LEARNED)) {
      const page = CONCEPT_PAGE[key];
      expect(page, `concept ${key} has no Library page`).toBeTruthy();
      expect(libraryEntry(page), `concept ${key} → missing page ${page}`).toBeTruthy();
    }
  });

  it('teaches delegation (not messages) for Nadia orders, and encoding for Chapter 8', () => {
    for (const key of ['order-explore', 'order-bring', 'order-when']) expect(CONCEPT_PAGE[key]).toBe('delegation');
    expect(CHAPTER_VISUALS['8'].docsPage).toBe('encoding');
    expect(libraryEntry('encoding')?.summary).toMatch(/A=1/);
  });

  it('links every chapter card to an existing page', () => {
    for (const [chapter, spec] of Object.entries(CHAPTER_VISUALS)) {
      expect(libraryEntry(spec.docsPage), `chapter ${chapter} → ${spec.docsPage}`).toBeTruthy();
    }
  });

  it('points order and workshop cards at the line that teaches them', () => {
    const orders = '# Orders for Nadia\nnadia.bring("scrap")\nnadia.explore("rail yard")\n\nwhen nadia returns:\n    say nadia.found';
    expect(detectConceptLines(orders, 'order-bring')).toEqual([2]);
    expect(detectConceptLines(orders, 'order-explore')).toEqual([3]);
    expect(detectConceptLines(orders, 'order-when')).toEqual([5]);
    expect(detectConceptLines('# Workshop\ncraft repair kit\nroute output to warehouse', 'program-workshop')).toEqual([2]);
  });
});
