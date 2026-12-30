import { courseById, type CourseId, type Group } from '../data/courses';
import type { TestDirection, TestLength, TestUnit } from './practice';
import type { RecallDifficulty, RecallCount } from './wordRecall';
import { normalizeLanguages } from './languageSelection';

export type Mode = 'study' | 'test' | 'type';
export type DeckFilter = Group | 'all' | 'starred' | 'review';
export interface DeepLink {
  course: CourseId;
  selectedCourses: CourseId[];
  mode: Mode;
  filter: DeckFilter;
  card?: string;
  reverse: boolean;
  unit: TestUnit;
  direction: TestDirection;
  length: TestLength;
  typeReverse: boolean;
  difficulty: RecallDifficulty;
  wordCount: RecallCount;
}

function pick<T extends string>(value: string | null, values: readonly T[], fallback: T): T {
  return values.find(option => option === value) ?? fallback;
}
export function isPersonalDeck(filter: DeckFilter): boolean {
  return filter === 'starred' || filter === 'review';
}
export function parseDeepLink(search: string, fallbackCourse: CourseId = 'asl', fallbackLanguages: CourseId[] = [fallbackCourse]): DeepLink {
  const params = new URLSearchParams(search);
  const explicit=pick(params.get('course'), ['asl','braille','morse'], fallbackCourse);
  const selectedCourses=params.has('courses')
    ? normalizeLanguages(params.get('courses')?.split(',')||[], explicit)
    : params.has('course') ? [explicit] : normalizeLanguages(fallbackLanguages, fallbackCourse);
  const course=selectedCourses[0];
  const mode = pick(params.get('mode'), ['study','test','type'], 'study');
  const groups = [...new Set(courseById[course].cards.map(card => card.group))];
  const filters: DeckFilter[] = [...groups, 'all', 'starred', 'review'];
  let filter = pick(params.get('filter'), filters, 'letters');
  if(selectedCourses.length>1 && filter!=='starred' && filter!=='review')filter='letters';
  const selected = mode === 'study' ? courseById[course].cards.find(card =>
    card.label === params.get('card')?.toUpperCase()) : undefined;
  // A link to a number or punctuation mark opens its appropriate deck, even
  // when an omitted or incompatible filter would otherwise hide the card.
  if (selected && !isPersonalDeck(filter) && filter !== 'all' && filter !== selected.group) filter = selected.group;
  return {
    course, selectedCourses, mode, filter,
    card: selected && !isPersonalDeck(filter) ? selected.label : undefined,
    reverse: mode === 'study' && params.get('reverse') === '1',
    unit: pick(params.get('unit'), ['letter','word','recall'], 'letter'),
    direction: pick(params.get('direction'), ['decode','encode'], 'decode'),
    length: pick(params.get('length'), ['10','60','180'], '10'),
    typeReverse: false, // Typing is intentionally encode-only.
    difficulty: pick(params.get('difficulty'), ['easy','normal','hard','expert'], 'normal'),
    wordCount: (pick(params.get('count'), ['5','10','20'], '10') === '5' ? 5 : params.get('count') === '20' ? 20 : 10) as RecallCount,
  };
}
export function formatDeepLink(route: DeepLink): string {
  const params = new URLSearchParams({mode:route.mode});
  if(route.selectedCourses.length>1)params.set('courses',route.selectedCourses.join(','));
  else params.set('course',route.course);
  if (route.mode === 'study') {
    if (route.filter !== 'letters') params.set('filter',route.filter);
    if (route.card && !isPersonalDeck(route.filter)) params.set('card',route.card);
    if (route.reverse) params.set('reverse','1');
  } else if (route.mode === 'test') {
    params.set('unit',route.unit);
    if (route.unit === 'recall') {
      params.set('difficulty',route.difficulty);
      params.set('count',String(route.wordCount));
    } else {
      params.set('direction',route.direction);
      params.set('length',route.length);
    }
  }
  return '?' + params.toString();
}
/** Drops only the language choice, so the next load uses the saved languages. */
export function withoutLanguages(search: string): string {
  const params = new URLSearchParams(search);
  params.delete('course');
  params.delete('courses');
  const rest = params.toString();
  return rest && '?' + rest;
}
export function cardIndex(route: DeepLink): number {
  if (!route.card || isPersonalDeck(route.filter)) return 0;
  const cards = courseById[route.course].cards.filter(card => route.filter === 'all' || card.group === route.filter);
  return Math.max(0, cards.findIndex(card => card.label === route.card));
}
