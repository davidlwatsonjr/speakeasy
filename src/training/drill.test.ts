import {describe,expect,it} from 'vitest';
import {answerFromKey,bestStreak,currentStreak,type Mark} from './drill';
import {planTada} from './tada';
describe('shared drill rules',()=>{
  it('counts streaks from first answers',()=>{
    const marks:Mark[]=['clean','clean','clean','missed','clean','clean'];
    expect(currentStreak(marks)).toBe(2);
    expect(bestStreak(marks)).toBe(3);
    expect(currentStreak([...marks,'missed'])).toBe(0);
    expect(bestStreak([])).toBe(0);
  });
  it('accepts only the symbols being practiced',()=>{
    expect(answerFromKey('k',['K','M'])).toBe('K');
    expect(answerFromKey('z',['K','M'])).toBeNull();
    expect(answerFromKey('Shift',['K','S'])).toBeNull();
    expect(answerFromKey('?',['?'])).toBe('?');
  });
  it('plays a short chord, then a held one, with extra notes for an unlock',()=>{
    const notes=planTada();
    const [pickup,held]=[notes.filter(n=>n.startMs===0),notes.filter(n=>n.startMs>0)];
    expect(pickup.length).toBeGreaterThan(1);
    expect(held[0].durationMs).toBeGreaterThan(pickup[0].durationMs*3);
    expect(planTada(true).length).toBeGreaterThan(notes.length);
  });
});
