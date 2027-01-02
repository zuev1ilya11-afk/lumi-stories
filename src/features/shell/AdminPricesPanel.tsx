import {useEffect,useRef,useState} from 'react';
import {getAdminPrices,setAdminPrice} from '../../api/client';
import type {AdminSeasonPrice} from '../../api/types';
import {LumiApiError} from '../../api/types';
import {localizedStory} from '../../i18n/catalog';
import {tr,useLanguage} from '../../i18n/language';
import {getStoryCatalogEntry} from '../../story/catalog';

function PriceCard({row,initData,onSaved,onReload,expanded,onToggle}:{row:AdminSeasonPrice;initData:string;onSaved(row:AdminSeasonPrice):void;onReload():void;expanded:boolean;onToggle():void}){
 const language=useLanguage();
 const title=localizedStory(getStoryCatalogEntry(row.storyId),language).title;
 const seasonLabel=tr(row.seasonId==='season-2'?'Сезон 2':'Сезон 1');
 const [input,setInput]=useState(row.priceStars?.toString()??'');
 const [confirm,setConfirm]=useState(false);
 const [saving,setSaving]=useState(false);
 const [notice,setNotice]=useState<string>();
 const [conflict,setConflict]=useState(false);
 const active=useRef(true);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 useEffect(()=>{setInput(row.priceStars?.toString()??'');setConfirm(false);setConflict(false);},[row.priceStars,row.version]);
 const amount=Number(input);
 const valid=/^\d+$/.test(input)&&Number.isSafeInteger(amount)&&amount>=1&&amount<=10000&&amount!==row.priceStars;
 async function save(){
  if(!valid||!confirm||saving)return;
  setSaving(true);setNotice(undefined);
  try{
   const result=await setAdminPrice(initData,{storyId:row.storyId,seasonId:row.seasonId,priceStars:amount,version:row.version});
   if(!active.current)return;
   onSaved(result.season);setConfirm(false);setNotice('Цена сохранена');
  }catch(error){
   if(!active.current)return;
   const stale=error instanceof LumiApiError&&error.status===409;
   setConflict(stale);setConfirm(false);setNotice(stale?'Цена уже изменена. Обновите список.':'Не удалось сохранить цену. Попробуйте ещё раз.');
  }finally{if(active.current)setSaving(false);}
 }
 return <section className="lumi-admin__card lumi-prices__card" aria-label={title+' · '+seasonLabel}>
  <button className="lumi-prices__summary" type="button" aria-expanded={expanded} aria-label={tr('Изменить цену')+' · '+title+' · '+seasonLabel} onClick={()=>{if(!saving){setConfirm(false);onToggle();}}}>
   <span><strong>{title}</strong><small>{seasonLabel} · {tr('{0} из {1} глав опубликовано',row.publishedEpisodes,row.totalEpisodes)}</small><b data-ready={row.saleReady}>{tr(row.saleReady?'Продажа открыта':'Продажа ещё закрыта')}</b></span>
   <span className="lumi-prices__summary-price"><strong>{row.priceStars===null?'—':row.priceStars+' ⭐'}</strong><small>{tr(row.priceStars===null?'Не назначена':'Изменить цену')} {expanded?'⌃':'›'}</small></span>
  </button>
  {expanded&&<div className="lumi-prices__edit">
  {!row.saleReady&&<p>{tr(row.publishedEpisodes<2?'Продажа откроется после публикации второй главы.':'Продажа откроется после назначения цены.')}</p>}
  <label className="lumi-prices__field"><span>{tr('Цена в Stars')}</span><span className="lumi-prices__amount"><input type="number" inputMode="numeric" min="1" max="10000" step="1" value={input} placeholder={tr('Не назначена')} disabled={saving||confirm||conflict} onChange={event=>{setInput(event.target.value);setNotice(undefined);}} aria-label={tr('Цена в Stars')}/><span aria-hidden="true">⭐</span></span></label>
  {confirm?<div className="lumi-prices__confirm"><p>{tr('Сохранить цену {0} ⭐? Ранее купленный доступ не изменится.',amount)}</p><div><button type="button" className="lumi-primary" disabled={saving} onClick={()=>void save()}>{tr(saving?'Сохраняем…':'Подтвердить')}</button><button type="button" className="lumi-prices__cancel" disabled={saving} onClick={()=>setConfirm(false)}>{tr('Отмена')}</button></div></div>:<button type="button" className="lumi-primary" disabled={!valid||saving||conflict} onClick={()=>{setConfirm(true);setNotice(undefined);}}>{tr('Сохранить цену')}</button>}
  {notice&&<p role="status">{tr(notice)}</p>}
  {conflict&&<button type="button" className="lumi-prices__cancel" onClick={onReload}>{tr('Обновить список')}</button>}
 </div>}
 </section>;
}
export function AdminPricesPanel({initData}:{initData:string}){
 const [rows,setRows]=useState<AdminSeasonPrice[]>();
 const [error,setError]=useState(false);
 const [revision,setRevision]=useState(0);
 const [expanded,setExpanded]=useState<string>();
 useLanguage();
 useEffect(()=>{
  let active=true;setRows(undefined);setError(false);
  void getAdminPrices(initData).then(data=>{if(active)setRows(data.seasons);}).catch(()=>{if(active)setError(true);});
  return()=>{active=false;};
 },[initData,revision]);
 return <>
  <div className="lumi-admin__intro"><p>{tr('УПРАВЛЕНИЕ ПРОДАЖАМИ')}</p><h1>{tr('Цены сезонов')}</h1><small>{tr('Первая глава бесплатна. Цены для новых покупок; оплаченный доступ сохраняется.')}</small></div>
  {error?<section className="lumi-admin__card" role="alert">{tr('Не удалось загрузить цены.')}<button className="lumi-primary" onClick={()=>setRevision(v=>v+1)}>{tr('Повторить')}</button></section>:!rows?<p role="status">{tr('Загружаем цены…')}</p>:
  rows.map(row=>{const key=row.storyId+':'+row.seasonId;return <PriceCard key={key} row={row} initData={initData} expanded={expanded===key} onToggle={()=>setExpanded(old=>old===key?undefined:key)} onReload={()=>setRevision(v=>v+1)} onSaved={next=>setRows(previous=>previous?.map(old=>old.storyId===next.storyId&&old.seasonId===next.seasonId?next:old))}/>})}
 </>;
}
