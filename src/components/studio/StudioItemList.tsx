'use client';

import type { StudioItem, StudioJobStatus } from '@/lib/studio/types';

function statusLabel(status: StudioJobStatus): string {
  if (status === 'queued') return 'Queued';
  if (status === 'running') return 'Generating';
  if (status === 'succeeded') return 'Ready';
  return 'Failed';
}

function relativeTime(iso: string): string {
  const ms = Date.now() - Date.parse(iso);
  const min = Math.round(ms / 60_000);
  if (!Number.isFinite(min) || min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.round(hr / 24)}d ago`;
}

export function StudioItemList({
  items,
  onOpen,
  onDownload,
  onDelete,
  onRegenerate,
}: {
  items: StudioItem[];
  onOpen: (item: StudioItem) => void;
  onDownload: (item: StudioItem) => void;
  onDelete: (item: StudioItem) => void;
  onRegenerate: (item: StudioItem) => void;
}) {
  if (items.length === 0) {
    return <p className="studio-item-empty">No Studio artifacts yet.</p>;
  }
  return (
    <ul className="studio-item-list">
      {items.map((item) => (
        <li key={item.id} className="studio-item">
          <span
            className={`studio-item-icon is-${item.type}`}
            aria-hidden="true"
          />
          <div className="studio-item-main">
            <span className="studio-item-title">{item.title || 'Untitled'}</span>
            <span className="studio-item-meta">
              {item.source_count} {item.source_count === 1 ? 'source' : 'sources'} ·{' '}
              {relativeTime(item.updated_at || item.created_at)}
            </span>
            {item.status === 'failed' && item.last_error ? (
              <span className="studio-item-error">{item.last_error}</span>
            ) : null}
          </div>
          <span
            className={`studio-item-status is-${item.status}`}
            title={item.last_error || undefined}
          >
            {statusLabel(item.status)}
          </span>
          <div className="studio-item-actions">
            <button
              type="button"
              disabled={item.status !== 'succeeded'}
              onClick={() => onOpen(item)}
            >
              Open
            </button>
            <button
              type="button"
              disabled={item.status !== 'succeeded'}
              onClick={() => onDownload(item)}
            >
              Download
            </button>
            <button type="button" onClick={() => onDelete(item)}>
              Delete
            </button>
            <button type="button" onClick={() => onRegenerate(item)}>
              Regenerate
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
