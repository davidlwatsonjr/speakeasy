import { describe, expect, it } from 'vitest';
import { rateCard } from './storage';
import { normalizeLanguages } from './languageSelection';
describe('progress', () => {
  it('validates language selections and keeps one required',()=>{
    expect(normalizeLanguages(['asl','morse'])).toEqual(['asl','morse']);
    expect(normalizeLanguages(['invalid','braille','braille'])).toEqual(['braille']);
    expect(normalizeLanguages([], 'morse')).toEqual(['morse']);
  });
  it('masters after two correct reviews and resets on an incorrect review', () => {
    const p1 = rateCard({}, 'asl:A', true);
    expect(p1['asl:A'].mastered).toBe(false);
    const p2 = rateCard(p1, 'asl:A', true);
    expect(p2['asl:A'].mastered).toBe(true);
    expect(rateCard(p2, 'asl:A', false)['asl:A'].mastered).toBe(false);
  });
});
