'use client';

import { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';

export function StudioHtmlPosterDialog({
  open,
  busy,
  error,
  onClose,
  onGenerate,
}: {
  open: boolean;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onGenerate: (input: { instruction: string }) => void;
}) {
  const titleId = useId();
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    setDescription('');
  }, [open]);

  if (!open) return null;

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
          <h2 id={titleId}>HTML poster</h2>
          <button
            type="button"
            className="studio-dialog-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>
        <label className="studio-dialog-field">
          <span>Optional guidance</span>
          <textarea
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Tone, emphasis, or sections to include. Leave blank to use the pinned sources."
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
            disabled={busy}
            onClick={() => onGenerate({ instruction: description.trim() })}
          >
            {busy ? 'Generating…' : 'Generate now'}
          </button>
        </div>
      </div>
    </div>
  );
}
