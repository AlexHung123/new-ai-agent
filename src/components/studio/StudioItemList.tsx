'use client';

import { useEffect, useState } from 'react';
import type { StudioItem, StudioJobStatus, StudioPin } from '@/lib/studio/types';
import { isStudioItemStale } from '@/lib/studio/stale';
import { studioStageLabel } from '@/lib/studio/instruction';
import { getAuthHeaders } from '@/lib/utils/auth';
import { appApiUrl } from '@/lib/studio/appPath';
import { isStudioImageItem } from './StudioItemPreview';
import { StudioItemMenu } from './StudioItemMenu';

function statusLabel(status: StudioJobStatus, stage?: string | null): string {
  if (status === 'queued') return 'Queued';
  if (status === 'running') return studioStageLabel(stage) || 'Generating';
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

function StudioItemThumbnail({ item }: { item: StudioItem }) {
  const [url, setUrl] = useState<string | null>(null);
  const canThumb =
    item.status === 'succeeded' && isStudioImageItem(item);

  useEffect(() => {
    if (!canThumb) {
      setUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    void (async () => {
      try {
        const res = await fetch(
          appApiUrl(`/api/studio/items/${encodeURIComponent(item.id)}/content`),
          { headers: getAuthHeaders() },
        );
        if (!res.ok) return;
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      } catch {
        // Keep the type icon if the thumbnail cannot load.
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [canThumb, item.id]);

  if (url) {
    return (
      <img
        className="studio-item-thumb"
        src={url}
        alt=""
      />
    );
  }
  return (
    <span className={`studio-item-icon is-${item.type}`} aria-hidden="true" />
  );
}

export function StudioItemList({
  items,
  onOpen,
  onDownload,
  onRename,
  onDelete,
  onRegenerate,
  onQuickRegenerate,
  onViewPrompt,
  currentPins = [],
}: {
  items: StudioItem[];
  onOpen: (item: StudioItem) => void;
  onDownload: (item: StudioItem) => void;
  onRename: (item: StudioItem) => void;
  onDelete: (item: StudioItem) => void;
  onRegenerate: (item: StudioItem) => void;
  onQuickRegenerate?: (item: StudioItem) => void;
  onViewPrompt: (item: StudioItem) => void;
  currentPins?: StudioPin[];
}) {
  if (items.length === 0) {
    return <p className="studio-item-empty">No Studio artifacts yet.</p>;
  }
  return (
    <ul className="studio-item-list">
      {items.map((item) => (
        <li key={item.id} className="studio-item">
          <StudioItemThumbnail item={item} />
          <div className="studio-item-main">
            <span className="studio-item-title">{item.title || 'Untitled'}</span>
            <span className="studio-item-meta">
              {item.source_count} {item.source_count === 1 ? 'source' : 'sources'} ·{' '}
              {relativeTime(item.updated_at || item.created_at)}
            </span>
            {item.status === 'failed' && item.last_error ? (
              <span className="studio-item-error">{item.last_error}</span>
            ) : null}
            {isStudioItemStale(item, currentPins) ? (
              <span className="studio-item-stale-row">
                <span className="studio-item-stale">Stale</span>
                {onQuickRegenerate ? (
                  <button
                    type="button"
                    className="studio-item-regenerate"
                    onClick={() => onQuickRegenerate(item)}
                  >
                    Regenerate
                  </button>
                ) : null}
              </span>
            ) : null}
          </div>
          <span
            className={`studio-item-status is-${item.status}`}
            title={item.last_error || item.stage || undefined}
          >
            {statusLabel(item.status, item.stage)}
          </span>
          <StudioItemMenu
            item={item}
            onOpen={() => onOpen(item)}
            onDownload={() => onDownload(item)}
            onRename={() => onRename(item)}
            onDelete={() => onDelete(item)}
            onRegenerate={() => onRegenerate(item)}
            onViewPrompt={() => onViewPrompt(item)}
          />
        </li>
      ))}
    </ul>
  );
}
