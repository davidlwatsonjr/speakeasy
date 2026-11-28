import { wordRecallWords } from '../data/wordRecallWords';
export type RecallDifficulty = 'easy' | 'normal' | 'hard' | 'expert';
export type RecallCount = 5 | 10 | 20;
export const recallLevels: Record<RecallDifficulty, {label: string; milliseconds: number; min: number; max: number}> = {
  easy: {label: 'Easy', milliseconds: 1500, min: 3, max: 4},
  normal: {label: 'Normal', milliseconds: 1050, min: 3, max: 6},
  hard: {label: 'Hard', milliseconds: 700, min: 5, max: 8},
  expert: {label: 'Expert', milliseconds: 450, min: 6, max: 9}
};
export interface RecallResult {
  word: string;
  guesses: number;
  replays: number;
  elapsedMs: number;
  solved: boolean;
}
export interface RecallMetrics {
  presented: number;
  solved: number;
  skipped: number;
  guesses: number;
  accuracy: number;
  completionRate: number;
  firstTryRate: number;
  attemptsPerSuccess: number;
  averageSeconds: number;
  replays: number;
  averageReplays: number;
}
const decimal = (number: number) => Math.round(number * 10) / 10;
/** Each session uses distinct words without repeats; all words are available offline. */
export function chooseRecallWords(difficulty: RecallDifficulty, count: RecallCount, random: () => number = Math.random): string[] {
  const level = recallLevels[difficulty];
  const deck = wordRecallWords.filter(word => word.length >= level.min && word.length <= level.max);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, count);
}
/** Accuracy = successful guesses / all submitted guesses; skips affect completion rate. */
export function calculateRecallMetrics(results: readonly RecallResult[]): RecallMetrics {
  const solved = results.filter(item => item.solved);
  const guesses = results.reduce((sum,item)=>sum+item.guesses,0);
  const replays = results.reduce((sum,item)=>sum+item.replays,0);
  return {
    presented: results.length,
    solved: solved.length,
    skipped: results.length - solved.length,
    guesses,
    accuracy: guesses ? decimal(100 * solved.length / guesses) : 0,
    completionRate: results.length ? decimal(100 * solved.length / results.length) : 0,
    firstTryRate: results.length ? decimal(100 * solved.filter(item => item.guesses === 1).length / results.length) : 0,
    attemptsPerSuccess: solved.length ? decimal(solved.reduce((sum,item)=>sum+item.guesses,0)/solved.length) : 0,
    averageSeconds: solved.length ? decimal(solved.reduce((sum,item)=>sum+item.elapsedMs,0)/solved.length/1000) : 0,
    replays,
    averageReplays: results.length ? decimal(replays / results.length) : 0,
  };
}
