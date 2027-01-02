import {fireEvent, render,screen,within} from '@testing-library/react';
import {beforeEach, expect, it, vi} from 'vitest';
import {StartScreen} from './StartScreen';
import {getStoryRuntime} from '../../story/stories';
import type {ProgressDto} from '../../api/types';

function row(storyId:string,day:number,done=false):ProgressDto {
  const ep=getStoryRuntime(storyId).firstEpisode;
  return {storyId,seasonId:'season-1',episodeId:ep.id,sceneId:done?ep.scenes.find(s=>s.kind==='terminal')!.id:ep.startSceneId,
    junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{},updatedAt:'2026-12-'+day+'T00:00:00Z'};
}
const get=(name:string)=>screen.getByRole('button',{name});
const stories=()=>Array.from(document.querySelectorAll<HTMLElement>('[data-shelf-id]'),x=>x.dataset.shelfId);
const props={initialTab:'stories' as const,onStart:vi.fn()};
beforeEach(()=>{localStorage.clear();sessionStorage.clear()});
it('features one unfinished story and leaves every other title in the grid, no clones or dummy saves',()=>{
 const open=vi.fn();
 const {rerender}=render(<StartScreen {...props} onOpenBook={open} storyProgress={{}}/>);
 expect(screen.queryByText('Читаю сейчас')).toBeNull();
 expect(screen.getByText('С чего начать')).toBeVisible();
 expect(new Set(stories()).size).toBe(5);
 const progress={'midnight-pulse':row('midnight-pulse',20),'white-noise':row('white-noise',23),'memory-for-two':row('memory-for-two',24,true)};
 rerender(<StartScreen {...props} onOpenBook={open} storyProgress={progress}/>);
 expect(screen.getByText('Читаю сейчас').closest('article')).toHaveAttribute('data-shelf-id','white-noise');
 expect(stories()).toHaveLength(5);expect(new Set(stories()).size).toBe(5);
 expect(open).not.toHaveBeenCalled();
 fireEvent.click(get('Продолжить'));
 expect(open.mock.calls[0][0]).toMatchObject({storyId:'white-noise',season:1,resume:true});
 fireEvent.click(get('Открыть историю «Белый шум»'));
 expect(open.mock.calls[1][0].resume).not.toBe(true);
});
it('filters, normalizes ё, intersects with bookmarks and clears empty results',()=>{
 render(<StartScreen {...props}/>);
 fireEvent.click(get('Мистика'));expect(stories()).toEqual(['house-of-black-roses']);
 fireEvent.click(get('Закладка: Дом чёрных роз'));fireEvent.click(get('Все'));
 fireEvent.click(get('Закладки')); expect(stories()).toEqual(['house-of-black-roses']);
 fireEvent.click(get('Поиск'));fireEvent.change(screen.getByRole('searchbox'),{target:{value:'ЧЕРНЫХ'}});
 expect(stories()).toEqual(['house-of-black-roses']);
 fireEvent.click(get('Драма'));expect(stories()).toHaveLength(0);
 fireEvent.click(get('Сбросить фильтры'));expect(stories()).toHaveLength(5);
 expect(get('Закладка: Дом чёрных роз')).toHaveAttribute('aria-pressed','true');
});
it('never promotes a completed chapter as a resume action',()=>{
 render(<StartScreen {...props} storyProgress={{'white-noise':row('white-noise',24,true)}}/>);
 expect(screen.queryByText('Читаю сейчас')).toBeNull();
 expect(within(screen.getByRole('region',{name:'Истории'})).queryByRole('button',{name:'Продолжить'})).toBeNull();
});
