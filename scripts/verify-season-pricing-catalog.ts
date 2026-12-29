import {STORY_CATALOG} from '../src/story/catalog.ts';
import {SEASON_PRICE_CATALOG,saleReady} from '../supabase/functions/lumi-api/season-pricing-catalog.ts';
for(const entry of STORY_CATALOG){
 const release=SEASON_PRICE_CATALOG.find(x=>x.storyId===entry.id&&x.seasonId==='season-1');
 if(!release||release.totalEpisodes!==entry.episodes.length||release.publishedEpisodes!==entry.episodes.filter(x=>x.id).length||saleReady(entry.id,'season-1')!==(entry.episodes.filter(x=>x.id).length>=2))throw new Error('Pricing readiness differs from published catalog: '+entry.id);
}
const s2=SEASON_PRICE_CATALOG.find(x=>x.storyId==='last-online'&&x.seasonId==='season-2');
if(!s2||s2.publishedEpisodes!==STORY_CATALOG.find(x=>x.id==='last-online')?.additionalPublishedEpisodes||saleReady('last-online','season-2')||SEASON_PRICE_CATALOG.length!==STORY_CATALOG.length+1)throw new Error('Pricing catalog count mismatch');
console.log('Pricing readiness: '+SEASON_PRICE_CATALOG.length+' seasons match published catalog');
