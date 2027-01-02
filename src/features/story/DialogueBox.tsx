import {tr} from '../../i18n/language';
import type { Beat } from '../../story/schema';
type Props = {
  children?: React.ReactNode;
  beat: Beat; visibleText: string; complete: boolean; index: number; total: number;
  canTap: boolean; disabled: boolean; onTap(): void;
  completedExit?: { label: string; disabled?: boolean; onExit(): void };
};
// iOS may hide its scrollbar. Show the hint only while more text remains below.
export function followOverflow(copy: HTMLDivElement | null) {
  if (!copy) return;
  const sync = () => copy.toggleAttribute('data-more', copy.scrollTop + copy.clientHeight < copy.scrollHeight - 1);
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync);
  observer?.observe(copy);
  Array.from(copy.children).forEach(child => observer?.observe(child));
  copy.addEventListener('scroll', sync, { passive: true });
  // A translated entrance can temporarily increase scrollHeight without resizing the box.
  copy.addEventListener('animationend', sync);
  copy.addEventListener('animationcancel', sync);
  sync();
  return () => {
    copy.removeEventListener('scroll', sync);
    copy.removeEventListener('animationend', sync);
    copy.removeEventListener('animationcancel', sync);
    observer?.disconnect();
    copy.removeAttribute('data-more');
  };
}

export function DialogueBox({ beat, visibleText, complete, index, total, canTap, disabled, onTap, children, completedExit }: Props) {
  const dialogue = <section className={`lumi-dialogue lumi-dialogue--${beat.speaker ? 'dialogue' : 'narrative'}`} data-kind={beat.speaker ? 'dialogue' : 'narrative'} data-complete={complete}>
    {beat.speaker ? <strong className="lumi-dialogue__speaker">{beat.speaker}</strong> : null}
    <div key={beat.text} className="lumi-dialogue__copy" tabIndex={canTap ? 0 : undefined} ref={complete && canTap ? followOverflow : undefined} onClick={event => { if (event.detail < 2 && canTap && !disabled) onTap(); }}>
      <p aria-live={complete ? "polite" : "off"} aria-atomic="true">{visibleText || '\u00a0'}{!complete ? <span className="lumi-text-cursor" aria-hidden="true" /> : null}</p>
    </div>
    <div className="lumi-dialogue__footer">
      <span className="lumi-beat-progress" aria-label={tr("Фрагмент {0} из {1}",index+1,total)}><i style={{ width: `${((index + 1) / total) * 100}%` }} /></span>
      {canTap ? <button className="lumi-dialogue__advance" type="button" aria-label={completedExit?.label ?? tr("Продолжить")} disabled={disabled || completedExit?.disabled}
        onClick={event => { if (event.detail < 2) { if (completedExit) completedExit.onExit(); else onTap(); } }}><span>{disabled ? tr("Сохраняем…") : completedExit?.label ?? (complete ? tr("Далее") : tr("Показать текст"))}</span><span aria-hidden="true">›</span></button> : <small>{tr("Твой выбор")}</small>}
    </div>
  </section>;
  if (canTap) return dialogue;
  // Text and answers are sibling regions of the same scrollable surface.
  return <div className={`lumi-choice-panel lumi-dialogue--${beat.speaker ? 'dialogue' : 'narrative'}`}>
    {dialogue}
    {children}
  </div>;
}
