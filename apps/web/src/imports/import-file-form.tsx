import {
  type Account,
  type ImportFileInput,
  type ImportPreview,
  MAX_IMPORT_FILE_BYTES,
} from '@finance-tracker/core';
import { FileUp, Folder } from 'lucide-react';
import { type DragEvent, type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button, buttonClass } from '../components/button.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { SelectField } from '../components/select-field.tsx';
import { decodeFile } from './decode-file.ts';
import { usePreviewImport } from './queries.ts';

/** API errors shown under the field they concern rather than below the form. */
const ACCOUNT_ERRORS = new Set(['unknown_account', 'account_archived', 'currency_mismatch']);
const FILE_ERRORS = new Set([
  'file_too_large',
  'unknown_format',
  'no_statement',
  'several_statements',
  'unsupported_currency',
  'invalid_row',
]);

// The browser draws its own file button in its own language, so the input is hidden and this
// label, which opens it, looks like a button instead. The focus ring follows the input.
const FILE_BUTTON_CLASS = `${buttonClass('secondary')} shrink-0 cursor-pointer whitespace-nowrap has-focus-visible:outline-2 has-focus-visible:outline-ink has-focus-visible:outline-offset-2`;

interface ImportFileFormProps {
  /** The active accounts, sorted by name. */
  accounts: Account[];
  /** Called with the file sent and what importing it would do. */
  onPreview: (file: ImportFileInput, preview: ImportPreview) => void;
}

/** Chooses the account and the file, reads the file in the browser and asks for a preview. */
export function ImportFileForm({ accounts, onPreview }: ImportFileFormProps) {
  const { t } = useTranslation();
  const id = useId();
  // With a single account there is nothing to choose.
  const [accountId, setAccountId] = useState(accounts.length === 1 ? (accounts[0]?.id ?? '') : '');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<{ account?: string; file?: string }>({});
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const preview = usePreviewImport();

  const code = preview.error instanceof ApiError ? preview.error.code : '';
  const accountError = ACCOUNT_ERRORS.has(code) ? errorMessage(preview.error, t) : null;
  const fileError = errors.file ?? (FILE_ERRORS.has(code) ? serverFileError() : null);
  const formError =
    preview.error && !accountError && !FILE_ERRORS.has(code)
      ? errorMessage(preview.error, t)
      : null;
  const busy = reading || preview.isPending;

  /** What the server found wrong with the file. */
  function serverFileError() {
    const { error } = preview;
    if (error instanceof ApiError && error.code === 'invalid_row') {
      // The path is "content.<row>", counting the file's transactions from 1.
      const row = error.issues[0]?.path.split('.')[1];
      if (row) return t('imports.form.invalidRow', { row });
    }
    return errorMessage(error, t);
  }

  function changeFile(next: File | null) {
    setFile(next);
    // What was wrong was about the previous file.
    setErrors(({ account }) => ({ account }));
    preview.reset();
  }

  function drop(event: DragEvent) {
    // Without this the browser would open the file in place of the app.
    event.preventDefault();
    setDragging(false);
    const [dropped] = event.dataTransfer.files;
    if (dropped) changeFile(dropped);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    preview.reset();
    const found: typeof errors = {};
    if (!accountId) found.account = t('imports.form.accountMissing');
    if (!file) found.file = t('imports.form.fileMissing');
    else if (file.size === 0) found.file = t('imports.form.fileEmpty');
    else if (file.size > MAX_IMPORT_FILE_BYTES) found.file = t('errors.file_too_large');
    setErrors(found);
    if (!file || found.account || found.file) return;

    setReading(true);
    let content: string;
    try {
      content = decodeFile(await file.arrayBuffer());
    } catch {
      setErrors({ file: t('imports.form.fileUnreadable') });
      return;
    } finally {
      setReading(false);
    }
    const input = { accountId, fileName: file.name, content };
    preview.mutate(input, { onSuccess: (result) => onPreview(input, result) });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {/* The button does the same as dropping, so the area needs no role of its own. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: dropping is only a shortcut */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={`flex flex-col items-center rounded-[14px] border-[1.5px] border-dashed px-6 py-8 text-center transition-colors ${dragging ? 'border-ink bg-line/60' : 'border-line-strong bg-card'}`}
      >
        <FileUp aria-hidden className="size-6 text-muted" />
        <p id={`${id}-file-label`} className="sr-only">
          {t('imports.form.file')}
        </p>
        <p id={`${id}-file-name`} className="mt-2.5 max-w-full break-words font-semibold text-sm">
          {file?.name ?? t('imports.form.dropHere')}
        </p>
        <p id={`${id}-file-hint`} className="mt-1 text-muted text-xs">
          {t('imports.form.fileHint')}
        </p>
        <label className={`mt-3.5 ${FILE_BUTTON_CLASS}`}>
          <Folder aria-hidden className="size-4" />
          {t('imports.form.chooseFile')}
          <input
            type="file"
            accept=".ofx"
            onChange={(event) => changeFile(event.target.files?.[0] ?? null)}
            // Named "Arquivo" like the other fields, and described by the file chosen.
            aria-labelledby={`${id}-file-label`}
            aria-invalid={Boolean(fileError)}
            aria-describedby={`${id}-file-name ${id}-file-hint${fileError ? ` ${id}-file-error` : ''}`}
            className="sr-only"
          />
        </label>
        {fileError && (
          <p id={`${id}-file-error`} role="alert" className={FIELD_ERROR_CLASS}>
            {fileError}
          </p>
        )}
      </div>

      <div className="max-w-md">
        <SelectField
          label={t('imports.form.account')}
          value={accountId}
          onChange={setAccountId}
          error={errors.account ?? accountError}
        >
          {accounts.length > 1 && <option value="">{t('imports.form.chooseAccount')}</option>}
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </SelectField>
      </div>

      {formError && (
        <p role="alert" className={FIELD_ERROR_CLASS}>
          {formError}
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? t('imports.form.reading') : t('imports.form.submit')}
        </Button>
      </div>
    </form>
  );
}
