/**
 * Entry/exit bridge for My Journey read-only mode.
 * Keeps TitleScreen and session.ts changes minimal and preserves localStorage untouched.
 */
import { quitToTitle } from '../session';
import { useGame } from '../store';
import { loadJourneySaveSnapshot, type JourneySnapshot } from './snapshot';

let currentSnapshot: JourneySnapshot | null = null;

export function getJourneySnapshot(): JourneySnapshot | null {
  return currentSnapshot;
}

/**
 * Enters read-only My Journey screen.
 * Loads a frozen copy of the last local save into memory without modifying localStorage,
 * learner profile, or learning journal.
 */
export function enterJourney(): JourneySnapshot {
  const snap = loadJourneySaveSnapshot();
  currentSnapshot = snap;

  if (snap.status === 'ready') {
    useGame.setState({
      screen: 'journey',
      world: snap.world,
      director: snap.director,
      selection: null,
      panel: null,
      terminalMachineId: null,
      terminalBuildingId: null,
      ordersOpen: false,
      placing: null,
      minigame: null,
      briefOpen: false,
      onboardingOpen: false,
      chapterComplete: null,
      assistantOpen: false,
      consoleOpen: false,
      cinematic: null,
      toasts: [],
      floaters: [],
      objectiveTarget: null,
      lastOrder: null,
      mapHint: null,
      skipTo: null,
    });
  } else {
    useGame.setState({
      screen: 'journey',
      selection: null,
      panel: null,
      terminalMachineId: null,
      terminalBuildingId: null,
      ordersOpen: false,
      placing: null,
      minigame: null,
      briefOpen: false,
      onboardingOpen: false,
      chapterComplete: null,
      assistantOpen: false,
      consoleOpen: false,
      cinematic: null,
      toasts: [],
      floaters: [],
      objectiveTarget: null,
      lastOrder: null,
      mapHint: null,
      skipTo: null,
    });
  }

  return snap;
}

/** Exits My Journey safely back to the Title Screen without touching any persisted state. */
export function exitJourney(): void {
  currentSnapshot = null;
  quitToTitle();
}
