import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import {SeasonScreen} from './SeasonScreen';
import {UpcomingSeasonEpisodes} from './UpcomingSeasonEpisodes';
beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-29T12:00:00+03:00'));});
afterEach(()=>{cleanup();vi.useRealTimers();});
it('renders scheduled dates in locked White Noise S1 rows without unlocking them',()=>{
 render(<SeasonScreen storyId="white-noise" hasProgress={false} onPlay={vi.fn()} onBack={vi.fn()}/>);
 const rows=[...document.querySelectorAll('.lumi-episode[data-state=planned]')];
 expect(rows).toHaveLength(5);expect(rows[0]).toHaveTextContent('В разработке');
 expect(rows[2]).toHaveTextContent('Выход 26.01.2027');
 expect(rows[4]).toHaveTextContent('Выход 09.02.2027');
 expect(rows.every(r=>!r.hasAttribute('role')&&!r.hasAttribute('tabindex')&&!r.hasAttribute('data-episode-id'))).toBe(true);
 expect(screen.getByRole('button',{name:'Сезон 2'})).toBeDisabled();
});
it('shows dates on real second-season plans without fabricating published episode IDs or titles',()=>{
 render(<UpcomingSeasonEpisodes storyId="house-of-black-roses" published={2}/>);
 expect(screen.queryByText('Ночь без масок')).toBeNull();
 expect(screen.queryByText('Выход 06.01.2027')).toBeNull();
 expect(screen.getByText('Цена близости')).toBeInTheDocument();
 expect(screen.getByText('Выход 13.01.2027')).toBeInTheDocument();
 expect(document.querySelectorAll('.lumi-episode[data-state=planned]')).toHaveLength(3);
 expect(document.querySelectorAll('[data-episode-id]')).toHaveLength(0);
});
it('labels unscheduled season 2 as in development, no fake dates',()=>{
 render(<UpcomingSeasonEpisodes storyId="memory-for-two" published={0}/>);
 expect(screen.getAllByText('В разработке')).toHaveLength(5);
 expect(document.querySelectorAll('[data-release-at]')).toHaveLength(0);
});
it('keeps elapsed unpublished releases in development instead of asserting they launched',()=>{
 vi.setSystemTime(new Date('2027-01-13T00:01:00+03:00'));
 render(<SeasonScreen storyId="white-noise" hasProgress={false} onPlay={vi.fn()} onBack={vi.fn()}/>);
 const first=document.querySelectorAll('.lumi-episode[data-state=planned]')[0];
 expect(first).toHaveTextContent('В разработке');expect(first).not.toHaveAttribute('data-release-at');
});

it('shows White Noise and Roses mature ratings without standalone warning or age verification',()=>{
 const view=render(<SeasonScreen storyId="white-noise" hasProgress={false} onPlay={vi.fn()} onBack={vi.fn()}/>);
 expect(screen.getByText('18+')).toBeVisible();
 expect(screen.queryByText('Предупреждение о содержании')).toBeNull();
 view.rerender(<SeasonScreen storyId="house-of-black-roses" hasProgress={false} onPlay={vi.fn()} onBack={vi.fn()}/>);
 expect(screen.getByText('18+')).toBeVisible();
 expect(screen.queryByText('Предупреждение о содержании')).toBeNull();
 view.rerender(<SeasonScreen storyId="memory-for-two" hasProgress={false} onPlay={vi.fn()} onBack={vi.fn()}/>);
 expect(screen.queryByText('18+')).toBeNull();
});
