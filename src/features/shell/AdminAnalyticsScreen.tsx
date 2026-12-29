import {useEffect,useState} from 'react';
import {getAdminAnalytics} from '../../api/client';
import type {AdminAnalyticsReport} from '../../api/types';
import {AdminPricesPanel} from './AdminPricesPanel';
import {tr,useLanguage} from '../../i18n/language';

const stories=[
 {id:'last-online',title:'Последний онлайн'},
 {id:'house-of-black-roses',title:'Дом чёрных роз'},
 {id:'memory-for-two',title:'Память на двоих'},
 {id:'midnight-pulse',title:'Пульс полуночи'},
 {id:'white-noise',title:'Белый шум'},
];
const fmt=(date:string)=>new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(date));
const n=(value:number)=>value.toLocaleString('ru-RU');
const percent=(done:number,start:number)=>start?Math.round(done/start*100):0;
export function AdminAnalyticsScreen({initData,onBack}:{initData:string;onBack:()=>void}){
 const language=useLanguage();
 const numberFormat=new Intl.NumberFormat(language,{maximumFractionDigits:1});
 const [tab,setTab]=useState<'stats'|'prices'>('stats');
 const [report,setReport]=useState<AdminAnalyticsReport>();
 const [loading,setLoading]=useState(true);
 const [failed,setFailed]=useState(false);
 const [range,setRange]=useState<'today'|'total'>('total');
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  let active=true;setLoading(true);setFailed(false);setReport(undefined);
  void getAdminAnalytics(initData).then(data=>{if(active)setReport(data);}).catch(()=>{if(active)setFailed(true);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[initData,revision]);
 const metrics=report?.[range];
 return <main className="lumi-admin" aria-label="Закрытая статистика LUMI">
  <header className="lumi-admin__top"><button type="button" aria-label="Назад" onClick={onBack}>‹</button><span> LUMI / ВЛАДЕЛЕЦ </span>{tab==='stats'?<button type="button" aria-label="Обновить статистику" disabled={loading} onClick={()=>setRevision(v=>v+1)}>↻</button>:<span aria-hidden="true">⭐</span>}</header>
  <div className="lumi-admin__switch" role="group" aria-label={tr('Раздел админ-панели')}><button type="button" aria-pressed={tab==='stats'} onClick={()=>setTab('stats')}>{tr('Статистика')}</button><button type="button" aria-pressed={tab==='prices'} onClick={()=>setTab('prices')}>{tr('Цены')}</button></div>
  {tab==='prices'?<AdminPricesPanel initData={initData}/>:<>
  <div className="lumi-admin__intro"><p>ЧИТАТЕЛИ И ДОХОД</p><h1>Статистика</h1><small>Только для владельца · МСК</small></div>
  {loading?<p role="status">Загружаем статистику…</p>:failed?<section className="lumi-admin__card" role="alert">Статистика недоступна. Проверьте подключение и доступ.<button className="lumi-primary" onClick={()=>setRevision(v=>v+1)}>Повторить</button></section>:report && metrics?<>
   <div className="lumi-admin__switch" role="group" aria-label="Период"><button type="button" aria-pressed={range==='today'} onClick={()=>setRange('today')}>Сегодня</button><button type="button" aria-pressed={range==='total'} onClick={()=>setRange('total')}>За всё время</button></div>
   <div className="lumi-admin__grid">
    {[['Аккаунты',range==='today'?report.registeredToday:report.registered],['Открыли LUMI',metrics.opened],['Начали первые главы',metrics.startedFirst],['Дочитали первые главы',metrics.finishedFirst],['Платящих читателей',metrics.payingReaders],['Получено Stars',metrics.stars]].map(([label,value])=><article key={label} className="lumi-admin__metric"><small>{label}</small><strong>{n(Number(value))}{label==='Получено Stars'?' ⭐':''}</strong></article>)}
   </div>
   {report.retention?<section className="lumi-admin__card" aria-label={tr('Возвращаемость читателей')}>
    <h2>{tr('Возвращаемость читателей')}</h2>
    <p>{tr('За всё время · МСК. Считаем первое открытие LUMI и возврат ровно на указанный день. Только завершённые дни; владелец и тестовые аккаунты исключены.')}</p>
    {([['D1 · На следующий день',report.retention.d1],['D7 · На седьмой день',report.retention.d7]] as const).map(([label,metric])=>
      <div className="lumi-admin__funnel" key={label}><div><strong>{tr(label)}</strong><b>{metric.rate===null?'—':numberFormat.format(metric.rate)+'%'}</b></div>
        {metric.rate!==null?<div className="lumi-admin__bar"><i style={{width:metric.rate+'%'}}/></div>:null}
        <small>{metric.eligible?tr('{0} из {1} вернулись',numberFormat.format(metric.returned),numberFormat.format(metric.eligible)):tr('Нет завершённых когорт')}</small>
      </div>)}
   </section>:null}
   <section className="lumi-admin__card"><h2>Первые главы</h2><p>{range==="total"?"Доля дошедших до финального экрана среди начавших за всё время.":"Активность за день: начало и конец могут приходиться на разные даты."}</p>
    {stories.map(story=>{
      const e=report.episodes.find(x=>x.episodeId===story.id+'-s1-e1');
      const started=range==='today'?e?.todayStarted??0:e?.started??0;
      const done=range==='today'?e?.todayFinished??0:e?.finished??0;
      return <div className="lumi-admin__funnel" key={story.id}><div><strong>{story.title}</strong><b>{range==='total'&&started?percent(done,started)+'%':'—'}</b></div>{range==='total'?<div className="lumi-admin__bar"><i style={{width:percent(done,started)+'%'}}/></div>:null}<small>{n(started)} начали · {n(done)} дочитали</small></div>;
    })}
   </section>
   <section className="lumi-admin__card"><h2>Все эпизоды</h2><div className="lumi-admin__episodes">
    {stories.map(story=><div key={story.id}><h3>{story.title}</h3>{report.episodes.filter(e=>e.episodeId.startsWith(story.id+'-')).map(e=><div className="lumi-admin__episode" key={e.episodeId}><span>{e.episodeId.includes('-s2-')?'Сезон 2 · ':''}Глава {e.episodeId.split('-e').at(-1)}</span><b>{range==='today'?e.todayStarted:e.started} → {range==='today'?e.todayFinished:e.finished}</b></div>)}</div>)}
   </div></section>
   <section className="lumi-admin__card"><h2>Читатели <span>{report.readerCount}</span></h2><p>Последние активные аккаунты. Имена не сохраняются; каждому аккаунту присвоен условный код.</p>
     {report.readers.length===0?<p>Пока нет читателей с зафиксированной активностью.</p>:report.readers.map(reader=><article className="lumi-admin__reader" key={reader.code}><div><strong>#{reader.code}</strong><small>{fmt(reader.lastActivity)}</small></div>{stories.map(story=>{const chapters=reader.finished.filter(id=>id.startsWith(story.id+'-')).length;const started=reader.started.some(id=>id.startsWith(story.id+'-'));return <p key={story.id}>{story.title}<b>{chapters?'✓ '+chapters+' гл.':started?'Начата':'—'}</b></p>})}</article>)}
     {report.readerCount>100?<p>Показаны 100 последних активных читателей.</p>:null}
   </section>
   <footer>Обновлено: {fmt(report.updatedAt)} МСК. Исключено тестовых/владелец: {report.excludedTests}. Дочитывание — зарегистрированное достижение финального экрана эпизода. Оплаты — подтверждённые, без возвратов. {metrics.purchases} подтверждённых оплат.</footer>
  </>:null}
  </>}
 </main>;
}
