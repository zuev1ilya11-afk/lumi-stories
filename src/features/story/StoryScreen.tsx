import {useLastRead} from '../shell/libraryState';
import {tr,useLanguage} from '../../i18n/language';
import {episodeTextVariant} from '../../i18n/episodeVariants';
import { useEffect, useMemo, useRef, useState } from 'react';
import { trackEvent } from '../../analytics/events';
import { readInterfacePreference } from '../../interfacePreferences';
import { getStoryCatalogEntry } from '../../story/catalog';
import { getAvailableChoices, getScene, resolveNextScene } from '../../story/engine';
import { getEpisodeNumber } from '../../story/episodes';
import type { Episode, Scene, StoryState } from '../../story/schema';
import { SoaChatScreen, type ChatTimelineEvent } from '../messages/SoaChatScreen';
import { PrototypePaywall } from '../paywall/PrototypePaywall';
import { StoryShareControl } from '../shell/StoryShareControl';
import {Season2Gate} from '../shell/Season2Gate';
import { ChapterSubscription } from './ChapterSubscription';
import { ChoiceList } from './ChoiceList';
import { CinematicStage } from './CinematicStage';
import { DialogueBox, followOverflow } from './DialogueBox';
import { getSceneBeats, getScenePresentation, getEvidenceCue, nearbyAssets, sceneAsset } from './presentation';
import { useBeatPlayback } from './useBeatPlayback';
import { useReducedMotion } from './useReducedMotion';
import { useReaderAudio } from '../audio/useReaderAudio';
import { SoundControl } from '../audio/SoundControl';
import { cueForScene,correctVisualWeather } from '../audio/sceneAudio';
import {getAudioPrefs} from '../audio/audioPrefs';
import type {AudioMixer} from '../audio/AudioMixer';

type Props = {
  storyId?: string;
  seasonId?: string;
  episode: Episode;
  sceneId: string;
  state: StoryState;
  onChoose(choiceId: string): Promise<void> | void;
  onAdvance(): Promise<void> | void;
  onMenu?(): void;
  onOpenLibrary?(): void;
  season2InitData?:string;
  onOpenSeason2?():void;
  nextEpisode?: Episode;
  onNextEpisode?(): Promise<void> | void;
  disabled?: boolean;
  analytics?: boolean;
  replay?: boolean;
  replayChoiceId?: string;
  replayLimited?: boolean;
  season1Owned?: boolean;
  season1PriceStars?: number;
  seasonSaleAvailable?:boolean;
  onRefreshOwnership?(): Promise<boolean>;
};

// Measure the title and the safe inset as one box. React 19 cleans up the ref.
function followReaderHeader(header: HTMLElement | null) {
  const stage = header?.parentElement;
  if (!header || !stage) return;
  const sync = () => {
    // The topbar normally has 14px of padding above the controls.
    const inset = parseFloat(getComputedStyle(header).paddingTop) > 14;
    stage.toggleAttribute('data-inset-header', inset);
    stage.style.setProperty('--reader-head', (header.offsetHeight + 8) + 'px');
  };
  sync();
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync);
  observer?.observe(header, { box: 'border-box' });
  return () => {
    observer?.disconnect();
    stage.style.removeProperty('--reader-head');
    stage.removeAttribute('data-inset-header');
  };
}

// Only the three authored restore-context guards of White Noise S2E2. Not general terminal logic.
function isContextHold(episode: Episode, scene: Scene) {
  return scene.kind === 'narrative' && (
    episode.id === 'white-noise-s2-e2' && ['wn_s2e2_context_hold','wn_s2e2_context_hold_friday','wn_s2e2_context_hold_contact'].includes(scene.id)
  );
}

export function StoryScreen(props: Props) {
  useLastRead(props.storyId,props.seasonId,props.episode.id,props.sceneId,props.replay);
  const audio=useReaderAudio();
  const scene = getScene(props.episode, props.sceneId);
  const language=useLanguage();
  const variant=useMemo(()=>episodeTextVariant(props.episode,language),[props.episode,language]);
  const viewScene=getScene(variant.episode,scene.id);
  const [autoReading, setAutoReading] = useState(false);
  const contextHold = isContextHold(props.episode,scene);
  useEffect(() => { if (contextHold) setAutoReading(false); }, [contextHold]);
  const chatHistory = useRef<ChatTimelineEvent[]>([]);
  const previous = useRef<string | undefined>(undefined);
  const previousArt = previous.current;

  return <ScenePlayer audio={audio} key={`${props.episode.id}:${scene.id}:${variant.language}`} {...props} scene={scene} viewScene={viewScene} viewEpisode={variant.episode} variantStatus={variant.status} previous={previousArt} onArt={src => { previous.current = src; }} chatHistory={chatHistory.current} onHistory={messages => { chatHistory.current = messages; }} autoReading={autoReading && !contextHold} onToggleAuto={() => { if (!contextHold) setAutoReading(value => !value); }} />;
}

