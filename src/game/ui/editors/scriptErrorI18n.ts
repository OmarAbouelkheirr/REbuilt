import {
  hasArabicLetters,
  suggestArabicCommand,
  translateInlineCodeToArabic,
  translatePlaceToArabic,
} from '../../../script/arabic';
import { getLocale, isArabicCode, t } from '../../i18n';

type PatternEntry = {
  re: RegExp;
  key: string;
  vars: (m: RegExpMatchArray) => Record<string, string>;
};

const EXACT_ERRORS: Record<string, string> = {
  'This text is missing its closing quote mark (").': 'scriptErr.missingQuote',
  'A value is missing here.': 'scriptErr.missingValue',
  'A closing ")" is missing.': 'scriptErr.missingRparen',
  'A closing "]" is missing for this list.': 'scriptErr.missingRbracket',
  'Which place? For example "materials in storage".': 'scriptErr.whichPlace',
  'This line is indented, but nothing above it opens a block. Remove the spaces at the start.':
    'scriptErr.unexpectedIndent',
  '"else" must come right after an "if" block, at the same indent.': 'scriptErr.elseWithoutIf',
  'Nothing goes after "else" except ":". For another check, write "else if ...:".': 'scriptErr.afterElse',
  'Add a ":" at the end of this line to open its block.': 'scriptErr.missingColon',
  'If what? Add a check, for example "if storage is full:".': 'scriptErr.ifWhat',
  'A ":" on its own does nothing.': 'scriptErr.bareColon',
  'Only block lines (repeat, while, if, else) end with ":". Remove it.': 'scriptErr.extraColon',
  'This line is indented under a line that does not open a block. Remove the extra spaces.':
    'scriptErr.indentUnderNonBlock',
  'Write "while ...:" on its own, without "repeat".': 'scriptErr.repeatWhile',
  'Repeat how many times? For example "repeat 5 times:" or "repeat forever:".': 'scriptErr.repeatHowMany',
  'Add "times" after the number, for example "repeat 5 times:".': 'scriptErr.repeatMissingTimes',
  'Nothing should come after "times" except ":".': 'scriptErr.afterTimes',
  'While what? Add a check, for example "while storage is not full:".': 'scriptErr.whileWhat',
  'This loop has no actions, so nothing will change while it checks. It may never end.':
    'scriptErr.loopNoActions',
  'Write it as "set name to value", for example "set trips to 0".': 'scriptErr.setSyntax',
  'A variable name is one word, like "trips" or "trip_count".': 'scriptErr.badVarName',
  'Set it to what? Add a value after "to".': 'scriptErr.setWhat',
  '"stop" works on its own.': 'scriptErr.stopAlone',
  'Name your function, for example: "function haul(source, dest):".': 'scriptErr.nameFunction',
  'Missing closing ")" in function parameters.': 'scriptErr.missingParamRparen',
  'Parameter names must be simple words like "source" or "dest".': 'scriptErr.badParamName',
  'Write "for each <name> in <list>:", e.g. "for each pile in piles:".': 'scriptErr.forEachSyntax',
  'Write: when nadia returns:': 'scriptErr.whenNadiaSyntax',
  'A wait time can’t be negative.': 'scriptErr.negativeWait',
  'You can’t divide by zero.': 'scriptErr.divZero',
  'Pick up what? For example "pick up materials".': 'scriptErr.pickUpWhat',
  'There is nothing here to drop into.': 'scriptErr.nothingToDropInto',
  'Workshop needs at least 2 Materials to craft a Repair Kit.': 'scriptErr.workshopNeedsMats',
  'Hydro Farm depends on a powered Water Pump!': 'scriptErr.farmNeedsWater',
  'Nadia has not joined the camp yet.': 'scriptErr.nadiaNotInCamp',
  'Nadia is already out. Give her the next trip inside "when nadia returns:".': 'scriptErr.nadiaAlreadyOut',
  'Building is not programmable.': 'scriptErr.buildingNotProgrammable',
  'No orders: the Workshop makes nothing. Add "craft repair kit".': 'scriptErr.workshopNoOrders',
  'Nothing to run yet: only comments. Add a command.': 'scriptErr.onlyComments',
  'Code active.': 'scriptErr.codeActive',
};

const fmtCode = (s: string) => (isArabicCode() ? translateInlineCodeToArabic(s) : s);
const fmtPlace = (s: string) => (isArabicCode() ? translatePlaceToArabic(s) : s);

