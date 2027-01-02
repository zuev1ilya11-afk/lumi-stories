import {fireEvent,render,screen,waitFor,cleanup,act} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
// Exercise the real season gate in isolation without contacting a live API.
vi.hoisted(()=>{
 vi.stubEnv('VITE_LUMI_WN_S2_PREMIERE_ENABLED','true');
 vi.stubEnv('VITE_LUMI_API_URL','https://synthetic.invalid');
 if(import.meta.env.VITE_LUMI_WN_S2_E2_ENABLED===undefined)vi.stubEnv('VITE_LUMI_WN_S2_E2_ENABLED','true');
});
import {App} from './App';
import {signed,fixture,previous,harness} from './api/wnE2Fixture';
import {WHITE_NOISE_S2_E2_ENABLED,validateWnE2Snapshot} from './api/whiteNoiseSeason2Episode2';
import {handleWnS2E2} from '../supabase/functions/lumi-api/routes/white-noise-season2-episode2';
import {initializeE2,transition} from '../supabase/functions/_shared/whiteNoiseS2E2/contract';
import {terminalS2} from '../supabase/functions/_shared/whiteNoiseS2/contract';
const {bootstrap,saveProgress,loadProgress,getPaymentStatus}=vi.hoisted(()=>({bootstrap:vi.fn(),saveProgress:vi.fn(),loadProgress:vi.fn(),getPaymentStatus:vi.fn()}));
vi.mock('./api/client',async()=>({...await vi.importActual('./api/client'),bootstrap,saveProgress,loadProgress,getPaymentStatus,sendAnalytics:vi.fn().mockResolvedValue(undefined)}));
afterEach(()=>{cleanup();delete window.Telegram;vi.unstubAllGlobals();vi.clearAllMocks();});
const row=()=>document.querySelector<HTMLElement>('[data-episode-id="white-noise-s2-e2"]');
function setup(incomplete=false,access=true){
 const prev=previous(1,[1,1,1]),h=harness(prev);h.access(access);
 const calls:string[]=[];const s1=fixture(1);const prevDto=incomplete?{...prev,current:prev.origin,revision:0}:prev;
 if(incomplete)h.setSource(prevDto);
 window.Telegram={WebApp:{initData:signed()}};
 const capabilities={continuationAvailable:true,whiteNoiseE3Available:true,whiteNoiseE4Available:true,whiteNoiseE5Available:true,whiteNoiseE6Available:true,whiteNoiseE7Available:true,season1Owned:access,priceStars:149};
 bootstrap.mockResolvedValue({playerId:'player-42',telegramUserId:42,progress:s1,...capabilities});loadProgress.mockResolvedValue(s1);getPaymentStatus.mockResolvedValue(capabilities);
 vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener(){},removeEventListener(){}}));
 vi.stubGlobal('fetch',vi.fn(async (url:string,opts:any)=>{const u=new URL(String(url));if(u.hostname!=='synthetic.invalid')throw Error('NETWORK DENIED');const endpoint=u.pathname.split('/').pop();calls.push(`${opts?.method??'GET'}:${endpoint}`);
  if(endpoint==='white-noise-season2-premiere'){expect(opts.method).toBe('GET');expect(opts.headers['X-Telegram-Init-Data']).toBe(signed());return new Response(JSON.stringify({status:'ready',origin:prevDto.origin,current:prevDto.current,revision:prevDto.revision,completed:terminalS2(prevDto.current)}));}
  if(endpoint==='white-noise-season2-episode2')return handleWnS2E2(new Request(url,opts),h.deps);
  throw Error('UNEXPECTED ENDPOINT '+endpoint);
 }));
 return {h,calls,prev};
}
async function openSeason(){const view=render(<App production/>);const gate=await screen.findByRole('button',{name:'Сезон 2'});await waitFor(()=>expect(gate).toBeEnabled());fireEvent.click(gate);await screen.findByRole('region',{name:'Эпизоды сезона'});await waitFor(()=>expect(document.querySelector('[data-episode-id="white-noise-s2-e1"]')).toBeTruthy());return view;}
const on=WHITE_NOISE_S2_E2_ENABLED;
it.skipIf(on)('default or explicitly OFF leaves existing E1 catalogue intact and never requests E2',async()=>{
 const {calls}=setup();await openSeason();expect(row()).toBeNull();expect(calls.every(c=>!c.includes('episode2'))).toBe(true);expect(saveProgress).not.toHaveBeenCalled();
});
it.skipIf(!on)('incomplete E1 and unconfirmed access leave E2 locked without writes',async()=>{
 const x=setup(true);const v=await openSeason();expect(row()?.dataset.state).toBe('locked');expect(row()).not.toHaveAttribute('role','button');expect(x.calls.every(c=>!c.includes('episode2'))).toBe(true);expect(x.h.writes).toBe(0);v.unmount();
 const y=setup(false,false);await openSeason();await waitFor(()=>expect(y.calls.some(c=>c==='GET:white-noise-season2-episode2')).toBe(true));await waitFor(()=>expect(row()).toHaveTextContent('Доступ к сезону не подтверждён'));expect(row()?.dataset.state).toBe('locked');expect(y.h.writes).toBe(0);
});
it.skipIf(!on)('real App Telegram deep link → authorized second chapter → saves actual scene → reopen → canon replay with no writes',async()=>{
 const {h,prev,calls}=setup();let view=await openSeason();await waitFor(()=>expect(row()?.dataset.state).toBe('available'));expect(document.querySelector('.lumi-season__genre')).toHaveTextContent('С обратной стороны');expect(h.writes).toBe(0);fireEvent.click(row()!);await screen.findByTestId('story-stage');const start=initializeE2(prev)!;expect(screen.getByTestId('story-stage')).toHaveAttribute('data-scene-id',start.sceneId);expect(h.writes).toBe(1);
 for(let i=0;i<20&&h.writes===1;i++){fireEvent.click(screen.getByRole('button',{name:'Продолжить сцену'}));await act(async()=>{await new Promise(r=>setTimeout(r,10));});}
 await waitFor(()=>expect(h.writes).toBe(2));const saved=h.rows.get('player-42')!;await waitFor(()=>expect(screen.getByTestId('story-stage')).toHaveAttribute('data-scene-id',saved.current.sceneId));view.unmount();view=await openSeason();await waitFor(()=>expect(row()?.dataset.state).toBe('current'));fireEvent.click(row()!);await screen.findByTestId('story-stage');expect(screen.getByTestId('story-stage')).toHaveAttribute('data-scene-id',saved.current.sceneId);expect(h.writes).toBe(2);view.unmount();
 // Remaining path goes through the same actual signed handler (UI first save + reload verified above).
 let current=await h.call();for(let i=0;i<80&&!current.data.completed;i++){
  const a=transition(prev,{origin:current.data.origin,current:current.data.current,revision:current.data.revision},{kind:'advance'});let action:any={kind:'advance',revision:current.data.revision};if(!a){const g=(await import('../supabase/functions/_shared/whiteNoiseS2E2/contract.json')).default;const s=g.episode.scenes.find(s=>s.id===current.data.current.sceneId);action={kind:'choose',choiceId:s?.choices?.[0]?.id,revision:current.data.revision};}
  current=await h.call(action);expect(current.status,JSON.stringify(current.data)+JSON.stringify(action)).toBe(200);
 }
 expect(current.data.completed).toBe(true);const final=structuredClone(current.data),writes=h.writes;
 await openSeason();await waitFor(()=>expect(row()?.dataset.state).toBe('completed'));fireEvent.click(screen.getByRole('button',{name:'Перечитать — Эпизод 2'}));await screen.findByTestId('story-stage');expect(screen.getByTestId('story-stage')).toHaveAttribute('data-scene-id',start.sceneId);
 for(let i=0;i<300&&!document.querySelector('[data-replay-choice="original"]');i++){const b=screen.queryByRole('button',{name:'Продолжить сцену'});if(b&&!b.hasAttribute('disabled'))fireEvent.click(b);await act(async()=>{await new Promise(r=>setTimeout(r,0));});}
 const selected=document.querySelector<HTMLButtonElement>('[data-replay-choice="original"]');expect(selected).toBeTruthy();expect(selected).toBeEnabled();const locked=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-replay-choice="locked"]'));expect(locked.length).toBeGreaterThan(0);expect(locked.every(x=>x.disabled)).toBe(true);fireEvent.click(selected!);expect(h.writes).toBe(writes);expect((await h.call()).data).toEqual(final);expect(saveProgress).not.toHaveBeenCalled();expect(calls.filter(c=>c.startsWith('POST:')).length).toBe(2);
},20000);
it.skipIf(!on)('E1 final CTA uses E2 access checked by server, no S1 writes or new purchase',async()=>{
 const {h}=setup();await openSeason();await waitFor(()=>expect(row()?.dataset.state).toBe('available'));
 fireEvent.click(document.querySelector<HTMLElement>('[data-episode-id="white-noise-s2-e1"]')!);
 // The persisted chapter finale still exposes its existing terminal text.
 for(let i=0;i<30&&!screen.queryByRole('button',{name:'Продолжить — Эпизод 2'});i++){
  const b=screen.queryByRole('button',{name:'Продолжить сцену'});if(b&&!b.hasAttribute('disabled'))fireEvent.click(b);
  await act(async()=>{await new Promise(r=>setTimeout(r,0));});
 }
 const next=await screen.findByRole('button',{name:'Продолжить — Эпизод 2'});expect(h.writes).toBe(0);fireEvent.click(next);
 await waitFor(()=>expect(screen.getByTestId('story-stage')).toHaveAttribute('data-scene-id','wn_s2e2_start'));expect(h.writes).toBe(1);expect(saveProgress).not.toHaveBeenCalled();expect(screen.queryByRole('button',{name:/Купить за/})).not.toBeInTheDocument();
});
it('client rejects counterfeit complete snapshot and inherited flag changes',()=>{const p=previous(),origin=initializeE2(p)!;const v={status:'ready',origin,current:origin,revision:0,completed:false};expect(validateWnE2Snapshot(v)).toEqual(v);expect(()=>validateWnE2Snapshot({...v,completed:true})).toThrow();expect(()=>validateWnE2Snapshot({...v,current:{...origin,flags:{...origin.flags,wn_s2_plan1:'forged'}}})).toThrow();});
