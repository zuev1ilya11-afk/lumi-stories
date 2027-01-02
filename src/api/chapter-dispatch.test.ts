import {expect,it} from 'vitest';
import {planChapterDispatch,simulateChapterDispatch} from '../../scripts/chapter-notice-plan';
const release={approved:true,releasedAt:'2026-12-29T10:00:00Z',chapterId:'memory-for-two-s1-e2'};
const rows=[
 {reader:'test-reader-a',storyId:'memory-for-two',language:'ru',subscribedAt:'2026-12-28T10:00:00Z',subscribed:true},
 {reader:'test-reader-b',storyId:'memory-for-two',language:'en',subscribedAt:'2026-12-30T10:00:00Z',subscribed:true},
 {reader:'test-reader-c',storyId:'memory-for-two',language:'de',subscribedAt:'2026-12-28T10:00:00Z',subscribed:false},
 {reader:'test-reader-d',storyId:'midnight-pulse',language:'ko',subscribedAt:'2026-12-28T10:00:00Z',subscribed:true},
] as const;
it('runs dry by default and simulates only a released approved chapter, once per reader/chapter',()=>{
 const now='2026-12-29T11:00:00Z';
 expect(()=>planChapterDispatch({...release,approved:false},rows,[],now)).toThrow();
 expect(()=>planChapterDispatch(release,rows,[],'2026-12-29T09:00:00Z')).toThrow();
 expect(planChapterDispatch(release,rows,[],now)).toEqual(['test-reader-a:memory-for-two-s1-e2']);
 expect(simulateChapterDispatch(release,rows,[],now)).toEqual({simulated:1,ledger:['test-reader-a:memory-for-two-s1-e2']});
 expect(simulateChapterDispatch(release,rows,['test-reader-a:memory-for-two-s1-e2'],now)).toEqual({simulated:0,ledger:['test-reader-a:memory-for-two-s1-e2']});
 expect(()=>planChapterDispatch(release,[{...rows[0],reader:'123456789'}],[],now)).toThrow();
 expect(planChapterDispatch(release,[rows[0],rows[0]],[],now)).toHaveLength(1);
});
