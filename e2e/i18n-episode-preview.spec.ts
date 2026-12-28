import gothic1Raw from '../src/content/house-of-black-roses/season-1/episode-1.json' with { type: 'json' };
import gothic2Raw from '../src/content/house-of-black-roses/season-1/episode-2.json' with { type: 'json' };
import gothic3Raw from '../src/content/house-of-black-roses/season-1/episode-3.json' with { type: 'json' };
import gothic4Raw from '../src/content/house-of-black-roses/season-1/episode-4.json' with { type: 'json' };
import gothic5Raw from '../src/content/house-of-black-roses/season-1/episode-5.json' with { type: 'json' };
import {expect,test,type Page} from '@playwright/test';
import memoryRaw from '../src/content/memory-for-two/season-1/episode-1.json' with { type: 'json' };
import episodeFiveRaw from '../src/content/last-online/season-1/episode-5.json' with { type: 'json' };
import episodeFourRaw from '../src/content/last-online/season-1/episode-4.json' with { type: 'json' };
import episodeThreeRaw from '../src/content/last-online/season-1/episode-3.json' with { type: 'json' };
import {parseEpisode} from '../src/story/schema';
import {seed,episodeTwo,inheritedState} from './fixtures/story';
import {installTelegram,signTelegramInitData,installMockLumiApi} from './fixtures/telegram';
import {applyEpisodeTranslation,type EpisodeTranslation} from '../src/i18n/content';
import {getScene,applyChoice} from '../src/story/engine';
import {readFileSync,existsSync} from 'node:fs';

const packDirectory=process.env.LUMI_REVIEWED_TEST==='1'?'approved':'preview';
const translationStatus=packDirectory==='approved'?'reviewed':'preview';
const all=[
 {code:'en',home:'Continue story',season:'Continue',choice:'Tell the truth about the new SIM card',chat:'You’ve barely eaten today.'},
 {code:'ko',home:'이야기 계속하기',season:'계속',choice:'새 유심에 대해 사실대로 말한다',chat:'오늘 거의 안 먹었네.'},
 {code:'de',home:'Geschichte fortsetzen',season:'Fortsetzen',choice:'Die Wahrheit über die neue SIM-Karte sagen',chat:'Du hast heute kaum etwas gegessen.'}
];
for(const l of all){
 const packPath=`src/i18n/${packDirectory}/last-online-s1-e2.${l.code}.json`;
 const skip=!process.env.VITE_LUMI_TRANSLATION_PREVIEW || !existsSync(packPath);
 test(`E2 ${l.code}: translated choice and canonical persisted transition`,async({page})=>{
  test.skip(skip,'Local preview only');
  const source=episodeTwo;const translated=applyEpisodeTranslation(source,JSON.parse(readFileSync(packPath,'utf8')) as EpisodeTranslation);
  const state=inheritedState('trust');const store=seed('ep2_recognized',source,state);
  await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),l.code);
  await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:l.home,exact:true}).click();
  await page.getByRole('button',{name:l.season,exact:true}).click();
  const scene=getScene(translated,'ep2_recognized');
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-translation',translationStatus);
  for(const [i,beat] of (scene.beats??[]).entries()){
   await expect(page.locator('.lumi-dialogue__copy')).toHaveText(beat.text);
   if(i<(scene.beats??[]).length-1)await page.locator('.lumi-dialogue__advance').click();
  }
  await expect(page.getByRole('button',{name:l.choice,exact:false})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.getByRole('button',{name:l.choice,exact:false}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id','ep2_phone_truth');
  const c=getScene(source,'ep2_recognized').choices![0];
  expect(store.progress).toMatchObject({episodeId:source.id,sceneId:c.nextSceneId,...applyChoice(state,c)});
  expect(store.saves).toEqual(['ep2_phone_truth']);
  await page.reload();await page.getByRole('button',{name:l.home,exact:true}).click();
  await page.getByRole('button',{name:l.season,exact:true}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id','ep2_phone_truth');
 });
 test(`E2 ${l.code}: translated phone messages`,async({page})=>{
  test.skip(skip,'Local preview only');
  const translated=applyEpisodeTranslation(episodeTwo,JSON.parse(readFileSync(packPath,'utf8')) as EpisodeTranslation);
  const store=seed('ep2_soa_incoming',episodeTwo,inheritedState('trust'));
  await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),l.code);
  await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:l.home,exact:true}).click();await page.getByRole('button',{name:l.season,exact:true}).click();
  const scene=getScene(translated,'ep2_soa_incoming');
  await expect(page.locator('.lumi-chat-stage')).toHaveAttribute('data-translation',translationStatus);
  for(const msg of scene.chat?.messages??[])await expect(page.locator('.lumi-soa__thread')).toContainText(msg.text);
  await expect(page.locator('.lumi-soa__context')).toHaveText(scene.chat!.context!);
  await expect(page.locator('.lumi-soa')).toHaveAttribute('data-chat-complete','true');
  expect(store.saves).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 })
}

