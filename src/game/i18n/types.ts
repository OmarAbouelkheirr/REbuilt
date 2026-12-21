export type Locale = 'en' | 'ar-EG';

export interface LocaleOption {
  code: Locale;
  label: string;
  dir: 'ltr' | 'rtl';
  htmlLang: string;
}

export const LOCALE_OPTIONS: readonly LocaleOption[] = [
  { code: 'en', label: 'English', dir: 'ltr', htmlLang: 'en' },
  { code: 'ar-EG', label: 'العربية (المصرية)', dir: 'rtl', htmlLang: 'ar-EG' },
];

export type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

export type PluralEntry = Partial<Record<PluralCategory, string>> & { other: string };

export type TranslationValue = string | PluralEntry;

export type TranslationDict = Record<string, TranslationValue>;

export type TranslationVars = Record<string, string | number | boolean | null | undefined>;
