import type {CourseId} from '../data/courses';

export const languageIds:readonly CourseId[]=['asl','braille','morse'];
export function normalizeLanguages(value: unknown, fallback:CourseId='asl'):CourseId[]{
  if(!Array.isArray(value))return [fallback];
  const picked=languageIds.filter(id=>value.includes(id));
  return picked.length?picked:[fallback];
}
export function languageLabel(id:CourseId):string{
  return id==='asl'?'ASL':id==='braille'?'Braille':'Morse';
}
