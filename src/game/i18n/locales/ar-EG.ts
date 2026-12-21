import type { TranslationDict } from '../types';
import { arEgContent } from './ar-EG/content';
import { arEgEditors } from './ar-EG/editors';
import { arEgJourney } from './ar-EG/journey';
import { arEgLibrary } from './ar-EG/library';
import { arEgMissions } from './ar-EG/missions';
import { arEgUi } from './ar-EG/ui';

export const arEG: TranslationDict = {
  ...arEgUi,
  ...arEgContent,
  ...arEgMissions,
  ...arEgLibrary,
  ...arEgEditors,
  ...arEgJourney,
};
