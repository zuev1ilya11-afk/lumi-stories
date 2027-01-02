import {useLayoutEffect,useRef,useState} from 'react';
import {getLanguage,tr,useLanguage} from '../../i18n/language';
import {localizedStory} from '../../i18n/catalog';
import {publicAsset} from '../../publicAsset';
import {STORY_CATALOG, type StoryCatalogEntry} from '../../story/catalog';
import type {ReaderProgress} from '../../progress/readerProgress';
import {persistLibrary,useLibrary} from './libraryState';
import {useLibraryProgress} from './libraryProgress';
import type {OpeningBook} from './StartScreen';

const genres:Record<string,string>={
 'last-online':'Романтика','house-of-black-roses':'Мистика','white-noise':'Драма',
 'midnight-pulse':'Фэнтези','memory-for-two':'Фантастика'
};
const icons={
 moon:<><path d="M17 3a9.5 9.5 0 1 0 4 14A9 9 0 0 1 17 3Z" fill="currentColor" stroke="none"/><path d="m18 6 .8 2.2L21 9l-2.2.8L18 12l-.8-2.2L15 9l2.2-.8Z" strokeWidth="1" fill="currentColor"/></>,
 book:<path d="M12 6C9 3.8 5 3.2 2 4.8v14C5 17 9 18 12 20c3-2 7-3 10-1.2v-14C19 3.2 15 3.8 12 6Zm0 0v14"/>,
 search:<><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></>,
 close:<path d="M6 6 18 18M6 18 18 6"/>,
 mark:<path d="M5 5c0-1.2.8-2 2-2h10c1.2 0 2 .8 2 2v16l-7-4.5L5 21Z"/>
};
function Glyph({name}:{name:keyof typeof icons}){
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{icons[name]}</svg>;
}
const normalize=(value:string)=>value.toLowerCase().replaceAll('ё','е').trim();
function countLabel(count: number, forms: [string, string, string]): string {
  const last = count % 10, lastTwo = count % 100;
  const form = getLanguage() !== "ru" ? (count === 1 ? forms[0] : forms[2]) : lastTwo >= 11 && lastTwo <= 14 ? forms[2] : last === 1 ? forms[0] : last >= 2 && last <= 4 ? forms[1] : forms[2];
  return tr(`{0} ${form}`, count);
}

