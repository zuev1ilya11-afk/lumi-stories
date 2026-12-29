import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import * as api from '../../api/season2';
import { SeasonScreen } from './SeasonScreen';

const access={episodePreviewFree:true as const,season2Owned:false as const};
const props={hasProgress:true,currentEpisodeId:'last-online-s1-e2',onPlay:vi.fn(),onBack:vi.fn(),season2InitData:'signed-test',onOpenSeason2:vi.fn()};
afterEach(()=>{vi.restoreAllMocks();vi.clearAllMocks();});

it('does not open season 2 for an unfinished season, while waiting or after server denial',async()=>{
 const get=vi.spyOn(api,'season2Request').mockResolvedValue({...access,status:'blocked'});
 render(<SeasonScreen {...props}/>);
 const gate=screen.getByRole('button',{name:'Сезон 2'});
 expect(gate).toBeDisabled();
 await screen.findByText('После завершения первого сезона');
 expect(gate).toBeDisabled();
 fireEvent.click(gate);
 expect(props.onOpenSeason2).not.toHaveBeenCalled();
 expect(get).toHaveBeenCalledWith('signed-test',undefined,expect.any(AbortSignal));
});

it.each([{...access,status:'eligible' as const},{...access,status:'confirm' as const,ending:'self' as const}])('unlocks only after the backend attests $status',async snapshot=>{
 vi.spyOn(api,'season2Request').mockResolvedValue(snapshot);
 render(<SeasonScreen {...props} currentEpisodeId="last-online-s1-e5" episodeCompleted/>);
 const gate=screen.getByRole('button',{name:'Сезон 2'});
 expect(gate).toBeDisabled();
 await waitFor(()=>expect(gate).toBeEnabled());
 fireEvent.click(gate);
 expect(props.onOpenSeason2).toHaveBeenCalledOnce();
});

it('leaves access disabled on an unavailable endpoint and enables after explicit retry',async()=>{
 const get=vi.spyOn(api,'season2Request').mockRejectedValueOnce(Error('offline')).mockResolvedValue({...access,status:'eligible'});
 render(<SeasonScreen {...props}/>);
 const gate=screen.getByRole('button',{name:'Сезон 2'});
 await screen.findByText('Не удалось загрузить историю.');
 expect(gate).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'Повторить'}));
 await waitFor(()=>expect(gate).toBeEnabled());
 expect(get).toHaveBeenCalledTimes(2);
});
