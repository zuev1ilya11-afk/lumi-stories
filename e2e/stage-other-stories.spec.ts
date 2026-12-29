import {test,expect} from '@playwright/test';
import {parseEpisode} from '../src/story/schema';
import {seed} from './fixtures/story';
import {installTelegram,signTelegramInitData,installMockLumiApi} from './fixtures/telegram';
import roses from '../src/content/house-of-black-roses/season-1/episode-1.json' with {type:'json'};
import memory from '../src/content/memory-for-two/season-1/episode-1.json' with {type:'json'};
for(const {story,episode,id} of [
 {story:'house-of-black-roses',episode:parseEpisode(roses),id:'gothic_ep1_letter'},
 {story:'memory-for-two',episode:parseEpisode(memory),id:'mem_ep1_delivery'},
]) test('illustrated shot motion '+story,async({page})=>{
  const store=seed(id,episode);store.progress!.storyId=story;store.season1Owned=story==='house-of-black-roses';
  await page.addInitScript(()=>localStorage.setItem('lumi:language','ru'));
  await installTelegram(page,(await signTelegramInitData())+'&start_param=story_'+story);
  await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-story-id',story);
  const camera=page.locator('.lumi-camera');
  await expect(page.locator('.lumi-stage-layers')).toHaveAttribute('data-cg','true');
  await expect(page.locator('.lumi-actor')).toHaveCount(0);
  expect(await camera.evaluate(n=>getComputedStyle(n).animationName)).toBe('lumi-camera-push');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(()=>camera.evaluate(n=>getComputedStyle(n).animationName)).toBe('none');
  expect(store.saves).toEqual([]);
});

for(const {story,episode,id,atmosphere,keyframes} of [
 {story:'house-of-black-roses',episode:parseEpisode(roses),id:'gothic_ep1_foyer',atmosphere:'dust',keyframes:'lumi-particle-drift'},
 {story:'house-of-black-roses',episode:parseEpisode(roses),id:'gothic_ep1_arrival',atmosphere:'rain',keyframes:'lumi-rain-drop'},
 {story:'memory-for-two',episode:parseEpisode(memory),id:'mem_ep1_first',atmosphere:'holo',keyframes:'lumi-holo-scan'},
 {story:'memory-for-two',episode:parseEpisode(memory),id:'mem_ep1_city',atmosphere:'rain',keyframes:'lumi-rain-drop'},
]) test('environment moves '+story+' '+id,async({page})=>{
  const store=seed(id,episode);store.progress!.storyId=story;store.season1Owned=story==='house-of-black-roses';
  await page.addInitScript(()=>localStorage.setItem('lumi:language','ru'));
  await installTelegram(page,(await signTelegramInitData())+'&start_param=story_'+story);
  await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:id===episode.startSceneId?'Начать':'Продолжить',exact:true}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-story-id',story);
  const particles=page.locator('.lumi-scene-particles');
  if(id==='gothic_ep1_arrival'){
    // Evelyn is inside the car for beats 0–1. Foreground rain starts when she exits at beat 2.
    for(const beat of [0,1]){
      await expect(page.locator('[data-beat-index]')).toHaveAttribute('data-beat-index',String(beat));
      await expect(page.locator('.lumi-scene-particles[data-atmosphere="rain"]')).toHaveCount(0);
      const advance=page.locator('.lumi-dialogue__advance');
      if(await page.locator('.lumi-dialogue').getAttribute('data-complete')==='false')await advance.click();
      await expect(page.locator('.lumi-dialogue')).toHaveAttribute('data-complete','true');
      await advance.click();
    }
    await expect(page.locator('[data-beat-index]')).toHaveAttribute('data-beat-index','2');
  }
  await expect(particles).toHaveAttribute('data-atmosphere',atmosphere);
  const dot=particles.locator('i').first();
  expect(await dot.evaluate(n=>getComputedStyle(n).animationName)).toBe(keyframes);
  const changed=await dot.evaluate(n=>{const a=n.getAnimations()[0];a.pause();a.currentTime=1020;const before=getComputedStyle(n).transform;a.currentTime=3200;const after=getComputedStyle(n).transform;return before!==after;});
  expect(changed).toBeTruthy();
  await page.emulateMedia({reducedMotion:'reduce'});await expect(particles).toBeHidden();
  expect(store.saves).toEqual([]);
});
