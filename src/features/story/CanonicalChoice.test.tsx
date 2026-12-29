import {afterEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen} from '@testing-library/react';
import {ChoiceList} from './ChoiceList';
import {SoaChatScreen} from '../messages/SoaChatScreen';
import {setLanguage,tr,type Language} from '../../i18n/language';
import type {Choice,Scene} from '../../story/schema';
const choices:Choice[]=[{id:'a',text:'Первый',nextSceneId:'a1'},{id:'b',text:'Второй',nextSceneId:'b1'}];
const scene:Scene={id:'message',kind:'message',text:'SOA: Привет.',chat:{messages:[{from:'soa',text:'Привет.'}]},choices};
afterEach(()=>setLanguage('ru'));
for(const lang of ['ru','en','de','ko'] as Language[])it('marks original and alternative locally in '+lang,()=>{
 setLanguage(lang);const choose=vi.fn();const {unmount}=render(<ChoiceList choices={choices} canonicalChoiceId="b" disabled={false} onChoose={choose}/>);
 expect(screen.getByRole('button',{name:`Первый · ${tr('Другой вариант закрыт')}`})).toBeDisabled();
 expect(screen.getByRole('button',{name:`Второй · ${tr('Твой прежний выбор')}`})).toBeEnabled();
 fireEvent.click(screen.getByRole('button',{name:`Первый · ${tr('Другой вариант закрыт')}`}));expect(choose).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:`Второй · ${tr('Твой прежний выбор')}`}));expect(choose).toHaveBeenCalledExactlyOnceWith('b');
 if(lang!=='ru'){expect(tr('Другой вариант закрыт')).not.toBe('Другой вариант закрыт');expect(tr('Твой прежний выбор')).not.toBe('Твой прежний выбор');}
 unmount();
});
it('locks wrong chat replies but always permits the original chosen reply',()=>{
 const choose=vi.fn();render(<SoaChatScreen scene={scene} availableChoices={choices} canonicalChoiceId="b" replay calm onChoose={choose} onAdvance={vi.fn()}/>);
 expect(screen.getByRole('button',{name:/Первый/})).toBeDisabled();fireEvent.click(screen.getByRole('button',{name:/Первый/}));expect(choose).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:/Второй/}));expect(choose).toHaveBeenCalledExactlyOnceWith('b');
});
