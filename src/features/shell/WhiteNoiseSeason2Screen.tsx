import {useEffect,useRef,useState} from 'react';
import {SeasonHeader,EpisodeRow} from './SeasonLayout';
import {whiteNoiseSeason2Request,type WnS2Snapshot,type WnS2Action} from '../../api/whiteNoiseSeason2';
import {tr,useLanguage} from '../../i18n/language';
import {episodeTextVariant} from '../../i18n/episodeVariants';
import {parseEpisode} from '../../story/schema';
import {progressFromDto} from '../../progress/model';
import type {StoryRuntime} from '../../story/stories';
import {StoryScreen} from '../story/StoryScreen';
import {RereadScreen} from '../story/RereadScreen';
import {publicAsset} from '../../publicAsset';
import raw from '../../content/white-noise/season-2/episode-1.json';
const STORY='white-noise',SEASON='season-2',episode=parseEpisode(raw);
const story:StoryRuntime={id:STORY,seasonId:SEASON,firstEpisode:episode,episodes:[episode],free:false};
export function WhiteNoiseSeason2Screen({initData,onBack,onOpenLibrary,onInitialReady}:{initData:string;onBack():void;onOpenLibrary():void;onInitialReady?():void}){
 const [snap,setSnap]=useState<WnS2Snapshot|null>(null),[error,setError]=useState(false),[uncertain,setUncertain]=useState(false),[busy,setBusy]=useState(false),[mode,setMode]=useState<'read'|'reread'|null>(null);
 const lock=useRef(false),mounted=useRef(true);
 const lang=useLanguage(),title=episodeTextVariant(episode,lang).episode.title;
 useEffect(()=>{
  mounted.current=true;const abort=new AbortController();
  whiteNoiseSeason2Request(initData,undefined,abort.signal).then(v=>{if(!abort.signal.aborted)setSnap(v)}).catch(()=>{if(!abort.signal.aborted)setError(true)});
  return()=>{mounted.current=false;abort.abort()}
 },[initData]);
 useEffect(()=>{if(snap||error)onInitialReady?.()},[snap,error,onInitialReady]);
 const available=snap?.status==='ready'||snap?.status==='eligible',done=snap?.status==='ready'&&snap.completed;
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
  return <div data-reader-season={SEASON} data-reader-episode={episode.id}><StoryScreen storyId={STORY} seasonId={SEASON} episode={episode} sceneId={p.sceneId} state={p.storyState} disabled={busy||uncertain} onChoose={id=>execute({kind:'choose',choiceId:id,revision:snap.revision})} onAdvance={()=>execute({kind:'advance',revision:snap.revision})} onMenu={exit} onOpenLibrary={onOpenLibrary} season1Owned seasonSaleAvailable={false}/>{error&&retry}</div>
 }
 return <main className="lumi-season lumi-season2" data-story-id={STORY} data-season-id={SEASON}>
  <SeasonHeader onBack={onBack}><span>{tr('Сезон 2')}</span></SeasonHeader>
  <section className="lumi-season__hero">
   <nav className="lumi-season-tabs" aria-label={tr('Выбор сезона')}><button type="button" aria-pressed="false" onClick={onBack}>{tr('Сезон 1')}</button><button type="button" aria-pressed="true" disabled>{tr('Сезон 2')}</button></nav>
   <div className="lumi-season__feature"><img className="lumi-season__cover" src={publicAsset('assets/white-noise/season-2/ep1/room-box-close.webp')} alt=""/><div className="lumi-season__identity"><p className="lumi-eyebrow">{tr('Сезон 2')}</p><h1 aria-label={tr('Белый шум')} aria-describedby="lumi-season-rating">{tr('Белый шум')} <span id="lumi-season-rating" className="lumi-content-rating" aria-label={tr('Возрастная категория')+' 18+'}>18+</span></h1><p className="lumi-season__genre">{title}</p></div></div>
   <p className="lumi-season__description">{tr('История продолжается с проверенного финала первого сезона. Его прогресс и покупки не меняются.')}</p>
   {!snap&&!error&&<p role="status">{tr('Загружаем историю…')}</p>}{snap?.status==='blocked'&&<p role="status">{tr(snap.reason==='FINALE_REQUIRED'?'Сначала нужен подтверждённый завершённый финал первого сезона.':'Доступ к сезону не подтверждён')}</p>}
   {available&&<button className="lumi-primary lumi-season__play" type="button" disabled={busy||uncertain} onClick={launch}>{tr(done?'Открыть финал':snap?.status==='ready'?'Продолжить':'Начать')} →</button>}
   {error&&<div role="alert"><p>{tr('Не удалось загрузить историю.')}</p><button className="lumi-reread-action" type="button" disabled={busy} onClick={()=>void execute()}>{tr('Повторить')}</button></div>}
  </section>
  <section className="lumi-episodes" aria-label={tr('Эпизоды сезона')}>
   <header className="lumi-episodes__heading"><div><p className="lumi-eyebrow">{tr('Сезон 2')}</p><h2>{tr('Эпизоды')}</h2></div><p>{tr('{0} из {1} прочитано',Number(done),1)}</p></header>
   <div className="lumi-episodes__progress" aria-hidden="true"><span data-completed={done}/></div>
   <EpisodeRow number={1} episodeId={episode.id} title={title} state={done?'completed':snap?.status==='ready'?'current':available?'available':'locked'} locked={!available} label={tr(done?'Завершён':available?'Текущий эпизод':snap?.status==='blocked'&&snap.reason==='ACCESS_REQUIRED'?'Доступ к сезону не подтверждён':'После завершения первого сезона')} disabled={busy||uncertain} onOpen={available?launch:undefined} onReplay={done?()=>setMode('reread'):undefined}/>
  </section>
 </main>
}