const episodeThree=parseEpisode(episodeThreeRaw);
const e3Locales=[
 {code:'en',home:'Continue story',season:'Continue',choice:'Stop the argument and wait for Han'},
 {code:'ko',home:'이야기 계속하기',season:'계속',choice:'말다툼을 멈추고 한 선생님을 기다린다'},
 {code:'de',home:'Geschichte fortsetzen',season:'Fortsetzen',choice:'Den Streit beenden und auf Han warten'}
];
for(const l of e3Locales){
 const packPath=`src/i18n/${packDirectory}/last-online-s1-e3.${l.code}.json`;
 const skip=!process.env.VITE_LUMI_TRANSLATION_PREVIEW || !existsSync(packPath);
 test(`E3 ${l.code}: translated choice and canonical persisted transition`,async({page})=>{
  test.skip(skip,'Local preview only');
  const source=episodeThree;const translated=applyEpisodeTranslation(source,JSON.parse(readFileSync(packPath,'utf8')) as EpisodeTranslation);
  const state=inheritedState('trust');const store=seed('ep3_boundary',source,state);
  await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),l.code);
  await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:l.home,exact:true}).click();
  await page.getByRole('button',{name:l.season,exact:true}).click();
  const scene=getScene(translated,'ep3_boundary');
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-translation',translationStatus);
  for(const [i,beat] of (scene.beats??[]).entries()){
   await expect(page.locator('.lumi-dialogue__copy')).toHaveText(beat.text);
   if(i<(scene.beats??[]).length-1)await page.locator('.lumi-dialogue__advance').click();
  }
  await expect(page.getByRole('button',{name:l.choice,exact:false})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.getByRole('button',{name:l.choice,exact:false}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id','ep3_stop_argument');
  const c=getScene(source,'ep3_boundary').choices![0];
  expect(store.progress).toMatchObject({episodeId:source.id,sceneId:c.nextSceneId,...applyChoice(state,c)});
  expect(store.saves).toEqual(['ep3_stop_argument']);
  await page.reload();await page.getByRole('button',{name:l.home,exact:true}).click();
  await page.getByRole('button',{name:l.season,exact:true}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id','ep3_stop_argument');
 });
 test(`E3 ${l.code}: translated phone messages`,async({page})=>{
  test.skip(skip,'Local preview only');
  const translated=applyEpisodeTranslation(episodeThree,JSON.parse(readFileSync(packPath,'utf8')) as EpisodeTranslation);
  const store=seed('ep3_soa_pressure',episodeThree,inheritedState('trust'));
  await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),l.code);
  await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:l.home,exact:true}).click();await page.getByRole('button',{name:l.season,exact:true}).click();
  const scene=getScene(translated,'ep3_soa_pressure');
  await expect(page.locator('.lumi-chat-stage')).toHaveAttribute('data-translation',translationStatus);
  for(const msg of scene.chat?.messages??[])await expect(page.locator('.lumi-soa__thread')).toContainText(msg.text);
  await expect(page.locator('.lumi-soa__context')).toHaveText(scene.chat!.context!);
  await expect(page.locator('.lumi-soa')).toHaveAttribute('data-chat-complete','true');
  expect(store.saves).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 })
}

