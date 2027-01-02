import {describe,it,expect} from 'vitest';
import {RELEASE_SCHEDULE,upcomingRelease,plannedEpisodeLabel,formatReleaseDate} from './releaseSchedule';
const NOW=Date.parse('2026-12-29T12:00:00+03:00');
describe('planned release labels',()=>{
 it('reflects all approved weekly slots with one chapter per story each week',()=>{
  expect(RELEASE_SCHEDULE).toHaveLength(15);
  expect(upcomingRelease('white-noise',1,2,NOW)).toBeUndefined();
  expect(upcomingRelease('white-noise',1,3,NOW)).toBeUndefined();
  expect(upcomingRelease('white-noise',1,5,NOW)?.at).toBe('2027-01-26T18:00:00+03:00');
  expect(upcomingRelease('white-noise',1,6,NOW)?.at).toBe('2027-02-02T18:00:00+03:00');
  expect(upcomingRelease('white-noise',1,7,NOW)?.at).toBe('2027-02-09T18:00:00+03:00');
  expect(upcomingRelease('last-online',2,2,NOW)?.at).toBe('2027-01-04T18:00:00+03:00');
  expect(upcomingRelease('house-of-black-roses',2,2,NOW)).toBeUndefined();
  expect(upcomingRelease('house-of-black-roses',2,3,NOW)?.at).toBe('2027-01-13T18:00:00+03:00');
  expect(upcomingRelease('memory-for-two',1,3,NOW)).toBeUndefined();
  expect(upcomingRelease('midnight-pulse',1,3,NOW)).toBeUndefined();
  expect(new Set(RELEASE_SCHEDULE.map(x=>x.storyId+':'+x.season+':'+x.episode)).size).toBe(RELEASE_SCHEDULE.length);
 });
 it('never promotes an elapsed date or unknown future season to a published chapter',()=>{
  expect(upcomingRelease('white-noise',1,4,Date.parse('2027-01-19T23:59:00+03:00'))?.at).toBe('2027-01-19T18:00:00+03:00');
  expect(upcomingRelease('white-noise',1,4,Date.parse('2027-01-20T00:00:00+03:00'))).toBeUndefined();
  expect(upcomingRelease('white-noise',2,1,NOW)).toBeUndefined();
  expect(plannedEpisodeLabel('white-noise',2,1,'ru',NOW)).toBe('В разработке');
 });
 it('localizes a single instant using the Moscow date even across UTC boundaries',()=>{
  const at='2027-01-05T18:00:00+03:00';
  expect(formatReleaseDate(at,'ru')).toBe('Выход 05.01.2027');
  expect(formatReleaseDate(at,'en')).toContain('05/01/2027');
  expect(formatReleaseDate(at,'de')).toContain('05.01.2027');
  expect(formatReleaseDate(at,'ko')).toContain('2027');
 });
});
