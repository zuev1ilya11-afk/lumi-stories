// Server-owned release inventory. A season can sell once the first paid chapter exists; S2 has its own future transition contract.
export const SEASON_PRICE_CATALOG=[
 {storyId:'last-online',seasonId:'season-1',publishedEpisodes:5,totalEpisodes:5},
 {storyId:'last-online',seasonId:'season-2',publishedEpisodes:3,totalEpisodes:5},
 {storyId:'house-of-black-roses',seasonId:'season-1',publishedEpisodes:5,totalEpisodes:5},
 {storyId:'house-of-black-roses',seasonId:'season-2',publishedEpisodes:5,totalEpisodes:5},
 {storyId:'memory-for-two',seasonId:'season-1',publishedEpisodes:3,totalEpisodes:5},
 {storyId:'midnight-pulse',seasonId:'season-1',publishedEpisodes:4,totalEpisodes:5},
 {storyId:'white-noise',seasonId:'season-1',publishedEpisodes:4,totalEpisodes:7},
] as const;
export function saleReady(storyId:string,seasonId:string){const entry=SEASON_PRICE_CATALOG.find(x=>x.storyId===storyId&&x.seasonId===seasonId);return Boolean(entry&&(entry.seasonId==='season-1'||['house-of-black-roses','last-online'].includes(entry.storyId)&&entry.seasonId==='season-2')&&entry.publishedEpisodes>=2);}
