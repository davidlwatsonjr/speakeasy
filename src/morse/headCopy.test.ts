import {describe,it,expect} from 'vitest';
import {HEAD_COPY_LEVELS,eligibleHeadCopyWords,generateHeadCopy,unlockedHeadCopyLevels,recommendedEffectiveWpm,listeningTrend} from './headCopy';
import type {TrainingSession} from './curriculum/lessons';
const session=(correct:number,replays:number):TrainingSession=>({
  id:Date.now(),kind:'head-copy',lesson:25,asked:5,correct,replays,durationMs:50000,characterWpm:20,effectiveWpm:5
});
describe('progressive Morse head copy',()=>{
  it('never presents characters outside the unlocked Koch alphabet',()=>{
    for(const lesson of [1,7,15,25,39]){
      const unlocked=unlockedHeadCopyLevels({lesson});
      for(const level of unlocked){
        const items=generateHeadCopy({lesson},level,5,()=>.3);
        expect(items).toHaveLength(5);
        const allowed=new Set(eligibleHeadCopyWords({lesson},level));
        for(const item of items)for(const word of item.split(' '))expect(allowed.has(word)).toBe(true);
      }
    }
    expect(unlockedHeadCopyLevels({lesson:1})).toEqual([]);
  });
  it('generates distinct two-word phrases and respects tier length boundaries',()=>{
    const p={lesson:39},config=HEAD_COPY_LEVELS.phrases;
    const generated=generateHeadCopy(p,'phrases',5,()=>.46);
    expect(generated).toHaveLength(5);
    expect(new Set(generated).size).toBe(5);
    expect(generated.every(item=>item.split(' ').length===2)).toBe(true);
    expect(generated.every(item=>item.split(' ').every(w=>w.length>=config.minLetters&&w.length<=config.maxLetters))).toBe(true);
  });
  it('suggests increased speed only after two strong sessions',()=>{
    expect(recommendedEffectiveWpm([session(5,0),session(4,3)],5)).toBe(6);
    expect(recommendedEffectiveWpm([session(5,0),session(3,0)],5)).toBe(5);
    expect(recommendedEffectiveWpm([session(5,8),session(5,0)],5)).toBe(5);
    expect(recommendedEffectiveWpm([session(5,0),session(5,0)],30)).toBe(30);
  });
  it('summarizes real session history without modifying stored scores',()=>{
    expect(listeningTrend([session(5,0),session(4,2)],'head-copy')).toMatchObject({
      count:2,averageAccuracy:90,averageReplays:.2,averageSeconds:10
    });
    expect(listeningTrend([],'koch')).toEqual({count:0,averageAccuracy:0,averageReplays:0,averageSeconds:0});
  });
});