const PATTERN_ERRORS: PatternEntry[] = [
  {
    re: /^"([^"]+)" is an order for Nadia\. Write it in her orders: click Nadia, then "Give orders"\.$/,
    key: 'scriptErr.nadiaOrderHere',
    vars: (m) => ({ name: fmtCode(m[1]) }),
  },
  {
    re: /^There's no place called "([^"]+)"\. Did you mean "([^"]+)"\?$/,
    key: 'scriptErr.noPlaceGuess',
    vars: (m) => ({ place: fmtPlace(m[1]), guess: fmtPlace(m[2]) }),
  },
  {
    re: /^There's no place called "([^"]+)"\. Click a building or pile in the world to insert its name\.$/,
    key: 'scriptErr.noPlaceClick',
    vars: (m) => ({ place: fmtPlace(m[1]) }),
  },
  {
    re: /^There's no place called "([^"]+)" on Nadia's map\. Try: (.+)\.$/,
    key: 'scriptErr.noPlaceNadia',
    vars: (m) => ({
      place: fmtPlace(m[1]),
      names: isArabicCode()
        ? m[2]
            .split(/,\s*/)
            .map((p) => translatePlaceToArabic(p))
            .join('، ')
        : m[2],
    }),
  },
  {
    re: /^There's no place called "([^"]+)"\.$/,
    key: 'scriptErr.noPlace',
    vars: (m) => ({ place: fmtPlace(m[1]) }),
  },
  {
    re: /^The character "([^"]+)" isn't part of REBOOT Script\.$/,
    key: 'scriptErr.badChar',
    vars: (m) => ({ ch: m[1] }),
  },
  {
    re: /^"([^"]+)" isn't a number\.$/,
    key: 'scriptErr.notNumber',
    vars: (m) => ({ text: m[1] }),
  },
  {
    re: /^Missing "\)" after "([^"]+)\(\.\.\."$/,
    key: 'scriptErr.missingCallRparen',
    vars: (m) => ({ name: fmtCode(m[1]) }),
  },
  {
    re: /^"([^"]+)" can't start a value here\.$/,
    key: 'scriptErr.cantStartValue',
    vars: (m) => ({ text: fmtCode(m[1]) }),
  },
  {
    re: /^"([^"]+)" needs at least one indented line under it\.$/,
    key: 'scriptErr.needsIndentedBody',
    vars: (m) => ({ what: fmtCode(m[1]) }),
  },
  {
    re: /^(\d+) times is a lot\. "repeat forever:" might say what you mean\.$/,
    key: 'scriptErr.tooManyRepeats',
    vars: (m) => ({ count: m[1] }),
  },
  {
    re: /^"([^"]+)" is already a word the game uses\. Pick another name, like "([^"]+)"\.$/,
    key: 'scriptErr.reservedWord',
    vars: (m) => ({ name: fmtCode(m[1]), alt: fmtCode(m[2]) }),
  },
  {
    re: /^I didn't understand "([^"]+)"\.$/,
    key: 'scriptErr.didntUnderstand',
    vars: (m) => ({ text: fmtCode(m[1]) }),
  },
  {
    re: /^Add "\(\)" after "([^"]+)", for example: "function ([^"]+)\(\):"\.$/,
    key: 'scriptErr.addParens',
    vars: (m) => ({ name: fmtCode(m[1]) }),
  },
  {
    re: /^The amount must be a whole number, not (.+)\.$/,
    key: 'scriptErr.wholeNumberAmount',
    vars: (m) => ({ n: m[1] }),
  },
  {
    re: /^"repeat" needs a whole number of times, not (.+)\.$/,
    key: 'scriptErr.repeatWholeNumber',
    vars: (m) => ({ n: m[1] }),
  },
  {
    re: /^Unknown function "([^"]+)\(\)"\. Define it with "function [^"]+\(\):" first\.$/,
    key: 'scriptErr.unknownFunction',
    vars: (m) => ({ name: fmtCode(m[1]) }),
  },
  {
    re: /^"([^"]+)\(\)" called itself too many times\.$/,
    key: 'scriptErr.tooMuchRecursion',
    vars: (m) => ({ name: fmtCode(m[1]) }),
  },
  {
    re: /^"for each" needs a list like \["a", "b"\], not (.+)\.$/,
    key: 'scriptErr.forEachNeedsList',
    vars: (m) => ({ val: m[1] }),
  },
  {
    re: /^"([^"]+)" has no value yet\. Set it before using it\.$/,
    key: 'scriptErr.noValueYet',
    vars: (m) => ({ name: fmtCode(m[1]) }),
  },
  {
    re: /^(.+) must be a number, but it is (.+)\.$/,
    key: 'scriptErr.mustBeNumber',
    vars: (m) => ({ what: fmtCode(m[1]), val: m[2] }),
  },
  {
    re: /^(.+) can't find a way to (.+)\.$/,
    key: 'scriptErr.cantFindWay',
    vars: (m) => ({ name: m[1], target: fmtPlace(m[2]) }),
  },
  {
    re: /^The (.+) has (.+), not (.+)\.$/,
    key: 'scriptErr.placeHasOther',
    vars: (m) => ({ place: fmtPlace(m[1]), has: m[2], want: m[3] }),
  },
  {
    re: /^The (.+) is empty\.$/,
    key: 'scriptErr.placeEmpty',
    vars: (m) => ({ place: fmtPlace(m[1]) }),
  },
  {
    re: /^The (.+) has no (.+)\.$/,
    key: 'scriptErr.storeHasNo',
    vars: (m) => ({ place: fmtPlace(m[1]), kind: m[2] }),
  },
  {
    re: /^You can't pick up from the (.+)\.$/,
    key: 'scriptErr.cantPickUpFrom',
    vars: (m) => ({ place: fmtPlace(m[1]) }),
  },
  {
    re: /^(.+) has nothing to drop\.$/,
    key: 'scriptErr.nothingToDrop',
    vars: (m) => ({ name: m[1] }),
  },
  {
    re: /^(.+) isn't carrying (.+)\.$/,
    key: 'scriptErr.notCarrying',
    vars: (m) => ({ name: m[1], kind: m[2] }),
  },
  {
    re: /^"([^"]+)" is a building command, not a hauler command\.$/,
    key: 'scriptErr.buildingCmdOnHauler',
    vars: (m) => ({ cmd: fmtCode(m[1]) }),
  },
  {
    re: /^(.+) is already full of (.+)\. Drop it first\.$/,
    key: 'scriptErr.alreadyFull',
    vars: (m) => ({ name: m[1], kind: m[2] }),
  },
  {
    re: /^The (.+) is full\. (.+) still carries (.+)\.$/,
    key: 'scriptErr.buildingFull',
    vars: (m) => ({ place: fmtPlace(m[1]), name: m[2], cargo: m[3] }),
  },
  {
    re: /^The (.+) is full\.$/,
    key: 'scriptErr.placeFull',
    vars: (m) => ({ place: fmtPlace(m[1]) }),
  },
  {
    re: /^"([^"]+)" is not a storage building \(try "hub" or "warehouse"\)\.$/,
    key: 'scriptErr.notStorageBuilding',
    vars: (m) => ({ dest: fmtPlace(m[1]) }),
  },
  {
    re: /^"([^"]+)" needs one text in quotes, like ([^"]+)"([^"]+)"\)\.$/,
    key: 'scriptErr.nadiaNeedsQuotes',
    vars: (m) => ({ name: fmtCode(m[1]), example: fmtCode(`${m[2]}"${m[3]}")`) }),
  },
  {
    re: /^Nadia can bring "scrap" or "food", not "([^"]+)"\.$/,
    key: 'scriptErr.nadiaBringInvalid',
    vars: (m) => ({ arg: m[1] }),
  },
  {
    re: /^Line (\d+): (.+)$/,
    key: 'scriptErr.linePrefix',
    vars: (m) => ({ line: m[1], msg: localizeScriptError(m[2]) }),
  },
  {
    re: /^Running: (.+)\.$/,
    key: 'scriptErr.runningPrefix',
    vars: (m) => ({
      parts: m[1]
        .split(', ')
        .map((part) => {
          if (part === 'made 1 batch (workers keep producing over time)')
            return t('scriptErr.madeBatch', undefined, part);
          const cool = part.match(/^next batch in (\d+) s$/);
          if (cool) return t('scriptErr.nextBatch', { s: cool[1] }, part);
          const routed = part.match(/^routed output → (.+)$/);
          if (routed) return t('scriptErr.routedTo', { target: fmtPlace(routed[1]) }, part);
          return part;
        })
        .join('، '),
    }),
  },
];

