import {render, screen, fireEvent, cleanup, waitFor} from '@testing-library/react';
import {afterEach,describe,it,expect,vi} from 'vitest';
import {StartScreen} from '../features/shell/StartScreen';
import {setLanguage,getLanguage} from './language';
afterEach(()=>{cleanup();setLanguage('ru');localStorage.removeItem('lumi:language');});
describe('LUMI language settings',()=>{
 it('switches 4 languages and opens canonical story',async()=>{
  const onOpenStory=vi.fn();
  render(<StartScreen onStart={()=>{}} onOpenStory={onOpenStory}/>);
  fireEvent.click(screen.getByRole('button',{name:'Настройки'}));
  fireEvent.click(screen.getByRole('button',{name:'한국어'}));
  expect(getLanguage()).toBe('ko');
  expect(screen.getByRole('heading',{name:'LUMI 설정'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Deutsch'}));
  expect(screen.getByRole('heading',{name:'LUMI-Einstellungen'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'English'}));
  expect(localStorage.getItem('lumi:language')).toBe('en');
  fireEvent.click(screen.getByRole('button',{name:'Stories'}));
  expect(screen.getByRole('heading',{name:'Library'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Open “Last Seen”'}));
  await waitFor(()=>expect(onOpenStory).toHaveBeenCalledWith('last-online'),{timeout:2000});
 },15000);
});
