'use client';

import { useEffect, useState } from 'react';
import { getAuthHeaders } from '@/lib/utils/auth';
import { appApiUrl } from '@/lib/studio/appPath';
import type { StudioItem } from '@/lib/studio/types';
import { StudioHtmlEmbed } from './StudioHtmlEmbed';
import { StudioArtifactView } from './StudioArtifactView';
import { isStudioImplementedType } from '@/lib/studio/types';

export function isStudioImageItem(item?: StudioItem | null): boolean {
  if (!item) return false;
  if ((item.content_type || '').startsWith('image/')) return true;
  if (item.type === 'infographic' && !(item.content_type || '').includes('text/html')) {
    return true;
  }
  return false;
}

export function StudioItemPreview({
  itemId,
  item,
  onBack,
}: {
  itemId: string;
  item?: StudioItem | null;
  onBack?: () => void;
}) {
  if (item && isStudioImageItem(item)) {
    return <StudioImageEmbed itemId={itemId} title={item.title} onBack={onBack} />;
  }
  if (
    item?.type === 'html_poster' ||
    (item?.content_type || '').includes('text/html')
  ) {
    return <StudioHtmlEmbed itemId={itemId} onBack={onBack} />;
  }
  if (
    item &&
    isStudioImplementedType(item.type) &&
    item.type !== 'infographic' &&
    item.type !== 'html_poster'
  ) {
    return (
      <div className="studio-item-preview">
        {onBack ? (
          <button type="button" className="studio-html-embed-back" onClick={onBack}>
            Back
          </button>
        ) : null}
        <StudioArtifactView item={item} compact />
      </div>
    );
  }
  return <StudioInspectPreview itemId={itemId} title={item?.title} onBack={onBack} />;
}

function StudioInspectPreview({
  itemId,
  title,
  onBack,
}: {
  itemId: string;
  title?: string | null;
  onBack?: () => void;
}) {
  const [kind, setKind] = useState<'image' | 'html' | 'loading' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setKind('loading');
    void (async () => {
      try {
        const res = await fetch(
          appApiUrl(`/api/studio/items/${encodeURIComponent(itemId)}/content`),
          { headers: getAuthHeaders() },
        );
        if (!res.ok) throw new Error(`Could not load artifact (${res.status})`);
        const contentType = res.headers.get('content-type') || '';
        if (contentType.startsWith('image/')) {
          const blob = await res.blob();
          objectUrl = URL.createObjectURL(blob);
          if (!cancelled) {
            setUrl(objectUrl);
            setKind('image');
          } else {
            URL.revokeObjectURL(objectUrl);
          }
          return;
        }
        if (!cancelled) setKind('html');
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load artifact');
          setKind('error');
        }
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [itemId]);

  if (kind === 'html') {
    return <StudioHtmlEmbed itemId={itemId} onBack={onBack} />;
  }
  if (kind === 'image' && url) {
    return (
      <StudioImageFrame url={url} title={title} itemId={itemId} onBack={onBack} />
    );
  }
  return (
    <div className="studio-item-preview">
      {onBack ? (
        <button type="button" className="studio-html-embed-back" onClick={onBack}>
          Back
        </button>
      ) : null}
      {kind === 'error' ? (
        <p className="studio-html-embed-error">{error}</p>
      ) : (
        <p className="studio-html-embed-loading">Loading artifact…</p>
      )}
    </div>
  );
}

export function StudioImageEmbed({
  itemId,
  title,
  onBack,
}: {
  itemId: string;
  title?: string | null;
  onBack?: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setUrl(null);
    setError(null);
    void (async () => {
      try {
        const res = await fetch(
          appApiUrl(`/api/studio/items/${encodeURIComponent(itemId)}/content`),
          { headers: getAuthHeaders() },
        );
        if (!res.ok) throw new Error(`Could not load artifact (${res.status})`);
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      } catch (err) {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load artifact');
        }
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [itemId]);

  if (error) {
    return (
      <div className="studio-image-embed">
        {onBack ? (
          <button type="button" className="studio-html-embed-back" onClick={onBack}>
            Back
          </button>
        ) : null}
        <p className="studio-html-embed-error">{error}</p>
      </div>
    );
  }
  if (!url) {
    return (
      <div className="studio-image-embed">
        {onBack ? (
          <button type="button" className="studio-html-embed-back" onClick={onBack}>
            Back
          </button>
        ) : null}
        <p className="studio-html-embed-loading">Loading artifact…</p>
      </div>
    );
  }
  return <StudioImageFrame url={url} title={title} itemId={itemId} onBack={onBack} />;
}

function StudioImageFrame({
  url,
  title,
  itemId,
  onBack,
}: {
  url: string;
  title?: string | null;
  itemId: string;
  onBack?: () => void;
}) {
  const download = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title || itemId}.png`;
    a.click();
  };
  return (
    <div className="studio-image-embed">
      <div className="studio-html-embed-bar">
        {onBack ? (
          <button type="button" className="studio-html-embed-back" onClick={onBack}>
            Back
          </button>
        ) : null}
        <span className="studio-html-embed-label">Infographic</span>
        <button
          type="button"
          className="studio-html-embed-download"
          onClick={download}
        >
          Download
        </button>
      </div>
      <img
        className="studio-image-embed-img"
        alt={title || 'Studio infographic'}
        src={url}
        style={{ maxWidth: '100%', height: 'auto', display: 'block' }}
      />
    </div>
  );
}
