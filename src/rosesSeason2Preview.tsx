import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {AudioSession} from './features/audio/useReaderAudio';
import {StoryScreen} from './features/story/StoryScreen';
import {applyChoice,getAvailableChoices,getScene,resolveNextScene} from './story/engine';
import {parseEpisode,type ScenePresentation} from './story/schema';
import {initializeRosesS2} from './story/black-roses-season2-draft';
import raw from './content/house-of-black-roses/season-2/episode-1.json';
import assets from './content/house-of-black-roses/season-2/preview-assets.json';
import './styles/tokens.css';import './styles/global.css';import './styles/story.css';import './styles/chat.css';
// DEV QA only. Never register or bundle this entry in the public app; no network or production data.
const allowed=new Set(assets);
const original=parseEpisode(raw);
function verifiedArt(p?:ScenePresentation):ScenePresentation|undefined{
 if(!p?.cg||allowed.has(p.cg))return p;
 return {...p,cg:'none'};
}
const preview={...original,scenes:original.scenes.map(s=>({...s,presentation:verifiedArt(s.presentation),beats:s.beats?.map(b=>({...b,presentation:verifiedArt(b.presentation)}))}))};
function Reader(){
 const q=new URLSearchParams(location.search),route=q.get('route')??'self';
 const init=initializeRosesS2({storyId:'house-of-black-roses',seasonId:'season-1',episodeId:'house-of-black-roses-s1-e5',sceneId:'gothic_ep5_end_'+route});
 const [state,setState]=useState(init),[sceneId,setScene]=useState(()=>{const scene=q.get('scene');return scene&&preview.scenes.some(s=>s.id===scene)?scene:preview.startSceneId});
 if(!state)return <p>Нужно выбрать один из четырёх тестовых финалов.</p>;
 const scene=getScene(preview,sceneId),source=getScene(original,sceneId);
 const missing=source.presentation?.cg&&!allowed.has(source.presentation.cg);
 return <><StoryScreen storyId="house-of-black-roses" seasonId="season-2" episode={preview} sceneId={sceneId} state={state} analytics={false} season1Owned onAdvance={()=>{const next=resolveNextScene(scene,state);if(next)setScene(next)}} onChoose={id=>{const choice=getAvailableChoices(scene,state).find(c=>c.id===id);if(!choice)throw Error('INVALID_DRAFT_CHOICE');setState(applyChoice(state,choice));setScene(choice.nextSceneId)}} onMenu={()=>{setState(init);setScene(preview.startSceneId)}}/>{missing&&<div role="status" style={{position:'fixed',bottom:4,left:8,zIndex:999,color:'#eee',fontSize:10,background:'#23202e',padding:3}}>Черновик: иллюстрация в работе</div>}</>;
}
const root=document.getElementById('root')!;
if(import.meta.env.DEV&&import.meta.env.VITE_LUMI_ROSES_PREVIEW==='1'){
 localStorage.setItem('lumi:language','ru');createRoot(root).render(<AudioSession><Reader/></AudioSession>);
}else root.textContent='Preview unavailable';
