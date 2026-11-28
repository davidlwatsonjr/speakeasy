import {describe,it,expect} from 'vitest';
import {wordRecallWords} from '../data/wordRecallWords';
import {chooseRecallWords,calculateRecallMetrics,recallLevels} from './wordRecall';
describe('Word Recall',()=>{
  it('ships a large offline dictionary with 3–9 letter words and no duplicates',()=>{
    expect(wordRecallWords.length).toBeGreaterThan(5000);
    expect(new Set(wordRecallWords).size).toBe(wordRecallWords.length);
    expect(wordRecallWords.every(word=>/^[A-Z]{3,9}$/.test(word))).toBe(true);
    expect(wordRecallWords.some(word=>word.includes('Z'))).toBe(true);
    expect(wordRecallWords.some(word=>word.includes('J'))).toBe(true);
  });
  it('adapts word length and symbol display speed to difficulty',()=>{
    expect(recallLevels.easy.milliseconds).toBeGreaterThan(recallLevels.normal.milliseconds);
    expect(recallLevels.normal.milliseconds).toBeGreaterThan(recallLevels.hard.milliseconds);
    expect(recallLevels.hard.milliseconds).toBeGreaterThan(recallLevels.expert.milliseconds);
    for(const difficulty of ['easy','normal','hard','expert'] as const){
      const words=chooseRecallWords(difficulty,20,()=>0.35);
      expect(words).toHaveLength(20);
      expect(new Set(words).size).toBe(20);
      expect(words.every(w=>w.length>=recallLevels[difficulty].min&&w.length<=recallLevels[difficulty].max)).toBe(true);
    }
  });
  it('tracks skips, first tries, retries, replay counts and time to success',()=>{
    const metrics=calculateRecallMetrics([
      {word:'CAT',guesses:1,replays:0,elapsedMs:6000,solved:true},
      {word:'JAZZ',guesses:3,replays:2,elapsedMs:24000,solved:true},
      {word:'RIVER',guesses:2,replays:1,elapsedMs:11000,solved:false},
    ]);
    expect(metrics).toEqual({presented:3,solved:2,skipped:1,guesses:6,accuracy:33.3,completionRate:66.7,firstTryRate:33.3,attemptsPerSuccess:2,averageSeconds:15,replays:3,averageReplays:1});
    expect(calculateRecallMetrics([])).toMatchObject({accuracy:0,attemptsPerSuccess:0,averageSeconds:0});
    expect(calculateRecallMetrics([{word:'CAT',guesses:0,replays:1,elapsedMs:0,solved:false}])).toMatchObject({accuracy:0,completionRate:0});
  });
});