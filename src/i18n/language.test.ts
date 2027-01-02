import {describe,it,expect} from 'vitest';
import {normalizeLanguage,resolveLanguage,translateText,LANGUAGES} from './language';
describe('language selection',()=>{
 it('normalizes Telegram locales and rejects unsupported languages',()=>{
  expect(normalizeLanguage('ko-KR')).toBe('ko');
  expect(normalizeLanguage('de_DE')).toBe('de');
  expect(normalizeLanguage('fr')).toBeUndefined();
 });
 it('prioritizes persisted manual selection over Telegram',()=>{
  expect(resolveLanguage('de','en-US')).toBe('de');
  expect(resolveLanguage(null,'ko')).toBe('ko');
  expect(resolveLanguage('invalid','fr')).toBe('ru');
 });
 it('exposes native names and translates templates without changing IDs',()=>{
  expect(LANGUAGES.map(x=>x.code)).toEqual(['ru','en','ko','de']);
  expect(translateText('Эпизод {0}', 'de', [4])).toBe('Episode 4');
  expect(translateText('Эпизод {0}', 'ko', [4])).toBe('에피소드 4');
  expect(translateText('last-online-s1-e1','en')).toBe('last-online-s1-e1');
 });
});
