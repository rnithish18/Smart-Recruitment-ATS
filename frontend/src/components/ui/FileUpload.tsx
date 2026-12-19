import React, { useId, useRef } from 'react';
import { Upload } from 'lucide-react';
import { useRuntimeConfig } from '../../context/RuntimeContext';
import { Button } from './Button';

export interface FileUploadProps {
  label: string;
  accept?: string;
  hint?: string;
  error?: string;
  fileName?: string | null;
  disabled?: boolean;
  onFileSelect: (file: File) => void;
}

export function FileUpload({
  label,
  accept = '.pdf,.docx',
  hint,
  error,
  fileName,
  disabled,
  onFileSelect,
}: FileUploadProps) {
  const { maxUploadMb } = useRuntimeConfig();
  const resolvedHint = hint ?? `PDF or DOCX up to ${maxUploadMb} MB`;
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelect(file);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-[13px] font-medium text-[var(--color-text)]">
        {label}
      </label>
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-dashed bg-[var(--color-surface)] px-4 py-3 ${
          error ? 'border-[var(--color-danger)]' : 'border-[var(--color-input-border)]'
        }`}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] text-[var(--color-text)]">
            {fileName ?? 'No file selected'}
          </p>
          <p id={hintId} className="text-[12px] text-[var(--color-text-muted)]">{resolvedHint}</p>
        </div>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : hintId}
          onChange={handleChange}
          className="sr-only"
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-4 w-4" />
          Choose file
        </Button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-[12px] text-[var(--color-danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
