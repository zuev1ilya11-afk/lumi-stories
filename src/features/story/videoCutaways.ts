import { publicAsset } from '../../publicAsset';

// Optional visual enhancements only; not part of the persisted story graph.
// A clip is allowed on one authored beat, AND only with its approved poster.
// A repeated CG elsewhere must never accidentally reveal a later event.
const prefix = 'assets/house-of-black-roses/';
export const VIDEO_CUTAWAYS = [
 { episodeId:'house-of-black-roses-s1-e1', sceneId:'gothic_ep1_rules_choice', beatIndex:0, poster:prefix+'v1/adrian-warning.webp', video:prefix+'cutaways/adrian-warning.mp4' },
 { episodeId:'house-of-black-roses-s1-e1', sceneId:'gothic_ep1_door_choice', beatIndex:0, poster:prefix+'v1/midnight-handle.webp', video:prefix+'cutaways/midnight-handle.mp4' },
 { episodeId:'house-of-black-roses-s1-e3', sceneId:'gothic_ep3_rose_study', beatIndex:0, poster:prefix+'retention-r3/s1-rose-evelyn.webp', video:prefix+'cutaways/evelyn-rose.mp4' },
 { episodeId:'house-of-black-roses-s1-e5', sceneId:'gothic_ep5_ground_face', beatIndex:3, poster:prefix+'ep5/mirror-confrontation.webp', video:prefix+'cutaways/mirror-confrontation.mp4' },
] as const;
export type Cutaway = typeof VIDEO_CUTAWAYS[number];
export function videoCutaway(episodeId:string|undefined, sceneId:string, beatIndex:number, cg:string|undefined):Cutaway|undefined {
 return VIDEO_CUTAWAYS.find(v=>v.episodeId===episodeId&&v.sceneId===sceneId&&v.beatIndex===beatIndex&&v.poster===cg);
}
export function cutawayUrl(v:Cutaway):string{return publicAsset(v.video);}
// Network Information API is optional (especially in iOS WebViews). An
// unsupported API does not prevent reading; declared data saving always wins.
export type CutawayConnection = EventTarget & {saveData?:boolean;effectiveType?:string};
export function cutawayConnection():CutawayConnection|undefined {
 return typeof navigator==='undefined'?undefined:(navigator as Navigator & {connection?:CutawayConnection}).connection;
}
export function allowCutawayConnection(connection?:Pick<CutawayConnection,'saveData'|'effectiveType'>):boolean {
 return !connection?.saveData&&!['slow-2g','2g'].includes(connection?.effectiveType??'');
}
