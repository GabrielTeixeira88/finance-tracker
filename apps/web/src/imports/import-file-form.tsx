import {
  type Account,
  type ImportFileInput,
  type ImportPreview,
  MAX_IMPORT_FILE_BYTES,
} from '@finance-tracker/core';
import { FileUp } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button, buttonClass } from '../components/button.tsx';
import { FIELD_ERROR_CLASS, LABEL_CLASS } from '../components/form-styles.ts';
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
const FILE_BUTTON_CLASS = `${buttonClass('secondary')} shrink-0 cursor-pointer whitespace-nowrap has-focus-visible:outline-2 has-focus-visible:outline-accent-600 has-focus-visible:outline-offset-2`;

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
    <form onSubmit={submit} noValidate className="flex max-w-md flex-col gap-4">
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

      <div>
        <p id={`${id}-file-label`} className={LABEL_CLASS}>
          {t('imports.form.file')}
        </p>
        <div className="flex min-w-0 items-center gap-3">
          <label className={FILE_BUTTON_CLASS}>
            <FileUp aria-hidden className="size-4" />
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
          <span id={`${id}-file-name`} className="min-w-0 truncate text-sm">
            {file?.name ?? (
              <span className="text-paper-600 dark:text-paper-400">{t('imports.form.noFile')}</span>
            )}
          </span>
        </div>
        <p id={`${id}-file-hint`} className="mt-1 text-sm text-paper-600 dark:text-paper-400">
          {t('imports.form.fileHint')}
        </p>
        {fileError && (
          <p id={`${id}-file-error`} role="alert" className={FIELD_ERROR_CLASS}>
            {fileError}
          </p>
        )}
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