const episodes=(n:number)=>countLabel(n,['эпизод','эпизода','эпизодов']);
const chapters=(n:number)=>countLabel(n,['глава','главы','глав']);
type LibraryProps={
 next:(item:StoryCatalogEntry)=>number;
 total:(item:StoryCatalogEntry)=>number;
 init?:string;
 rows?:ReaderProgress;
 fallback?:{id:string;chapter:number;done:boolean};
 open:(volume:OpeningBook)=>void;
 home:()=>void;
};
export function Library({next,total,rows,init,fallback,open,home}:LibraryProps){
 const language=useLanguage(), library=useLibrary();
 const list=useRef<HTMLElement>(null), strip=useRef<HTMLDivElement>(null);
 const [genre,setGenre]=useState(library.filter&&Object.values(genres).includes(library.filter)?library.filter:'Все');
 const [search,setSearch]=useState(library.query??'');
 const [searching,setSearching]=useState(Boolean(search));
 const [marks,setMarks]=useState(()=>new Set(library.marks));
 const [only,setOnly]=useState(!!library.bookmarksOnly);
 const limits=Object.fromEntries(STORY_CATALOG.map(s=>[s.id,next(s)]));
 const positions=useLibraryProgress(rows,init,limits,library.last);
 if(fallback&&!positions[fallback.id]) positions[fallback.id]={...fallback,season:1,at:0};
 const all=STORY_CATALOG.map(item=>localizedStory(item,language));
 const visible=all.filter(s=>(genre==='Все'||genre===genres[s.id])&&(!only||marks.has(s.id))&&normalize(s.title).includes(normalize(search)));
 const current=all.filter(s=>s.available&&positions[s.id]&&!positions[s.id].done).sort((a,b)=>positions[b.id].at-positions[a.id].at)[0];
 const lead=current??all.find(s=>s.available&&!positions[s.id]);
 const featured=lead&&visible.includes(lead)?lead:undefined;
 const grid=visible.filter(s=>s!==featured);
 const count=visible.filter(s=>s.available);
 const selectedCount=countLabel(count.length,['история','истории','историй']);
 useLayoutEffect(()=>{
   if(list.current)list.current.scrollTop=library.offset??0;
   if(strip.current)strip.current.scrollLeft=library.genreOffset??0;
   if(library.focus)list.current?.querySelector<HTMLButtonElement>('[data-story-id="'+library.focus+'"]')?.focus({preventScroll:true});
   library.focus=undefined;
 },[library]);
 function reset(){
   setGenre('Все');setSearch('');setSearching(false);setOnly(false);
   library.filter=library.query=undefined;library.bookmarksOnly=false;persistLibrary(library);
   if(strip.current)strip.current.scrollLeft=0;
 }
 function toggle(id:string){
   const next=new Set(marks);if(!next.delete(id))next.add(id);
   setMarks(next);library.marks=Array.from(next);persistLibrary(library);
 }
 function card(story:StoryCatalogEntry,hero=false){
   const {id,title,contentRating:rating}=story;
   const pos=positions[id],reading=!!pos&&!pos.done;
   const second=limits[id],n=total(story),first=n-second;
   const season=pos?.season??1,chapter=pos?.chapter??1;
   const cover=hero&&id==='white-noise'&&season===2?'assets/white-noise/season-2/ep1/am-nika-reflect.webp':story.coverAsset;
   const label=story.available?tr('Открыть историю «{0}»',title):tr('История «{0}» скоро',title);
   const completed=(season===2?first:0)+chapter-1;
   function show(resume=false){
      library.offset=list.current?.scrollTop;library.genreOffset=strip.current?.scrollLeft;library.focus=id;
      open({storyId:id,title,cover,season,chapter,resume});
   }
   const badge=rating&&<span id={"lib-rating-"+id} className="lumi-content-rating" aria-label={tr('Возрастная категория')+' '+rating}>{rating}</span>;
   return <article className={'lumi-bookshelf '+(hero?'lib-lead':'lib-tile')} key={id} data-shelf-id={id} data-season-one={first} data-season-two={second}>
     <div role="heading" aria-level={hero?2:3} aria-label={title} aria-describedby={rating?'lib-rating-'+id:undefined}>
     <button type="button" className="lumi-story-card" data-reading={!!pos} data-story-id={id} aria-label={label} aria-describedby={'lib-meta-'+id} disabled={!story.available} onClick={()=>show()}>
       <span className="lib-art">{cover&&<img src={publicAsset(cover)} alt=""/>}{!hero&&badge}</span>
       {hero&&<span className="lib-kicker"><Glyph name="book"/>{reading?tr('Читаю сейчас'):tr('С чего начать')}</span>}
       <span className="lib-name">{title}{hero&&badge}</span>
       <span className="lib-meta">{!story.available?tr('Скоро'):reading?tr('Сезон {0}',season)+' · '+tr('Глава {0}',chapter):
         pos?tr('Эпизод {0}',chapter)+' '+tr('завершён'):tr(genres[id]??story.genre??'')+' · '+chapters(n)}</span>
       {hero&&reading&&<span className="lib-progress" aria-hidden="true"><span style={{width:Math.min(100,100*completed/Math.max(1,n))+'%'}}/></span>}
       <span className="lib-a11y" id={'lib-meta-'+id}>{story.genre} · {rating} {story.available&&<>{episodes(n)}. {tr('Сезон 1')}: {episodes(first)}. {second>0&&<>{tr('Сезон 2')}: {episodes(second)}. </>}{pos&&tr('Эпизод {0}',chapter)} {reading?tr('Продолжить'):tr('Открыть')}</>}</span>
     </button>
     </div>
     <button type="button" className="lib-save" aria-label={tr('Закладка: {0}',title)} aria-pressed={marks.has(id)} onClick={()=>toggle(id)}><Glyph name="mark"/></button>
     {hero&&<button type="button" className="lib-resume" onClick={()=>show(reading)}><Glyph name="book"/>{reading?tr('Продолжить'):tr('Открыть')}</button>}
   </article>;
 }
 return <section ref={list} className="lib" aria-label={tr('Истории')}>
   <div className="lib-head">
    <button className="lib-logo" type="button" aria-label={tr('На главный экран')} onClick={home}><Glyph name="moon"/>LUMI</button>
    <button type="button" aria-label={searching?tr('Закрыть'):tr('Поиск')} onClick={()=>{setSearching(!searching);setSearch('');library.query=''}}><Glyph name={searching?'close':'search'}/></button>
    <button type="button" aria-label={tr('Закладки')} onClick={()=>{library.bookmarksOnly=!only;setOnly(!only)}} aria-pressed={only}><Glyph name="mark"/></button>
   </div>
   <div className="lib-title"><h1>{tr('Библиотека')}</h1><span aria-live="polite">{selectedCount}<span className="lib-a11y"> · {episodes(count.reduce((sum,s)=>sum+total(s),0))}</span></span></div>
   {searching&&<input autoFocus type="search" value={search} placeholder={tr('Название истории')} aria-label={tr('Название истории')} onChange={e=>{library.query=e.target.value;setSearch(e.target.value)}} onKeyDown={e=>{if(e.key==='Escape'){setSearching(false);setSearch('');library.query=''}}}/>}
   <div ref={strip} className="lib-filters" role="group" aria-label={tr('Жанры')}>{['Все',...new Set(Object.values(genres))].map(g=>
      <button type="button" key={g} aria-pressed={g===genre} onClick={e=>{setGenre(g);library.filter=g;persistLibrary(library);e.currentTarget.scrollIntoView?.({block:'nearest',inline:'nearest'})}}>{tr(g)}</button>
   )}</div>
   {featured&&card(featured,true)}
   {featured&&grid.length>0&&<h2>{tr('Ещё в библиотеке')}</h2>}
   {grid.length>0&&<div className="lib-grid">{grid.map(s=>card(s))}</div>}
   {!visible.length&&<div className="lib-empty"><p role="status">{only&&!marks.size?tr('Здесь будут истории, которые вы сохраните.'):tr('Истории не найдены')}</p><button type="button" onClick={reset}>{tr('Сбросить фильтры')}</button></div>}
 </section>;
}
