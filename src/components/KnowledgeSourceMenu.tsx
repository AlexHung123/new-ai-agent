import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

export default function KnowledgeSourceMenu({
  label,
  canRename,
  canRemove,
  renameLabel = 'Rename',
  removeLabel = 'Remove',
  onRename,
  onRemove,
}: {
  label: string;
  canRename: boolean;
  canRemove: boolean;
  renameLabel?: string;
  removeLabel?: string;
  onRename: () => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);
  if (!canRename && !canRemove) return null;
  return (
    <div className="writing-knowledge-source-menu" ref={rootRef}>
      <button
        type="button"
        className="writing-knowledge-source-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${label}`}
        title="Actions"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        <MoreHorizontal size={14} />
      </button>
      {open ? (
        <div className="writing-knowledge-source-menu-pop" role="menu">
          {canRename ? (
            <button
              type="button"
              role="menuitem"
              onClick={(event) => {
                event.stopPropagation();
                setOpen(false);
                onRename();
              }}
            >
              {renameLabel}
            </button>
          ) : null}
          {canRemove ? (
            <button
              type="button"
              role="menuitem"
              className="is-danger"
              onClick={(event) => {
                event.stopPropagation();
                setOpen(false);
                onRemove();
              }}
            >
              {removeLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