// These three decisions occupy their own node. Restore the preceding still
// from the canonical branch on both direct entry and resume.
function decisionStill(episode: Episode, scene: Scene, state: StoryState) {
  if (episode.id !== 'white-noise-s1-e4' || scene.presentation?.cg !== 'none'
    || scene.background || !scene.choices?.length) return;
  let source: string | null;
  if (scene.id === 'wn4_choice12') {
    source = 'wn4_amount';
  } else {
    if (scene.id !== 'wn4_choice13' && scene.id !== 'wn4_choice14') return;
    if (!['A', 'B', 'C'].includes(String(state.flags.wn_c11))) return;
    if (scene.id === 'wn4_choice14' && !['A', 'B'].includes(String(state.flags.wn_c13))) return;
    const fork = scene.id === 'wn4_choice13' ? 'wn4_prior_record' : 'wn4_angelina';
    source = resolveNextScene(getScene(episode, fork), state);
  }
  if (!source) return;
  const prior = getScene(episode, source);
  if (resolveNextScene(prior, state) !== scene.id) return;
  return getScenePresentation(prior, getSceneBeats(prior).at(-1)).cg;
}

function ScenePlayer({ storyId = 'last-online', seasonId = 'season-1', episode, scene, viewScene, viewEpisode, variantStatus, state, onChoose, onAdvance, onMenu, onOpenLibrary, season2InitData, onOpenSeason2, nextEpisode, onNextEpisode, disabled = false, analytics = false, replay = false, replayChoiceId, replayLimited = false, season1Owned = false, season1PriceStars = 149, seasonSaleAvailable=true, onRefreshOwnership, previous, onArt, chatHistory, onHistory, autoReading, onToggleAuto, audio }: Props & { audio:AudioMixer; autoReading: boolean; onToggleAuto(): void; scene: Scene; viewScene: Scene; viewEpisode: Episode; variantStatus: "original"|"reviewed"|"preview"|"fallback"; previous?: string; onArt(src?: string): void; chatHistory: ChatTimelineEvent[]; onHistory(messages: ChatTimelineEvent[]): void }) {
  const systemReduced = useReducedMotion();
  const readingControls = getStoryCatalogEntry(storyId).available;
  const contextHold = isContextHold(episode,scene);
  const reduced = systemReduced || (readingControls && !readInterfacePreference('motion'));
  const playback = useBeatPlayback(getSceneBeats(viewScene), reduced);
  const p = getScenePresentation(viewScene, playback.beat);
  const still = !p.cg && !playback.beat.background ? decisionStill(episode, scene, state) : undefined;
  if (still) p.cg = still;
  const choices = getAvailableChoices(scene, state).map(c=>viewScene.choices?.find(x=>x.id===c.id)??c);
  const [offer, setOffer] = useState(false);
  const [purchased, setPurchased] = useState(false);
  const [chatNotification,setChatNotification]=useState<number|null>(null);
  const audioCue=cueForScene(storyId,scene,getScenePresentation(scene,getSceneBeats(scene)[playback.index]),playback.index);
  // A scripted notification in a message scene is synchronized to the actual
  // new incoming bubble, not the unrelated narrative typewriter clock.
  const chatHasNotification=scene.kind==='message'&&getSceneBeats(scene).some((beat,i)=>cueForScene(storyId,scene,getScenePresentation(scene,beat),i).effect==='phone');
  if(scene.kind==='message'){
    if(audioCue.effect==='phone'||audioCue.effect==='typing'){delete audioCue.effect;delete audioCue.effectBeat;}
    if(chatHasNotification&&chatNotification!==null){audioCue.effect='phone';audioCue.effectBeat=chatNotification;audioCue.focus=true;}
  }
  useEffect(()=>{audio.setCue(offer?undefined:audioCue,`${episode.id}:${scene.id}`);},[audio,offer,episode.id,scene.id,playback.index,audioCue.music,audioCue.ambient,audioCue.effect,audioCue.effectBeat,audioCue.focus]);
  const art = sceneAsset(p.cg ?? playback.beat.background ?? scene.background);
  useEffect(() => { onArt(art); }, [art, onArt]);
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<string>();
  const assets = nearbyAssets(episode, scene, playback.index).join('\n');
  useEffect(() => { if (offer && analytics) void trackEvent('episode_finished', { episodeId: episode.id, sceneId: scene.id }); }, [offer, analytics, episode.id, scene.id]);
  useEffect(() => { assets.split('\n').filter(Boolean).forEach(src => { const image = new Image(); image.src = src; }); }, [assets]);
  useEffect(() => {
    if (!p.haptic || reduced || !readInterfacePreference('haptics')) return;
    try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(p.haptic); } catch { /* Unsupported Telegram client. */ }
  }, [p.haptic, reduced]);
  async function run(action: () => Promise<void> | void, choiceId?: string) {
    if (lock.current || disabled || (replay&&choiceId!==undefined&&choiceId!==replayChoiceId)) return;
    lock.current = true; setPending(true); setError(false); setSelected(choiceId);
    try { await action(); } catch { setError(true); }
    finally { lock.current = false; setPending(false); }
  }
  function tap() {
    if (lock.current || disabled) return;
    if (playback.tap() && choices.length === 0) {
      if (contextHold) return; // A guard cannot advance, complete, or exit by tapping image/text.
      if (scene.kind === 'terminal') setOffer(true);
      else void run(onAdvance);
    }
  }
  const tapRef = useRef(tap);
  tapRef.current = tap;
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  const autoAdvancedBeat = useRef(-1);
  useEffect(() => {
    if (contextHold || !readingControls || !autoReading || !visible || disabled || pending || error || offer || scene.kind === 'message' || scene.kind === 'terminal' || !playback.complete || (playback.final && choices.length > 0) || autoAdvancedBeat.current === playback.index) return;
    // Read the whole revealed line before advancing. Never choose, purchase or rewind.
    const delay = Math.max(1800, Math.min(5600, 1000 + playback.beat.text.length * 22));
    const timer = window.setTimeout(() => {
      if (document.visibilityState === 'hidden' || lock.current) return;
      autoAdvancedBeat.current = playback.index;
      tapRef.current();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [contextHold, readingControls, autoReading, visible, disabled, pending, error, offer, scene.kind, playback.complete, playback.final, playback.index, playback.beat.text, choices.length]);
  const entitlement = season1Owned || purchased;
  const episodeNumber = getEpisodeNumber(episode.id);
  const catalogNext=seasonId==='season-1'?getStoryCatalogEntry(storyId).episodes.find(entry=>Number(entry.number)===episodeNumber+1):undefined;
  const seasonComplete = seasonId==='season-1' && !nextEpisode && episodeNumber >= getStoryCatalogEntry(storyId).episodes.length;
  if(offer&&!replay&&nextEpisode&&onNextEpisode&&!entitlement&&(!seasonSaleAvailable||season1PriceStars===0)){
    return <section className="lumi-paywall" aria-label={tr("Продолжение сезона")}>{art&&<img src={art} alt={tr("Финал эпизода")}/>}<div className="lumi-paywall__body"><p className="lumi-eyebrow">{tr("Эпизод {0} завершён",episodeNumber)}</p><h2>{tr("Покупка продолжения пока недоступна")}</h2><p>{tr("Прогресс сохранён. Продолжение можно будет открыть после покупки сезона.")}</p>{onRefreshOwnership&&<button className="lumi-primary" type="button" disabled={pending} onClick={()=>void run(async()=>{if(await onRefreshOwnership())setPurchased(true);})}>{tr("Проверить доступ")}</button>}{onMenu&&<button className="lumi-primary" type="button" onClick={onMenu}>{tr("К сезону")}</button>}</div></section>;
  }
  if (offer && !replay && nextEpisode && onNextEpisode && !entitlement) {
    return <PrototypePaywall
      storyId={storyId}
      seasonId={seasonId}
      episodeId={episode.id}
      sceneId={scene.id}
      episodeNumber={episodeNumber}
      nextEpisodeTitle={tr(nextEpisode.title)}
      imageSrc={art}
      priceStars={season1PriceStars}
      onPurchased={async () => {
        const confirmed = onRefreshOwnership ? await onRefreshOwnership() : true;
        if (confirmed) setPurchased(true);
      }}
      onMenu={onMenu}
    />;
  }
  const endingLabels: Record<string,string> = {ep5_end_junho:tr("Музыка без страха"),ep5_end_taeyun:tr("Право на будущее"),ep5_end_self:tr("Своя история"),gothic_ep5_end_self:tr("Своя жизнь"),gothic_ep5_end_adrian:tr("Свобода Адриана"),gothic_ep5_end_lucian:tr("За воротами"),gothic_ep5_end_house:tr("Хозяйка Рейвенхолла")};
  const endingLabel = seasonComplete ? endingLabels[scene.id] : undefined;
  const endingArt = storyId === 'house-of-black-roses' && endingLabel ? sceneAsset(scene.presentation?.cg) ?? art : art;
  if (offer && replay) return <section className="lumi-paywall" data-story-id={storyId} data-replay="true" data-calm={reduced} aria-label={tr("Перечитывание")}>
    {endingArt ? <img src={endingArt} alt={tr("Финал эпизода")} /> : null}
    <div className="lumi-paywall__body">
      <p className="lumi-eyebrow">{tr("Перечитывание · Эпизод {0}",episodeNumber)}</p>
      <h2>{nextEpisode ? tr("Эпизод перечитан") : tr("Перечитывание завершено")}</h2>
      <p>{tr("Основной прогресс и прежние решения сохранены.")}</p>
      {replayLimited&&!nextEpisode&&<p>{tr("Подтверждённые главы перечитаны. Остальные решения не удалось восстановить.")}</p>}
      {nextEpisode && onNextEpisode && <button className="lumi-primary" type="button" disabled={pending} onClick={() => void run(onNextEpisode)}>{tr("Перечитать — Эпизод {0}",episodeNumber+1)}</button>}
      {onMenu && <button className="lumi-primary" type="button" onClick={onMenu}>{tr("К основному сюжету")}</button>}
      {error && <p role="alert">{tr("Не удалось продолжить. Попробуйте ещё раз.")}</p>}
    </div>
  </section>;
  if (offer) return <section className="lumi-paywall" data-story-id={storyId} data-calm={reduced} data-ending={Boolean(endingLabel)} data-chapter-ending={!nextEpisode} aria-label={tr("Продолжение сезона")}>
    {endingArt ? <img src={endingArt} alt={tr("Финал эпизода")} /> : null}
    <div className="lumi-paywall__body">
      <p className="lumi-eyebrow">{tr("Эпизод {0} завершён",episodeNumber)}</p>
      <h2>{nextEpisode ? (readingControls && episodeNumber === 4 ? tr("Впереди финальная глава") : readingControls && episodeNumber > 1 ? tr("История продолжается") : tr("История только начинается")) : seasonComplete ? tr("Сезон 1 завершён") : tr("Эпизод {0} в разработке",episodeNumber+1)}</h2>
      {nextEpisode && onNextEpisode ? <>
        <p>{tr(nextEpisode.title)}</p>
        <button className="lumi-primary" type="button" disabled={pending || disabled} onClick={() => void run(onNextEpisode)}>{tr("Продолжить — Эпизод {0}",episodeNumber+1)}</button>
      </> : <>{endingLabel ? <p className="lumi-ending-title">{tr("Твой финал: {0}",endingLabel)}</p> : null}<p>{seasonComplete ? tr("Финал сезона сохранён.") : tr("Продолжение истории появится позже.")}</p></>}
      {!nextEpisode && <div className="lumi-chapter-ending">
        {catalogNext && <div className="lumi-chapter-ending__teaser"><small>{tr("Следующая глава")}</small><strong>{tr(catalogNext.title)}</strong></div>}
        {seasonComplete&&season2InitData&&onOpenSeason2?
          <Season2Gate storyId={storyId} initData={season2InitData} onOpen={onOpenSeason2} variant="finale" fallback={onOpenLibrary&&<button className="lumi-primary" type="button" onClick={onOpenLibrary}>{tr("Выбрать другую историю")} <span aria-hidden="true">→</span></button>}/>:
          onOpenLibrary&&<button className="lumi-primary" type="button" onClick={onOpenLibrary}>{tr("Выбрать другую историю")} <span aria-hidden="true">→</span></button>}
        <ChapterSubscription storyId={storyId}/>
        <StoryShareControl storyId={storyId} />
      </div>}
      {onMenu ? <button className="lumi-primary" type="button" onClick={onMenu}>{tr("К сезону")}</button> : null}
      {error && !disabled ? <p role="alert">{tr("Не удалось продолжить. Попробуйте ещё раз.")}</p> : null}
    </div>
  </section>;
  if (scene.kind === 'message') return <main className="lumi-chat-stage" data-scene-id={scene.id} data-motion="phone" data-calm={reduced} data-translation={variantStatus} data-replay={replay}>
    <div className="lumi-chat-stage__wallpaper" aria-hidden="true" />
    {variantStatus==="preview" && <div className="lumi-translation-preview">{tr("Черновой перевод · предпросмотр")}</div>}
    <SoaChatScreen scene={viewScene} availableChoices={choices} onChoose={id => run(() => onChoose(id), id)} onAdvance={() => run(onAdvance)} disabled={pending || disabled} onMenu={onMenu} history={chatHistory} onHistory={onHistory} dateLabel={episodeNumber > 1 ? tr("Сегодня") : undefined} calm={reduced} replay={replay} canonicalChoiceId={replay?replayChoiceId??null:undefined} soundControl={<SoundControl mixer={audio}/>} onTypingChange={value=>audio.setTyping(value)} onIncomingReveal={index=>{if(chatHasNotification&&getAudioPrefs().enabled)setChatNotification(previous=>previous??index);}} />
    {error && !disabled ? <p role="alert">{tr("Не удалось продолжить. Попробуйте ещё раз.")}</p> : null}
  </main>;
  const readyChoices = playback.final && playback.complete ? choices : [];
  const evidenceCue = storyId === 'last-online' && playback.complete ? getEvidenceCue(scene, getSceneBeats(scene)[playback.index]) : undefined;
  return <main className={`lumi-story lumi-story--${p.mode}`} data-testid="story-stage" data-story-id={storyId} data-scene-id={scene.id} data-beat-index={playback.index} data-beat-count={getSceneBeats(scene).length}
    data-decision-still={still ? true : undefined} data-calm={reduced} data-translation={variantStatus} data-replay={replay} data-presentation={p.mode} data-motion={p.motion} data-camera={p.camera} data-transition={p.transition}>
    <CinematicStage scene={scene} beat={playback.beat} beatIndex={playback.index} presentation={correctVisualWeather(p,audioCue.ambient)} previous={previous} holdMotion={readyChoices.length>0} episodeId={episode.id} calm={reduced} />
    <header ref={followReaderHeader} className="lumi-story__topbar"><div><small>{replay ? tr("Перечитывание") : 'LUMI'} · {p.location ?? tr("История")}</small><strong>{tr(viewEpisode.title)}</strong></div><div className="lumi-story__actions"><SoundControl mixer={audio}/>{readingControls && !contextHold && scene.kind !== 'terminal' ? <button className="lumi-auto-reading" type="button" aria-label={tr("Автопродолжение")} aria-pressed={autoReading} onClick={onToggleAuto}>{tr("Авто")}</button> : null}<button className="lumi-icon-button" type="button" onClick={onMenu} aria-label={replay ? tr("Выйти из перечитывания") : tr("Меню")} title={replay ? tr("Выйти из перечитывания") : tr("К эпизодам")}>‹</button></div></header>
    <button className="lumi-stage-tap" type="button" aria-label={tr("Продолжить сцену")} disabled={pending || disabled || readyChoices.length > 0} onClick={event => { if (event.detail < 2) tap(); }} tabIndex={-1} />
    <div className="lumi-story__content" key={readyChoices.length ? scene.id + ":" + playback.index : "reading"} ref={readyChoices.length ? followOverflow : undefined} tabIndex={readyChoices.length ? 0 : undefined}>
      {variantStatus==="preview" && <div className="lumi-translation-preview">{tr("Черновой перевод · предпросмотр")}</div>}
      {evidenceCue ? <div className="lumi-evidence-cue" key={`${scene.id}:${playback.index}`} aria-hidden="true"><strong>{evidenceCue.time}</strong><span>{tr(evidenceCue.label)}</span></div> : null}
      <DialogueBox beat={playback.beat} visibleText={playback.visibleText} complete={playback.complete} index={playback.index} total={getSceneBeats(scene).length}
        canTap={readyChoices.length === 0} disabled={pending || disabled} onTap={tap}
        completedExit={contextHold && playback.final && playback.complete ? { label: tr("К эпизодам"), disabled: !onMenu, onExit: () => { if (onMenu) void run(onMenu); } } : undefined}>
        <ChoiceList choices={readyChoices} disabled={pending || disabled} selected={selected} canonicalChoiceId={replay?replayChoiceId??null:undefined} onChoose={id => run(() => onChoose(id), id)} />
      </DialogueBox>
      {error && !disabled ? <p role="alert">{tr("Не удалось продолжить. Попробуйте ещё раз.")}</p> : null}
    </div>
  </main>;
}
