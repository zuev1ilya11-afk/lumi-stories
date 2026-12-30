// @vitest-environment node
import {it,expect} from 'vitest';
import {STORY_CATALOG} from '../story/catalog';
import {SEASON_PRICE_CATALOG,saleReady} from '../../supabase/functions/lumi-api/season-pricing-catalog';
import {summarizeAnalytics} from '../../supabase/functions/lumi-api/routes/admin-analytics';
import {readFileSync,existsSync} from 'node:fs';
it('registers the published Roses S2 premiere and E2/E3 inventory separately from staged rollout, without changing S1',()=>{
 const roses=STORY_CATALOG.find(x=>x.id==='house-of-black-roses')!;
 expect(roses.episodes).toHaveLength(5);
 expect(roses.additionalPublishedEpisodes).toBe(4);
 expect(SEASON_PRICE_CATALOG.find(x=>x.storyId===roses.id&&x.seasonId==='season-2')).toEqual({storyId:roses.id,seasonId:'season-2',publishedEpisodes:4,totalEpisodes:5});
 expect(saleReady(roses.id,'season-2')).toBe(true);
 expect(readFileSync('supabase/functions/lumi-api/roses-continuation-release.ts','utf8')).toContain('ROSES_S2_E2_DEFAULT_ENABLED=false');
 expect(existsSync('src/content/house-of-black-roses/season-2/episode-1.json')).toBe(true);
 expect(readFileSync('supabase/functions/lumi-api/index.ts','utf8')).toContain("url.pathname.endsWith('/roses-season2-premiere')");
});
it('counts the new second-season premiere separately from first-chapter conversion',()=>{
 const episodeId='house-of-black-roses-s2-e1',now='2026-12-29T01:00:00Z';
 const report=summarizeAnalytics({players:[{id:'p1',created_at:now}],events:[{player_id:'p1',event_name:'episode_finished',episode_id:episodeId,timestamp:now}],payments:[],testIds:new Set(),now});
 expect(report.episodes.find(e=>e.episodeId===episodeId)).toMatchObject({started:1,finished:1});
 expect(report.total.startedFirst).toBe(0);
 expect(report.total.finishedFirst).toBe(0);
});
