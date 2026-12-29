import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface ImportStepsBarProps {
  /** What the first step asks for: a file, or days to sync. */
  source: 'file' | 'pluggy';
  /** How many steps are done: 0 while choosing, 1 while reviewing, 2 once imported. */
  done: 0 | 1 | 2;
}

/** The two steps of an import, with the one being done now filled in. */
export function ImportStepsBar({ source, done }: ImportStepsBarProps) {
  const { t } = useTranslation();

  return (
    <ol className="mb-4.5 flex gap-1.5">
      {([source, 'review'] as const).map((step, index) => (
        <li
          key={step}
          aria-current={index === done ? 'step' : undefined}
          className={`flex flex-1 items-center gap-2 rounded-[10px] px-3 py-2.5 text-xs ${index === done ? 'bg-ink text-page' : index < done ? 'bg-sunk text-ink' : 'bg-sunk text-muted'}`}
        >
          <span
            className={`grid size-5 place-items-center rounded-full border text-[11px] ${index < done ? 'border-ink bg-ink text-page' : 'border-current'}`}
          >
            {index < done ? <Check aria-hidden className="size-3" /> : index + 1}
          </span>
          {t(`imports.steps.${step}`)}
        </li>
      ))}
    </ol>
  );
}
