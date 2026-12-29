import {describe,it,expect} from 'vitest';
import {stageAtmosphere} from './stageAtmosphere';
describe('scene-specific motion',()=>{
 it('uses the setting rather than adding weather everywhere',()=>{
  expect(stageAtmosphere('/assets/last-online/v2/backgrounds/cafe.webp','none','medium','ep1_campus_cafe')).toBe('daylight');
  expect(stageAtmosphere('/assets/last-online/ep2/backgrounds/rooftop.webp','none','wide','ep2_rooftop')).toBe('city');
  expect(stageAtmosphere('/assets/house-of-black-roses/v1/ravenhall-exterior.webp','rain','wide','gothic_ep1_arrival')).toBe('rain');
  expect(stageAtmosphere('/assets/house-of-black-roses/v1/foyer.webp','dust','wide','gothic_ep1_foyer')).toBe('dust');
  expect(stageAtmosphere('/assets/memory-for-two/ep1/lia-lab.webp','none','wide','mem_ep1_first')).toBe('holo');
  expect(stageAtmosphere('/assets/memory-for-two/ep1/lia-shock.webp','none','medium','mem_ep1_first','Лаборатория · диагностика')).toBe('holo');
 });
 it('does not cover clues, documents or extreme closeups',()=>{
  expect(stageAtmosphere('/assets/last-online/ep2/cg/evidence.webp','dust','medium','ep2_evidence')).toBe('none');
  expect(stageAtmosphere('/assets/house-of-black-roses/v1/diary.webp','dust','wide','gothic_ep2_diary_core')).toBe('none');
  expect(stageAtmosphere('/assets/last-online/v2/backgrounds/cafe.webp','none','extreme-close','close')).toBe('none');
 });
});