const episodeFour=parseEpisode(episodeFourRaw);
const e4Locales=[
 {code:'en',home:'Continue story',season:'Continue',choice:'Why were you holding her wrist?'},
 {code:'ko',home:'이야기 계속하기',season:'계속',choice:'왜 소아의 손목을 잡았어?'},
 {code:'de',home:'Geschichte fortsetzen',season:'Fortsetzen',choice:'Warum hast du sie am Handgelenk festgehalten?'}
];
for(const l of e4Locales){
 const packPath=`src/i18n/${packDirectory}/last-online-s1-e4.${l.code}.json`;
 const skip=!process.env.VITE_LUMI_TRANSLATION_PREVIEW || !existsSync(packPath);
 test(`E4 ${l.code}: translated choice and canonical persisted transition`,async({page})=>{
  test.skip(skip,'Local preview only');
  const source=episodeFour;const translated=applyEpisodeTranslation(source,JSON.parse(readFileSync(packPath,'utf8')) as EpisodeTranslation);
  const state=inheritedState('trust');const store=seed('ep4_junho_question',source,state);
  await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),l.code);
  await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:l.home,exact:true}).click();
  await page.getByRole('button',{name:l.season,exact:true}).click();
  const scene=getScene(translated,'ep4_junho_question');
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-translation',translationStatus);
  for(const [i,beat] of (scene.beats??[]).entries()){
   await expect(page.locator('.lumi-dialogue__copy')).toHaveText(beat.text);
   if(i<(scene.beats??[]).length-1)await page.locator('.lumi-dialogue__advance').click();
  }
  await expect(page.getByRole('button',{name:l.choice,exact:false})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.getByRole('button',{name:l.choice,exact:false}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id','ep4_ask_photo');
  const c=getScene(source,'ep4_junho_question').choices![0];
  expect(store.progress).toMatchObject({episodeId:source.id,sceneId:c.nextSceneId,...applyChoice(state,c)});
  expect(store.saves).toEqual(['ep4_ask_photo']);
  await page.reload();await page.getByRole('button',{name:l.home,exact:true}).click();
  await page.getByRole('button',{name:l.season,exact:true}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id','ep4_ask_photo');
 });
 test(`E4 ${l.code}: translated phone messages`,async({page})=>{
  test.skip(skip,'Local preview only');
  const translated=applyEpisodeTranslation(episodeFour,JSON.parse(readFileSync(packPath,'utf8')) as EpisodeTranslation);
  const store=seed('ep4_soa_returns',episodeFour,inheritedState('trust'));
  await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),l.code);
  await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:l.home,exact:true}).click();await page.getByRole('button',{name:l.season,exact:true}).click();
  const scene=getScene(translated,'ep4_soa_returns');
  await expect(page.locator('.lumi-chat-stage')).toHaveAttribute('data-translation',translationStatus);
  for(const msg of scene.chat?.messages??[])await expect(page.locator('.lumi-soa__thread')).toContainText(msg.text);
  await expect(page.locator('.lumi-soa__context')).toHaveText(scene.chat!.context!);
  await expect(page.locator('.lumi-soa')).toHaveAttribute('data-chat-complete','true');
  expect(store.saves).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 })
}

