import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {it,expect,vi} from 'vitest';
import {SeasonScreen} from './SeasonScreen';
import {StartScreen} from './StartScreen';
it('Memory5 OFF hides the finale, E4 predecessor required, ACTIVE exposes it, saved E5 remains locked in OFF or no access',()=>{
 const base={storyId:'memory-for-two',hasProgress:true,currentEpisodeId:'memory-for-two-s1-e4',episodeCompleted:true,season1Owned:true,onPlay:vi.fn(),onBack:vi.fn()};
 const r=render(<SeasonScreen {...base} memoryE4Available />);const row=()=>screen.getByText('Помнить тебя').closest('article')!;
 expect(row()).toHaveAttribute('data-state','planned');expect(row()).not.toHaveAttribute('data-episode-id');
 r.rerender(<SeasonScreen {...base} memoryE5Available/>);expect(row()).toHaveAttribute('data-state','planned');
 r.rerender(<SeasonScreen {...base} memoryE4Available memoryE5Available/>);expect(row()).toHaveAttribute('data-state','available');expect(row()).toHaveAttribute('data-episode-id','memory-for-two-s1-e5');
 r.rerender(<SeasonScreen {...base} currentEpisodeId='memory-for-two-s1-e5' episodeCompleted={false} memoryE4Available memoryE5Available={false}/>);expect(row()).toHaveAttribute('data-state','locked');expect(screen.getByRole('button',{name:'Проверить доступ'})).toBeVisible();
 r.rerender(<SeasonScreen {...base} currentEpisodeId='memory-for-two-s1-e5' episodeCompleted={false} memoryE4Available memoryE5Available season1Owned={false}/>);expect(row()).toHaveAttribute('data-state','locked');cleanup();
 const s=render(<StartScreen onStart={vi.fn()} memoryE4Available/>);fireEvent.click(screen.getByRole('button',{name:'Истории'}));expect(screen.getByRole('button',{name:'Открыть историю «Память на двоих»'})).toHaveTextContent('4 эпизода');
 s.rerender(<StartScreen onStart={vi.fn()} memoryE4Available memoryE5Available/>);expect(screen.getByRole('button',{name:'Открыть историю «Память на двоих»'})).toHaveTextContent('5 эпизодов');
});
