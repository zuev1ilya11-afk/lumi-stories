import {describe,it,expect} from 'vitest';
import {stageDepth} from './stageDepth';
describe('authored foreground depth',()=>{
 it.each(['v2/backgrounds/cafe.webp','v2/backgrounds/classroom.webp','v2/backgrounds/room.webp','ep2/backgrounds/morning-room.webp','ep4/backgrounds/morning-room.webp','ep2/backgrounds/backstage.webp','ep2/backgrounds/event-hall.webp'])('occludes actors behind the foreground of %s',(path)=>{
  const depth=stageDepth('/lumi-stories/assets/last-online/'+path,2,false);
  expect(depth?.foreground).toMatch(/^polygon\(/);
  expect(depth?.count).toBe(2);
 });
 it('keeps actors on one camera on an unobstructed background',()=>{
  expect(stageDepth('/assets/last-online/v2/backgrounds/hallway.webp',3,false)).toEqual({foreground:undefined,count:3,light:'night',campus:false});
 });
 it('does not layer sprites onto a CG or change another story',()=>{
  expect(stageDepth('/assets/last-online/v2/backgrounds/cafe.webp',2,true)).toBeUndefined();
  expect(stageDepth('/assets/last-online/v2/backgrounds/cafe.webp',0,false)).toBeUndefined();
  expect(stageDepth('/assets/house-of-black-roses/v1/ravenhall-exterior.webp',2,false)).toBeUndefined();
 });
});
