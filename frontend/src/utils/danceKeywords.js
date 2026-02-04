import { DANCE_KEYWORDS } from '../constants';

export function containsDanceKeyword(text) {
  if (!text || typeof text !== 'string') return false;
  const lower = text.toLowerCase();
  return DANCE_KEYWORDS.some((k) => lower.includes(k));
}