const episodeFive=parseEpisode(episodeFiveRaw);
for(const l of all){
 const packPath=`src/i18n/${packDirectory}/last-online-s1-e5.${l.code}.json`;
 const skip=!process.env.VITE_LUMI_TRANSLATION_PREVIEW || !existsSync(packPath);
 test(`E5 ${l.code}: translated choice and canonical persisted transition`,async({page})=>{
  test.skip(skip,'Local preview only');
  const source=episodeFive;const translated=applyEpisodeTranslation(source,JSON.parse(readFileSync(packPath,'utf8')) as EpisodeTranslation);
  const state=inheritedState('trust');const store=seed('ep5_han_question',source,state);
  await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),l.code);
  await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:l.home,exact:true}).click();
  await page.getByRole('button',{name:l.season,exact:true}).click();
  const scene=getScene(translated,'ep5_han_question');
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-translation',translationStatus);
  for(const [i,beat] of (scene.beats??[]).entries()){
   await expect(page.locator('.lumi-dialogue__copy')).toHaveText(beat.text);
   if(i<(scene.beats??[]).length-1)await page.locator('.lumi-dialogue__advance').click();
  }
  await expect(page.getByRole('button',{name:scene.choices![0].text,exact:false})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.getByRole('button',{name:scene.choices![0].text,exact:false}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id','ep5_ask_silence');
  const c=getScene(source,'ep5_han_question').choices![0];
  expect(store.progress).toMatchObject({episodeId:source.id,sceneId:c.nextSceneId,...applyChoice(state,c)});
  expect(store.saves).toEqual(['ep5_ask_silence']);
  await page.reload();await page.getByRole('button',{name:l.home,exact:true}).click();
  await page.getByRole('button',{name:l.season,exact:true}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id','ep5_ask_silence');
 });
 test(`E5 ${l.code}: translated phone messages`,async({page})=>{
  test.skip(skip,'Local preview only');
  const translated=applyEpisodeTranslation(episodeFive,JSON.parse(readFileSync(packPath,'utf8')) as EpisodeTranslation);
  const store=seed('ep5_last_message',episodeFive,inheritedState('trust'));
  await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),l.code);
  await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:l.home,exact:true}).click();await page.getByRole('button',{name:l.season,exact:true}).click();
  const scene=getScene(translated,'ep5_last_message');
  await expect(page.locator('.lumi-chat-stage')).toHaveAttribute('data-translation',translationStatus);
  for(const msg of scene.chat?.messages??[])await expect(page.locator('.lumi-soa__thread')).toContainText(msg.text);
  await expect(page.locator('.lumi-soa__context')).toHaveText(scene.chat!.context!);
  await expect(page.locator('.lumi-soa')).toHaveAttribute('data-chat-complete','true');
  expect(store.saves).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 })
}

for(const l of [...all,{code:'ru',home:'Продолжить историю',season:'Продолжить'}]){
 for(const spec of [{episode:episodeThree,sceneId:'ep3_viewing',cue:'02:19',showAt:3},{episode:episodeFive,sceneId:'ep5_registry',cue:'02:41',showAt:0}]){
  test(`Evidence ${spec.cue} ${l.code}: canonical cue only on reveal beat`,async({page})=>{
   const packPath=`src/i18n/${packDirectory}/${spec.episode.id}.${l.code}.json`;
   test.skip(l.code!=='ru'&&(!process.env.VITE_LUMI_TRANSLATION_PREVIEW||!existsSync(packPath)),'Preview unavailable');
   const store=seed(spec.sceneId,spec.episode,inheritedState('trust'));
   await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),l.code);
   await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
   await page.goto('/');await page.getByRole('button',{name:l.home,exact:true}).click();
   await page.getByRole('button',{name:l.season,exact:true}).click();
   const scene=getScene(spec.episode,spec.sceneId);
   for(let i=0;i<scene.beats!.length;i++){
    await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-beat-index',String(i));
    if(i===spec.showAt)await expect(page.locator('.lumi-evidence-cue')).toContainText(spec.cue);
    else await expect(page.locator('.lumi-evidence-cue')).toHaveCount(0);
    if(i<scene.beats!.length-1)await page.locator('.lumi-dialogue__advance').click();
   }
   expect(store.saves).toEqual([]);
  });
 }
}

