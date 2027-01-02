import {tr} from '../../i18n/language';
import { useState } from 'react';
import { createEpisodeRewindInvoice, getEpisodeRewindStatus } from '../../api/client';
import { trackEvent } from '../../analytics/events';
import { getTelegramContext, openTelegramInvoice } from '../../telegram/telegram';
import { EPISODE_RECAPS } from './episodeRecaps';

type EpisodeRecapProps = {
  episodeId: string;
  rewindPriceStars?: number;
  rewindUnavailable?: boolean;
  onRewindComplete?(episodeId: string): Promise<void> | void;
  onReread?(): void;
  onBack(): void;
};



const CONFIRM_ATTEMPTS = 8;

function delay(milliseconds: number): Promise<void> {
  return new Promise(resolve => window.setTimeout(resolve, milliseconds));
}

async function waitForRewind(initData: string, episodeId: string): Promise<boolean> {
  for (let attempt = 0; attempt < CONFIRM_ATTEMPTS; attempt += 1) {
    const status = await getEpisodeRewindStatus(initData, episodeId);
    if (status.applied) return true;
    if (attempt < CONFIRM_ATTEMPTS - 1) await delay(350);
  }
  return false;
}

export function EpisodeRecap({
  episodeId,
  rewindPriceStars = 49,
  rewindUnavailable = false,
  onRewindComplete,
  onReread,
  onBack,
}: EpisodeRecapProps) {
  const recap = EPISODE_RECAPS[episodeId as keyof typeof EPISODE_RECAPS];
  const freeRewind = rewindPriceStars === 0;
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [needsCheck, setNeedsCheck] = useState(false);
  const [notice, setNotice] = useState<string>();
  if (!recap) return null;

  async function finishRewind(initData: string): Promise<boolean> {
    setChecking(true);
    try {
      const applied = await waitForRewind(initData, episodeId);
      setNeedsCheck(!applied);
      if (!applied) {
        setNotice(freeRewind ? "Перезапуск ещё применяется. Нажмите «Проверить»." : "Оплата подтверждена, но перезапуск ещё применяется. Нажмите «Проверить».");
        return false;
      }
      setNotice("Эпизод перезапущен. Новые решения заменят прежнюю ветку сюжета.");
      void trackEvent('replay_started', { episodeId, offer: 'episode-rewind', priceStars: rewindPriceStars });
      await onRewindComplete?.(episodeId);
      return true;
    } finally {
      setChecking(false);
    }
  }

  async function handleRewindPurchase() {
    if (rewindUnavailable || !onRewindComplete || pending || checking || needsCheck) return;
    setPending(true);
    setNotice(undefined);
    setNeedsCheck(false);
    if (!freeRewind) void trackEvent('purchase_clicked', { episodeId, offer: 'episode-rewind', priceStars: rewindPriceStars });
    try {
      const { initData } = getTelegramContext();
      const invoice = await createEpisodeRewindInvoice(initData, episodeId);
      if (invoice.applied && invoice.priceStars === 0) {
        await finishRewind(initData);
        return;
      }
      if (!invoice.invoiceUrl) throw new Error('Missing rewind invoice');
      const status = await openTelegramInvoice(invoice.invoiceUrl);
      if (status === 'cancelled') {
        setNotice("Оплата отменена. Прогресс не изменён.");
        return;
      }
      if (status === 'failed') {
        setNotice("Telegram не завершил оплату. Прогресс не изменён.");
        return;
      }
      await finishRewind(initData);
    } catch {
      setNeedsCheck(true);
      setNotice("Не удалось подтвердить перезапуск. Нажмите «Проверить», чтобы загрузить актуальный прогресс.");
    } finally {
      setPending(false);
    }
  }

  async function handleCheck() {
    if (pending || checking) return;
    try {
      const { initData } = getTelegramContext();
      setNotice(undefined);
      const applied = await finishRewind(initData);
      if (!applied) setNotice("Перезапуск пока не подтверждён сервером.");
    } catch {
      setNeedsCheck(true);
      setNotice("Не удалось проверить перезапуск. Попробуйте ещё раз.");
    }
  }

  return (
    <main className="lumi-recap" aria-label={tr("Краткая сводка эпизода {0}",recap.number)}>
      <header className="lumi-topbar">
        <button className="lumi-icon-button" type="button" disabled={pending || checking || needsCheck} onClick={onBack} aria-label={tr("Назад")}>‹</button>
        <strong>LUMI</strong>
        <span className="lumi-topbar__spacer" />
      </header>
      <section className="lumi-recap__content">
        <p className="lumi-eyebrow">{tr("Ранее в LUMI · Эпизод {0}",recap.number)}</p>
        <h1>{tr(recap.title)}</h1>
        <p className="lumi-recap__lead">{tr("Коротко о главном перед продолжением истории.")}</p>
        <ol className="lumi-recap__events">
          {recap.points.map((point, index) => (
            <li key={point}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <p>{tr(point)}</p>
            </li>
          ))}
        </ol>
        <p className="lumi-recap__note">{tr("Ранее сделанные выборы сохранены. Сводка ничего не меняет в истории.")}</p>

        {onReread && <section className="lumi-reread-entry lumi-reread-entry--recap" aria-label={tr("Повторное чтение")}>
          <div><strong>{tr("Перечитать без изменения сюжета")}</strong><p>{tr("Бесплатно, по сохранённому маршруту. Другие варианты закрыты.")}</p></div>
          <button className="lumi-reread-action" type="button" disabled={pending || checking || needsCheck || confirming} onClick={onReread}>{tr("Перечитать с начала")}<span aria-hidden="true">→</span></button>
        </section>}

        {rewindUnavailable ? <p className="lumi-recap__note" role="status">{tr("Изменение сюжета временно недоступно. Сохранённый маршрут можно перечитать бесплатно.")}</p> : onRewindComplete ? (
          <section className="lumi-recap__rewind" aria-label={tr("Изменить события эпизода")}>
            {!confirming ? (
              <>
                <strong>{tr("Хотите изменить прошлые решения?")}</strong>
                <p>{freeRewind ? tr("Для твоего аккаунта повторное прохождение бесплатно.") : tr("Можно начать этот эпизод заново за Stars и выбрать другие варианты.")}</p>
                <button className="lumi-primary" type="button" disabled={needsCheck} onClick={() => setConfirming(true)}>
                  {freeRewind ? tr("Изменить события — бесплатно") : tr("Изменить события — {0} ⭐",rewindPriceStars)}
                </button>
              </>
            ) : (
              <>
                <strong>{tr("Переписать события эпизода?")}</strong>
                <p>{tr("{0} этот эпизод начнётся заново. Прогресс всех следующих эпизодов будет сброшен, потому что новые решения могут изменить дальнейший сюжет.",freeRewind ? tr("После подтверждения") : tr("После оплаты"))}</p>
                <button className="lumi-primary" type="button" disabled={pending || checking || needsCheck} onClick={() => void handleRewindPurchase()}>
                  {pending ? (freeRewind ? tr("Начинаем заново…") : tr("Открываем оплату…")) : (freeRewind ? tr("Начать заново бесплатно") : tr("Подтвердить за {0} ⭐",rewindPriceStars))}
                </button>
                <button className="lumi-recap__secondary" type="button" disabled={pending || checking || needsCheck} onClick={() => setConfirming(false)}>
                  {tr("Отмена")}
                </button>
              </>
            )}
            {needsCheck ? (
              <button className="lumi-recap__secondary" type="button" disabled={pending || checking} onClick={() => void handleCheck()}>
                {checking ? tr("Проверяем…") : tr("Проверить")}
              </button>
            ) : null}
            {notice ? <p className="lumi-recap__status" role="status">{notice && tr(notice)}</p> : null}
          </section>
        ) : null}

        <button className="lumi-primary" type="button" disabled={pending || checking || needsCheck} onClick={onBack}>{tr("Назад к эпизодам")}</button>
      </section>
    </main>
  );
}
