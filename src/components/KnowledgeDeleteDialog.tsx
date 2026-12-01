'use client';

import { useId } from 'react';
import { X } from 'lucide-react';

type Props = {
  open: boolean;
  copy: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export default function KnowledgeDeleteDialog({
  open,
  copy,
  busy,
  onClose,
  onConfirm,
}: Props) {
  const titleId = useId();
  if (!open) return null;

  return (
    <div
      className="knowledge-dialog-backdrop"
      role="presentation"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="knowledge-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="knowledge-dialog-header">
          <div>
            <h2 id={titleId}>Delete</h2>
            <p>{copy}</p>
          </div>
          <button
            type="button"
            className="knowledge-dialog-close"
            onClick={onClose}
            aria-label="Close"
            disabled={busy}
          >
            <X size={16} />
          </button>
        </div>
        <div className="knowledge-dialog-actions">
          <button
            type="button"
            className="knowledge-btn-secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="knowledge-btn knowledge-btn-danger"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
