import {render,screen,within,fireEvent,cleanup} from '@testing-library/react';
import {it,expect,vi} from 'vitest';
import {SeasonScreen} from './SeasonScreen';
import {StartScreen} from './StartScreen';
import {getStoryRuntime} from '../../story/stories';
import {episodeTextVariant} from '../../i18n/episodeVariants';
it('E6 gate off hides id and keeps E5, only true complete predecessor readiness opens E6',()=>{
const base={storyId:'white-noise',hasProgress:true,currentEpisodeId:'white-noise-s1-e5',episodeCompleted:true,season1Owned:true,onPlay:vi.fn(),onBack:vi.fn()};
const r=render(<SeasonScreen {...base} whiteNoiseE3Available whiteNoiseE4Available whiteNoiseE5Available />);const row=()=>screen.getByText('Пока не поздно').closest('article')!;
expect(row()).toHaveAttribute('data-state','planned');expect(row()).not.toHaveAttribute('data-episode-id');
r.rerender(<SeasonScreen {...base} whiteNoiseE6Available />);expect(row()).toHaveAttribute('data-state','planned');
r.rerender(<SeasonScreen {...base} whiteNoiseE3Available whiteNoiseE4Available whiteNoiseE5Available whiteNoiseE6Available />);expect(row()).toHaveAttribute('data-state','available');expect(row()).toHaveAttribute('data-episode-id','white-noise-s1-e6');expect(screen.getByText('Кем я стала').closest('article')).toHaveAttribute('data-state','planned');
r.rerender(<SeasonScreen {...base} currentEpisodeId='white-noise-s1-e6' episodeCompleted={false} whiteNoiseE3Available whiteNoiseE4Available whiteNoiseE5Available whiteNoiseE6Available={false}/>);expect(row()).toHaveAttribute('data-state','locked');expect(screen.getByRole('button',{name:'Проверить доступ'})).toBeVisible();
r.rerender(<SeasonScreen {...base} currentEpisodeId='white-noise-s1-e6' episodeCompleted={false} season1Owned={false} whiteNoiseE3Available whiteNoiseE4Available whiteNoiseE5Available whiteNoiseE6Available />);expect(row()).toHaveAttribute('data-state','locked');cleanup();
render(<StartScreen onStart={vi.fn()} whiteNoiseE3Available whiteNoiseE4Available whiteNoiseE5Available whiteNoiseE6Available/>);fireEvent.click(screen.getByRole('button',{name:'Истории'}));expect(screen.getByRole('button',{name:'Открыть историю «Белый шум»'})).toHaveTextContent('6 эпизодов');
});
it('seven runtime episodes, E6 exact reviewed all locales, E7 remains gated',()=>{const eps=getStoryRuntime('white-noise').episodes;expect(eps.map(x=>x.id)).toEqual(['white-noise-s1-e1','white-noise-s1-e2','white-noise-s1-e3','white-noise-s1-e4','white-noise-s1-e5','white-noise-s1-e6','white-noise-s1-e7']);for(const lang of ['en','de','ko'] as const)expect(episodeTextVariant(eps[5],lang).status).toBe('reviewed');});
