import {useEffect,useRef,useState} from 'react';
import {season2Request,type S2Action,type S2Snapshot} from '../../api/season2';
import {tr,useLanguage} from '../../i18n/language';
import {episodeTextVariant} from '../../i18n/episodeVariants';
import {parseEpisode} from '../../story/schema';
import {getScene} from '../../story/engine';
import {createProgressMachine,progressFromDto,type ProgressState} from '../../progress/model';
import {StoryScreen} from '../story/StoryScreen';
import {publicAsset} from '../../publicAsset';
import {trackEvent} from '../../analytics/events';
import raw from '../../content/last-online/season-2/episode-1.json';

const premiere=parseEpisode(raw);
type Ready=Extract<S2Snapshot,{status:'ready'}>;
const endingLabels={junho:'Музыка без страха',taeyun:'Право на будущее',self:'Своя история'};
export function Season2Screen({initData,onBack,onOpenLibrary}:{initData:string;onBack():void;onOpenLibrary():void}){
 const language=useLanguage(),episodeTitle=episodeTextVariant(premiere,language).episode.title;
 const [snapshot,setSnapshot]=useState<S2Snapshot|null>(null);
 const [error,setError]=useState(false),[busy,setBusy]=useState(false),[reader,setReader]=useState(false);
 const [replay,setReplay]=useState<{machine:ReturnType<typeof createProgressMachine>;progress:ProgressState}|null>(null);
 const lock=useRef(false),mounted=useRef(true);
 function validated(data:S2Snapshot){
  if(data.status==='ready'){
   progressFromDto(data.origin,premiere);progressFromDto(data.current,premiere);
   if(data.origin.sceneId!==premiere.startSceneId||data.completed!==(getScene(premiere,data.current.sceneId).kind==='terminal'))throw Error('S2_INVALID');
  }return data;
 }
 useEffect(()=>{
  mounted.current=true;const abort=new AbortController();
  season2Request(initData,undefined,abort.signal).then(data=>{if(!abort.signal.aborted)setSnapshot(validated(data))}).catch(()=>{if(!abort.signal.aborted)setError(true)});
  return()=>{mounted.current=false;abort.abort()};
 },[initData]);
 async function perform(action?:S2Action,enter=false){
  if(lock.current)return;
  lock.current=true;setBusy(true);setError(false);
  try{
   const data=validated(await season2Request(initData,action));
   if(mounted.current){setSnapshot(data);if(enter&&data.status==='ready'){setReader(true);if(action?.kind==='start')void trackEvent('episode_started',{episodeId:premiere.id,sceneId:data.current.sceneId});}}
  }catch{
   // A concurrent device or lost response may have committed; never replay the action.
   if(action)try{const data=validated(await season2Request(initData));if(mounted.current)setSnapshot(data);}catch{/* show explicit retry */}
   if(mounted.current)setError(true);
   if(action)throw Error('S2_SAVE_UNCERTAIN');
  }finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 function reread(data:Ready){
  const machine=createProgressMachine({episode:premiere,episodes:[premiere],storyId:'last-online',seasonId:'season-2',initial:progressFromDto(data.origin,premiere),save:async dto=>dto});
  setReplay({machine,progress:machine.current()});
 }
 function exit(){setReader(false);setReplay(null);}
 if(replay)return <StoryScreen storyId="last-online" seasonId="season-2" episode={premiere} sceneId={replay.progress.sceneId} state={replay.progress.storyState} onChoose={async id=>setReplay({...replay,progress:await replay.machine.choose(id)})} onAdvance={async()=>setReplay({...replay,progress:await replay.machine.advance()})} onMenu={exit} replay analytics={false}/>;
 if(reader&&snapshot?.status==='ready'){
  const progress=progressFromDto(snapshot.current,premiere);
  return <div data-reader-season="season-2"><StoryScreen storyId="last-online" seasonId="season-2" episode={premiere} sceneId={progress.sceneId} state={progress.storyState} disabled={busy}
     onChoose={id=>perform({kind:'choose',choiceId:id,revision:snapshot.revision})}
     onAdvance={()=>perform({kind:'advance',revision:snapshot.revision})}
     onMenu={exit} onOpenLibrary={onOpenLibrary} analytics/>
   {error&&<aside className="lumi-save-error" role="alert">{tr("Не удалось сохранить.")}<button type="button" onClick={()=>void perform()}>{tr("Повторить")}</button></aside>}</div>;
 }
 const status=snapshot?.status;
 const readySnapshot=snapshot?.status==='ready'?snapshot:null;
 const confirmSnapshot=snapshot?.status==='confirm'?snapshot:null;
 const started=Boolean(readySnapshot);
 const complete=Boolean(readySnapshot?.completed);
 return <main className="lumi-season lumi-season2" data-story-id="last-online" data-season-id="season-2">
  <header className="lumi-topbar lumi-season__topbar"><button className="lumi-icon-button" type="button" onClick={onBack} aria-label={tr("Назад")}>‹</button><strong>LUMI</strong><span>{tr("Сезон 2")}</span></header>
  <section className="lumi-season__hero">
   <nav className="lumi-season-tabs" aria-label={tr("Выбор сезона")}><button type="button" aria-pressed="false" onClick={onBack}>{tr("Сезон 1")}</button><button type="button" aria-pressed="true" disabled>{tr("Сезон 2")}</button></nav>
   <div className="lumi-season__feature"><img className="lumi-season__cover" alt="" src={publicAsset('assets/last-online/season-2/ep1/screening.webp')}/><div className="lumi-season__identity"><p className="lumi-eyebrow">{tr("Сезон 2")}</p><h1>{tr("Последний онлайн")}</h1><p className="lumi-season__genre">{episodeTitle}</p><p className="lumi-season__meta">{tr("Эпизод 1 — бесплатно")}</p></div></div>
   <p className="lumi-season__description">{tr("История продолжается с проверенного финала первого сезона. Его прогресс и покупки не меняются.")}</p>
   {!snapshot&&!error?<p role="status">{tr("Загружаем историю…")}</p>:null}
   {status==='blocked'&&<p role="status">{tr("Сначала нужен подтверждённый завершённый финал первого сезона.")}</p>}
   {confirmSnapshot&&<div className="lumi-reread-entry"><div><strong>{tr("Подтвердите сохранённый финал")}</strong><p>{tr("В старом сохранении не хватает отметки финала. Подтверждение не изменит первый сезон.")}</p></div><button className="lumi-primary" type="button" disabled={busy} onClick={()=>void perform({kind:'start',legacyEnding:confirmSnapshot.ending},true).catch(()=>undefined)}>{tr(endingLabels[confirmSnapshot.ending])} ✓</button></div>}
   {status==='eligible'&&<button className="lumi-primary lumi-season__play" type="button" disabled={busy} onClick={()=>void perform({kind:'start'},true).catch(()=>undefined)}>{tr("Начать")} →</button>}
   {started&&<button className="lumi-primary lumi-season__play" type="button" disabled={busy} onClick={()=>setReader(true)}>{complete?tr("Открыть финал"):tr("Продолжить")} →</button>}
   {complete&&<section className="lumi-reread-entry"><button className="lumi-reread-action" type="button" onClick={()=>reread(readySnapshot!)}>{tr("Перечитать с начала · бесплатно")} ↻</button><p>{tr("Основной прогресс и прежние решения сохранены.")}</p></section>}
   {error&&<div role="alert"><p>{tr("Не удалось загрузить историю.")}</p><button className="lumi-reread-action" type="button" disabled={busy} onClick={()=>void perform()}>{tr("Повторить")}</button></div>}
  </section>
  <section className="lumi-episodes" aria-label={tr("Эпизоды сезона")}><header className="lumi-episodes__heading"><div><p className="lumi-eyebrow">{tr("Сезон 2")}</p><h2>{tr("Эпизоды")}</h2></div><p>{tr("{0} из {1} прочитано",complete?1:0,1)}</p></header><article className="lumi-episode" data-episode-id={premiere.id} data-state={complete?'completed':started?'current':status==='eligible'?'available':'locked'}><span className="lumi-episode__number">01</span><div><strong>{episodeTitle}</strong><small>{complete?tr("Завершён"):started?tr("Текущий эпизод"):status==='eligible'?tr("Бесплатно"):tr("После завершения первого сезона")}</small></div><span aria-hidden="true">{complete?'✓':'›'}</span></article></section>
 </main>;
}
