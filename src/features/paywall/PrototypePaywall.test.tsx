import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrototypePaywall } from './PrototypePaywall';

const mocks = vi.hoisted(() => ({
  trackEvent: vi.fn(),
  createSeasonInvoice: vi.fn(),
  getPaymentStatus: vi.fn(),
  getTelegramContext: vi.fn(),
  openTelegramInvoice: vi.fn(),
}));

vi.mock('../../analytics/events', () => ({ trackEvent: mocks.trackEvent }));
vi.mock('../../api/client', () => ({
  createSeasonInvoice: mocks.createSeasonInvoice,
  getPaymentStatus: mocks.getPaymentStatus,
}));
vi.mock('../../telegram/telegram', () => ({
  getTelegramContext: mocks.getTelegramContext,
  openTelegramInvoice: mocks.openTelegramInvoice,
}));

describe('PrototypePaywall', () => {
  beforeEach(() => {
    Object.values(mocks).forEach(mock => mock.mockReset());
    mocks.getTelegramContext.mockReturnValue({ initData: 'signed' });
    mocks.createSeasonInvoice.mockResolvedValue({ season1Owned: false, priceStars: 149, invoiceUrl: 'https://t.me/$invoice' });
    mocks.getPaymentStatus.mockResolvedValue({ season1Owned: true, priceStars: 149 });
    mocks.openTelegramInvoice.mockResolvedValue('paid');
  });

  it('shows a real Telegram Stars offer', () => {
    render(<PrototypePaywall priceStars={149} />);
    expect(screen.getByText('149 ⭐', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText(/Telegram Stars/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Купить за 149 ⭐' })).toBeInTheDocument();
  });

  it('opens Telegram invoice and unlocks only after server ownership is confirmed', async () => {
    const onPurchased = vi.fn();
    render(<PrototypePaywall priceStars={149} onPurchased={onPurchased} />);
    fireEvent.click(screen.getByRole('button', { name: 'Купить за 149 ⭐' }));
    await waitFor(() => expect(mocks.createSeasonInvoice).toHaveBeenCalledWith('signed', 'last-online', 'season-1'));
    expect(mocks.openTelegramInvoice).toHaveBeenCalledWith('https://t.me/$invoice');
    await waitFor(() => expect(mocks.getPaymentStatus).toHaveBeenCalledWith('signed', 'last-online', 'season-1'));
    await waitFor(() => expect(onPurchased).toHaveBeenCalledOnce());
  });

  it('does not unlock when the Telegram invoice is cancelled', async () => {
    mocks.openTelegramInvoice.mockResolvedValue('cancelled');
    const onPurchased = vi.fn();
    render(<PrototypePaywall onPurchased={onPurchased} />);
    fireEvent.click(screen.getByRole('button', { name: 'Купить за 149 ⭐' }));
    expect(await screen.findByText('Оплата отменена. Доступ не изменён.')).toBeVisible();
    expect(onPurchased).not.toHaveBeenCalled();
    expect(mocks.getPaymentStatus).not.toHaveBeenCalled();
  });
  it('keeps a safe status-check action when connectivity fails after Telegram accepts the payment', async () => {
    mocks.getPaymentStatus.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ season1Owned: true, priceStars: 149 });
    const onPurchased = vi.fn();
    render(<PrototypePaywall onPurchased={onPurchased} />);
    fireEvent.click(screen.getByRole('button', { name: 'Купить за 149 ⭐' }));
    const check = await screen.findByRole('button', { name: 'Проверить оплату' });
    expect(screen.queryByRole('button', { name: 'Купить за 149 ⭐' })).not.toBeInTheDocument();
    fireEvent.click(check);
    await screen.findByText(/Не удалось проверить оплату/);
    fireEvent.click(screen.getByRole('button', { name: 'Проверить оплату' }));
    await waitFor(() => expect(onPurchased).toHaveBeenCalledOnce());
    expect(mocks.createSeasonInvoice).toHaveBeenCalledOnce();
  });

});

it('requires a new reader confirmation if the server quote changed',async()=>{
 mocks.getTelegramContext.mockReturnValue({initData:'signed'});
 mocks.createSeasonInvoice.mockResolvedValue({season1Owned:false,priceStars:299,invoiceUrl:'https://t.me/$new'});
 mocks.openTelegramInvoice.mockClear();
 render(<PrototypePaywall priceStars={149}/>);
 fireEvent.click(screen.getByRole('button',{name:'Купить за 149 ⭐'}));
 await screen.findByRole('button',{name:'Купить за 299 ⭐'});
 expect(mocks.openTelegramInvoice).not.toHaveBeenCalled();
});

import {setLanguage,type Language} from '../../i18n/language';
it.each<[Language,string]>([['ru','Сезон 2'],['en','Season 2'],['ko','시즌 2'],['de','Staffel 2']])('explicitly identifies paid season 2 in %s without modifying amount', (language,label)=>{
 setLanguage(language);
 const view=render(<PrototypePaywall storyId="house-of-black-roses" seasonId="season-2" priceStars={237}/>);
 try{
  expect(view.container.querySelector('.lumi-eyebrow')).toHaveTextContent(label);
  expect(view.container.querySelector('.lumi-paywall__offer strong')).toHaveTextContent(label);
  expect(view.container.querySelector('.lumi-paywall__offer span')).toHaveTextContent('237 ⭐');
 }finally{view.unmount();setLanguage('ru');}
});
it('keeps the existing ordinary season 1 offer wording and configured amount',()=>{
 setLanguage('ru');const view=render(<PrototypePaywall storyId="last-online" seasonId="season-1" priceStars={173}/>);
 expect(view.container.querySelector('.lumi-eyebrow')).not.toHaveTextContent('Сезон 2');
 expect(view.container.querySelector('.lumi-paywall__offer strong')).toHaveTextContent('Полный сезон');
 expect(screen.getByRole('button',{name:'Купить за 173 ⭐'})).toBeVisible();
});
