'use client';

import { useEffect, useRef, useState } from 'react';
import type { StudioItem } from '@/lib/studio/types';

export function StudioItemMenu({
  item,
  onOpen,
  onDownload,
  onRename,
  onDelete,
  onRegenerate,
  onViewPrompt,
}: {
  item: StudioItem;
  onOpen: () => void;
  onDownload: () => void;
  onRename: () => void;
  onDelete: () => void;
  onRegenerate: () => void;
  onViewPrompt: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const ready = item.status === 'succeeded';

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const run = (action: () => void, enabled = true) => {
    if (!enabled) return;
    setOpen(false);
    action();
  };

  return (
    <div className="studio-item-menu" ref={rootRef}>
      <button
        type="button"
        className="studio-item-menu-trigger"
        aria-label="Artifact actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        ⋯
      </button>
      {open ? (
        <div className="studio-item-menu-list" role="menu">
          <button type="button" role="menuitem" disabled={!ready} onClick={() => run(onOpen, ready)}>
            Open
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!ready}
            onClick={() => run(onDownload, ready)}
          >
            Download
          </button>
          <button type="button" role="menuitem" onClick={() => run(onRename)}>
            Rename
          </button>
          <button type="button" role="menuitem" onClick={() => run(onDelete)}>
            Delete
          </button>
          <button type="button" role="menuitem" onClick={() => run(onRegenerate)}>
            Regenerate
          </button>
          <button type="button" role="menuitem" onClick={() => run(onViewPrompt)}>
            View prompt and sources
          </button>
        </div>
      ) : null}
    </div>
  );
}