/** Translates quoted English REBOOT Script segments inside an already-localized Arabic error string. */
function translateQuotedCodeInArabicError(arMessage: string): string {
  if (!isArabicCode()) return arMessage;
  return arMessage
    .replace(/"([A-Za-z_][^"\u0600-\u06ff]*)"/g, (_m, inner: string) => `"${translateInlineCodeToArabic(inner)}"`)
    .replace(/\b(repeat|while|if|else|when nadia returns:)\b/g, (kw) => translateInlineCodeToArabic(kw))
    .replace(/\[("a",\s*"b")\]/g, '["أ"، "ب"]');
}

/**
 * Translates a parser, lexer, interpreter, or sim runtime error message at the render site.
 * Always returns `message` unchanged when the active locale is English.
 */
export function localizeScriptError(message: string): string {
  if (!message || getLocale() === 'en') return message;

  // Unknown command: handle Arabic typo suggestions directly ("تقصد «شيل»؟")
  const notCmdGuess = message.match(/^"([^"]+)" is not a command\. Did you mean "([^"]+)"\?$/);
  if (notCmdGuess) {
    const [, typed, guess] = notCmdGuess;
    if (isArabicCode()) {
      const arGuess = hasArabicLetters(typed) ? (suggestArabicCommand(typed) ?? translateInlineCodeToArabic(guess)) : translateInlineCodeToArabic(guess);
      return `«${typed}» مش أمر معروف. تقصد «${arGuess}»؟`;
    }
    return `"${typed}" مش أمر معروف. قصدك "${guess}"؟`;
  }
  const notCmd = message.match(/^"([^"]+)" is not a command this machine knows\. Check the Library for commands\.$/);
  if (notCmd) {
    const typed = notCmd[1];
    if (isArabicCode()) {
      const arGuess = suggestArabicCommand(typed);
      if (arGuess) return `«${typed}» مش أمر معروف. تقصد «${arGuess}»؟`;
      return `«${typed}» مش أمر الماكينة دي تعرفه. بصّ في المكتبة على الأوامر.`;
    }
    return `"${typed}" مش أمر الماكينة دي تعرفه. بصّ في المكتبة على الأوامر.`;
  }

  const exactKey = EXACT_ERRORS[message];
  if (exactKey) return translateQuotedCodeInArabicError(t(exactKey, undefined, message));
  for (const entry of PATTERN_ERRORS) {
    const m = message.match(entry.re);
    if (m) return translateQuotedCodeInArabicError(t(entry.key, entry.vars(m), message));
  }
  return translateQuotedCodeInArabicError(message);
}

