export interface MatchOptions {
  /** Default: false. */
  matchCase?: boolean;
  /** Default: false, so that "cafe" finds "café". */
  matchAccents?: boolean;
  /** Default: false, so that "art" finds "party". */
  wholeWords?: boolean;
}

/** One word or phrase, several of them, or a regular expression. */
export type Search = string | readonly string[] | RegExp;

/** Start and end of a match in the text. */
export type Match = [start: number, end: number];

/** A letter with the marks that belong to it. */
const CLUSTERS = /\P{M}\p{M}*|\p{M}+/gu;
/** Marks on Latin, Greek and Cyrillic letters. Marks of other scripts are part of the word. */
const ACCENTS = /[\u0300-\u036f]/g;
/** Soft hyphens and zero width spaces, which readers do not see. */
const INVISIBLE = /[\u00ad\u200b]/g;
const WORD = '[\\p{L}\\p{M}\\p{N}_]';

function fold(text: string, { matchCase, matchAccents }: MatchOptions): string {
  const cased = matchCase ? text : text.toLowerCase();
  const plain = matchAccents ? cased : cased.normalize('NFD').replace(ACCENTS, '');
  return plain.normalize('NFC').replace(INVISIBLE, '');
}

/** Returns a function that finds all matches in a text, or undefined when there is nothing to search for. */
export function matcher(search: Search, options: MatchOptions = {}): ((text: string) => Match[]) | undefined {
  if (search instanceof RegExp) {
    const pattern = new RegExp(search.source, search.flags.replace(/[gy]/g, '') + 'g');
    return (text) => find(pattern, text);
  }

  const terms = (typeof search === 'string' ? [search] : search)
    .map((term) => fold(term, options).trim())
    .filter(Boolean)
    // The longest first, so that "cart" wins over "car".
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&').replace(/\s+/g, '\\s+'));
  if (!terms.length) return undefined;
  const any = terms.join('|');
  const pattern = new RegExp(options.wholeWords ? `(?<!${WORD})(?:${any})(?!${WORD})` : any, 'gu');

  return (text) => {
    // eslint-disable-next-line no-control-regex
    if (/^[\0-\x7f]*$/.test(text)) return find(pattern, options.matchCase ? text : text.toLowerCase());

    // Folding can change the length, so every position in the folded text remembers where it came from.
    let folded = '';
    const starts: number[] = [];
    const ends: number[] = [];
    for (const { 0: cluster, index } of text.matchAll(CLUSTERS)) {
      const part = fold(cluster, options);
      const same = part.length === cluster.length;
      for (let i = 0; i < part.length; i++) {
        starts.push(same ? index + i : index);
        ends.push(same ? index + i + 1 : index + cluster.length);
      }
      folded += part;
    }
    return find(pattern, folded).map(([start, end]) => [starts[start]!, ends[end - 1]!]);
  };
}

function find(pattern: RegExp, text: string): Match[] {
  const matches: Match[] = [];
  for (const { 0: match, index } of text.matchAll(pattern)) if (match) matches.push([index, index + match.length]);
  return matches;
}
