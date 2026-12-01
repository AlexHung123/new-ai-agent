'use client';

import { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';

const MAX_TITLE_CHARS = 200;

export function StudioRenameDialog({
  open,
  title,
  busy,
  error,
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (title: string) => void;
}) {
  const titleId = useId();
  const [value, setValue] = useState(title);

  useEffect(() => {
    if (!open) return;
    setValue(title);
  }, [open, title]);

  if (!open) return null;
  const trimmed = value.trim();

  return (
    <div className="studio-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="studio-dialog studio-dialog-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="studio-dialog-header">
          <h2 id={titleId}>Rename</h2>
          <button type="button" className="studio-dialog-close" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <label className="studio-dialog-field">
          <span>Title</span>
          <input
            value={value}
            maxLength={MAX_TITLE_CHARS}
            onChange={(event) => setValue(event.target.value)}
            autoFocus
          />
        </label>
        {error ? <p className="studio-dialog-error">{error}</p> : null}
        <div className="studio-dialog-footer">
          <button type="button" className="studio-dialog-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="studio-dialog-primary"
            disabled={busy || !trimmed}
            onClick={() => onSave(trimmed)}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