/** Translates a quick-fix replacement string into Arabic when Arabic code mode is active. */
export function localizeQuickFixReplacement(replacement: string, originalSpanText?: string): string {
  if (!isArabicCode() || !replacement) return replacement;
  if (replacement === ':') return ':';
  // Missing colon fix in parser.ts replaces the last token/char with "<char>:";
  // in Arabic column mapping that span may cover the whole Arabic word (e.g. "مرات"), so preserve the full span + ":".
  if (replacement.length === 2 && replacement.endsWith(':') && originalSpanText) {
    return `${originalSpanText}:`;
  }
  if (replacement.endsWith(' times')) {
    return replacement.replace(/\s+times$/, ' مرات');
  }
  return translateInlineCodeToArabic(replacement);
}

/**
 * Translates a quick-fix button label (e.g. `Change to "scrap pile"`).
 * Always returns `label` unchanged in English.
 */
export function localizeQuickFixLabel(label: string): string {
  if (!label || getLocale() === 'en') return label;
  const changeTo = label.match(/^Change to "([^"]+)"$/);
  if (changeTo) {
    const val = isArabicCode() ? translateInlineCodeToArabic(changeTo[1]) : changeTo[1];
    return t('scriptErr.fix.changeTo', { value: val }, label);
  }
  if (label === 'Add ":"') return t('scriptErr.fix.addColon', undefined, label);
  if (label === 'Remove ":"') return t('scriptErr.fix.removeColon', undefined, label);
  if (label === 'Add "times"') return isArabicCode() ? 'زوّد "مرات"' : 'زوّد "times"';
  if (label === 'Remove indent' || label === 'Remove extra spaces')
    return t('scriptErr.fix.removeSpaces', undefined, label);
  return translateQuotedCodeInArabicError(label);
}
