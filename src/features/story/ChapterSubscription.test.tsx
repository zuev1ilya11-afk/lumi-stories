import {afterEach,it,expect,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {ChapterSubscription} from './ChapterSubscription';
import {StoryScreen} from './StoryScreen';
import {setLanguage,type Language} from '../../i18n/language';
import type {Episode} from '../../story/schema';
const api=vi.hoisted(()=>vi.fn());
vi.mock('../../api/chapter-subscriptions',()=>({chapterPreference:api}));
const labels=[
 ['ru','Сообщить о новой главе','Отключить уведомления','Ошибка прошлого','Выбрать другую историю'],
 ['en','Notify me of new chapters','Turn off notifications','A Fault in the Past','Choose another story'],
 ['ko','새 챕터 알려주기','알림 끄기','과거의 오류','다른 이야기 선택'],
 ['de','Über neue Kapitel informieren','Benachrichtigungen ausschalten','Ein Fehler der Vergangenheit','Andere Geschichte auswählen'],
] as const;
afterEach(()=>{cleanup();api.mockReset();delete window.Telegram;setLanguage('ru');});
for(const [lang,subscribe,cancel,teaser,library] of labels){
 it('explicit consent, unsubscribe, localized teaser '+lang,async()=>{
  setLanguage(lang as Language);
  api.mockImplementation(async(_init,_story,update)=>({subscribed:update?.subscribed??false}));
  let permission=false;const requestWriteAccess=vi.fn((callback:(x:boolean)=>void)=>callback(permission));
  window.Telegram={WebApp:{initData:'synthetic-signed',requestWriteAccess} as any};
  const terminal:Episode={id:'memory-for-two-s1-e1',title:'Test',startSceneId:'end',scenes:[{id:'end',kind:'terminal',text:'End'}]};
  const onLibrary=vi.fn();
  render(<StoryScreen storyId="memory-for-two" episode={terminal} sceneId="end" state={{junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}}} onAdvance={vi.fn()} onChoose={vi.fn()} onOpenLibrary={onLibrary} onMenu={vi.fn()}/>);
  // First click reveals text if motion is enabled, second opens terminal.
  for(let i=0;i<2;i++){const btn=document.querySelector<HTMLButtonElement>('.lumi-dialogue__advance');if(btn)fireEvent.click(btn);}
  expect(await screen.findByText(teaser)).toBeVisible();
  expect(api.mock.calls.every(call=>!call[2])).toBe(true);
  fireEvent.click(await screen.findByRole('button',{name:subscribe}));await waitFor(()=>expect(requestWriteAccess).toHaveBeenCalledTimes(1));
  expect(api.mock.calls.every(call=>!call[2])).toBe(true);
  permission=true;
  fireEvent.click(screen.getByRole('button',{name:subscribe}));
  await screen.findByRole('button',{name:cancel});
  expect(api).toHaveBeenCalledWith('synthetic-signed','memory-for-two',{subscribed:true,language:lang});
  fireEvent.click(screen.getByRole('button',{name:cancel}));
  await screen.findByRole('button',{name:subscribe});
  expect(api).toHaveBeenCalledWith('synthetic-signed','memory-for-two',{subscribed:false,language:lang});
  expect(requestWriteAccess).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button',{name:library}));expect(onLibrary).toHaveBeenCalledTimes(1);
 });
}
it('when save response is lost, status retry does not resubscribe; offline reading unaffected',async()=>{
 window.Telegram={WebApp:{initData:'synthetic-signed',requestWriteAccess:(callback:(ok:boolean)=>void)=>callback(true)} as any};
 let on=false;
 api.mockImplementation(async(_init,_story,update)=>{
   if(update){on=update.subscribed;throw Error('offline');}
   return {subscribed:on};
 });
 render(<ChapterSubscription storyId="memory-for-two"/>);
 fireEvent.click(await screen.findByRole('button',{name:'Сообщить о новой главе'}));
 fireEvent.click(await screen.findByRole('button',{name:'Проверить подписку снова'}));
 expect(await screen.findByRole('button',{name:'Отключить уведомления'})).toBeVisible();
 expect(api.mock.calls.filter(call=>call[2])).toHaveLength(1);
});
it('completed seasons recommend another story without inventing dates; reread never opts in',async()=>{
 window.Telegram={WebApp:{initData:'synthetic-signed'}};
 api.mockResolvedValue({subscribed:false});
 const terminal:Episode={id:'last-online-s1-e5',title:'Final',startSceneId:'end',scenes:[{id:'end',kind:'terminal',text:'End'}]};
 const props={episode:terminal,sceneId:'end',state:{junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}},onChoose:vi.fn(),onAdvance:vi.fn(),onOpenLibrary:vi.fn(),onMenu:vi.fn()};
 let view=render(<StoryScreen {...props}/>);
 for(let i=0;i<2;i++){const btn=document.querySelector<HTMLButtonElement>('.lumi-dialogue__advance');if(btn)fireEvent.click(btn);}
 expect(await screen.findByText('Сезон 1 завершён')).toBeVisible();
 expect(screen.queryByText('Следующая глава')).toBeNull();
 expect(screen.getByRole('button',{name:'Выбрать другую историю'})).toBeVisible();
 expect(await screen.findByRole('button',{name:'Сообщить о новой главе'})).toBeVisible();
 view.unmount();api.mockClear();
 view=render(<StoryScreen {...props} replay/>);
 for(let i=0;i<2;i++){const btn=document.querySelector<HTMLButtonElement>('.lumi-dialogue__advance');if(btn)fireEvent.click(btn);}
 expect(screen.getByText('Перечитывание завершено')).toBeVisible();
 expect(screen.queryByRole('button',{name:'Сообщить о новой главе'})).toBeNull();
 expect(api).not.toHaveBeenCalled();
});