const memoryEpisode=parseEpisode(memoryRaw);
for(const l of all){
 test(`Memory E1 ${l.code}: translated choice and correct story persistence`,async({page})=>{
  const path=`src/i18n/${packDirectory}/${memoryEpisode.id}.${l.code}.json`;
  test.skip(!process.env.VITE_LUMI_TRANSLATION_PREVIEW||!existsSync(path),'Local preview only');
  const source=memoryEpisode,translated=applyEpisodeTranslation(source,JSON.parse(readFileSync(path,'utf8')));
  const start='mem_ep1_first',state={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
  const store=seed(start,source,state);store.progress!.storyId='memory-for-two';store.season1Owned=false;store.season1PriceStars=0;
  await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),l.code);
  await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,(await signTelegramInitData())+'&start_param=story_memory-for-two');
  await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:l.season,exact:true}).click();
  const scene=getScene(translated,start);
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-story-id','memory-for-two');
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-translation',translationStatus);
  await expect(page.locator('.lumi-dialogue__copy')).toHaveText(scene.beats![0].text);
  const c=getScene(source,start).choices![0];const translatedChoice=scene.choices![0].text;
  await page.getByRole('button',{name:translatedChoice,exact:false}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id',c.nextSceneId);
  expect(store.progress).toMatchObject({storyId:'memory-for-two',episodeId:source.id,sceneId:c.nextSceneId,...applyChoice(state,c)});
  expect(store.saves).toEqual([c.nextSceneId]);
  await page.reload();await page.getByRole('button',{name:l.season,exact:true}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id',c.nextSceneId);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 });
}

const gothicCases=[
 {episode:parseEpisode(gothic1Raw),start:'gothic_ep1_rules_choice'},
 {episode:parseEpisode(gothic2Raw),start:'gothic_ep2_adrian_choice'},
 {episode:parseEpisode(gothic3Raw),start:'gothic_ep3_door_choice'},
 {episode:parseEpisode(gothic4Raw),start:'gothic_ep4_company_choice'},
 {episode:parseEpisode(gothic5Raw),start:'gothic_ep5_ground_choice'},
];
for(const l of all) for(const {episode:source,start} of gothicCases){
 test(`Black Roses ${source.id} ${l.code}: choice and story-specific persistence`,async({page})=>{
  const path=`src/i18n/${packDirectory}/${source.id}.${l.code}.json`;
  test.skip(!process.env.VITE_LUMI_TRANSLATION_PREVIEW||!existsSync(path),'Local preview only');
  const translated=applyEpisodeTranslation(source,JSON.parse(readFileSync(path,'utf8')));
  const state={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
  const store=seed(start,source,state);store.progress!.storyId='house-of-black-roses';store.season1Owned=true;store.season1PriceStars=249;
  await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),l.code);
  await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,(await signTelegramInitData())+'&start_param=story_house-of-black-roses');
  await installMockLumiApi(page,store);
  await page.goto('/');await page.getByRole('button',{name:l.season,exact:true}).click();
  const scene=getScene(translated,start);
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-story-id','house-of-black-roses');
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-translation',translationStatus);
  for(const [i,beat] of (scene.beats??[]).entries()){
   await expect(page.locator('.lumi-dialogue__copy')).toHaveText(beat.text);
   if(i<(scene.beats??[]).length-1)await page.locator('.lumi-dialogue__advance').click();
  }
  const c=getScene(source,start).choices![0];
  await page.getByRole('button',{name:scene.choices![0].text,exact:false}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id',c.nextSceneId);
  expect(store.progress).toMatchObject({storyId:'house-of-black-roses',episodeId:source.id,sceneId:c.nextSceneId,...applyChoice(state,c)});
  expect(store.saves).toEqual([c.nextSceneId]);
  await page.reload();await page.getByRole('button',{name:l.season,exact:true}).click();
  await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id',c.nextSceneId);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 });
}
