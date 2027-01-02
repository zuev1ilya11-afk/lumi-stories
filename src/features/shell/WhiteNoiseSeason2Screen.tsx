import {useResumeAfterVerification} from './libraryState';
import {useEffect,useRef,useState} from 'react';
import {SeasonHeader,EpisodeRow} from './SeasonLayout';
import {whiteNoiseSeason2Request,type WnS2Snapshot,type WnS2Action} from '../../api/whiteNoiseSeason2';
import {whiteNoiseSeason2Episode2Request,WHITE_NOISE_S2_E2_ENABLED,matchesE1,type WnE2Snapshot,type WnE2Action} from '../../api/whiteNoiseSeason2Episode2';
import {tr,useLanguage} from '../../i18n/language';
import {episodeTextVariant} from '../../i18n/episodeVariants';
import {parseEpisode} from '../../story/schema';
import {progressFromDto} from '../../progress/model';
import type {StoryRuntime} from '../../story/stories';
import {StoryScreen} from '../story/StoryScreen';
import {RereadScreen} from '../story/RereadScreen';
import {publicAsset} from '../../publicAsset';
import raw from '../../content/white-noise/season-2/episode-1.json';
import raw2 from '../../content/white-noise/season-2/episode-2.json';
const STORY='white-noise',SEASON='season-2',episode=parseEpisode(raw);
const story:StoryRuntime={id:STORY,seasonId:SEASON,firstEpisode:episode,episodes:[episode],free:false};
const ep2=parseEpisode(raw2);
const story2:StoryRuntime={...story,firstEpisode:ep2,episodes:[ep2]};
export function WhiteNoiseSeason2Screen({resumeChapter,initData,onBack,onOpenLibrary,onInitialReady}:{resumeChapter?:number;initData:string;onBack():void;onOpenLibrary():void;onInitialReady?():void}){
 const [snap,setSnap]=useState<WnS2Snapshot|null>(null),[error,setError]=useState(false),[uncertain,setUncertain]=useState(false),[busy,setBusy]=useState(false),[mode,setMode]=useState<'read'|'reread'|null>(null);
 const lock=useRef(false),mounted=useRef(true);
 const [nextSnap,setNextSnap]=useState<WnE2Snapshot|null>(null),[nextError,setNextError]=useState(false),[nextUncertain,setNextUncertain]=useState(false),[nextMode,setNextMode]=useState<'read'|'reread'|null>(null);
 const nextLock=useRef(false);
 const lang=useLanguage(),title=episodeTextVariant(episode,lang).episode.title;
 useEffect(()=>{
  mounted.current=true;const abort=new AbortController();
  whiteNoiseSeason2Request(initData,undefined,abort.signal).then(v=>{if(!abort.signal.aborted)setSnap(v)}).catch(()=>{if(!abort.signal.aborted)setError(true)});
  return()=>{mounted.current=false;abort.abort()}
 },[initData]);
 useEffect(()=>{if(snap||error)onInitialReady?.()},[snap,error,onInitialReady]);
 const available=snap?.status==='ready'||snap?.status==='eligible',done=snap?.status==='ready'&&snap.completed;
 const predecessor=done&&snap?.status==='ready'?snap.current:null;
 const nextAvailable=WHITE_NOISE_S2_E2_ENABLED&&!!predecessor&&(nextSnap?.status==='eligible'||nextSnap?.status==='ready')&&!nextUncertain;
 const nextDone=nextAvailable&&nextSnap?.status==='ready'&&nextSnap.completed;
 const title2=episodeTextVariant(ep2,lang).episode.title;
 function checkedNext(value:WnE2Snapshot){if(value.status==='ready'&&(!predecessor||!matchesE1(value.origin,predecessor)))throw Error('WN_S2E2_PREDECESSOR_MISMATCH');return value;}
 useEffect(()=>{
  setNextSnap(null);setNextMode(null);setNextError(false);setNextUncertain(false);
  if(!WHITE_NOISE_S2_E2_ENABLED||!predecessor)return;
  const abort=new AbortController();whiteNoiseSeason2Episode2Request(initData,undefined,abort.signal).then(checkedNext).then(v=>{if(!abort.signal.aborted)setNextSnap(v)}).catch(()=>{if(!abort.signal.aborted)setNextError(true)});
  return()=>abort.abort();
 },[initData,predecessor]);
 async function executeNext(action?:WnE2Action,open=false){
  if(nextLock.current||!predecessor||!WHITE_NOISE_S2_E2_ENABLED)return;
  nextLock.current=true;setBusy(true);setNextError(false);
  try{const v=checkedNext(await whiteNoiseSeason2Episode2Request(initData,action));
   if(action&&action.kind!=='start'&&(v.status!=='ready'||v.revision!==action.revision+1))throw Error('WN_S2E2_INVALID_REVISION');
   if(mounted.current){setNextSnap(v);setNextUncertain(false);if(open&&v.status==='ready'){setMode(null);setNextMode('read');}if(v.status==='blocked')setNextMode(null);}
  }catch{if(action){try{const v=checkedNext(await whiteNoiseSeason2Episode2Request(initData));if(mounted.current){setNextSnap(v);setNextUncertain(false);if(v.status==='blocked')setNextMode(null);}}catch{if(mounted.current)setNextUncertain(true);}}
   if(mounted.current)setNextError(true);if(action)throw Error('WN_S2E2_SAVE_UNCERTAIN');
  }finally{nextLock.current=false;if(mounted.current)setBusy(false);}
 }
 function launchNext(){if(!nextAvailable)return;if(nextSnap?.status==='eligible')void executeNext({kind:'start'},true).catch(()=>undefined);else if(nextSnap?.status==='ready'){setMode(null);setNextMode('read');}}
 const exitNext=()=>setNextMode(null);
 useResumeAfterVerification(resumeChapter,[snap,nextSnap],n=>{
   if(n===1&&!uncertain)setMode('read');
   if(n===2&&nextAvailable&&!nextUncertain)setNextMode('read');
 },error||nextError||busy||!!mode||!!nextMode);
 const nextRetry=<aside className="lumi-save-error" role="alert">{tr('Не удалось сохранить.')}<button type="button" disabled={busy} onClick={()=>void executeNext()}>{tr('Повторить')}</button></aside>;
 if(nextMode==='reread'&&nextDone&&nextSnap?.status==='ready')return <RereadScreen story={story2} canonical={progressFromDto(nextSnap.current,ep2)} origin={progressFromDto(nextSnap.origin,ep2)} onExit={exitNext}/>;
 if(nextMode==='read'&&nextSnap?.status==='ready'&&predecessor){const p=progressFromDto(nextSnap.current,ep2);return <div data-reader-season={SEASON} data-reader-episode={ep2.id}><StoryScreen storyId={STORY} seasonId={SEASON} episode={ep2} sceneId={p.sceneId} state={p.storyState} disabled={busy||nextUncertain} onChoose={id=>executeNext({kind:'choose',choiceId:id,revision:nextSnap.revision})} onAdvance={()=>executeNext({kind:'advance',revision:nextSnap.revision})} onMenu={exitNext} onOpenLibrary={onOpenLibrary} season1Owned seasonSaleAvailable={false}/>{nextError&&nextRetry}</div>;}

 async function execute(action?:WnS2Action,open=false){
  if(lock.current)return;lock.current=true;setBusy(true);setError(false);
  try{
   const next=await whiteNoiseSeason2Request(initData,action);
   if(action&&action.kind!=='start'&&(next.status!=='ready'||next.revision!==action.revision+1))throw Error('WN_S2_INVALID_REVISION');
   if(mounted.current){setSnap(next);setUncertain(false);if(open&&next.status==='ready')setMode('read');if(next.status==='blocked')setMode(null);}
  }catch{
   if(action){
    try{const next=await whiteNoiseSeason2Request(initData);if(mounted.current){setSnap(next);setUncertain(false);if(next.status==='blocked')setMode(null);}}
    catch{if(mounted.current)setUncertain(true)}
   }
   if(mounted.current)setError(true);
   if(action)throw Error('WN_S2_SAVE_UNCERTAIN');
  }finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 function launch(){if(snap?.status==='eligible')void execute({kind:'start'},true).catch(()=>undefined);else if(snap?.status==='ready'&&!uncertain)setMode('read')}
 const exit=()=>setMode(null);
 const retry=<aside className="lumi-save-error" role="alert">{tr('Не удалось сохранить.')}<button type="button" disabled={busy} onClick={()=>void execute()}>{tr('Повторить')}</button></aside>;
 if(mode==='reread'&&snap?.status==='ready'&&done&&!uncertain)return <RereadScreen story={story} canonical={progressFromDto(snap.current,episode)} origin={progressFromDto(snap.origin,episode)} onExit={exit}/>;
 if(mode==='read'&&snap?.status==='ready'){
  const p=progressFromDto(snap.current,episode);
  return <div data-reader-season={SEASON} data-reader-episode={episode.id}><StoryScreen storyId={STORY} seasonId={SEASON} episode={episode} sceneId={p.sceneId} state={p.storyState} disabled={busy||uncertain} onChoose={id=>execute({kind:'choose',choiceId:id,revision:snap.revision})} onAdvance={()=>execute({kind:'advance',revision:snap.revision})} onMenu={exit} onOpenLibrary={onOpenLibrary} season1Owned seasonSaleAvailable={false} nextEpisode={nextAvailable?ep2:undefined} onNextEpisode={nextAvailable?async()=>{if(nextSnap?.status==='eligible')await executeNext({kind:'start'},true);else launchNext();}:undefined}/>{error&&retry}</div>
 }
 return <main className="lumi-season lumi-season2" data-story-id={STORY} data-season-id={SEASON}>
  <SeasonHeader onBack={onBack}>
   <button type="button" className="lib-close" aria-label={tr("Библиотека")} onClick={onOpenLibrary}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M6 6 18 18M6 18 18 6"/></svg></button>
  </SeasonHeader>
  <section className="lumi-season__hero">
   <nav className="lumi-season-tabs" aria-label={tr('Выбор сезона')}><button type="button" aria-pressed="false" onClick={onBack}>{tr('Сезон 1')}</button><button type="button" aria-pressed="true" disabled>{tr('Сезон 2')}</button></nav>
   <div className="lumi-season__feature"><img className="lumi-season__cover" src={publicAsset('assets/white-noise/season-2/ep1/am-nika-reflect.webp')} alt=""/><div className="lumi-season__identity"><p className="lumi-eyebrow">{tr('Сезон 2')}</p><h1 aria-label={tr('Белый шум')} aria-describedby="lumi-season-rating">{tr('Белый шум')} <span id="lumi-season-rating" className="lumi-content-rating" aria-label={tr('Возрастная категория')+' 18+'}>18+</span></h1><p className="lumi-season__genre">{nextAvailable?title2:title}</p></div></div>
   <p className="lumi-season__description">{tr('История продолжается с проверенного финала первого сезона. Его прогресс и покупки не меняются.')}</p>
   {!snap&&!error&&<p role="status">{tr('Загружаем историю…')}</p>}{snap?.status==='blocked'&&<p role="status">{tr(snap.reason==='FINALE_REQUIRED'?'Сначала нужен подтверждённый завершённый финал первого сезона.':'Доступ к сезону не подтверждён')}</p>}
   {available&&<button className="lumi-primary lumi-season__play" type="button" disabled={busy||uncertain} onClick={nextAvailable?launchNext:launch}>{tr(nextAvailable?(nextDone?'Открыть финал':nextSnap?.status==='ready'?'Продолжить':'Начать'):done?'Открыть финал':snap?.status==='ready'?'Продолжить':'Начать')} →</button>}
   {error&&<div role="alert"><p>{tr('Не удалось загрузить историю.')}</p><button className="lumi-reread-action" type="button" disabled={busy} onClick={()=>void execute()}>{tr('Повторить')}</button></div>}
  </section>
  <section className="lumi-episodes" aria-label={tr('Эпизоды сезона')}>
   <header className="lumi-episodes__heading"><div><p className="lumi-eyebrow">{tr('Сезон 2')}</p><h2>{tr('Эпизоды')}</h2></div><p>{tr('{0} из {1} прочитано',Number(!!done)+Number(!!nextDone),WHITE_NOISE_S2_E2_ENABLED?2:1)}</p></header>
   <div className="lumi-episodes__progress" aria-hidden="true"><span data-completed={!!done}/>{WHITE_NOISE_S2_E2_ENABLED&&<span data-completed={!!nextDone}/>}</div>
   <EpisodeRow number={1} episodeId={episode.id} title={title} state={done?'completed':snap?.status==='ready'?'current':available?'available':'locked'} locked={!available} label={tr(done?'Завершён':available?'Текущий эпизод':snap?.status==='blocked'&&snap.reason==='ACCESS_REQUIRED'?'Доступ к сезону не подтверждён':'После завершения первого сезона')} disabled={busy||uncertain} onOpen={available?launch:undefined} onReplay={done?()=>setMode('reread'):undefined}/>
   {WHITE_NOISE_S2_E2_ENABLED&&<EpisodeRow number={2} episodeId={ep2.id} title={title2} state={nextDone?'completed':nextSnap?.status==='ready'&&nextAvailable?'current':nextAvailable?'available':'locked'} locked={!nextAvailable} label={tr(nextDone?'Завершён':nextAvailable?'Текущий эпизод':nextSnap?.status==='blocked'&&nextSnap.reason==='ACCESS_REQUIRED'?'Доступ к сезону не подтверждён':!predecessor?'После завершения первого эпизода':'Проверить доступ')} disabled={busy||nextUncertain} onOpen={nextAvailable?launchNext:undefined} onReplay={nextDone?()=>setNextMode('reread'):undefined}/>}
   {nextError&&WHITE_NOISE_S2_E2_ENABLED&&nextRetry}
  </section>
 </main>
}
