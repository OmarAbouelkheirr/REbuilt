import type { TranslationDict } from '../types';
import { enContent } from './en/content';
import { enEditors } from './en/editors';
import { enJourney } from './en/journey';
import { enLibrary } from './en/library';
import { enMissions } from './en/missions';
import { enMissionsAgeTones } from './en/missionsAgeTones';
import { enUi } from './en/ui';

export const en: TranslationDict = {
  ...enUi,
  ...enContent,
  ...enMissions,
  ...enMissionsAgeTones,
  ...enLibrary,
  ...enEditors,
  ...enJourney,
};
