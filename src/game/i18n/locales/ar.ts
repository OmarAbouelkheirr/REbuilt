import type { TranslationDict } from '../types';
import { arContent } from './ar/content';
import { arLibrary } from './ar/library';
import { arMissions } from './ar/missions';
import { arUi } from './ar/ui';

export const ar: TranslationDict = {
  ...arUi,
  ...arContent,
  ...arLibrary,
  ...arMissions,
};
