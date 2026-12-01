'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getAuthHeaders } from '@/lib/utils/auth';
import { appApiUrl } from '@/lib/studio/appPath';
import type { StudioItem } from '@/lib/studio/types';
import { isStudioImageItem } from './StudioItemPreview';
import { StudioArtifactView } from './StudioArtifactView';

export function StudioLightbox({
  item,
  onClose,
}: {
  item: StudioItem;
  onClose: () => void;
}) {
  const isImage = isStudioImageItem(item);
  const isHtml =
    item.type === 'html_poster' ||
    (!isImage && (item.content_type || '').includes('text/html'));
  const isInteractive = !isImage && !isHtml;
  const [zoom, setZoom] = useState(1);
  const [url, setUrl] = useState<string | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setZoom(1);
    setUrl(null);
    setHtml(null);
    setError(null);
    if (isInteractive) {
      return () => {
        cancelled = true;
      };
    }
    void (async () => {
      try {
        const res = await fetch(
          appApiUrl(`/api/studio/items/${encodeURIComponent(item.id)}/content`),
          { headers: getAuthHeaders() },
        );
        if (!res.ok) throw new Error(`Could not load artifact (${res.status})`);
        if (isImage) {
          const blob = await res.blob();
          objectUrl = URL.createObjectURL(blob);
          if (!cancelled) setUrl(objectUrl);
          else URL.revokeObjectURL(objectUrl);
          return;
        }
        const text = await res.text();
        if (!cancelled) setHtml(text);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load artifact');
        }
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.id, isImage, isInteractive]);

  return (
    <div className="studio-lightbox-backdrop" role="presentation" onClick={onClose}>
      <div
        className="studio-lightbox"
        role="dialog"
        aria-modal="true"
        aria-label={item.title || 'Studio artifact'}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="studio-lightbox-bar">
          <h2>{item.title || 'Untitled'}</h2>
          {isImage ? (
            <div className="studio-lightbox-zoom">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((value) => Math.max(0.5, Math.round((value - 0.25) * 100) / 100))}
              >
                −
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((value) => Math.min(3, Math.round((value + 0.25) * 100) / 100))}
              >
                +
              </button>
            </div>
          ) : null}
          <button type="button" className="studio-dialog-close" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        {error ? (
          <p className="studio-lightbox-error">{error}</p>
        ) : isInteractive ? (
          <div className="studio-lightbox-artifact">
            <StudioArtifactView item={item} />
          </div>
        ) : isImage && url ? (
          <div className="studio-lightbox-canvas">
            <img
              src={url}
              alt={item.title || 'Infographic'}
              style={{ transform: `scale(${zoom})` }}
            />
          </div>
        ) : html ? (
          <iframe
            className="studio-lightbox-frame"
            title={item.title || 'HTML poster'}
            sandbox="allow-scripts"
            srcDoc={html}
          />
        ) : (
          <p className="studio-lightbox-error">Loading artifact…</p>
        )}
      </div>
    </div>
  );
}
