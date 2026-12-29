import { foldText } from '@finance-tracker/core';
import { Check, Search } from 'lucide-react';
import { type KeyboardEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Lists longer than this get a box to search them. */
const SEARCH_FROM = 9;

const OPTION_CLASS =
  'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-line focus-visible:bg-line focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink focus-visible:ring-inset disabled:opacity-50';

export interface Option {
  value: string;
  label: string;
  /** Options of the same group sit together under its name. */
  group?: string;
  /** Takes the choice away, rather than being one. */
  clears?: boolean;
}

interface OptionListProps {
  options: Option[];
  /** The one in use, if any. */
  value?: string | undefined;
  onChoose: (value: string) => void;
  searchLabel: string;
  disabled?: boolean;
}

/** The options of a popover: one press chooses. The arrow keys move between them. */
export function OptionList({ options, value, onChoose, searchLabel, disabled }: OptionListProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const wanted = foldText(search.trim());
  const shown = options.filter((option) => foldText(option.label).includes(wanted));
  const groups = [...new Set(shown.map((option) => option.group))];

  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const items: Element[] = [...(list.current?.querySelectorAll('input, button') ?? [])];
    const index = document.activeElement ? items.indexOf(document.activeElement) : -1;
    const next = items[(index + step + items.length) % items.length];
    if (next instanceof HTMLElement) next.focus();
  }

  return (
    // The keys only move the focus between controls that work without them.
    // biome-ignore lint/a11y/noStaticElementInteractions: see above
    <div ref={list} onKeyDown={onKeyDown} className="w-63">
      {options.length >= SEARCH_FROM && (
        <label className="flex h-10 items-center gap-2 border-line border-b px-3 text-muted">
          <Search aria-hidden className="size-4 shrink-0" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label={searchLabel}
            placeholder={searchLabel}
            autoComplete="off"
            className="h-full min-w-0 flex-1 bg-transparent text-ink text-sm outline-none placeholder:text-muted"
          />
        </label>
      )}
      <div className="max-h-[min(21rem,52vh)] overflow-y-auto p-1.5">
        {groups.map((group) => (
          <div
            key={group ?? ''}
            className="not-first:mt-1 not-first:border-line not-first:border-t"
          >
            {group && <p className="px-2.5 pt-2 pb-1 text-muted text-xs">{group}</p>}
            <ul>
              {shown
                .filter((option) => option.group === group)
                .map((option) => (
                  <li key={option.value}>
                    <button
                      type="button"
                      aria-pressed={option.clears ? undefined : option.value === value}
                      disabled={disabled}
                      onClick={() => onChoose(option.value)}
                      className={`${OPTION_CLASS} ${option.clears ? 'text-loss' : ''}`}
                    >
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      {option.value === value && !option.clears && (
                        <Check aria-hidden className="size-4 shrink-0" />
                      )}
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ))}
        {shown.length === 0 && (
          <p role="status" className="px-2.5 py-3 text-center text-muted text-xs">
            {t('common.nothingFound')}
          </p>
        )}
      </div>
    </div>
  );
}
