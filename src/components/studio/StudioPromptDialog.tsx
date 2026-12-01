'use client';

import { useId } from 'react';
import { X } from 'lucide-react';
import type { StudioItem } from '@/lib/studio/types';
import { formatKnowledgePin } from '@/lib/knowledge/library';
import { sortStudioPins } from '@/lib/studio/instruction';

export function StudioPromptDialog({
  item,
  onClose,
}: {
  item: StudioItem;
  onClose: () => void;
}) {
  const titleId = useId();
  const pins = sortStudioPins(item.pins || []);
  const instruction = (item.instruction || '').trim();

  return (
    <div className="studio-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="studio-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="studio-dialog-header">
          <h2 id={titleId}>Prompt and sources</h2>
          <button type="button" className="studio-dialog-close" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="studio-dialog-field">
          <span>Prompt</span>
          {instruction ? (
            <pre className="studio-prompt-pre">{instruction}</pre>
          ) : (
            <p className="studio-dialog-hint">No prompt was stored for this artifact.</p>
          )}
        </div>
        <div className="studio-dialog-field">
          <span>Sources</span>
          {pins.length === 0 ? (
            <p className="studio-dialog-hint">No sources were stored for this artifact.</p>
          ) : (
            <ul className="studio-prompt-sources">
              {pins.map((pin) => (
                <li key={formatKnowledgePin(pin)}>{formatKnowledgePin(pin)}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="studio-dialog-footer">
          <button type="button" className="studio-dialog-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
