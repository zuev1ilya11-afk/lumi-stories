import {useId,useState,type ReactNode} from 'react';
import {tr} from '../../i18n/language';
import {STORY_CATALOG} from '../../story/catalog';
import type {AdminAnalyticsReport} from '../../api/types';

type Range='today'|'total';
type EpisodeStat=AdminAnalyticsReport['episodes'][number];
type StoryGroup={id:string;title:string;episodes:EpisodeStat[]};

const n=(value:number)=>value.toLocaleString('ru-RU');
const episodeParts=(id:string)=>id.match(/^(.+)-s(\d+)-e(\d+)$/);
const storyIdFor=(id:string)=>episodeParts(id)?.[1]??id;
const counts=(episode:EpisodeStat,range:Range)=>range==='today'
  ? {started:episode.todayStarted,finished:episode.todayFinished}
  : {started:episode.started,finished:episode.finished};

function groupStories(report:AdminAnalyticsReport): StoryGroup[] {
  const groups=new Map(STORY_CATALOG.map(story=>[story.id,{id:story.id,title:story.title,episodes:[] as EpisodeStat[]}]));
  const get=(id:string)=>{
    const existing=groups.get(id);
    if(existing)return existing;
    // Keep an episode from a newer server report visible even if this client
    // has not yet received that story's catalogue metadata.
    const group={id,title:id,episodes:[] as EpisodeStat[]};
    groups.set(id,group);return group;
  };
  for(const episode of report.episodes)get(storyIdFor(episode.episodeId)).episodes.push(episode);
  for(const reader of report.readers)for(const id of [...reader.started,...reader.finished])get(storyIdFor(id));
  return [...groups.values()];
}

function episodeName(id:string):string {
  const parts=episodeParts(id);
  if(!parts)return id;
  return (parts[2]==='1'?'':tr('Сезон {0}',parts[2])+' · ')+tr('Глава {0}',parts[3]);
}

function Disclosure({title,summary,side,expanded,onToggle,children}:{
  title:string;summary:string;side:ReactNode;expanded:boolean;onToggle:()=>void;children:()=>ReactNode;
}){
  const panelId=useId();
  return <article className="lumi-admin__disclosure">
    <button className="lumi-admin__disclosure-button" type="button" aria-expanded={expanded} aria-controls={panelId} onClick={onToggle}>
      <span className="lumi-admin__disclosure-copy"><strong>{title}</strong><small>{summary}</small></span>
      <span className="lumi-admin__disclosure-side">{side}<span className="lumi-admin__chevron" aria-hidden="true">{expanded?'⌃':'›'}</span></span>
    </button>
    <div id={panelId} hidden={!expanded} className="lumi-admin__disclosure-panel">{expanded?children():null}</div>
  </article>;
}

export function AdminAnalyticsBreakdown({report,range,formatDate}:{
  report:AdminAnalyticsReport;range:Range;formatDate:(value:string)=>string;
}){
  const groups=groupStories(report);
  const [storyOpen,setStoryOpen]=useState<string>();
  const [readerOpen,setReaderOpen]=useState<string>();
  return <>
    <section className="lumi-admin__card lumi-admin__breakdown" aria-label={tr('Статистика по историям')}>
      <h2>{tr('Истории')} <span>{n(groups.length)}</span></h2>
      <p><strong>{tr('Глава 1 · уникальные читатели.')}</strong>{' '}{tr(range==='total'?'Доля дошедших до финального экрана среди начавших за всё время.':'Начало и конец могут приходиться на разные даты.')}</p>
      {groups.map(group=>{
        const first=group.episodes.find(episode=>episode.episodeId===group.id+'-s1-e1');
        const firstCounts=first?counts(first,range):undefined;
        const rate=range==='total'&&firstCounts?.started?Math.round(firstCounts.finished/firstCounts.started*100)+'%':'—';
        return <Disclosure key={group.id} title={tr(group.title)}
          summary={firstCounts?tr('{0} начали · {1} дочитали',n(firstCounts.started),n(firstCounts.finished)):tr('Нет данных о первой главе')}
          side={<b>{rate}</b>} expanded={storyOpen===group.id}
          onToggle={()=>setStoryOpen(old=>old===group.id?undefined:group.id)}>
          {()=> <div className="lumi-admin__episodes">
            <h3>{tr('Все эпизоды')}</h3>
            {group.episodes.length?<><p>{tr('Начали → дочитали')}</p>{group.episodes.map(episode=>{
              const values=counts(episode,range);
              return <div key={episode.episodeId} className="lumi-admin__episode">
                <span>{episodeName(episode.episodeId)}</span><b>{n(values.started)} → {n(values.finished)}</b>
              </div>;
            })}</>:<p>{tr('Пока нет данных по эпизодам.')}</p>}
          </div>}
        </Disclosure>;
      })}
    </section>
    <section className="lumi-admin__card lumi-admin__breakdown" aria-label={tr('Читатели')}>
      <h2>{tr('Читатели')} <span>{n(report.readerCount)}</span></h2>
      <p>{tr('Последние активные аккаунты. Имена не сохраняются; каждому аккаунту присвоен условный код.')}</p>
      {report.readers.length===0?<p>{tr('Пока нет читателей с зафиксированной активностью.')}</p>:report.readers.map(reader=>{
        const startedStories=new Set([...reader.started,...reader.finished].map(storyIdFor)).size;
        return <Disclosure key={reader.code} title={'#'+reader.code}
          summary={tr('Историй: {0} · глав завершено: {1}',n(startedStories),n(reader.finished.length))}
          side={<small>{formatDate(reader.lastActivity)}</small>}
          expanded={readerOpen===reader.code} onToggle={()=>setReaderOpen(old=>old===reader.code?undefined:reader.code)}>
          {()=> <div className="lumi-admin__reader-details">{groups.map(group=>{
            const chapters=reader.finished.filter(id=>storyIdFor(id)===group.id).length;
            const started=reader.started.some(id=>storyIdFor(id)===group.id);
            return <p key={group.id}>{tr(group.title)}<b>{chapters?'✓ '+tr('{0} гл.',n(chapters)):started?tr('Начата'):'—'}</b></p>;
          })}</div>}
        </Disclosure>;
      })}
      {report.readerCount>100?<p>{tr('Показаны 100 последних активных читателей.')}</p>:null}
    </section>
  </>;
}
