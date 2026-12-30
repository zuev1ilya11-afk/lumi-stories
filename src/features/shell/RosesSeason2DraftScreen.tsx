import {useEffect,useRef,useState} from 'react';
import {rosesSeason2Request,type RosesS2Action,type RosesS2Snapshot} from '../../api/rosesSeason2Draft';
import {rosesSeason2ContinuationRequest,continuationMatchesPremiere,type RosesS2ContinuationAction,type RosesS2ContinuationSnapshot} from '../../api/rosesSeason2Continuation';
import {rosesSeason2Episode3Request,episode3MatchesPredecessor,type RosesS2Episode3Action,type RosesS2Episode3Snapshot} from '../../api/rosesSeason2Episode3';
import {getPaymentStatus} from '../../api/client';
import type {PaymentStatusResponse,ProgressDto} from '../../api/types';
import {tr,useLanguage} from '../../i18n/language';
import {episodeTextVariant} from '../../i18n/episodeVariants';
import {getScene} from '../../story/engine';
import {progressFromDto} from '../../progress/model';
import type {StoryRuntime} from '../../story/stories';
import type {Episode} from '../../story/schema';
import {RereadScreen} from '../story/RereadScreen';
import {StoryScreen} from '../story/StoryScreen';
import {PrototypePaywall} from '../paywall/PrototypePaywall';
import {trackEvent} from '../../analytics/events';
import {publicAsset} from '../../publicAsset';
import {UpcomingSeasonEpisodes} from './UpcomingSeasonEpisodes';
import {getStoryCatalogEntry} from '../../story/catalog';
type ReadyPremiere=Extract<RosesS2Snapshot,{status:'ready'}>;
type ScopedPrice=PaymentStatusResponse&{continuationAvailable?:boolean};
type ReadySecond=Extract<RosesS2ContinuationSnapshot,{status:'ready'}>;
type ReadyThird=Extract<RosesS2Episode3Snapshot,{status:'ready'}>;
type Mode='premiere'|'continuation'|'episode3'|'replay-premiere'|'replay-continuation'|'replay-episode3'|'paywall'|null;
const STORY='house-of-black-roses',SEASON='season-2';
const rating=getStoryCatalogEntry(STORY).contentRating;
const access=(v:RosesS2ContinuationSnapshot|null|undefined)=>v?.status==='ready'||v?.status==='eligible';
const paidOffer=(v:RosesS2ContinuationSnapshot|null,quote:ScopedPrice|null)=>v?.status==='blocked'&&v.reason==='SEASON_REQUIRED'&&quote?.season1Owned===false&&quote.seasonSaleAvailable===true&&quote.continuationAvailable===true&&Number.isSafeInteger(quote.priceStars)&&quote.priceStars>0;
const runtime=(episode:Episode):StoryRuntime=>({id:STORY,seasonId:SEASON,firstEpisode:episode,episodes:[episode],free:true});
/** Separate signed progress, immutable E1 finale, server-only continuation entitlement. */
export function RosesSeason2DraftScreen({initData,onBack,premiere,continuation,third,onOpenLibrary,onInitialReady}:{initData:string;onBack():void;premiere:Episode;continuation:Episode;third?:Episode;onOpenLibrary():void;onInitialReady?():void}){
 const lang=useLanguage(),title=episodeTextVariant(premiere,lang).episode.title,continuationText=episodeTextVariant(continuation,lang).episode;
 const thirdText=third?episodeTextVariant(third,lang).episode:undefined;
 const [thirdSnapshot,setThird]=useState<RosesS2Episode3Snapshot|null>(null),[thirdError,setThirdError]=useState(false),[thirdUncertain,setThirdUncertain]=useState(false);
 const [first,setFirst]=useState<RosesS2Snapshot|null>(null),[second,setSecond]=useState<RosesS2ContinuationSnapshot|null>(null),[quote,setQuote]=useState<ScopedPrice|null>(null);
 const [firstError,setFirstError]=useState(false),[secondError,setSecondError]=useState(false),[firstUncertain,setFirstUncertain]=useState(false),[secondUncertain,setSecondUncertain]=useState(false);
 const [busy,setBusy]=useState(false),[mode,setMode]=useState<Mode>(null);
 const lock=useRef(false),mounted=useRef(true);
 const finished=first?.status==='ready'&&first.completed?first:null;
 const firstCompleted=!!finished,secondCompleted=second?.status==='ready'&&second.completed;
 const secondAccessible=firstCompleted&&access(second);
 const finishedSecond=firstCompleted&&second?.status==='ready'&&second.completed?second:null;
 const thirdCompleted=thirdSnapshot?.status==='ready'&&thirdSnapshot.completed;
 const thirdAccessible=!!third&&!!finishedSecond&&(thirdSnapshot?.status==='eligible'||thirdSnapshot?.status==='ready');
 const purchasable=firstCompleted&&paidOffer(second,quote);
 useEffect(()=>{if(first||firstError)onInitialReady?.();},[first,firstError,onInitialReady]);
 function validateFirst(v:RosesS2Snapshot){
  if(v.status==='ready'){progressFromDto(v.origin,premiere);progressFromDto(v.current,premiere);if(v.origin.sceneId!==premiere.startSceneId||v.completed!==(getScene(premiere,v.current.sceneId).kind==='terminal'))throw Error('ROSES_S2_INVALID');}return v;
 }
 function validateSecond(v:RosesS2ContinuationSnapshot,frozen:ProgressDto){
  if(v.status==='ready'){progressFromDto(v.origin,continuation);progressFromDto(v.current,continuation);if(v.origin.sceneId!==continuation.startSceneId||!continuationMatchesPremiere(v.origin,frozen)||v.completed!==(getScene(continuation,v.current.sceneId).kind==='terminal'))throw Error('ROSES_S2_CONTINUATION_INVALID');}return v;
 }
 function validateThird(v:RosesS2Episode3Snapshot,frozen:ProgressDto){
  if(!third)throw Error('ROSES_E3_NOT_AVAILABLE');
  if(v.status==='ready'){progressFromDto(v.origin,third);progressFromDto(v.current,third);if(v.origin.sceneId!==third.startSceneId||!episode3MatchesPredecessor(v.origin,frozen)||v.completed!==(getScene(third,v.current.sceneId).kind==='terminal'))throw Error('ROSES_S2_EPISODE3_INVALID');}return v;
 }
 async function refreshThird(frozen:ReadySecond,signal?:AbortSignal){
  if(!third||!frozen.completed)throw Error('ROSES_S2_SECOND_REQUIRED');
  const v=validateThird(await rosesSeason2Episode3Request(initData,undefined,signal),frozen.current);
  if(mounted.current&&!signal?.aborted){setThird(v);setThirdUncertain(false);if(v.status==='blocked')setMode(m=>m==='episode3'||m==='replay-episode3'?null:m);}return v;
 }
 function updateSecond(v:RosesS2ContinuationSnapshot){setSecond(v);setSecondUncertain(false);if(!access(v))setMode(m=>m==='continuation'||m==='replay-continuation'?null:m);}
 async function refreshSecond(frozen:ReadyPremiere,signal?:AbortSignal){
  if(!frozen.completed)throw Error('ROSES_S2_FIRST_REQUIRED');
  const v=validateSecond(await rosesSeason2ContinuationRequest(initData,undefined,signal),frozen.current);
  if(!mounted.current||signal?.aborted)return {snapshot:v,payment:null};
  updateSecond(v);setQuote(null);let payment:ScopedPrice|null=null;
  if(v.status==='blocked'&&v.reason==='SEASON_REQUIRED'){payment=await getPaymentStatus(initData,STORY,SEASON);if(mounted.current&&!signal?.aborted)setQuote(payment);}
  return {snapshot:v,payment};
 }
 useEffect(()=>{mounted.current=true;const abort=new AbortController();rosesSeason2Request(initData,undefined,abort.signal).then(v=>{if(!abort.signal.aborted){setFirst(validateFirst(v));setFirstUncertain(false);}}).catch(()=>{if(!abort.signal.aborted)setFirstError(true)});return()=>{mounted.current=false;abort.abort();};},[initData]);
 useEffect(()=>{if(!finished){setSecond(null);setQuote(null);return;}const abort=new AbortController();setSecondError(false);void refreshSecond(finished,abort.signal).catch(()=>{if(!abort.signal.aborted)setSecondError(true)});return()=>abort.abort();},[initData,finished?.revision]);
 useEffect(()=>{if(!third||!finishedSecond){setThird(null);setThirdError(false);return;}const abort=new AbortController();setThirdError(false);void refreshThird(finishedSecond,abort.signal).catch(()=>{if(!abort.signal.aborted)setThirdError(true)});return()=>abort.abort();},[initData,third?.id,finishedSecond?.revision]);
 function enter(m:'premiere'|'continuation'|'episode3',snapshot:ReadyPremiere|ReadySecond|ReadyThird){setMode(m);void trackEvent('episode_started',{episodeId:snapshot.current.episodeId,sceneId:snapshot.current.sceneId});}
 async function performFirst(action?:RosesS2Action,open=false){
  if(lock.current)return;if(action&&action.kind!=='start'&&(!first||first.status!=='ready'||first.completed||firstUncertain))throw Error('ROSES_S2_FIRST_BLOCKED');
  lock.current=true;setBusy(true);setFirstError(false);
  try{const v=validateFirst(await rosesSeason2Request(initData,action));if(action&&action.kind!=='start'&&(v.status!=='ready'||v.revision!==action.revision+1))throw Error('ROSES_S2_INVALID_REVISION');if(mounted.current){setFirst(v);setFirstUncertain(false);if(open&&v.status==='ready')enter('premiere',v);}}
  catch{if(action)try{const v=validateFirst(await rosesSeason2Request(initData));if(mounted.current){setFirst(v);setFirstUncertain(false);}}catch{if(mounted.current)setFirstUncertain(true);}if(mounted.current)setFirstError(true);if(action)throw Error('ROSES_S2_SAVE_UNCERTAIN');}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 async function performSecond(action?:RosesS2ContinuationAction,open=false){
  if(lock.current)return;if(!finished)throw Error('ROSES_S2_FIRST_REQUIRED');
  if(action&&(secondUncertain||!access(second)||action.kind!=='start'&&(second?.status!=='ready'||second.completed)))throw Error('ROSES_S2_CONTINUATION_BLOCKED');
  lock.current=true;setBusy(true);setSecondError(false);
  try{if(!action){await refreshSecond(finished);return;}const v=validateSecond(await rosesSeason2ContinuationRequest(initData,action),finished.current);if(v.status!=='ready'||(action.kind!=='start'&&v.revision!==action.revision+1))throw Error('ROSES_S2_CONTINUATION_INVALID_REVISION');if(mounted.current){updateSecond(v);if(open)enter('continuation',v);}}
  catch{if(action)try{await refreshSecond(finished);}catch{if(mounted.current)setSecondUncertain(true);}else if(mounted.current)setSecondUncertain(true);if(mounted.current)setSecondError(true);if(action)throw Error('ROSES_S2_CONTINUATION_SAVE_UNCERTAIN');}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 async function performThird(action?:RosesS2Episode3Action,open=false){
  if(lock.current)return;if(!third||!finishedSecond)throw Error('ROSES_S2_SECOND_REQUIRED');
  if(action&&(thirdUncertain||!thirdAccessible||action.kind!=='start'&&(thirdSnapshot?.status!=='ready'||thirdSnapshot.completed)))throw Error('ROSES_S2_EPISODE3_BLOCKED');
  lock.current=true;setBusy(true);setThirdError(false);
  try{if(!action){await refreshThird(finishedSecond);return;}const v=validateThird(await rosesSeason2Episode3Request(initData,action),finishedSecond.current);if(v.status!=='ready'||(action.kind!=='start'&&v.revision!==action.revision+1))throw Error('ROSES_E3_INVALID_REVISION');if(mounted.current){setThird(v);setThirdUncertain(false);if(open)enter('episode3',v);}}
  catch{if(action)try{await refreshThird(finishedSecond);}catch{if(mounted.current)setThirdUncertain(true);}else if(mounted.current)setThirdUncertain(true);if(mounted.current)setThirdError(true);if(action)throw Error('ROSES_S2_EPISODE3_SAVE_UNCERTAIN');}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 async function refreshOwnership():Promise<boolean>{
  if(!finished)return false;setSecondError(false);
  try{const result=await refreshSecond(finished);if(access(result.snapshot))return true;if(result.payment?.season1Owned)throw Error('ROSES_S2_CONTINUATION_PENDING');return false;}
  catch(e){if(mounted.current)setSecondError(true);throw e;}
 }
 function launchFirst(){if(first?.status==='eligible')void performFirst({kind:'start'},true).catch(()=>undefined);else if(first?.status==='ready'&&!firstUncertain)enter('premiere',first);}
 async function launchSecond(){if(!firstCompleted||secondUncertain)return;if(second?.status==='eligible')await performSecond({kind:'start'},true);else if(second?.status==='ready')enter('continuation',second);else if(purchasable)setMode('paywall');}
 async function launchThird(){if(!thirdAccessible||thirdUncertain)return;if(thirdSnapshot?.status==='eligible')await performThird({kind:'start'},true);else if(thirdSnapshot?.status==='ready')enter('episode3',thirdSnapshot);}
 function exit(){setMode(null);}
 const saveError=(retry:()=>void)=><aside className="lumi-save-error" role="alert">{tr('Не удалось сохранить.')}<button type="button" onClick={retry}>{tr('Повторить')}</button></aside>;
 if(mode==='replay-premiere'&&finished)return <RereadScreen story={runtime(premiere)} canonical={progressFromDto(finished.current,premiere)} origin={progressFromDto(finished.origin,premiere)} onExit={exit}/>;
 if(mode==='replay-continuation'&&finished&&second?.status==='ready'&&second.completed&&!secondUncertain)return <RereadScreen story={runtime(continuation)} canonical={progressFromDto(second.current,continuation)} origin={progressFromDto(second.origin,continuation)} onExit={exit}/>;
 if(mode==='replay-episode3'&&third&&finishedSecond&&thirdSnapshot?.status==='ready'&&thirdSnapshot.completed&&!thirdUncertain)return <RereadScreen story={runtime(third)} canonical={progressFromDto(thirdSnapshot.current,third)} origin={progressFromDto(thirdSnapshot.origin,third)} onExit={exit}/>;
 if(mode==='premiere'&&first?.status==='ready'){
  const p=progressFromDto(first.current,premiere);
  return <div data-reader-season="season-2" data-reader-episode={premiere.id}><StoryScreen storyId={STORY} seasonId={SEASON} episode={premiere} sceneId={p.sceneId} state={p.storyState} disabled={busy||firstUncertain} onChoose={id=>performFirst({kind:'choose',choiceId:id,revision:first.revision})} onAdvance={()=>performFirst({kind:'advance',revision:first.revision})} onMenu={exit} onOpenLibrary={onOpenLibrary} analytics nextEpisode={continuationText} onNextEpisode={launchSecond} season1Owned={secondAccessible} seasonSaleAvailable={purchasable} season1PriceStars={purchasable?quote!.priceStars:0} onRefreshOwnership={refreshOwnership}/>{firstError&&saveError(()=>void performFirst())}{secondError&&<aside className="lumi-save-error" role="alert">{tr('Не удалось загрузить историю.')}<button type="button" onClick={()=>void performSecond()}>{tr('Повторить')}</button></aside>}</div>;
 }
 if(mode==='continuation'&&finished&&second?.status==='ready'){
  const p=progressFromDto(second.current,continuation);
  return <div data-reader-season="season-2" data-reader-episode={continuation.id}><StoryScreen storyId={STORY} seasonId={SEASON} episode={continuation} sceneId={p.sceneId} state={p.storyState} disabled={busy||secondUncertain} onChoose={id=>performSecond({kind:'choose',choiceId:id,revision:second.revision})} onAdvance={()=>performSecond({kind:'advance',revision:second.revision})} onMenu={exit} onOpenLibrary={onOpenLibrary} season1Owned analytics nextEpisode={thirdAccessible?thirdText:undefined} onNextEpisode={thirdAccessible?launchThird:undefined}/>{secondError&&saveError(()=>void performSecond())}</div>;
 }
 if(mode==='episode3'&&third&&finishedSecond&&thirdSnapshot?.status==='ready'){
  const p=progressFromDto(thirdSnapshot.current,third);
  return <div data-reader-season="season-2" data-reader-episode={third.id}><StoryScreen storyId={STORY} seasonId={SEASON} episode={third} sceneId={p.sceneId} state={p.storyState} disabled={busy||thirdUncertain} onChoose={id=>performThird({kind:'choose',choiceId:id,revision:thirdSnapshot.revision})} onAdvance={()=>performThird({kind:'advance',revision:thirdSnapshot.revision})} onMenu={exit} onOpenLibrary={onOpenLibrary} season1Owned analytics/>{thirdError&&saveError(()=>void performThird())}</div>;
 }
 if(mode==='paywall'&&finished&&purchasable)return <PrototypePaywall storyId={STORY} seasonId={SEASON} episodeId={premiere.id} sceneId={finished.current.sceneId} episodeNumber={1} nextEpisodeTitle={continuationText.title} imageSrc={publicAsset('assets/house-of-black-roses/season-2/ep1/ash-rose.webp')} priceStars={quote!.priceStars} onPurchased={async()=>{if(!await refreshOwnership())throw Error('ROSES_S2_CONTINUATION_PENDING');exit();}} onMenu={exit}/>;
 const firstState=firstCompleted?'completed':first?.status==='ready'?'current':first?.status==='eligible'?'available':'locked';
 const secondState=secondCompleted?'completed':firstCompleted&&second?.status==='ready'?'current':secondAccessible?'available':purchasable?'paid':'locked';
 const secondLabel=secondCompleted?tr('Завершён'):secondState==='current'?tr('Текущий эпизод'):secondAccessible?tr('Доступно'):purchasable?tr('Купить за {0} ⭐',quote!.priceStars):!firstCompleted?tr('После Эпизода {0}',1):tr('Покупка скоро');
 const thirdState=thirdCompleted?'completed':thirdAccessible&&thirdSnapshot?.status==='ready'?'current':thirdAccessible?'available':'locked';
 const thirdLabel=thirdCompleted?tr('Завершён'):thirdState==='current'?tr('Текущий эпизод'):thirdAccessible?tr('Доступно'):!secondCompleted?tr('После Эпизода {0}',2):tr('Проверить доступ');
 const firstAvailable=first?.status==='ready'||first?.status==='eligible',secondAvailable=secondAccessible||purchasable;
 function rowAction(enabled:boolean,uncertain:boolean,callback:()=>void){return {role:enabled?'button':undefined,tabIndex:enabled?0:undefined,'aria-disabled':enabled?busy||uncertain:undefined,onClick:()=>{if(enabled&&!busy&&!uncertain)callback();},onKeyDown:(e:React.KeyboardEvent)=>{if(enabled&&!busy&&!uncertain&&(e.key==='Enter'||e.key===' ')){e.preventDefault();callback();}}};}
 return <main className="lumi-season lumi-season2" data-story-id={STORY} data-season-id={SEASON}><header className="lumi-topbar lumi-season__topbar"><button className="lumi-icon-button" type="button" onClick={onBack} aria-label={tr('Назад')}>‹</button><strong>LUMI</strong><span>{tr('Сезон 2')}</span></header>
 <section className="lumi-season__hero"><nav className="lumi-season-tabs" aria-label={tr('Выбор сезона')}><button type="button" aria-pressed="false" onClick={onBack}>{tr('Сезон 1')}</button><button type="button" aria-pressed="true" disabled>{tr('Сезон 2')}</button></nav>
 <div className="lumi-season__feature"><img className="lumi-season__cover" alt="" src={publicAsset('assets/house-of-black-roses/season-2/ep1/ash-rose.webp')}/><div className="lumi-season__identity"><p className="lumi-eyebrow">{tr('Сезон 2')}</p><h1 aria-label={rating?tr('Дом чёрных роз'):undefined} aria-describedby={rating?'lumi-roses-s2-rating':undefined}>{tr('Дом чёрных роз')} {rating&&<span id="lumi-roses-s2-rating" className="lumi-content-rating" aria-label={`${tr('Возрастная категория')} ${rating}`}>{rating}</span>}</h1><p className="lumi-season__genre">{secondCompleted&&thirdText?thirdText.title:firstCompleted?continuationText.title:title}</p><p className="lumi-season__meta">{tr('Эпизод 1 — бесплатно')}</p></div></div><p className="lumi-season__description">{tr('История продолжается с проверенного финала первого сезона. Его прогресс и покупки не меняются.')}</p>
 {!first&&!firstError&&<p role="status">{tr('Загружаем историю…')}</p>}{first?.status==='blocked'&&<p role="status">{tr('Сначала нужен подтверждённый завершённый финал первого сезона.')}</p>}
 {!firstCompleted&&firstAvailable&&<button className="lumi-primary lumi-season__play" type="button" disabled={busy||firstUncertain} onClick={launchFirst}>{first?.status==='ready'?tr('Продолжить'):tr('Начать')} →</button>}
 {firstCompleted&&!second&&!secondError&&<p role="status">{tr('Загружаем историю…')}</p>}
 {firstCompleted&&secondAvailable&&!thirdAccessible&&<button className="lumi-primary lumi-season__play" type="button" disabled={busy||secondUncertain} onClick={()=>void launchSecond().catch(()=>undefined)}>{secondCompleted?tr('Открыть финал'):second?.status==='ready'?tr('Продолжить'):purchasable?tr('Купить за {0} ⭐',quote!.priceStars):tr('Начать')} →</button>}
 {thirdAccessible&&<button className="lumi-primary lumi-season__play" type="button" disabled={busy||thirdUncertain} onClick={()=>void launchThird().catch(()=>undefined)}>{thirdCompleted?tr('Открыть финал'):thirdSnapshot?.status==='ready'?tr('Продолжить'):tr('Начать')} →</button>}
 {third&&secondCompleted&&thirdError&&<div role="alert"><p>{tr('Не удалось загрузить историю.')}</p><button className="lumi-reread-action" type="button" disabled={busy} onClick={()=>void performThird()}>{tr('Проверить доступ')}</button></div>}
 {firstCompleted&&second?.status==='blocked'&&!purchasable&&<p role="status">{tr('Покупка продолжения пока недоступна')}</p>}
 {firstError&&<div role="alert"><p>{tr('Не удалось загрузить историю.')}</p><button className="lumi-reread-action" type="button" disabled={busy} onClick={()=>void performFirst()}>{tr('Повторить')}</button></div>}
 {firstCompleted&&(secondError||second?.status==='blocked'&&!purchasable)&&<div role={secondError?'alert':undefined}>{secondError&&<p>{tr('Не удалось загрузить историю.')}</p>}<button className="lumi-reread-action" type="button" disabled={busy} onClick={()=>void performSecond()}>{tr('Проверить доступ')}</button></div>}</section>
 <section className="lumi-episodes" aria-label={tr('Эпизоды сезона')}><header className="lumi-episodes__heading"><div><p className="lumi-eyebrow">{tr('Сезон 2')}</p><h2>{tr('Эпизоды')}</h2></div><p>{tr('{0} из {1} прочитано',Number(firstCompleted)+Number(!!secondCompleted)+Number(!!thirdCompleted),third?3:2)}</p></header>
 <div className="lumi-episodes__progress" aria-hidden="true"><span data-completed={firstCompleted}/><span data-completed={!!secondCompleted}/>{third&&<span data-completed={!!thirdCompleted}/>}</div>
 <article className={`lumi-episode${firstAvailable?'':' lumi-episode--locked'}`} data-episode-id={premiere.id} data-state={firstState} {...rowAction(firstAvailable,firstUncertain,launchFirst)} aria-label={firstAvailable?tr('Эпизод {0}: {1}. {2}',1,title,firstCompleted?tr('Открыть финал'):tr('Продолжить')):undefined}><span className="lumi-episode__number">01</span><div><strong>{title}</strong><small>{firstCompleted?tr('Завершён'):first?.status==='ready'?tr('Текущий эпизод'):firstAvailable?tr('Бесплатно'):tr('После завершения первого сезона')}</small></div><span aria-hidden="true">{firstAvailable?(firstCompleted?'✓':'›'):'⌑'}</span></article>
 {firstCompleted&&<button className="lumi-reread-action" type="button" disabled={busy||firstUncertain} onClick={()=>setMode('replay-premiere')}>{tr('Перечитать — Эпизод {0}',1)} ↻</button>}
 <article className={`lumi-episode${secondAvailable?'':' lumi-episode--locked'}`} data-episode-id={continuation.id} data-state={secondState} {...rowAction(secondAvailable,secondUncertain,()=>void launchSecond().catch(()=>undefined))} aria-label={secondAvailable?tr('Эпизод {0}: {1}. {2}',2,continuationText.title,secondLabel):undefined}><span className="lumi-episode__number">02</span><div><strong>{continuationText.title}</strong><small>{secondLabel}</small></div><span aria-hidden="true">{secondAvailable?(secondCompleted?'✓':'›'):'⌑'}</span></article>
 {secondCompleted&&secondAccessible&&<button className="lumi-reread-action" type="button" disabled={busy||secondUncertain} onClick={()=>setMode('replay-continuation')}>{tr('Перечитать — Эпизод {0}',2)} ↻</button>}
 {third&&thirdText&&<article className={`lumi-episode${thirdAccessible?'':' lumi-episode--locked'}`} data-episode-id={third.id} data-state={thirdState} {...rowAction(thirdAccessible,thirdUncertain,()=>void launchThird().catch(()=>undefined))} aria-label={thirdAccessible?tr('Эпизод {0}: {1}. {2}',3,thirdText.title,thirdLabel):undefined}><span className="lumi-episode__number">03</span><div><strong>{thirdText.title}</strong><small>{thirdLabel}</small></div><span aria-hidden="true">{thirdAccessible?(thirdCompleted?'✓':'›'):'⌑'}</span></article>}
 {thirdCompleted&&thirdAccessible&&<button className="lumi-reread-action" type="button" disabled={busy||thirdUncertain} onClick={()=>setMode('replay-episode3')}>{tr('Перечитать — Эпизод {0}',3)} ↻</button>}
 <UpcomingSeasonEpisodes storyId={STORY} published={third?3:2}/></section></main>;
}
