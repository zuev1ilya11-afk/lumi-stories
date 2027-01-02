import {tr} from '../../i18n/language';
import type { Choice } from '../../story/schema';

type ChoiceListProps = {
  choices: Choice[];
  disabled: boolean;
  selected?: string;
  canonicalChoiceId?: string|null;
  onChoose(choiceId: string): Promise<void> | void;
};

export function ChoiceList({ choices, disabled, selected, canonicalChoiceId, onChoose }: ChoiceListProps) {
  if (choices.length === 0) return null;
  return (
    <div className="lumi-choices" role="group" aria-label={tr("Выбор")}>
      {choices.map((choice) => {
        const restricted=canonicalChoiceId!==undefined,locked=restricted&&choice.id!==canonicalChoiceId;
        return (
        <button
          className="lumi-choice"
          type="button"
          key={choice.id}
          disabled={disabled||locked}
          data-selected={selected === choice.id}
          data-replay-choice={restricted?(locked?'locked':'original'):undefined}
          aria-label={restricted?`${choice.text} · ${tr(locked?"Другой вариант закрыт":"Твой прежний выбор")}`:undefined}
          onClick={() => {if(!disabled&&!locked)void onChoose(choice.id);}}
        >
          <span>{choice.text}</span><span aria-hidden="true">{restricted?(locked?'🔒':'✓'):'›'}</span>
        </button>
      );})}
    </div>
  );
}
