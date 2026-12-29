import {useEffect,useRef,useState} from 'react';
import {chapterPreference} from '../../api/chapter-subscriptions';
import {tr,useLanguage} from '../../i18n/language';

type NoticeState='loading'|'off'|'on'|'error';
type WriteAccess = {requestWriteAccess?:(callback:(allowed:boolean)=>void)=>void};

/** A read-only fetch on display; only an explicit user click may create/modify consent. */
export function ChapterSubscription({storyId}:{storyId:string}){
 const initData=window.Telegram?.WebApp?.initData??'';
 if(!initData)return null;
 return <Preference key={storyId+':'+initData} storyId={storyId} initData={initData}/>;
}
function Preference({storyId,initData}:{storyId:string;initData:string}){
 const language=useLanguage();
 const [state,setState]=useState<NoticeState>('loading');
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState<''|'permission'|'error'>('');
 const [revision,setRevision]=useState(0);
 const lock=useRef(false);
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{
   const abort=new AbortController();
   setState('loading');setNotice('');
   chapterPreference(initData,storyId,undefined,abort.signal).then(result=>{
     if(!abort.signal.aborted)setState(result.subscribed?'on':'off');
   }).catch(()=>{if(!abort.signal.aborted)setState('error')});
   return()=>abort.abort();
 },[initData,storyId,revision]);
 async function update(subscribed:boolean){
   if(lock.current)return;
   lock.current=true;setBusy(true);setNotice('');
   try{
     if(subscribed){
       const sdk=window.Telegram?.WebApp as WriteAccess|undefined;
       if(!sdk?.requestWriteAccess){setNotice('permission');return;}
       const granted=await new Promise<boolean>(resolve=>sdk.requestWriteAccess!(resolve));
       if(!granted){if(mounted.current)setNotice('permission');return;}
       if(!mounted.current)return;
     }
     const result=await chapterPreference(initData,storyId,{subscribed,language});
     if(mounted.current)setState(result.subscribed?'on':'off');
   }catch{if(mounted.current){setNotice('error');setState('error')}}
   finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 return <section className="lumi-chapter-notice" aria-label={tr("Уведомления о новых главах")}>
    <div><strong>{tr("Уведомления о новых главах")}</strong><p>{tr("Только о выходе глав этой истории. Без рекламы. Можно отключить в любой момент.")}</p></div>
    {state==='loading'?<p role="status">{tr("Проверяем подписку…")}</p>:state==='error'?<button className="lumi-chapter-notice__action" type="button" onClick={()=>setRevision(n=>n+1)}>{tr("Проверить подписку снова")}</button>:
    <button className="lumi-chapter-notice__action" type="button" aria-pressed={state==='on'} disabled={busy} onClick={()=>void update(state==='off')}>{busy?tr("Подождите…"):state==='on'?tr("Отключить уведомления"):tr("Сообщить о новой главе")}</button>}
    {state==='on'&&<small role="status">{tr("Уведомления включены")}</small>}
    {notice&&<p role="alert">{notice==='permission'?tr("Не получено разрешение Telegram на сообщения. Подписка не включена."):tr("Не удалось проверить результат. Повторите проверку подписки.")}</p>}
 </section>;
}
