/**
 * Family-friendly filter for text other players see (racer names, number plates, records).
 * Catches common swears, including spaced-out and number-for-letter spellings. Not perfect, but
 * keeps the obvious stuff off screens in a game made for kids.
 */

/** Blocked anywhere in the text, even inside other words. */
const ANYWHERE = [
  'fuck', 'fuk', 'shit', 'bitch', 'whore', 'slut', 'nigg', 'fagot', 'faggot', 'retard', 'rapist', 'nazi', 'hitler',
  'asshole', 'bastard', 'porn', 'dildo', 'jizz', 'wank', 'twat', 'pussy', 'penis', 'vagina', 'killyourself', 'motherf',
];
/** Blocked only as a whole word (so names like Dickens, Hancock, Scunthorpe and Classic are fine). */
const WHOLE = [
  'fck', 'fk', 'sht', 'btch', 'dick', 'cock', 'puss', 'arse', 'ass', 'piss', 'sex', 'xxx', 'boob', 'boobs', 'tits', 'titty',
  'fag', 'rape', 'kkk', 'kys', 'damn', 'crap', 'stfu', 'wtf', 'milf', 'cum', 'anal', 'prick', 'spunk', 'chink', 'spic', 'kike',
  'tranny', 'nigga', 'hoe', 'hoes', 'bollocks', 'bugger', 'pissed', 'cunt', 'cunts',
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i' };

function squash(s: string): string {
  return s
    .toLowerCase()
    .split('')
    .map((c) => LEET[c] ?? c)
    .join('')
    .replace(/[^a-z]/g, '')
    .replace(/(.)\1+/g, '$1');
}

/** True when the text contains a blocked word (ignoring spaces, symbols, repeats and leetspeak). */
export function isRude(text: string): boolean {
  const all = squash(text);
  const words = text.toLowerCase().split(/[^a-z0-9@$!]+/).filter(Boolean).map(squash);
  return ANYWHERE.some((w) => all.includes(squash(w))) || WHOLE.some((w) => words.includes(squash(w)));
}
