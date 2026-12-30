import { describe, expect, it } from 'vitest';
import { cardIndex, formatDeepLink, parseDeepLink, withoutLanguages } from './deepLink';

describe('deep links', () => {
  it('keeps the saved course when no course is specified', () => {
    expect(parseDeepLink('', 'braille')).toMatchObject({course:'braille',mode:'study',filter:'letters'});
  });
  it('opens ASL J and reversed study', () => {
    const link = parseDeepLink('?course=asl&mode=study&card=j&reverse=1');
    expect(link).toMatchObject({course:'asl',mode:'study',card:'J',reverse:true});
    expect(cardIndex(link)).toBe(9);
    expect(parseDeepLink(formatDeepLink(link))).toEqual(link);
  });
  it('chooses the correct deck for numbers and escaped punctuation', () => {
    const number = parseDeepLink('?course=braille&card=3');
    expect(number.filter).toBe('numbers');
    expect(cardIndex(number)).toBe(2);
    const punctuation = parseDeepLink('?course=morse&card=%2F');
    expect(punctuation).toMatchObject({filter:'punctuation',card:'/'});
    expect(parseDeepLink(formatDeepLink(punctuation))).toEqual(punctuation);
  });
  it('shares test configuration without starting a session', () => {
    const link = parseDeepLink('?course=morse&mode=test&unit=word&direction=encode&length=180');
    expect(link).toMatchObject({mode:'test',unit:'word',direction:'encode',length:'180'});
    expect(parseDeepLink(formatDeepLink(link))).toEqual(link);
  });
  it('roundtrips word recall settings for every course', () => {
    for(const course of ['asl','braille','morse']) {
      const route=parseDeepLink(`?course=${course}&mode=test&unit=recall&difficulty=hard&count=20`);
      expect(route).toMatchObject({mode:'test',unit:'recall',difficulty:'hard',wordCount:20});
      expect(parseDeepLink(formatDeepLink(route))).toEqual(route);
    }
  });
  it('retains encode-only typing even for an older decode deep link', () => {
    expect(parseDeepLink('?course=braille&mode=type&direction=decode').typeReverse).toBe(false);
    expect(parseDeepLink('?course=asl&mode=type&direction=decode').typeReverse).toBe(false);
    expect(formatDeepLink(parseDeepLink('?course=asl&mode=type'))).toBe('?mode=type&course=asl');
  });
  it('safely ignores invalid and incompatible parameters', () => {
    expect(parseDeepLink('?course=unknown&mode=wrong&filter=numbers&card=9&unit=bad&length=0')).toMatchObject({
      course:'asl',mode:'study',filter:'letters',card:undefined,unit:'letter',length:'10'
    });
  });
  it('roundtrips selected language combinations and legacy course links',()=>{
    for(const ids of ['asl,braille','braille,morse','asl,braille,morse']){
      const route=parseDeepLink('?courses='+ids+'&mode=test&unit=recall');
      expect(route.selectedCourses).toEqual(ids.split(','));
      expect(parseDeepLink(formatDeepLink(route))).toEqual(route);
    }
    expect(parseDeepLink('?course=braille&mode=study').selectedCourses).toEqual(['braille']);
    expect(parseDeepLink('', 'morse', ['asl','morse']).selectedCourses).toEqual(['asl','morse']);
    expect(parseDeepLink('?courses=bad&mode=test').selectedCourses).toEqual(['asl']);
  });
  it('does not expose personal deck contents, answers or user text', () => {
    const link = parseDeepLink('?course=asl&filter=starred&card=J&text=secret&answer=B&score=100');
    expect(link.card).toBeUndefined();
    expect(formatDeepLink(link)).toBe('?mode=study&course=asl&filter=starred');
    expect(formatDeepLink({...link,card:'J'})).not.toContain('card=');
  });
  it('lets saved languages apply once the language choice is dropped', () => {
    const search = withoutLanguages('?mode=test&courses=asl%2Cbraille&unit=word');
    expect(search).toBe('?mode=test&unit=word');
    expect(parseDeepLink(search, 'asl', ['asl','braille','morse'])).toMatchObject({mode:'test',unit:'word',selectedCourses:['asl','braille','morse']});
    expect(withoutLanguages('?course=morse')).toBe('');
  });
});
